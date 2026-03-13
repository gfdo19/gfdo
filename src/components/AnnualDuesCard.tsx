import { useState } from "react";
import {
  Calendar, CheckCircle2, XCircle, Clock,
  Image, Hash, User, ChevronDown, ChevronUp, Banknote, History, Trash2, Loader2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AnnualDue, AnnualDuePayment, Group } from "@/lib/types";
import { formatBDShortDate } from "@/lib/dateUtils";

interface AnnualDuesCardProps {
  annualDues: AnnualDue[];
  memberGroup: string;
  groups: Group[];
  isAdmin: boolean;
  memberId: string;
  memberShares?: number;
  onAddPayment?: (payment: {
    amount: number;
    paidDate: string;
    receiver: string;
    receiptNumber: string;
    receiptUrl: string;
  }) => Promise<void>;
  onDeletePayment?: (dueId: string, paymentId: string, amount: number, receiptNumber: string) => Promise<void>;
  onImageView?: (url: string, title: string) => void;
}

const AnnualDuesCard = ({
  annualDues, memberGroup, groups, isAdmin, memberId,
  memberShares = 1, onAddPayment, onDeletePayment, onImageView
}: AnnualDuesCardProps) => {
  const groupData = groups.find(g => g.name === memberGroup);
  const startDate = groupData ? new Date(groupData.startDate) : new Date(2024, 0, 1);
  const startYear = startDate.getFullYear();
  const startMonth = startDate.getMonth(); // 0-indexed
  // ভাঙতি বছর স্কিপ - পূর্ণাঙ্গ বছর থেকে শুরু
  const firstFullYear = startMonth === 0 ? startYear : startYear + 1;
  const currentYear = new Date().getFullYear();
  const baseAnnualAmount = groupData?.annualDueAmount || 1000;
  const annualAmount = baseAnnualAmount * memberShares; // শেয়ার অনুযায়ী গুণ

  const [expandedYear, setExpandedYear] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);

  // Generate years from first full year to current (and beyond for advance)
  const years: number[] = [];
  for (let y = firstFullYear; y <= currentYear; y++) years.push(y);

  // Get all payments across all annual dues, sorted by date
  const allPayments: (AnnualDuePayment & { year?: string })[] = [];
  annualDues.forEach(d => {
    // payments string হলে parse করা
    let payments: AnnualDuePayment[] = [];
    if (Array.isArray(d.payments)) {
      payments = d.payments;
    } else if (typeof d.payments === 'string' && d.payments) {
      try { payments = JSON.parse(d.payments); } catch { payments = []; }
    }
    
    if (payments.length > 0) {
      payments.forEach(p => allPayments.push({ ...p, amount: Number((p as AnnualDuePayment).amount || 0), year: d.year }));
    } else if (Number(d.amount || 0) > 0) {
      allPayments.push({
        id: d.id,
        amount: Number(d.amount || 0),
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

  const normalizeYearValue = (value: unknown): number => {
    const raw = String(value ?? "").trim();
    const en = raw.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
    const match = en.match(/\d{4}/);
    return match ? Number(match[0]) : NaN;
  };

  // Get payments for a specific year from annualDues
  const getYearPayments = (year: number): AnnualDuePayment[] => {
    const due = annualDues.find(d => normalizeYearValue(d.year) === year);
    if (!due) return [];

    if (Array.isArray(due.payments) && due.payments.length > 0) {
      return due.payments.map((p) => ({ ...p, amount: Number(p.amount || 0) }));
    }

    if (typeof due.payments === "string" && due.payments) {
      try {
        const parsed = JSON.parse(due.payments);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((p) => ({ ...p, amount: Number(p.amount || 0) }));
        }
      } catch {
        // ignore and fallback below
      }
    }

    // Fallback: legacy/partial data where amount আছে কিন্তু payments array নেই
    if (Number(due.amount || 0) > 0) {
      return [{
        id: `${due.id}_fallback`,
        amount: Number(due.amount || 0),
        paidDate: due.paidDate || "",
        receiver: due.receiver || "",
        receiptNumber: "",
        receiptUrl: due.receiptUrl || "",
      } as AnnualDuePayment];
    }

    return [];
  };

  

  return (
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
                        <Calendar className="h-2.5 w-2.5" /> {formatBDShortDate(p.paidDate)}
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
          const dueRecord = annualDues.find(d => normalizeYearValue(d.year) === year);
          const canExpand = payments.length > 0 || !!dueRecord;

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
                    {canExpand && (isExpanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />)}
                  </div>
                </div>
              </button>

              {/* Expanded Payment History */}
              {isExpanded && canExpand && (
                <div className="bg-secondary/20 px-4 py-3 space-y-2">
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                    পেমেন্ট হিস্ট্রি ({payments.length} কিস্তি)
                  </p>

                  {payments.length === 0 && (
                    <div className="rounded-lg bg-card p-3 border border-border/30">
                      <p className="text-xs text-muted-foreground">এই বছরের কিস্তি লিস্ট পাওয়া যায়নি, কিন্তু রেকর্ড আছে।</p>
                      {isAdmin && onDeletePayment && dueRecord && Number(dueRecord.amount || 0) > 0 && (
                        <Button
                          size="sm"
                          variant="destructive"
                          className="mt-2 h-8"
                          onClick={() => {
                            if (confirm(`${year} সালের ৳${Number(dueRecord.amount || 0).toLocaleString("bn-BD")} বাৎসরিক জমা রিসেট করবেন?`)) {
                              setDeletingPaymentId(`year-${year}`);
                              onDeletePayment(dueRecord.id, `year-${year}`, Number(dueRecord.amount || 0), "")
                                .finally(() => setDeletingPaymentId(null));
                            }
                          }}
                          disabled={deletingPaymentId === `year-${year}`}
                        >
                          {deletingPaymentId === `year-${year}` ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Trash2 className="h-3.5 w-3.5 mr-1" />}
                          এই বছরের জমা রিসেট করুন
                        </Button>
                      )}
                    </div>
                  )}

                  {payments.map((p, i) => {
                    return (
                    <div key={p.id || i} className="rounded-lg bg-card p-2.5 border border-border/30">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-success/10">
                            <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-foreground">৳{Number(p.amount).toLocaleString("bn-BD")}</p>
                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                              <span className="flex items-center gap-0.5">
                                <Calendar className="h-2.5 w-2.5" /> {formatBDShortDate(p.paidDate)}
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
                          {isAdmin && onDeletePayment && dueRecord && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (confirm(`৳${Number(p.amount).toLocaleString("bn-BD")} পেমেন্ট ডিলিট করবেন?`)) {
                                  setDeletingPaymentId(String(p.id));
                                  onDeletePayment(dueRecord.id, String(p.id), Number(p.amount), p.receiptNumber || "")
                                    .finally(() => setDeletingPaymentId(null));
                                }
                              }}
                              disabled={deletingPaymentId === String(p.id)}
                              className="flex h-6 w-6 items-center justify-center rounded-md bg-destructive/10 hover:bg-destructive/20 transition-colors"
                            >
                              {deletingPaymentId === String(p.id)
                                ? <Loader2 className="h-3 w-3 text-destructive animate-spin" />
                                : <Trash2 className="h-3 w-3 text-destructive" />}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    );
                  })}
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
  );
};

export default AnnualDuesCard;
