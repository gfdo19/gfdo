import { useState } from "react";
import { Wallet, TrendingUp, TrendingDown, Landmark, ArrowUpRight, ArrowDownRight, Loader2, Plus, PiggyBank, Receipt } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getFinanceSummary, getExpenses, addExpense, getInvestments, addInvestment, isConfigured } from "@/lib/googleSheets";
import { isAdmin, getAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import PageHeader from "@/components/PageHeader";
import StatCard from "@/components/StatCard";
import BottomNav from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const typeStyles = {
  income: { icon: ArrowUpRight, color: "text-success", bg: "bg-success/10" },
  expense: { icon: ArrowDownRight, color: "text-destructive", bg: "bg-destructive/10" },
  transfer: { icon: Landmark, color: "text-info", bg: "bg-info/10" },
  investment: { icon: PiggyBank, color: "text-primary", bg: "bg-primary/10" },
};

const formatTaka = (n: number) => `৳${n.toLocaleString("bn-BD")}`;

const Finances = () => {
  const configured = isConfigured();
  const admin = isAdmin();
  const user = getAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"overview" | "expenses" | "investments">("overview");
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [showInvestmentForm, setShowInvestmentForm] = useState(false);
  const [expenseForm, setExpenseForm] = useState({ description: "", amount: "", category: "সাধারণ", date: new Date().toISOString().split("T")[0] });
  const [investmentForm, setInvestmentForm] = useState({ description: "", amount: "", type: "ব্যবসা", date: new Date().toISOString().split("T")[0] });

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

  const { data: investments = [] } = useQuery({
    queryKey: ["investments"],
    queryFn: getInvestments,
    enabled: configured,
  });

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

  const addInvestmentMutation = useMutation({
    mutationFn: () => addInvestment({
      description: investmentForm.description,
      amount: Number(investmentForm.amount),
      date: investmentForm.date,
      type: investmentForm.type,
      status: "active",
      returnAmount: 0,
      returnDate: "",
      approvedBy: user?.name || "",
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investments"] });
      queryClient.invalidateQueries({ queryKey: ["financeSummary"] });
      toast({ title: "সফল!", description: "ইনভেস্টমেন্ট রেকর্ড করা হয়েছে" });
      setShowInvestmentForm(false);
      setInvestmentForm({ description: "", amount: "", type: "ব্যবসা", date: new Date().toISOString().split("T")[0] });
    },
    onError: (err) => toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "ইনভেস্টমেন্ট যোগ করা যায়নি", variant: "destructive" }),
  });

  const f = finance || { totalBalance: 0, cashInHand: 0, bankBalance: 0, totalIncome: 0, totalExpense: 0, totalInvestment: 0, totalReturn: 0, recentTransactions: [] };

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="আর্থিক হিসাব" subtitle="আয়-ব্যয় ও ইনভেস্টমেন্ট" />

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
                {/* Balance Card */}
                <div className="mb-4 rounded-xl gradient-primary p-5 text-primary-foreground shadow-lg animate-fade-in">
                  <p className="text-sm opacity-80">মোট ব্যালেন্স</p>
                  <p className="text-3xl font-bold">{formatTaka(f.totalBalance)}</p>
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
                  <StatCard icon={TrendingUp} label="মোট আয়" value={formatTaka(f.totalIncome)} variant="primary" />
                  <StatCard icon={TrendingDown} label="মোট ব্যয়" value={formatTaka(f.totalExpense)} variant="default" />
                  <StatCard icon={PiggyBank} label="মোট ইনভেস্ট" value={formatTaka(f.totalInvestment || 0)} variant="accent" />
                  <StatCard icon={Receipt} label="ইনভেস্ট রিটার্ন" value={formatTaka(f.totalReturn || 0)} variant="info" />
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
                            <p className="text-[11px] text-muted-foreground">{tx.date}</p>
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

            {activeTab === "expenses" && (
              <div className="space-y-3 animate-fade-in">
                {/* Add Expense Button */}
                {admin && (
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
                  {expenses.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-8">কোনো খরচ রেকর্ড নেই</p>
                  ) : (
                    <div className="divide-y divide-border/30">
                      {expenses.map((exp) => (
                        <div key={exp.id} className="flex items-center justify-between px-4 py-3">
                          <div>
                            <p className="text-sm font-medium text-foreground">{exp.description}</p>
                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                              <span>{exp.date}</span>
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
              <div className="space-y-3 animate-fade-in">
                {/* Add Investment Button */}
                {admin && (
                  <Dialog open={showInvestmentForm} onOpenChange={setShowInvestmentForm}>
                    <DialogTrigger asChild>
                      <Button className="w-full">
                        <Plus className="h-4 w-4 mr-2" /> ইনভেস্টমেন্ট যোগ করুন
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>নতুন ইনভেস্টমেন্ট রেকর্ড</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-3 pt-2">
                        <div className="space-y-1.5">
                          <Label>বিবরণ</Label>
                          <Input placeholder="ইনভেস্টমেন্টের বিবরণ" value={investmentForm.description} onChange={(e) => setInvestmentForm({ ...investmentForm, description: e.target.value })} />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1.5">
                            <Label>পরিমাণ (৳)</Label>
                            <Input type="number" placeholder="০" value={investmentForm.amount} onChange={(e) => setInvestmentForm({ ...investmentForm, amount: e.target.value })} />
                          </div>
                          <div className="space-y-1.5">
                            <Label>তারিখ</Label>
                            <Input type="date" value={investmentForm.date} onChange={(e) => setInvestmentForm({ ...investmentForm, date: e.target.value })} />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label>ধরন</Label>
                          <Select value={investmentForm.type} onValueChange={(v) => setInvestmentForm({ ...investmentForm, type: v })}>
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
                        <Button onClick={() => addInvestmentMutation.mutate()} className="w-full h-11" disabled={addInvestmentMutation.isPending || !investmentForm.description || !investmentForm.amount}>
                          {addInvestmentMutation.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> সেভ হচ্ছে...</> : "ইনভেস্টমেন্ট সেভ করুন"}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                )}

                {/* Investment Summary */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-primary/10 p-3 text-center border border-primary/20">
                    <p className="text-lg font-bold text-primary">{formatTaka(f.totalInvestment || 0)}</p>
                    <p className="text-[10px] text-muted-foreground">মোট ইনভেস্ট</p>
                  </div>
                  <div className="rounded-xl bg-success/10 p-3 text-center border border-success/20">
                    <p className="text-lg font-bold text-success">{formatTaka(f.totalReturn || 0)}</p>
                    <p className="text-[10px] text-muted-foreground">মোট রিটার্ন</p>
                  </div>
                </div>

                {/* Investment List */}
                <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
                  <div className="p-3 border-b border-border/50">
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <PiggyBank className="h-4 w-4 text-primary" />
                      ইনভেস্টমেন্ট তালিকা
                    </h3>
                  </div>
                  {investments.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-8">কোনো ইনভেস্টমেন্ট নেই</p>
                  ) : (
                    <div className="divide-y divide-border/30">
                      {investments.map((inv) => (
                        <div key={inv.id} className="flex items-center justify-between px-4 py-3">
                          <div>
                            <p className="text-sm font-medium text-foreground">{inv.description}</p>
                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                              <span>{inv.date}</span>
                              <span className="rounded-full bg-primary/10 text-primary px-1.5 py-0.5 font-medium">{inv.type}</span>
                              <span className={`rounded-full px-1.5 py-0.5 font-medium ${
                                inv.status === "active" ? "bg-success/10 text-success" :
                                inv.status === "completed" ? "bg-muted text-muted-foreground" :
                                "bg-destructive/10 text-destructive"
                              }`}>
                                {inv.status === "active" ? "চলমান" : inv.status === "completed" ? "সম্পন্ন" : "বাতিল"}
                              </span>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-bold text-foreground">৳{Number(inv.amount).toLocaleString("bn-BD")}</p>
                            {Number(inv.returnAmount) > 0 && (
                              <p className="text-[10px] text-success font-medium">রিটার্ন: ৳{Number(inv.returnAmount).toLocaleString("bn-BD")}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <BottomNav />
    </div>
  );
};

export default Finances;
