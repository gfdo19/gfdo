import { useState } from "react";
import { HandCoins, Plus, Loader2, Eye, ChevronRight, ArrowUpRight, ArrowDownRight, X, CheckCircle2, XCircle, Ban } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getInvestments, addInvestment, updateInvestment, addInvestmentPayment, isConfigured } from "@/lib/googleSheets";
import { getAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { getDriveImageUrl } from "@/lib/driveImage";
import type { Investment, InvestmentPayment } from "@/lib/types";
import { formatBDShortDate } from "@/lib/dateUtils";
import FileUpload from "@/components/FileUpload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const formatTaka = (n: number) => `৳${n.toLocaleString("bn-BD")}`;

interface InvestmentManagementProps {
  canManage: boolean;
  totalInvestment: number;
  totalReturn: number;
  isAdministrator?: boolean;
  isAdminOnly?: boolean;
  adminMembers?: Array<{ id: string; name: string; role: string }>;
  currentUserId?: string;
  currentUserName?: string;
}
const InvestmentManagement = ({ canManage, totalInvestment, totalReturn, isAdministrator = false, isAdminOnly = false, adminMembers = [], currentUserId, currentUserName }: InvestmentManagementProps) => {
  const configured = isConfigured();
  const user = getAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedInvestment, setSelectedInvestment] = useState<Investment | null>(null);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [showStatusForm, setShowStatusForm] = useState(false);
  const [viewImageUrl, setViewImageUrl] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "completed" | "cancelled">("all");

  // Creation form
  const [form, setForm] = useState({
    description: "",
    amount: "",
    date: new Date().toISOString().split("T")[0],
    type: "ব্যবসা",
    recipientName: "",
    recipientPhone: "",
    recipientAddress: "",
    recipientNidUrl: "",
    agreementUrl: "",
    totalInstallments: "",
    installmentAmount: "",
    adminId: "",
  });

  // Payment form
  const [payForm, setPayForm] = useState({
    amount: "",
    paidDate: new Date().toISOString().split("T")[0],
    receiptUrl: "",
    note: "",
    type: "installment" as "installment" | "return", // kept for backend compat, but UI shows single option
  });

  // Status update form
  const [statusForm, setStatusForm] = useState({
    status: "completed" as "active" | "completed" | "cancelled",
    profitAmount: "",
    lossAmount: "",
    returnDate: new Date().toISOString().split("T")[0],
  });

  const { data: investments = [] } = useQuery({
    queryKey: ["investments"],
    queryFn: getInvestments,
    enabled: configured,
  });

  // অ্যাডমিনের জন্য ফিল্টার - শুধু তার ইনভেস্টমেন্ট দেখাবে
  const visibleInvestments = isAdminOnly
    ? investments.filter(inv => inv.adminId === currentUserId)
    : investments;

  const filteredInvestments = statusFilter === "all"
    ? visibleInvestments
    : visibleInvestments.filter(inv => inv.status === statusFilter);

  const activeCount = visibleInvestments.filter(i => i.status === "active").length;
  const completedCount = visibleInvestments.filter(i => i.status === "completed").length;

  const addMutation = useMutation({
    mutationFn: () => addInvestment({
      description: form.description,
      amount: Number(form.amount),
      date: form.date,
      type: form.type,
      status: "active",
      recipientName: form.recipientName,
      recipientPhone: form.recipientPhone,
      recipientAddress: form.recipientAddress,
      recipientNidUrl: form.recipientNidUrl,
      agreementUrl: form.agreementUrl,
      totalInstallments: Number(form.totalInstallments) || 0,
      installmentAmount: Number(form.installmentAmount) || 0,
      returnAmount: 0,
      returnDate: "",
      profitAmount: 0,
      lossAmount: 0,
      totalPaid: 0,
      payments: [],
      approvedBy: user?.name || "",
      adminId: form.adminId || currentUserId || "",
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investments"] });
      queryClient.invalidateQueries({ queryKey: ["financeSummary"] });
      toast({ title: "সফল!", description: "ইনভেস্টমেন্ট যোগ করা হয়েছে" });
      setShowCreateForm(false);
      setForm({
        description: "", amount: "", date: new Date().toISOString().split("T")[0],
        type: "ব্যবসা", recipientName: "", recipientPhone: "", recipientAddress: "",
        recipientNidUrl: "", agreementUrl: "", totalInstallments: "", installmentAmount: "", adminId: "",
      });
    },
    onError: (err) => toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "যোগ করা যায়নি", variant: "destructive" }),
  });

  const paymentMutation = useMutation({
    mutationFn: () => {
      if (!selectedInvestment) throw new Error("ইনভেস্টমেন্ট সিলেক্ট করুন");
      return addInvestmentPayment(selectedInvestment.id, {
        amount: Number(payForm.amount),
        paidDate: payForm.paidDate,
        receiptUrl: payForm.receiptUrl,
        note: payForm.note,
        type: payForm.type,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investments"] });
      queryClient.invalidateQueries({ queryKey: ["financeSummary"] });
      toast({ title: "সফল!", description: "আদায়/ফেরত রেকর্ড করা হয়েছে" });
      setShowPaymentForm(false);
      setPayForm({ amount: "", paidDate: new Date().toISOString().split("T")[0], receiptUrl: "", note: "", type: "installment" });
    },
    onError: (err) => toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "জমা করা যায়নি", variant: "destructive" }),
  });

  const statusMutation = useMutation({
    mutationFn: () => {
      if (!selectedInvestment) throw new Error("ইনভেস্টমেন্ট সিলেক্ট করুন");
      return updateInvestment(selectedInvestment.id, {
        status: statusForm.status,
        profitAmount: Number(statusForm.profitAmount) || 0,
        lossAmount: Number(statusForm.lossAmount) || 0,
        returnDate: statusForm.returnDate,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investments"] });
      queryClient.invalidateQueries({ queryKey: ["financeSummary"] });
      toast({ title: "সফল!", description: "ইনভেস্টমেন্ট আপডেট করা হয়েছে" });
      setShowStatusForm(false);
      setSelectedInvestment(null);
    },
    onError: (err) => toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "আপডেট করা যায়নি", variant: "destructive" }),
  });

  // Parse payments from JSON string or array
  const getPayments = (inv: Investment): InvestmentPayment[] => {
    if (!inv.payments) return [];
    if (Array.isArray(inv.payments)) return inv.payments;
    try {
      const parsed = JSON.parse(inv.payments as unknown as string);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  return (
    <div className="space-y-3 animate-fade-in">
      {/* Add Investment Button - শুধুমাত্র অ্যাডমিনিস্ট্রেটর */}
      {canManage && isAdministrator && (
        <Dialog open={showCreateForm} onOpenChange={setShowCreateForm}>
          <DialogTrigger asChild>
            <Button className="w-full">
              <Plus className="h-4 w-4 mr-2" /> ইনভেস্টমেন্ট যোগ করুন
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>নতুন ইনভেস্টমেন্ট</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 pt-2">
              <div className="space-y-1.5">
                <Label>ইনভেস্টমেন্টের বিবরণ *</Label>
                <Input placeholder="যেমন: মুদি দোকানে বিনিয়োগ" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>

              <div className="rounded-lg border border-border p-3 space-y-3">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">গ্রহীতার তথ্য</h4>
                <div className="space-y-1.5">
                  <Label>গ্রহীতার নাম *</Label>
                  <Input placeholder="পূর্ণ নাম" value={form.recipientName} onChange={(e) => setForm({ ...form, recipientName: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label>মোবাইল নম্বর</Label>
                    <Input placeholder="০১৭..." value={form.recipientPhone} onChange={(e) => setForm({ ...form, recipientPhone: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>ঠিকানা</Label>
                    <Input placeholder="এলাকা, গ্রাম" value={form.recipientAddress} onChange={(e) => setForm({ ...form, recipientAddress: e.target.value })} />
                  </div>
                </div>
                <FileUpload
                  label="গ্রহীতার NID কার্ড"
                  currentUrl={form.recipientNidUrl}
                  onUploadComplete={(url) => setForm(prev => ({ ...prev, recipientNidUrl: url }))}
                  memberId="investment"
                  fileType="nid"
                />
                <FileUpload
                  label="এগ্রিমেন্ট পেপার"
                  currentUrl={form.agreementUrl}
                  onUploadComplete={(url) => setForm(prev => ({ ...prev, agreementUrl: url }))}
                  memberId="investment"
                  fileType="agreement"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label>মোট পরিমাণ (৳) *</Label>
                  <Input type="number" placeholder="০" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>তারিখ</Label>
                  <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>ধরন</Label>
                <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ব্যবসা">ব্যবসা</SelectItem>
                    <SelectItem value="সঞ্চয়পত্র">সঞ্চয়পত্র</SelectItem>
                    <SelectItem value="FDR">FDR</SelectItem>
                    <SelectItem value="জমি/সম্পত্তি">জমি/সম্পত্তি</SelectItem>
                    <SelectItem value="অন্যান্য">অন্যান্য</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* দায়িত্বপ্রাপ্ত অ্যাডমিন নির্বাচন */}
              {adminMembers.length > 0 && (
                <div className="space-y-1.5">
                  <Label>দায়িত্বপ্রাপ্ত অ্যাডমিন *</Label>
                  <Select value={form.adminId} onValueChange={(v) => setForm({ ...form, adminId: v })}>
                    <SelectTrigger><SelectValue placeholder="অ্যাডমিন নির্বাচন করুন" /></SelectTrigger>
                    <SelectContent>
                      {adminMembers.map(admin => (
                        <SelectItem key={admin.id} value={admin.id}>{admin.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="rounded-lg border border-border p-3 space-y-3">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">কিস্তির তথ্য (ঐচ্ছিক)</h4>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label>মোট কিস্তি সংখ্যা</Label>
                    <Input type="number" placeholder="যেমন: ১২" value={form.totalInstallments} onChange={(e) => setForm({ ...form, totalInstallments: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>প্রতি কিস্তি (৳)</Label>
                    <Input type="number" placeholder="০" value={form.installmentAmount} onChange={(e) => setForm({ ...form, installmentAmount: e.target.value })} />
                  </div>
                </div>
              </div>

              <Button
                onClick={() => addMutation.mutate()}
                className="w-full h-11"
                disabled={addMutation.isPending || !form.description || !form.amount || !form.recipientName || (adminMembers.length > 0 && !form.adminId)}
              >
                {addMutation.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> সেভ হচ্ছে...</> : "ইনভেস্টমেন্ট সেভ করুন"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-primary/10 p-3 text-center border border-primary/20">
          <p className="text-lg font-bold text-primary">{formatTaka(totalInvestment)}</p>
          <p className="text-[10px] text-muted-foreground">মোট ইনভেস্ট</p>
        </div>
        <div className="rounded-xl bg-success/10 p-3 text-center border border-success/20">
          <p className="text-lg font-bold text-success">{formatTaka(totalReturn)}</p>
          <p className="text-[10px] text-muted-foreground">মোট আদায়</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-accent/10 p-3 text-center border border-accent/20">
          <p className="text-lg font-bold text-accent">{activeCount}</p>
          <p className="text-[10px] text-muted-foreground">চলমান ইনভেস্ট</p>
        </div>
        <div className="rounded-xl bg-muted p-3 text-center border border-border">
          <p className="text-lg font-bold text-muted-foreground">{completedCount}</p>
          <p className="text-[10px] text-muted-foreground">সম্পন্ন ইনভেস্ট</p>
        </div>
      </div>

      {/* Filter */}
      <div className="flex gap-2 overflow-x-auto scrollbar-hide">
        {([
          { key: "all" as const, label: "সব" },
          { key: "active" as const, label: "চলমান" },
          { key: "completed" as const, label: "সম্পন্ন" },
          { key: "cancelled" as const, label: "বাতিল" },
        ]).map(f => (
          <button
            key={f.key}
            onClick={() => setStatusFilter(f.key)}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-all ${
              statusFilter === f.key ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Investment List */}
      <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
        <div className="p-3 border-b border-border/50">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <HandCoins className="h-4 w-4 text-primary" />
            ইনভেস্টমেন্ট তালিকা ({filteredInvestments.length})
          </h3>
        </div>
        {filteredInvestments.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-8">কোনো ইনভেস্টমেন্ট নেই</p>
        ) : (
          <div className="divide-y divide-border/30">
            {filteredInvestments.map((inv) => {
              const payments = getPayments(inv);
              const installmentPayments = payments.filter(p => p.type === "installment");
              const totalPaid = Number(inv.totalPaid) || installmentPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);

              return (
                <button
                  key={inv.id}
                  onClick={() => setSelectedInvestment(inv)}
                  className="w-full px-4 py-3 text-left hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-medium text-foreground truncate">{inv.description}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-muted-foreground flex-wrap">
                        <span>{formatBDShortDate(inv.date)}</span>
                        <span className="rounded-full bg-primary/10 text-primary px-1.5 py-0.5 font-medium">{inv.type}</span>
                        <span className={`rounded-full px-1.5 py-0.5 font-medium ${
                          inv.status === "active" ? "bg-success/10 text-success" :
                          inv.status === "completed" ? "bg-muted text-muted-foreground" :
                          "bg-destructive/10 text-destructive"
                        }`}>
                          {inv.status === "active" ? "চলমান" : inv.status === "completed" ? "সম্পন্ন" : "বাতিল"}
                        </span>
                      </div>
                      {inv.recipientName && (
                        <p className="text-[10px] text-muted-foreground mt-0.5">গ্রহীতা: {inv.recipientName}</p>
                      )}
                      {Number(inv.totalInstallments) > 0 && (
                        <p className="text-[10px] text-accent mt-0.5">
                          জমা: {formatTaka(totalPaid)} / {formatTaka(Number(inv.amount))} ({installmentPayments.length}/{inv.totalInstallments} কিস্তি)
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <p className="text-sm font-bold text-foreground">{formatTaka(Number(inv.amount))}</p>
                        {Number(inv.returnAmount) > 0 && (
                          <p className="text-[10px] text-success font-medium">রিটার্ন: {formatTaka(Number(inv.returnAmount))}</p>
                        )}
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ===== INVESTMENT DETAIL DIALOG ===== */}
      <Dialog open={!!selectedInvestment} onOpenChange={(open) => !open && setSelectedInvestment(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {selectedInvestment && (() => {
            const inv = selectedInvestment;
            const payments = getPayments(inv);
            const installmentPayments = payments.filter(p => p.type === "installment");
            const returnPayments = payments.filter(p => p.type === "return");
            const totalPaid = Number(inv.totalPaid) || installmentPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
            const totalReturnPaid = returnPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
            const profit = Number(inv.profitAmount) || 0;
            const loss = Number(inv.lossAmount) || 0;

            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <HandCoins className="h-5 w-5 text-primary" />
                    {inv.description}
                  </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 pt-2">
                  {/* Status & Type */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`rounded-full px-2 py-1 text-xs font-medium ${
                      inv.status === "active" ? "bg-success/10 text-success" :
                      inv.status === "completed" ? "bg-muted text-muted-foreground" :
                      "bg-destructive/10 text-destructive"
                    }`}>
                      {inv.status === "active" ? "চলমান" : inv.status === "completed" ? "সম্পন্ন" : "বাতিল"}
                    </span>
                    <span className="rounded-full bg-primary/10 text-primary px-2 py-1 text-xs font-medium">{inv.type}</span>
                  </div>

                  {/* Basic Info */}
                  <div className="rounded-lg border border-border p-3 space-y-1.5">
                    <p className="text-xs font-semibold text-foreground mb-2">ইনভেস্টমেন্ট তথ্য</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                      <div>
                        <span className="text-muted-foreground">বিবরণ:</span>
                        <p className="font-medium text-foreground">{inv.description}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">তারিখ:</span>
                        <p className="font-medium text-foreground">{formatBDShortDate(inv.date)}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">মোট পরিমাণ:</span>
                        <p className="font-medium text-foreground">{formatTaka(Number(inv.amount))}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">ধরন:</span>
                        <p className="font-medium text-foreground">{inv.type}</p>
                      </div>
                      {Number(inv.totalInstallments) > 0 && (
                        <>
                          <div>
                            <span className="text-muted-foreground">মোট কিস্তি:</span>
                            <p className="font-medium text-foreground">{inv.totalInstallments} টি</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">প্রতি কিস্তি:</span>
                            <p className="font-medium text-foreground">{formatTaka(Number(inv.installmentAmount))}</p>
                          </div>
                        </>
                      )}
                      {inv.approvedBy && (
                        <div>
                          <span className="text-muted-foreground">অনুমোদনকারী:</span>
                          <p className="font-medium text-foreground">{inv.approvedBy}</p>
                        </div>
                      )}
                      {inv.adminId && (
                        <div>
                          <span className="text-muted-foreground">দায়িত্বপ্রাপ্ত অ্যাডমিন:</span>
                          <p className="font-medium text-foreground">
                            {adminMembers.find(a => a.id === inv.adminId)?.name || inv.adminId}
                          </p>
                        </div>
                      )}
                      {inv.returnDate && (
                        <div>
                          <span className="text-muted-foreground">রিটার্ন তারিখ:</span>
                          <p className="font-medium text-foreground">{inv.returnDate}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Financial Summary */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-primary/10 p-3 text-center">
                      <p className="text-sm font-bold text-primary">{formatTaka(Number(inv.amount))}</p>
                      <p className="text-[9px] text-muted-foreground">মোট ইনভেস্ট</p>
                    </div>
                    <div className="rounded-lg bg-accent/10 p-3 text-center">
                      <p className="text-sm font-bold text-accent">{formatTaka(totalPaid)}</p>
                      <p className="text-[9px] text-muted-foreground">কিস্তি জমা</p>
                    </div>
                    <div className="rounded-lg bg-success/10 p-3 text-center">
                      <p className="text-sm font-bold text-success">{formatTaka(totalReturnPaid)}</p>
                      <p className="text-[9px] text-muted-foreground">মোট রিটার্ন</p>
                    </div>
                    <div className={`rounded-lg p-3 text-center ${profit > 0 ? "bg-success/10" : loss > 0 ? "bg-destructive/10" : "bg-muted"}`}>
                      <p className={`text-sm font-bold ${profit > 0 ? "text-success" : loss > 0 ? "text-destructive" : "text-muted-foreground"}`}>
                        {profit > 0 ? `+${formatTaka(profit)}` : loss > 0 ? `-${formatTaka(loss)}` : formatTaka(0)}
                      </p>
                      <p className="text-[9px] text-muted-foreground">{profit > 0 ? "লাভ" : loss > 0 ? "ক্ষতি" : "লাভ/ক্ষতি"}</p>
                    </div>
                  </div>

                  {/* Installment Progress */}
                  {Number(inv.totalInstallments) > 0 && (
                    <div className="rounded-lg border border-border p-3">
                      <p className="text-xs font-semibold text-foreground mb-2">কিস্তি অগ্রগতি</p>
                      <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
                        <span>{installmentPayments.length} / {inv.totalInstallments} কিস্তি</span>
                        <span>{formatTaka(totalPaid)} / {formatTaka(Number(inv.amount))}</span>
                      </div>
                      <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full transition-all"
                          style={{ width: `${Math.min(100, (totalPaid / Number(inv.amount)) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Recipient Info */}
                  <div className="rounded-lg border border-border p-3 space-y-2">
                    <p className="text-xs font-semibold text-foreground">গ্রহীতার তথ্য</p>
                    {inv.recipientName ? (
                      <>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                          <div>
                            <span className="text-muted-foreground">নাম:</span>
                            <p className="font-medium text-foreground">{inv.recipientName}</p>
                          </div>
                          {inv.recipientPhone && (
                            <div>
                              <span className="text-muted-foreground">মোবাইল:</span>
                              <p className="font-medium text-foreground">{inv.recipientPhone}</p>
                            </div>
                          )}
                          {inv.recipientAddress && (
                            <div className="col-span-2">
                              <span className="text-muted-foreground">ঠিকানা:</span>
                              <p className="font-medium text-foreground">{inv.recipientAddress}</p>
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2 mt-2">
                          {inv.recipientNidUrl && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-xs"
                              onClick={() => setViewImageUrl(getDriveImageUrl(inv.recipientNidUrl))}
                            >
                              <Eye className="h-3 w-3 mr-1" /> NID দেখুন
                            </Button>
                          )}
                          {inv.agreementUrl && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-xs"
                              onClick={() => setViewImageUrl(getDriveImageUrl(inv.agreementUrl))}
                            >
                              <Eye className="h-3 w-3 mr-1" /> এগ্রিমেন্ট দেখুন
                            </Button>
                          )}
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground">গ্রহীতার তথ্য দেওয়া হয়নি</p>
                    )}
                  </div>

                  {/* Action Buttons */}
                  {canManage && inv.status === "active" && (
                    <div className="flex gap-2">
                      <Button
                        onClick={() => {
                          setPayForm({ amount: "", paidDate: new Date().toISOString().split("T")[0], receiptUrl: "", note: "", type: "installment" });
                          setShowPaymentForm(true);
                        }}
                        className="flex-1"
                        size="sm"
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" /> আদায়/ফেরত
                      </Button>
                      {isAdministrator && (
                        <Button
                          onClick={() => {
                            setStatusForm({ status: "completed", profitAmount: "", lossAmount: "", returnDate: new Date().toISOString().split("T")[0] });
                            setShowStatusForm(true);
                          }}
                          variant="outline"
                          size="sm"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> স্ট্যাটাস
                        </Button>
                      )}
                    </div>
                  )}

                  {/* Payment History */}
                  {payments.length > 0 && (
                    <div className="rounded-lg border border-border overflow-hidden">
                      <div className="p-3 border-b border-border/50 bg-muted/30">
                        <p className="text-xs font-semibold text-foreground">লেনদেনের ইতিহাস ({payments.length})</p>
                      </div>
                      <div className="divide-y divide-border/30 max-h-60 overflow-y-auto">
                        {payments.map((pay, idx) => (
                          <div key={pay.id || idx} className="px-3 py-2.5 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="p-1 rounded bg-success/10">
                                <ArrowDownRight className="h-3 w-3 text-success" />
                              </div>
                              <div>
                                <p className="text-xs font-medium text-foreground">আদায়/ফেরত</p>
                                <p className="text-[10px] text-muted-foreground">{formatBDShortDate(pay.paidDate)}</p>
                                {pay.note && <p className="text-[10px] text-muted-foreground">{pay.note}</p>}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <p className="text-xs font-bold text-success">
                                {formatTaka(Number(pay.amount))}
                              </p>
                              {pay.receiptUrl && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setViewImageUrl(getDriveImageUrl(pay.receiptUrl)); }}
                                  className="p-1 rounded bg-info/10 text-info hover:bg-info/20"
                                >
                                  <Eye className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* ===== PAYMENT FORM DIALOG ===== */}
      <Dialog open={showPaymentForm} onOpenChange={setShowPaymentForm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>আদায়/ফেরত রেকর্ড</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>পরিমাণ (৳) *</Label>
                <Input type="number" placeholder="০" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>তারিখ</Label>
                <Input type="date" value={payForm.paidDate} onChange={(e) => setPayForm({ ...payForm, paidDate: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>নোট</Label>
              <Input placeholder="বিবরণ (ঐচ্ছিক)" value={payForm.note} onChange={(e) => setPayForm({ ...payForm, note: e.target.value })} />
            </div>
            <FileUpload
              label="রিসিপ্ট আপলোড *"
              currentUrl={payForm.receiptUrl}
              onUploadComplete={(url) => setPayForm({ ...payForm, receiptUrl: url })}
              memberId="investment-payment"
              fileType="receipt"
            />
            <Button
              onClick={() => paymentMutation.mutate()}
              className="w-full h-11"
              disabled={paymentMutation.isPending || !payForm.amount || !payForm.receiptUrl}
            >
              {paymentMutation.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> সেভ হচ্ছে...</> : "জমা সেভ করুন"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ===== STATUS UPDATE DIALOG ===== */}
      <Dialog open={showStatusForm} onOpenChange={setShowStatusForm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ইনভেস্টমেন্ট স্ট্যাটাস আপডেট</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div className="space-y-1.5">
              <Label>স্ট্যাটাস</Label>
              <Select value={statusForm.status} onValueChange={(v: "active" | "completed" | "cancelled") => setStatusForm({ ...statusForm, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">চলমান</SelectItem>
                  <SelectItem value="completed">সম্পন্ন</SelectItem>
                  <SelectItem value="cancelled">বাতিল</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>সম্পন্নের তারিখ</Label>
              <Input type="date" value={statusForm.returnDate} onChange={(e) => setStatusForm({ ...statusForm, returnDate: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>লাভ (৳)</Label>
                <Input type="number" placeholder="০" value={statusForm.profitAmount} onChange={(e) => setStatusForm({ ...statusForm, profitAmount: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>ক্ষতি (৳)</Label>
                <Input type="number" placeholder="০" value={statusForm.lossAmount} onChange={(e) => setStatusForm({ ...statusForm, lossAmount: e.target.value })} />
              </div>
            </div>
            <Button
              onClick={() => statusMutation.mutate()}
              className="w-full h-11"
              disabled={statusMutation.isPending}
            >
              {statusMutation.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> আপডেট হচ্ছে...</> : "আপডেট করুন"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Image View Dialog */}
      {viewImageUrl && (
        <Dialog open={!!viewImageUrl} onOpenChange={() => setViewImageUrl(null)}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>ডকুমেন্ট</DialogTitle>
            </DialogHeader>
            <div className="rounded-lg overflow-hidden border border-border">
              <img src={viewImageUrl} alt="ডকুমেন্ট" className="w-full object-contain max-h-[60vh]" />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default InvestmentManagement;
