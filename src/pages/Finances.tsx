import { Wallet, TrendingUp, TrendingDown, Landmark, ArrowUpRight, ArrowDownRight, Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getFinanceSummary, isConfigured } from "@/lib/googleSheets";
import PageHeader from "@/components/PageHeader";
import StatCard from "@/components/StatCard";
import BottomNav from "@/components/BottomNav";

const typeStyles = {
  income: { icon: ArrowUpRight, color: "text-success", bg: "bg-success/10" },
  expense: { icon: ArrowDownRight, color: "text-destructive", bg: "bg-destructive/10" },
  transfer: { icon: Landmark, color: "text-info", bg: "bg-info/10" },
};

const mockFinance = {
  totalBalance: 335000,
  cashInHand: 85000,
  bankBalance: 250000,
  totalIncome: 545000,
  totalExpense: 210000,
  recentTransactions: [
    { id: "1", desc: "মাসিক চাঁদা আদায় - ফেব্রুয়ারি", amount: "+৳৭২,৫০০", date: "১০/০২/২০২৬", type: "income" as const },
    { id: "2", desc: "অফিস ভাড়া প্রদান", amount: "-৳১৫,০০০", date: "০৫/০২/২০২৬", type: "expense" as const },
    { id: "3", desc: "ব্যাংকে জমা", amount: "-৳৫০,০০০", date: "০৩/০২/২০২৬", type: "transfer" as const },
  ],
};

const formatTaka = (n: number) => `৳${n.toLocaleString("bn-BD")}`;

const Finances = () => {
  const configured = isConfigured();

  const { data: finance, isLoading } = useQuery({
    queryKey: ["financeSummary"],
    queryFn: getFinanceSummary,
    enabled: configured,
  });

  const f = configured && finance ? finance : mockFinance;

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="আর্থিক হিসাব" subtitle="আয়-ব্যয়ের সারসংক্ষেপ" />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}

        {!isLoading && (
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
            </div>

            {/* Recent Transactions */}
            <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">সাম্প্রতিক লেনদেন</h3>
              </div>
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
      </div>

      <BottomNav />
    </div>
  );
};

export default Finances;
