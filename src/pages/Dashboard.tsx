import { useMemo, useCallback } from "react";
import type { Member } from "@/lib/types";
import { Users, Wallet, TrendingUp, TrendingDown, Clock, CheckCircle2, AlertCircle, Settings, BookOpen, Download, Plus, FileText, Loader2, Shield, Phone, Mail, User, CreditCard, Edit2, LogOut, FolderOpen, Banknote, Landmark, HandCoins, Send } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getAuth, isAdmin, isAdministrator as checkAdministrator, clearAuth } from "@/lib/auth";
import { getScriptUrl, getMembers, getFinanceSummary, getMemberSummary, getMonthlyDues, getAnnualDues, getSpecialDues, getNotifications, isConfigured, getDashboardSummary, getGroups, getSpecialDueDefinitions, getPaymentRecords, getSettings, getWithdrawals, getExpenses, getInvestments, getBankTransactions } from "@/lib/googleSheets";
import { formatBDShortDate } from "@/lib/dateUtils";
import InvoiceDownload from "@/components/InvoiceDownload";
import { calculateTotalMonthlyDue } from "@/lib/duesCalculation";
import { applyWithdrawalDeduction } from "@/lib/withdrawalDeduction";
import { getTotalDuePaidAmount, getDuePaidAmount } from "@/lib/duePayments";
import { getDriveImageUrl } from "@/lib/driveImage";
import MonthlyDuesGrid from "@/components/MonthlyDuesGrid";
import AnnualDuesCard from "@/components/AnnualDuesCard";
import SpecialDuesCard from "@/components/SpecialDuesCard";
import PageHeader from "@/components/PageHeader";
import StatCard from "@/components/StatCard";
import BottomNav from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend } from "recharts";

const banglaMonths = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

const statusColors: Record<string, string> = {
  paid: "bg-success/20 text-success",
  pending: "bg-accent/20 text-accent",
  unpaid: "bg-destructive/20 text-destructive",
};

const statusLabels: Record<string, string> = {
  paid: "পরিশোধিত",
  pending: "অপেক্ষমাণ",
  unpaid: "বাকি",
};

const toSafeNumber = (value: unknown, fallback = 0) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const formatTaka = (n: number) => `৳${toSafeNumber(n).toLocaleString("bn-BD")}`;

