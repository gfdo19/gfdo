import { useState, useMemo, useEffect } from "react";
import { sortMembers } from "@/lib/memberSort";
import { CalendarDays, Clock, CheckCircle2, XCircle, Plus, Loader2, Upload, Receipt, Eye, Trash2, X, Image, Search, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getMonthlyDues, getAnnualDues, getSpecialDues,
  addMonthlyDue, bulkAddMonthlyDues, getMembers, isConfigured,
  getGroups, getSettings, addAnnualDuePayment, addSpecialDuePayment,
  getSpecialDueDefinitions, addAnnualDue, addSpecialDue,
  getPaymentRecords, addPaymentRecord, deletePaymentRecord, lookupReceipt,
  reverseMonthlyDues, reverseAnnualDuePayment, reverseSpecialDuePayment,
} from "@/lib/googleSheets";
import type { PaymentRecord } from "@/lib/types";
import { isAdmin, getAuth, isAdministrator } from "@/lib/auth";
import { getBackendType } from "@/lib/backendService";
import { useToast } from "@/hooks/use-toast";
import { getDriveImageUrl } from "@/lib/driveImage";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import FileUpload from "@/components/FileUpload";
import LastSyncBadge from "@/components/LastSyncBadge";
import { formatBDShortDate } from "@/lib/dateUtils";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const BANGLA_MONTHS_FULL = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

interface MonthOption {
  label: string;
  year: number;
  monthIndex: number;
}

