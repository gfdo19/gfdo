import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, Plus, Search, Loader2, Trash2, AlertCircle, Banknote, Calendar, Edit2, Save
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { isConfigured } from "@/lib/googleSheets";
import { isAdministrator, isAdmin } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import BottomNav from "@/components/BottomNav";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { SpecialDueDefinition } from "@/lib/types";

// API calls for special due definitions
import { getSpecialDueDefinitions, addSpecialDueDefinition, deleteSpecialDueDefinition } from "@/lib/googleSheets";

const SpecialDuesManagement = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const canManage = isAdministrator() || isAdmin();
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ title: "", amount: "", description: "" });

  const { data: definitions = [], isLoading } = useQuery({
    queryKey: ["specialDueDefinitions"],
    queryFn: getSpecialDueDefinitions,
    enabled: configured,
  });

  const filtered = definitions.filter(d =>
    d.title?.toLowerCase().includes(search.toLowerCase())
  );

  const addMutation = useMutation({
    mutationFn: (def: { title: string; amount: number; description: string }) =>
      addSpecialDueDefinition(def),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["specialDueDefinitions"] });
      toast({ title: "সফল!", description: "নতুন বিশেষ চাঁদা তৈরি হয়েছে" });
      setShowAdd(false);
      setForm({ title: "", amount: "", description: "" });
    },
    onError: (err) => {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "তৈরি করা যায়নি", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteSpecialDueDefinition(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["specialDueDefinitions"] });
      toast({ title: "সফল!", description: "বিশেষ চাঁদা মুছে ফেলা হয়েছে" });
    },
    onError: (err) => {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "মুছা যায়নি", variant: "destructive" });
    },
  });

  const handleAdd = () => {
    if (!form.title || !form.amount) {
      toast({ title: "ত্রুটি", description: "শিরোনাম ও পরিমাণ আবশ্যক", variant: "destructive" });
      return;
    }
    addMutation.mutate({ title: form.title, amount: Number(form.amount), description: form.description });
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
            <h1 className="text-lg font-bold text-primary-foreground">বিশেষ এককালীন চাঁদা</h1>
          </div>
          <p className="text-xs text-primary-foreground/70">সকল সদস্যের জন্য বিশেষ চাঁদা ঘোষণা ও ব্যবস্থাপনা</p>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-8">
        {/* Stats */}
        <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in mb-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-accent" />
            <span className="text-lg font-bold text-foreground">{definitions.length}</span>
            <span className="text-sm text-muted-foreground">টি বিশেষ চাঁদা সক্রিয়</span>
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">
            এখানে তৈরি করা প্রতিটি বিশেষ চাঁদা সকল সদস্যের জন্য প্রযোজ্য হবে
          </p>
        </div>

        {/* Search & Add */}
        <div className="mb-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="বিশেষ চাঁদা খুঁজুন..." className="h-10 pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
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
                  <AlertCircle className="h-5 w-5 text-accent" />
                  নতুন বিশেষ চাঁদা ঘোষণা করুন
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <Label>শিরোনাম / উদ্দেশ্য *</Label>
                  <Input
                    placeholder="যেমন: ইনভেস্টমেন্ট ফান্ড, জরুরি মেরামত"
                    value={form.title}
                    onChange={(e) => setForm(prev => ({ ...prev, title: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>প্রত্যেক সদস্যের জন্য পরিমাণ (৳) *</Label>
                  <Input
                    type="number"
                    placeholder="যেমন: ৫০০০"
                    value={form.amount}
                    onChange={(e) => setForm(prev => ({ ...prev, amount: e.target.value }))}
                  />
                  <p className="text-[10px] text-muted-foreground">
                    এই পরিমাণ সকল সদস্যের জন্য সমানভাবে প্রযোজ্য হবে
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label>বিবরণ</Label>
                  <Textarea
                    placeholder="কেন এই চাঁদা প্রয়োজন তার বিবরণ (ঐচ্ছিক)"
                    value={form.description}
                    onChange={(e) => setForm(prev => ({ ...prev, description: e.target.value }))}
                    rows={2}
                  />
                </div>
                <Button onClick={handleAdd} className="w-full h-11" disabled={addMutation.isPending}>
                  {addMutation.isPending ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> তৈরি হচ্ছে...</>
                  ) : (
                    "বিশেষ চাঁদা ঘোষণা করুন"
                  )}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Definitions List */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}

        <div className="space-y-2.5">
          {filtered.map((def) => (
            <div key={def.id} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <AlertCircle className="h-4 w-4 text-accent shrink-0" />
                    <h3 className="text-sm font-bold text-foreground truncate">{def.title}</h3>
                  </div>
                  <div className="flex items-center gap-3 mt-1.5">
                    <Badge className="text-[10px] bg-accent/10 text-accent border-accent/20">
                      <Banknote className="h-3 w-3 mr-1" />
                      ৳{def.amount.toLocaleString("bn-BD")} / সদস্য
                    </Badge>
                    {def.createdAt && (
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {(() => { try { const d = new Date(def.createdAt); return isNaN(d.getTime()) ? def.createdAt : d.toLocaleDateString("bn-BD", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric" }); } catch { return def.createdAt; } })()}
                      </span>
                    )}
                  </div>
                  {def.description && (
                    <p className="text-[10px] text-muted-foreground mt-1.5">{def.description}</p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-destructive hover:text-destructive"
                  onClick={() => {
                    if (confirm("এই বিশেষ চাঁদাটি মুছে ফেলতে চান?")) {
                      deleteMutation.mutate(def.id);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
          {!isLoading && filtered.length === 0 && (
            <div className="text-center py-12">
              <AlertCircle className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">কোনো বিশেষ চাঁদা তৈরি হয়নি</p>
              <p className="text-xs text-muted-foreground mt-1">উপরের + বাটনে ক্লিক করে নতুন বিশেষ চাঁদা ঘোষণা করুন</p>
            </div>
          )}
        </div>
      </div>

      <BottomNav />
    </div>
  );
};

export default SpecialDuesManagement;
