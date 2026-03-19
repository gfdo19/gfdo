import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, CheckCircle2, Clock, XCircle, Loader2, Users, TrendingUp, Edit3, Building2, Save, Eye, EyeOff, FileText, Image, Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { getMonthlyDues, getMemberSummary, isConfigured, getMembers, getPaymentRecords, getAnnualDues, getSpecialDues, getSpecialDueDefinitions, getGroups, getScriptUrl, setScriptUrl, updateMember, getSettings } from "@/lib/googleSheets";
import { getAuth, clearAuth, isAdmin, saveAuth } from "@/lib/auth";
import { calculateTotalMonthlyDue } from "@/lib/duesCalculation";
import { getTotalDuePaidAmount } from "@/lib/duePayments";
import { getDriveImageUrl } from "@/lib/driveImage";
import { formatBDShortDate } from "@/lib/dateUtils";
import { sortByReceiptNumber } from "@/lib/receiptSort";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import StatCard from "@/components/StatCard";
import MonthlyDuesGrid from "@/components/MonthlyDuesGrid";
import AnnualDuesCard from "@/components/AnnualDuesCard";
import SpecialDuesCard from "@/components/SpecialDuesCard";
import PaymentRequestForm from "@/components/PaymentRequestForm";
import InvoiceDownload from "@/components/InvoiceDownload";
import AllInvoicesDownload from "@/components/AllInvoicesDownload";
import FileUpload from "@/components/FileUpload";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";

const SAMITI_CODE_KEY = "samiti_code";
const SAMITI_REGISTRY_KEY = "samiti_registry_local";

const statusMap = {
  paid: { icon: CheckCircle2, label: "পরিশোধিত", color: "text-success" },
  pending: { icon: Clock, label: "অপেক্ষমাণ", color: "text-accent" },
  unpaid: { icon: XCircle, label: "বাকি", color: "text-destructive" },
};

