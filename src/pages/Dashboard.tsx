import type { Member } from "@/lib/types";
import { Users, Wallet, TrendingUp, TrendingDown, Clock, CheckCircle2, AlertCircle, Settings, BookOpen, Download, Plus, FileText, Loader2, Shield, Phone, Mail, User, CreditCard, Edit2, LogOut, FolderOpen, Banknote, Landmark, HandCoins, Send } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getAuth, isAdmin, isAdministrator as checkAdministrator, clearAuth } from "@/lib/auth";
import { getScriptUrl, getMembers, getFinanceSummary, getMemberSummary, getMonthlyDues, getAnnualDues, getSpecialDues, getNotifications, isConfigured, getDashboardSummary, getGroups, getSpecialDueDefinitions, getPaymentRecords, getSettings } from "@/lib/googleSheets";
import { formatBDShortDate } from "@/lib/dateUtils";
import InvoiceDownload from "@/components/InvoiceDownload";
import { calculateTotalMonthlyDue } from "@/lib/duesCalculation";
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

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: getNotifications,
    enabled: configured,
  });

  // Use correct groups/specialDefs based on role
  const groups2 = isAdminUser ? allGroups : memberGroups;
  const specialDefs = isAdminUser ? allSpecialDefs : memberSpecialDefs;

  // Calculate accurate total dues for admin/administrator
  const calculateTotalDuesForMembers = (targetMembers: Member[]) => {
    let totalDue = 0;
    let fullyPaid = 0;
    let partialPaid = 0;
    let unpaidCount = 0;

    for (const member of targetMembers) {
      if (member.role === 'administrator') continue;
      // Skip arrears for inactive/leave members
      const memberStatus = member.memberStatus || "active";
      const isInactiveOrLeave = memberStatus === "inactive" || memberStatus === "leave";
      const memberShares = member.shares || 1;
      let memberDue = 0;

      // Monthly dues calculation using group rates (use memberGroup for admins)
      const effectiveGroup = member.memberGroup || (member.group?.includes(",") ? member.group.split(",")[0].trim() : member.group);
      const memberGroupData = allGroups.find(g => g.name === effectiveGroup);
      if (memberGroupData) {
        const groupStartDate = new Date(memberGroupData.startDate);
        const totalMonthlyDueAmount = calculateTotalMonthlyDue(groupStartDate, memberGroupData.monthlyRates) * memberShares;
        const memberMonthlyDues = allMonthlyDues.filter(d => d.memberId === member.id);
        const totalMonthlyPaid = memberMonthlyDues.filter(d => d.status === "paid").reduce((s, d) => s + d.amount, 0);
        memberDue += Math.max(0, totalMonthlyDueAmount - totalMonthlyPaid);
      }

      // Annual dues remaining: use group annualDueAmount × shares × expected years
      if (memberGroupData) {
        const groupStartDate2 = new Date(memberGroupData.startDate);
        const annualRate = (memberGroupData.annualDueAmount || 0) * memberShares;
        const sm = groupStartDate2.getMonth();
        const sy = groupStartDate2.getFullYear();
        const ffy = sm === 0 ? sy : sy + 1;
        const cy = new Date().getFullYear();
        const expYears = Math.max(0, cy - ffy + 1);
        const totalAnnualExpected = annualRate * expYears;
        const memberAnnualDues = allAnnualDues.filter(d => d.memberId === member.id);
        const totalAnnualPaid = memberAnnualDues.reduce((sum, d) => {
          const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
          if (payments.length > 0) return sum + payments.reduce((s: number, p: any) => s + Number(p.amount), 0);
          return sum + (d.amount || 0);
        }, 0);
        memberDue += Math.max(0, totalAnnualExpected - totalAnnualPaid);
      }

      // Special dues remaining: use definitions × shares
      const memberSpecialDues = allSpecialDues.filter(d => d.memberId === member.id);
      const totalSpecialPaid = memberSpecialDues.reduce((sum, d) => {
        const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
        if (payments.length > 0) return sum + payments.reduce((s: number, p: any) => s + Number(p.amount), 0);
        return sum + (d.amount || 0);
      }, 0);
      const totalSpecialExpected = allSpecialDefs.reduce((sum, def) => sum + (def.amount * memberShares), 0);
      memberDue += Math.max(0, totalSpecialExpected - totalSpecialPaid);

      // Only count arrears for active members
      if (!isInactiveOrLeave) {
        totalDue += memberDue;
      }
      if (memberDue === 0 || isInactiveOrLeave) fullyPaid++;
      else if (memberDue > 0 && (allMonthlyDues.some(d => d.memberId === member.id && d.status === "paid") || allAnnualDues.some(d => d.memberId === member.id && (d.amount || 0) > 0))) partialPaid++;
      else unpaidCount++;
    }

    return { totalDue, fullyPaid, partialPaid, unpaidCount };
  };

  const handleOpenSettings = () => navigate("/settings");
  const formatTaka = (n: number) => `৳${n.toLocaleString("bn-BD")}`;
  const groups = [...new Set(members.map((m) => m.group).filter(Boolean))];

  // Find assigned admin for the member
  const assignedAdmin = !isAdminUser && user?.assignedAdmin
    ? members.find(m => m.id === user.assignedAdmin || m.memberId === user.assignedAdmin)
    : null;

  // Members under this admin (for admin-only role)
  const myMembers = isAdminOnly
    ? members.filter(m => m.assignedAdmin === user?.id || m.assignedAdmin === user?.memberId)
    : members;

  const adminDuesCalc = isAdminUser ? calculateTotalDuesForMembers(isAdminOnly ? myMembers : members.filter(m => m.role !== 'administrator')) : null;

  // Calculate admin's own personal member summary (admin is also a member)
  const adminOwnSummary = (() => {
    if (!isAdminOnly || !user) return null;
    const adminMember = members.find(m => m.id === user.id || m.memberId === user.memberId);
    if (!adminMember) return null;
    const memberShares = adminMember.shares || 1;
    const effectiveGroup = adminMember.memberGroup || (adminMember.group?.includes(",") ? adminMember.group.split(",")[0].trim() : adminMember.group);
    const adminGroupData = allGroups.find(g => g.name === effectiveGroup);

    // Monthly
    const totalMonthlyDueAmount = adminGroupData ? calculateTotalMonthlyDue(new Date(adminGroupData.startDate), adminGroupData.monthlyRates) * memberShares : 0;
    const myMonthlyDues = allMonthlyDues.filter(d => d.memberId === (adminMember.id || user.id));
    const totalMonthlyPaid = myMonthlyDues.filter(d => d.status === "paid").reduce((s, d) => s + d.amount, 0);
    const monthlyDueRemaining = Math.max(0, totalMonthlyDueAmount - totalMonthlyPaid);

    // Annual
    const annualRate = (adminGroupData?.annualDueAmount || 0) * memberShares;
    const gsd = adminGroupData ? new Date(adminGroupData.startDate) : new Date();
    const sm = gsd.getMonth(); const sy = gsd.getFullYear();
    const ffy = sm === 0 ? sy : sy + 1;
    const cy = new Date().getFullYear();
    const expYears = Math.max(0, cy - ffy + 1);
    const totalAnnualExpected = annualRate * expYears;
    const myAnnualDues = allAnnualDues.filter(d => d.memberId === (adminMember.id || user.id));
    const totalAnnualPaid = myAnnualDues.reduce((sum, d) => {
      const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
      if (payments.length > 0) return sum + payments.reduce((s: number, p: any) => s + Number(p.amount), 0);
      return sum + (d.amount || 0);
    }, 0);
    const annualDueRemaining = Math.max(0, totalAnnualExpected - totalAnnualPaid);

    // Special
    const mySpecialDues = allSpecialDues.filter(d => d.memberId === (adminMember.id || user.id));
    const totalSpecialPaid = mySpecialDues.reduce((sum, d) => {
      const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
      if (payments.length > 0) return sum + payments.reduce((s: number, p: any) => s + Number(p.amount), 0);
      return sum + (d.amount || 0);
    }, 0);
    const totalSpecialExpected = allSpecialDefs.reduce((sum, def) => sum + (def.amount * memberShares), 0);
    const specialDueRemaining = Math.max(0, totalSpecialExpected - totalSpecialPaid);

    return {
      totalPaid: totalMonthlyPaid + totalAnnualPaid + totalSpecialPaid,
      totalDue: monthlyDueRemaining + annualDueRemaining + specialDueRemaining,
      monthlyPaid: totalMonthlyPaid,
      annualPaid: totalAnnualPaid,
      specialPaid: totalSpecialPaid,
    };
  })();

  // Calculate unread notification count for current user
  const unreadNotificationCount = notifications.filter(n => {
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
  }).length;

  if (!isAdminUser) {
    const memberShares = (user as any)?.shares || 1;
    const userGroup = groups2.find(g => g.name === (user?.memberGroup || (user?.group?.includes(",") ? user.group.split(",")[0].trim() : user?.group)));
    const groupStartDate = userGroup ? new Date(userGroup.startDate) : new Date();
    
    // Calculate totals from actual dues data
    const totalMonthlyPaid = monthlyDues.filter(d => d.status === "paid").reduce((s, d) => s + d.amount, 0);
    const totalAnnualPaid = annualDues.reduce((sum, d) => {
      if (d.payments && d.payments.length > 0) {
        const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
        return sum + payments.reduce((s: number, p: any) => s + Number(p.amount), 0);
      }
      return sum + (d.amount || 0);
    }, 0);
    const totalSpecialPaid = specialDues.reduce((sum, d) => {
      if (d.payments && d.payments.length > 0) {
        const payments = Array.isArray(d.payments) ? d.payments : (() => { try { return JSON.parse(d.payments as any); } catch { return []; } })();
        return sum + payments.reduce((s: number, p: any) => s + Number(p.amount), 0);
      }
      return sum + (d.amount || 0);
    }, 0);
    const grandTotalPaid = totalMonthlyPaid + totalAnnualPaid + totalSpecialPaid;
    
    // Calculate total dues remaining
    const totalMonthlyDueAmount = userGroup ? calculateTotalMonthlyDue(groupStartDate, userGroup.monthlyRates) * memberShares : 0;
    const monthlyDueRemaining = Math.max(0, totalMonthlyDueAmount - totalMonthlyPaid);
    // Annual: use group annualDueAmount × shares × expected years
    const annualRate = (userGroup?.annualDueAmount || 0) * memberShares;
    const startMonth2 = groupStartDate.getMonth();
    const startYear2 = groupStartDate.getFullYear();
    const firstFullYear = startMonth2 === 0 ? startYear2 : startYear2 + 1;
    const currentYear = new Date().getFullYear();
    const expectedAnnualYears = Math.max(0, currentYear - firstFullYear + 1);
    const totalAnnualExpected = annualRate * expectedAnnualYears;
    const annualDueRemaining = Math.max(0, totalAnnualExpected - totalAnnualPaid);
    // Special: use definitions × shares
    const totalSpecialExpected = specialDefs.reduce((sum, def) => sum + (def.amount * memberShares), 0);
    const specialDueRemaining = Math.max(0, totalSpecialExpected - totalSpecialPaid);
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
              <p className="text-sm font-bold text-foreground">{formatTaka(totalMonthlyPaid)}</p>
              <p className="text-[9px] text-muted-foreground">মাসিক জমা</p>
            </div>
            <div className="rounded-xl bg-card border border-border/50 p-3 text-center">
              <p className="text-sm font-bold text-foreground">{formatTaka(totalAnnualPaid)}</p>
              <p className="text-[9px] text-muted-foreground">এককালীন জমা</p>
            </div>
            <div className="rounded-xl bg-card border border-border/50 p-3 text-center">
              <p className="text-sm font-bold text-foreground">{formatTaka(totalSpecialPaid)}</p>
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
  const displayMembers = isAdminOnly ? myMembers : members.filter(m => m.role !== 'administrator');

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

        {/* Stats Grid - Administrator sees full stats, Admin sees their own */}
        {isAdministratorUser && (
          <div className="grid grid-cols-2 gap-3 mb-5 animate-fade-in">
            {(() => {
              const totalAddFee = members.reduce((sum, m) => sum + (Number(m.addFee) || 0), 0);
              return (
                <>
                <StatCard icon={Users} label="মোট সদস্য" value={dashSummary ? `${dashSummary.totalMembers}` : configured ? `${members.filter(m => m.role !== 'administrator').length}` : "—"} variant="primary" />
                <StatCard icon={Wallet} label="মোট জমা" value={dashSummary ? `৳${((dashSummary.totalCollected || 0) + (dashSummary.totalReturn || 0) + totalAddFee).toLocaleString("bn-BD")}` : "—"} variant="accent" subtext="চাঁদা + আদায় + অ্যাড ফি" />
                </>
              );
            })()}
            <StatCard icon={TrendingDown} label="মোট খরচ" value={dashSummary ? `৳${dashSummary.totalExpense.toLocaleString("bn-BD")}` : "—"} variant="default" />
            <StatCard icon={Landmark} label="ব্যাংকে আছে" value={dashSummary ? `৳${dashSummary.bankBalance.toLocaleString("bn-BD")}` : "—"} variant="info" />
            <StatCard icon={HandCoins} label="মোট ইনভেস্ট" value={dashSummary ? `৳${(dashSummary.totalInvestment || 0).toLocaleString("bn-BD")}` : "—"} variant="accent" subtext="বিনিয়োগ" />
            <StatCard icon={TrendingUp} label="মোট আদায়" value={dashSummary ? `৳${(dashSummary.totalReturn || 0).toLocaleString("bn-BD")}` : "—"} variant="primary" subtext="ইনভেস্ট থেকে" />
            <StatCard icon={AlertCircle} label="মোট বকেয়া" value={adminDuesCalc ? `৳${adminDuesCalc.totalDue.toLocaleString("bn-BD")}` : "—"} variant="default" subtext="সকল সদস্যের" />
            <StatCard icon={HandCoins} label="অ্যাডমিনদের হাতে" value={dashSummary ? `৳${dashSummary.adminCash.toLocaleString("bn-BD")}` : "—"} variant="accent" subtext="নগদ টাকা" />
            {(() => {
              const totalAddFee2 = members.reduce((sum, m) => sum + (Number(m.addFee) || 0), 0);
              return totalAddFee2 > 0 ? (
                <StatCard icon={CreditCard} label="সদস্য অ্যাড ফি" value={`৳${totalAddFee2.toLocaleString("bn-BD")}`} variant="info" subtext="মোট রেজিস্ট্রেশন ফি" />
              ) : null;
            })()}
          </div>
        )}

        {/* Admin-only: show own member count & summary */}
        {isAdminOnly && (
          <>
            <div className="grid grid-cols-2 gap-3 mb-5 animate-fade-in">
              <StatCard icon={Users} label="আমার সদস্য" value={`${myMembers.length}`} variant="primary" />
              <StatCard icon={AlertCircle} label="মোট বকেয়া" value={adminDuesCalc ? `৳${adminDuesCalc.totalDue.toLocaleString("bn-BD")}` : "—"} variant="default" subtext="আমার সদস্যদের (আমাসহ)" />
            </div>

            {/* Admin's own personal member summary */}
            {adminOwnSummary && (
              <div className="mb-5 animate-fade-in">
                <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                  <User className="h-4 w-4 text-primary" />
                  আমার ব্যক্তিগত হিসাব (সদস্য হিসেবে)
                </h3>
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div className="rounded-xl bg-success/10 border border-success/20 p-4 text-center">
                    <p className="text-xl font-bold text-success">{formatTaka(adminOwnSummary.totalPaid)}</p>
                    <p className="text-xs text-muted-foreground mt-1">সর্বমোট জমা</p>
                  </div>
                  <div className="rounded-xl bg-destructive/10 border border-destructive/20 p-4 text-center">
                    <p className="text-xl font-bold text-destructive">{adminOwnSummary.totalDue > 0 ? formatTaka(adminOwnSummary.totalDue) : "নেই"}</p>
                    <p className="text-xs text-muted-foreground mt-1">সর্বমোট বকেয়া</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-card border border-border/50 p-3 text-center">
                    <p className="text-sm font-bold text-foreground">{formatTaka(adminOwnSummary.monthlyPaid)}</p>
                    <p className="text-[9px] text-muted-foreground">মাসিক জমা</p>
                  </div>
                  <div className="rounded-xl bg-card border border-border/50 p-3 text-center">
                    <p className="text-sm font-bold text-foreground">{formatTaka(adminOwnSummary.annualPaid)}</p>
                    <p className="text-[9px] text-muted-foreground">এককালীন জমা</p>
                  </div>
                  <div className="rounded-xl bg-card border border-border/50 p-3 text-center">
                    <p className="text-sm font-bold text-foreground">{formatTaka(adminOwnSummary.specialPaid)}</p>
                    <p className="text-[9px] text-muted-foreground">বিশেষ চাঁদা</p>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Payment Status Chart - Administrator only */}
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
