import { useState, useMemo } from "react";
import { CreditCard, CheckCircle2, XCircle, Clock } from "lucide-react";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import type { MonthlyDue, Group } from "@/lib/types";
import { getMonthlyRateForMonth } from "@/lib/duesCalculation";

const BANGLA_MONTHS_SHORT = ["জান", "ফেব", "মার", "এপ্রি", "মে", "জুন", "জুল", "আগস", "সেপ", "অক্টো", "নভে", "ডিসে"];
const BANGLA_MONTHS_FULL = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

interface MonthlyDuesGridProps {
  monthlyDues: MonthlyDue[];
  memberGroup: string;
  groups: Group[];
  isAdmin: boolean;
  memberShares?: number;
  onCellTap?: (year: string, monthIndex: number, due?: MonthlyDue) => void;
}

const MonthlyDuesGrid = ({ monthlyDues, memberGroup, groups, isAdmin, memberShares = 1, onCellTap }: MonthlyDuesGridProps) => {
  // Find group start date
  const groupData = groups.find(g => g.name === memberGroup);
  const startDate = groupData ? new Date(groupData.startDate) : new Date(2024, 0, 1);
  const startYear = startDate.getFullYear();
  const startMonth = startDate.getMonth(); // 0-indexed

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  // Find max year from advance payments
  const maxDueYear = useMemo(() => {
    let maxY = currentYear;
    monthlyDues.forEach(d => {
      if (!d.month) return;
      let y = 0;
      if (d.month.includes("-")) {
        y = Number(d.month.split("-")[0]);
      } else if (d.month.includes("T")) {
        y = new Date(d.month).getFullYear();
      } else {
        const match = d.month.match(/(\d{4})/);
        if (match) y = Number(match[1]);
      }
      if (y > maxY) maxY = y;
    });
    return maxY;
  }, [monthlyDues, currentYear]);

  // Generate years from start to max(current, advance)
  const years = useMemo(() => {
    const yrs: number[] = [];
    for (let y = startYear; y <= maxDueYear; y++) {
      yrs.push(y);
    }
    return yrs;
  }, [startYear, maxDueYear]);

  // Find due for a given year+month
  const getDue = (year: number, monthIndex: number): MonthlyDue | undefined => {
    const monthName = `${BANGLA_MONTHS_FULL[monthIndex]} ${year}`;
    return monthlyDues.find(d => {
      if (d.month === monthName) return true;
      if (d.month && d.month.includes("-")) {
        const parts = d.month.split("-");
        return Number(parts[0]) === year && Number(parts[1]) - 1 === monthIndex;
      }
      if (d.month && d.month.includes("T")) {
        const date = new Date(d.month);
        return date.getFullYear() === year && date.getMonth() === monthIndex;
      }
      return false;
    });
  };

  // Check if a month is active (from start onward - includes future)
  const isMonthActive = (year: number, monthIndex: number): boolean => {
    if (year < startYear || (year === startYear && monthIndex < startMonth)) return false;
    return true;
  };

  // Check if a month is in the future (advance)
  const isAdvanceMonth = (year: number, monthIndex: number): boolean => {
    if (year > currentYear) return true;
    if (year === currentYear && monthIndex > currentMonth) return true;
    return false;
  };

  // Get the expected rate for a specific month based on group rates
  const getExpectedRate = (year: number, monthIndex: number): number => {
    if (!groupData?.monthlyRates || groupData.monthlyRates.length === 0) return 0;
    const label = `${BANGLA_MONTHS_FULL[monthIndex]} ${year}`;
    return getMonthlyRateForMonth(label, groupData.monthlyRates) * memberShares;
  };

  const getStatusInfo = (year: number, monthIndex: number) => {
    if (!isMonthActive(year, monthIndex)) {
      return { status: "inactive", label: "—", bgClass: "bg-muted/30", textClass: "text-muted-foreground/30" };
    }
    const due = getDue(year, monthIndex);
    const expectedRate = getExpectedRate(year, monthIndex);
    const isAdvance = isAdvanceMonth(year, monthIndex);

    if (!due || due.status === "unpaid") {
      if (isAdvance) {
        return { status: "future", label: "—", bgClass: "bg-muted/30", textClass: "text-muted-foreground/30" };
      }
      return { status: "unpaid", label: "✗", bgClass: "bg-destructive/15", textClass: "text-destructive font-bold" };
    }
    if (due.status === "paid") {
      const amount = Number(due.amount || expectedRate || 0);
      const amountStr = amount > 0 ? `৳${amount}` : "";
      if (isAdvance) {
        return { status: "advance", label: amountStr ? `${amountStr} ⏩` : "⏩", bgClass: "bg-info/15", textClass: "text-info font-bold" };
      }
      return { status: "paid", label: amountStr ? `${amountStr} ✓` : "✓", bgClass: "bg-success/15", textClass: "text-success font-bold" };
    }
    return { status: "pending", label: "⏳", bgClass: "bg-warning/15", textClass: "text-warning font-bold" };
  };

  return (
    <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
      <div className="p-3 border-b border-border/50">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-primary" />
          মাসিক চাঁদার হিসাব
        </h3>
        <p className="text-[10px] text-muted-foreground mt-0.5">
          {isAdmin ? "সেলে ট্যাপ করে স্ট্যাটাস পরিবর্তন করুন" : "আপনার মাসিক চাঁদার সারসংক্ষেপ"}
        </p>
      </div>

      <ScrollArea className="w-full" type="always">
        <div className="min-w-[820px]">
          {/* Header Row */}
          <div className="grid grid-cols-[60px_repeat(12,1fr)] text-center border-b border-border/50 bg-secondary/40">
            <div className="px-1 py-2 text-[10px] font-bold text-foreground border-r border-border/30">সাল</div>
            {BANGLA_MONTHS_SHORT.map((m, i) => (
              <div key={i} className="px-0.5 py-2 text-[10px] font-semibold text-foreground border-r border-border/30 last:border-r-0">
                {m}
              </div>
            ))}
          </div>

          {/* Data Rows */}
          {years.map(year => (
            <div key={year} className="grid grid-cols-[60px_repeat(12,1fr)] text-center border-b border-border/30 last:border-b-0">
              <div className="px-1 py-2.5 text-xs font-bold text-foreground border-r border-border/30 bg-secondary/20">
                {year}
              </div>
              {Array.from({ length: 12 }, (_, monthIndex) => {
                const info = getStatusInfo(year, monthIndex);
                const due = getDue(year, monthIndex);
                const active = isMonthActive(year, monthIndex);

                return (
                  <button
                    key={monthIndex}
                    disabled={!active || !isAdmin}
                    onClick={() => active && isAdmin && onCellTap?.(String(year), monthIndex, due)}
                    className={`px-0.5 py-1.5 text-[9px] leading-tight border-r border-border/30 last:border-r-0 transition-colors ${info.bgClass} ${info.textClass} ${
                      active && isAdmin ? "cursor-pointer hover:opacity-80 active:scale-95" : "cursor-default"
                    }`}
                  >
                    {info.label}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>

      {/* Legend */}
      <div className="flex items-center justify-center gap-3 flex-wrap py-2.5 border-t border-border/50 bg-secondary/20">
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-success" />
          <span className="text-[10px] text-muted-foreground">পরিশোধিত</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-info" />
          <span className="text-[10px] text-muted-foreground">অগ্রিম</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-warning" />
          <span className="text-[10px] text-muted-foreground">অপেক্ষমাণ</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-destructive" />
          <span className="text-[10px] text-muted-foreground">বাকি</span>
        </div>
      </div>
    </div>
  );
};

export default MonthlyDuesGrid;
