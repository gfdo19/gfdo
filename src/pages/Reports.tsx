import { useState } from "react";
import { sortMembers } from "@/lib/memberSort";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  FileText, Download, Loader2, ArrowLeft, Landmark, Wallet,
  Users, TrendingDown, HandCoins, BarChart3, User, UserMinus, UserX
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAuth, isAdmin, isAdministrator } from "@/lib/auth";
import {
  isConfigured, getFinanceSummary, getPaymentRecords, getBankTransactions,
  getExpenses, getInvestments, getMembers, getMemberSummary, getSettings,
  getWithdrawals
} from "@/lib/googleSheets";
import {
  generateFinanceSummaryHTML, generateReceiptListHTML, generateBankStatementHTML,
  generateExpenseListHTML, generateInvestmentListHTML, generateMemberListHTML,
  generateMemberSummaryHTML, generateWithdrawalListHTML, printHTML
} from "@/lib/invoiceGenerator";
import BottomNav from "@/components/BottomNav";
import PageHeader from "@/components/PageHeader";

interface ReportOption {
  id: string;
  label: string;
  description: string;
  icon: React.ElementType;
  roles: ("administrator" | "admin" | "member")[];
}

const reportOptions: ReportOption[] = [
  { id: "finance", label: "সমিতির মোট হিসাব", description: "আয়, ব্যয়, ব্যালেন্স, ইনভেস্টমেন্ট সামারি", icon: BarChart3, roles: ["administrator"] },
  { id: "receipts", label: "রিসিপ্ট তালিকা", description: "রিসিপ্ট নম্বর অনুযায়ী সব জমার তালিকা", icon: FileText, roles: ["administrator", "admin"] },
  { id: "bank", label: "ব্যাংক স্টেটমেন্ট", description: "সব ব্যাংক লেনদেনের তালিকা", icon: Landmark, roles: ["administrator"] },
  { id: "expenses", label: "খরচের তালিকা", description: "সব খরচের বিবরণ ও পরিমাণ", icon: TrendingDown, roles: ["administrator", "admin"] },
  { id: "investments", label: "বিনিয়োগ তালিকা", description: "সব বিনিয়োগের বিবরণ ও আদায়", icon: HandCoins, roles: ["administrator"] },
  { id: "members", label: "সদস্যদের তালিকা", description: "সব সদস্যের নাম, কোড, ফোন, দল", icon: Users, roles: ["administrator", "admin"] },
  { id: "withdrawal-inactive", label: "ইনঅ্যাক্টিভ সদস্য উত্তোলন", description: "ইনঅ্যাক্টিভ সদস্যদের উত্তোলিত টাকার তালিকা", icon: UserMinus, roles: ["administrator", "admin"] },
  { id: "withdrawal-leave", label: "লিভ সদস্য উত্তোলন", description: "লিভ মেম্বারদের উত্তোলিত টাকার তালিকা", icon: UserX, roles: ["administrator", "admin"] },
  { id: "my-summary", label: "আমার পেমেন্ট সামারি", description: "নিজের জমা ও বকেয়ার সামারি", icon: User, roles: ["administrator", "admin", "member"] },
];

