import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, Send, CheckCircle2, Clock, XCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { getMonthlyDues, getMemberSummary, isConfigured } from "@/lib/googleSheets";
import { getAuth, clearAuth } from "@/lib/auth";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";

const statusMap = {
  paid: { icon: CheckCircle2, label: "পরিশোধিত", color: "text-success" },
  pending: { icon: Clock, label: "অপেক্ষমাণ", color: "text-accent" },
  unpaid: { icon: XCircle, label: "বাকি", color: "text-destructive" },
};

const Profile = () => {
  const navigate = useNavigate();
  const user = getAuth();
  const configured = isConfigured();
  const [activeTab, setActiveTab] = useState<"monthly" | "annual" | "special">("monthly");

  const { data: summary } = useQuery({
    queryKey: ["memberSummary", user?.id],
    queryFn: () => getMemberSummary(user!.id),
    enabled: configured && !!user?.id,
  });

  const { data: monthlyDues = [], isLoading } = useQuery({
    queryKey: ["memberMonthlyDues", user?.id],
    queryFn: () => getMonthlyDues(user!.id),
    enabled: configured && !!user?.id,
  });

  const handleLogout = () => {
    clearAuth();
    navigate("/");
  };

  if (!user) {
    navigate("/");
    return null;
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="আমার প্রোফাইল" />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Profile Card */}
        <div className="mb-4 rounded-xl bg-card p-5 shadow-sm border border-border/50 animate-fade-in">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full gradient-primary text-xl font-bold text-primary-foreground">
              {user.avatar || user.name.charAt(0)}
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">{user.name}</h2>
              <p className="text-sm text-muted-foreground">{user.phone}</p>
              <p className="text-xs text-primary font-medium">{user.group} • {user.role === "admin" ? "অ্যাডমিন" : "সদস্য"}</p>
            </div>
          </div>
        </div>

        {/* Summary */}
        <div className="mb-4 grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
            <p className="text-lg font-bold text-primary">{summary?.paidMonthly ?? "—"}</p>
            <p className="text-[10px] text-muted-foreground">মাস পরিশোধিত</p>
          </div>
          <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
            <p className="text-lg font-bold text-destructive">{summary ? summary.totalMonthly - summary.paidMonthly : "—"}</p>
            <p className="text-[10px] text-muted-foreground">মাস বাকি</p>
          </div>
          <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
            <p className="text-lg font-bold text-foreground">৳{summary?.grandTotal?.toLocaleString("bn-BD") ?? "—"}</p>
            <p className="text-[10px] text-muted-foreground">মোট জমা</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="mb-3 flex gap-2">
          {([
            { key: "monthly" as const, label: "মাসিক" },
            { key: "annual" as const, label: "বাৎসরিক" },
            { key: "special" as const, label: "বিশেষ" },
          ]).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                activeTab === tab.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Payment History */}
        <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
          <h3 className="mb-3 text-sm font-semibold text-foreground">চাঁদার ইতিহাস</h3>

          {isLoading && (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          )}

          {!isLoading && (
            <div className="space-y-2.5">
              {monthlyDues.map((p) => {
                const s = statusMap[p.status as keyof typeof statusMap] || statusMap.unpaid;
                const Icon = s.icon;
                return (
                  <div key={p.id} className="flex items-center justify-between rounded-lg bg-secondary/50 px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <Icon className={`h-4 w-4 ${s.color}`} />
                      <div>
                        <p className="text-sm font-medium text-foreground">{p.month}</p>
                        {p.paidDate && <p className="text-[11px] text-muted-foreground">{p.paidDate}</p>}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-foreground">৳{p.amount}</p>
                      <p className={`text-[10px] font-medium ${s.color}`}>{s.label}</p>
                    </div>
                  </div>
                );
              })}
              {monthlyDues.length === 0 && (
                <p className="text-center text-sm text-muted-foreground py-4">
                  {configured ? "কোনো রেকর্ড নেই" : "Google Sheets সংযুক্ত করুন"}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Logout */}
        <button
          onClick={handleLogout}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-destructive/10 py-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive/20"
        >
          <LogOut className="h-4 w-4" />
          লগআউট
        </button>
      </div>

      <BottomNav />
    </div>
  );
};

export default Profile;
