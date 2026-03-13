import { useState } from "react";
import { Wallet, TrendingUp, TrendingDown, Landmark, ArrowUpRight, ArrowDownRight, Loader2, Plus, HandCoins, Receipt, Trash2, Eye, X, CheckCircle2 } from "lucide-react";
import { sortMembers } from "@/lib/memberSort";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getFinanceSummary, getExpenses, addExpense, isConfigured, getBankTransactions, addBankTransaction, deleteBankTransaction, getMembers, getPaymentRecords, approveBankTransaction, getInvestments, getWithdrawals } from "@/lib/googleSheets";
import InvestmentManagement from "@/components/InvestmentManagement";
import { isAdmin, getAuth, isAdministrator as checkAdministrator } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { getDriveImageUrl } from "@/lib/driveImage";
import PageHeader from "@/components/PageHeader";
import StatCard from "@/components/StatCard";
import BottomNav from "@/components/BottomNav";
import FileUpload from "@/components/FileUpload";
import { formatBDShortDate } from "@/lib/dateUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const typeStyles = {
  income: { icon: ArrowUpRight, color: "text-success", bg: "bg-success/10" },
  expense: { icon: ArrowDownRight, color: "text-destructive", bg: "bg-destructive/10" },
  transfer: { icon: Landmark, color: "text-info", bg: "bg-info/10" },
  investment: { icon: HandCoins, color: "text-primary", bg: "bg-primary/10" },
};

const formatTaka = (n: number) => `৳${n.toLocaleString("bn-BD")}`;

