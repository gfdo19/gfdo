import { useState, useMemo } from "react";
import { Send, CalendarDays, Loader2, Image } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getGroups, addPaymentRequest, isConfigured, uploadFile, sendNotification } from "@/lib/googleSheets";
import { getAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import type { Group, MonthlyRate, PaymentMethod } from "@/lib/types";
import FileUpload from "@/components/FileUpload";

const BANGLA_MONTHS_FULL = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "bkash", label: "বিকাশ" },
  { value: "nagad", label: "নগদ" },
  { value: "rocket", label: "রকেট" },
  { value: "bank", label: "ব্যাংক ট্রান্সফার" },
  { value: "cash", label: "নগদ (ক্যাশ)" },
];

interface MonthOption {
  label: string;
  year: number;
  monthIndex: number;
}

// Convert Bangla month label (e.g., "জানুয়ারি 2024") to numeric value for correct chronological comparison
const monthLabelToNumeric = (label: string): number => {
  for (let mi = 0; mi < BANGLA_MONTHS_FULL.length; mi++) {
    if (label.startsWith(BANGLA_MONTHS_FULL[mi])) {
      const yearStr = label.replace(BANGLA_MONTHS_FULL[mi], "").trim();
      const year = parseInt(yearStr, 10) || 0;
      return year * 12 + mi;
    }
  }
  return 0;
};

const getMonthlyRateForMonth = (monthLabel: string, rates?: MonthlyRate[]): number => {
  if (!rates || rates.length === 0) return 0;
  const monthNum = monthLabelToNumeric(monthLabel);
  for (const rate of rates) {
    const fromNum = monthLabelToNumeric(rate.fromMonth);
    const hasToMonth = rate.toMonth && rate.toMonth.trim() !== "";
    if (hasToMonth) {
      const toNum = monthLabelToNumeric(rate.toMonth);
      if (monthNum >= fromNum && monthNum <= toNum) return rate.amount;
    } else {
      if (monthNum >= fromNum) return rate.amount;
    }
  }
  return rates[rates.length - 1]?.amount || 0;
};

