import { useState } from "react";
import {
  Calendar, CheckCircle2, XCircle, Clock, Plus, Loader2, Save,
  Image, Hash, User, ChevronDown, ChevronUp, AlertCircle, History, Search
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatBDShortDate } from "@/lib/dateUtils";
import type { SpecialDue, SpecialDueDefinition } from "@/lib/types";
import FileUpload from "@/components/FileUpload";
import { lookupReceipt } from "@/lib/googleSheets";
import { useToast } from "@/hooks/use-toast";

interface SpecialDuesCardProps {
  specialDues: SpecialDue[];
  definitions: SpecialDueDefinition[];
  isAdmin: boolean;
  memberId: string;
  memberShares?: number;
  onAddPayment?: (dueTitle: string, payment: {
    amount: number;
    paidDate: string;
    receiver: string;
    receiptNumber: string;
    receiptUrl: string;
  }) => Promise<void>;
  onImageView?: (url: string, title: string) => void;
}

const SpecialDuesCard = ({
  specialDues, definitions, isAdmin, memberId,
  memberShares = 1, onAddPayment, onImageView
}: SpecialDuesCardProps) => {
  const [expandedDue, setExpandedDue] = useState<string | null>(null);
  const [showPayDialog, setShowPayDialog] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().split("T")[0]);
  const [payReceiptNo, setPayReceiptNo] = useState("");
  const [payReceiptUrl, setPayReceiptUrl] = useState("");
  const [paying, setPaying] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const { toast } = useToast();

  // Build card data from definitions (শেয়ার অনুযায়ী গুণ)
  const dueCards = definitions.map(def => {
    const due = specialDues.find(d => d.title === def.title);
    const payments = Array.isArray(due?.payments) ? due.payments : (typeof due?.payments === 'string' ? (() => { try { return JSON.parse(due.payments); } catch { return []; } })() : []);
    const totalPaid = payments.reduce((s: number, p: any) => s + Number(p.amount), 0) || due?.amount || 0;
    const targetAmount = def.amount * memberShares; // শেয়ার অনুযায়ী গুণ
    const remaining = Math.max(0, targetAmount - totalPaid);
    const status = totalPaid >= targetAmount ? "paid" : totalPaid > 0 ? "partial" : "unpaid";
    return {
      ...def,
      amount: targetAmount, // শেয়ার-গুণিত পরিমাণ
      due,
      totalPaid,
      remaining,
      status,
      payments,
    };
  });

  const totalAllPaid = dueCards.reduce((s, d) => s + d.totalPaid, 0);
  const totalAllDue = dueCards.reduce((s, d) => s + d.amount, 0);
  const totalUnpaid = Math.max(0, totalAllDue - totalAllPaid);

  const handleReceiptLookup = async () => {
    if (!payReceiptNo.trim()) return;
    setLookingUp(true);
    try {
      const result = await lookupReceipt(payReceiptNo.trim());
      if (result.found && result.receiptUrl) {
        setPayReceiptUrl(result.receiptUrl);
        toast({ title: "রিসিপ্ট পাওয়া গেছে", description: "রিসিপ্ট ছবি স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে।" });
      } else {
        toast({ title: "পাওয়া যায়নি", description: "এই রিসিপ্ট নম্বরে কোনো ছবি সংরক্ষিত নেই।", variant: "destructive" });
      }
    } catch {
      // silently fail
    } finally {
      setLookingUp(false);
    }
  };

  const handlePaySubmit = async (title: string) => {
    if (!onAddPayment) return;
    setPaying(true);
    try {
      await onAddPayment(title, {
        amount: Number(payAmount),
        paidDate: payDate,
        receiver: "",
        receiptNumber: payReceiptNo,
        receiptUrl: payReceiptUrl,
      });
      setShowPayDialog(null);
      setPayAmount("");
      setPayReceiptNo("");
      setPayReceiptUrl("");
    } finally {
      setPaying(false);
    }
  };

  if (definitions.length === 0) {
    return (
      <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50">
        <h3 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-accent" />
          বিশেষ এককালীন চাঁদা
        </h3>
        <p className="text-xs text-muted-foreground text-center py-3">কোনো বিশেষ চাঁদা ঘোষিত হয়নি</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
      {/* Header */}
      <div className="p-3 border-b border-border/50">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-accent" />
          বিশেষ এককালীন চাঁদা
        </h3>
        <div className="flex flex-wrap items-center gap-3 mt-2">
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
        </div>
      </div>

      {/* Due List */}
      <div className="divide-y divide-border/30">
        {dueCards.map((card) => {
          const isFullPaid = card.status === "paid";
          const isPartial = card.status === "partial";
          const isExpanded = expandedDue === card.id;

          return (
            <div key={card.id}>
              <div className="px-4 py-3">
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
                      <p className="text-sm font-bold text-foreground">{card.title}</p>
                      <p className={`text-[10px] font-medium ${
                        isFullPaid ? "text-success" : isPartial ? "text-warning" : "text-destructive"
                      }`}>
                        {isFullPaid ? "সম্পূর্ণ পরিশোধিত" : isPartial ? "আংশিক পরিশোধিত" : "বকেয়া"}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-muted-foreground">৳{card.amount.toLocaleString("bn-BD")}</p>
                    <p className="text-xs font-bold text-foreground">জমা: ৳{card.totalPaid.toLocaleString("bn-BD")}</p>
                    {card.remaining > 0 && <p className="text-[10px] text-destructive font-medium">বাকি: ৳{card.remaining.toLocaleString("bn-BD")}</p>}
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex gap-2 mt-2">
                  {isAdmin && !isFullPaid && (
                    <Button
                      size="sm"
                      className="flex-1 h-7 text-[10px]"
                      onClick={() => {
                        setShowPayDialog(card.title);
                        setPayAmount("");
                        setPayDate(new Date().toISOString().split("T")[0]);
                        setPayReceiptNo("");
                        setPayReceiptUrl("");
                      }}
                    >
                      <Plus className="h-3 w-3 mr-1" />
                      জমা দিন
                    </Button>
                  )}
                  {card.payments.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[10px]"
                      onClick={() => setExpandedDue(isExpanded ? null : card.id)}
                    >
                      <History className="h-3 w-3 mr-1" />
                      হিস্ট্রি ({card.payments.length})
                      {isExpanded ? <ChevronUp className="h-3 w-3 ml-1" /> : <ChevronDown className="h-3 w-3 ml-1" />}
                    </Button>
                  )}
                </div>
              </div>

              {/* Payment History */}
              {isExpanded && card.payments.length > 0 && (
                <div className="bg-secondary/20 px-4 py-3 space-y-2">
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                    পেমেন্ট হিস্ট্রি ({card.payments.length} কিস্তি)
                  </p>
                  {card.payments.map((p, i) => (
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
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Payment Dialog */}
      {showPayDialog && (
        <Dialog open={!!showPayDialog} onOpenChange={() => setShowPayDialog(null)}>
          <DialogContent className="max-w-xs">
            <DialogHeader>
              <DialogTitle className="text-sm">বিশেষ চাঁদা জমা দিন - {showPayDialog}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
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
                <div className="flex gap-1">
                  <Input value={payReceiptNo} onChange={e => setPayReceiptNo(e.target.value)} placeholder="যেমন: R-001" />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0 h-10 px-2"
                    disabled={!payReceiptNo.trim() || lookingUp}
                    onClick={handleReceiptLookup}
                  >
                    {lookingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <FileUpload
                label="রিসিপ্ট ছবি আপলোড"
                currentUrl={payReceiptUrl}
                onUploadComplete={(url) => setPayReceiptUrl(url)}
                memberId={memberId}
                fileType="receipt"
              />
              <Button
                className="w-full"
                disabled={paying || !payAmount}
                onClick={() => handlePaySubmit(showPayDialog)}
              >
                {paying ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                {paying ? "সংরক্ষণ হচ্ছে..." : "পেমেন্ট সংরক্ষণ করুন"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default SpecialDuesCard;
