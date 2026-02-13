import { Calendar, CheckCircle2, XCircle, Clock, Receipt, User, CreditCard } from "lucide-react";
import type { AnnualDue, Group } from "@/lib/types";

interface AnnualDuesCardProps {
  annualDues: AnnualDue[];
  memberGroup: string;
  groups: Group[];
}

const AnnualDuesCard = ({ annualDues, memberGroup, groups }: AnnualDuesCardProps) => {
  const groupData = groups.find(g => g.name === memberGroup);
  const startDate = groupData ? new Date(groupData.startDate) : new Date(2024, 0, 1);
  const startYear = startDate.getFullYear();
  const currentYear = new Date().getFullYear();

  // Generate all years from group start to current
  const years: number[] = [];
  for (let y = startYear; y <= currentYear; y++) {
    years.push(y);
  }

  const getDue = (year: number): AnnualDue | undefined => {
    return annualDues.find(d => String(d.year) === String(year));
  };

  const totalPaid = annualDues.filter(d => d.status === "paid").reduce((s, d) => s + d.amount, 0);
  const totalDue = years.length * (annualDues.find(d => d.amount > 0)?.amount || 0);
  const totalUnpaid = totalDue - totalPaid;

  return (
    <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
      <div className="p-3 border-b border-border/50">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Calendar className="h-4 w-4 text-primary" />
          এককালীন বাৎসরিক চাঁদা
        </h3>
        {/* Summary row */}
        <div className="flex items-center gap-3 mt-2">
          <div className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-success" />
            <span className="text-[10px] text-muted-foreground">পরিশোধিত: <span className="font-semibold text-success">৳{totalPaid.toLocaleString("bn-BD")}</span></span>
          </div>
          {totalUnpaid > 0 && (
            <div className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-destructive" />
              <span className="text-[10px] text-muted-foreground">বকেয়া: <span className="font-semibold text-destructive">৳{totalUnpaid.toLocaleString("bn-BD")}</span></span>
            </div>
          )}
        </div>
      </div>

      <div className="divide-y divide-border/30">
        {years.map(year => {
          const due = getDue(year);
          const isPaid = due?.status === "paid";
          const isPending = due?.status === "pending";
          const isUnpaid = !due || due.status === "unpaid";

          return (
            <div key={year} className={`px-4 py-3 ${isPaid ? "bg-success/5" : isPending ? "bg-warning/5" : "bg-destructive/5"}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                    isPaid ? "bg-success/15" : isPending ? "bg-warning/15" : "bg-destructive/15"
                  }`}>
                    {isPaid ? <CheckCircle2 className="h-4.5 w-4.5 text-success" /> :
                     isPending ? <Clock className="h-4.5 w-4.5 text-warning" /> :
                     <XCircle className="h-4.5 w-4.5 text-destructive" />}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-foreground">{year}</p>
                    <p className={`text-[10px] font-medium ${
                      isPaid ? "text-success" : isPending ? "text-warning" : "text-destructive"
                    }`}>
                      {isPaid ? "পরিশোধিত" : isPending ? "অপেক্ষমাণ" : "বকেয়া"}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-foreground">৳{due?.amount?.toLocaleString("bn-BD") || "—"}</p>
                </div>
              </div>

              {/* Details for paid/pending */}
              {due && (isPaid || isPending) && (
                <div className="mt-2 ml-11.5 grid grid-cols-2 gap-x-4 gap-y-1">
                  {due.paidDate && (
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-muted-foreground" />
                      <span className="text-[10px] text-muted-foreground">তারিখ: <span className="font-medium text-foreground">{due.paidDate}</span></span>
                    </div>
                  )}
                  {due.receiver && (
                    <div className="flex items-center gap-1">
                      <User className="h-3 w-3 text-muted-foreground" />
                      <span className="text-[10px] text-muted-foreground">গ্রহীতা: <span className="font-medium text-foreground">{due.receiver}</span></span>
                    </div>
                  )}
                  {due.receiptUrl && (
                    <div className="flex items-center gap-1">
                      <Receipt className="h-3 w-3 text-muted-foreground" />
                      <span className="text-[10px] text-primary font-medium cursor-pointer">রিসিপ্ট দেখুন</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {years.length === 0 && (
        <p className="text-xs text-muted-foreground text-center py-6">কোনো রেকর্ড নেই</p>
      )}
    </div>
  );
};

export default AnnualDuesCard;
