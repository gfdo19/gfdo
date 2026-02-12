import { CheckCircle2, Clock, XCircle, Wallet, CalendarDays, Sparkles, TrendingUp } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";

const monthlyPayments = [
  { month: "ফেব্রুয়ারি ২০২৬", amount: "৳৫০০", status: "paid" as const, date: "০৫/০২/২০২৬", receiver: "আব্দুল করিম (অ্যাডমিন)" },
  { month: "জানুয়ারি ২০২৬", amount: "৳৫০০", status: "paid" as const, date: "১০/০১/২০২৬", receiver: "আব্দুল করিম (অ্যাডমিন)" },
  { month: "ডিসেম্বর ২০২৫", amount: "৳৫০০", status: "unpaid" as const, date: "", receiver: "" },
  { month: "নভেম্বর ২০২৫", amount: "৳৫০০", status: "paid" as const, date: "১২/১১/২০২৫", receiver: "আব্দুল করিম (অ্যাডমিন)" },
  { month: "অক্টোবর ২০২৫", amount: "৳৫০০", status: "paid" as const, date: "০৮/১০/২০২৫", receiver: "আব্দুল করিম (অ্যাডমিন)" },
  { month: "সেপ্টেম্বর ২০২৫", amount: "৳৫০০", status: "paid" as const, date: "১৫/০৯/২০২৫", receiver: "আব্দুল করিম (অ্যাডমিন)" },
];

const annualPayments = [
  { year: "২০২৬", amount: "৳৩,০০০", status: "paid" as const, date: "১৫/০১/২০২৬", receiver: "আব্দুল করিম (অ্যাডমিন)" },
  { year: "২০২৫", amount: "৳২,৫০০", status: "paid" as const, date: "২০/০৩/২০২৫", receiver: "আব্দুল করিম (অ্যাডমিন)" },
  { year: "২০২৪", amount: "৳২,০০০", status: "paid" as const, date: "১০/০২/২০২৪", receiver: "আব্দুল করিম (অ্যাডমিন)" },
];

const specialPayments = [
  { title: "মসজিদ নির্মাণ ফান্ড", amount: "৳৫,০০০", status: "paid" as const, date: "২০/০১/২০২৬", receiver: "আব্দুল করিম (অ্যাডমিন)" },
  { title: "বন্যা ত্রাণ তহবিল", amount: "৳১,০০০", status: "paid" as const, date: "১৫/০৮/২০২৫", receiver: "সাইফুল ইসলাম (অ্যাডমিন)" },
  { title: "শিক্ষা সহায়তা ফান্ড", amount: "৳২,০০০", status: "unpaid" as const, date: "", receiver: "" },
];

const statusConfig = {
  paid: { icon: CheckCircle2, label: "পরিশোধিত", bg: "bg-success/10", text: "text-success", dot: "bg-success" },
  unpaid: { icon: Clock, label: "বাকি আছে", bg: "bg-destructive/10", text: "text-destructive", dot: "bg-destructive" },
  pending: { icon: Clock, label: "অপেক্ষমাণ", bg: "bg-accent/10", text: "text-accent", dot: "bg-accent" },
};

