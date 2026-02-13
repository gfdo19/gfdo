import { useState } from "react";
import {
  Calendar, CheckCircle2, XCircle, Clock, Plus, Loader2, Save,
  Image, Hash, User, ChevronDown, ChevronUp, Banknote, ArrowDown, History
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AnnualDue, AnnualDuePayment, Group } from "@/lib/types";

interface AnnualDuesCardProps {
  annualDues: AnnualDue[];
  memberGroup: string;
  groups: Group[];
  isAdmin: boolean;
  memberId: string;
  onAddPayment?: (payment: {
    amount: number;
    paidDate: string;
    receiver: string;
    receiptNumber: string;
    receiptUrl: string;
  }) => Promise<void>;
  onImageView?: (url: string, title: string) => void;
}

const AnnualDuesCard = ({
  annualDues, memberGroup, groups, isAdmin, memberId,
  onAddPayment, onImageView
}: AnnualDuesCardProps) => {
  const groupData = groups.find(g => g.name === memberGroup);
  const startDate = groupData ? new Date(groupData.startDate) : new Date(2024, 0, 1);
  const startYear = startDate.getFullYear();
  const startMonth = startDate.getMonth(); // 0-indexed
  // ভাঙতি বছর স্কিপ - পূর্ণাঙ্গ বছর থেকে শুরু
  const firstFullYear = startMonth === 0 ? startYear : startYear + 1;
  const currentYear = new Date().getFullYear();
  const annualAmount = groupData?.annualDueAmount || 0;

  const [expandedYear, setExpandedYear] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showPayDialog, setShowPayDialog] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().split("T")[0]);
  const [payReceiptNo, setPayReceiptNo] = useState("");
  const [payReceiptUrl, setPayReceiptUrl] = useState("");
  const [paying, setPaying] = useState(false);

  // Generate years from first full year to current (and beyond for advance)
  const years: number[] = [];
  for (let y = firstFullYear; y <= currentYear; y++) years.push(y);

  // Get all payments across all annual dues, sorted by date
  const allPayments: (AnnualDuePayment & { year?: string })[] = [];
  annualDues.forEach(d => {
    if (d.payments && d.payments.length > 0) {
      d.payments.forEach(p => allPayments.push({ ...p, year: d.year }));
    } else if (d.amount > 0) {
      allPayments.push({
        id: d.id,
        amount: d.amount,
        paidDate: d.paidDate,
        receiver: d.receiver,
        receiptNumber: "",
        receiptUrl: d.receiptUrl,
        year: d.year,
      });
    }
  });

  // Calculate cumulative: total paid fills years from firstFullYear
  const totalAllPaid = allPayments.reduce((s, p) => s + p.amount, 0);

  // Calculate how many years are fully paid and remaining
  let cumulative = 0;
  let paidUpToYear: number | null = null;
  const yearStatuses: { year: number; paid: number; target: number; remaining: number; status: "paid" | "partial" | "unpaid" | "advance" }[] = [];

  for (const y of years) {
    const target = annualAmount;
    const availableForYear = Math.min(target, Math.max(0, totalAllPaid - cumulative));
    cumulative += availableForYear;
    const remaining = Math.max(0, target - availableForYear);
    const status = availableForYear >= target && target > 0 ? "paid" : availableForYear > 0 ? "partial" : "unpaid";
    if (status === "paid") paidUpToYear = y;
    yearStatuses.push({ year: y, paid: availableForYear, target, remaining, status });
  }

  // Check for advance payment (paid more than total target)
  const totalTarget = years.length * annualAmount;
  const advanceAmount = Math.max(0, totalAllPaid - totalTarget);
  if (advanceAmount > 0 && annualAmount > 0) {
    // Add advance years
    let advanceRemaining = advanceAmount;
    let advanceYear = currentYear + 1;
    while (advanceRemaining > 0) {
      const forThisYear = Math.min(annualAmount, advanceRemaining);
      yearStatuses.push({
        year: advanceYear,
        paid: forThisYear,
        target: annualAmount,
        remaining: Math.max(0, annualAmount - forThisYear),
        status: forThisYear >= annualAmount ? "paid" : "partial",
      });
      if (forThisYear >= annualAmount) paidUpToYear = advanceYear;
      advanceRemaining -= forThisYear;
      advanceYear++;
    }
  }

  const totalUnpaid = Math.max(0, totalTarget - totalAllPaid);

  // Get payments for a specific year from annualDues
  const getYearPayments = (year: number): AnnualDuePayment[] => {
    const due = annualDues.find(d => String(d.year) === String(year));
    return due?.payments || [];
  };

  const handlePaySubmit = async () => {
    if (!onAddPayment) return;
    setPaying(true);
    try {
      await onAddPayment({
        amount: Number(payAmount),
        paidDate: payDate,
        receiver: "",
        receiptNumber: payReceiptNo,
        receiptUrl: payReceiptUrl,
      });
      setShowPayDialog(false);
      setPayAmount("");
      setPayReceiptNo("");
      setPayReceiptUrl("");
    } finally {
      setPaying(false);
    }
  };

  return (
    <>
      <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
        {/* Header with Summary */}
        <div className="p-3 border-b border-border/50">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Banknote className="h-4 w-4 text-primary" />
            এককালীন বাৎসরিক চাঁদা
          </h3>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            {annualAmount > 0 && (
              <span className="text-[10px] text-muted-foreground">
                প্রতি বছর: <span className="font-semibold text-foreground">৳{annualAmount.toLocaleString("bn-BD")}</span>
              </span>
            )}
            <div className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-success" />
              <span className="text-[10px] text-muted-foreground">জমা: <span className="font-semibold text-success">৳{totalAllPaid.toLocaleString("bn-BD")}</span></span>
            </div>
            {totalUnpaid > 0 && (
              <div className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-destructive" />
                <span className="text-[10px] text-muted-foreground">বকেয়া: <span className="font-semibold text-destructive">৳{totalUnpaid.toLocaleString("bn-BD")}</span></span>
              </div>
            )}
            {advanceAmount > 0 && (
              <div className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-info" />
                <span className="text-[10px] text-muted-foreground">অগ্রিম: <span className="font-semibold text-info">৳{advanceAmount.toLocaleString("bn-BD")}</span></span>
              </div>
            )}
          </div>
          {paidUpToYear && (
            <p className="text-[10px] text-success font-medium mt-1">
              ✓ {paidUpToYear} সাল পর্যন্ত সম্পূর্ণ পরিশোধিত
            </p>
          )}

          {/* Payment Button at Top */}
          {isAdmin && (
            <Button
              size="sm"
              className="w-full mt-2.5 h-9 text-xs font-semibold"
              onClick={() => {
                setShowPayDialog(true);
                setPayAmount("");
                setPayDate(new Date().toISOString().split("T")[0]);
                setPayReceiptNo("");
                setPayReceiptUrl("");
              }}
            >
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              এককালীন চাঁদা জমা দিন
            </Button>
          )}

          {/* History Toggle */}
          {allPayments.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="w-full mt-2 h-8 text-xs"
              onClick={() => setShowHistory(!showHistory)}
            >
              <History className="h-3.5 w-3.5 mr-1.5" />
              পেমেন্ট হিস্ট্রি ({allPayments.length} টি)
              {showHistory ? <ChevronUp className="h-3.5 w-3.5 ml-auto" /> : <ChevronDown className="h-3.5 w-3.5 ml-auto" />}
            </Button>
          )}
        </div>

        {/* Payment History (collapsible) */}
        {showHistory && allPayments.length > 0 && (
          <div className="bg-secondary/20 px-4 py-3 space-y-2 border-b border-border/50">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              সকল পেমেন্ট হিস্ট্রি
            </p>
            {allPayments.sort((a, b) => (b.paidDate || "").localeCompare(a.paidDate || "")).map((p, i) => (
              <div key={p.id || i} className="rounded-lg bg-card p-2.5 border border-border/30">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-success/10">
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-foreground">৳{p.amount.toLocaleString("bn-BD")}</p>
                      <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                        <span className="flex items-center gap-0.5">
                          <Calendar className="h-2.5 w-2.5" /> {p.paidDate}
                        </span>
                        {p.receiptNumber && (
                          <span className="flex items-center gap-0.5">
                            <Hash className="h-2.5 w-2.5" /> {p.receiptNumber}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {p.receiver && (
                      <span className="text-[9px] text-muted-foreground flex items-center gap-0.5">
                        <User className="h-2.5 w-2.5" /> {p.receiver}
                      </span>
                    )}
                    {p.receiptUrl && (
                      <button
                        onClick={() => onImageView?.(p.receiptUrl, `রিসিপ্ট #${p.receiptNumber || i + 1}`)}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 hover:bg-primary/20 transition-colors"
                      >
                        <Image className="h-3 w-3 text-primary" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="divide-y divide-border/30">
          {yearStatuses.map(({ year, paid, target, remaining, status }) => {
            const isFullPaid = status === "paid";
            const isPartial = status === "partial";
            const isAdvance = year > currentYear;
            const isExpanded = expandedYear === year;
            const payments = getYearPayments(year);

            return (
              <div key={year}>
                <button
                  onClick={() => setExpandedYear(isExpanded ? null : year)}
                  className={`w-full px-4 py-3 text-left transition-colors ${
                    isAdvance ? "bg-info/5" : isFullPaid ? "bg-success/5" : isPartial ? "bg-warning/5" : "bg-destructive/5"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                        isAdvance ? "bg-info/15" : isFullPaid ? "bg-success/15" : isPartial ? "bg-warning/15" : "bg-destructive/15"
                      }`}>
                        {isFullPaid || isAdvance ? <CheckCircle2 className={`h-4 w-4 ${isAdvance ? "text-info" : "text-success"}`} /> :
                         isPartial ? <Clock className="h-4 w-4 text-warning" /> :
                         <XCircle className="h-4 w-4 text-destructive" />}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground">
                          {year} {isAdvance && <span className="text-[10px] font-normal text-info">(অগ্রিম)</span>}
                        </p>
                        <p className={`text-[10px] font-medium ${
                          isAdvance ? "text-info" : isFullPaid ? "text-success" : isPartial ? "text-warning" : "text-destructive"
                        }`}>
                          {isAdvance ? "অগ্রিম পরিশোধিত" : isFullPaid ? "সম্পূর্ণ পরিশোধিত" : isPartial ? "আংশিক পরিশোধিত" : "বকেয়া"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        {target > 0 && <p className="text-[10px] text-muted-foreground">৳{target.toLocaleString("bn-BD")}</p>}
                        <p className="text-xs font-bold text-foreground">জমা: ৳{paid.toLocaleString("bn-BD")}</p>
                        {remaining > 0 && <p className="text-[10px] text-destructive font-medium">বাকি: ৳{remaining.toLocaleString("bn-BD")}</p>}
                      </div>
                      {payments.length > 0 && (
                        isExpanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                  </div>
                </button>

                {/* Expanded Payment History */}
                {isExpanded && payments.length > 0 && (
                  <div className="bg-secondary/20 px-4 py-3 space-y-2">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                      পেমেন্ট হিস্ট্রি ({payments.length} কিস্তি)
                    </p>
                    {payments.map((p, i) => (
                      <div key={p.id || i} className="rounded-lg bg-card p-2.5 border border-border/30">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-success/10">
                              <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                            </div>
                            <div>
                              <p className="text-xs font-semibold text-foreground">৳{p.amount.toLocaleString("bn-BD")}</p>
                              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                <span className="flex items-center gap-0.5">
                                  <Calendar className="h-2.5 w-2.5" /> {p.paidDate}
                                </span>
                                {p.receiptNumber && (
                                  <span className="flex items-center gap-0.5">
                                    <Hash className="h-2.5 w-2.5" /> {p.receiptNumber}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {p.receiver && (
                              <span className="text-[9px] text-muted-foreground flex items-center gap-0.5">
                                <User className="h-2.5 w-2.5" /> {p.receiver}
                              </span>
                            )}
                            {p.receiptUrl && (
                              <button
                                onClick={() => onImageView?.(p.receiptUrl, `রিসিপ্ট #${p.receiptNumber || i + 1}`)}
                                className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 hover:bg-primary/20 transition-colors"
                              >
                                <Image className="h-3 w-3 text-primary" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {yearStatuses.length === 0 && (
          <p className="text-xs text-muted-foreground text-center py-6">কোনো রেকর্ড নেই</p>
        )}
      </div>

      {/* Payment Dialog */}
      {showPayDialog && (
        <Dialog open={showPayDialog} onOpenChange={() => setShowPayDialog(false)}>
          <DialogContent className="max-w-xs">
            <DialogHeader>
              <DialogTitle className="text-sm">এককালীন চাঁদা জমা দিন</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              {/* Current Status */}
              <div className="rounded-lg bg-secondary/30 p-2.5">
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div>
                    <p className="text-[10px] text-muted-foreground">মোট জমা</p>
                    <p className="text-xs font-bold text-success">৳{totalAllPaid.toLocaleString("bn-BD")}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">মোট বকেয়া</p>
                    <p className="text-xs font-bold text-destructive">৳{totalUnpaid.toLocaleString("bn-BD")}</p>
                  </div>
                </div>
                {paidUpToYear && (
                  <p className="text-[10px] text-success text-center mt-1.5 font-medium">
                    ✓ {paidUpToYear} সাল পর্যন্ত পরিশোধিত
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <Label className="text-xs">পরিমাণ (৳) *</Label>
                <Input type="number" value={payAmount} onChange={e => setPayAmount(e.target.value)} placeholder="টাকার পরিমাণ" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">তারিখ *</Label>
                <Input type="date" value={payDate} onChange={e => setPayDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">রিসিপ্ট নম্বর</Label>
                <Input value={payReceiptNo} onChange={e => setPayReceiptNo(e.target.value)} placeholder="যেমন: R-001" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">রিসিপ্ট ছবি URL</Label>
                <Input value={payReceiptUrl} onChange={e => setPayReceiptUrl(e.target.value)} placeholder="Google Drive ছবির লিংক" />
              </div>
              <Button
                className="w-full"
                disabled={paying || !payAmount}
                onClick={handlePaySubmit}
              >
                {paying ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                {paying ? "সংরক্ষণ হচ্ছে..." : "পেমেন্ট সংরক্ষণ করুন"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
};

export default AnnualDuesCard;
