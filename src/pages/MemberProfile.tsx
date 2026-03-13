import { useState } from "react";
import { formatBDShortDate } from "@/lib/dateUtils";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Phone, Mail, Calendar, Shield, ShieldCheck, User, Edit2, Save, X,
  CheckCircle2, Clock, XCircle, Loader2, Image, FileText, CreditCard, ArrowDownCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getMember, getMonthlyDues, getAnnualDues, getSpecialDues, getMemberSummary, updateMember, updateMonthlyDue, addMonthlyDue, isConfigured, getGroups, getSpecialDueDefinitions, getPaymentRecords, getWithdrawals, addWithdrawal, getMembers } from "@/lib/googleSheets";
import { isAdmin, getAuth, isAdministrator } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import type { Member, MonthlyDue, WithdrawalRecord } from "@/lib/types";
import { MEMBER_STATUS_OPTIONS } from "@/lib/types";
import { calculateTotalMonthlyDue } from "@/lib/duesCalculation";
import { applyWithdrawalDeduction } from "@/lib/withdrawalDeduction";
import { getTotalDuePaidAmount, removePaymentFromDue } from "@/lib/duePayments";
import { getDriveImageUrl } from "@/lib/driveImage";
import BottomNav from "@/components/BottomNav";
import { ScrollArea } from "@/components/ui/scroll-area";
import MonthlyDuesGrid from "@/components/MonthlyDuesGrid";
import AnnualDuesCard from "@/components/AnnualDuesCard";
import SpecialDuesCard from "@/components/SpecialDuesCard";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import InvoiceDownload from "@/components/InvoiceDownload";
import FileUpload from "@/components/FileUpload";
import { getSettings } from "@/lib/googleSheets";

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
  const administrator = isAdministrator();
  const currentUser = getAuth();
  const [editing, setEditing] = useState(false);
  const [activeTab, setActiveTab] = useState<"info" | "dues" | "receipts">("info");
  const [showImageDialog, setShowImageDialog] = useState<{ url: string; title: string } | null>(null);
  const [dueEditCell, setDueEditCell] = useState<{ year: string; month: string; dueId?: string } | null>(null);
  const [dueEditStatus, setDueEditStatus] = useState("unpaid");
  const [dueEditAmount, setDueEditAmount] = useState("");
  const [dueSaving, setDueSaving] = useState(false);
  const [showWithdrawalDialog, setShowWithdrawalDialog] = useState(false);
  const [withdrawalAmount, setWithdrawalAmount] = useState("");
  const [withdrawalAdmin, setWithdrawalAdmin] = useState(currentUser?.role === "admin" ? (currentUser?.id || "") : "");
  const [withdrawalNote, setWithdrawalNote] = useState("");
  const [withdrawalAppUrl, setWithdrawalAppUrl] = useState("");
  const [withdrawalSaving, setWithdrawalSaving] = useState(false);

  // Mock member data for demo
  const mockMember: Member = {
    id: id || "1", memberId: "0001", name: "রহিম উদ্দিন", phone: "০১৭১১-১২৩৪৫৬",
    email: "rahim@example.com", photo: "", nidCard: "", dateOfBirth: "1990-05-15",
    group: "দল-১", assignedAdmin: "2", nominee: { name: "ফাতেমা বেগম", phone: "০১৮১২-৩৪৫৬৭৮", nidCard: "", relationship: "স্ত্রী" },
    username: "rahim", password: "", role: "member", avatar: "র", joinDate: "2024-01-01", active: true, agreementPaper: "",
  };

  const cachedMembers = queryClient.getQueryData<Member[]>(["members"]) || [];
  const cachedMember = cachedMembers.find((m) => m.id === id);

  const { data: memberData, isLoading } = useQuery({
    queryKey: ["member", id],
    queryFn: () => getMember(id!),
    enabled: configured && !!id,
    initialData: cachedMember,
  });

  const member = memberData || cachedMember || mockMember;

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

  const { data: groups = [] } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
    enabled: configured,
  });

  const { data: specialDueDefinitions = [] } = useQuery({
    queryKey: ["specialDueDefinitions"],
    queryFn: getSpecialDueDefinitions,
    enabled: configured,
  });

  const { data: paymentRecords = [] } = useQuery({
    queryKey: ["paymentRecords", id],
    queryFn: () => getPaymentRecords(id!),
    enabled: configured && !!id,
  });

  const { data: withdrawals = [] } = useQuery({
    queryKey: ["withdrawals", id],
    queryFn: () => getWithdrawals(id!),
    enabled: configured && !!id,
  });

  const { data: allMembers = [] } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: getSettings,
    enabled: configured,
  });

  const samitiCode = localStorage.getItem("samiti_code") || "";
  const memberStatus = member.memberStatus || "active";
  const isInactiveOrLeave = memberStatus === "inactive" || memberStatus === "leave";
  const adminMembers = allMembers.filter(m => m.role === "admin" || m.role === "administrator");
  const safeTotalMonthlyPaid = monthlyDues.filter((d) => d.status === "paid").reduce((sum, d) => sum + Number(d.amount || 0), 0);
  const safeTotalAnnualPaid = getTotalDuePaidAmount(annualDues);
  const safeTotalSpecialPaid = getTotalDuePaidAmount(specialDues);
  const safeTotalDeposited = safeTotalMonthlyPaid + safeTotalAnnualPaid + safeTotalSpecialPaid;
  const safeTotalWithdrawn = withdrawals.reduce((sum, w) => sum + Number(w.amount || 0), 0);
  const safeMaxWithdrawable = Math.max(0, safeTotalDeposited - safeTotalWithdrawn);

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

  if (isLoading && !cachedMember && !memberData) {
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
                {memberStatus === "active" && <span className="h-2.5 w-2.5 rounded-full bg-success inline-block shrink-0" title="একটিভ" />}
                {memberStatus === "inactive" && <span className="h-2.5 w-2.5 rounded-full bg-warning inline-block shrink-0" title="ইনঅ্যাক্টিভ" />}
                {memberStatus === "leave" && <span className="h-2.5 w-2.5 rounded-full bg-destructive inline-block shrink-0" title="লিভ মেম্বার" />}
                <Badge variant="outline" className="text-[10px] font-mono shrink-0">#{member.memberId}</Badge>
              </div>
              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                <Badge className="text-[10px]">{member.designation && member.designation !== "সাধারণ সদস্য" ? member.designation : roleLabels[member.role] || "সদস্য"}</Badge>
                {(member.shares || 1) > 1 && (
                  <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary">{member.shares} শেয়ার</Badge>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{member.phone}</span>
                {member.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{member.email}</span>}
                {member.dateOfBirth && <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{formatBDShortDate(member.dateOfBirth)}</span>}
              </div>
              <p className="mt-1 text-xs text-primary font-medium">{member.memberGroup || (member.group?.includes(",") ? member.group.split(",")[0].trim() : member.group)}</p>
              {(member.role === "admin") && member.group?.includes(",") && (
                <p className="text-[10px] text-muted-foreground">দায়িত্ব: {member.group}</p>
              )}
            </div>
          </div>

          {/* Quick stats - calculated from actual data */}
           {(() => {
              // Get member's effective group (memberGroup for admins, or first group from comma-separated list)
               const effectiveGroup = member.memberGroup || (member.group?.includes(",") ? member.group.split(",")[0].trim() : member.group);
               const memberGroup = groups.find(g => g.name === effectiveGroup);
             const groupStartDate = memberGroup ? new Date(memberGroup.startDate) : new Date();
             const now = new Date();
             const memberShares = member.shares || 1;
             
             // Calculate total possible months from group startDate to now
             const totalPossibleMonths = Math.max(0, 
               (now.getFullYear() - groupStartDate.getFullYear()) * 12 + 
               (now.getMonth() - groupStartDate.getMonth()) + 1
             );
             
              const safeNum = (v: unknown): number => { const n = Number(v); return isNaN(n) ? 0 : n; };

               // Calculate annual/special totals from reconciled dues data
               const totalAnnualPaid = safeTotalAnnualPaid;
               const totalSpecialPaid = safeTotalSpecialPaid;
               // Monthly total
               const totalMonthlyPaid = safeTotalMonthlyPaid;
               const paidMonths = monthlyDues.filter(d => d.status === "paid").length;
               const remainingMonths = Math.max(0, totalPossibleMonths - paidMonths);

               // Apply withdrawal deduction: মাসিক → এককালীন → বিশেষ
               const totalWithdrawn = withdrawals.reduce((sum, w) => sum + safeNum(w.amount), 0);
               const deduction = applyWithdrawalDeduction(totalMonthlyPaid, totalAnnualPaid, totalSpecialPaid, totalWithdrawn);
               
               const grandTotalCalc = deduction.effectiveMonthlyPaid + deduction.effectiveAnnualPaid + deduction.effectiveSpecialPaid;

                // Calculate total monthly due using rate ranges × shares
                const totalMonthlyDueAmount = memberGroup ? calculateTotalMonthlyDue(groupStartDate, memberGroup.monthlyRates) * memberShares : 0;
                const monthlyDueRemaining = Math.max(0, totalMonthlyDueAmount - deduction.effectiveMonthlyPaid);
                
                // Annual due remaining: use group's annualDueAmount × shares × number of expected years
                const annualRate = safeNum(memberGroup?.annualDueAmount) * memberShares;
                const startMonth2 = groupStartDate.getMonth();
                const startYear2 = groupStartDate.getFullYear();
                const firstFullYear = startMonth2 === 0 ? startYear2 : startYear2 + 1;
                const currentYear = now.getFullYear();
                const expectedAnnualYears = Math.max(0, currentYear - firstFullYear + 1);
                const totalAnnualExpected = annualRate * expectedAnnualYears;
                const annualDueRemaining = Math.max(0, totalAnnualExpected - deduction.effectiveAnnualPaid);

                // Special due remaining: use definitions × shares
                const totalSpecialExpected = specialDueDefinitions.reduce((sum, def) => sum + (safeNum(def.amount) * memberShares), 0);
                const specialDueRemaining = Math.max(0, totalSpecialExpected - deduction.effectiveSpecialPaid);

                const totalDueRemaining = monthlyDueRemaining + annualDueRemaining + specialDueRemaining;

             return (
               <>
                 <div className="mt-4 grid grid-cols-3 gap-2">
                   <div className="rounded-xl bg-success/10 p-2.5 text-center">
                     <p className="text-base font-bold text-success">{paidMonths}</p>
                     <p className="text-[9px] text-muted-foreground">মাস পরিশোধিত</p>
                   </div>
                   <div className="rounded-xl bg-destructive/10 p-2.5 text-center">
                     <p className="text-base font-bold text-destructive">{remainingMonths}</p>
                     <p className="text-[9px] text-muted-foreground">মাস বাকি</p>
                   </div>
                   <div className="rounded-xl bg-primary/10 p-2.5 text-center">
                     <p className="text-base font-bold text-primary">৳{grandTotalCalc.toLocaleString("bn-BD")}</p>
                     <p className="text-[9px] text-muted-foreground">মোট জমা</p>
                   </div>
                 </div>
                 {/* Annual & Special summary - showing effective amounts after withdrawal */}
                 <div className="mt-2 grid grid-cols-2 gap-2">
                   <div className="rounded-xl bg-info/10 p-2 text-center">
                     <p className="text-sm font-bold text-info">৳{deduction.effectiveAnnualPaid.toLocaleString("bn-BD")}</p>
                     <p className="text-[9px] text-muted-foreground">এককালীন জমা</p>
                   </div>
                   <div className="rounded-xl bg-accent/10 p-2 text-center">
                     <p className="text-sm font-bold text-accent">৳{deduction.effectiveSpecialPaid.toLocaleString("bn-BD")}</p>
                     <p className="text-[9px] text-muted-foreground">বিশেষ চাঁদা জমা</p>
                   </div>
                 </div>
                 {/* Total Due - hide for inactive/leave members when viewed by admin */}
                 {!isInactiveOrLeave && (
                   <div className="mt-2 rounded-xl bg-destructive/10 p-2.5 text-center">
                     <p className="text-base font-bold text-destructive">৳{totalDueRemaining.toLocaleString("bn-BD")}</p>
                     <p className="text-[9px] text-muted-foreground">সমন্বিত মোট বকেয়া</p>
                   </div>
                 )}

                 {/* Withdrawal section for inactive/leave members */}
                 {isInactiveOrLeave && admin && (
                   <>
                     {/* Total withdrawn so far */}
                     <div className="mt-2 rounded-xl bg-warning/10 p-2.5 text-center">
                       <p className="text-base font-bold text-warning">
                         ৳{withdrawals.reduce((sum, w) => sum + Number(w.amount || 0), 0).toLocaleString("bn-BD")}
                       </p>
                       <p className="text-[9px] text-muted-foreground">মোট উত্তোলন</p>
                     </div>
                     <div className="mt-2">
                       <Button
                         onClick={() => setShowWithdrawalDialog(true)}
                         className="w-full"
                         variant="outline"
                         size="sm"
                       >
                         <ArrowDownCircle className="h-4 w-4 mr-2" />
                         উত্তোলন করুন
                       </Button>
                     </div>
                   </>
                 )}
               </>
             );
           })()}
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
              <div className="grid grid-cols-2 gap-2">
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
                {(() => {
                  const nomineeNidLink = member.nomineeNidUrl || member.nominee?.nidCard || "";
                  return (
                    <button
                      onClick={() => nomineeNidLink && setShowImageDialog({ url: nomineeNidLink, title: "নমিনির NID কার্ড" })}
                      className="rounded-xl border border-dashed border-border p-3 text-center hover:border-primary/50 transition-colors"
                    >
                      <div className={`mx-auto mb-1 flex h-10 w-10 items-center justify-center rounded-lg ${nomineeNidLink ? "bg-success/10" : "bg-muted"}`}>
                        {nomineeNidLink ? <CheckCircle2 className="h-5 w-5 text-success" /> : <CreditCard className="h-5 w-5 text-muted-foreground" />}
                      </div>
                      <p className="text-[10px] font-medium text-foreground">নমিনি NID</p>
                      <p className="text-[9px] text-muted-foreground">{nomineeNidLink ? "দেখুন" : "নেই"}</p>
                    </button>
                  );
                })()}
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
                  ...(administrator ? [
                    { label: "সদস্য অ্যাড ফি", value: member.addFee ? `৳${Number(member.addFee).toLocaleString("bn-BD")}` : "—" },
                    { label: "রিসিপ্ট নম্বর (অ্যাড ফি)", value: member.addFeeReceipt || "—" },
                  ] : []),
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
            <MonthlyDuesGrid
              monthlyDues={monthlyDues}
               memberGroup={member.memberGroup || (member.group?.includes(",") ? member.group.split(",")[0].trim() : member.group)}
              groups={groups}
              isAdmin={admin}
              memberShares={member.shares || 1}
              onCellTap={(year, monthIndex, due) => {
                const banglaMonthsFull = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
                setDueEditCell({ year, month: banglaMonthsFull[monthIndex], dueId: due?.id });
                setDueEditStatus(due?.status || "unpaid");
                setDueEditAmount(due?.amount ? String(due.amount) : "");
              }}
            />

            {/* Annual & Special Dues */}
            <div className="mt-3 space-y-3">
              <AnnualDuesCard
                annualDues={annualDues}
                memberGroup={member.memberGroup || (member.group?.includes(",") ? member.group.split(",")[0].trim() : member.group)}
                groups={groups}
                isAdmin={admin}
                memberId={id || ""}
                memberShares={member.shares || 1}
                onAddPayment={async (payment) => {
                  const { addAnnualDuePayment } = await import("@/lib/googleSheets");
                  // Find the latest non-fully-paid year or create new
                  const groupData = groups.find(g => g.name === member.group);
                  const startDate = groupData ? new Date(groupData.startDate) : new Date(2024, 0, 1);
                  const startMonth = startDate.getMonth();
                  const startYear = startDate.getFullYear();
                  const firstFullYear = startMonth === 0 ? startYear : startYear + 1;
                  const currentYear = new Date().getFullYear();
                  
                  // Find or create the appropriate annual due record
                  let targetDue = annualDues.find(d => d.id);
                  if (targetDue) {
                    await addAnnualDuePayment(targetDue.id, payment);
                  } else {
                    const { addAnnualDue } = await import("@/lib/googleSheets");
                    await addAnnualDue({
                      memberId: id!,
                      year: String(firstFullYear),
                      totalAmount: payment.amount,
                      amount: payment.amount,
                      status: "partial",
                      paidDate: payment.paidDate,
                      receiver: payment.receiver,
                      receiptUrl: payment.receiptUrl,
                      payments: [{
                        id: "",
                        amount: payment.amount,
                        paidDate: payment.paidDate,
                        receiver: payment.receiver,
                        receiptNumber: payment.receiptNumber,
                        receiptUrl: payment.receiptUrl,
                      }],
                    });
                  }
                  queryClient.invalidateQueries({ queryKey: ["memberAnnualDues", id] });
                  queryClient.invalidateQueries({ queryKey: ["memberSummary", id] });
                  toast({ title: "সংরক্ষিত!", description: "এককালীন চাঁদা জমা হয়েছে" });
                }}
                onDeletePayment={async (dueId, paymentId, amount, receiptNumber) => {
                  const { reverseAnnualDuePayment, updateAnnualDue } = await import("@/lib/googleSheets");
                  const { getBackendType } = await import("@/lib/backendService");

                  const targetDue = annualDues.find((d) => d.id === dueId);
                  const dueTarget = Number(targetDue?.totalAmount || 0);
                  const removingAmount = Math.max(0, Number(amount || 0));

                  const { nextPaid, nextPayments, latestPayment } = targetDue
                    ? removePaymentFromDue(targetDue, {
                        paymentId,
                        receiptNumber,
                        removeAmount: removingAmount,
                      })
                    : { nextPaid: 0, nextPayments: [], latestPayment: null };

                  const nextStatus = nextPaid <= 0
                    ? "unpaid"
                    : (dueTarget > 0 && nextPaid >= dueTarget ? "paid" : "partial");

                  const isMysqlPrimary = getBackendType() === "mysql";
                  const isFallbackReset = String(paymentId).startsWith("year-") || String(paymentId).endsWith("_fallback");

                  if (isFallbackReset || isMysqlPrimary) {
                    await updateAnnualDue(dueId, {
                      amount: nextPaid,
                      status: nextStatus,
                      payments: nextPaid > 0 ? nextPayments : [],
                      paidDate: nextPaid > 0 ? (latestPayment?.paidDate || targetDue?.paidDate || "") : "",
                      receiver: nextPaid > 0 ? (latestPayment?.receiver || targetDue?.receiver || "") : "",
                      receiptUrl: nextPaid > 0 ? (latestPayment?.receiptUrl || targetDue?.receiptUrl || "") : "",
                    });
                  } else {
                    await reverseAnnualDuePayment(id!, removingAmount, receiptNumber || "");
                  }

                  queryClient.invalidateQueries({ queryKey: ["memberAnnualDues", id] });
                  queryClient.invalidateQueries({ queryKey: ["annualDues"] });
                  queryClient.invalidateQueries({ queryKey: ["allAnnualDues"] });
                  queryClient.invalidateQueries({ queryKey: ["myAnnualDues"] });
                  queryClient.invalidateQueries({ queryKey: ["memberSummary", id] });
                  queryClient.invalidateQueries({ queryKey: ["dashboardSummary"] });
                  queryClient.invalidateQueries({ queryKey: ["financeSummary"] });
                  toast({ title: "সফল!", description: "বাৎসরিক চাঁদা ডিলিট হয়েছে।" });
                }}
                onImageView={(url, title) => setShowImageDialog({ url, title })}
              />

              <SpecialDuesCard
                specialDues={specialDues}
                definitions={specialDueDefinitions}
                isAdmin={admin}
                memberId={id || ""}
                memberShares={member.shares || 1}
                onAddPayment={async (dueTitle, payment) => {
                  const { addSpecialDuePayment, addSpecialDue } = await import("@/lib/googleSheets");
                  const existingDue = specialDues.find(d => d.title === dueTitle);
                  if (existingDue) {
                    await addSpecialDuePayment(existingDue.id, payment);
                  } else {
                    await addSpecialDue({
                      memberId: id!,
                      title: dueTitle,
                      totalAmount: payment.amount,
                      amount: payment.amount,
                      status: "partial",
                      paidDate: payment.paidDate,
                      receiver: payment.receiver,
                      receiptUrl: payment.receiptUrl,
                      payments: [{
                        id: "",
                        amount: payment.amount,
                        paidDate: payment.paidDate,
                        receiver: payment.receiver,
                        receiptNumber: payment.receiptNumber,
                        receiptUrl: payment.receiptUrl,
                      }],
                    });
                  }
                  queryClient.invalidateQueries({ queryKey: ["memberSpecialDues", id] });
                  queryClient.invalidateQueries({ queryKey: ["memberSummary", id] });
                  toast({ title: "সংরক্ষিত!", description: "বিশেষ চাঁদা জমা হয়েছে" });
                }}
                onImageView={(url, title) => setShowImageDialog({ url, title })}
              />
            </div>
          </div>
        )}

        {activeTab === "receipts" && (
          <div className="animate-fade-in space-y-3">
            {/* Payment Records - consolidated receipts */}
            <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
              <div className="p-3 border-b border-border/50">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  পেমেন্ট রেকর্ড ({paymentRecords.length})
                </h3>
              </div>
              {paymentRecords.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">কোনো পেমেন্ট রেকর্ড নেই</p>
              ) : (
                <div className="divide-y divide-border/30">
                  {[...paymentRecords].sort((a, b) => (b.paidDate || b.createdAt || "").localeCompare(a.paidDate || a.createdAt || "")).map((pr) => {
                    const specialAmounts = typeof pr.specialAmounts === "string" ? (() => { try { return JSON.parse(pr.specialAmounts); } catch { return {}; } })() : (pr.specialAmounts || {});
                    return (
                      <div key={pr.id} className="px-4 py-3">
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-foreground">রিসিপ্ট #{pr.receiptNumber || "—"}</p>
                            <p className="text-[11px] text-muted-foreground">{formatBDShortDate(pr.paidDate)} • গ্রহীতা: {pr.receiver || "—"}</p>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="text-sm font-bold text-success">৳{Number(pr.grandTotal || 0).toLocaleString("bn-BD")}</p>
                          </div>
                        </div>
                        {/* Breakdown */}
                        <div className="space-y-1 rounded-lg bg-secondary/30 p-2.5">
                          {Number(pr.monthlyAmount || 0) > 0 && (
                            <div className="flex justify-between text-[11px]">
                              <span className="text-muted-foreground">মাসিক চাঁদা ({pr.monthFrom} → {pr.monthTo}, {pr.monthCount} মাস × ৳{Number(pr.perMonthAmount || 0).toLocaleString("bn-BD")})</span>
                              <span className="font-medium text-foreground">৳{Number(pr.monthlyAmount).toLocaleString("bn-BD")}</span>
                            </div>
                          )}
                          {Number(pr.annualAmount || 0) > 0 && (
                            <div className="flex justify-between text-[11px]">
                              <span className="text-muted-foreground">বাৎসরিক এককালীন</span>
                              <span className="font-medium text-foreground">৳{Number(pr.annualAmount).toLocaleString("bn-BD")}</span>
                            </div>
                          )}
                          {Object.entries(specialAmounts).map(([title, amt]) => (
                            <div key={title} className="flex justify-between text-[11px]">
                              <span className="text-muted-foreground">{title}</span>
                              <span className="font-medium text-foreground">৳{Number(amt || 0).toLocaleString("bn-BD")}</span>
                            </div>
                          ))}
                        </div>
                        <div className="mt-2 flex items-center gap-3">
                          {pr.receiptUrl && (
                            <button
                              onClick={() => setShowImageDialog({ url: pr.receiptUrl, title: `রিসিপ্ট #${pr.receiptNumber}` })}
                              className="text-[11px] text-primary hover:underline flex items-center gap-1"
                            >
                              <Image className="h-3 w-3" /> রিসিপ্ট দেখুন
                            </button>
                          )}
                          <InvoiceDownload
                            record={pr}
                            orgName={settings?.orgName || ""}
                            samitiCode={samitiCode}
                            memberName={member?.name}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Special Dues Payment History */}
            {(() => {
              const specialPayments = specialDues.flatMap(sd => {
                const payments = Array.isArray(sd.payments) ? sd.payments : (() => { try { return JSON.parse(sd.payments as any) || []; } catch { return []; } })();
                return payments.map((p: any) => ({
                  ...p,
                  dueTitle: sd.title,
                  totalAmount: sd.totalAmount,
                }));
              }).sort((a: any, b: any) => (b.paidDate || "").localeCompare(a.paidDate || ""));

              if (specialPayments.length === 0) return null;

              return (
                <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
                  <div className="p-3 border-b border-border/50">
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <FileText className="h-4 w-4 text-accent" />
                      বিশেষ এককালীন চাঁদা রিসিপ্ট ({specialPayments.length})
                    </h3>
                  </div>
                  <div className="divide-y divide-border/30">
                    {specialPayments.map((sp: any, idx: number) => (
                      <div key={idx} className="px-4 py-3">
                        <div className="flex items-start justify-between mb-1">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-foreground">{sp.dueTitle}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {sp.paidDate ? formatBDShortDate(sp.paidDate) : "—"} • গ্রহীতা: {sp.receiver || "—"}
                              {sp.receiptNumber ? ` • রিসিপ্ট #${sp.receiptNumber}` : ""}
                            </p>
                          </div>
                          <p className="text-sm font-bold text-success">৳{Number(sp.amount || 0).toLocaleString("bn-BD")}</p>
                        </div>
                        {sp.receiptUrl && (
                          <button
                            onClick={() => setShowImageDialog({ url: sp.receiptUrl, title: `${sp.dueTitle} রিসিপ্ট` })}
                            className="mt-1 text-[11px] text-primary hover:underline flex items-center gap-1"
                          >
                            <Image className="h-3 w-3" /> রিসিপ্ট দেখুন
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Withdrawal History */}
            {withdrawals.length > 0 && (
              <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
                <div className="p-3 border-b border-border/50">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <ArrowDownCircle className="h-4 w-4 text-warning" />
                    উত্তোলন হিস্ট্রি ({withdrawals.length})
                  </h3>
                </div>
                <div className="divide-y divide-border/30">
                  {[...withdrawals].sort((a, b) => (b.date || b.createdAt || "").localeCompare(a.date || a.createdAt || "")).map((w) => (
                    <div key={w.id} className="px-4 py-3">
                      <div className="flex items-start justify-between mb-1">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-foreground">উত্তোলন</p>
                          <p className="text-[11px] text-muted-foreground">
                            {w.date ? formatBDShortDate(w.date) : "—"} • অ্যাডমিন: {w.adminName || "—"}
                          </p>
                          {w.note && <p className="text-[11px] text-muted-foreground mt-0.5">নোট: {w.note}</p>}
                        </div>
                        <p className="text-sm font-bold text-warning">৳{Number(w.amount || 0).toLocaleString("bn-BD")}</p>
                      </div>
                      {w.applicationUrl && (
                        <button
                          onClick={() => setShowImageDialog({ url: w.applicationUrl, title: "আবেদনপত্র" })}
                          className="mt-1 text-[11px] text-primary hover:underline flex items-center gap-1"
                        >
                          <Image className="h-3 w-3" /> আবেদনপত্র দেখুন
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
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

      {/* Withdrawal Dialog */}
      {showWithdrawalDialog && (
        <Dialog open={showWithdrawalDialog} onOpenChange={setShowWithdrawalDialog}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="text-sm">উত্তোলন ফর্ম</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">অ্যাডমিন নির্বাচন *</Label>
                {/* অ্যাডমিন লগইন থাকলে ফিক্সড, অ্যাডমিনিস্ট্রেটর হলে সিলেক্ট */}
                {currentUser?.role === "admin" ? (
                    <Input value={currentUser?.name || ""} disabled className="bg-muted" />
                ) : (
                  <Select value={withdrawalAdmin} onValueChange={setWithdrawalAdmin}>
                    <SelectTrigger><SelectValue placeholder="অ্যাডমিন নির্বাচন করুন" /></SelectTrigger>
                    <SelectContent>
                      {adminMembers.map((a) => (
                        <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="space-y-1">
                <Label className="text-xs">মোট জমা (নির্ধারিত)</Label>
                <div className="rounded-lg bg-success/10 px-3 py-2 text-center">
                  <p className="text-sm font-bold text-success">
                    ৳{(() => {
                      const totalMonthlyPaid = monthlyDues.filter(d => d.status === "paid").reduce((s, d) => s + d.amount, 0);
                      const totalAnnualPaid = annualDues.reduce((sum, d) => {
                        if (d.payments && d.payments.length > 0) return sum + d.payments.reduce((s, p) => s + p.amount, 0);
                        return sum + (d.amount || 0);
                      }, 0);
                      const totalSpecialPaid = specialDues.reduce((sum, d) => {
                        if (d.payments && d.payments.length > 0) return sum + d.payments.reduce((s, p) => s + p.amount, 0);
                        return sum + (d.amount || 0);
                      }, 0);
                      return (totalMonthlyPaid + totalAnnualPaid + totalSpecialPaid).toLocaleString("bn-BD");
                    })()}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">মোট উত্তোলিত</Label>
                <div className="rounded-lg bg-warning/10 px-3 py-2 text-center">
                  <p className="text-sm font-bold text-warning">
                    ৳{withdrawals.reduce((sum, w) => sum + Number(w.amount || 0), 0).toLocaleString("bn-BD")}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">সর্বোচ্চ উত্তোলনযোগ্য</Label>
                <div className="rounded-lg bg-primary/10 px-3 py-2 text-center">
                  <p className="text-sm font-bold text-primary">
                    ৳{(() => {
                      const totalMonthlyPaid = monthlyDues.filter(d => d.status === "paid").reduce((s, d) => s + d.amount, 0);
                      const totalAnnualPaid = annualDues.reduce((sum, d) => {
                        if (d.payments && d.payments.length > 0) return sum + d.payments.reduce((s, p) => s + p.amount, 0);
                        return sum + (d.amount || 0);
                      }, 0);
                      const totalSpecialPaid = specialDues.reduce((sum, d) => {
                        if (d.payments && d.payments.length > 0) return sum + d.payments.reduce((s, p) => s + p.amount, 0);
                        return sum + (d.amount || 0);
                      }, 0);
                      const totalDeposited = totalMonthlyPaid + totalAnnualPaid + totalSpecialPaid;
                      const totalWithdrawn = withdrawals.reduce((sum, w) => sum + Number(w.amount || 0), 0);
                      return Math.max(0, totalDeposited - totalWithdrawn).toLocaleString("bn-BD");
                    })()}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">উত্তোলনের পরিমাণ (৳) *</Label>
                <Input
                  type="number"
                  value={withdrawalAmount}
                  onChange={(e) => setWithdrawalAmount(e.target.value)}
                  placeholder="টাকার পরিমাণ"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">নোট</Label>
                <Input
                  value={withdrawalNote}
                  onChange={(e) => setWithdrawalNote(e.target.value)}
                  placeholder="বিস্তারিত নোট (ঐচ্ছিক)"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">আবেদনপত্র আপলোড</Label>
                <FileUpload
                  label="আবেদনপত্র"
                  currentUrl={withdrawalAppUrl}
                  memberId={member.memberId}
                  fileType="withdrawalApp"
                  onUploadComplete={(url) => setWithdrawalAppUrl(url)}
                />
              </div>

              <Button
                className="w-full"
                disabled={withdrawalSaving || !withdrawalAmount || !withdrawalAdmin}
                onClick={async () => {
                  setWithdrawalSaving(true);
                  try {
                    const selectedAdmin = adminMembers.find(a => a.id === withdrawalAdmin);
                    const totalMonthlyPaid = monthlyDues.filter(d => d.status === "paid").reduce((s, d) => s + d.amount, 0);
                    const totalAnnualPaid = annualDues.reduce((sum, d) => {
                      if (d.payments && d.payments.length > 0) return sum + d.payments.reduce((s, p) => s + p.amount, 0);
                      return sum + (d.amount || 0);
                    }, 0);
                    const totalSpecialPaid = specialDues.reduce((sum, d) => {
                      if (d.payments && d.payments.length > 0) return sum + d.payments.reduce((s, p) => s + p.amount, 0);
                      return sum + (d.amount || 0);
                    }, 0);
                    const totalDeposited = totalMonthlyPaid + totalAnnualPaid + totalSpecialPaid;
                    const totalWithdrawn = withdrawals.reduce((sum, w) => sum + Number(w.amount || 0), 0);
                    const maxWithdrawable = totalDeposited - totalWithdrawn;

                    if (Number(withdrawalAmount) > maxWithdrawable) {
                      toast({ title: "ত্রুটি", description: `সর্বোচ্চ উত্তোলনযোগ্য ৳${maxWithdrawable.toLocaleString("bn-BD")}। জমার চেয়ে বেশি উত্তোলন করা যাবে না।`, variant: "destructive" });
                      setWithdrawalSaving(false);
                      return;
                    }

                    await addWithdrawal({
                      memberId: id!,
                      amount: Number(withdrawalAmount),
                      totalDeposited: totalDeposited,
                      adminId: withdrawalAdmin,
                      adminName: selectedAdmin?.name || "",
                      applicationUrl: withdrawalAppUrl,
                      note: withdrawalNote,
                      date: new Date().toISOString().split("T")[0],
                    });

                    queryClient.invalidateQueries({ queryKey: ["withdrawals", id] });
                    toast({ title: "সফল!", description: "উত্তোলন রেকর্ড সংরক্ষিত হয়েছে" });
                    setShowWithdrawalDialog(false);
                    setWithdrawalAmount("");
                    setWithdrawalAdmin("");
                    setWithdrawalNote("");
                    setWithdrawalAppUrl("");
                  } catch (err) {
                    toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "উত্তোলন সেভ করা যায়নি", variant: "destructive" });
                  } finally {
                    setWithdrawalSaving(false);
                  }
                }}
              >
                {withdrawalSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ArrowDownCircle className="h-4 w-4 mr-2" />}
                {withdrawalSaving ? "সংরক্ষণ হচ্ছে..." : "উত্তোলন সংরক্ষণ করুন"}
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
