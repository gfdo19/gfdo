import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Phone, Mail, Calendar, Shield, ShieldCheck, User, Edit2, Save, X,
  CheckCircle2, Clock, XCircle, Loader2, Image, FileText, CreditCard
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getMember, getMonthlyDues, getAnnualDues, getSpecialDues, getMemberSummary, updateMember, updateMonthlyDue, addMonthlyDue, isConfigured } from "@/lib/googleSheets";
import { isAdmin, getAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import type { Member, MonthlyDue } from "@/lib/types";
import { getDriveImageUrl } from "@/lib/driveImage";
import BottomNav from "@/components/BottomNav";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const banglaMonths = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

const statusColors: Record<string, string> = {
  paid: "bg-success/20 text-success",
  pending: "bg-accent/20 text-accent",
  unpaid: "bg-destructive/20 text-destructive",
};

const statusLabels: Record<string, string> = {
  paid: "✓",
  pending: "⏳",
  unpaid: "✗",
};

const RoleIcon = ({ role }: { role: string }) => {
  if (role === "administrator") return <ShieldCheck className="h-4 w-4 text-warning" />;
  if (role === "admin") return <Shield className="h-4 w-4 text-primary" />;
  return <User className="h-4 w-4 text-muted-foreground" />;
};

const roleLabels: Record<string, string> = {
  administrator: "অ্যাডমিনিস্ট্রেটর",
  admin: "অ্যাডমিন",
  member: "সদস্য",
};

// Generate years from a start year to current year
const generateYears = (startYear = 2024): string[] => {
  const currentYear = new Date().getFullYear();
  const years: string[] = [];
  for (let y = startYear; y <= currentYear; y++) {
    years.push(String(y));
  }
  return years;
};

const MemberProfile = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const admin = isAdmin();
  const currentUser = getAuth();
  const [editing, setEditing] = useState(false);
  const [activeTab, setActiveTab] = useState<"info" | "dues" | "receipts">("info");
  const [showImageDialog, setShowImageDialog] = useState<{ url: string; title: string } | null>(null);
  const [dueEditCell, setDueEditCell] = useState<{ year: string; month: string; dueId?: string } | null>(null);
  const [dueEditStatus, setDueEditStatus] = useState("unpaid");
  const [dueEditAmount, setDueEditAmount] = useState("");
  const [dueSaving, setDueSaving] = useState(false);

  // Mock member data for demo
  const mockMember: Member = {
    id: id || "1", memberId: "0001", name: "রহিম উদ্দিন", phone: "০১৭১১-১২৩৪৫৬",
    email: "rahim@example.com", photo: "", nidCard: "", dateOfBirth: "1990-05-15",
    group: "দল-১", assignedAdmin: "2", nominee: { name: "ফাতেমা বেগম", phone: "০১৮১২-৩৪৫৬৭৮", nidCard: "", relationship: "স্ত্রী" },
    username: "rahim", password: "", role: "member", avatar: "র", joinDate: "2024-01-01", active: true, agreementPaper: "",
  };

  const { data: member = mockMember, isLoading } = useQuery({
    queryKey: ["member", id],
    queryFn: () => getMember(id!),
    enabled: configured && !!id,
  });

  const { data: summary } = useQuery({
    queryKey: ["memberSummary", id],
    queryFn: () => getMemberSummary(id!),
    enabled: configured && !!id,
  });

  const { data: monthlyDues = [] } = useQuery({
    queryKey: ["memberMonthlyDues", id],
    queryFn: () => getMonthlyDues(id!),
    enabled: configured && !!id,
  });

  const { data: annualDues = [] } = useQuery({
    queryKey: ["memberAnnualDues", id],
    queryFn: () => getAnnualDues(id!),
    enabled: configured && !!id,
  });

  const { data: specialDues = [] } = useQuery({
    queryKey: ["memberSpecialDues", id],
    queryFn: () => getSpecialDues(id!),
    enabled: configured && !!id,
  });

  // Build the dues grid: year → month → status
  const years = generateYears(2024);
  const getDueStatus = (year: string, monthIndex: number): { status: string; amount: number; dueId?: string } => {
    const monthName = `${banglaMonths[monthIndex]} ${year}`;
    // Try matching both Bangla month format and ISO date
    const due = monthlyDues.find(d => {
      if (d.month === monthName) return true;
      // Parse ISO date
      if (d.month && d.month.includes("T")) {
        const date = new Date(d.month);
        return date.getFullYear() === Number(year) && date.getMonth() === monthIndex;
      }
      return false;
    });
    return due ? { status: due.status, amount: due.amount, dueId: due.id } : { status: "unpaid", amount: 0 };
  };

  const allReceipts = [
    ...monthlyDues.filter(d => d.status === "paid").map(d => ({ ...d, type: "মাসিক" as const })),
    ...annualDues.filter(d => d.status === "paid").map(d => ({ ...d, type: "বাৎসরিক" as const, month: d.year })),
    ...specialDues.filter(d => d.status === "paid").map(d => ({ ...d, type: "বিশেষ" as const, month: d.title })),
  ].sort((a, b) => (b.paidDate || "").localeCompare(a.paidDate || ""));

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <div className="gradient-hero px-4 pt-12 pb-16">
        <div className="mx-auto max-w-lg flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-primary-foreground/80 hover:text-primary-foreground">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-lg font-bold text-primary-foreground">সদস্যের প্রোফাইল</h1>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-10">
        {/* Profile Card */}
        <div className="rounded-2xl bg-card p-5 shadow-lg border border-border/50 animate-fade-in mb-4">
          <div className="flex items-start gap-4">
            <div className="relative">
              {member.photo ? (
                <img src={getDriveImageUrl(member.photo)} alt={member.name} className="h-20 w-20 rounded-2xl object-cover border-2 border-primary/20 cursor-pointer" onClick={() => setShowImageDialog({ url: member.photo, title: "প্রোফাইল ছবি" })} />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl gradient-primary text-2xl font-bold text-primary-foreground">
                  {member.avatar || member.name.charAt(0)}
                </div>
              )}
              <span className="absolute -bottom-1 -right-1 rounded-full bg-card p-0.5">
                <RoleIcon role={member.role} />
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-foreground truncate">{member.name}</h2>
                <Badge variant="outline" className="text-[10px] font-mono shrink-0">#{member.memberId}</Badge>
              </div>
              <Badge className="mt-1 text-[10px]">{roleLabels[member.role] || "সদস্য"}</Badge>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{member.phone}</span>
                {member.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{member.email}</span>}
                {member.dateOfBirth && <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{member.dateOfBirth}</span>}
              </div>
              <p className="mt-1 text-xs text-primary font-medium">{member.group}</p>
            </div>
          </div>

          {/* Quick stats */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-success/10 p-2.5 text-center">
              <p className="text-base font-bold text-success">{summary?.paidMonthly ?? "—"}</p>
              <p className="text-[9px] text-muted-foreground">মাস পরিশোধিত</p>
            </div>
            <div className="rounded-xl bg-destructive/10 p-2.5 text-center">
              <p className="text-base font-bold text-destructive">{summary ? summary.totalMonthly - summary.paidMonthly : "—"}</p>
              <p className="text-[9px] text-muted-foreground">মাস বাকি</p>
            </div>
            <div className="rounded-xl bg-primary/10 p-2.5 text-center">
              <p className="text-base font-bold text-primary">৳{summary?.grandTotal?.toLocaleString("bn-BD") ?? "—"}</p>
              <p className="text-[9px] text-muted-foreground">মোট জমা</p>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mb-3 flex gap-1.5 bg-secondary/50 rounded-xl p-1">
          {([
            { key: "info" as const, label: "তথ্য", icon: User },
            { key: "dues" as const, label: "চাঁদা", icon: CreditCard },
            { key: "receipts" as const, label: "রিসিপ্ট", icon: FileText },
          ]).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-all ${
                activeTab === tab.key
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <tab.icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === "info" && (
          <div className="space-y-3 animate-fade-in">
            {/* Documents Section */}
            <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50">
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <Image className="h-4 w-4 text-primary" />
                ডকুমেন্ট সমূহ
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => member.photo && setShowImageDialog({ url: member.photo, title: "প্রোফাইল ছবি" })}
                  className="rounded-xl border border-dashed border-border p-3 text-center hover:border-primary/50 transition-colors"
                >
                  <div className={`mx-auto mb-1 flex h-10 w-10 items-center justify-center rounded-lg ${member.photo ? "bg-success/10" : "bg-muted"}`}>
                    {member.photo ? <CheckCircle2 className="h-5 w-5 text-success" /> : <Image className="h-5 w-5 text-muted-foreground" />}
                  </div>
                  <p className="text-[10px] font-medium text-foreground">ছবি</p>
                  <p className="text-[9px] text-muted-foreground">{member.photo ? "দেখুন" : "নেই"}</p>
                </button>
                <button
                  onClick={() => member.nidCard && setShowImageDialog({ url: member.nidCard, title: "NID কার্ড" })}
                  className="rounded-xl border border-dashed border-border p-3 text-center hover:border-primary/50 transition-colors"
                >
                  <div className={`mx-auto mb-1 flex h-10 w-10 items-center justify-center rounded-lg ${member.nidCard ? "bg-success/10" : "bg-muted"}`}>
                    {member.nidCard ? <CheckCircle2 className="h-5 w-5 text-success" /> : <CreditCard className="h-5 w-5 text-muted-foreground" />}
                  </div>
                  <p className="text-[10px] font-medium text-foreground">NID কার্ড</p>
                  <p className="text-[9px] text-muted-foreground">{member.nidCard ? "দেখুন" : "নেই"}</p>
                </button>
                <button
                  onClick={() => member.agreementPaper && setShowImageDialog({ url: member.agreementPaper, title: "এগ্রিমেন্ট পেপার" })}
                  className="rounded-xl border border-dashed border-border p-3 text-center hover:border-primary/50 transition-colors"
                >
                  <div className={`mx-auto mb-1 flex h-10 w-10 items-center justify-center rounded-lg ${member.agreementPaper ? "bg-success/10" : "bg-muted"}`}>
                    {member.agreementPaper ? <CheckCircle2 className="h-5 w-5 text-success" /> : <FileText className="h-5 w-5 text-muted-foreground" />}
                  </div>
                  <p className="text-[10px] font-medium text-foreground">এগ্রিমেন্ট</p>
                  <p className="text-[9px] text-muted-foreground">{member.agreementPaper ? "দেখুন" : "নেই"}</p>
                </button>
              </div>
            </div>

            {/* Personal Info */}
            <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50">
              <h3 className="text-sm font-semibold text-foreground mb-3">ব্যক্তিগত তথ্য</h3>
              <div className="space-y-2">
                {[
                  { label: "পূর্ণ নাম", value: member.name },
                  { label: "মোবাইল", value: member.phone },
                  { label: "ইমেইল", value: member.email || "—" },
                  { label: "জন্ম তারিখ", value: member.dateOfBirth || "—" },
                  { label: "দল/গ্রুপ", value: member.group || "—" },
                  { label: "যোগদান তারিখ", value: member.joinDate || "—" },
                  { label: "ইউজারনেম", value: member.username || "—" },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between rounded-lg bg-secondary/30 px-3 py-2">
                    <span className="text-xs text-muted-foreground">{item.label}</span>
                    <span className="text-xs font-medium text-foreground">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Nominee Info */}
            <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50">
              <h3 className="text-sm font-semibold text-foreground mb-3">নমিনি তথ্য</h3>
              <div className="space-y-2">
                {[
                  { label: "নমিনির নাম", value: member.nominee?.name || "—" },
                  { label: "ফোন", value: member.nominee?.phone || "—" },
                  { label: "সম্পর্ক", value: member.nominee?.relationship || "—" },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between rounded-lg bg-secondary/30 px-3 py-2">
                    <span className="text-xs text-muted-foreground">{item.label}</span>
                    <span className="text-xs font-medium text-foreground">{item.value}</span>
                  </div>
                ))}
                {member.nominee?.nidCard && (
                  <button
                    onClick={() => setShowImageDialog({ url: member.nominee.nidCard, title: "নমিনির NID" })}
                    className="w-full text-center text-xs text-primary font-medium py-1"
                  >
                    নমিনির NID দেখুন →
                  </button>
                )}
              </div>
            </div>

            {/* Admin edit button */}
            {admin && (
              <Button onClick={() => navigate(`/members/${id}/edit`)} className="w-full" variant="outline">
                <Edit2 className="h-4 w-4 mr-2" />
                প্রোফাইল সম্পাদনা করুন
              </Button>
            )}
          </div>
        )}

        {activeTab === "dues" && (
          <div className="animate-fade-in">
            {/* Monthly Dues Grid - 13 columns: Year + 12 months */}
            <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
              <div className="p-3 border-b border-border/50">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-primary" />
                  মাসিক চাঁদার হিসাব
                </h3>
                <p className="text-[10px] text-muted-foreground mt-0.5">সেলে ট্যাপ করে স্ট্যাটাস পরিবর্তন করুন</p>
              </div>
              <ScrollArea className="w-full">
                <div className="min-w-[700px]">
                  {/* Header Row */}
                  <div className="grid grid-cols-13 text-center border-b border-border/50 bg-secondary/30">
                    <div className="px-1 py-2 text-[10px] font-bold text-foreground border-r border-border/30">সাল</div>
                    {banglaMonths.map((m, i) => (
                      <div key={i} className="px-0.5 py-2 text-[9px] font-semibold text-muted-foreground border-r border-border/30 last:border-r-0">
                        {m.slice(0, 3)}
                      </div>
                    ))}
                  </div>
                  {/* Data Rows */}
                  {years.map((year) => (
                    <div key={year} className="grid grid-cols-13 text-center border-b border-border/30 last:border-b-0 hover:bg-secondary/20 transition-colors">
                      <div className="px-1 py-2 text-[10px] font-bold text-foreground border-r border-border/30 bg-secondary/20">
                        {year}
                      </div>
                      {banglaMonths.map((_, monthIdx) => {
                        const { status, amount, dueId } = getDueStatus(year, monthIdx);
                        return (
                          <button
                            key={monthIdx}
                            onClick={() => {
                              if (admin) {
                                setDueEditCell({ year, month: banglaMonths[monthIdx], dueId });
                                setDueEditStatus(status);
                                setDueEditAmount(String(amount || ""));
                              }
                            }}
                            className={`px-0.5 py-2 text-[10px] font-bold border-r border-border/30 last:border-r-0 transition-colors ${statusColors[status] || "bg-muted/30 text-muted-foreground"} ${admin ? "cursor-pointer hover:opacity-80" : ""}`}
                          >
                            {statusLabels[status] || "—"}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </ScrollArea>
              {/* Legend */}
              <div className="p-2 border-t border-border/50 flex items-center justify-center gap-4 text-[9px]">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-success" /> পরিশোধিত</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-accent" /> অপেক্ষমাণ</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-destructive" /> বাকি</span>
              </div>
            </div>

            {/* Annual & Special Dues */}
            <div className="mt-3 space-y-3">
              <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50">
                <h3 className="text-sm font-semibold text-foreground mb-2">বাৎসরিক চাঁদা</h3>
                {annualDues.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-3">কোনো রেকর্ড নেই</p>
                ) : (
                  <div className="space-y-1.5">
                    {annualDues.map((d) => (
                      <div key={d.id} className="flex items-center justify-between rounded-lg bg-secondary/30 px-3 py-2">
                        <span className="text-xs font-medium">{d.year}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold">৳{d.amount}</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${statusColors[d.status]}`}>{d.status === "paid" ? "পরিশোধিত" : d.status === "pending" ? "অপেক্ষমাণ" : "বাকি"}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50">
                <h3 className="text-sm font-semibold text-foreground mb-2">বিশেষ চাঁদা</h3>
                {specialDues.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-3">কোনো রেকর্ড নেই</p>
                ) : (
                  <div className="space-y-1.5">
                    {specialDues.map((d) => (
                      <div key={d.id} className="flex items-center justify-between rounded-lg bg-secondary/30 px-3 py-2">
                        <span className="text-xs font-medium">{d.title}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold">৳{d.amount}</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${statusColors[d.status]}`}>{d.status === "paid" ? "পরিশোধিত" : d.status === "pending" ? "অপেক্ষমাণ" : "বাকি"}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "receipts" && (
          <div className="animate-fade-in">
            <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
              <div className="p-3 border-b border-border/50">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  রিসিপ্ট ও জমার ইতিহাস
                </h3>
              </div>
              {allReceipts.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">কোনো রিসিপ্ট নেই</p>
              ) : (
                <div className="divide-y divide-border/30">
                  {allReceipts.map((r, i) => (
                    <div key={i} className="flex items-center justify-between px-4 py-3 hover:bg-secondary/20 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                          r.type === "মাসিক" ? "bg-primary/10" : r.type === "বাৎসরিক" ? "bg-info/10" : "bg-accent/10"
                        }`}>
                          <CheckCircle2 className={`h-4 w-4 ${
                            r.type === "মাসিক" ? "text-primary" : r.type === "বাৎসরিক" ? "text-info" : "text-accent"
                          }`} />
                        </div>
                        <div>
                          <p className="text-xs font-medium text-foreground">{r.month}</p>
                          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                            <span>{r.paidDate || "—"}</span>
                            <Badge variant="outline" className="text-[8px] px-1 py-0">{r.type}</Badge>
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-foreground">৳{r.amount}</p>
                        {r.receiver && <p className="text-[9px] text-muted-foreground">গ্রহীতা: {r.receiver}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Image Viewer Dialog */}
      {showImageDialog && (
        <Dialog open={!!showImageDialog} onOpenChange={() => setShowImageDialog(null)}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{showImageDialog.title}</DialogTitle>
            </DialogHeader>
            <img src={getDriveImageUrl(showImageDialog.url)} alt={showImageDialog.title} className="w-full rounded-lg" />
          </DialogContent>
        </Dialog>
      )}

      {/* Due Edit Dialog */}
      {dueEditCell && (
        <Dialog open={!!dueEditCell} onOpenChange={() => setDueEditCell(null)}>
          <DialogContent className="max-w-xs">
            <DialogHeader>
              <DialogTitle className="text-sm">{dueEditCell.month} {dueEditCell.year}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">স্ট্যাটাস</Label>
                <Select value={dueEditStatus} onValueChange={setDueEditStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="paid">পরিশোধিত</SelectItem>
                    <SelectItem value="pending">অপেক্ষমাণ</SelectItem>
                    <SelectItem value="unpaid">বাকি</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">পরিমাণ (৳)</Label>
                <Input type="number" value={dueEditAmount} onChange={(e) => setDueEditAmount(e.target.value)} placeholder="টাকার পরিমাণ" />
              </div>
              <Button className="w-full" disabled={dueSaving} onClick={async () => {
                setDueSaving(true);
                try {
                  const monthName = `${dueEditCell.month} ${dueEditCell.year}`;
                  if (dueEditCell.dueId) {
                    // Update existing due
                    await updateMonthlyDue(dueEditCell.dueId, {
                      status: dueEditStatus as "paid" | "unpaid" | "pending",
                      amount: Number(dueEditAmount),
                      paidDate: dueEditStatus === "paid" ? new Date().toISOString().split("T")[0] : "",
                      receiver: dueEditStatus === "paid" ? (currentUser?.name || "অ্যাডমিন") : "",
                    });
                  } else {
                    // Add new due
                    await addMonthlyDue({
                      memberId: id!,
                      month: monthName,
                      amount: Number(dueEditAmount) || 500,
                      status: dueEditStatus as "paid" | "unpaid" | "pending",
                      paidDate: dueEditStatus === "paid" ? new Date().toISOString().split("T")[0] : "",
                      receiver: dueEditStatus === "paid" ? (currentUser?.name || "অ্যাডমিন") : "",
                      receiptUrl: "",
                    });
                  }
                  queryClient.invalidateQueries({ queryKey: ["memberMonthlyDues", id] });
                  queryClient.invalidateQueries({ queryKey: ["memberSummary", id] });
                  toast({ title: "সংরক্ষিত!", description: `${dueEditCell.month} ${dueEditCell.year} আপডেট হয়েছে` });
                  setDueEditCell(null);
                } catch (err) {
                  toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "সেভ করা যায়নি", variant: "destructive" });
                } finally {
                  setDueSaving(false);
                }
              }}>
                {dueSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                {dueSaving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <BottomNav />
    </div>
  );
};

export default MemberProfile;