const Dashboard = () => {
  const navigate = useNavigate();
  const user = getAuth();
  const isAdministratorUser = checkAdministrator();
  const isAdminUser = isAdmin(); // admin OR administrator
  const isAdminOnly = isAdminUser && !isAdministratorUser; // admin but NOT administrator
  const hasScriptUrl = !!getScriptUrl();
  const configured = isConfigured();

  // Admin data
  const { data: members = [] } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const { data: finance } = useQuery({
    queryKey: ["financeSummary"],
    queryFn: getFinanceSummary,
    enabled: configured && isAdminUser,
  });

  const { data: dashSummary } = useQuery({
    queryKey: ["dashboardSummary"],
    queryFn: getDashboardSummary,
    enabled: configured && isAdministratorUser,
  });

  // Fetch expenses, investments, withdrawals, bank transactions for administrator
  const { data: allExpenses = [] } = useQuery({
    queryKey: ["expenses"],
    queryFn: getExpenses,
    enabled: configured && isAdministratorUser,
  });

  const { data: allInvestments = [] } = useQuery({
    queryKey: ["investments"],
    queryFn: getInvestments,
    enabled: configured && isAdministratorUser,
  });

  const { data: allWithdrawals = [] } = useQuery({
    queryKey: ["allWithdrawals"],
    queryFn: () => getWithdrawals(),
    enabled: configured && isAdministratorUser,
  });

  const { data: allPaymentRecords = [] } = useQuery({
    queryKey: ["allPaymentRecords"],
    queryFn: () => getPaymentRecords(),
    enabled: configured && isAdministratorUser,
  });

  // Fetch all dues & groups for admin/administrator accurate calculation
  const { data: allGroups = [] } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
    enabled: configured && isAdminUser,
  });

  const { data: allMonthlyDues = [] } = useQuery({
    queryKey: ["allMonthlyDues"],
    queryFn: () => getMonthlyDues(),
    enabled: configured && isAdminUser,
  });

  const { data: allAnnualDues = [] } = useQuery({
    queryKey: ["allAnnualDues"],
    queryFn: () => getAnnualDues(),
    enabled: configured && isAdminUser,
  });

  const { data: allSpecialDues = [] } = useQuery({
    queryKey: ["allSpecialDues"],
    queryFn: () => getSpecialDues(),
    enabled: configured && isAdminUser,
  });

  const { data: allSpecialDefs = [] } = useQuery({
    queryKey: ["specialDueDefinitions"],
    queryFn: getSpecialDueDefinitions,
    enabled: configured && isAdminUser,
  });

  // Member data (for regular members only)
  const { data: summary } = useQuery({
    queryKey: ["memberSummary", user?.id],
    queryFn: () => getMemberSummary(user!.id),
    enabled: configured && !!user && !isAdminUser,
  });

  const { data: monthlyDues = [] } = useQuery({
    queryKey: ["myMonthlyDues", user?.id],
    queryFn: () => getMonthlyDues(user!.id),
    enabled: configured && !!user && !isAdminUser,
  });

  const { data: annualDues = [] } = useQuery({
    queryKey: ["myAnnualDues", user?.id],
    queryFn: () => getAnnualDues(user!.id),
    enabled: configured && !!user && !isAdminUser,
  });

  const { data: specialDues = [] } = useQuery({
    queryKey: ["mySpecialDues", user?.id],
    queryFn: () => getSpecialDues(user!.id),
    enabled: configured && !!user && !isAdminUser,
  });

  const { data: memberGroups = [] } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
    enabled: configured && !!user && !isAdminUser,
  });

  const { data: memberSpecialDefs = [] } = useQuery({
    queryKey: ["specialDueDefinitions"],
    queryFn: getSpecialDueDefinitions,
    enabled: configured && !!user && !isAdminUser,
  });

  const { data: memberPaymentRecords = [] } = useQuery({
    queryKey: ["myPaymentRecords", user?.id],
    queryFn: () => getPaymentRecords(user!.id),
    enabled: configured && !!user && !isAdminUser,
  });

  const { data: memberSettings } = useQuery({
    queryKey: ["settings"],
    queryFn: getSettings,
    enabled: configured && !!user && !isAdminUser,
  });

  const { data: memberWithdrawals = [] } = useQuery({
    queryKey: ["myWithdrawals", user?.id],
    queryFn: () => getWithdrawals(user!.id),
    enabled: configured && !!user && !isAdminUser,
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: getNotifications,
    enabled: configured,
  });

  // Use correct groups/specialDefs based on role
  const groups2 = isAdminUser ? allGroups : memberGroups;
  const specialDefs = isAdminUser ? allSpecialDefs : memberSpecialDefs;

  // Calculate accurate total dues for admin/administrator
  const calculateTotalDuesForMembers = useCallback((targetMembers: Member[]) => {
    let totalDue = 0;
    let totalPaid = 0;
    let totalExpected = 0;
    let fullyPaid = 0;
    let partialPaid = 0;
    let unpaidCount = 0;

    for (const member of targetMembers) {
      if (member.role === 'administrator') continue;
      const memberStatus = member.memberStatus || "active";
      const isInactiveOrLeave = memberStatus === "inactive" || memberStatus === "leave";
      const memberShares = toSafeNumber(member.shares, 1) || 1;
      let memberDue = 0;
      let memberPaid = 0;
      let memberExpected = 0;

      const effectiveGroup = member.memberGroup || (member.group?.includes(",") ? member.group.split(",")[0].trim() : member.group);
      const memberGroupData = allGroups.find(g => g.name === effectiveGroup);
      if (memberGroupData) {
        const parsedStartDate = new Date(memberGroupData.startDate);
        const groupStartDate = Number.isNaN(parsedStartDate.getTime()) ? new Date() : parsedStartDate;
        const totalMonthlyDueAmount = calculateTotalMonthlyDue(groupStartDate, memberGroupData.monthlyRates) * memberShares;
        const memberMonthlyDues = allMonthlyDues.filter(d => d.memberId === member.id);
        const totalMonthlyPaid = memberMonthlyDues
          .filter(d => d.status === "paid")
          .reduce((s, d) => s + toSafeNumber(d.amount), 0);
        memberDue += Math.max(0, totalMonthlyDueAmount - totalMonthlyPaid);
        memberPaid += totalMonthlyPaid;
        memberExpected += totalMonthlyDueAmount;
      }

      if (memberGroupData) {
        const parsedStartDate2 = new Date(memberGroupData.startDate);
        const groupStartDate2 = Number.isNaN(parsedStartDate2.getTime()) ? new Date() : parsedStartDate2;
        const annualRate = toSafeNumber(memberGroupData.annualDueAmount) * memberShares;
        const sm = groupStartDate2.getMonth();
        const sy = groupStartDate2.getFullYear();
        const ffy = sm === 0 ? sy : sy + 1;
        const cy = new Date().getFullYear();
        const expYears = Math.max(0, cy - ffy + 1);
        const totalAnnualExpected = annualRate * expYears;
        const memberAnnualDues = allAnnualDues.filter(d => d.memberId === member.id);
        const totalAnnualPaid = memberAnnualDues.reduce((sum, d) => {
          const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
          if (payments.length > 0) return sum + payments.reduce((s: number, p: any) => s + toSafeNumber(p.amount), 0);
          return sum + toSafeNumber(d.amount);
        }, 0);
        memberDue += Math.max(0, totalAnnualExpected - totalAnnualPaid);
        memberPaid += totalAnnualPaid;
        memberExpected += totalAnnualExpected;
      }

      const memberSpecialDues = allSpecialDues.filter(d => d.memberId === member.id);
      const totalSpecialPaid = memberSpecialDues.reduce((sum, d) => {
        const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
        if (payments.length > 0) return sum + payments.reduce((s: number, p: any) => s + toSafeNumber(p.amount), 0);
        return sum + toSafeNumber(d.amount);
      }, 0);
      const totalSpecialExpected = allSpecialDefs.reduce((sum, def) => sum + (toSafeNumber(def.amount) * memberShares), 0);
      memberDue += Math.max(0, totalSpecialExpected - totalSpecialPaid);
      memberPaid += totalSpecialPaid;
      memberExpected += totalSpecialExpected;

      if (!isInactiveOrLeave) {
        totalDue += memberDue;
        totalPaid += memberPaid;
        totalExpected += memberExpected;
      }
      if (memberDue === 0 || isInactiveOrLeave) fullyPaid++;
      else if (memberDue > 0 && (allMonthlyDues.some(d => d.memberId === member.id && d.status === "paid") || allAnnualDues.some(d => d.memberId === member.id && toSafeNumber(d.amount) > 0))) partialPaid++;
      else unpaidCount++;
    }

    return { totalDue, totalPaid, totalExpected, fullyPaid, partialPaid, unpaidCount };
  }, [allGroups, allMonthlyDues, allAnnualDues, allSpecialDues, allSpecialDefs]);

  const handleOpenSettings = useCallback(() => navigate("/settings"), [navigate]);
  const groups = useMemo(() => [...new Set(members.map((m) => m.group).filter(Boolean))], [members]);

  const assignedAdmin = useMemo(() => 
    !isAdminUser && user?.assignedAdmin
      ? members.find(m => m.id === user.assignedAdmin || m.memberId === user.assignedAdmin)
      : null,
    [isAdminUser, user, members]
  );

  // Members under this admin (for admin-only role) — admin themselves is always included as a member
  const myMembers = useMemo(() => {
    if (!isAdminOnly) return members;
    const filtered = members.filter(m => m.assignedAdmin === user?.id || m.assignedAdmin === user?.memberId);
    const adminSelf = members.find(m => m.id === user?.id || m.memberId === user?.memberId);
    if (adminSelf && !filtered.some(m => m.id === adminSelf.id)) {
      filtered.push(adminSelf);
    }
    return filtered;
  }, [isAdminOnly, members, user]);

  const adminDuesCalc = useMemo(() => 
    isAdminUser ? calculateTotalDuesForMembers(isAdminOnly ? myMembers : members.filter(m => m.role !== 'administrator')) : null,
    [isAdminUser, isAdminOnly, myMembers, members, calculateTotalDuesForMembers]
  );

  // Calculate accurate financial summary from actual fetched data (administrator only)
  const computedFinancials = useMemo(() => {
    if (!isAdministratorUser) return null;

    // আয়ের উৎস
    const monthlyCollected = allMonthlyDues.filter(d => d.status === "paid").reduce((s, d) => s + Number(d.amount || 0), 0);

    const annualCollected = allAnnualDues.reduce((sum, d) => {
      const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
      if (payments.length > 0) return sum + payments.reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
      return sum + Number(d.amount || 0);
    }, 0);

    const specialCollected = allSpecialDues.reduce((sum, d) => {
      const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
      if (payments.length > 0) return sum + payments.reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
      return sum + Number(d.amount || 0);
    }, 0);

    const investmentProfit = allInvestments
      .filter(i => i.status === "completed")
      .reduce((s, i) => s + Number(i.profitAmount || 0), 0);

    const totalAddFee = members.reduce((sum, m) => sum + (Number(m.addFee) || 0), 0);

    // ব্যয়ের খাত
    const totalExpense = allExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);

    const currentInvestmentLocked = allInvestments
      .filter(i => i.status === "active")
      .reduce((s, i) => s + Math.max(0, Number(i.amount || 0) - Number(i.totalPaid || 0)), 0);

    const investmentLoss = allInvestments
      .filter(i => i.status === "completed")
      .reduce((s, i) => s + Number(i.lossAmount || 0), 0);

    const totalWithdrawals = allWithdrawals.reduce((s, w) => s + Number(w.amount || 0), 0);

    // ব্যাংক ও ক্যাশ (from finance/dashSummary as these need bank transaction data)
    const bankBalance = finance?.bankBalance || dashSummary?.bankBalance || 0;
    const adminCash = finance?.cashInHand || dashSummary?.adminCash || 0;

    return {
      monthlyCollected, annualCollected, specialCollected, investmentProfit, totalAddFee,
      totalExpense, currentInvestmentLocked, investmentLoss, totalWithdrawals,
      bankBalance, adminCash,
    };
  }, [isAdministratorUser, allMonthlyDues, allAnnualDues, allSpecialDues, allInvestments, allExpenses, allWithdrawals, members, finance, dashSummary]);


  // Calculate unread notification count for current user
  const unreadNotificationCount = useMemo(() => notifications.filter(n => {
    if (!user) return false;
    const dismissedList = (n.dismissedBy || "").split(",").map(s => s.trim()).filter(Boolean);
    if (dismissedList.includes(user.id)) return false;
    if (n.target === "all") { /* ok */ }
    else if (n.target === "administrators" && user.role !== "administrator") return false;
    else if (n.target === "admins" && user.role !== "admin" && user.role !== "administrator") return false;
    else if (n.target === "members" && user.role !== "member") return false;
    else if (!["all", "administrators", "admins", "members"].includes(n.target)) {
      if (n.target !== user.id && n.target !== user.memberId) return false;
    }
    const readList = (n.readBy || "").split(",").map(s => s.trim()).filter(Boolean);
    return !readList.includes(user.id);
  }).length, [notifications, user]);

  const displayMembers = useMemo(() => isAdminOnly ? myMembers : members.filter(m => m.role !== 'administrator'), [isAdminOnly, myMembers, members]);

  if (!isAdminUser) {
    const memberShares = toSafeNumber((user as any)?.shares, 1) || 1;
    const userGroup = groups2.find(g => g.name === (user?.memberGroup || (user?.group?.includes(",") ? user.group.split(",")[0].trim() : user?.group)));
    const parsedGroupStartDate = userGroup ? new Date(userGroup.startDate) : new Date();
    const groupStartDate = Number.isNaN(parsedGroupStartDate.getTime()) ? new Date() : parsedGroupStartDate;
    
    // Calculate totals from actual dues data
    const totalMonthlyPaid = monthlyDues
      .filter(d => d.status === "paid")
      .reduce((s, d) => s + toSafeNumber(d.amount), 0);
    const totalAnnualPaid = annualDues.reduce((sum, d) => {
      const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
      if (payments.length > 0) {
        return sum + payments.reduce((s: number, p: any) => s + toSafeNumber(p.amount), 0);
      }
      return sum + toSafeNumber(d.amount);
    }, 0);
    const totalSpecialPaid = specialDues.reduce((sum, d) => {
      const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
      if (payments.length > 0) {
        return sum + payments.reduce((s: number, p: any) => s + toSafeNumber(p.amount), 0);
      }
      return sum + toSafeNumber(d.amount);
    }, 0);
    
    // Apply withdrawal deduction: মাসিক → এককালীন → বিশেষ
    const totalWithdrawn = memberWithdrawals.reduce((sum, w) => sum + toSafeNumber(w.amount), 0);
    const deduction = applyWithdrawalDeduction(totalMonthlyPaid, totalAnnualPaid, totalSpecialPaid, totalWithdrawn);
    const grandTotalPaid = deduction.effectiveMonthlyPaid + deduction.effectiveAnnualPaid + deduction.effectiveSpecialPaid;
    
    // Calculate total dues remaining (using effective paid after withdrawal)
    const totalMonthlyDueAmount = userGroup ? calculateTotalMonthlyDue(groupStartDate, userGroup.monthlyRates) * memberShares : 0;
    const monthlyDueRemaining = Math.max(0, totalMonthlyDueAmount - deduction.effectiveMonthlyPaid);
    // Annual: use group annualDueAmount × shares × expected years
    const annualRate = toSafeNumber(userGroup?.annualDueAmount) * memberShares;
    const startMonth2 = groupStartDate.getMonth();
    const startYear2 = groupStartDate.getFullYear();
    const firstFullYear = startMonth2 === 0 ? startYear2 : startYear2 + 1;
    const currentYear = new Date().getFullYear();
    const expectedAnnualYears = Math.max(0, currentYear - firstFullYear + 1);
    const totalAnnualExpected = annualRate * expectedAnnualYears;
    const annualDueRemaining = Math.max(0, totalAnnualExpected - deduction.effectiveAnnualPaid);
    // Special: use definitions × shares
    const totalSpecialExpected = specialDefs.reduce((sum, def) => sum + (toSafeNumber(def.amount) * memberShares), 0);
    const specialDueRemaining = Math.max(0, totalSpecialExpected - deduction.effectiveSpecialPaid);
    const grandTotalDue = monthlyDueRemaining + annualDueRemaining + specialDueRemaining;
    
    const samitiCode = localStorage.getItem("samiti_code") || "";

    return (
      <div className="min-h-screen bg-background pb-24">
        <PageHeader
          title={`স্বাগতম, ${user?.name || "সদস্য"}`}
          subtitle="আপনার সমিতি হিসাব"
          showNotification
          notificationCount={unreadNotificationCount}
        />

        <div className="mx-auto max-w-lg px-4 -mt-3">
          {/* Profile Card */}
          <div className="rounded-2xl bg-card p-5 shadow-lg border border-border/50 animate-fade-in mb-4">
            <div className="flex items-center gap-4">
              {user?.photo ? (
                <img src={getDriveImageUrl(user.photo)} alt={user.name} className="h-16 w-16 rounded-2xl object-cover border-2 border-primary/20" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl gradient-primary text-xl font-bold text-primary-foreground">
                  {user?.avatar || user?.name?.charAt(0) || "?"}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h2 className="text-lg font-bold text-foreground truncate">{user?.name}</h2>
                <div className="flex items-center gap-2 mt-1">
                  {user?.memberId && (
                    <Badge variant="outline" className="text-[10px] font-mono">#{user.memberId}</Badge>
                  )}
                  <Badge className="text-[10px]">
                    {(user as any)?.designation && (user as any).designation !== "সাধারণ সদস্য" ? (user as any).designation : (user?.group || "—")}
                  </Badge>
                  {((user as any)?.shares || 1) > 1 && (
                    <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary">{(user as any).shares} শেয়ার</Badge>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-1.5 text-xs text-muted-foreground">
                  <Phone className="h-3 w-3" />
                  <span>{user?.phone}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Summary Stats */}
          <div className="grid grid-cols-2 gap-3 mb-4 animate-fade-in">
            <div className="rounded-xl bg-success/10 border border-success/20 p-4 text-center">
              <p className="text-2xl font-bold text-success">{formatTaka(grandTotalPaid)}</p>
              <p className="text-xs text-muted-foreground mt-1">সর্বমোট জমা</p>
            </div>
            <div className="rounded-xl bg-destructive/10 border border-destructive/20 p-4 text-center">
              <p className="text-2xl font-bold text-destructive">{grandTotalDue > 0 ? formatTaka(grandTotalDue) : "নেই"}</p>
              <p className="text-xs text-muted-foreground mt-1">সর্বমোট বকেয়া</p>
            </div>
          </div>

          {/* Breakdown Stats */}
          <div className="grid grid-cols-3 gap-2 mb-4 animate-fade-in">
            <div className="rounded-xl bg-card border border-border/50 p-3 text-center">
              <p className="text-sm font-bold text-foreground">{formatTaka(deduction.effectiveMonthlyPaid)}</p>
              <p className="text-[9px] text-muted-foreground">মাসিক জমা</p>
            </div>
            <div className="rounded-xl bg-card border border-border/50 p-3 text-center">
              <p className="text-sm font-bold text-foreground">{formatTaka(deduction.effectiveAnnualPaid)}</p>
              <p className="text-[9px] text-muted-foreground">এককালীন জমা</p>
            </div>
            <div className="rounded-xl bg-card border border-border/50 p-3 text-center">
              <p className="text-sm font-bold text-foreground">{formatTaka(deduction.effectiveSpecialPaid)}</p>
              <p className="text-[9px] text-muted-foreground">বিশেষ চাঁদা</p>
            </div>
          </div>

          {/* Monthly Dues Grid */}
          <div className="animate-fade-in mb-3">
              <MonthlyDuesGrid
               monthlyDues={monthlyDues}
               memberGroup={user?.memberGroup || (user?.group?.includes(",") ? user.group.split(",")[0].trim() : user?.group) || ""}
               groups={groups2}
              isAdmin={false}
              memberShares={user?.shares || 1}
            />
          </div>

          {/* Annual Dues */}
          <div className="animate-fade-in mb-3">
             <AnnualDuesCard
               annualDues={annualDues}
               memberGroup={user?.memberGroup || (user?.group?.includes(",") ? user.group.split(",")[0].trim() : user?.group) || ""}
               groups={groups2}
              isAdmin={false}
              memberId={user?.id || ""}
              memberShares={memberShares}
            />
          </div>

          {/* Special Dues */}
          <div className="animate-fade-in mb-3">
            <SpecialDuesCard
              specialDues={specialDues}
              definitions={specialDefs}
              isAdmin={false}
              memberId={user?.id || ""}
              memberShares={memberShares}
            />
          </div>

          {/* Receipts / Invoice Download */}
          {memberPaymentRecords.length > 0 && (
            <div className="animate-fade-in mb-3">
              <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
                <div className="p-3 border-b border-border/50">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    পেমেন্ট রেকর্ড ({memberPaymentRecords.length})
                  </h3>
                </div>
                <div className="divide-y divide-border/30">
                  {[...memberPaymentRecords].sort((a, b) => (b.paidDate || b.createdAt || "").localeCompare(a.paidDate || a.createdAt || "")).map((pr) => {
                    const specialAmounts = typeof pr.specialAmounts === "string" ? (() => { try { return JSON.parse(pr.specialAmounts); } catch { return {}; } })() : (pr.specialAmounts || {});
                    return (
                      <div key={pr.id} className="px-4 py-3">
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-foreground">রিসিপ্ট #{pr.receiptNumber || "—"}</p>
                            <p className="text-[11px] text-muted-foreground">{formatBDShortDate(pr.paidDate)} • গ্রহীতা: {pr.receiver || "—"}</p>
                          </div>
                          <p className="text-sm font-bold text-success">৳{Number(pr.grandTotal || 0).toLocaleString("bn-BD")}</p>
                        </div>
                        <div className="space-y-1 rounded-lg bg-secondary/30 p-2.5">
                          {Number(pr.monthlyAmount || 0) > 0 && (
                            <div className="flex justify-between text-[11px]">
                              <span className="text-muted-foreground">মাসিক: {pr.monthFrom} → {pr.monthTo} ({pr.monthCount} মাস)</span>
                              <span className="font-medium text-foreground">৳{Number(pr.monthlyAmount).toLocaleString("bn-BD")}</span>
                            </div>
                          )}
                          {Number(pr.annualAmount || 0) > 0 && (
                            <div className="flex justify-between text-[11px]">
                              <span className="text-muted-foreground">বাৎসরিক এককালীন</span>
                              <span className="font-medium text-foreground">৳{Number(pr.annualAmount).toLocaleString("bn-BD")}</span>
                            </div>
                          )}
                          {Object.entries(specialAmounts).map(([title, amt]) => (
                            <div key={title} className="flex justify-between text-[11px]">
                              <span className="text-muted-foreground">{title}</span>
                              <span className="font-medium text-foreground">৳{Number(amt || 0).toLocaleString("bn-BD")}</span>
                            </div>
                          ))}
                        </div>
                        <div className="mt-2">
                          <InvoiceDownload
                            record={pr}
                            orgName={memberSettings?.orgName || ""}
                            samitiCode={samitiCode}
                            memberName={user?.name}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Group Info */}
          <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in mb-3">
            <h3 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              আপনার দল
            </h3>
            <div className="rounded-lg bg-primary/10 px-4 py-3 text-center">
              <p className="text-base font-bold text-primary">{user?.memberGroup || (user?.group?.includes(",") ? user.group.split(",")[0].trim() : user?.group) || "নির্ধারিত হয়নি"}</p>
            </div>
          </div>

          {/* Assigned Admin Info */}
          {assignedAdmin && (
            <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in mb-3">
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <Shield className="h-4 w-4 text-warning" />
                আপনার অ্যাডমিন
              </h3>
              <div className="flex items-center gap-3 rounded-lg bg-secondary/30 px-3 py-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-warning/10 text-sm font-bold text-warning">
                  {assignedAdmin.avatar || assignedAdmin.name?.charAt(0)}
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">{assignedAdmin.name}</p>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                    <Phone className="h-3 w-3" />
                    <span>{assignedAdmin.phone}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
        <BottomNav />
      </div>
    );
  }

  // ====== ADMIN/ADMINISTRATOR DASHBOARD ======

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader
        title={isAdminOnly ? `অ্যাডমিন প্যানেল` : "সমিতি ড্যাশবোর্ড"}
        subtitle={isAdminOnly ? `স্বাগতম, ${user?.name}` : "Gudighata Friends Development Organization (GFDO)"}
        showNotification
        notificationCount={unreadNotificationCount}
      />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Google Sheets Setup Guide (Administrator Only) */}
        {isAdministratorUser && (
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
        <div className="mb-5 grid grid-cols-3 gap-3 animate-fade-in">
          <button onClick={() => navigate("/members")} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 mb-2">
              <Users className="h-5 w-5 text-primary" />
            </div>
            <p className="text-xs font-semibold text-foreground">সদস্য ব্যবস্থাপনা</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{configured ? `${displayMembers.length} জন সদস্য` : "সদস্য যোগ করুন"}</p>
          </button>
          <button onClick={() => navigate("/payment-requests")} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 mb-2">
              <Send className="h-5 w-5 text-accent" />
            </div>
            <p className="text-xs font-semibold text-foreground">পেমেন্ট রিকোয়েস্ট</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">সদস্যদের অনুরোধ</p>
          </button>
          <button onClick={() => navigate("/finances")} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success/10 mb-2">
              <Wallet className="h-5 w-5 text-success" />
            </div>
            <p className="text-xs font-semibold text-foreground">আর্থিক হিসাব</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{isAdminOnly ? "আমার হিসাব" : "সমিতির অর্থ দেখুন"}</p>
          </button>
          <button onClick={() => navigate("/reports")} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 mb-2">
              <Download className="h-5 w-5 text-primary" />
            </div>
            <p className="text-xs font-semibold text-foreground">রিপোর্ট ডাউনলোড</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">PDF রিপোর্ট</p>
          </button>
          {/* Administrator-only tools */}
          {isAdministratorUser && (
            <>
              <button onClick={() => navigate("/admin-management")} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning/10 mb-2">
                  <Shield className="h-5 w-5 text-warning" />
                </div>
                <p className="text-xs font-semibold text-foreground">অ্যাডমিন ব্যবস্থাপনা</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">অ্যাডমিন নিয়ন্ত্রণ</p>
              </button>
              <button onClick={() => navigate("/group-management")} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-info/10 mb-2">
                  <FolderOpen className="h-5 w-5 text-info" />
                </div>
                <p className="text-xs font-semibold text-foreground">দল ব্যবস্থাপনা</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">দল/সেকশন পরিচালনা</p>
              </button>
              <button onClick={() => navigate("/special-dues-management")} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 mb-2">
                  <Banknote className="h-5 w-5 text-accent" />
                </div>
                <p className="text-xs font-semibold text-foreground">বিশেষ চাঁদা</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">বিশেষ এককালীন চাঁদা</p>
              </button>
              <button onClick={() => navigate("/settings")} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 mb-2">
                  <Settings className="h-5 w-5 text-accent" />
                </div>
                <p className="text-xs font-semibold text-foreground">সেটিংস</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">সিস্টেম কনফিগারেশন</p>
              </button>
              <button onClick={() => navigate("/sms-settings")} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/50 transition-all">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-info/10 mb-2">
                  <Mail className="h-5 w-5 text-info" />
                </div>
                <p className="text-xs font-semibold text-foreground">এসএমএস সেটিংস</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">SMS API ও রুলস</p>
              </button>
            </>
          )}
        </div>

        {/* Invoice-style Financial Summary - Administrator */}
        {isAdministratorUser && (
          <div className="mb-5 animate-fade-in">
            {/* Members Count Header */}
            <div className="grid grid-cols-2 gap-3 mb-3">
              <StatCard icon={Users} label="মোট সদস্য" value={dashSummary ? `${dashSummary.totalMembers}` : configured ? `${members.filter(m => m.role !== 'administrator').length}` : "—"} variant="primary" />
              <StatCard icon={Users} label="একটিভ সদস্য" value={configured ? `${members.filter(m => m.role !== 'administrator' && (m.memberStatus || 'active') === 'active').length}` : "—"} variant="info" />
            </div>

            {/* Invoice-style card */}
            <div className="rounded-2xl bg-card shadow-lg border border-border/50 overflow-hidden">
              {/* আয়ের উৎস (Income Sources) */}
              <div className="border-b border-border/50">
                <div className="px-4 py-2.5 bg-success/10 border-b border-success/20">
                  <h3 className="text-xs font-bold text-success flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5" />
                    আয়ের উৎস
                  </h3>
                </div>
                <div className="divide-y divide-border/30">
                  {(() => {
                    const totalAddFee = computedFinancials?.totalAddFee || dashSummary?.totalAddFee || members.reduce((sum, m) => sum + (Number(m.addFee) || 0), 0);
                    const monthlyCol = computedFinancials?.monthlyCollected || dashSummary?.monthlyCollected || 0;
                    const annualCol = computedFinancials?.annualCollected || dashSummary?.annualCollected || 0;
                    const specialCol = computedFinancials?.specialCollected || dashSummary?.specialCollected || 0;
                    const profitAmount = computedFinancials?.investmentProfit || dashSummary?.investmentProfit || 0;
                    const totalIncome = monthlyCol + annualCol + specialCol + profitAmount + totalAddFee;
                    return (
                      <>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="text-xs text-muted-foreground">মাসিক চাঁদা</span>
                          <span className="text-xs font-bold text-foreground">{formatTaka(monthlyCol)}</span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="text-xs text-muted-foreground">এককালীন চাঁদা</span>
                          <span className="text-xs font-bold text-foreground">{formatTaka(annualCol)}</span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="text-xs text-muted-foreground">বিশেষ চাঁদা</span>
                          <span className="text-xs font-bold text-foreground">{formatTaka(specialCol)}</span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="text-xs text-muted-foreground">বিনিয়োগ লাভ</span>
                          <span className="text-xs font-bold text-foreground">{formatTaka(profitAmount)}</span>
                        </div>
                        {totalAddFee > 0 && (
                          <div className="flex items-center justify-between px-4 py-2.5">
                            <span className="text-xs text-muted-foreground">সদস্য অ্যাড ফি</span>
                            <span className="text-xs font-bold text-foreground">{formatTaka(totalAddFee)}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between px-4 py-2.5 bg-success/5">
                          <span className="text-xs font-bold text-success">মোট আয়</span>
                          <span className="text-xs font-bold text-success">{formatTaka(totalIncome)}</span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* ব্যয়ের খাত (Expense Sources) */}
              <div className="border-b border-border/50">
                <div className="px-4 py-2.5 bg-destructive/10 border-b border-destructive/20">
                  <h3 className="text-xs font-bold text-destructive flex items-center gap-2">
                    <TrendingDown className="h-3.5 w-3.5" />
                    ব্যয়ের খাত
                  </h3>
                </div>
                <div className="divide-y divide-border/30">
                  {(() => {
                    const expenseAmt = computedFinancials?.totalExpense ?? (dashSummary?.totalExpense || 0);
                    const lockedAmt = computedFinancials?.currentInvestmentLocked ?? (dashSummary?.currentInvestmentLocked || 0);
                    const lossAmt = computedFinancials?.investmentLoss ?? (dashSummary?.investmentLoss || 0);
                    const withdrawAmt = computedFinancials?.totalWithdrawals ?? (dashSummary?.totalWithdrawals || 0);
                    const totalExpenseAll = expenseAmt + lockedAmt + lossAmt + withdrawAmt;
                    return (
                      <>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="text-xs text-muted-foreground">সাধারণ ব্যয়</span>
                          <span className="text-xs font-bold text-foreground">{formatTaka(expenseAmt)}</span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="text-xs text-muted-foreground">বিনিয়োগে আটকে আছে</span>
                          <span className="text-xs font-bold text-foreground">{formatTaka(lockedAmt)}</span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="text-xs text-muted-foreground">বিনিয়োগ ক্ষতি</span>
                          <span className="text-xs font-bold text-foreground">{formatTaka(lossAmt)}</span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="text-xs text-muted-foreground">সদস্য উত্তোলন</span>
                          <span className="text-xs font-bold text-foreground">{formatTaka(withdrawAmt)}</span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5 bg-destructive/5">
                          <span className="text-xs font-bold text-destructive">মোট ব্যয়</span>
                          <span className="text-xs font-bold text-destructive">{formatTaka(totalExpenseAll)}</span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* মোট হিসাব (Net Summary) */}
              <div>
                <div className="px-4 py-2.5 bg-primary/10 border-b border-primary/20">
                  <h3 className="text-xs font-bold text-primary flex items-center gap-2">
                    <Wallet className="h-3.5 w-3.5" />
                    মোট হিসাব
                  </h3>
                </div>
                <div className="divide-y divide-border/30">
                  {(() => {
                    const bankBal = computedFinancials?.bankBalance ?? (dashSummary?.bankBalance || 0);
                    const adminCashVal = computedFinancials?.adminCash ?? (dashSummary?.adminCash || 0);
                    return (
                      <>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="text-xs text-muted-foreground">ব্যাংকে আছে</span>
                          <span className="text-xs font-bold text-info">{formatTaka(bankBal)}</span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="text-xs text-muted-foreground">অ্যাডমিনদের হাতে</span>
                          <span className="text-xs font-bold text-accent">{formatTaka(adminCashVal)}</span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="text-xs text-muted-foreground">মোট বকেয়া</span>
                          <span className="text-xs font-bold text-destructive">{adminDuesCalc ? formatTaka(adminDuesCalc.totalDue) : "—"}</span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-3 bg-primary/5">
                          <span className="text-sm font-bold text-primary">নিট ব্যালেন্স</span>
                          <span className="text-sm font-bold text-primary">{formatTaka(bankBal + adminCashVal)}</span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Admin-only: show own member count & summary */}
        {isAdminOnly && (
          <div className="grid grid-cols-2 gap-3 mb-5 animate-fade-in">
            <StatCard icon={Users} label="আমার সদস্য" value={`${myMembers.length}`} variant="primary" />
            <StatCard icon={AlertCircle} label="মোট বকেয়া" value={adminDuesCalc ? `৳${adminDuesCalc.totalDue.toLocaleString("bn-BD")}` : "—"} variant="default" subtext="আমার সদস্যদের (আমাসহ)" />
          </div>
        )}

        {/* Admin Payment Summary Chart */}
        {isAdminOnly && adminDuesCalc && adminDuesCalc.totalExpected > 0 && (
          <div className="mb-5 rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
            <h3 className="mb-3 text-sm font-semibold text-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              পেমেন্ট সামারি
            </h3>
            {/* Payment Rate Progress */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs text-muted-foreground">পরিশোধের হার</span>
                <span className="text-sm font-bold text-primary">
                  {Math.round((adminDuesCalc.totalPaid / adminDuesCalc.totalExpected) * 100)}%
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${Math.min(100, (adminDuesCalc.totalPaid / adminDuesCalc.totalExpected) * 100)}%` }}
                />
              </div>
            </div>
            {/* Paid vs Due bars */}
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <div className="h-2.5 w-2.5 rounded-full bg-success" />
                    মোট পরিশোধিত
                  </span>
                  <span className="text-xs font-bold text-success">{formatTaka(adminDuesCalc.totalPaid)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-success transition-all" style={{ width: `${Math.min(100, (adminDuesCalc.totalPaid / adminDuesCalc.totalExpected) * 100)}%` }} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <div className="h-2.5 w-2.5 rounded-full bg-destructive" />
                    মোট বকেয়া
                  </span>
                  <span className="text-xs font-bold text-destructive">{formatTaka(adminDuesCalc.totalDue)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-destructive transition-all" style={{ width: `${Math.min(100, (adminDuesCalc.totalDue / adminDuesCalc.totalExpected) * 100)}%` }} />
                </div>
              </div>
            </div>
            {/* Member payment status */}
            <div className="mt-4 pt-3 border-t border-border/50 grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-lg font-bold text-success">{adminDuesCalc.fullyPaid}</p>
                <p className="text-[9px] text-muted-foreground">সম্পূর্ণ পরিশোধিত</p>
              </div>
              <div>
                <p className="text-lg font-bold text-accent">{adminDuesCalc.partialPaid}</p>
                <p className="text-[9px] text-muted-foreground">আংশিক পরিশোধিত</p>
              </div>
              <div>
                <p className="text-lg font-bold text-destructive">{adminDuesCalc.unpaidCount}</p>
                <p className="text-[9px] text-muted-foreground">বকেয়া আছে</p>
              </div>
            </div>
          </div>
        )}

        {isAdministratorUser && adminDuesCalc && (adminDuesCalc.fullyPaid > 0 || adminDuesCalc.partialPaid > 0 || adminDuesCalc.unpaidCount > 0) && (
          <div className="mb-5 rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
            <h3 className="mb-3 text-sm font-semibold text-foreground">সদস্যদের পেমেন্ট অবস্থা</h3>
            <div className="flex items-center gap-4">
              <div className="w-40 h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: "সম্পূর্ণ পরিশোধিত", value: adminDuesCalc.fullyPaid },
                        { name: "আংশিক পরিশোধিত", value: adminDuesCalc.partialPaid },
                        { name: "বকেয়া আছে", value: adminDuesCalc.unpaidCount },
                      ].filter(d => d.value > 0)}
                      cx="50%"
                      cy="50%"
                      innerRadius={30}
                      outerRadius={60}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      <Cell fill="hsl(var(--success))" />
                      <Cell fill="hsl(var(--accent))" />
                      <Cell fill="hsl(var(--destructive))" />
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-full bg-success" />
                  <span className="text-xs text-muted-foreground">সম্পূর্ণ পরিশোধিত</span>
                  <span className="ml-auto text-xs font-bold text-foreground">{adminDuesCalc.fullyPaid} জন</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-full bg-accent" />
                  <span className="text-xs text-muted-foreground">আংশিক পরিশোধিত</span>
                  <span className="ml-auto text-xs font-bold text-foreground">{adminDuesCalc.partialPaid} জন</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-full bg-destructive" />
                  <span className="text-xs text-muted-foreground">বকেয়া আছে</span>
                  <span className="ml-auto text-xs font-bold text-foreground">{adminDuesCalc.unpaidCount} জন</span>
                </div>
                {(() => {
                  const total = adminDuesCalc.fullyPaid + adminDuesCalc.partialPaid + adminDuesCalc.unpaidCount;
                  return total > 0 ? (
                    <div className="pt-1 border-t border-border/50">
                      <p className="text-[10px] text-muted-foreground">
                        পরিশোধের হার: <span className="font-bold text-success">{Math.round((adminDuesCalc.fullyPaid / total) * 100)}%</span>
                      </p>
                    </div>
                  ) : null;
                })()}
              </div>
            </div>
          </div>
        )}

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