// ============ Administrator Profile ============
const AdministratorProfile = ({ user, onLogout }: { user: any; onLogout: () => void }) => {
  const [activeEditor, setActiveEditor] = useState<"admin" | "samiti" | null>(null);

  // Admin editor state
  const [adminName, setAdminName] = useState(user.name);
  const [adminPhone, setAdminPhone] = useState(user.phone || "");
  const [adminEmail, setAdminEmail] = useState(user.email || "");
  const [adminUsername, setAdminUsername] = useState(user.username || "");
  const [adminPassword, setAdminPassword] = useState(user.password || "");
  const [showPassword, setShowPassword] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);

  // Samiti editor state
  const currentCode = localStorage.getItem(SAMITI_CODE_KEY) || "";
  const [samitiName, setSamitiName] = useState("");
  const [samitiCode, setSamitiCode] = useState(currentCode);
  const [scriptUrl, setScriptUrlVal] = useState(getScriptUrl());
  const [samitiLogo, setSamitiLogo] = useState(localStorage.getItem("samiti_logo") || "");
  const [savingSamiti, setSavingSamiti] = useState(false);
  const [samitiLoaded, setSamitiLoaded] = useState(false);

  // Samiti data loaded from local state
  useEffect(() => {
    if (!samitiLoaded) {
      setSamitiName(localStorage.getItem("samiti_name_local") || "আমার সমিতি");
      setSamitiCode(currentCode);
      setScriptUrlVal(getScriptUrl());
      setSamitiLogo(localStorage.getItem("samiti_logo") || "");
      setSamitiLoaded(true);
    }
  }, [currentCode, samitiLoaded]);

  const handleSaveAdmin = async () => {
    setSavingAdmin(true);
    try {
      // Update in Google Sheets
      if (isConfigured()) {
        await updateMember(user.id, {
          name: adminName,
          phone: adminPhone,
          email: adminEmail,
          username: adminUsername,
          password: adminPassword,
        });
      }
      // Update local auth
      const updatedUser = { ...user, name: adminName, phone: adminPhone, email: adminEmail, username: adminUsername, password: adminPassword };
      saveAuth(updatedUser);
      toast.success("অ্যাডমিনিস্ট্রেটর তথ্য আপডেট হয়েছে");
      setActiveEditor(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "আপডেট করতে সমস্যা হয়েছে");
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleSaveSamiti = async () => {
    if (!samitiName.trim() || !samitiCode.trim() || !scriptUrl.trim()) {
      toast.error("সব তথ্য পূরণ করুন");
      return;
    }
    setSavingSamiti(true);
    try {
      // Update local registry
      const localRegistry = JSON.parse(localStorage.getItem(SAMITI_REGISTRY_KEY) || "{}");
      localRegistry[samitiCode.toUpperCase().trim()] = scriptUrl.trim();
      localStorage.setItem(SAMITI_REGISTRY_KEY, JSON.stringify(localRegistry));
      localStorage.setItem("samiti_name_local", samitiName.trim());
      if (samitiLogo.trim()) {
        localStorage.setItem("samiti_logo", samitiLogo.trim());
      } else {
        localStorage.removeItem("samiti_logo");
      }
      // Update local
      setScriptUrl(scriptUrl.trim());
      localStorage.setItem(SAMITI_CODE_KEY, samitiCode.toUpperCase().trim());
      toast.success("সমিতির তথ্য আপডেট হয়েছে");
      setActiveEditor(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "আপডেট করতে সমস্যা হয়েছে");
    } finally {
      setSavingSamiti(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="অ্যাডমিনিস্ট্রেটর" />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Profile Card */}
        <div className="mb-4 rounded-xl bg-card p-5 shadow-sm border border-border/50 animate-fade-in">
          <div className="flex items-center gap-4">
            {user.photo ? (
              <img src={getDriveImageUrl(user.photo)} alt={user.name} className="h-16 w-16 rounded-full object-cover border-2 border-primary/20" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full gradient-primary text-xl font-bold text-primary-foreground">
                {user.avatar || user.name.charAt(0)}
              </div>
            )}
            <div>
              <h2 className="text-lg font-bold text-foreground">{user.name}</h2>
              <p className="text-sm text-muted-foreground">{user.phone}</p>
              <p className="text-xs text-primary font-medium">অ্যাডমিনিস্ট্রেটর</p>
            </div>
          </div>
        </div>

        {/* Editor Buttons */}
        {!activeEditor && (
          <div className="space-y-3 animate-fade-in">
            <button
              onClick={() => setActiveEditor("admin")}
              className="w-full flex items-center gap-4 rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/30 transition-all"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
                <Edit3 className="h-5 w-5 text-primary" />
              </div>
              <div className="text-left">
                <p className="text-sm font-semibold text-foreground">অ্যাডমিনিস্ট্রেটর এডিটর</p>
                <p className="text-xs text-muted-foreground">নাম, ফোন, ইমেইল, ইউজারনেম, পাসওয়ার্ড পরিবর্তন</p>
              </div>
            </button>

            <button
              onClick={() => setActiveEditor("samiti")}
              className="w-full flex items-center gap-4 rounded-xl bg-card p-4 shadow-sm border border-border/50 hover:border-primary/30 transition-all"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/10">
                <Building2 className="h-5 w-5 text-accent" />
              </div>
              <div className="text-left">
                <p className="text-sm font-semibold text-foreground">সমিতি এডিটর</p>
                <p className="text-xs text-muted-foreground">সমিতির নাম, কোড, Script URL পরিবর্তন</p>
              </div>
            </button>
          </div>
        )}

        {/* Admin Editor */}
        {activeEditor === "admin" && (
          <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 animate-fade-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Edit3 className="h-4 w-4 text-primary" />
                অ্যাডমিনিস্ট্রেটর এডিটর
              </h3>
              <button onClick={() => setActiveEditor(null)} className="text-xs text-muted-foreground hover:text-foreground">বাতিল</button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">নাম</Label>
                <Input value={adminName} onChange={(e) => setAdminName(e.target.value)} className="h-10" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">ফোন নম্বর</Label>
                <Input value={adminPhone} onChange={(e) => setAdminPhone(e.target.value)} className="h-10" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">ইমেইল</Label>
                <Input value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} className="h-10" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">ইউজারনেম</Label>
                <Input value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} className="h-10" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">পাসওয়ার্ড</Label>
                <div className="relative">
                  <Input type={showPassword ? "text" : "password"} value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className="h-10 pr-10" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <Button onClick={handleSaveAdmin} className="w-full h-10" disabled={savingAdmin}>
                {savingAdmin ? "সেভ হচ্ছে..." : <><Save className="h-4 w-4 mr-2" /> সেভ করুন</>}
              </Button>
            </div>
          </div>
        )}

        {/* Samiti Editor */}
        {activeEditor === "samiti" && (
          <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 animate-fade-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Building2 className="h-4 w-4 text-accent" />
                সমিতি এডিটর
              </h3>
              <button onClick={() => setActiveEditor(null)} className="text-xs text-muted-foreground hover:text-foreground">বাতিল</button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">সমিতির নাম</Label>
                <Input value={samitiName} onChange={(e) => setSamitiName(e.target.value)} className="h-10" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">সমিতি কোড</Label>
                <Input value={samitiCode} onChange={(e) => setSamitiCode(e.target.value.toUpperCase())} className="h-10 font-mono uppercase" />
                <p className="text-[10px] text-muted-foreground">সদস্যরা এই কোড দিয়ে লগইন করবে</p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Google Apps Script URL</Label>
                <Input value={scriptUrl} onChange={(e) => setScriptUrlVal(e.target.value)} className="h-10 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs flex items-center gap-1"><Upload className="h-3 w-3" /> সমিতির লোগো</Label>
                {samitiLogo && (
                  <div className="flex items-center gap-3 mb-2">
                    <img
                      src={getDriveImageUrl(samitiLogo)}
                      alt="লোগো"
                      className="h-14 w-14 rounded-full object-cover border border-border shadow-sm"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                    />
                    <Button variant="outline" size="sm" className="text-xs h-7" onClick={() => setSamitiLogo("")}>সরান</Button>
                  </div>
                )}
                <FileUpload
                  label=""
                  currentUrl={samitiLogo}
                  onUploadComplete={(url) => setSamitiLogo(url)}
                  memberId="samiti"
                  fileType="photo"
                />
                <p className="text-[10px] text-muted-foreground">লগইন, হেডার ও রিপোর্টে এই লোগো দেখাবে</p>
              </div>
              <Button onClick={handleSaveSamiti} className="w-full h-10" disabled={savingSamiti}>
                {savingSamiti ? "সেভ হচ্ছে..." : <><Save className="h-4 w-4 mr-2" /> সেভ করুন</>}
              </Button>
            </div>
          </div>
        )}

        {/* Logout */}
        <button
          onClick={onLogout}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-destructive/10 py-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive/20"
        >
          <LogOut className="h-4 w-4" />
          লগআউট
        </button>
      </div>

      <BottomNav />
    </div>
  );
};

