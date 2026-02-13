import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, Plus, Search, Users, Calendar, Loader2, Trash2, FolderOpen
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getGroups, addGroup, deleteGroup, getMembers, isConfigured } from "@/lib/googleSheets";
import { isAdministrator, isAdmin } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import BottomNav from "@/components/BottomNav";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const GroupManagement = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const canManage = isAdministrator() || isAdmin();
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", startDate: "", description: "", annualDueAmount: "" });

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
    enabled: configured,
  });

  const { data: members = [] } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const filtered = groups.filter(g =>
    g.name?.toLowerCase().includes(search.toLowerCase())
  );

  const getMemberCountForGroup = (groupName: string) =>
    members.filter(m => m.group === groupName).length;

  const addMutation = useMutation({
    mutationFn: (group: { name: string; startDate: string; description: string; annualDueAmount: number }) => addGroup(group),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      queryClient.invalidateQueries({ queryKey: ["members"] });
      toast({ title: "সফল!", description: "নতুন দল তৈরি হয়েছে এবং মাসিক চাঁদা জেনারেট হয়েছে" });
      setShowAdd(false);
      setForm({ name: "", startDate: "", description: "", annualDueAmount: "" });
    },
    onError: (err) => {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "দল তৈরি করা যায়নি", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteGroup(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      toast({ title: "সফল!", description: "দল মুছে ফেলা হয়েছে" });
    },
    onError: (err) => {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "মুছা যায়নি", variant: "destructive" });
    },
  });

  const handleAdd = () => {
    if (!form.name || !form.startDate) {
      toast({ title: "ত্রুটি", description: "দলের নাম ও শুরুর তারিখ আবশ্যক", variant: "destructive" });
      return;
    }
    addMutation.mutate({ ...form, annualDueAmount: Number(form.annualDueAmount) || 0 });
  };

  if (!canManage) {
    navigate("/dashboard");
    return null;
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="gradient-hero px-4 pt-12 pb-16">
        <div className="mx-auto max-w-lg">
          <div className="flex items-center gap-3 mb-3">
            <button onClick={() => navigate("/dashboard")} className="text-primary-foreground/80 hover:text-primary-foreground">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="text-lg font-bold text-primary-foreground">দল/সেকশন ব্যবস্থাপনা</h1>
          </div>
          <p className="text-xs text-primary-foreground/70">দল তৈরি করুন, শুরুর তারিখ নির্ধারণ করুন</p>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-8">
        {/* Stats */}
        <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in mb-4">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-primary" />
            <span className="text-lg font-bold text-foreground">{groups.length}</span>
            <span className="text-sm text-muted-foreground">টি দল/সেকশন</span>
          </div>
        </div>

        {/* Search & Add */}
        <div className="mb-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="দল খুঁজুন..." className="h-10 pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Dialog open={showAdd} onOpenChange={setShowAdd}>
            <DialogTrigger asChild>
              <Button size="icon" className="h-10 w-10 shrink-0">
                <Plus className="h-4 w-4" />
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <FolderOpen className="h-5 w-5 text-primary" />
                  নতুন দল/সেকশন তৈরি করুন
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <Label>দলের নাম *</Label>
                  <Input
                    placeholder="যেমন: দল-১, সেকশন-ক, ২০১৯ ব্যাচ"
                    value={form.name}
                    onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>চাঁদা শুরুর তারিখ *</Label>
                  <Input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm(prev => ({ ...prev, startDate: e.target.value }))}
                  />
                  <p className="text-[10px] text-muted-foreground">
                    এই তারিখ থেকে বর্তমান মাস পর্যন্ত স্বয়ংক্রিয়ভাবে মাসিক চাঁদা তৈরি হবে
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label>বিবরণ</Label>
                  <Textarea
                    placeholder="দলের বিবরণ (ঐচ্ছিক)"
                    value={form.description}
                    onChange={(e) => setForm(prev => ({ ...prev, description: e.target.value }))}
                    rows={2}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>বাৎসরিক এককালীন চাঁদা (৳)</Label>
                  <Input
                    type="number"
                    placeholder="যেমন: ১২০০০"
                    value={form.annualDueAmount}
                    onChange={(e) => setForm(prev => ({ ...prev, annualDueAmount: e.target.value }))}
                  />
                  <p className="text-[10px] text-muted-foreground">
                    এই দলের সদস্যদের প্রতি বছর এককালীন চাঁদার পরিমাণ
                  </p>
                </div>
                <Button onClick={handleAdd} className="w-full h-11" disabled={addMutation.isPending}>
                  {addMutation.isPending ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> তৈরি হচ্ছে...</>
                  ) : (
                    "দল তৈরি করুন"
                  )}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Group List */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}

        <div className="space-y-2.5">
          {filtered.map((group) => (
            <div
              key={group.id}
              className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <FolderOpen className="h-4 w-4 text-primary shrink-0" />
                    <h3 className="text-sm font-bold text-foreground truncate">{group.name}</h3>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1.5">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      শুরু: {group.startDate || "—"}
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      {getMemberCountForGroup(group.name)} সদস্য
                    </span>
                  </div>
                  {group.annualDueAmount > 0 && (
                    <Badge variant="outline" className="mt-1.5 text-[10px]">
                      এককালীন: ৳{group.annualDueAmount?.toLocaleString("bn-BD")}/বছর
                    </Badge>
                  )}
                  {group.description && (
                    <p className="text-[10px] text-muted-foreground mt-1.5">{group.description}</p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-destructive hover:text-destructive"
                  onClick={() => {
                    if (confirm("এই দলটি মুছে ফেলতে চান?")) {
                      deleteMutation.mutate(group.id);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>

              {/* Members in this group */}
              {getMemberCountForGroup(group.name) > 0 && (
                <div className="mt-3 pt-3 border-t border-border/30">
                  <p className="text-[10px] text-muted-foreground mb-1.5">এই দলের সদস্য:</p>
                  <div className="flex flex-wrap gap-1">
                    {members.filter(m => m.group === group.name).slice(0, 6).map(m => (
                      <Badge key={m.id} variant="secondary" className="text-[9px]">{m.name}</Badge>
                    ))}
                    {getMemberCountForGroup(group.name) > 6 && (
                      <Badge variant="outline" className="text-[9px]">
                        +{getMemberCountForGroup(group.name) - 6} আরও
                      </Badge>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
          {!isLoading && filtered.length === 0 && (
            <div className="text-center py-12">
              <FolderOpen className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">কোনো দল/সেকশন তৈরি হয়নি</p>
              <p className="text-xs text-muted-foreground mt-1">উপরের + বাটনে ক্লিক করে নতুন দল তৈরি করুন</p>
            </div>
          )}
        </div>
      </div>

      <BottomNav />
    </div>
  );
};

export default GroupManagement;
