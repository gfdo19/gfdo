import { Users, Wallet, TrendingUp, TrendingDown, Clock, CheckCircle2, AlertCircle, Settings, BookOpen, Download, Plus, FileText } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getAuth, isAdmin } from "@/lib/auth";
import { getScriptUrl } from "@/lib/googleSheets";
import PageHeader from "@/components/PageHeader";
import StatCard from "@/components/StatCard";
import BottomNav from "@/components/BottomNav";
import { Button } from "@/components/ui/button";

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
  const navigate = useNavigate();
  const user = getAuth();
  const isAdministrator = user?.role === "admin" && user?.username === "admin";
  const hasScriptUrl = !!getScriptUrl();

  const handleOpenSettings = () => navigate("/settings");

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader
        title="সমিতি ড্যাশবোর্ড"
        subtitle="Gudighata Friends Development Organization (GFDO)"
        showNotification
        notificationCount={3}
      />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Google Sheets Setup Guide (Admin Only) */}
        {isAdministrator && (
          <div className={`mb-5 rounded-xl p-4 shadow-sm border animate-fade-in ${
            hasScriptUrl
              ? "bg-success/10 border-success/30"
              : "bg-accent/10 border-accent/30"
          }`}>
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-start gap-3">
                <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                  hasScriptUrl ? "bg-success/20" : "bg-accent/20"
                }`}>
                  <BookOpen className={`h-4 w-4 ${hasScriptUrl ? "text-success" : "text-accent"}`} />
                </div>
                <div>
                  <h3 className={`text-sm font-bold ${hasScriptUrl ? "text-success" : "text-accent"}`}>
                    {hasScriptUrl ? "✓ Google Sheets সংযুক্ত" : "⚠️ Google Sheets সেটআপ প্রয়োজন"}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">সমিতির সম্পূর্ণ ডাটাবেস ম্যানেজ করুন</p>
                </div>
              </div>
              <Button
                onClick={handleOpenSettings}
                size="sm"
                className="h-8 text-xs shrink-0"
                variant={hasScriptUrl ? "outline" : "default"}
              >
                {hasScriptUrl ? "সম্পাদনা" : "সেটআপ করুন"}
              </Button>
            </div>

            <div className="space-y-2 mb-3">
              <div className="bg-background/50 rounded-lg p-2.5 text-xs">
                <p className="font-mono text-muted-foreground break-words">
                  <span className="font-bold text-foreground">১. </span>Google Sheets এ স্প্রেডশিট খুলুন
                </p>
              </div>
              <div className="bg-background/50 rounded-lg p-2.5 text-xs">
                <p className="font-mono text-muted-foreground">
                  <span className="font-bold text-foreground">২. </span>Extensions → Apps Script এ পেস্ট করুন কোড
                </p>
              </div>
              <div className="bg-background/50 rounded-lg p-2.5 text-xs">
                <p className="font-mono text-muted-foreground">
                  <span className="font-bold text-foreground">३. </span>Web App ডিপ্লয় করুন এবং URL সেভ করুন
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <a
                href="https://script.google.com"
                target="_blank"
                rel="noreferrer"
                className="flex-1"
              >
                <Button size="sm" variant="outline" className="w-full h-8 text-xs">
                  <FileText className="h-3.5 w-3.5 mr-1.5" />
                  কোড ডাউনলোড
                </Button>
              </a>
              <a
                href="https://sheets.google.com"
                target="_blank"
                rel="noreferrer"
                className="flex-1"
              >
                <Button size="sm" variant="outline" className="w-full h-8 text-xs">
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  Sheets খুলুন
                </Button>
              </a>
            </div>
          </div>
        )}

        {/* Admin Tools */}
        {isAdministrator && (
          <div className="mb-5 grid grid-cols-2 gap-3 animate-fade-in">
            <button
              onClick={() => navigate("/members")}
              className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 mb-2">
                <Users className="h-5 w-5 text-primary" />
              </div>
              <p className="text-xs font-semibold text-foreground">সদস্য যোগ করুন</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">নতুন সদস্য নিবন্ধন</p>
            </button>
            <button
              onClick={() => navigate("/members")}
              className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-info/10 mb-2">
                <FileText className="h-5 w-5 text-info" />
              </div>
              <p className="text-xs font-semibold text-foreground">পেমেন্ট রিকর্ড</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">চাঁদা আদায় রেকর্ড করুন</p>
            </button>
            <button
              onClick={() => navigate("/finances")}
              className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success/10 mb-2">
                <Wallet className="h-5 w-5 text-success" />
              </div>
              <p className="text-xs font-semibold text-foreground">আর্থিক হিসাব</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">সমিতির অর্থ দেখুন</p>
            </button>
            <button
              onClick={() => navigate("/payments")}
              className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 mb-2">
                <Plus className="h-5 w-5 text-accent" />
              </div>
              <p className="text-xs font-semibold text-foreground">সেটিংস</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">সমিতি সংশোধন করুন</p>
            </button>
          </div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3 mb-5 animate-fade-in">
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
