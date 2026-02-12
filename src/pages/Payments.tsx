import { useState } from "react";
import { CalendarDays, Clock, CheckCircle2, XCircle, ImageIcon, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";

type PaymentType = "monthly" | "annual" | "special";
type PaymentStatus = "approved" | "pending" | "rejected";

interface Payment {
  id: number;
  memberName: string;
  amount: string;
  type: PaymentType;
  month?: string;
  date: string;
  status: PaymentStatus;
  method: string;
}

const mockPayments: Payment[] = [
  { id: 1, memberName: "রহিম উদ্দিন", amount: "৳৫,০০০", type: "monthly", month: "ফেব্রুয়ারি ২০২৬", date: "০৫/০২/২০২৬", status: "approved", method: "বিকাশ" },
  { id: 2, memberName: "করিম হোসেন", amount: "৳৫,০০০", type: "monthly", month: "ফেব্রুয়ারি ২০২৬", date: "০৭/০২/২০২৬", status: "pending", method: "নগদ" },
  { id: 3, memberName: "আব্দুল মান্নান", amount: "৳১০,০০০", type: "annual", date: "০১/০১/২০২৬", status: "approved", method: "ব্যাংক ট্রান্সফার" },
  { id: 4, memberName: "সালাম মিয়া", amount: "৳৩,০০০", type: "special", date: "১০/০২/২০২৬", status: "pending", method: "বিকাশ" },
  { id: 5, memberName: "জহিরুল ইসলাম", amount: "৳৫,০০০", type: "monthly", month: "জানুয়ারি ২০২৬", date: "১৫/০১/২০২৬", status: "rejected", method: "রকেট" },
];

const typeLabels: Record<PaymentType, string> = {
  monthly: "মাসিক",
  annual: "বাৎসরিক",
  special: "বিশেষ এককালীন",
};

const typeColors: Record<PaymentType, string> = {
  monthly: "bg-primary/10 text-primary",
  annual: "bg-info/10 text-info",
  special: "bg-accent/10 text-accent",
};

const statusConfig: Record<PaymentStatus, { icon: typeof CheckCircle2; color: string; label: string }> = {
  approved: { icon: CheckCircle2, color: "text-success", label: "অনুমোদিত" },
  pending: { icon: Clock, color: "text-accent", label: "অপেক্ষমাণ" },
  rejected: { icon: XCircle, color: "text-destructive", label: "বাতিল" },
};

const Payments = () => {
  const [activeTab, setActiveTab] = useState<"all" | PaymentType>("all");

  const filtered = activeTab === "all" ? mockPayments : mockPayments.filter((p) => p.type === activeTab);

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="চাঁদা ব্যবস্থাপনা" subtitle="সকল পেমেন্ট ও রিকোয়েস্ট" />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Tabs */}
        <div className="mb-4 flex gap-2 overflow-x-auto scrollbar-hide">
          {[
            { key: "all" as const, label: "সব" },
            { key: "monthly" as const, label: "মাসিক" },
            { key: "annual" as const, label: "বাৎসরিক" },
            { key: "special" as const, label: "বিশেষ" },
          ].map((tab) => (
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

        {/* Pending Summary */}
        <div className="mb-4 flex items-center justify-between rounded-xl bg-accent/10 p-3 border border-accent/20">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-accent" />
            <span className="text-sm font-medium text-foreground">
              অপেক্ষমাণ রিকোয়েস্ট: <span className="font-bold text-accent">২টি</span>
            </span>
          </div>
          <Button size="sm" variant="outline" className="h-7 text-xs">
            দেখুন
          </Button>
        </div>

        {/* Payment List */}
        <div className="space-y-3">
          {filtered.map((payment) => {
            const Status = statusConfig[payment.status];
            const StatusIcon = Status.icon;
            return (
              <div
                key={payment.id}
                className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-semibold text-foreground">{payment.memberName}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${typeColors[payment.type]}`}>
                    {typeLabels[payment.type]}
                  </span>
                </div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-lg font-bold text-foreground">{payment.amount}</span>
                  <div className={`flex items-center gap-1 ${Status.color}`}>
                    <StatusIcon className="h-3.5 w-3.5" />
                    <span className="text-xs font-medium">{Status.label}</span>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <CalendarDays className="h-3 w-3" />
                    <span>{payment.date}</span>
                  </div>
                  <span>{payment.method}</span>
                  {payment.month && <span>{payment.month}</span>}
                </div>
                {payment.status === "pending" && (
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" className="h-7 flex-1 text-xs">
                      <CheckCircle2 className="mr-1 h-3 w-3" /> অনুমোদন
                    </Button>
                    <Button size="sm" variant="outline" className="h-7 flex-1 text-xs text-destructive">
                      <XCircle className="mr-1 h-3 w-3" /> বাতিল
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <BottomNav />
    </div>
  );
};

export default Payments;
