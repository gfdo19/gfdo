import { useState } from "react";
import {
  Calendar, CheckCircle2, XCircle, Clock, Plus, Loader2, Save,
  Image, Hash, User, ChevronDown, ChevronUp, Banknote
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
  onAddPayment?: (year: string, payment: {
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
  const currentYear = new Date().getFullYear();
  const annualAmount = groupData?.annualDueAmount || 0;

  const [expandedYear, setExpandedYear] = useState<number | null>(null);
  const [payDialog, setPayDialog] = useState<{ year: number; due?: AnnualDue } | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().split("T")[0]);
  const [payReceiptNo, setPayReceiptNo] = useState("");
  const [payReceiptUrl, setPayReceiptUrl] = useState("");
  const [paying, setPaying] = useState(false);

  // Generate years
  const years: number[] = [];
  for (let y = startYear; y <= currentYear; y++) years.push(y);

  const getDue = (year: number): AnnualDue | undefined =>
    annualDues.find(d => String(d.year) === String(year));

  const getYearPaid = (due?: AnnualDue): number => {
    if (!due) return 0;
    if (due.payments && due.payments.length > 0) {
      return due.payments.reduce((s, p) => s + p.amount, 0);
    }
    return due.amount || 0;
  };

  // Calculate totals
  const totalTarget = years.length * annualAmount;
  const totalPaid = years.reduce((s, y) => s + getYearPaid(getDue(y)), 0);
  const totalUnpaid = Math.max(0, totalTarget - totalPaid);

  // Find last paid year
  const lastPaidYear = [...years].reverse().find(y => {
    const paid = getYearPaid(getDue(y));
    return paid >= annualAmount && annualAmount > 0;
  });

  const handlePaySubmit = async () => {
    if (!payDialog || !onAddPayment) return;
    setPaying(true);
    try {
      await onAddPayment(String(payDialog.year), {
        amount: Number(payAmount),
        paidDate: payDate,
        receiver: "",
        receiptNumber: payReceiptNo,
        receiptUrl: payReceiptUrl,
      });
      setPayDialog(null);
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
        {/* Header */}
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
              <span className="text-[10px] text-muted-foreground">জমা: <span className="font-semibold text-success">৳{totalPaid.toLocaleString("bn-BD")}</span></span>
            </div>
            {totalUnpaid > 0 && (
              <div className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-destructive" />
                <span className="text-[10px] text-muted-foreground">বকেয়া: <span className="font-semibold text-destructive">৳{totalUnpaid.toLocaleString("bn-BD")}</span></span>
              </div>
            )}
          </div>
          {lastPaidYear && (
            <p className="text-[10px] text-success font-medium mt-1">
              ✓ {lastPaidYear} সাল পর্যন্ত সম্পূর্ণ পরিশোধিত
            </p>
          )}
        </div>

        {/* Year List */}
        <div className="divide-y divide-border/30">
          {years.map(year => {
            const due = getDue(year);
            const paid = getYearPaid(due);
            const target = annualAmount;
            const remaining = Math.max(0, target - paid);
            const isFullPaid = target > 0 && paid >= target;
            const isPartial = paid > 0 && !isFullPaid;
            const isExpanded = expandedYear === year;
            const payments = due?.payments || [];

            return (
              <div key={year}>
                <button
                  onClick={() => setExpandedYear(isExpanded ? null : year)}
                  className={`w-full px-4 py-3 text-left transition-colors ${
                    isFullPaid ? "bg-success/5" : isPartial ? "bg-warning/5" : "bg-destructive/5"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                        isFullPaid ? "bg-success/15" : isPartial ? "bg-warning/15" : "bg-destructive/15"
                      }`}>
                        {isFullPaid ? <CheckCircle2 className="h-4 w-4 text-success" /> :
                         isPartial ? <Clock className="h-4 w-4 text-warning" /> :
                         <XCircle className="h-4 w-4 text-destructive" />}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground">{year}</p>
                        <p className={`text-[10px] font-medium ${
                          isFullPaid ? "text-success" : isPartial ? "text-warning" : "text-destructive"
                        }`}>
                          {isFullPaid ? "সম্পূর্ণ পরিশোধিত" : isPartial ? "আংশিক পরিশোধিত" : "বকেয়া"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        {target > 0 && <p className="text-[10px] text-muted-foreground">৳{target.toLocaleString("bn-BD")}</p>}
                        <p className="text-xs font-bold text-foreground">জমা: ৳{paid.toLocaleString("bn-BD")}</p>
                        {remaining > 0 && <p className="text-[10px] text-destructive font-medium">বাকি: ৳{remaining.toLocaleString("bn-BD")}</p>}
                      </div>
                      {isExpanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                    </div>
                  </div>
                </button>

                {/* Expanded Payment History */}
                {isExpanded && (
                  <div className="bg-secondary/20 px-4 py-3 space-y-2">
                    {payments.length > 0 ? (
                      <>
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
                      </>
                    ) : (
                      <p className="text-[10px] text-muted-foreground text-center py-2">কোনো পেমেন্ট রেকর্ড নেই</p>
                    )}

                    {/* Add Payment (Admin) */}
                    {isAdmin && remaining > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full h-8 text-xs"
                        onClick={() => {
                          setPayDialog({ year, due });
                          setPayAmount("");
                          setPayDate(new Date().toISOString().split("T")[0]);
                          setPayReceiptNo("");
                          setPayReceiptUrl("");
                        }}
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        পেমেন্ট যোগ করুন
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {years.length === 0 && (
          <p className="text-xs text-muted-foreground text-center py-6">কোনো রেকর্ড নেই</p>
        )}
      </div>

      {/* Payment Dialog */}
      {payDialog && (
        <Dialog open={!!payDialog} onOpenChange={() => setPayDialog(null)}>
          <DialogContent className="max-w-xs">
            <DialogHeader>
              <DialogTitle className="text-sm">{payDialog.year} - এককালীন চাঁদা জমা</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              {/* Summary */}
              <div className="rounded-lg bg-secondary/30 p-2.5">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="text-[10px] text-muted-foreground">মোট</p>
                    <p className="text-xs font-bold text-foreground">৳{annualAmount.toLocaleString("bn-BD")}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">জমা</p>
                    <p className="text-xs font-bold text-success">৳{getYearPaid(payDialog.due).toLocaleString("bn-BD")}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">বাকি</p>
                    <p className="text-xs font-bold text-destructive">
                      ৳{Math.max(0, annualAmount - getYearPaid(payDialog.due)).toLocaleString("bn-BD")}
                    </p>
                  </div>
                </div>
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
