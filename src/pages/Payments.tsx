import { useState, useMemo } from "react";
import { CalendarDays, Clock, CheckCircle2, XCircle, Plus, Loader2, Upload, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getMonthlyDues, getAnnualDues, getSpecialDues,
  addMonthlyDue, updateMonthlyDue, getMembers, isConfigured,
  getGroups, getSettings, addAnnualDuePayment, addSpecialDuePayment,
  getSpecialDueDefinitions, addAnnualDue, addSpecialDue,
} from "@/lib/googleSheets";
import { isAdmin, getAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import FileUpload from "@/components/FileUpload";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const BANGLA_MONTHS_FULL = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

type PaymentStatus = "paid" | "unpaid" | "pending";

const statusConfig: Record<PaymentStatus, { icon: typeof CheckCircle2; color: string; label: string }> = {
  paid: { icon: CheckCircle2, color: "text-success", label: "পরিশোধিত" },
  pending: { icon: Clock, color: "text-accent", label: "অপেক্ষমাণ" },
  unpaid: { icon: XCircle, color: "text-destructive", label: "বাকি" },
};

interface MonthOption {
  label: string;
  year: number;
  monthIndex: number;
}

const Payments = () => {
  const [activeTab, setActiveTab] = useState<"monthly" | "annual" | "special">("monthly");
  const [showAdd, setShowAdd] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [monthFrom, setMonthFrom] = useState("");
  const [monthTo, setMonthTo] = useState("");
  const [monthlyAmount, setMonthlyAmount] = useState("");
  const [annualAmount, setAnnualAmount] = useState("");
  const [specialAmounts, setSpecialAmounts] = useState<Record<string, string>>({});
  const [receiptUrl, setReceiptUrl] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  const { data: groups = [] } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
    enabled: configured,
  });

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: getSettings,
    enabled: configured,
  });

  const { data: specialDefs = [] } = useQuery({
    queryKey: ["specialDueDefinitions"],
    queryFn: getSpecialDueDefinitions,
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

  const approveMutation = useMutation({
    mutationFn: (id: string) => updateMonthlyDue(id, { status: "paid", paidDate: new Date().toISOString().split("T")[0], receiver: user?.name || "" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthlyDues"] });
      toast({ title: "অনুমোদিত!" });
    },
  });

  // Generate month options for selected member
  const monthOptions: MonthOption[] = useMemo(() => {
    if (!selectedMemberId) return [];
    const member = members.find(m => m.id === selectedMemberId);
    if (!member) return [];
    const group = groups.find(g => g.name === member.group);
    if (!group) return [];

    const startDate = new Date(group.startDate);
    const now = new Date();
    const options: MonthOption[] = [];

    let current = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    while (current <= now) {
      const y = current.getFullYear();
      const m = current.getMonth();
      options.push({
        label: `${BANGLA_MONTHS_FULL[m]} ${y}`,
        year: y,
        monthIndex: m,
      });
      current.setMonth(current.getMonth() + 1);
    }
    return options;
  }, [selectedMemberId, members, groups]);

  // Filter "to" months to be >= "from" month
  const monthToOptions = useMemo(() => {
    if (!monthFrom) return monthOptions;
    const fromIdx = monthOptions.findIndex(m => m.label === monthFrom);
    return fromIdx >= 0 ? monthOptions.slice(fromIdx) : monthOptions;
  }, [monthFrom, monthOptions]);

  // Calculate how many months are selected
  const selectedMonthCount = useMemo(() => {
    if (!monthFrom || !monthTo) return 0;
    const fromIdx = monthOptions.findIndex(m => m.label === monthFrom);
    const toIdx = monthOptions.findIndex(m => m.label === monthTo);
    if (fromIdx < 0 || toIdx < 0) return 0;
    return toIdx - fromIdx + 1;
  }, [monthFrom, monthTo, monthOptions]);

  const perMonthAmount = useMemo(() => {
    if (!monthlyAmount || selectedMonthCount === 0) return 0;
    return Math.round(Number(monthlyAmount) / selectedMonthCount);
  }, [monthlyAmount, selectedMonthCount]);

  const resetForm = () => {
    setSelectedMemberId("");
    setMonthFrom("");
    setMonthTo("");
    setMonthlyAmount("");
    setAnnualAmount("");
    setSpecialAmounts({});
    setReceiptUrl("");
    setReceiptNumber("");
  };

  const handleSubmitPayment = async () => {
    if (!receiptUrl) {
      toast({ title: "রিসিপ্ট আবশ্যক", description: "পেমেন্ট রেকর্ড করতে রিসিপ্ট আপলোড করুন।", variant: "destructive" });
      return;
    }
    if (!selectedMemberId) {
      toast({ title: "সদস্য বাছাই করুন", variant: "destructive" });
      return;
    }

    const hasMonthly = monthFrom && monthTo && monthlyAmount;
    const hasAnnual = annualAmount && Number(annualAmount) > 0;
    const hasSpecial = Object.values(specialAmounts).some(v => Number(v) > 0);

    if (!hasMonthly && !hasAnnual && !hasSpecial) {
      toast({ title: "ত্রুটি", description: "অন্তত একটি চাঁদার তথ্য দিন।", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    const today = new Date().toISOString().split("T")[0];
    const receiverName = user?.name || "অ্যাডমিন";

    try {
      // 1. Monthly dues - distribute amount across months
      if (hasMonthly) {
        const fromIdx = monthOptions.findIndex(m => m.label === monthFrom);
        const toIdx = monthOptions.findIndex(m => m.label === monthTo);
        for (let i = fromIdx; i <= toIdx; i++) {
          const mo = monthOptions[i];
          await addMonthlyDue({
            memberId: selectedMemberId,
            month: mo.label,
            amount: perMonthAmount,
            status: "paid",
            paidDate: today,
            receiver: receiverName,
            receiptUrl: receiptUrl,
          });
        }
      }

      // 2. Annual due payment
      if (hasAnnual) {
        const member = members.find(m => m.id === selectedMemberId);
        const group = groups.find(g => g.name === member?.group);
        // Find or create the annual due record for this member
        const memberAnnualDues = annualDues.filter(d => d.memberId === selectedMemberId);
        if (memberAnnualDues.length > 0) {
          // Add payment to first unpaid/partial annual due
          const targetDue = memberAnnualDues.find(d => d.status !== "paid") || memberAnnualDues[0];
          await addAnnualDuePayment(targetDue.id, {
            amount: Number(annualAmount),
            paidDate: today,
            receiver: receiverName,
            receiptNumber: receiptNumber,
            receiptUrl: receiptUrl,
          });
        } else if (group) {
          // Create new annual due record then add payment
          const newDue = await addAnnualDue({
            memberId: selectedMemberId,
            year: String(new Date().getFullYear()),
            totalAmount: group.annualDueAmount || 0,
            amount: 0,
            status: "unpaid",
            paidDate: "",
            receiver: "",
            receiptUrl: "",
          });
          await addAnnualDuePayment(newDue.id, {
            amount: Number(annualAmount),
            paidDate: today,
            receiver: receiverName,
            receiptNumber: receiptNumber,
            receiptUrl: receiptUrl,
          });
        }
      }

      // 3. Special dues payment
      for (const [defId, amount] of Object.entries(specialAmounts)) {
        if (!amount || Number(amount) <= 0) continue;
        const def = specialDefs.find(d => d.id === defId);
        if (!def) continue;

        const memberSpecialDues = specialDues.filter(d => d.memberId === selectedMemberId && d.title === def.title);
        if (memberSpecialDues.length > 0) {
          const targetDue = memberSpecialDues.find(d => d.status !== "paid") || memberSpecialDues[0];
          await addSpecialDuePayment(targetDue.id, {
            amount: Number(amount),
            paidDate: today,
            receiver: receiverName,
            receiptNumber: receiptNumber,
            receiptUrl: receiptUrl,
          });
        } else {
          const newDue = await addSpecialDue({
            memberId: selectedMemberId,
            title: def.title,
            totalAmount: def.amount,
            amount: 0,
            status: "unpaid",
            paidDate: "",
            receiver: "",
            receiptUrl: "",
          });
          await addSpecialDuePayment(newDue.id, {
            amount: Number(amount),
            paidDate: today,
            receiver: receiverName,
            receiptNumber: receiptNumber,
            receiptUrl: receiptUrl,
          });
        }
      }

      queryClient.invalidateQueries({ queryKey: ["monthlyDues"] });
      queryClient.invalidateQueries({ queryKey: ["annualDues"] });
      queryClient.invalidateQueries({ queryKey: ["specialDues"] });
      toast({ title: "সফল!", description: "পেমেন্ট সফলভাবে রেকর্ড হয়েছে।" });
      setShowAdd(false);
      resetForm();
    } catch (err) {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "পেমেন্ট রেকর্ড করা যায়নি।", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLoading = activeTab === "monthly" ? loadingMonthly : activeTab === "annual" ? loadingAnnual : loadingSpecial;

  const getMemberName = (memberId: string) => {
    return members.find((m) => m.id === memberId)?.name || memberId;
  };

  const currentDues = activeTab === "monthly" ? monthlyDues : activeTab === "annual" ? annualDues : specialDues;
  const pendingCount = monthlyDues.filter((d) => d.status === "pending").length;

  // Total amounts for display
  const totalMonthly = monthlyAmount ? Number(monthlyAmount) : 0;
  const totalAnnual = annualAmount ? Number(annualAmount) : 0;
  const totalSpecial = Object.values(specialAmounts).reduce((s, v) => s + (Number(v) || 0), 0);
  const grandTotal = totalMonthly + totalAnnual + totalSpecial;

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
            <Dialog open={showAdd} onOpenChange={(open) => { setShowAdd(open); if (!open) resetForm(); }}>
              <DialogTrigger asChild>
                <Button size="sm" className="ml-auto">
                  <Plus className="h-4 w-4 mr-1" /> পেমেন্ট রেকর্ড
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Receipt className="h-5 w-5 text-primary" />
                    পেমেন্ট রেকর্ড করুন
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-2">
                  {/* Member Select */}
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold">সদস্য বাছাই করুন *</Label>
                    <Select value={selectedMemberId} onValueChange={(v) => { setSelectedMemberId(v); setMonthFrom(""); setMonthTo(""); }}>
                      <SelectTrigger><SelectValue placeholder="সদস্য বাছাই করুন" /></SelectTrigger>
                      <SelectContent>
                        {members.filter(m => m.active !== false).map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name} ({m.memberId})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {selectedMemberId && (
                    <>
                      {/* Section 1: Monthly Dues */}
                      <div className="rounded-lg border border-border/60 p-3 space-y-3 bg-secondary/20">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                          <CalendarDays className="h-4 w-4 text-primary" />
                          মাসিক চাঁদা
                          <span className="text-[10px] text-muted-foreground font-normal">(ঐচ্ছিক)</span>
                        </h4>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label className="text-xs">কোন মাস থেকে</Label>
                            <Select value={monthFrom} onValueChange={(v) => { setMonthFrom(v); if (monthTo && monthOptions.findIndex(m => m.label === v) > monthOptions.findIndex(m => m.label === monthTo)) setMonthTo(v); }}>
                              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="মাস থেকে" /></SelectTrigger>
                              <SelectContent>
                                {monthOptions.map((m) => (
                                  <SelectItem key={m.label} value={m.label} className="text-xs">{m.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">কোন মাস পর্যন্ত</Label>
                            <Select value={monthTo} onValueChange={setMonthTo}>
                              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="মাস পর্যন্ত" /></SelectTrigger>
                              <SelectContent>
                                {monthToOptions.map((m) => (
                                  <SelectItem key={m.label} value={m.label} className="text-xs">{m.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">মোট টাকা (৳)</Label>
                          <Input
                            type="number"
                            placeholder={settings?.monthlyAmount ? `যেমন: ${Number(settings.monthlyAmount) * selectedMonthCount}` : "0"}
                            value={monthlyAmount}
                            onChange={(e) => setMonthlyAmount(e.target.value)}
                            className="h-9"
                          />
                        </div>
                        {selectedMonthCount > 0 && monthlyAmount && (
                          <p className="text-[11px] text-muted-foreground bg-primary/5 rounded px-2 py-1">
                            {selectedMonthCount}টি মাস × ৳{perMonthAmount} = ৳{Number(monthlyAmount)}
                          </p>
                        )}
                      </div>

                      {/* Section 2: Annual Dues */}
                      <div className="rounded-lg border border-border/60 p-3 space-y-3 bg-secondary/20">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                          <CalendarDays className="h-4 w-4 text-accent" />
                          বাৎসরিক এককালীন চাঁদা
                          <span className="text-[10px] text-muted-foreground font-normal">(ঐচ্ছিক)</span>
                        </h4>
                        <div className="space-y-1">
                          <Label className="text-xs">টাকার পরিমাণ (৳)</Label>
                          <Input
                            type="number"
                            placeholder="0"
                            value={annualAmount}
                            onChange={(e) => setAnnualAmount(e.target.value)}
                            className="h-9"
                          />
                        </div>
                      </div>

                      {/* Section 3: Special Dues */}
                      {specialDefs.length > 0 && (
                        <div className="rounded-lg border border-border/60 p-3 space-y-3 bg-secondary/20">
                          <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                            <CalendarDays className="h-4 w-4 text-warning" />
                            বিশেষ এককালীন চাঁদা
                            <span className="text-[10px] text-muted-foreground font-normal">(ঐচ্ছিক)</span>
                          </h4>
                          {specialDefs.map((def) => (
                            <div key={def.id} className="space-y-1">
                              <Label className="text-xs">{def.title} (লক্ষ্যমাত্রা: ৳{def.amount})</Label>
                              <Input
                                type="number"
                                placeholder="0"
                                value={specialAmounts[def.id] || ""}
                                onChange={(e) => setSpecialAmounts(prev => ({ ...prev, [def.id]: e.target.value }))}
                                className="h-9"
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Receipt Number */}
                      <div className="space-y-1.5">
                        <Label className="text-sm font-semibold">রিসিপ্ট নম্বর</Label>
                        <Input
                          placeholder="রিসিপ্ট/ভাউচার নম্বর"
                          value={receiptNumber}
                          onChange={(e) => setReceiptNumber(e.target.value)}
                          className="h-9"
                        />
                      </div>

                      {/* Receipt Upload - REQUIRED */}
                      <div className="space-y-1.5">
                        <Label className="text-sm font-semibold text-destructive flex items-center gap-1">
                          <Upload className="h-3.5 w-3.5" />
                          রিসিপ্ট আপলোড করুন *
                        </Label>
                        <FileUpload
                          label=""
                          currentUrl={receiptUrl}
                          onUploadComplete={setReceiptUrl}
                          memberId={selectedMemberId}
                          fileType="agreement"
                        />
                        {!receiptUrl && (
                          <p className="text-[11px] text-destructive">রিসিপ্ট ছাড়া পেমেন্ট রেকর্ড করা যাবে না।</p>
                        )}
                      </div>

                      {/* Total Summary */}
                      {grandTotal > 0 && (
                        <div className="rounded-lg bg-primary/10 border border-primary/20 p-3">
                          <div className="space-y-1 text-xs">
                            {totalMonthly > 0 && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">মাসিক চাঁদা:</span>
                                <span className="font-medium">৳{totalMonthly}</span>
                              </div>
                            )}
                            {totalAnnual > 0 && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">বাৎসরিক এককালীন:</span>
                                <span className="font-medium">৳{totalAnnual}</span>
                              </div>
                            )}
                            {totalSpecial > 0 && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">বিশেষ এককালীন:</span>
                                <span className="font-medium">৳{totalSpecial}</span>
                              </div>
                            )}
                            <div className="flex justify-between border-t border-primary/20 pt-1 mt-1">
                              <span className="font-bold text-foreground">সর্বমোট:</span>
                              <span className="font-bold text-primary text-sm">৳{grandTotal}</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Submit */}
                      <Button
                        onClick={handleSubmitPayment}
                        className="w-full h-11"
                        disabled={isSubmitting || !receiptUrl}
                      >
                        {isSubmitting ? (
                          <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> সেভ হচ্ছে...</>
                        ) : (
                          <><CheckCircle2 className="h-4 w-4 mr-2" /> পেমেন্ট রেকর্ড করুন</>
                        )}
                      </Button>
                    </>
                  )}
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