// ============ Member/Admin Profile (original) ============
const MemberAdminProfile = ({ user }: { user: any }) => {
  const navigate = useNavigate();
  const configured = isConfigured();
  const adminOnly = isAdmin() && user?.role === "admin";
  const [activeTab, setActiveTab] = useState<"monthly" | "annual" | "special" | "receipts">("monthly");
  const [viewImageUrl, setViewImageUrl] = useState<string | null>(null);
  const [viewImageTitle, setViewImageTitle] = useState("");

  // Member data
  const { data: allMembers = [] } = useQuery({
    queryKey: ["members"],
    queryFn: () => getMembers(),
    enabled: configured && adminOnly,
  });

  const adminMembers = allMembers.filter(m => m.assignedAdmin === user?.id);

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

  const { data: annualDues = [] } = useQuery({
    queryKey: ["memberAnnualDues", user?.id],
    queryFn: () => getAnnualDues(user!.id),
    enabled: configured && !!user?.id,
  });

  const { data: specialDues = [] } = useQuery({
    queryKey: ["memberSpecialDues", user?.id],
    queryFn: () => getSpecialDues(user!.id),
    enabled: configured && !!user?.id,
  });

  const { data: specialDueDefinitions = [] } = useQuery({
    queryKey: ["specialDueDefinitions"],
    queryFn: getSpecialDueDefinitions,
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

  const samitiCode = localStorage.getItem("samiti_code") || "";

  const { data: adminPaymentRecords = [] } = useQuery({
    queryKey: ["adminPaymentRecords", user?.id],
    queryFn: async () => {
      const allPayments = await getPaymentRecords();
      return allPayments.filter(p => adminMembers.some(m => m.id === p.memberId));
    },
    enabled: configured && adminOnly && adminMembers.length > 0,
  });

  // My own payment records for receipt history
  const { data: myPaymentRecords = [] } = useQuery({
    queryKey: ["myPaymentRecords", user?.id],
    queryFn: () => getPaymentRecords(user!.id),
    enabled: configured && !!user?.id,
  });

  const totalMonthlyPaidSafe = monthlyDues
    .filter((d) => d.status === "paid")
    .reduce((sum, d) => sum + Number(d.amount || 0), 0);
  const totalAnnualPaidSafe = getTotalDuePaidAmount(annualDues);
  const totalSpecialPaidSafe = getTotalDuePaidAmount(specialDues);

  const adminSummary = adminPaymentRecords.reduce(
    (acc, record) => ({
      totalCollected: acc.totalCollected + Number(record.grandTotal || 0),
      monthlyCount: acc.monthlyCount + Number(record.monthCount || 0),
      annualCount: acc.annualCount + (Number(record.annualAmount || 0) > 0 ? 1 : 0),
      specialCount: acc.specialCount + (Object.keys(typeof record.specialAmounts === "string" ? (() => { try { return JSON.parse(record.specialAmounts); } catch { return {}; } })() : (record.specialAmounts || {})).length),
    }),
    { totalCollected: 0, monthlyCount: 0, annualCount: 0, specialCount: 0 }
  );

  const handleLogout = () => {
    clearAuth();
    navigate("/");
  };

  const handleImageView = (url: string, title: string) => {
    setViewImageUrl(getDriveImageUrl(url));
    setViewImageTitle(title);
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="আমার প্রোফাইল" />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Profile Card */}
        <div className="mb-4 rounded-xl bg-card p-5 shadow-sm border border-border/50 animate-fade-in">
          <div className="flex items-center gap-4">
            {user.photo ? (
              <img src={getDriveImageUrl(user.photo)} alt={user.name} className="h-16 w-16 rounded-full object-cover border-2 border-primary/20" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full gradient-primary text-xl font-bold text-primary-foreground">
                {user.avatar || user.name.charAt(0)}
              </div>
            )}
            <div>
              <h2 className="text-lg font-bold text-foreground">{user.name}</h2>
              <p className="text-sm text-muted-foreground">{user.phone}</p>
              <div className="flex items-center gap-2 mt-0.5">
                <Badge className="text-[10px]">
                  {user.designation && user.designation !== "সাধারণ সদস্য" ? user.designation : (user.role === "admin" ? "অ্যাডমিন" : "সদস্য")}
                </Badge>
                {(user.shares || 1) > 1 && (
                  <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary">{user.shares} শেয়ার</Badge>
                )}
                <span className="text-xs text-primary font-medium">{user.memberGroup || (user.group?.includes(",") ? user.group.split(",")[0].trim() : user.group)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Summary */}
         {(() => {
           const effectiveGroup = user?.memberGroup || (user?.group?.includes(",") ? user.group.split(",")[0].trim() : user?.group);
           const userGroup = groups.find(g => g.name === effectiveGroup);
            const groupStartDate = userGroup ? new Date(userGroup.startDate) : new Date();
            const now = new Date();
            const totalPossibleMonths = Math.max(0, (now.getFullYear() - groupStartDate.getFullYear()) * 12 + (now.getMonth() - groupStartDate.getMonth()) + 1);
            const paidMonths = monthlyDues.filter(d => d.status === "paid").length;
           const remainingMonths = Math.max(0, totalPossibleMonths - paidMonths);
           return (
             <div className="mb-4 grid grid-cols-2 gap-3">
               <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
                 <p className="text-lg font-bold text-primary">{paidMonths}</p>
                 <p className="text-[10px] text-muted-foreground">মাস পরিশোধিত</p>
               </div>
               <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
                 <p className="text-lg font-bold text-destructive">{remainingMonths}</p>
                 <p className="text-[10px] text-muted-foreground">মাস বাকি</p>
               </div>
             </div>
           );
         })()}
         
         <div className="mb-4 grid grid-cols-2 gap-3">
             <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
               <p className="text-lg font-bold text-foreground">৳{(totalMonthlyPaidSafe + totalAnnualPaidSafe + totalSpecialPaidSafe).toLocaleString("bn-BD")}</p>
               <p className="text-[10px] text-muted-foreground">সর্বমোট জমা</p>
             </div>
             <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
                <p className="text-lg font-bold text-destructive">৳{(() => {
                  const memberShares = user?.shares || 1;
                  const effGroup = user?.memberGroup || (user?.group?.includes(",") ? user.group.split(",")[0].trim() : user?.group);
                  const userGroup = groups.find(g => g.name === effGroup);
                  const groupStartDate = userGroup ? new Date(userGroup.startDate) : new Date();
                  const totalMonthlyDueAmount = userGroup ? calculateTotalMonthlyDue(groupStartDate, userGroup.monthlyRates) * memberShares : 0;
                  const monthlyDueRemaining = Math.max(0, totalMonthlyDueAmount - totalMonthlyPaidSafe);
                  // Annual: group rate × shares × expected years
                  const annualRate = (userGroup?.annualDueAmount || 0) * memberShares;
                  const sm = groupStartDate.getMonth();
                  const sy = groupStartDate.getFullYear();
                  const ffy = sm === 0 ? sy : sy + 1;
                  const cy = new Date().getFullYear();
                  const expYears = Math.max(0, cy - ffy + 1);
                  const totalAnnualExpected = annualRate * expYears;
                  const annualDue = Math.max(0, totalAnnualExpected - totalAnnualPaidSafe);
                  // Special: definitions × shares
                  const totalSpecialExpected = specialDueDefinitions.reduce((sum, def) => sum + (def.amount * memberShares), 0);
                  const specialDue = Math.max(0, totalSpecialExpected - totalSpecialPaidSafe);
                  return (monthlyDueRemaining + annualDue + specialDue).toLocaleString("bn-BD");
               })()}</p>
               <p className="text-[10px] text-muted-foreground">মোট বকেয়া</p>
             </div>
           </div>
           
          <div className="mb-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
              <p className="text-lg font-bold text-success">৳{totalAnnualPaidSafe.toLocaleString("bn-BD")}</p>
              <p className="text-[10px] text-muted-foreground">এককালীন জমা</p>
            </div>
            <div className="rounded-xl bg-card p-3 text-center shadow-sm border border-border/50">
              <p className="text-lg font-bold text-accent">৳{totalSpecialPaidSafe.toLocaleString("bn-BD")}</p>
              <p className="text-[10px] text-muted-foreground">বিশেষ চাঁদা</p>
            </div>
          </div>

        {/* Tabs */}
        <div className="mb-3 flex gap-2 overflow-x-auto">
          {([
            { key: "monthly" as const, label: "মাসিক" },
            { key: "annual" as const, label: "বাৎসরিক" },
            { key: "special" as const, label: "বিশেষ" },
            { key: "receipts" as const, label: "রিসিপ্ট" },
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

        {/* Tab Content */}
        {activeTab === "monthly" && (
          <div className="space-y-4 animate-fade-in">
           {(user.memberGroup || user.group) && groups.length > 0 && (
                <MonthlyDuesGrid
                  monthlyDues={monthlyDues}
                  memberGroup={user.memberGroup || (user.group?.includes(",") ? user.group.split(",")[0].trim() : user.group)}
                  groups={groups}
                 isAdmin={false}
                 memberShares={user.shares || 1}
               />
            )}
          </div>
        )}

        {activeTab === "receipts" && (
          <div className="animate-fade-in">
            <div className="rounded-xl bg-card shadow-sm border border-border/50 overflow-hidden">
              <div className="p-3 border-b border-border/50 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  পেমেন্ট রেকর্ড ({myPaymentRecords.length})
                </h3>
                <AllInvoicesDownload
                  records={myPaymentRecords}
                  orgName={settings?.orgName || ""}
                  samitiCode={samitiCode}
                  memberName={user?.name}
                />
              </div>
              {myPaymentRecords.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">কোনো পেমেন্ট রেকর্ড নেই</p>
              ) : (
                <div className="divide-y divide-border/30">
                  {[...myPaymentRecords].sort((a, b) => (b.paidDate || b.createdAt || "").localeCompare(a.paidDate || a.createdAt || "")).map((pr) => {
                    const specialAmounts = typeof pr.specialAmounts === "string" ? (() => { try { return JSON.parse(pr.specialAmounts); } catch { return {}; } })() : (pr.specialAmounts || {});
                    return (
                      <div key={pr.id} className="px-4 py-3">
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-foreground">রিসিপ্ট #{pr.receiptNumber || "—"}</p>
                            <p className="text-[11px] text-muted-foreground">{formatBDShortDate(pr.paidDate)} • গ্রহীতা: {pr.receiver || "—"}</p>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="text-sm font-bold text-success">৳{Number(pr.grandTotal || 0).toLocaleString("bn-BD")}</p>
                          </div>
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
                        <div className="mt-2 flex items-center gap-3">
                          {pr.receiptUrl && (
                            <button
                              onClick={() => handleImageView(pr.receiptUrl, `রিসিপ্ট #${pr.receiptNumber || "—"}`)}
                              className="text-[11px] text-primary hover:underline flex items-center gap-1"
                            >
                              <Image className="h-3 w-3" /> রিসিপ্ট দেখুন
                            </button>
                          )}
                          <InvoiceDownload
                            record={pr}
                            orgName={settings?.orgName || ""}
                            samitiCode={samitiCode}
                            memberName={user?.name}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "annual" && (
          <div className="animate-fade-in">
            <AnnualDuesCard annualDues={annualDues} memberGroup={user.memberGroup || (user.group?.includes(",") ? user.group.split(",")[0].trim() : user.group) || ""} groups={groups} isAdmin={false} memberId={user.id} memberShares={user.shares || 1} onImageView={handleImageView} />
          </div>
        )}

        {activeTab === "special" && (
          <div className="animate-fade-in">
            <SpecialDuesCard specialDues={specialDues} definitions={specialDueDefinitions} isAdmin={false} memberId={user.id} memberShares={user.shares || 1} onImageView={handleImageView} />
          </div>
        )}

        {/* Admin Dashboard Section */}
        {adminOnly && (
          <div className="mt-6 space-y-4 animate-fade-in">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              অ্যাডমিন সারসংক্ষেপ
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <StatCard icon={Users} label="সদস্য" value={adminMembers.length.toString()} variant="primary" />
              <StatCard icon={CheckCircle2} label="সংগৃহীত" value={`৳${adminSummary.totalCollected.toLocaleString("bn-BD")}`} variant="accent" />
            </div>
            <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50">
              <h4 className="mb-3 text-sm font-semibold text-foreground">আপনার সদস্য</h4>
              <div className="space-y-2">
                {adminMembers.map((member) => {
                  const memberPayments = adminPaymentRecords.filter(p => p.memberId === member.id);
                  const totalPaid = memberPayments.reduce((sum, p) => sum + Number(p.grandTotal || 0), 0);
                  return (
                    <div key={member.id} className="flex items-center justify-between rounded-lg bg-secondary/50 px-3 py-2.5 text-sm">
                      <div>
                        <p className="font-medium text-foreground">{member.name}</p>
                        <p className="text-[11px] text-muted-foreground">{member.phone}</p>
                      </div>
                      <p className="font-semibold text-foreground">৳{totalPaid.toLocaleString("bn-BD")}</p>
                    </div>
                  );
                })}
                {adminMembers.length === 0 && (
                  <p className="text-center text-sm text-muted-foreground py-3">কোনো সদস্য নেই</p>
                )}
              </div>
            </div>
            {adminPaymentRecords.length > 0 && (
              <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50">
                <h4 className="mb-3 text-sm font-semibold text-foreground">পেমেন্ট রেকর্ড</h4>
                <div className="space-y-2.5 max-h-64 overflow-y-auto">
                  {sortByReceiptNumber(adminPaymentRecords).map((record) => (
                    <div key={record.id} className="rounded-lg bg-secondary/50 px-3 py-2.5 text-sm">
                      <div className="flex items-center justify-between mb-1">
                        <p className="font-medium text-foreground">{record.memberName}</p>
                        <p className="font-semibold text-primary">৳{Number(record.grandTotal || 0).toLocaleString("bn-BD")}</p>
                      </div>
                      <p className="text-[11px] text-muted-foreground">{formatBDShortDate(record.paidDate)} • রিসিট #{record.receiptNumber}</p>
                      {(Number(record.monthCount || 0) > 0 || Number(record.annualAmount || 0) > 0 || Object.keys(typeof record.specialAmounts === "string" ? (() => { try { return JSON.parse(record.specialAmounts); } catch { return {}; } })() : (record.specialAmounts || {})).length > 0) && (
                        <div className="mt-1 text-[10px] text-muted-foreground">
                          {Number(record.monthCount || 0) > 0 && <span>মাসিক: {record.monthCount}টি • </span>}
                          {Number(record.annualAmount || 0) > 0 && <span>বাৎসরিক: ৳{Number(record.annualAmount || 0).toLocaleString("bn-BD")} • </span>}
                          {Object.keys(typeof record.specialAmounts === "string" ? (() => { try { return JSON.parse(record.specialAmounts); } catch { return {}; } })() : (record.specialAmounts || {})).length > 0 && <span>বিশেষ: {Object.keys(typeof record.specialAmounts === "string" ? (() => { try { return JSON.parse(record.specialAmounts); } catch { return {}; } })() : (record.specialAmounts || {})).length}টি</span>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Payment Request Button for Members */}
        {user.role === "member" && (
          <div className="mt-4">
            <PaymentRequestForm />
          </div>
        )}

        {/* Logout */}
        <button
          onClick={handleLogout}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-destructive/10 py-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive/20"
        >
          <LogOut className="h-4 w-4" />
          লগআউট
        </button>
      </div>

      {/* Image View Dialog */}
      {viewImageUrl && (
        <Dialog open={!!viewImageUrl} onOpenChange={() => setViewImageUrl(null)}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{viewImageTitle || "রিসিপ্ট"}</DialogTitle>
            </DialogHeader>
            <div className="rounded-lg overflow-hidden border border-border">
              <img src={viewImageUrl} alt={viewImageTitle} className="w-full object-contain max-h-[60vh]" />
            </div>
          </DialogContent>
        </Dialog>
      )}

      <BottomNav />
    </div>
  );
};

// ============ Main Profile Component ============
const Profile = () => {
  const navigate = useNavigate();
  const user = getAuth();

  const handleLogout = () => {
    clearAuth();
    navigate("/");
  };

  if (!user) {
    navigate("/");
    return null;
  }

  // Administrator gets a completely different profile
  if (user.role === "administrator") {
    return <AdministratorProfile user={user} onLogout={handleLogout} />;
  }

  // Admin and Member get the original profile
  return <MemberAdminProfile user={user} />;
};

export default Profile;