const Finances = () => {
  const configured = isConfigured();
  const admin = isAdmin();
  const isAdministrator = checkAdministrator();
  const isAdminOnly = admin && !isAdministrator;
  const canManage = admin || isAdministrator;
  const user = getAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"overview" | "expenses" | "investments" | "bank">("overview");
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [showBankForm, setShowBankForm] = useState(false);
  const [viewReceiptUrl, setViewReceiptUrl] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [expenseForm, setExpenseForm] = useState({ description: "", amount: "", category: "সাধারণ", date: new Date().toISOString().split("T")[0] });
  const [bankForm, setBankForm] = useState({ type: "deposit", amount: "", date: new Date().toISOString().split("T")[0], description: "", receiptUrl: "", bankName: "", accountInfo: "", adminId: "" });

  const { data: finance, isLoading } = useQuery({
    queryKey: ["financeSummary"],
    queryFn: getFinanceSummary,
    enabled: configured,
  });

  const { data: expenses = [] } = useQuery({
    queryKey: ["expenses"],
    queryFn: getExpenses,
    enabled: configured,
  });


  const { data: bankTransactions = [] } = useQuery({
    queryKey: ["bankTransactions"],
    queryFn: getBankTransactions,
    enabled: configured,
  });

  const { data: members = [] } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const { data: paymentRecords = [] } = useQuery({
    queryKey: ["paymentRecords"],
    queryFn: () => getPaymentRecords(),
    enabled: configured && canManage,
  });

  // ইনভেস্টমেন্ট ডাটা (অ্যাডমিনের জন্য ফিল্টার করতে)
  const { data: investments = [] } = useQuery({
    queryKey: ["investments"],
    queryFn: getInvestments,
    enabled: configured && canManage,
  });

  // উত্তোলন ডাটা
  const { data: allWithdrawals = [] } = useQuery({
    queryKey: ["withdrawals"],
    queryFn: () => getWithdrawals(),
    enabled: configured && canManage,
  });

  // অ্যাডমিন তালিকা (administrator + admin)
  const adminMembers = sortMembers(members.filter(m => m.role === "admin" || m.role === "administrator"));

  const addExpenseMutation = useMutation({
    mutationFn: () => addExpense({
      description: expenseForm.description,
      amount: Number(expenseForm.amount),
      date: expenseForm.date,
      category: expenseForm.category,
      approvedBy: user?.name || "",
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["financeSummary"] });
      toast({ title: "সফল!", description: "খরচ রেকর্ড করা হয়েছে" });
      setShowExpenseForm(false);
      setExpenseForm({ description: "", amount: "", category: "সাধারণ", date: new Date().toISOString().split("T")[0] });
    },
    onError: (err) => toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "খরচ যোগ করা যায়নি", variant: "destructive" }),
  });


  const addBankMutation = useMutation({
    mutationFn: () => {
      // ব্যাংক থেকে উত্তোলনে ব্যালেন্স চেক
      if (bankForm.type === "withdrawal" && Number(bankForm.amount) > (finance?.bankBalance || 0)) {
        throw new Error("ব্যাংকে পর্যাপ্ত ব্যালেন্স নেই। উত্তোলন করতে হলে ব্যাংকে ব্যালেন্স থাকতে হবে।");
      }
      const effectiveAdminId = isAdminOnly ? (user?.id || "") : bankForm.adminId;
      const effectiveRecordedBy = effectiveAdminId ? (members.find(m => m.id === effectiveAdminId)?.name || user?.name || "") : (user?.name || "");
      return addBankTransaction({
        type: bankForm.type,
        amount: Number(bankForm.amount),
        date: bankForm.date,
        description: bankForm.description,
        receiptUrl: bankForm.receiptUrl,
        bankName: bankForm.bankName,
        accountInfo: bankForm.accountInfo,
        recordedBy: effectiveRecordedBy,
        adminId: effectiveAdminId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bankTransactions"] });
      queryClient.invalidateQueries({ queryKey: ["financeSummary"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardSummary"] });
      toast({ title: "সফল!", description: "ব্যাংক লেনদেন রেকর্ড করা হয়েছে" });
      setShowBankForm(false);
      setBankForm({ type: "deposit", amount: "", date: new Date().toISOString().split("T")[0], description: "", receiptUrl: "", bankName: "", accountInfo: "", adminId: "" });
    },
    onError: (err) => toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "ব্যাংক লেনদেন যোগ করা যায়নি", variant: "destructive" }),
  });

  const deleteBankMutation = useMutation({
    mutationFn: (id: string) => deleteBankTransaction(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bankTransactions"] });
      queryClient.invalidateQueries({ queryKey: ["financeSummary"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardSummary"] });
      toast({ title: "সফল!", description: "ব্যাংক লেনদেন মুছে ফেলা হয়েছে" });
      setDeleteId(null);
    },
    onError: (err) => toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "মুছে ফেলা যায়নি", variant: "destructive" }),
  });

  const approveBankMutation = useMutation({
    mutationFn: (id: string) => approveBankTransaction(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bankTransactions"] });
      queryClient.invalidateQueries({ queryKey: ["financeSummary"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardSummary"] });
      toast({ title: "সফল!", description: "ব্যাংক লেনদেন অনুমোদিত হয়েছে" });
    },
    onError: (err) => toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "অনুমোদন ব্যর্থ হয়েছে", variant: "destructive" }),
  });

  const f = finance || { totalBalance: 0, cashInHand: 0, bankBalance: 0, totalIncome: 0, totalExpense: 0, totalInvestment: 0, totalReturn: 0, recentTransactions: [] };

  // ব্যাংক লেনদেন থেকে মোট জমা ও উত্তোলন (filtered for admin-only)
  const filteredBankTransactions = isAdminOnly
    ? bankTransactions.filter(t => t.adminId === user?.id || t.recordedBy === user?.name)
    : bankTransactions;
  const filteredExpenses = isAdminOnly
    ? expenses.filter(e => e.approvedBy === user?.name)
    : expenses;
  

  const bankDeposits = filteredBankTransactions.filter(t => t.type === "deposit").reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const bankWithdrawals = filteredBankTransactions.filter(t => t.type === "withdrawal").reduce((s, t) => s + (Number(t.amount) || 0), 0);

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="আর্থিক হিসাব" subtitle={isAdminOnly ? "আমার আর্থিক হিসাব" : "আয়-ব্যয় ও ইনভেস্টমেন্ট"} />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}

        {!isLoading && (
          <>
            {/* Tabs */}
            <div className="mb-4 flex gap-2 overflow-x-auto scrollbar-hide">
              {([
                { key: "overview" as const, label: "সারসংক্ষেপ" },
                { key: "bank" as const, label: "ব্যাংক" },
                { key: "expenses" as const, label: "খরচ" },
                { key: "investments" as const, label: "ইনভেস্টমেন্ট" },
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

            {activeTab === "overview" && (
              <>
                {isAdminOnly ? (
                  /* === অ্যাডমিনের সীমিত সারসংক্ষেপ === */
                  <>
                    {/* Admin Personal Summary */}
                    {(() => {
                      const myMembers = members.filter(m => m.assignedAdmin === user?.id);
                      const myCollected = paymentRecords
                        .filter(pr => pr.receiver === user?.name || pr.receiver === user?.id)
                        .reduce((s, pr) => s + (Number(pr.grandTotal) || 0), 0);
                      const myBankDeposit = bankTransactions
                        .filter(t => t.type === "deposit" && (t.adminId === user?.id || t.recordedBy === user?.name) && t.status !== "pending")
                        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
                      const myBankWithdrawal = bankTransactions
                        .filter(t => t.type === "withdrawal" && (t.adminId === user?.id || t.recordedBy === user?.name))
                        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
                      const myExpenseTotal = filteredExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
                      
                      // আমার ইনভেস্টমেন্ট হিসাব
                      const myInvestments = investments.filter(inv => inv.adminId === user?.id);
                      const myInvestmentTotal = myInvestments.reduce((s, inv) => s + (Number(inv.amount) || 0), 0);
                      const myReturnTotal = myInvestments.reduce((s, inv) => s + (Number(inv.totalPaid) || 0), 0);
                      
                      const myCashInHand = myCollected - myBankDeposit + myBankWithdrawal - myInvestmentTotal + myReturnTotal - allWithdrawals.filter(w => w.adminId === user?.id).reduce((s, w) => s + (Number(w.amount) || 0), 0);

                      return (
                        <>
                          <div className="mb-4 rounded-xl gradient-primary p-5 text-primary-foreground shadow-lg animate-fade-in">
                            <p className="text-sm opacity-80">আমার হাতে নগদ</p>
                            <p className="text-3xl font-bold">{formatTaka(Math.max(0, myCashInHand))}</p>
                            <div className="mt-3 flex flex-wrap gap-4">
                              <div>
                                <p className="text-xs opacity-70">মোট সংগ্রহ</p>
                                <p className="text-sm font-semibold">{formatTaka(myCollected)}</p>
                              </div>
                              <div>
                                <p className="text-xs opacity-70">ব্যাংকে জমা</p>
                                <p className="text-sm font-semibold">{formatTaka(myBankDeposit)}</p>
                              </div>
                              <div>
                                <p className="text-xs opacity-70">ব্যাংক উত্তোলন</p>
                                <p className="text-sm font-semibold">{formatTaka(myBankWithdrawal)}</p>
                              </div>
                            </div>
                          </div>

                          <div className="mb-5 grid grid-cols-2 gap-3">
                            <StatCard icon={TrendingUp} label="মোট সংগ্রহ" value={formatTaka(myCollected)} variant="primary" />
                            <StatCard icon={TrendingDown} label="মোট খরচ" value={formatTaka(myExpenseTotal)} variant="default" />
                            <StatCard icon={Landmark} label="ব্যাংকে জমা" value={formatTaka(myBankDeposit)} variant="info" />
                            <StatCard icon={HandCoins} label="ইনভেস্ট" value={formatTaka(myInvestmentTotal)} variant="accent" />
                            <StatCard icon={Receipt} label="মোট আদায়" value={formatTaka(myReturnTotal)} variant="info" />
                            <StatCard icon={Wallet} label="সদস্য সংখ্যা" value={String(myMembers.length)} variant="accent" />
                          </div>
                        </>
                      );
                    })()}
                  </>
                ) : (
                  /* === অ্যাডমিনিস্ট্রেটরের পূর্ণ সারসংক্ষেপ === */
                  <>
                    {/* Balance Card */}
                    <div className="mb-4 rounded-xl gradient-primary p-5 text-primary-foreground shadow-lg animate-fade-in">
                      <p className="text-sm opacity-80">মোট ব্যালেন্স</p>
                      {(() => {
                        const totalAddFee = members.reduce((sum, m) => sum + (Number(m.addFee) || 0), 0);
                        return <p className="text-3xl font-bold">{formatTaka(f.totalBalance + totalAddFee)}</p>;
                      })()}
                      <div className="mt-3 flex gap-4">
                        <div>
                          <p className="text-xs opacity-70">হাতে নগদ</p>
                          <p className="text-sm font-semibold">{formatTaka(f.cashInHand)}</p>
                        </div>
                        <div>
                          <p className="text-xs opacity-70">ব্যাংকে জমা</p>
                          <p className="text-sm font-semibold">{formatTaka(f.bankBalance)}</p>
                        </div>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="mb-5 grid grid-cols-2 gap-3">
                      {(() => {
                        const totalAddFee = members.reduce((sum, m) => sum + (Number(m.addFee) || 0), 0);
                        return <StatCard icon={TrendingUp} label="মোট আয়" value={formatTaka(f.totalIncome + totalAddFee)} variant="primary" />;
                      })()}
                      <StatCard icon={TrendingDown} label="মোট ব্যয়" value={formatTaka(f.totalExpense)} variant="default" />
                      <StatCard icon={HandCoins} label="মোট ইনভেস্ট" value={formatTaka(f.totalInvestment || 0)} variant="accent" />
                      <StatCard icon={Receipt} label="মোট আদায়" value={formatTaka(f.totalReturn || 0)} variant="info" />
                    </div>

                    {/* Recent Transactions */}
                    <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50">
                      <h3 className="mb-3 text-sm font-semibold text-foreground">সাম্প্রতিক লেনদেন</h3>
                      <div className="space-y-3">
                        {f.recentTransactions.map((tx) => {
                          const style = typeStyles[tx.type] || typeStyles.income;
                          const Icon = style.icon;
                          return (
                            <div key={tx.id} className="flex items-center gap-3">
                              <div className={`rounded-lg p-2 ${style.bg}`}>
                                <Icon className={`h-4 w-4 ${style.color}`} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm text-foreground">{tx.desc}</p>
                                <p className="text-[11px] text-muted-foreground">{formatBDShortDate(tx.date)}</p>
                              </div>
                              <span className={`text-sm font-semibold ${tx.amount.startsWith("+") ? "text-success" : "text-destructive"}`}>
                                {tx.amount}
                              </span>
                            </div>
                          );
                        })}
                        {f.recentTransactions.length === 0 && (
                          <p className="text-center text-sm text-muted-foreground py-4">কোনো লেনদেন নেই</p>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </>
            )}

            {/* ===== BANK TAB ===== */}
            {activeTab === "bank" && (
              <div className="space-y-3 animate-fade-in">
                {/* Bank Summary */}
                <div className="rounded-xl gradient-primary p-5 text-primary-foreground shadow-lg">
                  <p className="text-sm opacity-80">ব্যাংক ব্যালেন্স</p>
                  <p className="text-3xl font-bold">{formatTaka(f.bankBalance)}</p>
                  <div className="mt-3 flex gap-4">
                    <div>
                      <p className="text-xs opacity-70">মোট জমা</p>
                      <p className="text-sm font-semibold">{formatTaka(bankDeposits)}</p>
                    </div>
                    <div>
                      <p className="text-xs opacity-70">মোট উত্তোলন</p>
                      <p className="text-sm font-semibold">{formatTaka(bankWithdrawals)}</p>
                    </div>
                  </div>
                </div>

                {/* অ্যাডমিন ভিত্তিক ক্যাশ ব্রেকডাউন - Administrator sees all, Admin sees only their own */}
                {(isAdminOnly ? true : adminMembers.filter(m => m.role === "admin").length > 0) && (
                  <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50">
                    <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                      <Wallet className="h-4 w-4 text-accent" />
                      {isAdminOnly ? "আমার হাতে নগদ" : "অ্যাডমিনদের হাতে নগদ"}
                    </h3>
                    <div className="space-y-2">
                      {(isAdminOnly 
                        ? adminMembers.filter(m => m.id === user?.id) 
                        : adminMembers.filter(m => m.role === "admin")
                      ).map((adm) => {
                        // এই অ্যাডমিনের আন্ডারে সদস্যরা
                        const adminUnderMembers = members.filter(m => m.assignedAdmin === adm.id || m.assignedAdmin === adm.memberId);
                        
                        // এই অ্যাডমিন যত টাকা আদায় করেছে (receiver হিসেবে)
                        const adminCollected = paymentRecords
                          .filter(pr => pr.receiver === adm.name || pr.receiver === adm.memberId)
                          .reduce((s, pr) => s + (Number(pr.grandTotal) || 0), 0);
                        
                        // এই অ্যাডমিন ব্যাংকে যত জমা দিয়েছে
                        const adminBankDeposit = bankTransactions
                          .filter(t => t.type === "deposit" && (t.adminId === adm.id || t.recordedBy === adm.name) && t.status !== "pending")
                          .reduce((s, t) => s + (Number(t.amount) || 0), 0);
                        
                        // ব্যাংক থেকে উত্তোলন (এই অ্যাডমিনের নামে)
                        const adminBankWithdrawal = bankTransactions
                          .filter(t => t.type === "withdrawal" && (t.adminId === adm.id || t.recordedBy === adm.name))
                          .reduce((s, t) => s + (Number(t.amount) || 0), 0);
                        
                        // ইনভেস্টমেন্ট (এই অ্যাডমিনের দায়িত্বে)
                        const adminInvestments = investments.filter(inv => inv.adminId === adm.id);
                        const adminInvestmentTotal = adminInvestments.reduce((s, inv) => s + (Number(inv.amount) || 0), 0);
                        const adminReturnTotal = adminInvestments.reduce((s, inv) => s + (Number(inv.totalPaid) || 0), 0);
                        
                        // সদস্য উত্তোলন (এই অ্যাডমিনের মাধ্যমে)
                        const adminMemberWithdrawals = allWithdrawals
                          .filter(w => w.adminId === adm.id)
                          .reduce((s, w) => s + (Number(w.amount) || 0), 0);
                        
                        // হাতে নগদ = আদায় - ব্যাংকে জমা + ব্যাংক থেকে উত্তোলন - ইনভেস্ট + আদায়/ফেরত - সদস্য উত্তোলন
                        const cashInHand = adminCollected - adminBankDeposit + adminBankWithdrawal - adminInvestmentTotal + adminReturnTotal - adminMemberWithdrawals;
                        
                        return (
                          <div key={adm.id} className="rounded-lg bg-secondary/30 px-3 py-3">
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/10 text-xs font-bold text-accent">
                                  {adm.avatar || adm.name?.charAt(0)}
                                </div>
                                <div>
                                  <p className="text-sm font-semibold text-foreground">{adm.name}</p>
                                  <p className="text-[10px] text-muted-foreground">{adminUnderMembers.length} জন সদস্য</p>
                                </div>
                              </div>
                              <div className="text-right">
                                <p className={`text-sm font-bold ${cashInHand > 0 ? "text-accent" : "text-muted-foreground"}`}>
                                  {formatTaka(Math.max(0, cashInHand))}
                                </p>
                                <p className="text-[9px] text-muted-foreground">হাতে নগদ</p>
                              </div>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5 text-center">
                              <div className="rounded bg-success/10 px-2 py-1.5">
                                <p className="text-[11px] font-bold text-success">{formatTaka(adminCollected)}</p>
                                <p className="text-[8px] text-muted-foreground">চাঁদা আদায়</p>
                              </div>
                              <div className="rounded bg-info/10 px-2 py-1.5">
                                <p className="text-[11px] font-bold text-info">{formatTaka(adminBankDeposit)}</p>
                                <p className="text-[8px] text-muted-foreground">ব্যাংকে জমা</p>
                              </div>
                              <div className="rounded bg-warning/10 px-2 py-1.5">
                                <p className="text-[11px] font-bold text-warning">{formatTaka(adminBankWithdrawal)}</p>
                                <p className="text-[8px] text-muted-foreground">ব্যাংক উত্তোলন</p>
                              </div>
                              <div className="rounded bg-primary/10 px-2 py-1.5">
                                <p className="text-[11px] font-bold text-primary">{formatTaka(adminInvestmentTotal)}</p>
                                <p className="text-[8px] text-muted-foreground">ইনভেস্ট</p>
                              </div>
                              <div className="rounded bg-accent/10 px-2 py-1.5">
                                <p className="text-[11px] font-bold text-accent">{formatTaka(adminReturnTotal)}</p>
                                <p className="text-[8px] text-muted-foreground">আদায়/ফেরত</p>
                              </div>
                              {adminMemberWithdrawals > 0 && (
                                <div className="rounded bg-destructive/10 px-2 py-1.5">
                                  <p className="text-[11px] font-bold text-destructive">{formatTaka(adminMemberWithdrawals)}</p>
                                  <p className="text-[8px] text-muted-foreground">সদস্য উত্তোলন</p>
                                </div>
                              )}
                              <div className={`rounded px-2 py-1.5 ${cashInHand >= 0 ? "bg-success/10" : "bg-destructive/10"}`}>
                                <p className={`text-[11px] font-bold ${cashInHand >= 0 ? "text-success" : "text-destructive"}`}>{formatTaka(cashInHand)}</p>
                                <p className="text-[8px] text-muted-foreground">নিট নগদ</p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {canManage && (
                  <Dialog open={showBankForm} onOpenChange={setShowBankForm}>
                    <DialogTrigger asChild>
                      <Button className="w-full">
                        <Plus className="h-4 w-4 mr-2" /> ব্যাংক লেনদেন যোগ করুন
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[90vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>নতুন ব্যাংক লেনদেন</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-3 pt-2">
                        <div className="space-y-1.5">
                          <Label>লেনদেনের ধরন</Label>
                          <Select value={bankForm.type} onValueChange={(v) => setBankForm({ ...bankForm, type: v })}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="deposit">ব্যাংকে জমা</SelectItem>
                              <SelectItem value="withdrawal">ব্যাংক থেকে উত্তোলন</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        {/* অ্যাডমিন সিলেক্ট */}
                        {isAdminOnly ? (
                          <div className="space-y-1.5">
                            <Label>{bankForm.type === "deposit" ? "জমাদানকারী অ্যাডমিন" : "উত্তোলনকারী অ্যাডমিন"}</Label>
                            <Input value={user?.name || ""} disabled className="bg-muted" />
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <Label>{bankForm.type === "deposit" ? "কোন অ্যাডমিন জমা দিচ্ছেন?" : "কোন অ্যাডমিন উত্তোলন করছেন?"} *</Label>
                            <Select value={bankForm.adminId} onValueChange={(v) => setBankForm({ ...bankForm, adminId: v })}>
                              <SelectTrigger><SelectValue placeholder="অ্যাডমিন বাছাই করুন" /></SelectTrigger>
                              <SelectContent>
                                {adminMembers.map((m) => (
                                  <SelectItem key={m.id} value={m.id}>
                                    {m.name} ({m.memberId})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                        {/* ব্যাংক থেকে উত্তোলনে ব্যালেন্স সতর্কতা */}
                        {bankForm.type === "withdrawal" && (
                          <div className={`rounded-lg p-3 text-xs ${f.bankBalance > 0 ? "bg-info/10 border border-info/20 text-info" : "bg-destructive/10 border border-destructive/20 text-destructive"}`}>
                            <p className="font-semibold">ব্যাংক ব্যালেন্স: {formatTaka(f.bankBalance)}</p>
                            {f.bankBalance <= 0 && <p className="mt-1">⚠️ ব্যাংকে পর্যাপ্ত ব্যালেন্স নেই। উত্তোলন করতে হলে ব্যাংকে ব্যালেন্স থাকতে হবে।</p>}
                            {Number(bankForm.amount) > f.bankBalance && f.bankBalance > 0 && <p className="mt-1">⚠️ উত্তোলনের পরিমাণ ব্যাংক ব্যালেন্সের চেয়ে বেশি!</p>}
                            <p className="mt-1 text-[10px] opacity-80">উত্তোলিত অর্থ সংশ্লিষ্ট অ্যাডমিনের হাতে নগদে যুক্ত হবে।</p>
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1.5">
                            <Label>পরিমাণ (৳)</Label>
                            <Input type="number" placeholder="০" value={bankForm.amount} onChange={(e) => setBankForm({ ...bankForm, amount: e.target.value })} />
                          </div>
                          <div className="space-y-1.5">
                            <Label>তারিখ</Label>
                            <Input type="date" value={bankForm.date} onChange={(e) => setBankForm({ ...bankForm, date: e.target.value })} />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label>ব্যাংকের নাম</Label>
                          <Input placeholder="যেমন: সোনালী ব্যাংক" value={bankForm.bankName} onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                          <Label>অ্যাকাউন্ট তথ্য</Label>
                          <Input placeholder="অ্যাকাউন্ট নম্বর / শাখা" value={bankForm.accountInfo} onChange={(e) => setBankForm({ ...bankForm, accountInfo: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                          <Label>বিবরণ</Label>
                          <Input placeholder="লেনদেনের বিবরণ" value={bankForm.description} onChange={(e) => setBankForm({ ...bankForm, description: e.target.value })} />
                        </div>
                        {/* Receipt Upload */}
                        <FileUpload
                          label="রিসিপ্ট / স্টেটমেন্ট আপলোড"
                          currentUrl={bankForm.receiptUrl}
                          onUploadComplete={(url) => setBankForm({ ...bankForm, receiptUrl: url })}
                          memberId="bank"
                          fileType="receipt"
                        />
                        <Button 
                          onClick={() => addBankMutation.mutate()} 
                          className="w-full h-11" 
                          disabled={addBankMutation.isPending || !bankForm.amount || !bankForm.bankName || (!isAdminOnly && !bankForm.adminId)}
                        >
                          {addBankMutation.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> সেভ হচ্ছে...</> : "ব্যাংক লেনদেন সেভ করুন"}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                )}

                {/* Pending Approvals - Only for Administrator */}
                {!isAdminOnly && bankTransactions.filter(t => t.status === "pending").length > 0 && (
                  <div className="rounded-xl bg-destructive/5 border border-destructive/20 p-4">
                    <h3 className="text-sm font-semibold text-destructive mb-3 flex items-center gap-2">
                      <Landmark className="h-4 w-4" />
                      অপেক্ষমান অনুমোদন ({bankTransactions.filter(t => t.status === "pending").length})
                    </h3>
                    <div className="space-y-2">
                      {bankTransactions.filter(t => t.status === "pending").map((txn) => {
                        const adminName = members.find(m => m.id === txn.adminId)?.name || txn.recordedBy || "অজানা";
                        return (
                          <div key={txn.id} className="rounded-lg bg-destructive/10 px-3 py-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-destructive/20 text-destructive">
                                    {txn.type === "deposit" ? "জমা" : "উত্তোলন"}
                                  </span>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-warning/20 text-warning">
                                    অপেক্ষমান
                                  </span>
                                </div>
                                <p className="text-sm font-semibold text-foreground">{adminName}</p>
                                <p className="text-[11px] text-muted-foreground">{txn.bankName} • {formatBDShortDate(txn.date)}</p>
                              </div>
                              <div className="text-right flex-shrink-0">
                                <p className="text-sm font-bold text-destructive">{formatTaka(Number(txn.amount) || 0)}</p>
                              </div>
                            </div>
                            <div className="flex gap-2 mt-2">
                              <Button
                                onClick={() => approveBankMutation.mutate(txn.id)}
                                disabled={approveBankMutation.isPending}
                                size="sm"
                                className="flex-1 h-8 text-xs"
                                variant="default"
                              >
                                {approveBankMutation.isPending ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <CheckCircle2 className="h-3 w-3 mr-1" />}
                                অনুমোদন
                              </Button>
                              <Button
                                onClick={() => setDeleteId(txn.id)}
                                size="sm"
                                variant="ghost"
                                className="flex-1 h-8 text-xs text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="h-3 w-3 mr-1" />
                                মুছুন
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Bank Transaction List */}
                <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
                  <div className="p-3 border-b border-border/50">
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Landmark className="h-4 w-4 text-info" />
                      ব্যাংক লেনদেনের তালিকা
                    </h3>
                  </div>
                  {filteredBankTransactions.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-8">কোনো ব্যাংক লেনদেন নেই</p>
                  ) : (
                    <div className="divide-y divide-border/30">
                      {[...filteredBankTransactions].sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime()).map((txn) => (
                        <div key={txn.id} className="px-4 py-3">
                          <div className="flex items-start justify-between">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                                  txn.type === "deposit" ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"
                                }`}>
                                  {txn.type === "deposit" ? "জমা" : "উত্তোলন"}
                                </span>
                                <span className="text-[10px] text-muted-foreground">{formatBDShortDate(txn.date)}</span>
                              </div>
                              <p className="text-sm font-medium text-foreground">{txn.bankName}</p>
                              {txn.accountInfo && <p className="text-[10px] text-muted-foreground">{txn.accountInfo}</p>}
                              {txn.description && <p className="text-xs text-muted-foreground mt-0.5">{txn.description}</p>}
                              {txn.recordedBy && <p className="text-[9px] text-muted-foreground mt-0.5">রেকর্ড: {txn.recordedBy}</p>}
                            </div>
                            <div className="text-right flex flex-col items-end gap-1">
                              <p className={`text-sm font-bold ${txn.type === "deposit" ? "text-success" : "text-destructive"}`}>
                                {txn.type === "deposit" ? "+" : "-"}৳{Number(txn.amount).toLocaleString("bn-BD")}
                              </p>
                              <div className="flex gap-1">
                                {txn.receiptUrl && (
                                  <button 
                                    onClick={() => setViewReceiptUrl(getDriveImageUrl(txn.receiptUrl))}
                                    className="p-1 rounded bg-info/10 text-info hover:bg-info/20"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                {canManage && (
                                  <button 
                                    onClick={() => setDeleteId(txn.id)}
                                    className="p-1 rounded bg-destructive/10 text-destructive hover:bg-destructive/20"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === "expenses" && (
              <div className="space-y-3 animate-fade-in">
                {/* Add Expense Button */}
                {canManage && (
                  <Dialog open={showExpenseForm} onOpenChange={setShowExpenseForm}>
                    <DialogTrigger asChild>
                      <Button className="w-full">
                        <Plus className="h-4 w-4 mr-2" /> খরচ যোগ করুন
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>নতুন খরচ রেকর্ড</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-3 pt-2">
                        <div className="space-y-1.5">
                          <Label>বিবরণ</Label>
                          <Input placeholder="খরচের বিবরণ লিখুন" value={expenseForm.description} onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })} />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1.5">
                            <Label>পরিমাণ (৳)</Label>
                            <Input type="number" placeholder="০" value={expenseForm.amount} onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })} />
                          </div>
                          <div className="space-y-1.5">
                            <Label>তারিখ</Label>
                            <Input type="date" value={expenseForm.date} onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })} />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label>ক্যাটাগরি</Label>
                          <Select value={expenseForm.category} onValueChange={(v) => setExpenseForm({ ...expenseForm, category: v })}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="সাধারণ">সাধারণ</SelectItem>
                              <SelectItem value="অফিস">অফিস</SelectItem>
                              <SelectItem value="ইভেন্ট">ইভেন্ট</SelectItem>
                              <SelectItem value="মেরামত">মেরামত</SelectItem>
                              <SelectItem value="সাহায্য">সাহায্য/দান</SelectItem>
                              <SelectItem value="অন্যান্য">অন্যান্য</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <Button onClick={() => addExpenseMutation.mutate()} className="w-full h-11" disabled={addExpenseMutation.isPending || !expenseForm.description || !expenseForm.amount}>
                          {addExpenseMutation.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> সেভ হচ্ছে...</> : "খরচ সেভ করুন"}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                )}

                {/* Expense List */}
                <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
                  <div className="p-3 border-b border-border/50">
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <TrendingDown className="h-4 w-4 text-destructive" />
                      খরচের তালিকা
                    </h3>
                  </div>
                  {filteredExpenses.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-8">কোনো খরচ রেকর্ড নেই</p>
                  ) : (
                    <div className="divide-y divide-border/30">
                      {filteredExpenses.map((exp) => (
                        <div key={exp.id} className="flex items-center justify-between px-4 py-3">
                          <div>
                            <p className="text-sm font-medium text-foreground">{exp.description}</p>
                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                              <span>{formatBDShortDate(exp.date)}</span>
                              <span className="rounded-full bg-secondary px-1.5 py-0.5">{exp.category}</span>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-bold text-destructive">-৳{Number(exp.amount).toLocaleString("bn-BD")}</p>
                            {exp.approvedBy && <p className="text-[9px] text-muted-foreground">অনুমোদন: {exp.approvedBy}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === "investments" && (
              <InvestmentManagement
                canManage={canManage}
                totalInvestment={f.totalInvestment || 0}
                totalReturn={f.totalReturn || 0}
                isAdministrator={isAdministrator}
                isAdminOnly={isAdminOnly}
                adminMembers={adminMembers}
                currentUserId={user?.id}
                currentUserName={user?.name}
              />
            )}
          </>
        )}
      </div>

      {/* Receipt View Dialog */}
      {viewReceiptUrl && (
        <Dialog open={!!viewReceiptUrl} onOpenChange={() => setViewReceiptUrl(null)}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>রিসিপ্ট / স্টেটমেন্ট</DialogTitle>
            </DialogHeader>
            <div className="rounded-lg overflow-hidden border border-border">
              <img src={viewReceiptUrl} alt="রিসিপ্ট" className="w-full object-contain max-h-[60vh]" />
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ব্যাংক লেনদেন মুছে ফেলবেন?</AlertDialogTitle>
            <AlertDialogDescription>এই লেনদেন মুছে ফেলা হলে ব্যাংক ব্যালেন্স আপডেট হবে।</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>বাতিল</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteBankMutation.mutate(deleteId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteBankMutation.isPending ? "মুছে ফেলা হচ্ছে..." : "মুছে ফেলুন"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BottomNav />
    </div>
  );
};

export default Finances;