const Reports = () => {
  const navigate = useNavigate();
  const user = getAuth();
  const isAdminUser = isAdmin();
  const isAdministratorUser = isAdministrator();
  const configured = isConfigured();
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const userRole: "administrator" | "admin" | "member" = isAdministratorUser ? "administrator" : isAdminUser ? "admin" : "member";

  const availableReports = reportOptions.filter(r => r.roles.includes(userRole));

  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: getSettings, enabled: configured });
  const samitiCode = localStorage.getItem("samiti_code") || "";
  const orgName = settings?.orgName || "";

  const handleDownload = async (reportId: string) => {
    if (!configured || !user) return;
    setLoadingId(reportId);

    try {
      let html = "";

      switch (reportId) {
        case "finance": {
          const [data, allPayments, expenses, investments, members, withdrawals] = await Promise.all([
            getFinanceSummary(),
            getPaymentRecords(),
            getExpenses(),
            getInvestments(),
            getMembers(),
            getWithdrawals(),
          ]);

          // আয়ের উৎস ব্রেকডাউন
          const monthlyIncome = allPayments.reduce((s, r) => s + Number(r.monthlyAmount || 0), 0);
          const annualIncome = allPayments.reduce((s, r) => s + Number(r.annualAmount || 0), 0);
          const specialIncome = allPayments.reduce((s, r) => {
            const sp = typeof r.specialAmounts === "string" ? (() => { try { return JSON.parse(r.specialAmounts); } catch { return {}; } })() : (r.specialAmounts || {});
            return s + Object.values(sp).reduce<number>((a, v) => a + Number(v || 0), 0);
          }, 0);

          // বিনিয়োগ থেকে লাভ (completed investments only)
          const investmentProfit = investments
            .filter(i => i.status === "completed")
            .reduce((s, i) => s + Number(i.profitAmount || 0), 0);

          // সদস্য অ্যাড ফি
          const addFeeIncome = members.reduce((s, m) => s + Number(m.addFee || 0), 0);

          // ব্যয়ের খাত
          const totalExpenseAmount = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
          const investmentLoss = investments
            .filter(i => i.status === "completed")
            .reduce((s, i) => s + Number(i.lossAmount || 0), 0);

          // চলমান বিনিয়োগে আটকে থাকা অর্থ (invested - collected for active investments)
          const activeInvestmentOutstanding = investments
            .filter(i => i.status === "active")
            .reduce((s, i) => s + Math.max(0, Number(i.amount || 0) - Number(i.totalPaid || 0)), 0);

          // সদস্য উত্তোলন
          const totalWithdrawals = withdrawals.reduce((s, w) => s + Number(w.amount || 0), 0);

          html = generateFinanceSummaryHTML({
            monthlyIncome, annualIncome, specialIncome, investmentProfit, addFeeIncome,
            totalExpenseAmount, investmentLoss, activeInvestmentOutstanding, totalWithdrawals,
            bankBalance: data.bankBalance, cashInHand: data.cashInHand,
          }, orgName, samitiCode);
          break;
        }
        case "receipts": {
          const [records, allMembersForReceipt] = await Promise.all([getPaymentRecords(), getMembers()]);
          let filteredRecords = records;
          let filteredMembers = allMembersForReceipt;
          // Admin: filter to own collections only
          if (userRole === "admin") {
            filteredRecords = records.filter(r => r.receiver === user.name);
            filteredMembers = allMembersForReceipt.filter(m => m.assignedAdmin === user.id);
          }
          html = generateReceiptListHTML(filteredRecords, orgName, samitiCode, filteredMembers);
          break;
        }
        case "bank": {
          const txns = await getBankTransactions();
          html = generateBankStatementHTML(txns, orgName, samitiCode);
          break;
        }
        case "expenses": {
          let expenses = await getExpenses();
          if (userRole === "admin") {
            expenses = expenses.filter(e => e.approvedBy === user.name);
          }
          html = generateExpenseListHTML(expenses, orgName, samitiCode);
          break;
        }
        case "investments": {
          const investments = await getInvestments();
          html = generateInvestmentListHTML(investments, orgName, samitiCode);
          break;
        }
        case "members": {
          let members = await getMembers();
          if (userRole === "admin") {
            members = members.filter(m => m.assignedAdmin === user.id);
          }
          html = generateMemberListHTML(sortMembers(members), orgName, samitiCode);
          break;
        }
        case "withdrawal-inactive": {
          const [allMembers, allWithdrawals] = await Promise.all([getMembers(), getWithdrawals()]);
          const inactiveIds = new Set(allMembers.filter(m => m.memberStatus === "inactive").map(m => m.id));
          let filteredWithdrawals = allWithdrawals.filter(w => inactiveIds.has(w.memberId));
          if (userRole === "admin") {
            const myMemberIds = new Set(allMembers.filter(m => m.assignedAdmin === user.id).map(m => m.id));
            filteredWithdrawals = filteredWithdrawals.filter(w => myMemberIds.has(w.memberId));
          }
          const memberMap = new Map(allMembers.map(m => [m.id, m]));
          html = generateWithdrawalListHTML(filteredWithdrawals, memberMap, "ইনঅ্যাক্টিভ সদস্য উত্তোলন তালিকা", orgName, samitiCode);
          break;
        }
        case "withdrawal-leave": {
          const [allMembers, allWithdrawals] = await Promise.all([getMembers(), getWithdrawals()]);
          const leaveIds = new Set(allMembers.filter(m => m.memberStatus === "leave").map(m => m.id));
          let filteredWithdrawals = allWithdrawals.filter(w => leaveIds.has(w.memberId));
          if (userRole === "admin") {
            const myMemberIds = new Set(allMembers.filter(m => m.assignedAdmin === user.id).map(m => m.id));
            filteredWithdrawals = filteredWithdrawals.filter(w => myMemberIds.has(w.memberId));
          }
          const memberMap = new Map(allMembers.map(m => [m.id, m]));
          html = generateWithdrawalListHTML(filteredWithdrawals, memberMap, "লিভ সদস্য উত্তোলন তালিকা", orgName, samitiCode);
          break;
        }
        case "my-summary": {
          const [records, summary] = await Promise.all([
            getPaymentRecords(user.id),
            getMemberSummary(user.id),
          ]);
          html = generateMemberSummaryHTML(user, records, summary, orgName, samitiCode);
          break;
        }
      }

      if (html) printHTML(html);
    } catch (err) {
      console.error("Report generation failed:", err);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background pb-20">
      <PageHeader title="রিপোর্ট ডাউনলোড" />

      <div className="px-4 py-3">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="mb-3 -ml-2 text-muted-foreground">
          <ArrowLeft className="h-4 w-4 mr-1" /> ফিরে যান
        </Button>

        <p className="text-xs text-muted-foreground mb-4">
          আপনার প্রয়োজনীয় রিপোর্ট সিলেক্ট করুন। ডাউনলোড বাটনে ক্লিক করলে PDF হিসেবে সেভ করতে পারবেন।
        </p>

        <div className="space-y-3">
          {availableReports.map((report) => {
            const Icon = report.icon;
            const isLoading = loadingId === report.id;
            return (
              <div
                key={report.id}
                className="flex items-center justify-between rounded-xl bg-card border border-border/50 shadow-sm p-4"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="flex-shrink-0 rounded-lg bg-primary/10 p-2.5">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{report.label}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{report.description}</p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleDownload(report.id)}
                  disabled={isLoading || !configured}
                  className="flex-shrink-0 ml-2"
                >
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                </Button>
              </div>
            );
          })}
        </div>

        {!configured && (
          <p className="text-xs text-destructive text-center mt-6">
            সমিতি কনফিগার করা হয়নি। প্রথমে লগইন করুন।
          </p>
        )}
      </div>

      <BottomNav />
    </div>
  );
};

export default Reports;
