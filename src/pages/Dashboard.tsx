import { Users, Wallet, TrendingUp, TrendingDown, Clock, CheckCircle2, AlertCircle, Settings, BookOpen, Download, Plus, FileText, Loader2, Shield } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getAuth, isAdmin, isAdministrator as checkAdministrator } from "@/lib/auth";
import { getScriptUrl, getMembers, getFinanceSummary, isConfigured } from "@/lib/googleSheets";
import PageHeader from "@/components/PageHeader";
import StatCard from "@/components/StatCard";
import BottomNav from "@/components/BottomNav";
import { Button } from "@/components/ui/button";

const Dashboard = () => {
  const navigate = useNavigate();
  const user = getAuth();
  const isAdministrator = checkAdministrator() || isAdmin();
  const hasScriptUrl = !!getScriptUrl();
  const configured = isConfigured();

  const { data: members = [] } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const { data: finance } = useQuery({
    queryKey: ["financeSummary"],
    queryFn: getFinanceSummary,
    enabled: configured,
  });

  const handleOpenSettings = () => navigate("/settings");

  const formatTaka = (n: number) => `৳${n.toLocaleString("bn-BD")}`;
  const groups = [...new Set(members.map((m) => m.group).filter(Boolean))];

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

            {!hasScriptUrl && (
              <div className="space-y-2 mb-3">
                <div className="bg-background/50 rounded-lg p-2.5 text-xs">
                  <p className="font-mono text-muted-foreground">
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
                    <span className="font-bold text-foreground">৩. </span>Web App ডিপ্লয় করুন এবং URL সেভ করুন
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Admin Tools */}
        {isAdministrator && (
          <div className="mb-5 grid grid-cols-3 gap-3 animate-fade-in">
            <button
              onClick={() => navigate("/members")}
              className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 mb-2">
                <Users className="h-5 w-5 text-primary" />
              </div>
              <p className="text-xs font-semibold text-foreground">সদস্য ব্যবস্থাপনা</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{configured ? `${members.length} জন সদস্য` : "সদস্য যোগ করুন"}</p>
            </button>
            <button
              onClick={() => navigate("/payments")}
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
              onClick={() => navigate("/admin-management")}
              className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning/10 mb-2">
                <Shield className="h-5 w-5 text-warning" />
              </div>
              <p className="text-xs font-semibold text-foreground">অ্যাডমিন ব্যবস্থাপনা</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">অ্যাডমিন নিয়ন্ত্রণ</p>
            </button>
            <button
              onClick={() => navigate("/settings")}
              className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 mb-2">
                <Settings className="h-5 w-5 text-accent" />
              </div>
              <p className="text-xs font-semibold text-foreground">সেটিংস</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">সিস্টেম কনফিগারেশন</p>
            </button>
          </div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3 mb-5 animate-fade-in">
          <StatCard icon={Users} label="মোট সদস্য" value={configured ? `${members.length}` : "—"} variant="primary" />
          <StatCard icon={Wallet} label="মোট জমা" value={finance ? `৳${finance.totalIncome.toLocaleString("bn-BD")}` : "—"} variant="accent" />
          <StatCard icon={TrendingUp} label="ব্যাংক ব্যালেন্স" value={finance ? `৳${finance.bankBalance.toLocaleString("bn-BD")}` : "—"} variant="info" />
          <StatCard icon={TrendingDown} label="মোট খরচ" value={finance ? `৳${finance.totalExpense.toLocaleString("bn-BD")}` : "—"} variant="default" />
        </div>

        {/* Groups */}
        {groups.length > 0 && (
          <div className="mb-5 rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
            <h3 className="mb-3 text-sm font-semibold text-foreground">দল/গ্রুপ সমূহ</h3>
            <div className="space-y-2">
              {groups.map((group) => {
                const groupMembers = members.filter((m) => m.group === group);
                return (
                  <div key={group} className="flex items-center justify-between rounded-lg bg-secondary/50 px-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-foreground">{group}</p>
                      <p className="text-xs text-muted-foreground">{groupMembers.length} জন সদস্য</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
};

export default Dashboard;