const PaymentRequestForm = () => {
  const [open, setOpen] = useState(false);
  const [monthFrom, setMonthFrom] = useState("");
  const [monthTo, setMonthTo] = useState("");
  const [annualAmount, setAnnualAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">("");
  const [proofUrl, setProofUrl] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const user = getAuth();

  const { data: groups = [] } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
    enabled: configured,
  });

   const userGroup = groups.find(g => g.name === user?.group);
   const assignedAdminId = user?.assignedAdmin || user?.id;

  // Generate month options from group start date
  const monthOptions: MonthOption[] = useMemo(() => {
    if (!userGroup) return [];
    const startDate = new Date(userGroup.startDate);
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
  }, [userGroup]);

  const monthToOptions = useMemo(() => {
    if (!monthFrom) return monthOptions;
    const fromIdx = monthOptions.findIndex(m => m.label === monthFrom);
    return fromIdx >= 0 ? monthOptions.slice(fromIdx) : monthOptions;
  }, [monthFrom, monthOptions]);

  const selectedMonthCount = useMemo(() => {
    if (!monthFrom || !monthTo) return 0;
    const fromIdx = monthOptions.findIndex(m => m.label === monthFrom);
    const toIdx = monthOptions.findIndex(m => m.label === monthTo);
    if (fromIdx < 0 || toIdx < 0) return 0;
    return toIdx - fromIdx + 1;
  }, [monthFrom, monthTo, monthOptions]);

  // Calculate auto amount based on monthly rates
  const calculatedMonthlyAmount = useMemo(() => {
    if (!monthFrom || !monthTo || selectedMonthCount === 0) return 0;
    const fromIdx = monthOptions.findIndex(m => m.label === monthFrom);
    const toIdx = monthOptions.findIndex(m => m.label === monthTo);
    if (fromIdx < 0 || toIdx < 0) return 0;

    const rates = userGroup?.monthlyRates;
    if (!rates || rates.length === 0) return 0;

    let total = 0;
    for (let i = fromIdx; i <= toIdx; i++) {
      const mo = monthOptions[i];
      total += getMonthlyRateForMonth(mo.label, rates);
    }
    return total;
  }, [monthFrom, monthTo, selectedMonthCount, monthOptions, userGroup]);

  const totalAmount = calculatedMonthlyAmount + (Number(annualAmount) || 0);

  const resetForm = () => {
    setMonthFrom("");
    setMonthTo("");
    setAnnualAmount("");
    setPaymentMethod("");
    setProofUrl("");
  };

  const handleSubmit = async () => {
    if (!user) return;

    const hasMonthly = monthFrom && monthTo && selectedMonthCount > 0;
    const hasAnnual = Number(annualAmount) > 0;

    if (!hasMonthly && !hasAnnual) {
      toast({ title: "ত্রুটি", description: "অন্তত একটি চাঁদার তথ্য দিন।", variant: "destructive" });
      return;
    }
    if (!paymentMethod) {
      toast({ title: "ত্রুটি", description: "পেমেন্ট পদ্ধতি নির্বাচন করুন।", variant: "destructive" });
      return;
    }
    if (!proofUrl && paymentMethod !== "cash") {
      toast({ title: "ত্রুটি", description: "পেমেন্ট প্রুফ আপলোড করুন।", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
       await addPaymentRequest({
         memberId: user.id,
         memberName: user.name,
         assignedAdmin: user.assignedAdmin || "",
         monthFrom: monthFrom || "",
         monthTo: monthTo || "",
         monthCount: selectedMonthCount,
         monthlyAmount: calculatedMonthlyAmount,
         perMonthAmount: selectedMonthCount > 0 ? Math.round(calculatedMonthlyAmount / selectedMonthCount) : 0,
         annualAmount: Number(annualAmount) || 0,
         grandTotal: totalAmount,
         paymentMethod: paymentMethod as PaymentMethod,
         paymentProofUrl: proofUrl,
       });

       // নোটিফিকেশন পাঠান অ্যাডমিনকে
       try {
         await sendNotification({
           title: "নতুন পেমেন্ট রিকোয়েস্ট",
           message: `${user.name} পেমেন্ট রিকোয়েস্ট পাঠিয়েছেন (৳${totalAmount.toLocaleString("bn-BD")})`,
           target: assignedAdminId,
           createdBy: user.id,
           createdByName: user.name,
         });
       } catch (notifErr) {
         console.error("নোটিফিকেশন পাঠাতে ব্যর্থ:", notifErr);
       }

       queryClient.invalidateQueries({ queryKey: ["paymentRequests"] });
       toast({ title: "সফল!", description: "পেমেন্ট রিকোয়েস্ট পাঠানো হয়েছে। অ্যাডমিনের অনুমোদনের অপেক্ষায়।" });
      setOpen(false);
      resetForm();
    } catch (err) {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "রিকোয়েস্ট পাঠানো যায়নি।", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm(); }}>
      <DialogTrigger asChild>
        <Button className="w-full h-11">
          <Send className="h-4 w-4 mr-2" />
          পেমেন্ট রিকোয়েস্ট করুন
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="h-5 w-5 text-primary" />
            পেমেন্ট রিকোয়েস্ট
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Monthly Section */}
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
            {selectedMonthCount > 0 && (
              <div className="rounded-md bg-primary/5 p-2 text-center">
                <p className="text-xs text-muted-foreground">{selectedMonthCount} মাস × স্বয়ংক্রিয় হিসাব</p>
                <p className="text-sm font-bold text-primary">৳{calculatedMonthlyAmount.toLocaleString("bn-BD")}</p>
              </div>
            )}
          </div>

          {/* Annual Section */}
          <div className="rounded-lg border border-border/60 p-3 space-y-3 bg-secondary/20">
            <h4 className="text-sm font-semibold text-foreground">
              বাৎসরিক এককালীন
              <span className="text-[10px] text-muted-foreground font-normal ml-1">(ঐচ্ছিক)</span>
            </h4>
            <Input
              type="number"
              placeholder={userGroup?.annualDueAmount ? `৳${userGroup.annualDueAmount}` : "টাকার পরিমাণ"}
              value={annualAmount}
              onChange={(e) => setAnnualAmount(e.target.value)}
              className="h-9"
            />
          </div>

          {/* Payment Method */}
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold">পেমেন্ট পদ্ধতি *</Label>
            <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}>
              <SelectTrigger><SelectValue placeholder="পদ্ধতি নির্বাচন করুন" /></SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((pm) => (
                  <SelectItem key={pm.value} value={pm.value}>{pm.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Payment Proof */}
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold">পেমেন্ট প্রুফ {paymentMethod !== "cash" && "*"}</Label>
            <FileUpload
              memberId={user?.id || ""}
              fileType="payment-proof"
              onUploadComplete={(url) => setProofUrl(url)}
              currentUrl={proofUrl}
              label="স্ক্রিনশট আপলোড করুন"
            />
          </div>

          {/* Total */}
          {totalAmount > 0 && (
            <div className="rounded-lg bg-primary/10 p-3 text-center">
              <p className="text-xs text-muted-foreground">মোট পরিমাণ</p>
              <p className="text-xl font-bold text-primary">৳{totalAmount.toLocaleString("bn-BD")}</p>
            </div>
          )}

          <Button
            className="w-full h-11"
            onClick={handleSubmit}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> পাঠানো হচ্ছে...</>
            ) : (
              <><Send className="h-4 w-4 mr-2" /> রিকোয়েস্ট পাঠান</>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PaymentRequestForm;
