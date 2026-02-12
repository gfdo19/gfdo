import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, Send, CheckCircle2, Clock, XCircle, Camera, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";

const paymentHistory = [
  { month: "ফেব্রুয়ারি ২০২৬", amount: "৳৫,০০০", status: "paid" as const, date: "০৫/০২/২০২৬" },
  { month: "জানুয়ারি ২০২৬", amount: "৳৫,০০০", status: "paid" as const, date: "১০/০১/২০২৬" },
  { month: "ডিসেম্বর ২০২৫", amount: "৳৫,০০০", status: "pending" as const, date: "" },
  { month: "নভেম্বর ২০২৫", amount: "৳৫,০০০", status: "paid" as const, date: "১২/১১/২০২৫" },
];

const statusMap = {
  paid: { icon: CheckCircle2, label: "পরিশোধিত", color: "text-success" },
  pending: { icon: Clock, label: "বাকি", color: "text-destructive" },
};

const Profile = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="আমার প্রোফাইল" />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Profile Card */}
        <div className="mb-4 rounded-xl bg-card p-5 shadow-sm border border-border/50 animate-fade-in">
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="flex h-16 w-16 items-center justify-center rounded-full gradient-primary text-xl font-bold text-primary-foreground">
                র
              </div>
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">রহিম উদ্দিন</h2>
              <p className="text-sm text-muted-foreground">০১৭১১-১২৩৪৫৬</p>
              <p className="text-xs text-primary font-medium">দল-১ (২০১৯) • সদস্য</p>
            </div>
          </div>
        </div>

        {/* Summary */}
        <div className="mb-4 grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
            <p className="text-lg font-bold text-primary">৩৬</p>
            <p className="text-[10px] text-muted-foreground">মাস পরিশোধিত</p>
          </div>
          <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
            <p className="text-lg font-bold text-destructive">১</p>
            <p className="text-[10px] text-muted-foreground">মাস বাকি</p>
          </div>
          <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
            <p className="text-lg font-bold text-foreground">৳১.৮০L</p>
            <p className="text-[10px] text-muted-foreground">মোট জমা</p>
          </div>
        </div>

        {/* Payment Request Button */}
        <Button className="mb-4 h-11 w-full text-sm font-semibold">
          <Send className="mr-2 h-4 w-4" />
          পেমেন্ট রিকোয়েস্ট পাঠান
        </Button>

        {/* Payment History */}
        <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
          <h3 className="mb-3 text-sm font-semibold text-foreground">চাঁদার ইতিহাস</h3>
          <div className="space-y-2.5">
            {paymentHistory.map((p) => {
              const s = statusMap[p.status];
              const Icon = s.icon;
              return (
                <div key={p.month} className="flex items-center justify-between rounded-lg bg-secondary/50 px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${s.color}`} />
                    <div>
                      <p className="text-sm font-medium text-foreground">{p.month}</p>
                      {p.date && <p className="text-[11px] text-muted-foreground">{p.date}</p>}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-foreground">{p.amount}</p>
                    <p className={`text-[10px] font-medium ${s.color}`}>{s.label}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Logout */}
        <button
          onClick={() => navigate("/")}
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