const Index = () => {
  const totalMonthly = 36;
  const paidMonthly = 35;
  const totalAnnual = "৳৭,৫০০";
  const totalSpecial = "৳৮,০০০";
  const grandTotal = "৳২,০৩,০০০";

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="আমার হিসাব" subtitle="রহিম উদ্দিন • দল-১ (২০১৯)" />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Summary Cards */}
        <div className="mb-4 grid grid-cols-2 gap-3 animate-fade-in">
          <div className="rounded-xl bg-card p-3.5 shadow-sm border border-border/50">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
                <CalendarDays className="h-3.5 w-3.5 text-primary" />
              </div>
              <span className="text-[11px] text-muted-foreground">মাসিক চাঁদা</span>
            </div>
            <p className="text-lg font-bold text-foreground font-bengali">{paidMonthly}/{totalMonthly} <span className="text-xs font-normal text-muted-foreground">মাস</span></p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(paidMonthly / totalMonthly) * 100}%` }} />
            </div>
          </div>

          <div className="rounded-xl bg-card p-3.5 shadow-sm border border-border/50">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-info/10">
                <Wallet className="h-3.5 w-3.5 text-info" />
              </div>
              <span className="text-[11px] text-muted-foreground">এককালীন চাঁদা</span>
            </div>
            <p className="text-lg font-bold text-foreground font-bengali">{totalAnnual}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">৩ বছর পরিশোধিত</p>
          </div>

          <div className="rounded-xl bg-card p-3.5 shadow-sm border border-border/50">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/10">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
              </div>
              <span className="text-[11px] text-muted-foreground">বিশেষ এককালীন</span>
            </div>
            <p className="text-lg font-bold text-foreground font-bengali">{totalSpecial}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">২টি পরিশোধিত</p>
          </div>

          <div className="rounded-xl bg-card p-3.5 shadow-sm border border-border/50">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-success/10">
                <TrendingUp className="h-3.5 w-3.5 text-success" />
              </div>
              <span className="text-[11px] text-muted-foreground">সর্বমোট জমা</span>
            </div>
            <p className="text-lg font-bold text-primary font-bengali">{grandTotal}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">সকল চাঁদা মিলিয়ে</p>
          </div>
        </div>

        {/* Tabbed Payment Details */}
        <Tabs defaultValue="monthly" className="animate-fade-in">
          <TabsList className="w-full grid grid-cols-3 h-11 rounded-xl bg-muted/80 p-1">
            <TabsTrigger value="monthly" className="rounded-lg text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">
              মাসিক
            </TabsTrigger>
            <TabsTrigger value="annual" className="rounded-lg text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">
              এককালীন
            </TabsTrigger>
            <TabsTrigger value="special" className="rounded-lg text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">
              বিশেষ এককালীন
            </TabsTrigger>
          </TabsList>

          {/* Monthly Tab */}
          <TabsContent value="monthly">
            <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 mt-3">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-foreground">মাসিক চাঁদার বিবরণ</h3>
                <span className="text-[11px] text-muted-foreground">প্রতি মাসে ৳৫০০</span>
              </div>
              <div className="space-y-2">
                {monthlyPayments.map((p) => {
                  const s = statusConfig[p.status];
                  const Icon = s.icon;
                  return (
                    <div key={p.month} className={`rounded-lg px-3 py-2.5 border border-border/30 ${s.bg}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className={`h-2 w-2 rounded-full ${s.dot}`} />
                          <div>
                            <p className="text-sm font-medium text-foreground">{p.month}</p>
                            {p.date && (
                              <p className="text-[11px] text-muted-foreground">
                                জমা: {p.date} • গ্রহণকারী: {p.receiver}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-foreground">{p.amount}</p>
                          <p className={`text-[10px] font-semibold ${s.text}`}>{s.label}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </TabsContent>

          {/* Annual Tab */}
          <TabsContent value="annual">
            <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 mt-3">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-foreground">বাৎসরিক এককালীন চাঁদা</h3>
                <span className="text-[11px] text-muted-foreground">নমনীয় পরিমাণ</span>
              </div>
              <div className="space-y-2">
                {annualPayments.map((p) => {
                  const s = statusConfig[p.status];
                  return (
                    <div key={p.year} className={`rounded-lg px-3 py-2.5 border border-border/30 ${s.bg}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className={`h-2 w-2 rounded-full ${s.dot}`} />
                          <div>
                            <p className="text-sm font-medium text-foreground">{p.year} সাল</p>
                            <p className="text-[11px] text-muted-foreground">
                              জমা: {p.date} • গ্রহণকারী: {p.receiver}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-foreground">{p.amount}</p>
                          <p className={`text-[10px] font-semibold ${s.text}`}>{s.label}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </TabsContent>

          {/* Special Tab */}
          <TabsContent value="special">
            <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 mt-3">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-foreground">বিশেষ এককালীন চাঁদা</h3>
                <span className="text-[11px] text-muted-foreground">জরুরি ফান্ড</span>
              </div>
              <div className="space-y-2">
                {specialPayments.map((p) => {
                  const s = statusConfig[p.status];
                  return (
                    <div key={p.title} className={`rounded-lg px-3 py-3 border border-border/30 ${s.bg}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className={`h-2 w-2 rounded-full flex-shrink-0 ${s.dot}`} />
                          <div>
                            <p className="text-sm font-medium text-foreground">{p.title}</p>
                            {p.date ? (
                              <p className="text-[11px] text-muted-foreground">
                                জমা: {p.date} • গ্রহণকারী: {p.receiver}
                              </p>
                            ) : (
                              <p className="text-[11px] text-destructive font-medium">এখনো পরিশোধ করা হয়নি</p>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-foreground">{p.amount}</p>
                          <p className={`text-[10px] font-semibold ${s.text}`}>{s.label}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <BottomNav />
    </div>
  );
};

export default Index;
