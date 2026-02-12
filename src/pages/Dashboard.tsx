import { Users, Wallet, TrendingUp, TrendingDown, Clock, CheckCircle2, AlertCircle } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import StatCard from "@/components/StatCard";
import BottomNav from "@/components/BottomNav";

const recentActivities = [
  { id: 1, text: "রহিম উদ্দিন মাসিক চাঁদা জমা দিয়েছেন", time: "১০ মিনিট আগে", type: "success" as const },
  { id: 2, text: "নতুন সদস্য যুক্ত হয়েছে - করিম হোসেন", time: "১ ঘণ্টা আগে", type: "info" as const },
  { id: 3, text: "পেমেন্ট রিকোয়েস্ট অপেক্ষমাণ (৩টি)", time: "২ ঘণ্টা আগে", type: "warning" as const },
  { id: 4, text: "বিশেষ এককালীন চাঁদা সংগ্রহ শুরু", time: "আজ সকালে", type: "info" as const },
];

const typeIcon = {
  success: CheckCircle2,
  info: Clock,
  warning: AlertCircle,
};

const typeColor = {
  success: "text-success",
  info: "text-info",
  warning: "text-accent",
};

const Dashboard = () => {
  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader
        title="সমিতি ড্যাশবোর্ড"
        subtitle="আল-আমানাহ সমিতি"
        showNotification
        notificationCount={3}
      />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          <StatCard icon={Users} label="মোট সদস্য" value="১৪৫" subtext="৫ জন নতুন" variant="primary" />
          <StatCard icon={Wallet} label="মোট জমা" value="৳৫,৪৫,০০০" variant="accent" />
          <StatCard icon={TrendingUp} label="এই মাসে আদায়" value="৳৭২,৫০০" subtext="৮৫% আদায়" variant="info" />
          <StatCard icon={TrendingDown} label="মোট খরচ" value="৳২,১০,০০০" variant="default" />
        </div>

        {/* Collection Summary */}
        <div className="mb-5 rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
          <h3 className="mb-3 text-sm font-semibold text-foreground">চাঁদা আদায়ের অবস্থা - ফেব্রুয়ারি ২০২৬</h3>
          <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
            <span>আদায়: ১২৩ জন</span>
            <span>বাকি: ২২ জন</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full gradient-primary transition-all duration-500" style={{ width: "85%" }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">মাসিক চাঁদা: ৳৫০০ / জন</p>
        </div>

        {/* Groups */}
        <div className="mb-5 rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
          <h3 className="mb-3 text-sm font-semibold text-foreground">দল/গ্রুপ সমূহ</h3>
          <div className="space-y-2">
            {[
              { name: "দল-১ (২০১৯)", members: 45, amount: "৳৫০০" },
              { name: "দল-২ (২০২২)", members: 55, amount: "৳৪০০" },
              { name: "দল-৩ (২০২৩)", members: 45, amount: "৳৩০০" },
            ].map((group) => (
              <div key={group.name} className="flex items-center justify-between rounded-lg bg-secondary/50 px-3 py-2.5">
                <div>
                  <p className="text-sm font-medium text-foreground">{group.name}</p>
                  <p className="text-xs text-muted-foreground">{group.members} জন সদস্য</p>
                </div>
                <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                  {group.amount}/মাস
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
          <h3 className="mb-3 text-sm font-semibold text-foreground">সাম্প্রতিক কার্যক্রম</h3>
          <div className="space-y-3">
            {recentActivities.map((activity) => {
              const Icon = typeIcon[activity.type];
              return (
                <div key={activity.id} className="flex items-start gap-3">
                  <Icon className={`mt-0.5 h-4 w-4 flex-shrink-0 ${typeColor[activity.type]}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-foreground">{activity.text}</p>
                    <p className="text-[11px] text-muted-foreground">{activity.time}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <BottomNav />
    </div>
  );
};

export default Dashboard;
