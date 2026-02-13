import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, Shield, ShieldCheck, Plus, Search, Phone, ChevronRight,
  Users, Edit2, Trash2, Eye, Loader2, ToggleLeft, ToggleRight
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getMembers, addMember, updateMember, isConfigured } from "@/lib/googleSheets";
import { isAdministrator } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import type { Member } from "@/lib/types";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

const mockAdmins: Member[] = [
  {
    id: "2", memberId: "0002", name: "করিম হোসেন", phone: "০১৮১২-৩৪৫৬৭৮",
    email: "karim@example.com", photo: "", nidCard: "", dateOfBirth: "1988-03-20",
    group: "দল-১", assignedAdmin: "", nominee: { name: "", phone: "", nidCard: "", relationship: "" },
    username: "karim", password: "", role: "admin", avatar: "ক", joinDate: "2024-01-01", active: true, agreementPaper: "",
  },
];

const generateMemberId = (members: Member[]): string => {
  const maxId = members.reduce((max, m) => {
    const num = parseInt(m.memberId || "0", 10);
    return num > max ? num : max;
  }, 0);
  return String(maxId + 1).padStart(4, "0");
};

const AdminManagement = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const administrator = isAdministrator();
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: "", phone: "", email: "", dateOfBirth: "", group: "",
    username: "", password: "", nomineeName: "", nomineePhone: "",
    nomineeNid: "", nomineeRelationship: "",
  });

  const { data: allMembers = [], isLoading } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const admins = configured
    ? allMembers.filter(m => m.role === "admin")
    : mockAdmins;

  const filtered = admins.filter(a =>
    a.name.toLowerCase().includes(search.toLowerCase()) || a.phone.includes(search)
  );

  // Count members under each admin
  const getMemberCount = (adminId: string) => {
    return allMembers.filter(m => m.assignedAdmin === adminId && m.role === "member").length;
  };

  const addMutation = useMutation({
    mutationFn: (member: Omit<Member, "id">) => addMember(member),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      toast({ title: "সফল!", description: "নতুন অ্যাডমিন যোগ করা হয়েছে" });
      setShowAdd(false);
      setForm({ name: "", phone: "", email: "", dateOfBirth: "", group: "", username: "", password: "", nomineeName: "", nomineePhone: "", nomineeNid: "", nomineeRelationship: "" });
    },
    onError: (err) => {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "যোগ করা যায়নি", variant: "destructive" });
    },
  });

  const handleAddAdmin = () => {
    if (!form.name || !form.phone || !form.username || !form.password) {
      toast({ title: "ত্রুটি", description: "নাম, ফোন, ইউজারনেম ও পাসওয়ার্ড আবশ্যক", variant: "destructive" });
      return;
    }
    const newMemberId = generateMemberId(allMembers.length > 0 ? allMembers : mockAdmins);
    addMutation.mutate({
      memberId: newMemberId,
      name: form.name, phone: form.phone, email: form.email,
      photo: "", nidCard: "", dateOfBirth: form.dateOfBirth,
      group: form.group, assignedAdmin: "",
      nominee: { name: form.nomineeName, phone: form.nomineePhone, nidCard: form.nomineeNid, relationship: form.nomineeRelationship },
      username: form.username, password: form.password,
      role: "admin", avatar: form.name.charAt(0),
      joinDate: new Date().toISOString().split("T")[0],
      active: true, agreementPaper: "",
    });
  };

  const updateForm = (key: string, value: string) => setForm(prev => ({ ...prev, [key]: value }));

  if (!administrator) {
    navigate("/dashboard");
    return null;
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <div className="gradient-hero px-4 pt-12 pb-16">
        <div className="mx-auto max-w-lg">
          <div className="flex items-center gap-3 mb-3">
            <button onClick={() => navigate("/dashboard")} className="text-primary-foreground/80 hover:text-primary-foreground">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="text-lg font-bold text-primary-foreground">অ্যাডমিন ব্যবস্থাপনা</h1>
          </div>
          <p className="text-xs text-primary-foreground/70">অ্যাডমিনদের যোগ, নিয়ন্ত্রণ ও তদারকি করুন</p>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-8">
        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
            <div className="flex items-center gap-2 mb-1">
              <Shield className="h-4 w-4 text-primary" />
              <span className="text-lg font-bold text-foreground">{admins.length}</span>
            </div>
            <p className="text-[10px] text-muted-foreground">মোট অ্যাডমিন</p>
          </div>
          <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
            <div className="flex items-center gap-2 mb-1">
              <Users className="h-4 w-4 text-info" />
              <span className="text-lg font-bold text-foreground">{allMembers.filter(m => m.role === "member").length}</span>
            </div>
            <p className="text-[10px] text-muted-foreground">মোট সদস্য</p>
          </div>
        </div>

        {/* Search & Add */}
        <div className="mb-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="অ্যাডমিন খুঁজুন..." className="h-10 pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Dialog open={showAdd} onOpenChange={setShowAdd}>
            <DialogTrigger asChild>
              <Button size="icon" className="h-10 w-10 shrink-0">
                <Plus className="h-4 w-4" />
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md p-0">
              <DialogHeader className="p-4 pb-0">
                <DialogTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-primary" />
                  নতুন অ্যাডমিন যোগ করুন
                </DialogTitle>
              </DialogHeader>
              <ScrollArea className="max-h-[70vh] px-4 pb-4">
                <div className="space-y-4 pt-2">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">ব্যক্তিগত তথ্য</p>
                    <div className="space-y-2.5 rounded-lg border border-border/50 p-3">
                      <div className="space-y-1">
                        <Label>নাম *</Label>
                        <Input placeholder="অ্যাডমিনের পূর্ণ নাম" value={form.name} onChange={(e) => updateForm("name", e.target.value)} />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label>মোবাইল *</Label>
                          <Input placeholder="০১XXXXXXXXX" value={form.phone} onChange={(e) => updateForm("phone", e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <Label>ইমেইল</Label>
                          <Input placeholder="email@example.com" value={form.email} onChange={(e) => updateForm("email", e.target.value)} />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label>জন্ম তারিখ</Label>
                          <Input type="date" value={form.dateOfBirth} onChange={(e) => updateForm("dateOfBirth", e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <Label>দল/গ্রুপ</Label>
                          <Input placeholder="দল-১" value={form.group} onChange={(e) => updateForm("group", e.target.value)} />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">নমিনি তথ্য</p>
                    <div className="space-y-2.5 rounded-lg border border-border/50 p-3">
                      <div className="space-y-1">
                        <Label>নমিনির নাম</Label>
                        <Input placeholder="নমিনির পূর্ণ নাম" value={form.nomineeName} onChange={(e) => updateForm("nomineeName", e.target.value)} />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label>নমিনির ফোন</Label>
                          <Input placeholder="০১XXXXXXXXX" value={form.nomineePhone} onChange={(e) => updateForm("nomineePhone", e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <Label>সম্পর্ক</Label>
                          <Input placeholder="যেমন: স্ত্রী, ভাই" value={form.nomineeRelationship} onChange={(e) => updateForm("nomineeRelationship", e.target.value)} />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">লগইন তথ্য</p>
                    <div className="space-y-2.5 rounded-lg border border-border/50 p-3">
                      <div className="space-y-1">
                        <Label>ইউজারনেম *</Label>
                        <Input placeholder="লগইনের জন্য ইউজারনেম" value={form.username} onChange={(e) => updateForm("username", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label>পাসওয়ার্ড *</Label>
                        <Input type="password" placeholder="পাসওয়ার্ড" value={form.password} onChange={(e) => updateForm("password", e.target.value)} />
                      </div>
                    </div>
                  </div>

                  <p className="text-[10px] text-muted-foreground text-center">
                    📸 ছবি, NID কার্ড ও এগ্রিমেন্ট পেপার প্রোফাইলে গিয়ে আপলোড করুন
                  </p>

                  <Button onClick={handleAddAdmin} className="w-full h-11" disabled={addMutation.isPending}>
                    {addMutation.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> যোগ হচ্ছে...</> : "অ্যাডমিন যোগ করুন"}
                  </Button>
                </div>
              </ScrollArea>
            </DialogContent>
          </Dialog>
        </div>

        {/* Admin List */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}

        <div className="space-y-2.5">
          {filtered.map((admin) => (
            <div
              key={admin.id}
              className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl gradient-primary text-sm font-bold text-primary-foreground">
                  {admin.avatar || admin.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-foreground truncate">{admin.name}</h3>
                    <Badge variant="outline" className="text-[9px] font-mono shrink-0">#{admin.memberId}</Badge>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                    <Phone className="h-3 w-3" />
                    <span>{admin.phone}</span>
                  </div>
                  <div className="flex items-center gap-3 mt-2">
                    <Badge className="text-[9px] bg-primary/10 text-primary border-0">
                      <Shield className="h-2.5 w-2.5 mr-1" />
                      অ্যাডমিন
                    </Badge>
                    <span className="text-[10px] text-muted-foreground">
                      <Users className="h-3 w-3 inline mr-0.5" />
                      {getMemberCount(admin.id)} সদস্য
                    </span>
                    <span className={`text-[10px] flex items-center gap-0.5 ${admin.active ? "text-success" : "text-destructive"}`}>
                      {admin.active ? <ToggleRight className="h-3 w-3" /> : <ToggleLeft className="h-3 w-3" />}
                      {admin.active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                    </span>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  onClick={() => navigate(`/members/${admin.id}`)}
                >
                  <Eye className="h-4 w-4" />
                </Button>
              </div>

              {/* Admin's members preview */}
              {configured && getMemberCount(admin.id) > 0 && (
                <div className="mt-3 pt-3 border-t border-border/30">
                  <p className="text-[10px] text-muted-foreground mb-1.5">অধীনস্থ সদস্য:</p>
                  <div className="flex flex-wrap gap-1">
                    {allMembers.filter(m => m.assignedAdmin === admin.id && m.role === "member").slice(0, 5).map(m => (
                      <span key={m.id} className="text-[9px] bg-secondary rounded-full px-2 py-0.5">{m.name}</span>
                    ))}
                    {getMemberCount(admin.id) > 5 && (
                      <span className="text-[9px] bg-muted rounded-full px-2 py-0.5 text-muted-foreground">
                        +{getMemberCount(admin.id) - 5} আরও
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
          {!isLoading && filtered.length === 0 && (
            <p className="text-center text-sm text-muted-foreground py-8">কোনো অ্যাডমিন পাওয়া যায়নি</p>
          )}
        </div>
      </div>

      <BottomNav />
    </div>
  );
};

export default AdminManagement;
