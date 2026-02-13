import { useState } from "react";
import { Search, Plus, Phone, ChevronRight, Loader2, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getMembers, addMember, isConfigured } from "@/lib/googleSheets";
import { isAdmin } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import type { Member } from "@/lib/types";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const mockMembers = [
  { id: "1", name: "রহিম উদ্দিন", phone: "০১৭১১-১২৩৪৫৬", group: "দল-১", paid: true, avatar: "র", username: "", password: "", role: "member" as const, joinDate: "", active: true },
  { id: "2", name: "করিম হোসেন", phone: "০১৮১২-৩৪৫৬৭৮", group: "দল-২", paid: false, avatar: "ক", username: "", password: "", role: "member" as const, joinDate: "", active: true },
];

const Members = () => {
  const [search, setSearch] = useState("");
  const [activeGroup, setActiveGroup] = useState("সব");
  const [showAdd, setShowAdd] = useState(false);
  const [newMember, setNewMember] = useState({ name: "", phone: "", group: "দল-১", username: "", password: "" });
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const admin = isAdmin();

  const { data: members = [], isLoading } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const addMutation = useMutation({
    mutationFn: (member: Omit<Member, "id">) => addMember(member),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      toast({ title: "সফল!", description: "নতুন সদস্য যোগ করা হয়েছে" });
      setShowAdd(false);
      setNewMember({ name: "", phone: "", group: "দল-১", username: "", password: "" });
    },
    onError: (err) => {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "সদস্য যোগ করা যায়নি", variant: "destructive" });
    },
  });

  const displayMembers = configured ? members : mockMembers;
  const groups = ["সব", ...new Set(displayMembers.map((m) => m.group).filter(Boolean))];

  const filtered = displayMembers.filter((m) => {
    const matchSearch = m.name.toLowerCase().includes(search.toLowerCase()) || m.phone.includes(search);
    const matchGroup = activeGroup === "সব" || m.group === activeGroup;
    return matchSearch && matchGroup;
  });

  const handleAddMember = () => {
    if (!newMember.name || !newMember.phone || !newMember.username || !newMember.password) {
      toast({ title: "ত্রুটি", description: "সব তথ্য পূরণ করুন", variant: "destructive" });
      return;
    }
    addMutation.mutate({
      name: newMember.name,
      phone: newMember.phone,
      group: newMember.group,
      username: newMember.username,
      password: newMember.password,
      role: "member",
      avatar: newMember.name.charAt(0),
      joinDate: new Date().toISOString().split("T")[0],
      active: true,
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
              placeholder="সদস্য খুঁজুন..."
              className="h-10 pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {admin && (
            <Dialog open={showAdd} onOpenChange={setShowAdd}>
              <DialogTrigger asChild>
                <Button size="icon" className="h-10 w-10 shrink-0">
                  <Plus className="h-4 w-4" />
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>নতুন সদস্য যোগ করুন</DialogTitle>
                </DialogHeader>
                <div className="space-y-3 pt-2">
                  <div className="space-y-1.5">
                    <Label>নাম</Label>
                    <Input placeholder="সদস্যের পূর্ণ নাম" value={newMember.name} onChange={(e) => setNewMember({ ...newMember, name: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>মোবাইল নম্বর</Label>
                    <Input placeholder="০১XXXXXXXXX" value={newMember.phone} onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>দল/গ্রুপ</Label>
                    <Input placeholder="দল-১" value={newMember.group} onChange={(e) => setNewMember({ ...newMember, group: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>ইউজারনেম</Label>
                    <Input placeholder="লগইনের জন্য ইউজারনেম" value={newMember.username} onChange={(e) => setNewMember({ ...newMember, username: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>পাসওয়ার্ড</Label>
                    <Input type="password" placeholder="পাসওয়ার্ড" value={newMember.password} onChange={(e) => setNewMember({ ...newMember, password: e.target.value })} />
                  </div>
                  <Button onClick={handleAddMember} className="w-full h-11" disabled={addMutation.isPending}>
                    {addMutation.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> যোগ হচ্ছে...</> : "সদস্য যোগ করুন"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {/* Group Filter */}
        <div className="mb-4 flex gap-2 overflow-x-auto scrollbar-hide">
          {groups.map((g) => (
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
              className="flex items-center gap-3 rounded-xl bg-card p-3 shadow-sm border border-border/50 animate-fade-in"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full gradient-primary text-sm font-bold text-primary-foreground">
                {member.avatar || member.name.charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{member.name}</p>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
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
