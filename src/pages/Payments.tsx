import { useState } from "react";
import { CalendarDays, Clock, CheckCircle2, XCircle, Plus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getMonthlyDues, getAnnualDues, getSpecialDues, addMonthlyDue, updateMonthlyDue, getMembers, isConfigured } from "@/lib/googleSheets";
import { isAdmin, getAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type PaymentStatus = "paid" | "unpaid" | "pending";

const statusConfig: Record<PaymentStatus, { icon: typeof CheckCircle2; color: string; label: string }> = {
  paid: { icon: CheckCircle2, color: "text-success", label: "পরিশোধিত" },
  pending: { icon: Clock, color: "text-accent", label: "অপেক্ষমাণ" },
  unpaid: { icon: XCircle, color: "text-destructive", label: "বাকি" },
};

const Payments = () => {
  const [activeTab, setActiveTab] = useState<"monthly" | "annual" | "special">("monthly");
  const [showAdd, setShowAdd] = useState(false);
  const [newPayment, setNewPayment] = useState({ memberId: "", month: "", amount: "" });
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const admin = isAdmin();
  const user = getAuth();

  const { data: members = [] } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const { data: monthlyDues = [], isLoading: loadingMonthly } = useQuery({
    queryKey: ["monthlyDues"],
    queryFn: () => getMonthlyDues(),
    enabled: configured,
  });

  const { data: annualDues = [], isLoading: loadingAnnual } = useQuery({
    queryKey: ["annualDues"],
    queryFn: () => getAnnualDues(),
    enabled: configured,
  });

  const { data: specialDues = [], isLoading: loadingSpecial } = useQuery({
    queryKey: ["specialDues"],
    queryFn: () => getSpecialDues(),
    enabled: configured,
  });

  const addMutation = useMutation({
    mutationFn: () => addMonthlyDue({
      memberId: newPayment.memberId,
      month: newPayment.month,
      amount: Number(newPayment.amount),
      status: "paid",
      paidDate: new Date().toISOString().split("T")[0],
      receiver: user?.name || "অ্যাডমিন",
      receiptUrl: "",
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthlyDues"] });
      toast({ title: "সফল!", description: "পেমেন্ট রেকর্ড হয়েছে" });
      setShowAdd(false);
      setNewPayment({ memberId: "", month: "", amount: "" });
    },
    onError: (err) => {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "পেমেন্ট যোগ করা যায়নি", variant: "destructive" });
    },
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => updateMonthlyDue(id, { status: "paid", paidDate: new Date().toISOString().split("T")[0], receiver: user?.name || "" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthlyDues"] });
      toast({ title: "অনুমোদিত!" });
    },
  });

  const isLoading = activeTab === "monthly" ? loadingMonthly : activeTab === "annual" ? loadingAnnual : loadingSpecial;

  const getMemberName = (memberId: string) => {
    return members.find((m) => m.id === memberId)?.name || memberId;
  };

  const currentDues = activeTab === "monthly" ? monthlyDues : activeTab === "annual" ? annualDues : specialDues;

  const pendingCount = monthlyDues.filter((d) => d.status === "pending").length;

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="চাঁদা ব্যবস্থাপনা" subtitle="সকল পেমেন্ট ও রিকোয়েস্ট" />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Tabs */}
        <div className="mb-4 flex gap-2 overflow-x-auto scrollbar-hide">
          {([
            { key: "monthly" as const, label: "মাসিক" },
            { key: "annual" as const, label: "বাৎসরিক" },
            { key: "special" as const, label: "বিশেষ" },
          ]).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                activeTab === tab.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Pending Summary + Add button */}
        <div className="mb-4 flex items-center justify-between">
          {pendingCount > 0 && (
            <div className="flex items-center gap-2 rounded-xl bg-accent/10 px-3 py-2 border border-accent/20">
              <Clock className="h-4 w-4 text-accent" />
              <span className="text-sm font-medium text-foreground">
                অপেক্ষমাণ: <span className="font-bold text-accent">{pendingCount}টি</span>
              </span>
            </div>
          )}
          {admin && (
            <Dialog open={showAdd} onOpenChange={setShowAdd}>
              <DialogTrigger asChild>
                <Button size="sm" className="ml-auto">
                  <Plus className="h-4 w-4 mr-1" /> পেমেন্ট যোগ
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>পেমেন্ট রেকর্ড করুন</DialogTitle>
                </DialogHeader>
                <div className="space-y-3 pt-2">
                  <div className="space-y-1.5">
                    <Label>সদস্য</Label>
                    <Select value={newPayment.memberId} onValueChange={(v) => setNewPayment({ ...newPayment, memberId: v })}>
                      <SelectTrigger><SelectValue placeholder="সদস্য বাছাই করুন" /></SelectTrigger>
                      <SelectContent>
                        {members.map((m) => (
                          <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>মাস</Label>
                    <Input placeholder="ফেব্রুয়ারি ২০২৬" value={newPayment.month} onChange={(e) => setNewPayment({ ...newPayment, month: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>পরিমাণ (৳)</Label>
                    <Input type="number" placeholder="500" value={newPayment.amount} onChange={(e) => setNewPayment({ ...newPayment, amount: e.target.value })} />
                  </div>
                  <Button onClick={() => addMutation.mutate()} className="w-full h-11" disabled={addMutation.isPending}>
                    {addMutation.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> সেভ হচ্ছে...</> : "পেমেন্ট সেভ করুন"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="ml-2 text-sm text-muted-foreground">লোড হচ্ছে...</span>
          </div>
        )}

        {/* Payment List */}
        {!isLoading && (
          <div className="space-y-3">
            {currentDues.map((due) => {
              const status = due.status as PaymentStatus;
              const Status = statusConfig[status] || statusConfig.unpaid;
              const StatusIcon = Status.icon;
              return (
                <div
                  key={due.id}
                  className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-semibold text-foreground">{getMemberName(due.memberId)}</span>
                    <div className={`flex items-center gap-1 ${Status.color}`}>
                      <StatusIcon className="h-3.5 w-3.5" />
                      <span className="text-xs font-medium">{Status.label}</span>
                    </div>
                  </div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-lg font-bold text-foreground">৳{due.amount}</span>
                    {"month" in due && <span className="text-xs text-muted-foreground">{(due as any).month}</span>}
                    {"year" in due && <span className="text-xs text-muted-foreground">{(due as any).year}</span>}
                    {"title" in due && <span className="text-xs text-muted-foreground">{(due as any).title}</span>}
                  </div>
                  {due.paidDate && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarDays className="h-3 w-3" />
                      <span>{due.paidDate}</span>
                      {due.receiver && <span>• {due.receiver}</span>}
                    </div>
                  )}
                  {admin && status === "pending" && (
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" className="h-7 flex-1 text-xs" onClick={() => approveMutation.mutate(due.id)} disabled={approveMutation.isPending}>
                        <CheckCircle2 className="mr-1 h-3 w-3" /> অনুমোদন
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
            {currentDues.length === 0 && !isLoading && (
              <p className="text-center text-sm text-muted-foreground py-8">
                {configured ? "কোনো রেকর্ড পাওয়া যায়নি" : "Google Sheets সংযুক্ত করুন"}
              </p>
            )}
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
};

export default Payments;
