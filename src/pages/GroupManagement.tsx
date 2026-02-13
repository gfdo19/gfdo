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
import { getGroups, addGroup, updateGroup, deleteGroup, getMembers, isConfigured } from "@/lib/googleSheets";
import { isAdministrator, isAdmin } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import BottomNav from "@/components/BottomNav";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { MonthlyRate } from "@/lib/types";

const BANGLA_MONTHS_FULL = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

const GroupManagement = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const canManage = isAdministrator() || isAdmin();
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", startDate: "", description: "", annualDueAmount: "" });
  const [monthlyRates, setMonthlyRates] = useState<{ fromMonth: string; toMonth: string; amount: string }[]>([]);
  const [editRatesGroupId, setEditRatesGroupId] = useState<string | null>(null);
  const [editRates, setEditRates] = useState<{ fromMonth: string; toMonth: string; amount: string }[]>([]);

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
    mutationFn: (group: Omit<import("@/lib/types").Group, "id" | "createdAt">) => addGroup(group),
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
    const rates: MonthlyRate[] = monthlyRates
      .filter(r => r.fromMonth && Number(r.amount) > 0)
      .map(r => ({ fromMonth: r.fromMonth, toMonth: r.toMonth || "", amount: Number(r.amount) }));
    addMutation.mutate({ ...form, annualDueAmount: Number(form.annualDueAmount) || 0, monthlyRates: rates });
  };

  const generateMonthOptions = (startDate: string) => {
    if (!startDate) return [];
    const start = new Date(startDate);
    const now = new Date();
    const options: string[] = [];
    let current = new Date(start.getFullYear(), start.getMonth(), 1);
    while (current <= now) {
      options.push(`${BANGLA_MONTHS_FULL[current.getMonth()]} ${current.getFullYear()}`);
      current.setMonth(current.getMonth() + 1);
    }
    // Also add future months (next 12)
    for (let i = 0; i < 12; i++) {
      options.push(`${BANGLA_MONTHS_FULL[current.getMonth()]} ${current.getFullYear()}`);
      current.setMonth(current.getMonth() + 1);
    }
    return options;
  };

  const addRateRow = () => {
    setMonthlyRates(prev => [...prev, { fromMonth: "", toMonth: "", amount: "" }]);
  };

  const updateRateRow = (index: number, field: string, value: string) => {
    setMonthlyRates(prev => prev.map((r, i) => i === index ? { ...r, [field]: value } : r));
  };

  const removeRateRow = (index: number) => {
    setMonthlyRates(prev => prev.filter((_, i) => i !== index));
  };

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => updateGroup(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      toast({ title: "সফল!", description: "মাসিক চাঁদার হার আপডেট হয়েছে" });
      setEditRatesGroupId(null);
    },
    onError: (err) => {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "আপডেট করা যায়নি", variant: "destructive" });
    },
  });

  const handleSaveRates = () => {
    if (!editRatesGroupId) return;
    const rates: MonthlyRate[] = editRates
      .filter(r => r.fromMonth && Number(r.amount) > 0)
      .map(r => ({ fromMonth: r.fromMonth, toMonth: r.toMonth || "", amount: Number(r.amount) }));
    updateMutation.mutate({ id: editRatesGroupId, data: { monthlyRates: rates } });
  };

  const openEditRates = (group: any) => {
    setEditRatesGroupId(group.id);
    setEditRates(
      (group.monthlyRates || []).map((r: MonthlyRate) => ({
        fromMonth: r.fromMonth,
        toMonth: r.toMonth,
        amount: String(r.amount),
      }))
    );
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

                {/* Monthly Rates in create form */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold">মাসিক চাঁদার হার (মাস রেঞ্জ ভিত্তিক)</Label>
                    <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={addRateRow}>
                      <Plus className="h-3 w-3 mr-1" /> রেঞ্জ যোগ
                    </Button>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    বিভিন্ন মাস রেঞ্জে ভিন্ন চাঁদার পরিমাণ সেট করুন
                  </p>
                  {monthlyRates.map((rate, idx) => {
                    const monthOpts = form.startDate ? generateMonthOptions(form.startDate) : [];
                    return (
                      <div key={idx} className="flex items-end gap-1.5 rounded-md border border-border/50 p-2 bg-secondary/20">
                        <div className="flex-1 space-y-1">
                          <Label className="text-[10px]">থেকে</Label>
                          <select
                            className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs"
                            value={rate.fromMonth}
                            onChange={(e) => updateRateRow(idx, "fromMonth", e.target.value)}
                          >
                            <option value="">নির্বাচন</option>
                            {monthOpts.map(m => <option key={m} value={m}>{m}</option>)}
                          </select>
                        </div>
                        <div className="flex-1 space-y-1">
                          <Label className="text-[10px]">পর্যন্ত {idx === monthlyRates.length - 1 && <span className="text-muted-foreground">(খালি = চলমান)</span>}</Label>
                          <select
                            className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs"
                            value={rate.toMonth}
                            onChange={(e) => updateRateRow(idx, "toMonth", e.target.value)}
                          >
                            <option value="">{idx === monthlyRates.length - 1 ? "চলমান" : "নির্বাচন"}</option>
                            {monthOpts.map(m => <option key={m} value={m}>{m}</option>)}
                          </select>
                        </div>
                        <div className="w-20 space-y-1">
                          <Label className="text-[10px]">৳/মাস</Label>
                          <Input
                            type="number"
                            className="h-8 text-xs"
                            placeholder="টাকা"
                            value={rate.amount}
                            onChange={(e) => updateRateRow(idx, "amount", e.target.value)}
                          />
                        </div>
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-destructive" onClick={() => removeRateRow(idx)}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    );
                  })}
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
                  {(group.monthlyRates && group.monthlyRates.length > 0) && (
                    <div className="mt-1.5 space-y-0.5">
                      {group.monthlyRates.map((r, i) => (
                        <Badge key={i} variant="secondary" className="text-[9px] mr-1">
                          {r.fromMonth} → {r.toMonth || "চলমান"}: ৳{r.amount}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {group.description && (
                    <p className="text-[10px] text-muted-foreground mt-1.5">{group.description}</p>
                  )}
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs h-7"
                    onClick={() => openEditRates(group)}
                  >
                    মাসিক হার
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-destructive hover:text-destructive"
                    onClick={() => {
                      if (confirm("এই দলটি মুছে ফেলতে চান?")) {
                        deleteMutation.mutate(group.id);
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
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

      {/* Edit Monthly Rates Dialog */}
      {editRatesGroupId && (
        <Dialog open={!!editRatesGroupId} onOpenChange={() => setEditRatesGroupId(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto max-w-md">
            <DialogHeader>
              <DialogTitle>মাসিক চাঁদার হার সেট করুন</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 pt-2">
              <p className="text-xs text-muted-foreground">
                মাস রেঞ্জ অনুযায়ী প্রতি মাসে কত টাকা চাঁদা নেওয়া হবে তা সেট করুন।
              </p>
              {editRates.map((rate, idx) => {
                const group = groups.find(g => g.id === editRatesGroupId);
                const monthOpts = group ? generateMonthOptions(group.startDate) : [];
                return (
                  <div key={idx} className="flex items-end gap-1.5 rounded-md border border-border/50 p-2 bg-secondary/20">
                    <div className="flex-1 space-y-1">
                      <Label className="text-[10px]">থেকে</Label>
                      <select
                        className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs"
                        value={rate.fromMonth}
                        onChange={(e) => setEditRates(prev => prev.map((r, i) => i === idx ? { ...r, fromMonth: e.target.value } : r))}
                      >
                        <option value="">নির্বাচন</option>
                        {monthOpts.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </div>
                    <div className="flex-1 space-y-1">
                      <Label className="text-[10px]">পর্যন্ত {idx === editRates.length - 1 && <span className="text-muted-foreground">(খালি = চলমান)</span>}</Label>
                      <select
                        className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs"
                        value={rate.toMonth}
                        onChange={(e) => setEditRates(prev => prev.map((r, i) => i === idx ? { ...r, toMonth: e.target.value } : r))}
                      >
                        <option value="">{idx === editRates.length - 1 ? "চলমান" : "নির্বাচন"}</option>
                        {monthOpts.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </div>
                    <div className="w-20 space-y-1">
                      <Label className="text-[10px]">৳/মাস</Label>
                      <Input
                        type="number"
                        className="h-8 text-xs"
                        placeholder="টাকা"
                        value={rate.amount}
                        onChange={(e) => setEditRates(prev => prev.map((r, i) => i === idx ? { ...r, amount: e.target.value } : r))}
                      />
                    </div>
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-destructive" onClick={() => setEditRates(prev => prev.filter((_, i) => i !== idx))}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                );
              })}
              <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setEditRates(prev => [...prev, { fromMonth: "", toMonth: "", amount: "" }])}>
                <Plus className="h-3 w-3 mr-1" /> নতুন রেঞ্জ যোগ করুন
              </Button>
              <Button className="w-full h-11" onClick={handleSaveRates} disabled={updateMutation.isPending}>
                {updateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                সংরক্ষণ করুন
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <BottomNav />
    </div>
  );
};

export default GroupManagement;
