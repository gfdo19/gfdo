import { useState, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { sortMembers } from "@/lib/memberSort";
import { Search, Plus, Phone, ChevronRight, Loader2, User, Shield, ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getMembers, getGroups, addMember, isConfigured } from "@/lib/googleSheets";
import { getDriveImageUrl } from "@/lib/driveImage";
import { isAdmin, isAdministrator, getAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import type { Member, UserRole } from "@/lib/types";
import { DESIGNATION_OPTIONS } from "@/lib/types";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";

const mockMembers: Member[] = [
  {
    id: "1", memberId: "0001", name: "রহিম উদ্দিন", phone: "০১৭১১-১২৩৪৫৬", email: "", photo: "", nidCard: "",
    dateOfBirth: "", group: "দল-১", assignedAdmin: "", nominee: { name: "", phone: "", nidCard: "", relationship: "" },
    username: "", password: "", role: "member", avatar: "র", joinDate: "", active: true, agreementPaper: "",
  },
  {
    id: "2", memberId: "0002", name: "করিম হোসেন", phone: "০১৮১২-৩৪৫৬৭৮", email: "", photo: "", nidCard: "",
    dateOfBirth: "", group: "দল-২", assignedAdmin: "", nominee: { name: "", phone: "", nidCard: "", relationship: "" },
    username: "", password: "", role: "admin", avatar: "ক", joinDate: "", active: true, agreementPaper: "",
  },
];

const emptyForm = {
  name: "", phone: "", email: "", dateOfBirth: "", group: "",
  username: "", password: "", role: "member" as UserRole,
  assignedAdmin: "", designation: "সাধারণ সদস্য", shares: "1",
  nomineeName: "", nomineePhone: "", nomineeNid: "", nomineeRelationship: "",
  addFee: "", addFeeReceipt: "",
};

const roleLabels: Record<UserRole, string> = {
  administrator: "অ্যাডমিনিস্ট্রেটর",
  admin: "অ্যাডমিন",
  member: "সদস্য",
};

const RoleIcon = ({ role }: { role: UserRole }) => {
  if (role === "administrator") return <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />;
  if (role === "admin") return <Shield className="h-3.5 w-3.5 text-primary" />;
  return <User className="h-3.5 w-3.5 text-muted-foreground" />;
};

const generateMemberId = (members: Member[]): string => {
  const maxId = members.reduce((max, m) => {
    const num = parseInt(m.memberId || "0", 10);
    return num > max ? num : max;
  }, 0);
  return String(maxId + 1).padStart(4, "0");
};

/** Check if an admin manages a given group (supports comma-separated groups) */
const adminManagesGroup = (admin: Member, groupName: string): boolean => {
  if (!admin.group || !groupName) return false;
  const adminGroups = admin.group.split(",").map(g => g.trim());
  return adminGroups.includes(groupName);
};

const Members = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [activeGroup, setActiveGroup] = useState("সব");
  const [activeStatus, setActiveStatus] = useState("সব");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const admin = isAdmin();
  const administrator = isAdministrator();

  const { data: members = [], isLoading } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const { data: groups = [] } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
    enabled: configured,
  });

  const addMutation = useMutation({
    mutationFn: (member: Omit<Member, "id">) => addMember(member),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      toast({ title: "সফল!", description: "নতুন সদস্য যোগ করা হয়েছে" });
      setShowAdd(false);
      setForm(emptyForm);
    },
    onError: (err) => {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "সদস্য যোগ করা যায়নি", variant: "destructive" });
    },
  });

  const user = getAuth();
  const allDisplayMembers = configured ? members : mockMembers;
  
  // Admin sees only their assigned members; administrator sees all
  const displayMembers = useMemo(() => (admin && !administrator)
    ? allDisplayMembers.filter(m => m.assignedAdmin === user?.id || m.assignedAdmin === user?.memberId || m.id === user?.id)
    : allDisplayMembers,
    [admin, administrator, allDisplayMembers, user]
  );

  // Build group filter tabs from groups API + fallback
  const groupNames = useMemo(() => groups.length > 0
    ? groups.map(g => g.name)
    : [...new Set(displayMembers.map(m => m.group).filter(Boolean))],
    [groups, displayMembers]
  );
  const filterTabs = useMemo(() => ["সব", ...groupNames], [groupNames]);

  // Admins filtered by selected group in form
  const adminsForSelectedGroup = useMemo(() => displayMembers.filter(m =>
    (m.role === "admin" || m.role === "administrator") &&
    (form.group ? adminManagesGroup(m, form.group) : true)
  ), [displayMembers, form.group]);

  const statusTabs = [
    { label: "সব", value: "সব" },
    { label: "একটিভ", value: "active" },
    { label: "ইনঅ্যাক্টিভ", value: "inactive" },
    { label: "লিভ", value: "leave" },
  ];

  const filtered = useMemo(() => {
    const list = displayMembers.filter((m) => {
      const matchSearch = String(m.name || "").toLowerCase().includes(search.toLowerCase()) || String(m.phone || "").includes(search) || String(m.memberId || "").includes(search);
      const matchGroup = activeGroup === "সব" || m.group === activeGroup;
      const memberStatus = m.memberStatus || "active";
      const matchStatus = activeStatus === "সব" || memberStatus === activeStatus;
      return matchSearch && matchGroup && matchStatus;
    });

    // Sort: admins first, then by status (active → inactive → leave), then by memberId
    const statusOrder: Record<string, number> = { active: 1, inactive: 2, leave: 3 };
    const roleOrder: Record<string, number> = { administrator: 0, admin: 0, member: 1 };

    return list.sort((a, b) => {
      const roleA = roleOrder[a.role] ?? 1;
      const roleB = roleOrder[b.role] ?? 1;
      if (roleA !== roleB) return roleA - roleB;

      const statusA = statusOrder[a.memberStatus || "active"] ?? 1;
      const statusB = statusOrder[b.memberStatus || "active"] ?? 1;
      if (statusA !== statusB) return statusA - statusB;

      const idA = parseInt(a.memberId || "9999", 10);
      const idB = parseInt(b.memberId || "9999", 10);
      return idA - idB;
    });
  }, [displayMembers, search, activeGroup, activeStatus]);

  const handleAddMember = () => {
    if (!form.name || !form.phone || !form.username || !form.password) {
      toast({ title: "ত্রুটি", description: "নাম, ফোন, ইউজারনেম ও পাসওয়ার্ড আবশ্যক", variant: "destructive" });
      return;
    }
    if (!form.group) {
      toast({ title: "ত্রুটি", description: "দল/সেকশন নির্বাচন আবশ্যক", variant: "destructive" });
      return;
    }
    if (form.role === "member" && !form.assignedAdmin) {
      toast({ title: "ত্রুটি", description: "অ্যাডমিন নির্বাচন আবশ্যক", variant: "destructive" });
      return;
    }
    // Validate admin-group match
    if (form.role === "member" && form.assignedAdmin) {
      const selectedAdmin = displayMembers.find(m => m.id === form.assignedAdmin);
      if (selectedAdmin && !adminManagesGroup(selectedAdmin, form.group)) {
        toast({ title: "ত্রুটি", description: "নির্বাচিত অ্যাডমিন এই দলে কাজ করেন না", variant: "destructive" });
        return;
      }
    }

    const newMemberId = generateMemberId(displayMembers);
    addMutation.mutate({
      memberId: newMemberId,
      name: form.name,
      phone: form.phone,
      email: form.email,
      photo: "",
      nidCard: "",
      dateOfBirth: form.dateOfBirth,
      group: form.group,
      assignedAdmin: form.assignedAdmin,
      designation: form.designation || "সাধারণ সদস্য",
      shares: parseInt(form.shares) || 1,
      nominee: {
        name: form.nomineeName,
        phone: form.nomineePhone,
        nidCard: form.nomineeNid,
        relationship: form.nomineeRelationship,
      },
      username: form.username,
      password: form.password,
      role: form.role,
      avatar: form.name.charAt(0),
      joinDate: new Date().toISOString().split("T")[0],
      active: true,
      agreementPaper: "",
      addFee: form.addFee ? Number(form.addFee) : undefined,
      addFeeReceipt: form.addFeeReceipt || undefined,
    });
  };

  const updateForm = (key: string, value: string) => {
    setForm((prev) => {
      const updated = { ...prev, [key]: value };
      // Reset admin selection when group changes
      if (key === "group") {
        updated.assignedAdmin = "";
      }
      return updated;
    });
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="সদস্য তালিকা" subtitle={`মোট ${filtered.length} জন সদস্য`} />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Search & Add */}
        <div className="mb-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="নাম, ফোন বা আইডি দিয়ে খুঁজুন..."
              className="h-10 pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {administrator && (
            <Dialog open={showAdd} onOpenChange={setShowAdd}>
              <DialogTrigger asChild>
                <Button size="icon" className="h-10 w-10 shrink-0">
                  <Plus className="h-4 w-4" />
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md p-0">
                <DialogHeader className="p-4 pb-0">
                  <DialogTitle>নতুন সদস্য যোগ করুন</DialogTitle>
                </DialogHeader>
                <ScrollArea className="max-h-[70vh] px-4 pb-4">
                  <div className="space-y-4 pt-2">
                    {/* Basic Info */}
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">ব্যক্তিগত তথ্য</p>
                      <div className="space-y-2.5 rounded-lg border border-border/50 p-3">
                        <div className="space-y-1">
                          <Label>নাম *</Label>
                          <Input placeholder="সদস্যের পূর্ণ নাম" value={form.name} onChange={(e) => updateForm("name", e.target.value)} />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label>মোবাইল নম্বর *</Label>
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

                    {/* Group & Admin Assignment */}
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">দল ও দায়িত্ব</p>
                      <div className="space-y-2.5 rounded-lg border border-border/50 p-3">
                        <div className="space-y-1">
                          <Label>দল/সেকশন *</Label>
                          <Select value={form.group} onValueChange={(v) => updateForm("group", v)}>
                            <SelectTrigger><SelectValue placeholder="দল নির্বাচন করুন" /></SelectTrigger>
                            <SelectContent>
                              {groupNames.map((g) => (
                                <SelectItem key={g} value={g}>{g}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {administrator && (
                          <div className="space-y-1">
                            <Label>ভূমিকা</Label>
                            <Select value={form.role} onValueChange={(v) => updateForm("role", v)}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="administrator">অ্যাডমিনিস্ট্রেটর</SelectItem>
                                <SelectItem value="admin">অ্যাডমিন</SelectItem>
                                <SelectItem value="member">সদস্য</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        <div className="space-y-1">
                          <Label>উপাধি</Label>
                          <Select value={form.designation} onValueChange={(v) => updateForm("designation", v)}>
                            <SelectTrigger><SelectValue placeholder="উপাধি নির্বাচন করুন" /></SelectTrigger>
                            <SelectContent>
                              {DESIGNATION_OPTIONS.map((d) => (
                                <SelectItem key={d} value={d}>{d}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label>শেয়ার সংখ্যা</Label>
                          <Select value={form.shares} onValueChange={(v) => updateForm("shares", v)}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1">১ শেয়ার</SelectItem>
                              <SelectItem value="2">২ শেয়ার</SelectItem>
                              <SelectItem value="3">৩ শেয়ার</SelectItem>
                            </SelectContent>
                          </Select>
                          <p className="text-[10px] text-muted-foreground">বেশি শেয়ারে সব চাঁদা গুণিতক হবে</p>
                        </div>

                        {form.role === "member" && (
                          <div className="space-y-1">
                            <Label>কোন অ্যাডমিনের অধীনে *</Label>
                            <Select value={form.assignedAdmin} onValueChange={(v) => updateForm("assignedAdmin", v)}>
                              <SelectTrigger><SelectValue placeholder={form.group ? "অ্যাডমিন নির্বাচন করুন" : "আগে দল নির্বাচন করুন"} /></SelectTrigger>
                              <SelectContent>
                                {adminsForSelectedGroup.length === 0 ? (
                                  <div className="px-2 py-3 text-xs text-muted-foreground text-center">
                                    {form.group ? "এই দলে কোনো অ্যাডমিন নেই" : "আগে দল নির্বাচন করুন"}
                                  </div>
                                ) : (
                                  adminsForSelectedGroup.map((a) => (
                                    <SelectItem key={a.id} value={a.id}>{a.name} ({roleLabels[a.role]})</SelectItem>
                                  ))
                                )}
                              </SelectContent>
                            </Select>
                            {form.group && adminsForSelectedGroup.length === 0 && (
                              <p className="text-[10px] text-destructive">⚠️ এই দলে কোনো অ্যাডমিন নিযুক্ত নেই। আগে অ্যাডমিন ব্যবস্থাপনা থেকে অ্যাডমিন যুক্ত করুন।</p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Nominee */}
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

                    {/* Member Add Fee */}
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">সদস্য অ্যাড ফি</p>
                      <div className="space-y-2.5 rounded-lg border border-border/50 p-3">
                        <div className="space-y-1">
                          <Label>ফি পরিমাণ (৳)</Label>
                          <Input type="number" placeholder="টাকার পরিমাণ" value={form.addFee} onChange={(e) => updateForm("addFee", e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <Label>রিসিপ্ট নম্বর</Label>
                          <Input placeholder="রিসিপ্ট নম্বর লিখুন" value={form.addFeeReceipt} onChange={(e) => updateForm("addFeeReceipt", e.target.value)} />
                        </div>
                      </div>
                    </div>

                    {/* Login Credentials */}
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
                      📸 ছবি, NID কার্ড ও এগ্রিমেন্ট পেপার সদস্যের প্রোফাইলে গিয়ে আপলোড করুন
                    </p>

                    <Button onClick={handleAddMember} className="w-full h-11" disabled={addMutation.isPending}>
                      {addMutation.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> যোগ হচ্ছে...</> : "সদস্য যোগ করুন"}
                    </Button>
                  </div>
                </ScrollArea>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {/* Group Filter */}
        <div className="mb-2 flex gap-2 overflow-x-auto scrollbar-hide">
          {filterTabs.map((g) => (
            <button
              key={g}
              onClick={() => setActiveGroup(g)}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                activeGroup === g
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        {/* Status Filter */}
        <div className="mb-4 flex gap-2 overflow-x-auto scrollbar-hide">
          {statusTabs.map((s) => (
            <button
              key={s.value}
              onClick={() => setActiveStatus(s.value)}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all flex items-center gap-1.5 ${
                activeStatus === s.value
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {s.value === "active" && <span className="h-2 w-2 rounded-full bg-success inline-block" />}
              {s.value === "inactive" && <span className="h-2 w-2 rounded-full bg-warning inline-block" />}
              {s.value === "leave" && <span className="h-2 w-2 rounded-full bg-destructive inline-block" />}
              {s.label}
            </button>
          ))}
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="ml-2 text-sm text-muted-foreground">লোড হচ্ছে...</span>
          </div>
        )}

        {/* Member List */}
        <div className="space-y-2">
          {filtered.map((member) => (
            <div
              key={member.id}
              onClick={() => navigate(`/members/${member.id}`)}
              className="flex items-center gap-3 rounded-xl bg-card p-3 shadow-sm border border-border/50 animate-fade-in cursor-pointer hover:border-primary/30 transition-colors"
            >
              {member.photo ? (
                <img src={getDriveImageUrl(member.photo)} alt={member.name} className="h-10 w-10 rounded-full object-cover border border-primary/20" />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full gradient-primary text-sm font-bold text-primary-foreground">
                  {member.avatar || member.name.charAt(0)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                 <div className="flex items-center gap-1.5">
                   <p className="text-sm font-semibold text-foreground">{member.name}</p>
                   <RoleIcon role={member.role} />
                 </div>
                 <div className="flex items-center gap-2 text-xs text-muted-foreground">
                   <span className="font-mono text-[10px] bg-muted px-1 rounded">#{member.memberId}</span>
                    {member.designation && member.designation !== "সাধারণ সদস্য" && (
                      <span className="text-[10px] font-medium text-primary">{member.designation}</span>
                    )}
                     {(member.shares || 1) > 1 && (
                       <span className="text-[10px] font-medium bg-primary/10 text-primary px-1 rounded">{member.shares}x শেয়ার</span>
                     )}
                      {(() => {
                        const status = member.memberStatus || "active";
                        if (status === "active") return <span className="h-2 w-2 rounded-full bg-success inline-block" title="একটিভ" />;
                        if (status === "inactive") return <span className="h-2 w-2 rounded-full bg-warning inline-block" title="ইনঅ্যাক্টিভ" />;
                        return <span className="h-2 w-2 rounded-full bg-destructive inline-block" title="লিভ" />;
                      })()}
                   <Phone className="h-3 w-3" />
                   <span>{member.phone}</span>
                 </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                  {member.group}
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            </div>
          ))}
          {!isLoading && filtered.length === 0 && (
            <p className="text-center text-sm text-muted-foreground py-8">কোনো সদস্য পাওয়া যায়নি</p>
          )}
        </div>
      </div>

      <BottomNav />
    </div>
  );
};

export default Members;