const Payments = () => {
  const [showAdd, setShowAdd] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [monthFrom, setMonthFrom] = useState("");
  const [monthTo, setMonthTo] = useState("");
  const [monthlyAmount, setMonthlyAmount] = useState("");
  const [annualAmount, setAnnualAmount] = useState("");
  const [specialAmounts, setSpecialAmounts] = useState<Record<string, string>>({});
  const [receiptUrl, setReceiptUrl] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [selectedReceiver, setSelectedReceiver] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [viewRecord, setViewRecord] = useState<PaymentRecord | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [paymentSearch, setPaymentSearch] = useState("");
  const [deleteWithReversal, setDeleteWithReversal] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const backendType = getBackendType();
  const isMysqlPrimary = backendType === "mysql";
  const admin = isAdmin();
  const administrator = isAdministrator();
  const isAdminOnly = admin && !administrator;
  const user = getAuth();

  const { data: members = [] } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const { data: groups = [] } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
    enabled: configured,
  });

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: getSettings,
    enabled: configured,
  });

  const { data: specialDefs = [] } = useQuery({
    queryKey: ["specialDueDefinitions"],
    queryFn: getSpecialDueDefinitions,
    enabled: configured,
  });

  const { data: annualDues = [] } = useQuery({
    queryKey: ["annualDues"],
    queryFn: () => getAnnualDues(),
    enabled: configured,
  });

  const { data: specialDues = [] } = useQuery({
    queryKey: ["specialDues"],
    queryFn: () => getSpecialDues(),
    enabled: configured,
  });

  // Monthly dues for all members (for dues summary)
  const { data: allMonthlyDues = [] } = useQuery({
    queryKey: ["monthlyDues"],
    queryFn: () => getMonthlyDues(),
    enabled: configured,
  });

  // Payment Records - unified history
  // Admin sees only their members' records; administrator sees all
  const { data: allPaymentRecords = [], isLoading } = useQuery({
    queryKey: ["paymentRecords", admin ? undefined : user?.id],
    queryFn: () => getPaymentRecords(admin ? undefined : user?.id),
    enabled: configured,
  });

  // Filter for admin-only role
  const myMemberIds = useMemo(() => isAdminOnly
    ? members.filter(m => m.assignedAdmin === user?.id || m.assignedAdmin === user?.memberId).map(m => m.id)
    : null,
    [isAdminOnly, members, user]
  );
  
  const paymentRecords = useMemo(() => isAdminOnly
    ? allPaymentRecords.filter(r => myMemberIds?.includes(r.memberId))
    : allPaymentRecords,
    [isAdminOnly, allPaymentRecords, myMemberIds]
  );
  
  // Members available for payment form — sorted by standard order
  const payableMembers = useMemo(() => {
    const list = isAdminOnly
      ? members.filter(m => m.active !== false && m.role !== "administrator" && (m.assignedAdmin === user?.id || m.assignedAdmin === user?.memberId || m.id === user?.id))
      : members.filter(m => m.active !== false && m.role !== "administrator");
    return sortMembers(list);
  }, [isAdminOnly, members, user]);

  // Admin list for receiver selection (administrator picks an admin; admin is locked to self)
  const adminMembers = useMemo(() => sortMembers(members.filter(m => m.role === "admin" || m.role === "administrator")), [members]);

  // Auto-set receiver for non-administrator admins
  useEffect(() => {
    if (isAdminOnly && user) {
      setSelectedReceiver(user.id);
    }
  }, [isAdminOnly, user]);

  // Generate month options for selected member
  const monthOptions: MonthOption[] = useMemo(() => {
    if (!selectedMemberId) return [];
    const member = members.find(m => m.id === selectedMemberId);
    if (!member) return [];
    // For members with role admin, their own group may be in memberGroup
    const memberGroupName = member.memberGroup || member.group;
    const group = groups.find(g => g.name === memberGroupName);
    if (!group) {
      // Fallback: try matching first comma-separated group
      const firstGroup = memberGroupName?.split(",")[0]?.trim();
      const fallbackGroup = firstGroup ? groups.find(g => g.name === firstGroup) : null;
      if (!fallbackGroup) return [];
      return generateMonthsFromGroup(fallbackGroup);
    }
    return generateMonthsFromGroup(group);
  }, [selectedMemberId, members, groups]);

  function generateMonthsFromGroup(group: typeof groups[0]): MonthOption[] {
    const startDate = new Date(group.startDate);
    const now = new Date();
    // Allow advance payments up to 2 years in the future
    const futureLimit = new Date(now.getFullYear() + 2, now.getMonth(), 1);
    const options: MonthOption[] = [];
    let current = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    while (current <= futureLimit) {
      const y = current.getFullYear();
      const m = current.getMonth();
      options.push({
        label: `${BANGLA_MONTHS_FULL[m]} ${y}`,
        year: y,
        monthIndex: m,
      });
      current.setMonth(current.getMonth() + 1);
    }
    return options;
  }

  // Helper: convert Bangla month label to numeric value for comparison
  const monthLabelToNumeric = (label: string): number => {
    for (let mi = 0; mi < BANGLA_MONTHS_FULL.length; mi++) {
      if (label.startsWith(BANGLA_MONTHS_FULL[mi])) {
        const yearStr = label.replace(BANGLA_MONTHS_FULL[mi], "").trim();
        const year = parseInt(yearStr, 10) || 0;
        return year * 12 + mi;
      }
    }
    return 0;
  };

  // Helper: get monthly rate for a specific month based on group rates
  const getMonthlyRateForMonth = (monthLabel: string, rates?: { fromMonth: string; toMonth: string; amount: number }[]): number => {
    if (!rates || rates.length === 0) return 0;
    const monthNum = monthLabelToNumeric(monthLabel);
    for (const rate of rates) {
      const fromNum = monthLabelToNumeric(rate.fromMonth);
      const hasToMonth = rate.toMonth && rate.toMonth.trim() !== "";
      if (hasToMonth) {
        const toNum = monthLabelToNumeric(rate.toMonth);
        if (monthNum >= fromNum && monthNum <= toNum) return rate.amount;
      } else {
        if (monthNum >= fromNum) return rate.amount;
      }
    }
    return rates[rates.length - 1]?.amount || 0;
  };

  // Calculate selected member's total dues summary
  const memberDuesSummary = useMemo(() => {
    if (!selectedMemberId) return null;
    const member = members.find(m => m.id === selectedMemberId);
    if (!member) return null;
    const memberGroupName = member.memberGroup || member.group;
    const group = groups.find(g => g.name === memberGroupName) || groups.find(g => g.name === memberGroupName?.split(",")[0]?.trim());
    const shares = member.shares || 1;

    const memberMonthlyDues = allMonthlyDues.filter(d => d.memberId === selectedMemberId);
    const paidMonths = new Set(memberMonthlyDues.filter(d => d.status === "paid").map(d => d.month));
    
    let monthlyDue = 0;
    let unpaidMonthCount = 0;
    for (const mo of monthOptions) {
      if (!paidMonths.has(mo.label)) {
        unpaidMonthCount++;
        if (group?.monthlyRates && group.monthlyRates.length > 0) {
          monthlyDue += getMonthlyRateForMonth(mo.label, group.monthlyRates);
        } else {
          monthlyDue += settings?.monthlyAmount ? Number(settings.monthlyAmount) : 0;
        }
      }
    }
    monthlyDue *= shares;

    // বাৎসরিক বকেয়া
    const memberAnnualDues = annualDues.filter(d => d.memberId === selectedMemberId);
    let annualDue = 0;
    if (group) {
      const groupStartYear = new Date(group.startDate).getFullYear();
      const joinYear = member.joinDate ? new Date(member.joinDate).getFullYear() : groupStartYear;
      const startYear = Math.max(groupStartYear, joinYear);
      const effectiveStartYear = member.joinDate && new Date(member.joinDate).getMonth() > 0 ? startYear + 1 : startYear;
      const currentYear = new Date().getFullYear();
      const annualRate = (group.annualDueAmount || 0) * shares;
      
      const totalExpectedYears = Math.max(0, currentYear - effectiveStartYear + 1);
      const totalExpected = totalExpectedYears * annualRate;
      
      let totalPaid = 0;
      for (const ad of memberAnnualDues) {
        const paid = ad.payments 
          ? (Array.isArray(ad.payments) ? ad.payments : JSON.parse(ad.payments as any || "[]")).reduce((s: number, p: any) => s + Number(p.amount || 0), 0)
          : Number(ad.amount || 0);
        totalPaid += paid;
      }
      
      annualDue = Math.max(0, totalExpected - totalPaid);
    }

    const memberSpecialDues = specialDues.filter(d => d.memberId === selectedMemberId);
    let specialDue = 0;
    for (const sd of memberSpecialDues) {
      const totalPaid = sd.payments
        ? (Array.isArray(sd.payments) ? sd.payments : JSON.parse(sd.payments as any || "[]")).reduce((s: number, p: any) => s + Number(p.amount || 0), 0)
        : Number(sd.amount || 0);
      const defAmount = (Number(sd.totalAmount || 0)) * shares;
      const remaining = defAmount - totalPaid;
      if (remaining > 0) specialDue += remaining;
    }

    return {
      monthlyDue,
      unpaidMonthCount,
      annualDue,
      specialDue,
      totalDue: monthlyDue + annualDue + specialDue,
      groupName: member.group,
    };
  }, [selectedMemberId, members, groups, allMonthlyDues, monthOptions, annualDues, specialDues, settings]);

  // Paid months set for the selected member
  const paidMonthsSet = useMemo(() => {
    if (!selectedMemberId) return new Set<string>();
    const memberMonthlyDues = allMonthlyDues.filter(d => d.memberId === selectedMemberId);
    return new Set(memberMonthlyDues.filter(d => d.status === "paid").map(d => d.month));
  }, [selectedMemberId, allMonthlyDues]);

  const monthToOptions = useMemo(() => {
    if (!monthFrom) return monthOptions;
    const fromIdx = monthOptions.findIndex(m => m.label === monthFrom);
    return fromIdx >= 0 ? monthOptions.slice(fromIdx) : monthOptions;
  }, [monthFrom, monthOptions]);

  const selectedMonthCount = useMemo(() => {
    if (!monthFrom || !monthTo) return 0;
    const fromIdx = monthOptions.findIndex(m => m.label === monthFrom);
    const toIdx = monthOptions.findIndex(m => m.label === monthTo);
    if (fromIdx < 0 || toIdx < 0) return 0;
    return toIdx - fromIdx + 1;
  }, [monthFrom, monthTo, monthOptions]);



  const autoCalculatedAmount = useMemo(() => {
    if (!monthFrom || !monthTo || !selectedMemberId) return 0;
    const member = members.find(m => m.id === selectedMemberId);
    if (!member) return 0;
    const shares = member.shares || 1;
    const memberGroupName = member.memberGroup || member.group;
    const group = groups.find(g => g.name === memberGroupName) || groups.find(g => g.name === memberGroupName?.split(",")[0]?.trim());
    if (!group?.monthlyRates || group.monthlyRates.length === 0) {
      const rate = settings?.monthlyAmount ? Number(settings.monthlyAmount) : 0;
      return rate * selectedMonthCount * shares;
    }
    const fromIdx = monthOptions.findIndex(m => m.label === monthFrom);
    const toIdx = monthOptions.findIndex(m => m.label === monthTo);
    if (fromIdx < 0 || toIdx < 0) return 0;
    let total = 0;
    for (let i = fromIdx; i <= toIdx; i++) {
      total += getMonthlyRateForMonth(monthOptions[i].label, group.monthlyRates);
    }
    return total * shares;
  }, [monthFrom, monthTo, selectedMemberId, members, groups, settings, monthOptions, selectedMonthCount]);

  // Auto-fill monthly amount when months change
  useEffect(() => {
    if (autoCalculatedAmount > 0 && monthFrom && monthTo) {
      setMonthlyAmount(String(autoCalculatedAmount));
    }
  }, [autoCalculatedAmount, monthFrom, monthTo]);

  // Get the per-month rate for each month based on group rates (NOT dividing total equally)
  const getPerMonthRate = (monthLabel: string): number => {
    const member = members.find(m => m.id === selectedMemberId);
    if (!member) return 0;
    const shares = member.shares || 1;
    const memberGroupName = member.memberGroup || member.group;
    const group = groups.find(g => g.name === memberGroupName) || groups.find(g => g.name === memberGroupName?.split(",")[0]?.trim());
    if (group?.monthlyRates && group.monthlyRates.length > 0) {
      return getMonthlyRateForMonth(monthLabel, group.monthlyRates) * shares;
    }
    const rate = settings?.monthlyAmount ? Number(settings.monthlyAmount) : 0;
    return rate * shares;
  };

  const resetForm = () => {
    setSelectedMemberId("");
    setMonthFrom("");
    setMonthTo("");
    setMonthlyAmount("");
    setAnnualAmount("");
    setSpecialAmounts({});
    setReceiptUrl("");
    setReceiptNumber("");
    if (!isAdminOnly) setSelectedReceiver("");
  };

  const handleSubmitPayment = async () => {
    if (!receiptUrl) {
      toast({ title: "রিসিপ্ট আবশ্যক", description: "পেমেন্ট রেকর্ড করতে রিসিপ্ট আপলোড করুন।", variant: "destructive" });
      return;
    }
    if (!selectedMemberId) {
      toast({ title: "সদস্য বাছাই করুন", variant: "destructive" });
      return;
    }
    if (!selectedReceiver) {
      toast({ title: "গ্রহণকারী অ্যাডমিন বাছাই করুন", variant: "destructive" });
      return;
    }

    const hasMonthly = monthFrom && monthTo && monthlyAmount;
    const hasAnnual = annualAmount && Number(annualAmount) > 0;
    const hasSpecial = Object.values(specialAmounts).some(v => Number(v) > 0);

    if (!hasMonthly && !hasAnnual && !hasSpecial) {
      toast({ title: "ত্রুটি", description: "অন্তত একটি চাঁদার তথ্য দিন।", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    const today = new Date().toISOString().split("T")[0];
    const receiverMember = members.find(m => m.id === selectedReceiver);
    const receiverName = receiverMember?.name || user?.name || "অ্যাডমিন";
    const member = members.find(m => m.id === selectedMemberId);

    try {
      // Receipt number validation
      if (receiptNumber) {
        const existingRecords = await getPaymentRecords();
        const matchingRecords = existingRecords.filter(r => String(r.receiptNumber) === String(receiptNumber));
        
        // Check if receipt is used by another member
        const otherMemberUsage = matchingRecords.find(r => r.memberId !== selectedMemberId);
        if (otherMemberUsage) {
          toast({ title: "রিসিপ্ট ত্রুটি", description: `এই রিসিপ্ট নম্বর (${receiptNumber}) অন্য সদস্যের (${otherMemberUsage.memberName}) জন্য ব্যবহৃত হয়েছে।`, variant: "destructive" });
          setIsSubmitting(false);
          return;
        }
        
        // Check if same member used this receipt 4+ times
        const sameMemberUsage = matchingRecords.filter(r => r.memberId === selectedMemberId);
        if (sameMemberUsage.length >= 4) {
          toast({ title: "রিসিপ্ট ত্রুটি", description: `এই রিসিপ্ট নম্বর (${receiptNumber}) ইতিমধ্যে ৪ বার ব্যবহার হয়েছে। আর ব্যবহার করা যাবে না।`, variant: "destructive" });
          setIsSubmitting(false);
          return;
        }
      }
      // Helper: robust retry with exponential backoff for network/GAS issues
      const withRetry = async <T,>(fn: () => Promise<T>, retries = 4, baseDelay = 1500): Promise<T> => {
        for (let attempt = 0; attempt <= retries; attempt++) {
          try {
            return await fn();
          } catch (err) {
            if (attempt === retries) throw err;
            const delay = baseDelay * Math.pow(1.5, attempt) + Math.random() * 500;
            await new Promise(r => setTimeout(r, delay));
          }
        }
        throw new Error("Retry failed");
      };

      // 1. Monthly dues - GAS এ sequential, MySQL এ দ্রুত batch mode
      if (hasMonthly) {
        const fromIdx = monthOptions.findIndex(m => m.label === monthFrom);
        const toIdx = monthOptions.findIndex(m => m.label === monthTo);
        const totalMonths = toIdx - fromIdx + 1;
        const selectedMonths = monthOptions.slice(fromIdx, toIdx + 1);

        if (isMysqlPrimary) {
          // একটি মাত্র API কলে সব মাস পাঠাও — ইনস্ট্যান্ট!
          const bulkDues = selectedMonths.map(mo => ({
            memberId: selectedMemberId,
            month: mo.label,
            amount: getPerMonthRate(mo.label),
            status: "paid" as const,
            paidDate: today,
            receiver: receiverName,
            receiptUrl: receiptUrl,
          }));
          await bulkAddMonthlyDues(bulkDues);
        } else {
          for (let i = fromIdx; i <= toIdx; i++) {
            const mo = monthOptions[i];
            const monthRate = getPerMonthRate(mo.label);
            const progress = i - fromIdx + 1;
            // Show progress for large batches
            if (totalMonths > 6) {
              toast({ title: "প্রসেসিং...", description: `মাসিক চাঁদা: ${progress}/${totalMonths} (${mo.label})` });
            }
            await withRetry(() => addMonthlyDue({
              memberId: selectedMemberId,
              month: mo.label,
              amount: monthRate,
              status: "paid",
              paidDate: today,
              receiver: receiverName,
              receiptUrl: receiptUrl,
            }));
            // GAS rate limiting এড়াতে delay কেবল Sheets mode-এ
            if (i < toIdx) {
              await new Promise(r => setTimeout(r, 400));
            }
          }
        }
      }

      // 2. Annual due payment (sequential - one call)
      if (hasAnnual) {
        const annualGroupName = member?.memberGroup || member?.group;
        const group = groups.find(g => g.name === annualGroupName) || 
                      groups.find(g => g.name === annualGroupName?.split(",")[0]?.trim()) ||
                      (groups.length > 0 ? groups.find(g => member?.group?.includes(g.name)) : null);
        const memberAnnualDues = annualDues.filter(d => d.memberId === selectedMemberId);
        const annualRate = group?.annualDueAmount || 0;
        const totalAnnualExpected = annualRate * (member?.shares || 1);
        
        if (memberAnnualDues.length > 0) {
          const targetDue = memberAnnualDues.find(d => d.status !== "paid") || memberAnnualDues[0];
          await withRetry(() => addAnnualDuePayment(targetDue.id, {
            amount: Number(annualAmount),
            paidDate: today,
            receiver: receiverName,
            receiptNumber: receiptNumber,
            receiptUrl: receiptUrl,
          }));
        } else {
          // Create new annual due record then add payment - even without group, use the entered amount
          const newDue = await withRetry(() => addAnnualDue({
            memberId: selectedMemberId,
            year: String(new Date().getFullYear()),
            totalAmount: totalAnnualExpected || Number(annualAmount),
            amount: 0,
            status: "unpaid",
            paidDate: "",
            receiver: "",
            receiptUrl: "",
          }));
          await withRetry(() => addAnnualDuePayment(newDue.id, {
            amount: Number(annualAmount),
            paidDate: today,
            receiver: receiverName,
            receiptNumber: receiptNumber,
            receiptUrl: receiptUrl,
          }));
        }
      }

      // 3. Special dues payment (sequential per special due)
      const specialAmountsForRecord: Record<string, number> = {};
      const specialEntries = Object.entries(specialAmounts).filter(([, v]) => Number(v) > 0);
      for (const [defId, amount] of specialEntries) {
        const def = specialDefs.find(d => d.id === defId);
        if (def) specialAmountsForRecord[def.title] = Number(amount);
      }
      for (const [defId, amount] of specialEntries) {
        const def = specialDefs.find(d => d.id === defId);
        if (!def) continue;
        const memberSpecialDues = specialDues.filter(d => d.memberId === selectedMemberId && d.title === def.title);
        if (memberSpecialDues.length > 0) {
          const targetDue = memberSpecialDues.find(d => d.status !== "paid") || memberSpecialDues[0];
          await withRetry(() => addSpecialDuePayment(targetDue.id, {
            amount: Number(amount),
            paidDate: today,
            receiver: receiverName,
            receiptNumber: receiptNumber,
            receiptUrl: receiptUrl,
          }));
        } else {
          const newDue = await withRetry(() => addSpecialDue({
            memberId: selectedMemberId,
            title: def.title,
            totalAmount: def.amount,
            amount: 0,
            status: "unpaid",
            paidDate: "",
            receiver: "",
            receiptUrl: "",
          }));
          await withRetry(() => addSpecialDuePayment(newDue.id, {
            amount: Number(amount),
            paidDate: today,
            receiver: receiverName,
            receiptNumber: receiptNumber,
            receiptUrl: receiptUrl,
          }));
        }
      }

      // 4. Save unified payment record
      const totalMonthlyVal = hasMonthly ? Number(monthlyAmount) : 0;
      const totalAnnualVal = hasAnnual ? Number(annualAmount) : 0;
      const totalSpecialVal = Object.values(specialAmountsForRecord).reduce((s, v) => s + v, 0);

      await addPaymentRecord({
        memberId: selectedMemberId,
        memberName: member?.name || "",
        monthFrom: monthFrom || "",
        monthTo: monthTo || "",
        monthCount: selectedMonthCount,
        monthlyAmount: totalMonthlyVal,
        perMonthAmount: 0, // Each month uses its defined rate
        annualAmount: totalAnnualVal,
        specialAmounts: specialAmountsForRecord,
        grandTotal: totalMonthlyVal + totalAnnualVal + totalSpecialVal,
        receiptNumber: receiptNumber,
        receiptUrl: receiptUrl,
        receiver: receiverName,
        paidDate: today,
      });

      queryClient.invalidateQueries({ queryKey: ["monthlyDues"] });
      queryClient.invalidateQueries({ queryKey: ["annualDues"] });
      queryClient.invalidateQueries({ queryKey: ["specialDues"] });
      queryClient.invalidateQueries({ queryKey: ["paymentRecords"] });
      setLastSyncTime(new Date());
      toast({ title: "সফল!", description: "পেমেন্ট সফলভাবে রেকর্ড হয়েছে।" });
      setShowAdd(false);
      resetForm();
    } catch (err) {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "পেমেন্ট রেকর্ড করা যায়নি।", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteRecord = async (id: string, withReversal: boolean) => {
    const record = paymentRecords.find(r => r.id === id);
    if (!record) return;

    setIsDeleting(true);
    try {
      if (withReversal) {
        // 1. মাসিক চাঁদা রিভার্স - monthFrom ও monthTo থেকে মাসের তালিকা তৈরি
        if (Number(record.monthlyAmount) > 0 && record.monthFrom) {
          const months: string[] = [];
          const from = record.monthFrom;
          const to = record.monthTo || record.monthFrom;

          // Parse "মাস বছর" format to generate range
          const parseMonthLabel = (label: string) => {
            const parts = label.split(" ");
            const monthName = parts[0];
            const year = parseInt(parts[1]);
            const monthIdx = BANGLA_MONTHS_FULL.indexOf(monthName);
            return { monthIdx, year };
          };

          const fromParsed = parseMonthLabel(from);
          const toParsed = parseMonthLabel(to);

          if (fromParsed.monthIdx !== -1 && toParsed.monthIdx !== -1) {
            let y = fromParsed.year, m = fromParsed.monthIdx;
            const endY = toParsed.year, endM = toParsed.monthIdx;
            while (y < endY || (y === endY && m <= endM)) {
              months.push(`${BANGLA_MONTHS_FULL[m]} ${y}`);
              m++;
              if (m > 11) { m = 0; y++; }
            }
          }

          if (months.length > 0) {
            await reverseMonthlyDues(record.memberId, months);
          }
        }

        // 2. বাৎসরিক চাঁদা রিভার্স
        if (Number(record.annualAmount) > 0) {
          await reverseAnnualDuePayment(record.memberId, Number(record.annualAmount), record.receiptNumber);
        }

        // 3. বিশেষ চাঁদা রিভার্স
        const specials = typeof record.specialAmounts === "string"
          ? (() => { try { return JSON.parse(record.specialAmounts); } catch { return {}; } })()
          : (record.specialAmounts || {});
        for (const [title, amount] of Object.entries(specials)) {
          if (Number(amount) > 0) {
            await reverseSpecialDuePayment(record.memberId, title, Number(amount), record.receiptNumber);
          }
        }
      }

      // রেকর্ড ডিলিট
      await deletePaymentRecord(id);
      queryClient.invalidateQueries({ queryKey: ["paymentRecords"] });
      queryClient.invalidateQueries({ queryKey: ["monthlyDues"] });
      queryClient.invalidateQueries({ queryKey: ["annualDues"] });
      queryClient.invalidateQueries({ queryKey: ["specialDues"] });
      queryClient.invalidateQueries({ queryKey: ["memberMonthlyDues", record.memberId] });
      queryClient.invalidateQueries({ queryKey: ["memberAnnualDues", record.memberId] });
      queryClient.invalidateQueries({ queryKey: ["memberSpecialDues", record.memberId] });
      queryClient.invalidateQueries({ queryKey: ["memberSummary", record.memberId] });
      queryClient.invalidateQueries({ queryKey: ["member", record.memberId] });
      setLastSyncTime(new Date());
      toast({
        title: "সফল!",
        description: withReversal
          ? "পেমেন্ট রেকর্ড ও সংশ্লিষ্ট চাঁদা মুছে ফেলা হয়েছে।"
          : "শুধু পেমেন্ট রেকর্ড মুছে ফেলা হয়েছে। চাঁদার হিসাব অপরিবর্তিত আছে।",
      });
    } catch (err) {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setDeleteConfirm(null);
      setDeleteWithReversal(true);
    }
  };

  // Total amounts for form display
  const totalMonthly = monthlyAmount ? Number(monthlyAmount) : 0;
  const totalAnnual = annualAmount ? Number(annualAmount) : 0;
  const totalSpecial = Object.values(specialAmounts).reduce((s, v) => s + (Number(v) || 0), 0);
  const grandTotal = totalMonthly + totalAnnual + totalSpecial;

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="চাঁদা ব্যবস্থাপনা" subtitle="সকল পেমেন্ট রেকর্ড ও হিস্ট্রি" />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Header with Add button */}
        <div className="mb-2 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              পেমেন্ট হিস্ট্রি
              <span className="ml-1.5 text-xs text-muted-foreground font-normal">({paymentRecords.length}টি)</span>
            </h3>
            <LastSyncBadge lastSyncTime={lastSyncTime} />
          </div>
          {admin && (
            <Dialog open={showAdd} onOpenChange={(open) => { setShowAdd(open); if (!open) resetForm(); }}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4 mr-1" /> পেমেন্ট রেকর্ড
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Receipt className="h-5 w-5 text-primary" />
                    পেমেন্ট রেকর্ড করুন
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-2">
                  {/* Member Select */}
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold">সদস্য বাছাই করুন *</Label>
                    <Select value={selectedMemberId} onValueChange={(v) => { setSelectedMemberId(v); setMonthFrom(""); setMonthTo(""); }}>
                      <SelectTrigger><SelectValue placeholder="সদস্য বাছাই করুন" /></SelectTrigger>
                      <SelectContent>
                        {payableMembers.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name} ({m.memberId})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Receiver (Admin) Select */}
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold">গ্রহণকারী অ্যাডমিন *</Label>
                    {isAdminOnly ? (
                      <Input value={user?.name || ""} disabled className="h-9 bg-muted" />
                    ) : (
                      <Select value={selectedReceiver} onValueChange={setSelectedReceiver}>
                        <SelectTrigger><SelectValue placeholder="অ্যাডমিন বাছাই করুন" /></SelectTrigger>
                        <SelectContent>
                          {adminMembers.map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                              {m.name} ({m.memberId})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    <p className="text-[11px] text-muted-foreground">যে অ্যাডমিন টাকা গ্রহণ করেছেন তাকে সিলেক্ট করুন</p>
                  </div>

                  {selectedMemberId && (
                    <>
                      {/* Member Dues Summary */}
                      {memberDuesSummary && memberDuesSummary.totalDue > 0 && (
                        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-2">
                          <h4 className="text-sm font-semibold text-destructive flex items-center gap-1.5">
                            <XCircle className="h-4 w-4" />
                            বকেয়া সারসংক্ষেপ — {memberDuesSummary.groupName}
                          </h4>
                          <div className="space-y-1 text-xs">
                            {memberDuesSummary.monthlyDue > 0 && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">মাসিক বকেয়া ({memberDuesSummary.unpaidMonthCount} মাস):</span>
                                <span className="font-semibold text-destructive">৳{memberDuesSummary.monthlyDue.toLocaleString("bn-BD")}</span>
                              </div>
                            )}
                            {memberDuesSummary.annualDue > 0 && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">বাৎসরিক বকেয়া:</span>
                                <span className="font-semibold text-destructive">৳{memberDuesSummary.annualDue.toLocaleString("bn-BD")}</span>
                              </div>
                            )}
                            {memberDuesSummary.specialDue > 0 && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">বিশেষ চাঁদা বকেয়া:</span>
                                <span className="font-semibold text-destructive">৳{memberDuesSummary.specialDue.toLocaleString("bn-BD")}</span>
                              </div>
                            )}
                            <div className="flex justify-between border-t border-destructive/20 pt-1 mt-1">
                              <span className="font-semibold text-foreground">মোট বকেয়া:</span>
                              <span className="font-bold text-destructive">৳{memberDuesSummary.totalDue.toLocaleString("bn-BD")}</span>
                            </div>
                          </div>
                        </div>
                      )}
                      {/* Section 1: Monthly Dues */}
                      <div className="rounded-lg border border-border/60 p-3 space-y-3 bg-secondary/20">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                          <CalendarDays className="h-4 w-4 text-primary" />
                          মাসিক চাঁদা
                          <span className="text-[10px] text-muted-foreground font-normal">(ঐচ্ছিক)</span>
                        </h4>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label className="text-xs">কোন মাস থেকে</Label>
                            <Select value={monthFrom} onValueChange={(v) => { setMonthFrom(v); if (monthTo && monthOptions.findIndex(m => m.label === v) > monthOptions.findIndex(m => m.label === monthTo)) setMonthTo(v); }}>
                              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="মাস থেকে" /></SelectTrigger>
                              <SelectContent>
                                {monthOptions.map((m) => (
                                  <SelectItem key={m.label} value={m.label} className="text-xs">
                                    <span className="flex items-center gap-1.5">
                                      {m.label}
                                      {paidMonthsSet.has(m.label) && <CheckCircle2 className="h-3.5 w-3.5 text-green-500 inline-block" />}
                                    </span>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">কোন মাস পর্যন্ত</Label>
                            <Select value={monthTo} onValueChange={setMonthTo}>
                              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="মাস পর্যন্ত" /></SelectTrigger>
                              <SelectContent>
                                {monthToOptions.map((m) => (
                                  <SelectItem key={m.label} value={m.label} className="text-xs">
                                    <span className="flex items-center gap-1.5">
                                      {m.label}
                                      {paidMonthsSet.has(m.label) && <CheckCircle2 className="h-3.5 w-3.5 text-green-500 inline-block" />}
                                    </span>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        {/* Warning for already-paid months in selected range */}
                        {(() => {
                          if (!monthFrom || !monthTo || selectedMonthCount === 0) return null;
                          const fromIdx = monthOptions.findIndex(m => m.label === monthFrom);
                          const toIdx = monthOptions.findIndex(m => m.label === monthTo);
                          if (fromIdx < 0 || toIdx < 0) return null;
                          const paidInRange = monthOptions.slice(fromIdx, toIdx + 1).filter(m => paidMonthsSet.has(m.label));
                          if (paidInRange.length === 0) return null;
                          return (
                            <div className="rounded-md bg-yellow-500/10 border border-yellow-500/30 p-2 flex items-start gap-2">
                              <AlertTriangle className="h-4 w-4 text-yellow-600 shrink-0 mt-0.5" />
                              <p className="text-[11px] text-yellow-700 dark:text-yellow-400">
                                ⚠️ নির্বাচিত রেঞ্জে {paidInRange.length}টি মাস পূর্বে পরিশোধিত: {paidInRange.map(m => m.label).join(", ")}। পুনরায় রেকর্ড করলে ডুপ্লিকেট হবে।
                              </p>
                            </div>
                          );
                        })()}
                        <div className="space-y-1">
                          <Label className="text-xs">মোট টাকা (৳) {autoCalculatedAmount > 0 && <span className="text-muted-foreground font-normal">(স্বয়ংক্রিয়)</span>}</Label>
                          <Input
                            type="number"
                            placeholder="0"
                            value={monthlyAmount}
                            onChange={(e) => setMonthlyAmount(e.target.value)}
                            className="h-9"
                          />
                        </div>
                        {selectedMonthCount > 0 && monthlyAmount && (
                          <p className="text-[11px] text-muted-foreground bg-primary/5 rounded px-2 py-1">
                            {selectedMonthCount}টি মাস = ৳{Number(monthlyAmount).toLocaleString("bn-BD")} (প্রতি মাসে সেকশন রেট অনুযায়ী)
                          </p>
                        )}
                      </div>

                      {/* Section 2: Annual Dues */}
                      <div className="rounded-lg border border-border/60 p-3 space-y-3 bg-secondary/20">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                          <CalendarDays className="h-4 w-4 text-accent" />
                          বাৎসরিক এককালীন চাঁদা
                          <span className="text-[10px] text-muted-foreground font-normal">(ঐচ্ছিক)</span>
                        </h4>
                        <div className="space-y-1">
                          <Label className="text-xs">টাকার পরিমাণ (৳)</Label>
                          <Input
                            type="number"
                            placeholder="0"
                            value={annualAmount}
                            onChange={(e) => setAnnualAmount(e.target.value)}
                            className="h-9"
                          />
                        </div>
                      </div>

                      {/* Section 3: Special Dues */}
                      {specialDefs.length > 0 && (
                        <div className="rounded-lg border border-border/60 p-3 space-y-3 bg-secondary/20">
                          <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                            <CalendarDays className="h-4 w-4 text-warning" />
                            বিশেষ এককালীন চাঁদা
                            <span className="text-[10px] text-muted-foreground font-normal">(ঐচ্ছিক)</span>
                          </h4>
                          {specialDefs.map((def) => (
                            <div key={def.id} className="space-y-1">
                              <Label className="text-xs">{def.title} (লক্ষ্যমাত্রা: ৳{def.amount})</Label>
                              <Input
                                type="number"
                                placeholder="0"
                                value={specialAmounts[def.id] || ""}
                                onChange={(e) => setSpecialAmounts(prev => ({ ...prev, [def.id]: e.target.value }))}
                                className="h-9"
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Receipt Number with Auto-Lookup */}
                      <div className="space-y-1.5">
                        <Label className="text-sm font-semibold">রিসিপ্ট নম্বর</Label>
                        <div className="flex gap-1">
                          <Input
                            placeholder="রিসিপ্ট/ভাউচার নম্বর"
                            value={receiptNumber}
                            onChange={(e) => {
                              const val = e.target.value;
                              setReceiptNumber(val);
                            }}
                            onBlur={async () => {
                              const trimmed = receiptNumber.trim();
                              if (!trimmed) return;
                              try {
                                const result = await lookupReceipt(trimmed);
                                if (result.found && result.receiptUrl) {
                                  setReceiptUrl(result.receiptUrl);
                                  toast({ title: "রিসিপ্ট পাওয়া গেছে", description: "রিসিপ্ট ছবি স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে।" });
                                }
                              } catch {}
                            }}
                            className="h-9"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="shrink-0 h-9 px-2"
                            disabled={!receiptNumber.trim()}
                            onClick={async () => {
                              try {
                                const result = await lookupReceipt(receiptNumber.trim());
                                if (result.found && result.receiptUrl) {
                                  setReceiptUrl(result.receiptUrl);
                                  toast({ title: "রিসিপ্ট পাওয়া গেছে", description: "রিসিপ্ট ছবি স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে।" });
                                } else {
                                  toast({ title: "পাওয়া যায়নি", description: "এই নম্বরে কোনো রিসিপ্ট নেই।", variant: "destructive" });
                                }
                              } catch {}
                            }}
                          >
                            <Search className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      {/* Receipt Upload - REQUIRED */}
                      <div className="space-y-1.5">
                        <Label className="text-sm font-semibold text-destructive flex items-center gap-1">
                          <Upload className="h-3.5 w-3.5" />
                          রিসিপ্ট আপলোড করুন *
                        </Label>
                        <FileUpload
                          label=""
                          currentUrl={receiptUrl}
                          onUploadComplete={setReceiptUrl}
                          memberId={selectedMemberId}
                          fileType="receipt"
                        />
                        {!receiptUrl && (
                          <p className="text-[11px] text-destructive">রিসিপ্ট ছাড়া পেমেন্ট রেকর্ড করা যাবে না।</p>
                        )}
                      </div>

                      {/* Total Summary */}
                      {grandTotal > 0 && (
                        <div className="rounded-lg bg-primary/10 border border-primary/20 p-3">
                          <div className="space-y-1 text-xs">
                            {totalMonthly > 0 && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">মাসিক চাঁদা:</span>
                                <span className="font-medium">৳{totalMonthly}</span>
                              </div>
                            )}
                            {totalAnnual > 0 && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">বাৎসরিক এককালীন:</span>
                                <span className="font-medium">৳{totalAnnual}</span>
                              </div>
                            )}
                            {totalSpecial > 0 && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">বিশেষ এককালীন:</span>
                                <span className="font-medium">৳{totalSpecial}</span>
                              </div>
                            )}
                            <div className="flex justify-between border-t border-primary/20 pt-1 mt-1">
                              <span className="font-bold text-foreground">সর্বমোট:</span>
                              <span className="font-bold text-primary text-sm">৳{grandTotal}</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Submit */}
                      <Button
                        onClick={handleSubmitPayment}
                        className="w-full h-11"
                        disabled={isSubmitting || !receiptUrl}
                      >
                        {isSubmitting ? (
                          <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> সেভ হচ্ছে...</>
                        ) : (
                          <><CheckCircle2 className="h-4 w-4 mr-2" /> পেমেন্ট রেকর্ড করুন</>
                        )}
                      </Button>
                    </>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {/* Search box for payment records */}
        {!isLoading && paymentRecords.length > 0 && (
          <div className="mb-3 relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="নাম, রিসিপ্ট নম্বর বা তারিখ দিয়ে খুঁজুন..."
              className="h-9 pl-9 text-xs"
              value={paymentSearch}
              onChange={(e) => setPaymentSearch(e.target.value)}
            />
          </div>
        )}

        {/* Loading */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="ml-2 text-sm text-muted-foreground">লোড হচ্ছে...</span>
          </div>
        )}

        {/* Payment Records List */}
        {!isLoading && (
          <div className="space-y-3">
            {paymentRecords
              .filter((r) => {
                if (!paymentSearch) return true;
                const q = paymentSearch.toLowerCase();
                return (
                  (r.memberName || "").toLowerCase().includes(q) ||
                  (r.receiptNumber || "").toLowerCase().includes(q) ||
                  (r.paidDate || "").includes(q) ||
                  (r.receiver || "").toLowerCase().includes(q)
                );
              })
              .sort((a, b) => {
                const mA = members.find(m => m.id === a.memberId || m.name === a.memberName);
                const mB = members.find(m => m.id === b.memberId || m.name === b.memberName);
                const roleOrder: Record<string, number> = { administrator: 0, admin: 0, member: 1 };
                const statusOrder: Record<string, number> = { active: 1, inactive: 2, leave: 3 };
                const rA = roleOrder[mA?.role || "member"] ?? 1;
                const rB = roleOrder[mB?.role || "member"] ?? 1;
                if (rA !== rB) return rA - rB;
                const sA = statusOrder[(mA as any)?.memberStatus || "active"] ?? 1;
                const sB = statusOrder[(mB as any)?.memberStatus || "active"] ?? 1;
                if (sA !== sB) return sA - sB;
                const idA = parseInt(mA?.memberId || "9999", 10);
                const idB = parseInt(mB?.memberId || "9999", 10);
                return idA - idB;
              })
              .map((record) => (
              <div
                key={record.id}
                className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in"
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <span className="text-sm font-semibold text-foreground">{record.memberName}</span>
                    <div className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5">
                      <CalendarDays className="h-3 w-3" />
                      <span>{formatBDShortDate(record.paidDate)}</span>
                      {record.receiver && <span>• {record.receiver}</span>}
                      {record.receiptNumber && <span>• রি#{record.receiptNumber}</span>}
                    </div>
                  </div>
                  <span className="text-lg font-bold text-primary">৳{record.grandTotal}</span>
                </div>

                {/* Summary badges */}
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {Number(record.monthlyAmount) > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-medium">
                      মাসিক ৳{record.monthlyAmount}
                      {record.monthCount > 0 && <span className="text-muted-foreground">({record.monthCount} মাস)</span>}
                    </span>
                  )}
                  {Number(record.annualAmount) > 0 && (
                    <span className="inline-flex items-center rounded-full bg-accent/10 text-accent px-2 py-0.5 text-[10px] font-medium">
                      বাৎসরিক ৳{record.annualAmount}
                    </span>
                  )}
                  {record.specialAmounts && Object.keys(record.specialAmounts).length > 0 && Object.values(record.specialAmounts).some(v => Number(v) > 0) && (
                    <span className="inline-flex items-center rounded-full bg-warning/10 text-warning px-2 py-0.5 text-[10px] font-medium">
                      বিশেষ ৳{Object.values(record.specialAmounts).reduce((s, v) => s + Number(v), 0)}
                    </span>
                  )}
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 h-8 text-xs"
                    onClick={() => setViewRecord(record)}
                  >
                    <Eye className="h-3.5 w-3.5 mr-1" /> বিস্তারিত
                  </Button>
                  {admin && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
                      onClick={() => setDeleteConfirm(record.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}

            {paymentRecords.length === 0 && !isLoading && (
              <div className="text-center py-12">
                <Receipt className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">
                  {configured ? "কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি" : "Google Sheets সংযুক্ত করুন"}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* View Record Detail Dialog */}
      <Dialog open={!!viewRecord} onOpenChange={(open) => { if (!open) setViewRecord(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-primary" />
              পেমেন্ট বিবরণ
            </DialogTitle>
          </DialogHeader>
          {viewRecord && (
            <div className="space-y-4 pt-2">
              {/* Member info */}
              <div className="rounded-lg bg-secondary/30 p-3 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground">সদস্যের নাম</span>
                  <span className="text-sm font-semibold">{viewRecord.memberName}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground">তারিখ</span>
                  <span className="text-sm">{formatBDShortDate(viewRecord.paidDate)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground">গ্রহণকারী</span>
                  <span className="text-sm">{viewRecord.receiver}</span>
                </div>
                {viewRecord.receiptNumber && (
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">রিসিপ্ট নম্বর</span>
                    <span className="text-sm font-mono">{viewRecord.receiptNumber}</span>
                  </div>
                )}
              </div>

              {/* Payment breakdown */}
              <div className="rounded-lg border border-border/60 p-3 space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">পেমেন্ট বিভাজন</h4>

                {Number(viewRecord.monthlyAmount) > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="text-foreground">মাসিক চাঁদা</span>
                      <span className="font-semibold">৳{viewRecord.monthlyAmount}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {viewRecord.monthFrom} — {viewRecord.monthTo} ({viewRecord.monthCount} মাস × ৳{viewRecord.perMonthAmount})
                    </p>
                  </div>
                )}

                {Number(viewRecord.annualAmount) > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-foreground">বাৎসরিক এককালীন</span>
                    <span className="font-semibold">৳{viewRecord.annualAmount}</span>
                  </div>
                )}

                {viewRecord.specialAmounts && Object.entries(viewRecord.specialAmounts).map(([title, amount]) => (
                  Number(amount) > 0 && (
                    <div key={title} className="flex justify-between text-sm">
                      <span className="text-foreground">{title}</span>
                      <span className="font-semibold">৳{amount}</span>
                    </div>
                  )
                ))}

                <div className="flex justify-between border-t border-border/60 pt-2 mt-2">
                  <span className="font-bold text-foreground">সর্বমোট</span>
                  <span className="font-bold text-primary text-lg">৳{viewRecord.grandTotal}</span>
                </div>
              </div>

              {/* Receipt Image */}
              {viewRecord.receiptUrl && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                    <Image className="h-3.5 w-3.5" />
                    রিসিপ্ট
                  </h4>
                  <div className="rounded-lg border border-border/60 overflow-hidden bg-secondary/20">
                    <img
                      src={getDriveImageUrl(viewRecord.receiptUrl)}
                      alt="রিসিপ্ট"
                      className="w-full max-h-[400px] object-contain"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                    <a
                      href={viewRecord.receiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-center text-xs text-primary py-2 hover:underline"
                    >
                      রিসিপ্ট খুলুন ↗
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation with Options */}
      <AlertDialog open={!!deleteConfirm} onOpenChange={(open) => { if (!open) { setDeleteConfirm(null); setDeleteWithReversal(true); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              পেমেন্ট রেকর্ড মুছবেন?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                {(() => {
                  const rec = paymentRecords.find(r => r.id === deleteConfirm);
                  if (!rec) return null;
                  const specials = typeof rec.specialAmounts === "string"
                    ? (() => { try { return JSON.parse(rec.specialAmounts); } catch { return {}; } })()
                    : (rec.specialAmounts || {});
                  return (
                    <div className="rounded-lg border border-border/50 bg-muted/30 p-3 text-xs space-y-1">
                      <p className="font-semibold text-foreground">{rec.memberName} — রিসিপ্ট #{rec.receiptNumber || "N/A"}</p>
                      {rec.monthlyAmount > 0 && <p>মাসিক চাঁদা: ৳{rec.monthlyAmount} ({rec.monthFrom} — {rec.monthTo || rec.monthFrom})</p>}
                      {rec.annualAmount > 0 && <p>বাৎসরিক চাঁদা: ৳{rec.annualAmount}</p>}
                      {Object.entries(specials).map(([title, amt]) => Number(amt) > 0 && (
                        <p key={title}>{title}: ৳{Number(amt)}</p>
                      ))}
                    </div>
                  );
                })()}

                <div className="space-y-2">
                  <label className="flex items-start gap-3 rounded-lg border-2 border-destructive/30 bg-destructive/5 p-3 cursor-pointer">
                    <input
                      type="radio"
                      name="deleteMode"
                      checked={deleteWithReversal}
                      onChange={() => setDeleteWithReversal(true)}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="text-sm font-semibold text-destructive">চাঁদাসহ মুছুন (প্রস্তাবিত)</p>
                      <p className="text-xs text-muted-foreground">রেকর্ডটি মুছবে এবং সংশ্লিষ্ট মাসিক/বাৎসরিক/বিশেষ চাঁদার জমা রিভার্স করবে।</p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 rounded-lg border border-border/50 bg-muted/10 p-3 cursor-pointer">
                    <input
                      type="radio"
                      name="deleteMode"
                      checked={!deleteWithReversal}
                      onChange={() => setDeleteWithReversal(false)}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="text-sm font-semibold text-foreground">শুধু রেকর্ড মুছুন</p>
                      <p className="text-xs text-muted-foreground">শুধু পেমেন্ট রেকর্ডটি মুছবে। সদস্যের চাঁদার হিসাব অপরিবর্তিত থাকবে।</p>
                    </div>
                  </label>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>বাতিল</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeleting}
              onClick={() => deleteConfirm && handleDeleteRecord(deleteConfirm, deleteWithReversal)}
            >
              {isDeleting ? (
                <><Loader2 className="h-4 w-4 mr-1 animate-spin" /> মুছছে...</>
              ) : (
                deleteWithReversal ? "চাঁদাসহ মুছুন" : "শুধু রেকর্ড মুছুন"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BottomNav />
    </div>
  );
};

export default Payments;
