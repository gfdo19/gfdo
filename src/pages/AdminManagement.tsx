import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, Shield, ShieldCheck, Plus, Search, Phone, ChevronRight,
  Users, Eye, Loader2, ToggleLeft, ToggleRight, UserPlus, UserMinus, FolderOpen, Edit, Save
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getMembers, getGroups, addMember, updateMember, isConfigured } from "@/lib/googleSheets";
import { isAdministrator } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import type { Member } from "@/lib/types";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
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
  const [showPromote, setShowPromote] = useState(false);
  const [showEditAdmin, setShowEditAdmin] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<Member | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [form, setForm] = useState({
    name: "", phone: "", email: "", dateOfBirth: "",
    username: "", password: "", nomineeName: "", nomineePhone: "",
    nomineeNid: "", nomineeRelationship: "",
  });

  const { data: allMembers = [], isLoading } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const { data: groups = [] } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
    enabled: configured,
  });

  const admins = configured
    ? allMembers.filter(m => m.role === "admin")
    : mockAdmins;

  const regularMembers = allMembers.filter(m => m.role === "member");

  const filtered = admins.filter(a =>
    a.name.toLowerCase().includes(search.toLowerCase()) || a.phone.includes(search)
  );

  const getMemberCount = (adminId: string) =>
    allMembers.filter(m => m.assignedAdmin === adminId && m.role === "member").length;

  const getAdminGroups = (admin: Member): string[] =>
    admin.group ? admin.group.split(",").map(g => g.trim()).filter(Boolean) : [];

  const toggleGroup = (groupName: string) => {
    setSelectedGroups(prev =>
      prev.includes(groupName) ? prev.filter(g => g !== groupName) : [...prev, groupName]
    );
  };

  const addMutation = useMutation({
    mutationFn: (member: Omit<Member, "id">) => addMember(member),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      toast({ title: "সফল!", description: "নতুন অ্যাডমিন যোগ করা হয়েছে" });
      setShowAdd(false);
      setSelectedGroups([]);
      setForm({ name: "", phone: "", email: "", dateOfBirth: "", username: "", password: "", nomineeName: "", nomineePhone: "", nomineeNid: "", nomineeRelationship: "" });
    },
    onError: (err) => {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "যোগ করা যায়নি", variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Member> }) => updateMember(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
    },
    onError: (err) => {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "আপডেট করা যায়নি", variant: "destructive" });
    },
  });

  const handleAddAdmin = () => {
    if (!form.name || !form.phone || !form.username || !form.password) {
      toast({ title: "ত্রুটি", description: "নাম, ফোন, ইউজারনেম ও পাসওয়ার্ড আবশ্যক", variant: "destructive" });
      return;
    }
    if (selectedGroups.length === 0) {
      toast({ title: "ত্রুটি", description: "কমপক্ষে একটি দল নির্বাচন আবশ্যক", variant: "destructive" });
      return;
    }
    const newMemberId = generateMemberId(allMembers.length > 0 ? allMembers : mockAdmins);
    addMutation.mutate({
      memberId: newMemberId,
      name: form.name, phone: form.phone, email: form.email,
      photo: "", nidCard: "", dateOfBirth: form.dateOfBirth,
      group: selectedGroups.join(", "),
      assignedAdmin: "",
      nominee: { name: form.nomineeName, phone: form.nomineePhone, nidCard: form.nomineeNid, relationship: form.nomineeRelationship },
      username: form.username, password: form.password,
      role: "admin", avatar: form.name.charAt(0),
      joinDate: new Date().toISOString().split("T")[0],
      active: true, agreementPaper: "",
    });
  };

  const handlePromoteMember = (member: Member) => {
    if (selectedGroups.length === 0) {
      toast({ title: "ত্রুটি", description: "কমপক্ষে একটি দল নির্বাচন করুন", variant: "destructive" });
      return;
    }
    updateMutation.mutate(
      { id: member.id, data: { role: "admin", group: selectedGroups.join(", "), assignedAdmin: "" } },
      {
        onSuccess: () => {
          toast({ title: "সফল!", description: `${member.name} কে অ্যাডমিন পদে উন্নীত করা হয়েছে` });
          setShowPromote(false);
          setSelectedGroups([]);
        },
      }
    );
  };

  const handleDemoteAdmin = (admin: Member) => {
    if (!confirm(`${admin.name} কে সাধারণ সদস্যে পরিবর্তন করতে চান?`)) return;
    updateMutation.mutate(
      { id: admin.id, data: { role: "member" } },
      {
        onSuccess: () => {
          toast({ title: "সফল!", description: `${admin.name} কে সাধারণ সদস্যে পরিবর্তন করা হয়েছে` });
        },
      }
    );
  };

  const handleEditAdminOpen = (admin: Member) => {
    setEditingAdmin(admin);
    setForm({
      name: admin.name,
      phone: admin.phone,
      email: admin.email,
      dateOfBirth: admin.dateOfBirth,
      username: admin.username,
      password: admin.password,
      nomineeName: admin.nominee?.name || "",
      nomineePhone: admin.nominee?.phone || "",
      nomineeNid: admin.nominee?.nidCard || "",
      nomineeRelationship: admin.nominee?.relationship || "",
    });
    setSelectedGroups(getAdminGroups(admin));
    setShowEditAdmin(true);
  };

  const handleSaveEditAdmin = () => {
    if (!form.name || !form.phone) {
      toast({ title: "ত্রুটি", description: "নাম ও ফোন আবশ্যক", variant: "destructive" });
      return;
    }
    if (!editingAdmin) return;

    updateMutation.mutate(
      {
        id: editingAdmin.id,
        data: {
          name: form.name,
          phone: form.phone,
          email: form.email,
          dateOfBirth: form.dateOfBirth,
          username: form.username,
          password: form.password,
          group: selectedGroups.join(", "),
          nominee: {
            name: form.nomineeName,
            phone: form.nomineePhone,
            nidCard: form.nomineeNid,
            relationship: form.nomineeRelationship,
          },
        },
      },
      {
        onSuccess: () => {
          toast({ title: "সফল!", description: "অ্যাডমিন তথ্য আপডেট হয়েছে" });
          setShowEditAdmin(false);
          setEditingAdmin(null);
          setSelectedGroups([]);
        },
      }
    );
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
              <span className="text-lg font-bold text-foreground">{regularMembers.length}</span>
            </div>
            <p className="text-[10px] text-muted-foreground">মোট সদস্য</p>
          </div>
        </div>

        {/* Search, Promote & Add */}
        <div className="mb-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="অ্যাডমিন খুঁজুন..." className="h-10 pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>

          {/* Promote Member Dialog */}
          <Dialog open={showPromote} onOpenChange={(v) => { setShowPromote(v); if (!v) setSelectedGroups([]); }}>
            <DialogTrigger asChild>
              <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" title="সদস্যকে অ্যাডমিন বানান">
                <UserPlus className="h-4 w-4" />
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md p-0">
              <DialogHeader className="p-4 pb-0">
                <DialogTitle className="flex items-center gap-2">
                  <UserPlus className="h-5 w-5 text-primary" />
                  সদস্যকে অ্যাডমিনে উন্নীত করুন
                </DialogTitle>
              </DialogHeader>
              <ScrollArea className="max-h-[70vh] px-4 pb-4">
                <div className="space-y-4 pt-2">
                  {/* Group Selection */}
                  <div className="space-y-1.5">
                    <Label>দল নির্বাচন করুন (একাধিক) *</Label>
                    <div className="rounded-lg border border-border/50 p-3 space-y-2">
                      {groups.length > 0 ? groups.map(g => (
                        <label key={g.id} className="flex items-center gap-2 cursor-pointer">
                          <Checkbox
                            checked={selectedGroups.includes(g.name)}
                            onCheckedChange={() => toggleGroup(g.name)}
                          />
                          <span className="text-sm">{g.name}</span>
                        </label>
                      )) : (
                        <p className="text-xs text-muted-foreground">কোনো দল তৈরি হয়নি</p>
                      )}
                    </div>
                    </div>
                  </div>

                  {/* Member list to promote */}
                  <div className="space-y-1.5">
                    <Label>সদস্য নির্বাচন করুন</Label>
                    <div className="space-y-1.5">
                      {regularMembers.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-4">কোনো সাধারণ সদস্য নেই</p>
                      ) : (
                        regularMembers.map(m => (
                          <div key={m.id} className="flex items-center justify-between rounded-lg border border-border/50 p-2.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="flex h-8 w-8 items-center justify-center rounded-full gradient-primary text-xs font-bold text-primary-foreground shrink-0">
                                {m.name.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{m.name}</p>
                                <p className="text-[10px] text-muted-foreground">#{m.memberId} • {m.group}</p>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs h-7 shrink-0"
                              disabled={selectedGroups.length === 0 || updateMutation.isPending}
                              onClick={() => handlePromoteMember(m)}
                            >
                              <Shield className="h-3 w-3 mr-1" />
                              অ্যাডমিন করুন
                            </Button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </ScrollArea>
            </DialogContent>
          </Dialog>

          {/* Add New Admin Dialog */}
          <Dialog open={showAdd} onOpenChange={(v) => { setShowAdd(v); if (!v) setSelectedGroups([]); }}>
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
                      <div className="space-y-1">
                        <Label>জন্ম তারিখ</Label>
                        <Input type="date" value={form.dateOfBirth} onChange={(e) => updateForm("dateOfBirth", e.target.value)} />
                      </div>
                    </div>
                  </div>

                  {/* Multi-Group Selection */}
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">দায়িত্বপ্রাপ্ত দল *</p>
                  <div className="rounded-lg border border-border/50 p-3 space-y-2">
                    {groups.length > 0 ? groups.map(g => (
                      <label key={g.id} className="flex items-center gap-2 cursor-pointer">
                        <Checkbox
                          checked={selectedGroups.includes(g.name)}
                          onCheckedChange={() => toggleGroup(g.name)}
                        />
                        <span className="text-sm">{g.name}</span>
                        <span className="text-[9px] bg-secondary rounded-full px-2 py-0.5 ml-auto">{g.startDate}</span>
                      </label>
                    )) : (
                      <p className="text-xs text-muted-foreground">আগে দল/সেকশন তৈরি করুন</p>
                    )}
                      {selectedGroups.length > 0 && (
                        <p className="text-[10px] text-primary mt-1">
                          ✓ {selectedGroups.length}টি দল নির্বাচিত: {selectedGroups.join(", ")}
                        </p>
                      )}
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
                          <Input placeholder="স্ত্রী/পুত্র..." value={form.nomineeRelationship} onChange={(e) => updateForm("nomineeRelationship", e.target.value)} />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">অ্যাকাউন্ট তথ্য</p>
                    <div className="space-y-2.5 rounded-lg border border-border/50 p-3">
                      <div className="space-y-1">
                        <Label>ইউজারনেম *</Label>
                        <Input placeholder="ইউজারনেম" value={form.username} onChange={(e) => updateForm("username", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label>পাসওয়ার্ড *</Label>
                        <Input type="password" placeholder="পাসওয়ার্ড" value={form.password} onChange={(e) => updateForm("password", e.target.value)} />
                      </div>
                    </div>
                  </div>

                  <Button onClick={handleAddAdmin} className="w-full h-11" disabled={addMutation.isPending}>
                    {addMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
                    {addMutation.isPending ? "যোগ করছে..." : "অ্যাডমিন যোগ করুন"}
                  </Button>
                </div>
              </ScrollArea>
            </DialogContent>
          </Dialog>
        </div>

        {/* Edit Admin Dialog */}
        <Dialog open={showEditAdmin} onOpenChange={(v) => { setShowEditAdmin(v); if (!v) { setEditingAdmin(null); setSelectedGroups([]); } }}>
          <DialogContent className="max-w-md p-0">
            <DialogHeader className="p-4 pb-0">
              <DialogTitle className="flex items-center gap-2">
                <Edit className="h-5 w-5 text-primary" />
                অ্যাডমিনের তথ্য সম্পাদনা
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
                    <div className="space-y-1">
                      <Label>জন্ম তারিখ</Label>
                      <Input type="date" value={form.dateOfBirth} onChange={(e) => updateForm("dateOfBirth", e.target.value)} />
                    </div>
                  </div>
                </div>

                {/* Multi-Group Selection */}
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">দায়িত্বপ্রাপ্ত দল *</p>
                  <div className="rounded-lg border border-border/50 p-3 space-y-2">
                    {groups.length > 0 ? groups.map(g => (
                      <label key={g.id} className="flex items-center gap-2 cursor-pointer">
                        <Checkbox
                          checked={selectedGroups.includes(g.name)}
                          onCheckedChange={() => toggleGroup(g.name)}
                        />
                        <span className="text-sm">{g.name}</span>
                        <Badge variant="secondary" className="text-[9px] ml-auto">{g.startDate}</Badge>
                      </label>
                    )) : (
                      <p className="text-xs text-muted-foreground">কোনো দল নেই</p>
                    )}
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
                        <Input placeholder="স্ত্রী/পুত্র..." value={form.nomineeRelationship} onChange={(e) => updateForm("nomineeRelationship", e.target.value)} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => { setShowEditAdmin(false); setEditingAdmin(null); }}>বাতিল</Button>
                  <Button className="flex-1" onClick={handleSaveEditAdmin} disabled={updateMutation.isPending}>
                    {updateMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                    {updateMutation.isPending ? "সংরক্ষণ করছে..." : "সংরক্ষণ করুন"}
                  </Button>
                </div>
              </div>
            </ScrollArea>
          </DialogContent>
        </Dialog>

        {/* Admin List */}
        {isLoading && (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}

        {!isLoading && filtered.length === 0 && (
          <div className="text-center py-8">
            <Shield className="h-12 w-12 mx-auto text-muted-foreground/30 mb-2" />
            <p className="text-xs text-muted-foreground">কোনো অ্যাডমিন পাওয়া যায়নি</p>
          </div>
        )}

        {!isLoading && filtered.map(admin => (
          <div key={admin.id} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 mb-3 animate-fade-in">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-full gradient-primary text-sm font-bold text-primary-foreground shrink-0">
                  {admin.name.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-sm truncate">{admin.name}</h3>
                  <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                    <span>#{admin.memberId}</span>
                    <span>•</span>
                    <Phone className="h-3 w-3" />
                    <span>{admin.phone}</span>
                  </div>
                  {admin.group && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {getAdminGroups(admin).map(g => (
                        <Badge key={g} variant="secondary" className="text-[9px]">{g}</Badge>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleEditAdminOpen(admin)}>
                  <Edit className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleDemoteAdmin(admin)}>
                  <UserMinus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Member count */}
            <div className="flex items-center gap-2 text-[10px] text-muted-foreground bg-muted/50 rounded-lg p-2">
              <Users className="h-3 w-3" />
              <span>{getMemberCount(admin.id)} সদস্য</span>
            </div>
          </div>
        ))}
      </div>

      <BottomNav />
    </div>
  );
};

export default AdminManagement;
