import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Settings as SettingsIcon, Save, CheckCircle2, Link, ArrowLeft, Copy, Check, Lock, Eye, EyeOff, ShieldCheck, Globe, Database, RefreshCw, ArrowRightLeft, Server, Wifi, XCircle, Download, Upload, KeyRound, Crown, ExternalLink, BookOpen, HardDrive, FileCode, Rocket, FolderDown, FileText, AlertTriangle, Info, ChevronDown, ChevronUp, ImageIcon, Bell, Clock, Send } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getScriptUrl, setScriptUrl, getRegistryUrl, setRegistryUrl, registerSamiti, getMembers, getMonthlyDues, getAnnualDues, getSpecialDues, getExpenses, getInvestments, getGroups, getNotifications, getPaymentRecords, getBankTransactions, getWithdrawals, getSpecialDueDefinitions, sheetsCall, isDualSyncEnabled, setDualSync } from "@/lib/googleSheets";
import { getBackendType, setBackendType, getMysqlApiUrl, setMysqlApiUrl, getMysqlApiToken, setMysqlApiToken, testMysqlConnection, isMysqlConfigured, importToMysql, exportFromMysql, syncToSheets, setAutoSync, getAutoSync, saveMysqlConfigToRegistry, getFileStorage, setFileStorage, resolveMysqlApiEndpoint, type BackendType, type FileStorageType } from "@/lib/backendService";
import { validateLicenseKey, setActiveLicense, getActiveLicense } from "@/lib/license";
import { toast } from "sonner";
import AutoSyncToggle from "@/components/AutoSyncToggle";

const OWNER_PASSWORD_KEY = "registry_owner_password";
const DEFAULT_OWNER_PASSWORD = "Owner@Registry!2024";

const Settings = () => {
  const navigate = useNavigate();
  const [url, setUrl] = useState(getScriptUrl());
  const [registryUrl, setRegistryUrlInput] = useState(getRegistryUrl());
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [registryUnlocked, setRegistryUnlocked] = useState(false);
  const [ownerPassword, setOwnerPassword] = useState("");
  const [showPasswordInput, setShowPasswordInput] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Backend switcher state
  const [backendType, setBackendTypeState] = useState<BackendType>(getBackendType());
  const [mysqlUrl, setMysqlUrl] = useState(getMysqlApiUrl());
  const [mysqlToken, setMysqlToken] = useState(getMysqlApiToken());
  const [mysqlTestStatus, setMysqlTestStatus] = useState<"idle" | "testing" | "ok" | "error">("idle");
  const [licenseKey, setLicenseKey] = useState(getActiveLicense() || "");
  const [licenseStatus, setLicenseStatus] = useState<"idle" | "valid" | "invalid">(getActiveLicense() ? "valid" : "idle");
  const [migrating, setMigrating] = useState(false);
  const [migrationProgress, setMigrationProgress] = useState("");
  const [fileStorage, setFileStorageState] = useState<FileStorageType>(getFileStorage());
  const [dualSyncOn, setDualSyncOn] = useState(isDualSyncEnabled());

  // Auto reminder state
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderDay, setReminderDay] = useState(1);
  const [reminderMessage, setReminderMessage] = useState("");
  const [reminderLoading, setReminderLoading] = useState(false);
  const [reminderSaving, setReminderSaving] = useState(false);
  const [testingSend, setTestingSend] = useState(false);

  // Secret page tab
  const [secretTab, setSecretTab] = useState<"registry" | "hosting" | "domain">("registry");

  const [copiedRegistry, setCopiedRegistry] = useState(false);

  const resolveActiveSamitiCode = async (): Promise<string> => {
    const currentCode = (localStorage.getItem("samiti_code") || "").trim().toUpperCase();
    const currentScriptUrl = (url.trim() || getScriptUrl() || "").trim();
    const activeRegistryUrl = registryUrl.trim() || getRegistryUrl() || "";

    if (!activeRegistryUrl || !currentScriptUrl) return currentCode;

    try {
      const allRows = await sheetsCall<any[]>("get_all", {}, activeRegistryUrl);
      const matchedRow = (allRows || []).find((row: any) => {
        const rowScriptUrl = String(row.script_url || row.scriptUrl || row["Script URL"] || "").trim();
        return rowScriptUrl && rowScriptUrl === currentScriptUrl;
      });

      const resolvedCode = String(matchedRow?.code || matchedRow?.Code || "").trim().toUpperCase();
      if (resolvedCode) {
        if (resolvedCode !== currentCode) {
          localStorage.setItem("samiti_code", resolvedCode);
        }
        return resolvedCode;
      }
    } catch (error) {
      console.warn("[Settings] Active samiti code resolve failed:", error);
    }

    return currentCode;
  };

  const handleCopyCode = async () => {
    try {
      const res = await fetch("/apps-script-code.js?v=" + Date.now());
      const code = await res.text();
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("কোড কপি হয়েছে! Apps Script এ পেস্ট করুন।");
      setTimeout(() => setCopied(false), 3000);
    } catch {
      toast.error("কপি করতে সমস্যা হয়েছে। ম্যানুয়ালি কপি করুন।");
    }
  };

  const handleCopyRegistryCode = async () => {
    try {
      const res = await fetch("/registry-script.js?v=" + Date.now());
      const code = await res.text();
      await navigator.clipboard.writeText(code);
      setCopiedRegistry(true);
      toast.success("রেজিস্ট্রি কোড কপি হয়েছে! Apps Script এ পেস্ট করুন।");
      setTimeout(() => setCopiedRegistry(false), 3000);
    } catch {
      toast.error("কপি করতে সমস্যা হয়েছে।");
    }
  };

  const handleSave = async () => {
    if (!url.trim()) {
      toast.error("Apps Script URL দিন");
      return;
    }
    setScriptUrl(url.trim());
    setRegistryUrl(registryUrl.trim());
    
    const samitiCode = await resolveActiveSamitiCode();
    if (samitiCode && registryUrl.trim()) {
      try {
        await registerSamiti({ code: samitiCode, name: "GFDO Samiti", script_url: url.trim() });
      } catch (err) {
        console.error("Registry update failed:", err);
      }
    }
    
    setSaved(true);
    toast.success("সংযোগ সেভ হয়েছে!");
    setTimeout(() => setSaved(false), 2000);
  };

  const handleSaveMysql = async () => {
    setMysqlApiUrl(mysqlUrl.trim());
    setMysqlApiToken(mysqlToken.trim());
    toast.success("MySQL সেটিংস সেভ হয়েছে!");
    const samitiCode = await resolveActiveSamitiCode();
    if (samitiCode) {
      const result = await saveMysqlConfigToRegistry(samitiCode);
      if (result.mysql && result.sheet) {
        toast.success("✅ MySQL ও Mother Sheet — দুই জায়গাতেই সেভ হয়েছে!");
      } else if (result.mysql) {
        toast.warning("⚠️ MySQL-এ সেভ হয়েছে, কিন্তু Mother Sheet-এ হয়নি। Registry URL চেক করুন।");
      } else if (result.sheet) {
        toast.warning("⚠️ Mother Sheet-এ সেভ হয়েছে, কিন্তু MySQL-এ হয়নি। API URL/Token চেক করুন।");
      } else {
        toast.error("❌ কোথাও সেভ হয়নি। সমিতি কোড, Registry URL ও API সেটিংস চেক করুন।");
      }
    }
  };

  const handleTestMysql = async () => {
    if (!mysqlUrl.trim() || !mysqlToken.trim()) {
      toast.error("API URL এবং Token দিন");
      return;
    }
    setMysqlApiUrl(mysqlUrl.trim());
    setMysqlApiToken(mysqlToken.trim());
    setMysqlTestStatus("testing");
    const result = await testMysqlConnection();
    if (result.success) {
      setMysqlTestStatus("ok");
      toast.success("✅ MySQL সার্ভার সংযোগ সফল!");
    } else {
      setMysqlTestStatus("error");
      toast.error(`❌ সংযোগ ব্যর্থ: ${result.error}`);
    }
  };

  const handleVerifyLicense = async () => {
    if (!licenseKey.trim()) {
      toast.error("লাইসেন্স কী দিন");
      return;
    }
    // বর্তমান সমিতি কোড নিয়ে ম্যাচিং চেক করো
    const currentSamitiCode = localStorage.getItem("samiti_code") || "";
    const result = await validateLicenseKey(licenseKey.trim(), currentSamitiCode);
    if (result.valid) {
      setLicenseStatus("valid");
      setActiveLicense(licenseKey.trim());
      toast.success("✅ লাইসেন্স ভেরিফাই হয়েছে!");
    } else {
      setLicenseStatus("invalid");
      toast.error(`❌ ${result.reason}`);
    }
  };

  const handleSwitchBackend = async (type: BackendType) => {
    if (type === "mysql") {
      if (!isMysqlConfigured()) {
        toast.error("আগে MySQL API URL ও Token সেটআপ করুন");
        return;
      }
      if (licenseStatus !== "valid") {
        toast.error("সার্ভারে সুইচ করতে একটি ভ্যালিড লাইসেন্স কী প্রয়োজন");
        return;
      }
    }
    if (type === "google_sheets" && !getScriptUrl()) {
      toast.error("Google Sheets URL কানেক্ট করুন আগে");
      return;
    }
    setBackendType(type);
    setBackendTypeState(type);
    toast.success(type === "mysql" ? "✅ হোস্টিং সার্ভারে সুইচ হয়েছে!" : "✅ Google Sheets এ সুইচ হয়েছে!");
    const samitiCode = await resolveActiveSamitiCode();
    if (samitiCode) {
      await saveMysqlConfigToRegistry(samitiCode).catch(() => {});
    }
  };

  // === অটো রিমাইন্ডার ফাংশন ===
  const loadReminderConfig = async () => {
    if (!isMysqlConfigured()) return;
    setReminderLoading(true);
    try {
      const endpoint = resolveMysqlApiEndpoint(getMysqlApiUrl());
      const token = getMysqlApiToken();
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Api-Token": token },
        body: JSON.stringify({ action: "getAutoReminderConfig" }),
      });
      const data = await res.json();
      if (data.result) {
        setReminderEnabled(!!data.result.enabled);
        setReminderDay(data.result.day_of_month || 1);
        setReminderMessage(data.result.custom_message || "");
      }
    } catch (err) {
      console.error("Reminder config load failed:", err);
    }
    setReminderLoading(false);
  };

  const saveReminderConfig = async () => {
    if (!isMysqlConfigured()) { toast.error("MySQL কনফিগার করুন আগে"); return; }
    setReminderSaving(true);
    try {
      const endpoint = resolveMysqlApiEndpoint(getMysqlApiUrl());
      const token = getMysqlApiToken();
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Api-Token": token },
        body: JSON.stringify({ action: "setAutoReminderConfig", enabled: reminderEnabled, day_of_month: reminderDay, custom_message: reminderMessage }),
      });
      const data = await res.json();
      if (data.result?.success) {
        toast.success("✅ অটো রিমাইন্ডার সেটিংস সেভ হয়েছে!");
      } else {
        toast.error("সেভ করতে সমস্যা হয়েছে");
      }
    } catch (err) {
      toast.error("সেভ করতে ব্যর্থ");
    }
    setReminderSaving(false);
  };

  const sendTestReminder = async () => {
    if (!isMysqlConfigured()) { toast.error("MySQL কনফিগার করুন আগে"); return; }
    setTestingSend(true);
    try {
      const endpoint = resolveMysqlApiEndpoint(getMysqlApiUrl());
      const token = getMysqlApiToken();
      const samitiCode = localStorage.getItem("samiti_code") || "";
      const memberId = localStorage.getItem("member_id") || localStorage.getItem("memberId") || "";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Api-Token": token },
        body: JSON.stringify({ action: "sendTestReminder", samiti_code: samitiCode, member_id: memberId }),
      });
      const data = await res.json();
      if (data.result?.sent > 0) {
        toast.success(`✅ টেস্ট রিমাইন্ডার পাঠানো হয়েছে!`);
      } else {
        toast.warning("⚠️ পুশ সাবস্ক্রিপশন পাওয়া যায়নি। আগে নোটিফিকেশন পারমিশন দিন।");
      }
    } catch (err) {
      toast.error("টেস্ট পাঠাতে ব্যর্থ");
    }
    setTestingSend(false);
  };

  // রিমাইন্ডার কনফিগ লোড (hosting ট্যাব ওপেন হলে)
  useEffect(() => {
    if (secretTab === "hosting" && registryUnlocked && isMysqlConfigured()) {
      loadReminderConfig();
    }
  }, [secretTab, registryUnlocked]);

  // MySQL টেবিলের কলাম অনুযায়ী শুধু প্রয়োজনীয় ফিল্ড রাখে, বাকি বাদ দেয়
  const filterFields = (row: any, allowedFields: string[]): any => {
    const filtered: any = {};
    for (const key of allowedFields) {
      if (row[key] !== undefined) filtered[key] = row[key];
    }
    return filtered;
  };

  const MEMBER_FIELDS = ['id', 'memberId', 'name', 'phone', 'email', 'photo', 'nidCard', 'dateOfBirth', 'group_name', 'memberGroup', 'assignedAdmin', 'designation', 'shares', 'nominee_name', 'nominee_phone', 'nominee_nidCard', 'nominee_relationship', 'nomineeNidUrl', 'username', 'password', 'role', 'avatar', 'joinDate', 'active', 'memberStatus', 'agreementPaper', 'addFee', 'addFeeReceipt'];
  const MONTHLY_DUE_FIELDS = ['id', 'memberId', 'month', 'amount', 'status', 'paidDate', 'receiver', 'receiptUrl'];
  const ANNUAL_DUE_FIELDS = ['id', 'memberId', 'year', 'totalAmount', 'amount', 'status', 'paidDate', 'receiver', 'receiptUrl'];
  const ANNUAL_PAYMENT_FIELDS = ['id', 'dueId', 'amount', 'paidDate', 'receiver', 'receiptNumber', 'receiptUrl'];
  const SPECIAL_DUE_FIELDS = ['id', 'memberId', 'title', 'totalAmount', 'amount', 'status', 'paidDate', 'receiver', 'receiptUrl'];
  const SPECIAL_PAYMENT_FIELDS = ['id', 'dueId', 'amount', 'paidDate', 'receiver', 'receiptNumber', 'receiptUrl'];
  const EXPENSE_FIELDS = ['id', 'description', 'amount', 'date', 'category', 'approvedBy'];
  const INVESTMENT_FIELDS = ['id', 'description', 'amount', 'date', 'type', 'status', 'recipientName', 'recipientPhone', 'recipientAddress', 'recipientNidUrl', 'agreementUrl', 'totalInstallments', 'installmentAmount', 'returnAmount', 'returnDate', 'profitAmount', 'lossAmount', 'totalPaid', 'approvedBy', 'adminId'];
  const INVESTMENT_PAYMENT_FIELDS = ['id', 'investmentId', 'amount', 'paidDate', 'receiptUrl', 'note', 'type'];
  const GROUP_FIELDS = ['id', 'name', 'startDate', 'description', 'annualDueAmount', 'monthlyRates', 'createdAt'];
  const NOTIFICATION_FIELDS = ['id', 'title', 'message', 'target', 'createdBy', 'createdByName', 'createdAt', 'readBy', 'dismissedBy'];
  const PAYMENT_RECORD_FIELDS = ['id', 'memberId', 'memberName', 'monthFrom', 'monthTo', 'monthCount', 'monthlyAmount', 'perMonthAmount', 'annualAmount', 'specialAmounts', 'grandTotal', 'receiptNumber', 'receiptUrl', 'receiver', 'paidDate', 'createdAt'];
  const BANK_TX_FIELDS = ['id', 'type', 'amount', 'date', 'description', 'receiptUrl', 'bankName', 'accountInfo', 'recordedBy', 'adminId', 'status', 'createdAt'];
  const WITHDRAWAL_FIELDS = ['id', 'memberId', 'amount', 'totalDeposited', 'adminId', 'adminName', 'applicationUrl', 'note', 'date', 'createdAt'];
  const SPECIAL_DEF_FIELDS = ['id', 'title', 'amount', 'description', 'createdAt'];

  const handleMigrateToMysql = async () => {
    if (!isMysqlConfigured()) { toast.error("MySQL কনফিগার করুন আগে"); return; }
    const sheetsUrl = getScriptUrl();
    if (!sheetsUrl) { toast.error("Google Sheets URL কনফিগার করা নেই। আগে Sheets URL দিন।"); return; }
    setMigrating(true);
    let total = 0;
    let tableResults: string[] = [];
    let errors: string[] = [];
    try {
      const importTable = async (tableName: string, rows: any[]) => {
        if (rows.length === 0) {
          tableResults.push(`${tableName}: 0/0`);
          return;
        }
        const r = await importToMysql(tableName, rows);
        total += r.imported;
        tableResults.push(`${tableName}: ${r.imported}/${rows.length}`);
      };

      // ১. সদস্যরা প্রথমে (FK dependency)
      setMigrationProgress("ধাপ 1/8: সদস্য ডাটা...");
      try {
        const members = await sheetsCall<any[]>("getMembers", {});
        const memberRows = (members || []).map((m: any) => filterFields({
          ...m,
          group_name: m.group || m.group_name || '',
          nominee_name: m.nominee?.name || m.nominee_name || '',
          nominee_phone: m.nominee?.phone || m.nominee_phone || '',
          nominee_nidCard: m.nominee?.nidCard || m.nominee_nidCard || '',
          nominee_relationship: m.nominee?.relationship || m.nominee_relationship || '',
          active: m.active === true || m.active === 1 || m.active === 'true' ? 1 : 0,
          shares: parseInt(m.shares) || 1,
          addFee: parseFloat(m.addFee) || 0,
        }, MEMBER_FIELDS));
        await importTable("members", memberRows);
      } catch (err) { errors.push("members: " + (err instanceof Error ? err.message : "ব্যর্থ")); }

      // ২. গ্রুপ
      setMigrationProgress("ধাপ 2/8: গ্রুপ ডাটা...");
      try {
        const groups = await sheetsCall<any[]>("getGroups", {});
        const groupRows = (groups || []).map((g: any) => filterFields({
          ...g,
          monthlyRates: typeof g.monthlyRates === 'string' ? g.monthlyRates : JSON.stringify(g.monthlyRates || []),
        }, GROUP_FIELDS));
        await importTable("groups_table", groupRows);
      } catch (err) { errors.push("groups: " + (err instanceof Error ? err.message : "ব্যর্থ")); }

      // ৩. মাসিক চাঁদা
      setMigrationProgress("ধাপ 3/8: মাসিক চাঁদা...");
      try {
        const monthly = await sheetsCall<any[]>("getMonthlyDues", {});
        const monthlyRows = (monthly || []).map((d: any) => filterFields(d, MONTHLY_DUE_FIELDS));
        await importTable("monthly_dues", monthlyRows);
      } catch (err) { errors.push("monthly_dues: " + (err instanceof Error ? err.message : "ব্যর্থ")); }

      // ৪. বাৎসরিক চাঁদা + পেমেন্ট
      setMigrationProgress("ধাপ 4/8: বাৎসরিক চাঁদা...");
      try {
        const annual = await sheetsCall<any[]>("getAnnualDues", {});
        const annualRows: any[] = [];
        const annualPayments: any[] = [];
        for (const d of (annual || [])) {
          annualRows.push(filterFields(d, ANNUAL_DUE_FIELDS));
          let payments = d.payments || [];
          if (typeof payments === 'string') {
            try { payments = JSON.parse(payments); } catch { payments = []; }
          }
          if (Array.isArray(payments)) {
            for (let i = 0; i < payments.length; i++) {
              const p = payments[i];
              const uniquePaymentId = `${d.id}_${p.id || `p${i + 1}`}`;
              annualPayments.push(filterFields({ ...p, id: uniquePaymentId, dueId: d.id }, ANNUAL_PAYMENT_FIELDS));
            }
          }
        }
        await importTable("annual_dues", annualRows);
        await importTable("annual_due_payments", annualPayments);
      } catch (err) { errors.push("annual_dues: " + (err instanceof Error ? err.message : "ব্যর্থ")); }

      // ৫. বিশেষ চাঁদা + পেমেন্ট
      setMigrationProgress("ধাপ 5/8: বিশেষ চাঁদা...");
      try {
        const special = await sheetsCall<any[]>("getSpecialDues", {});
        const specialRows: any[] = [];
        const specialPayments: any[] = [];
        for (const d of (special || [])) {
          specialRows.push(filterFields(d, SPECIAL_DUE_FIELDS));
          let payments = d.payments || [];
          if (typeof payments === 'string') {
            try { payments = JSON.parse(payments); } catch { payments = []; }
          }
          if (Array.isArray(payments)) {
            for (let i = 0; i < payments.length; i++) {
              const p = payments[i];
              const uniquePaymentId = `${d.id}_${p.id || `p${i + 1}`}`;
              specialPayments.push(filterFields({ ...p, id: uniquePaymentId, dueId: d.id }, SPECIAL_PAYMENT_FIELDS));
            }
          }
        }
        await importTable("special_dues", specialRows);
        await importTable("special_due_payments", specialPayments);
      } catch (err) { errors.push("special_dues: " + (err instanceof Error ? err.message : "ব্যর্থ")); }

      // ৬. বিনিয়োগ + পেমেন্ট
      setMigrationProgress("ধাপ 6/8: বিনিয়োগ...");
      try {
        const investments = await sheetsCall<any[]>("getInvestments", {});
        const invRows: any[] = [];
        const invPayments: any[] = [];
        for (const inv of (investments || [])) {
          invRows.push(filterFields(inv, INVESTMENT_FIELDS));
          let payments = inv.payments || [];
          if (typeof payments === 'string') {
            try { payments = JSON.parse(payments); } catch { payments = []; }
          }
          if (Array.isArray(payments)) {
            for (let i = 0; i < payments.length; i++) {
              const p = payments[i];
              const uniquePaymentId = `${inv.id}_${p.id || `p${i + 1}`}`;
              invPayments.push(filterFields({ ...p, id: uniquePaymentId, investmentId: inv.id }, INVESTMENT_PAYMENT_FIELDS));
            }
          }
        }
        await importTable("investments", invRows);
        await importTable("investment_payments", invPayments);
      } catch (err) { errors.push("investments: " + (err instanceof Error ? err.message : "ব্যর্থ")); }

      // ৭. বাকি টেবিল (কোনো নেস্টেড ডাটা নেই)
      setMigrationProgress("ধাপ 7/8: অন্যান্য ডাটা...");
      const simpleTables = [
        { name: "expenses", action: "getExpenses", fields: EXPENSE_FIELDS },
        { name: "notifications", action: "getNotifications", fields: NOTIFICATION_FIELDS },
        { name: "payment_records", action: "getPaymentRecords", fields: PAYMENT_RECORD_FIELDS, transform: (items: any[]) => items.map((r: any) => ({ ...r, specialAmounts: typeof r.specialAmounts === 'string' ? r.specialAmounts : JSON.stringify(r.specialAmounts || {}) })) },
        { name: "bank_transactions", action: "getBankTransactions", fields: BANK_TX_FIELDS },
        { name: "withdrawals", action: "getWithdrawals", fields: WITHDRAWAL_FIELDS },
        { name: "special_due_definitions", action: "getSpecialDueDefinitions", fields: SPECIAL_DEF_FIELDS },
      ];
      for (const t of simpleTables) {
        try {
          const data = await sheetsCall<any[]>(t.action, {});
          const transformed = t.transform ? t.transform(data || []) : (data || []);
          const rows = transformed.map((r: any) => filterFields(r, t.fields));
          await importTable(t.name, rows);
        } catch (err) {
          errors.push(`${t.name}: ` + (err instanceof Error ? err.message : "ব্যর্থ"));
        }
      }

      // ৮. রেজিস্ট্রি
      setMigrationProgress("ধাপ 8/8: রেজিস্ট্রি...");
      const registryUrl = getRegistryUrl();
      if (registryUrl) {
        try {
          const allRows = await sheetsCall<any[]>("get_all", {}, registryUrl);
          const regRows = (allRows || []).map((r: any) => ({
            id: r.auto_id || r.id || `reg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            code: r.code || r.Code || '',
            name: r.name || r.Name || '',
            script_url: r.script_url || r.scriptUrl || '',
            auto_id: r.auto_id || r.autoId || '',
          }));
          await importTable("samiti_registry", regRows);
        } catch (err) {
          errors.push("registry: " + (err instanceof Error ? err.message : "ব্যর্থ"));
        }
      } else {
        tableResults.push("samiti_registry: skipped (no registry url)");
      }

      console.table(tableResults.map((entry) => {
        const [table, status] = entry.split(': ');
        return { table, status };
      }));

      if (errors.length > 0) {
        toast.warning(`⚠️ ${tableResults.length} টেবিল প্রসেস, ${total} রেকর্ড। ব্যর্থ: ${errors.length} (Console দেখুন)`, { duration: 15000 });
        console.error("Migration errors:", errors);
      } else {
        toast.success(`✅ ${tableResults.length} টেবিল প্রসেস, ${total} রেকর্ড ট্রান্সফার হয়েছে।`, { duration: 10000 });
      }
    } catch (err) {
      toast.error("মাইগ্রেশনে সমস্যা হয়েছে: " + (err instanceof Error ? err.message : "অজানা ত্রুটি"));
    } finally {
      setMigrating(false);
      setMigrationProgress("");
    }
  };

  const handleMigrateToSheets = async () => {
    if (!isMysqlConfigured()) { toast.error("MySQL কনফিগার করুন আগে"); return; }
    setMigrating(true);
    try {
      setMigrationProgress("MySQL থেকে ডাটা এক্সপোর্ট হচ্ছে...");
      const data = await exportFromMysql();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `samiti-backup-${new Date().toISOString().split("T")[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("✅ ডাটা এক্সপোর্ট হয়েছে! JSON ফাইলটি ডাউনলোড হচ্ছে।");
    } catch (err) {
      toast.error("এক্সপোর্টে সমস্যা: " + (err instanceof Error ? err.message : "অজানা ত্রুটি"));
    } finally {
      setMigrating(false);
      setMigrationProgress("");
    }
  };

  // সার্ভার → Sheets সিঙ্ক (PHP backend ব্যবহার করে পুরো ডাটা Sheets-এ পাঠাবে)
  const handleSyncToSheets = async () => {
    if (!isMysqlConfigured()) { toast.error("MySQL কনফিগার করুন আগে"); return; }
    const sheetsUrl = getScriptUrl();
    if (!sheetsUrl) { toast.error("Google Sheets URL কনফিগার করা নেই।"); return; }
    setMigrating(true);
    try {
      setMigrationProgress("সার্ভার → Sheets সিঙ্ক হচ্ছে...");
      const result = await syncToSheets(sheetsUrl);
      if (result.errors && result.errors.length > 0) {
        toast.warning(`⚠️ আংশিক সিঙ্ক: ${result.synced?.length || 0} সফল, ${result.errors.length} ব্যর্থ`, { duration: 10000 });
        console.error("Sync errors:", result.errors);
      } else {
        toast.success(`✅ সিঙ্ক সম্পন্ন! ${result.synced?.length || 0} টেবিল Google Sheets-এ আপডেট হয়েছে।`, { duration: 8000 });
      }
      console.log("Sync results:", result);
    } catch (err) {
      toast.error("সিঙ্ক সমস্যা: " + (err instanceof Error ? err.message : "অজানা ত্রুটি"));
    } finally {
      setMigrating(false);
      setMigrationProgress("");
    }
  };

  const handleUnlockRegistry = () => {
    const savedPw = localStorage.getItem(OWNER_PASSWORD_KEY) || DEFAULT_OWNER_PASSWORD;
    if (ownerPassword === savedPw) {
      setRegistryUnlocked(true);
      toast.success("🔓 সিক্রেট প্যানেল আনলক হয়েছে");
    } else {
      toast.error("ভুল পাসওয়ার্ড!");
    }
    setOwnerPassword("");
  };

  const secretTabs = [
    { id: "registry" as const, label: "রেজিস্ট্রি", icon: Lock },
    { id: "hosting" as const, label: "হোস্টিং গাইড", icon: HardDrive },
    { id: "domain" as const, label: "ডোমেইন", icon: Globe },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-primary px-4 pb-8 pt-12">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-primary-foreground/80 hover:text-primary-foreground">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-primary-foreground">সেটিংস</h1>
            <p className="text-sm text-primary-foreground/70">সংযোগ ও সার্ভার কনফিগার করুন</p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-3 pb-8 space-y-4">
        {/* Backend Status Badge */}
        <div className="flex items-center justify-center">
          <div className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold ${backendType === "mysql" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300" : "bg-primary/10 text-primary"}`}>
            <Database className="h-3.5 w-3.5" />
            বর্তমান: {backendType === "mysql" ? "হোস্টিং সার্ভার (MySQL)" : "Google Sheets"}
          </div>
        </div>

        {/* ===== Google Sheets Connection ===== */}
        <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <Link className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">Google Sheets সংযোগ</h2>
              <p className="text-xs text-muted-foreground">ডাটাবেস Apps Script URL</p>
            </div>
          </div>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="script-url" className="text-xs font-semibold">Database Apps Script URL</Label>
              <Input id="script-url" placeholder="https://script.google.com/macros/s/..." value={url} onChange={(e) => setUrl(e.target.value)} className="h-11 text-xs" />
            </div>
            <Button onClick={handleSave} className="w-full h-11 font-semibold" disabled={saved}>
              {saved ? <><CheckCircle2 className="h-4 w-4 mr-2" /> সেভ হয়েছে</> : <><Save className="h-4 w-4 mr-2" /> সংযোগ সেভ করুন</>}
            </Button>
          </div>
        </div>

        {/* ===== GAS Integration Guide (সব সমিতির জন্য) ===== */}
        <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <FileCode className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">Google Apps Script সেটআপ</h2>
              <p className="text-xs text-muted-foreground">প্রতিটি সমিতির ডাটাবেস তৈরি করুন</p>
            </div>
          </div>

          <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 p-2.5">
            <p className="text-[10px] text-blue-700 dark:text-blue-300">
              💡 <strong>কখন লাগবে?</strong> প্রতিটি নতুন সমিতির জন্য আলাদা Google Apps Script ডিপ্লয় করতে হবে। এটাই তাদের ডাটাবেস হিসেবে কাজ করে।
            </p>
          </div>

          {/* Step 1: কোড কপি */}
          <div className="rounded-lg border border-border/50 p-3 bg-muted/20 space-y-2">
            <p className="text-[11px] font-bold text-foreground">ধাপ ১: Apps Script কোড কপি করুন</p>
            <Button onClick={handleCopyCode} variant="outline" size="sm" className="w-full h-9 text-xs">
              {copied ? <><Check className="h-3.5 w-3.5 mr-1.5" /> কপি হয়েছে!</> : <><Copy className="h-3.5 w-3.5 mr-1.5" /> Apps Script কোড কপি করুন</>}
            </Button>
          </div>

          {/* Step 2-8 */}
          <ol className="text-[11px] text-muted-foreground space-y-2.5 list-none">
            <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">২</span><span><a href="https://script.google.com" target="_blank" rel="noopener" className="text-primary underline font-semibold">script.google.com</a> যান → <strong>"New Project"</strong> ক্লিক করুন</span></li>
            <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৩</span><span>বাম পাশে <code className="bg-muted px-1 rounded text-foreground">Code.gs</code> ফাইলে ক্লিক করুন → সব কোড <strong>মুছে</strong> কপি করা কোড <strong>পেস্ট</strong> করুন</span></li>
            <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৪</span><span>উপরে <strong>Deploy → New Deployment</strong> ক্লিক করুন</span></li>
            <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৫</span><span>টাইপ: <strong>Web app</strong> → Execute as: <strong>Me</strong> → Who has access: <strong>Anyone</strong> → Deploy ক্লিক করুন</span></li>
            <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৬</span><span>Google পারমিশন চাইবে → <strong>"Review Permissions"</strong> → আপনার অ্যাকাউন্ট সিলেক্ট → <strong>"Advanced"</strong> → <strong>"Go to (project name)"</strong> → <strong>"Allow"</strong></span></li>
            <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৭</span><span>যে <strong>Web App URL</strong> পাবেন (https://script.google.com/macros/s/...) সেটা কপি করুন</span></li>
            <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৮</span><span>এই সেটিংস পেজে উপরে <strong>"Google Sheets সংযোগ"</strong> তে পেস্ট করে <strong>সেভ</strong> করুন</span></li>
          </ol>

          <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-3 space-y-1.5">
            <p className="text-[10px] text-amber-700 dark:text-amber-300 font-bold flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5" /> গুরুত্বপূর্ণ সতর্কতা
            </p>
            <ul className="text-[10px] text-amber-700 dark:text-amber-300 space-y-1 list-disc list-inside">
              <li>কোড পরিবর্তন করলে সবসময় <strong>"New Deployment"</strong> তৈরি করুন</li>
              <li>"Manage Deployments" ব্যবহার করলে নতুন পারমিশন কাজ করবে না</li>
            </ul>
          </div>
        </div>

        {/* ===== Server (MySQL) Connection ===== */}
        <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10">
              <Server className="h-5 w-5 text-blue-500" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">হোস্টিং সার্ভার সংযোগ</h2>
              <p className="text-xs text-muted-foreground">MySQL API কনফিগারেশন</p>
            </div>
          </div>

          {/* License */}
          <div className="space-y-2 rounded-lg border border-border/50 p-3 bg-muted/20">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-accent" /> লাইসেন্স কী
            </Label>
            <div className="flex gap-2">
              <Input placeholder="LIC-XXXX-XXXX-XXXX" value={licenseKey} onChange={(e) => { setLicenseKey(e.target.value.toUpperCase()); setLicenseStatus("idle"); }} className="h-9 text-xs font-mono uppercase" />
              <Button size="sm" className="h-9 shrink-0 text-xs" onClick={handleVerifyLicense}>
                <ShieldCheck className="h-3.5 w-3.5 mr-1" /> ভেরিফাই
              </Button>
            </div>
            {licenseStatus === "valid" && <p className="text-[10px] text-green-600 font-medium">✅ লাইসেন্স সক্রিয়</p>}
            {licenseStatus === "invalid" && <p className="text-[10px] text-destructive font-medium">❌ অবৈধ লাইসেন্স</p>}
          </div>

          <div className="space-y-3">
            <div className="flex gap-2">
              <Button onClick={handleTestMysql} variant="outline" size="sm" className="flex-1 h-9 text-xs" disabled={mysqlTestStatus === "testing"}>
                {mysqlTestStatus === "testing" ? <><RefreshCw className="h-3 w-3 mr-1 animate-spin" /> পরীক্ষা হচ্ছে...</> :
                 mysqlTestStatus === "ok" ? <><CheckCircle2 className="h-3 w-3 mr-1 text-green-500" /> সংযোগ সফল</> :
                 mysqlTestStatus === "error" ? <><XCircle className="h-3 w-3 mr-1 text-destructive" /> ব্যর্থ</> :
                 <><Wifi className="h-3 w-3 mr-1" /> সংযোগ পরীক্ষা</>}
              </Button>
            </div>
            {isMysqlConfigured() && (
              <p className="text-[10px] text-green-600 font-medium">✅ সার্ভার কনফিগার করা আছে</p>
            )}
            {!isMysqlConfigured() && (
              <p className="text-[10px] text-muted-foreground">⚠️ API URL ও Token সেটআপ করুন (নিচে সিক্রেট সেকশনে)</p>
            )}
          </div>
        </div>

        {/* ===== Backend Switch & Migration ===== */}
        <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4 text-primary" /> ব্যাকএন্ড সুইচ ও মাইগ্রেশন
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => handleSwitchBackend("google_sheets")} className={`rounded-xl p-3 text-center transition-all border-2 ${backendType === "google_sheets" ? "border-primary bg-primary/5" : "border-border/50 bg-muted/20"}`}>
              <Link className={`h-6 w-6 mx-auto mb-1.5 ${backendType === "google_sheets" ? "text-primary" : "text-muted-foreground"}`} />
              <p className="text-xs font-semibold text-foreground">Google Sheets</p>
            </button>
            <button onClick={() => handleSwitchBackend("mysql")} className={`rounded-xl p-3 text-center transition-all border-2 ${backendType === "mysql" ? "border-blue-500 bg-blue-500/5" : "border-border/50 bg-muted/20"}`}>
              <Server className={`h-6 w-6 mx-auto mb-1.5 ${backendType === "mysql" ? "text-blue-500" : "text-muted-foreground"}`} />
              <p className="text-xs font-semibold text-foreground">হোস্টিং সার্ভার</p>
            </button>
          </div>

          {migrating && migrationProgress && (
            <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 p-3 border border-blue-200 dark:border-blue-800">
              <p className="text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" /> {migrationProgress}
              </p>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <Button onClick={handleMigrateToMysql} variant="outline" size="sm" className="h-9 text-[10px]" disabled={migrating}>
              <Upload className="h-3.5 w-3.5 mr-1" /> Sheets → সার্ভার
            </Button>
            <Button onClick={handleSyncToSheets} variant="outline" size="sm" className="h-9 text-[10px] border-success/50 text-success hover:bg-success/10" disabled={migrating}>
              <RefreshCw className="h-3.5 w-3.5 mr-1" /> সার্ভার → Sheets
            </Button>
            <Button onClick={handleMigrateToSheets} variant="outline" size="sm" className="h-9 text-[10px]" disabled={migrating}>
              <Download className="h-3.5 w-3.5 mr-1" /> ব্যাকআপ
            </Button>
          </div>

          {/* অটো-সিঙ্ক টগল */}
          {backendType === "mysql" && isMysqlConfigured() && (
            <AutoSyncToggle />
          )}

          {/* ===== Dual Sync Toggle ===== */}
          <div className="rounded-lg border border-border/50 p-3 bg-muted/20 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="h-4 w-4 text-primary" />
                <div>
                  <p className="text-xs font-semibold text-foreground">দ্বিমুখী সিঙ্ক (Dual Sync)</p>
                  <p className="text-[10px] text-muted-foreground">ডাটা উভয় ব্যাকএন্ডে অটো-আপডেট</p>
                </div>
              </div>
              <button
                onClick={async () => {
                  const bothConfigured = getScriptUrl() && isMysqlConfigured();
                  if (!bothConfigured) {
                    toast.error("দ্বিমুখী সিঙ্কের জন্য Google Sheets ও সার্ভার দুটোই কনফিগার থাকতে হবে");
                    return;
                  }
                  const newVal = !dualSyncOn;
                  setDualSync(newVal);
                  setDualSyncOn(newVal);
                  toast.success(newVal ? "✅ দ্বিমুখী সিঙ্ক চালু হয়েছে" : "দ্বিমুখী সিঙ্ক বন্ধ হয়েছে");
                  const samitiCode = await resolveActiveSamitiCode();
                  if (samitiCode) saveMysqlConfigToRegistry(samitiCode).catch(() => {});
                }}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${dualSyncOn ? "bg-primary" : "bg-muted-foreground/30"}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${dualSyncOn ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>
            {dualSyncOn && (
              <p className="text-[10px] text-green-600 dark:text-green-400 font-medium">
                ✅ পেমেন্ট, সদস্য ও অন্যান্য ডাটা পরিবর্তন হলে উভয় ব্যাকএন্ডে স্বয়ংক্রিয়ভাবে আপডেট হবে
              </p>
            )}
          </div>

          <div className="rounded-lg bg-accent/5 border border-accent/20 p-2.5">
            <p className="text-[10px] text-accent flex items-center gap-1">
              <Info className="h-3 w-3" /> <strong>"দ্বিমুখী সিঙ্ক"</strong> চালু করলে যেকোনো ব্যাকএন্ডে ডাটা লেখার সাথে সাথে অন্য ব্যাকএন্ডেও অটো-মিরর হবে।
            </p>
          </div>
        </div>

        {/* ===== File Storage Preference ===== */}
        <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <ImageIcon className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">ফাইল স্টোরেজ</h2>
              <p className="text-xs text-muted-foreground">ছবি ও ডকুমেন্ট কোথায় সেভ হবে</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={async () => { setFileStorage("google_drive"); setFileStorageState("google_drive"); toast.success("✅ ফাইল Google Drive-এ সেভ হবে"); const samitiCode = await resolveActiveSamitiCode(); if (samitiCode) saveMysqlConfigToRegistry(samitiCode).catch(() => {}); }}
              className={`rounded-xl p-3 text-center transition-all border-2 ${fileStorage === "google_drive" ? "border-primary bg-primary/5" : "border-border/50 bg-muted/20"}`}
            >
              <Link className={`h-6 w-6 mx-auto mb-1.5 ${fileStorage === "google_drive" ? "text-primary" : "text-muted-foreground"}`} />
              <p className="text-xs font-semibold text-foreground">Google Drive</p>
              <p className="text-[9px] text-muted-foreground mt-0.5">ফ্রি ও আজীবন</p>
            </button>
            <button
              onClick={async () => {
                if (!isMysqlConfigured()) {
                  toast.error("আগে হোস্টিং সার্ভার কনফিগার করুন");
                  return;
                }
                setFileStorage("server");
                setFileStorageState("server");
                toast.success("✅ ফাইল সার্ভারে সেভ হবে");
                const samitiCode = await resolveActiveSamitiCode();
                if (samitiCode) saveMysqlConfigToRegistry(samitiCode).catch(() => {});
              }}
              className={`rounded-xl p-3 text-center transition-all border-2 ${fileStorage === "server" ? "border-blue-500 bg-blue-500/5" : "border-border/50 bg-muted/20"}`}
            >
              <Server className={`h-6 w-6 mx-auto mb-1.5 ${fileStorage === "server" ? "text-blue-500" : "text-muted-foreground"}`} />
              <p className="text-xs font-semibold text-foreground">হোস্টিং সার্ভার</p>
              <p className="text-[9px] text-muted-foreground mt-0.5">নিজের সার্ভারে</p>
            </button>
          </div>

          <div className="rounded-lg bg-muted/30 border border-border/50 p-2.5">
            <p className="text-[10px] text-muted-foreground flex items-center gap-1">
              <Info className="h-3 w-3 shrink-0" />
              {fileStorage === "google_drive"
                ? "সদস্যের ছবি, NID ও নথি Google Drive-এ সেভ হবে। গুগল শিট কানেক্টেড থাকতে হবে।"
                : "ফাইল আপনার হোস্টিং সার্ভারে সেভ হবে। সার্ভারে যথেষ্ট স্টোরেজ নিশ্চিত করুন।"
              }
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-card shadow-sm border-2 border-dashed border-primary/30 overflow-hidden">
          <div className="p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                <Lock className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-foreground">সেন্ট্রাল রেজিস্ট্রি ও গাইড</h2>
                <p className="text-xs text-muted-foreground">মাদার অ্যাডমিনের সম্পূর্ণ কনফিগারেশন</p>
              </div>
            </div>

            {!registryUnlocked ? (
              <div className="space-y-3">
                <p className="text-[11px] text-muted-foreground">🔒 সুরক্ষিত এলাকা। এখানে Central Registry URL, সব সেটআপ গাইড এবং মাদার প্যানেলের লিংক রয়েছে।</p>
                {showPasswordInput ? (
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Input
                        type={showPassword ? "text" : "password"}
                        placeholder="ওনার পাসওয়ার্ড দিন"
                        value={ownerPassword}
                        onChange={(e) => setOwnerPassword(e.target.value)}
                        className="h-10 text-xs pr-8"
                        onKeyDown={(e) => { if (e.key === "Enter") handleUnlockRegistry(); }}
                      />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground">
                        {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    <Button size="sm" className="h-10 text-xs" onClick={handleUnlockRegistry}>
                      <ShieldCheck className="h-3.5 w-3.5 mr-1" /> আনলক
                    </Button>
                  </div>
                ) : (
                  <Button variant="outline" size="sm" className="w-full h-10 text-xs" onClick={() => setShowPasswordInput(true)}>
                    <Lock className="h-3.5 w-3.5 mr-1.5" /> ওনার পাসওয়ার্ড দিয়ে আনলক করুন
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Unlocked Header */}
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-green-600 dark:text-green-400 font-medium">🔓 আনলক অবস্থায় আছে</p>
                  <button type="button" onClick={() => { setRegistryUnlocked(false); setShowPasswordInput(false); setOwnerPassword(""); }} className="text-[10px] text-destructive underline">লক করুন</button>
                </div>

                {/* Mother Panel Link - Prominent */}
                <Button
                  onClick={() => navigate("/mother-panel")}
                  className="w-full h-12 text-sm font-bold bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white border-0"
                >
                  <Crown className="h-5 w-5 mr-2" /> মাদার অ্যাডমিন প্যানেল খুলুন
                  <ExternalLink className="h-4 w-4 ml-2" />
                </Button>

                {/* Secret Page Tabs */}
                <div className="flex gap-1 overflow-x-auto pb-1 no-scrollbar">
                  {secretTabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setSecretTab(tab.id)}
                      className={`shrink-0 flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-medium transition-all ${
                        secretTab === tab.id ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground border border-border/50"
                      }`}
                    >
                      <tab.icon className="h-3 w-3" />
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Tab: Registry URL */}
                {secretTab === "registry" && (
                  <div className="space-y-3 animate-fade-in">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Central Registry URL</Label>
                      <Input placeholder="https://script.google.com/macros/s/..." value={registryUrl} onChange={(e) => setRegistryUrlInput(e.target.value)} className="h-10 text-xs" />
                      <p className="text-[10px] text-muted-foreground">সকল সমিতির কেন্দ্রীয় রেজিস্ট্রি স্ক্রিপ্ট URL</p>
                    </div>
                    <Button onClick={handleSave} size="sm" className="w-full h-9 text-xs">
                      <Save className="h-3.5 w-3.5 mr-1" /> Registry URL সেভ করুন
                    </Button>

                    {/* Registry Script কোড কপি */}
                    <div className="rounded-lg border border-border/50 p-3 bg-muted/20 space-y-2">
                      <Label className="text-xs font-semibold flex items-center gap-1.5">
                        <FileCode className="h-3.5 w-3.5 text-primary" /> রেজিস্ট্রি স্ক্রিপ্ট কোড
                      </Label>
                      <p className="text-[10px] text-muted-foreground">মাদার শীটের Apps Script-এ এই কোড পেস্ট করুন</p>
                      <Button onClick={handleCopyRegistryCode} variant="outline" size="sm" className="w-full h-9 text-xs">
                        {copiedRegistry ? <><Check className="h-3.5 w-3.5 mr-1.5" /> কপি হয়েছে!</> : <><Copy className="h-3.5 w-3.5 mr-1.5" /> রেজিস্ট্রি কোড কপি করুন</>}
                      </Button>
                    </div>

                    {/* Change Owner Password */}
                    <div className="rounded-lg border border-border/50 p-3 bg-muted/20 space-y-2">
                      <Label className="text-xs font-semibold flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-primary" /> ওনার পাসওয়ার্ড পরিবর্তন
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          type="password"
                          placeholder="নতুন পাসওয়ার্ড দিন"
                          className="h-9 text-xs"
                          id="new-owner-pw"
                        />
                        <Button size="sm" className="h-9 text-xs shrink-0" onClick={() => {
                          const newPw = (document.getElementById("new-owner-pw") as HTMLInputElement)?.value;
                          if (newPw && newPw.length >= 6) {
                            localStorage.setItem(OWNER_PASSWORD_KEY, newPw);
                            toast.success("পাসওয়ার্ড পরিবর্তন হয়েছে!");
                            (document.getElementById("new-owner-pw") as HTMLInputElement).value = "";
                          } else {
                            toast.error("ন্যূনতম ৬ অক্ষরের পাসওয়ার্ড দিন");
                          }
                        }}>
                          সেভ
                        </Button>
                      </div>
                    </div>

                  </div>
                )}

                {/* Tab: Hosting Guide (Hostinger MySQL) */}
                {secretTab === "hosting" && (
                  <div className="space-y-3 animate-fade-in">
                    {/* MySQL API কনফিগ */}
                    <div className="rounded-lg bg-muted/30 p-4 border border-border/50 space-y-3">
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                        <Server className="h-4 w-4 text-primary" /> MySQL API কনফিগারেশন
                      </h4>
                      <div className="space-y-2">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">API Base URL</Label>
                          <Input placeholder="https://yourdomain.com/api" value={mysqlUrl} onChange={(e) => setMysqlUrl(e.target.value)} className="h-10 text-xs" />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">API Secret Token</Label>
                          <Input type="password" placeholder="config.php তে দেওয়া টোকেন" value={mysqlToken} onChange={(e) => setMysqlToken(e.target.value)} className="h-10 text-xs" />
                        </div>
                        <Button onClick={handleSaveMysql} size="sm" className="w-full h-9 text-xs">
                          <Save className="h-3 w-3 mr-1" /> API কনফিগ সেভ করুন
                        </Button>
                      </div>
                    </div>
                    {/* STEP 1: PHP ফাইল ডাউনলোড */}
                    <div className="rounded-lg bg-muted/30 p-4 border border-border/50 space-y-3">
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                        <FolderDown className="h-4 w-4 text-primary" /> ধাপ ১: প্রয়োজনীয় ফাইল ডাউনলোড করুন
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        নিচের ৭টি ফাইল আপনার Hostinger সার্ভারে আপলোড করতে হবে। প্রতিটি বাটনে ক্লিক করে ফাইল ডাউনলোড করুন:
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { name: "config.php", desc: "ডাটাবেস কানেকশন ও সিকিউরিটি", path: "/api/config.php" },
                          { name: "api.php", desc: "মূল API এন্ডপয়েন্ট", path: "/api/api.php" },
                          { name: "setup.php", desc: "টেবিল অটো তৈরি (একবার চালান)", path: "/api/setup.php" },
                          { name: ".htaccess", desc: "CORS ও রাউটিং কনফিগ", path: "/api/.htaccess" },
                          { name: "composer.json", desc: "Push লাইব্রেরি ডিপেন্ডেন্সি", path: "/api/composer.json" },
                          { name: "cron.php", desc: "অটো রিমাইন্ডার ক্রন জব", path: "/api/cron.php" },
                          { name: "sw.js", desc: "সার্ভিস ওয়ার্কার (পুশ নোটিফিকেশন)", path: "/sw.js" },
                        ].map((file) => (
                          <button
                            key={file.name}
                            onClick={() => {
                              const a = document.createElement("a");
                              a.href = file.path;
                              a.download = file.name;
                              a.click();
                            }}
                            className="flex flex-col items-center gap-1 rounded-lg border border-border/50 bg-card p-3 hover:bg-primary/5 transition-all text-center"
                          >
                            <FileText className="h-5 w-5 text-primary" />
                            <span className="text-[11px] font-bold text-foreground">{file.name}</span>
                            <span className="text-[9px] text-muted-foreground">{file.desc}</span>
                          </button>
                        ))}
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full h-9 text-xs"
                        onClick={() => {
                          ["/api/config.php", "/api/api.php", "/api/setup.php", "/api/.htaccess", "/api/composer.json", "/api/cron.php", "/sw.js"].forEach((path, i) => {
                            setTimeout(() => {
                              const a = document.createElement("a");
                              a.href = path;
                              a.download = path.split("/").pop() || "";
                              a.click();
                            }, i * 300);
                          });
                          toast.success("সব ফাইল ডাউনলোড হচ্ছে...");
                        }}
                      >
                        <FolderDown className="h-3.5 w-3.5 mr-1.5" /> সব ফাইল একসাথে ডাউনলোড
                      </Button>
                    </div>

                    {/* STEP 2: Hostinger এ ডাটাবেস তৈরি */}
                    <div className="rounded-lg bg-muted/30 p-4 border border-border/50 space-y-3">
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                        <Database className="h-4 w-4 text-primary" /> ধাপ ২: Hostinger এ ডাটাবেস তৈরি
                      </h4>
                      <ol className="text-[11px] text-muted-foreground space-y-2.5 list-none">
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">১</span><span><a href="https://hpanel.hostinger.com" target="_blank" rel="noopener" className="text-primary underline font-semibold">hpanel.hostinger.com</a> এ লগইন করুন</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">২</span><span>বাম মেনু থেকে <strong>Databases → MySQL Databases</strong> ক্লিক করুন</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৩</span><span>"Create New Database" বাটনে ক্লিক করুন</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৪</span><span>নিচের তথ্যগুলো লিখে রাখুন (পরে config.php তে লাগবে):</span></li>
                      </ol>
                      <div className="rounded-lg bg-card p-3 border border-border/50 space-y-1.5">
                        <p className="text-[10px] font-mono text-foreground">📋 <strong>Database Name:</strong> u123456789_samiti</p>
                        <p className="text-[10px] font-mono text-foreground">📋 <strong>Database User:</strong> u123456789_admin</p>
                        <p className="text-[10px] font-mono text-foreground">📋 <strong>Database Password:</strong> (আপনার দেওয়া পাসওয়ার্ড)</p>
                        <p className="text-[10px] font-mono text-foreground">📋 <strong>Host:</strong> localhost (ডিফল্ট)</p>
                      </div>
                    </div>

                    {/* STEP 3: ফাইল আপলোড */}
                    <div className="rounded-lg bg-muted/30 p-4 border border-border/50 space-y-3">
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                        <Upload className="h-4 w-4 text-primary" /> ধাপ ৩: ফাইল আপলোড ও কনফিগার
                      </h4>
                      <ol className="text-[11px] text-muted-foreground space-y-2.5 list-none">
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">১</span><span>hPanel → <strong>Files → File Manager</strong> ক্লিক করুন</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">২</span><span><code className="bg-muted px-1 rounded text-foreground">public_html</code> ফোল্ডারে যান</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৩</span><span><strong>"New Folder"</strong> ক্লিক করে <code className="bg-muted px-1 rounded text-foreground">api</code> নামে ফোল্ডার তৈরি করুন</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৪</span><span><code className="bg-muted px-1 rounded text-foreground">api</code> ফোল্ডারে ঢুকে <strong>config.php, api.php, setup.php, .htaccess, composer.json, cron.php</strong> — এই ৬টি ফাইল <strong>আপলোড</strong> করুন</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৫</span><span><code className="bg-muted px-1 rounded text-foreground">sw.js</code> ফাইলটি <code className="bg-muted px-1 rounded text-foreground">public_html</code> <strong>রুটে</strong> আপলোড করুন (api ফোল্ডারে নয়)</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৬</span><span>SSH বা Terminal দিয়ে <code className="bg-muted px-1 rounded text-foreground">api</code> ফোল্ডারে গিয়ে <code className="bg-muted px-1 rounded text-foreground font-semibold">composer install --no-dev</code> চালান (পুশ নোটিফিকেশন লাইব্রেরি ইনস্টল)</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৭</span><span><code className="bg-muted px-1 rounded text-foreground">config.php</code> ফাইলে ক্লিক করে <strong>Edit</strong> করুন এবং নিচের তথ্য পরিবর্তন করুন:</span></li>
                      </ol>
                      <div className="rounded-lg bg-card p-3 border border-border/50 space-y-1">
                        <p className="text-[10px] font-mono text-foreground"><span className="text-destructive">পরিবর্তন করুন →</span> DB_NAME: 'your_database_name'</p>
                        <p className="text-[10px] font-mono text-foreground"><span className="text-destructive">পরিবর্তন করুন →</span> DB_USER: 'your_database_user'</p>
                        <p className="text-[10px] font-mono text-foreground"><span className="text-destructive">পরিবর্তন করুন →</span> DB_PASS: 'your_database_password'</p>
                        <p className="text-[10px] font-mono text-foreground"><span className="text-destructive">পরিবর্তন করুন →</span> API_SECRET_TOKEN: 'যেকোনো গোপন শব্দ'</p>
                        <p className="text-[10px] font-mono text-foreground"><span className="text-destructive">পরিবর্তন করুন →</span> VAPID_SUBJECT: 'mailto:your@email.com'</p>
                      </div>
                      <div className="rounded-lg bg-accent/30 border border-accent/50 p-2.5">
                        <p className="text-[10px] text-foreground">
                          💡 <strong>SSH নেই?</strong> hPanel → <strong>Advanced → SSH Access</strong> থেকে Enable করুন। অথবা Terminal-এ: <code className="bg-muted px-1 rounded">cd public_html/api && composer install --no-dev</code>
                        </p>
                      </div>
                    </div>

                    {/* STEP 4: সেটআপ চালানো */}
                    <div className="rounded-lg bg-muted/30 p-4 border border-border/50 space-y-3">
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                        <Rocket className="h-4 w-4 text-primary" /> ধাপ ৪: ডাটাবেস টেবিল তৈরি
                      </h4>
                      <ol className="text-[11px] text-muted-foreground space-y-2.5 list-none">
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">১</span><span>ব্রাউজারে লিখুন: <code className="bg-muted px-1 rounded text-foreground font-semibold">https://yourdomain.com/api/setup.php</code></span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">২</span><span>সব টেবিল অটো তৈরি হবে, সবুজ ✅ মেসেজ দেখাবে</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৩</span><span>এরপর hPanel → File Manager → api ফোল্ডারে গিয়ে <strong>setup.php ফাইলটি ডিলিট</strong> করুন</span></li>
                      </ol>
                      <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-2.5">
                        <p className="text-[10px] text-destructive font-bold flex items-center gap-1">
                          <AlertTriangle className="h-3.5 w-3.5" /> নিরাপত্তার জন্য setup.php অবশ্যই ডিলিট করুন! নাহলে যে কেউ টেবিল রিসেট করতে পারবে।
                        </p>
                      </div>
                    </div>

                    {/* STEP 5: অ্যাপে কানেক্ট */}
                    <div className="rounded-lg bg-muted/30 p-4 border border-border/50 space-y-3">
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                        <Wifi className="h-4 w-4 text-primary" /> ধাপ ৫: অ্যাপে কানেক্ট করুন
                      </h4>
                      <ol className="text-[11px] text-muted-foreground space-y-2.5 list-none">
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">১</span><span>এই সেটিংস পেজে উপরে <strong>"হোস্টিং সার্ভার সংযোগ"</strong> সেকশনে যান</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">২</span><span><strong>API Base URL:</strong> <code className="bg-muted px-1 rounded text-foreground">https://yourdomain.com/api</code> লিখুন</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৩</span><span><strong>API Secret Token:</strong> config.php তে যে টোকেন দিয়েছেন সেটি লিখুন</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৪</span><span><strong>"সংযোগ পরীক্ষা"</strong> বাটনে ক্লিক করুন — সবুজ টিক দেখালে সফল ✅</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৫</span><span>নিচের <strong>"ব্যাকএন্ড সুইচ"</strong> থেকে <strong>"হোস্টিং সার্ভার"</strong> সিলেক্ট করুন</span></li>
                      </ol>
                      <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 p-2.5">
                        <p className="text-[10px] text-blue-700 dark:text-blue-300 flex items-center gap-1">
                          <Info className="h-3 w-3" /> Google Sheets এ আগের ডাটা থাকলে <strong>"Sheets → সার্ভার"</strong> মাইগ্রেশন বাটন ব্যবহার করুন।
                        </p>
                      </div>
                    </div>

                    {/* ===== অটো রিমাইন্ডার সেকশন ===== */}
                    <div className="rounded-lg bg-gradient-to-br from-primary/5 to-accent/5 p-4 border-2 border-primary/20 space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                          <Bell className="h-4 w-4 text-primary" /> ধাপ ৬: অটো মাসিক রিমাইন্ডার
                        </h4>
                        {reminderLoading && <span className="text-[10px] text-muted-foreground animate-pulse">লোড হচ্ছে...</span>}
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        প্রতি মাসে নির্দিষ্ট তারিখে সকল সদস্যকে তাদের মোট জমা, বকেয়া এবং চলতি মাসের স্ট্যাটাস সহ অটো পুশ নোটিফিকেশন পাঠান।
                      </p>

                      <div className="flex items-center justify-between rounded-lg bg-card p-3 border border-border/50">
                        <div className="flex items-center gap-2">
                          <Bell className="h-4 w-4 text-primary" />
                          <span className="text-xs font-semibold text-foreground">অটো রিমাইন্ডার সক্রিয়</span>
                        </div>
                        <Switch checked={reminderEnabled} onCheckedChange={setReminderEnabled} />
                      </div>

                      <div className="space-y-2">
                        <Label className="text-xs font-semibold flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-primary" /> প্রতি মাসের কত তারিখে?
                        </Label>
                        <select
                          value={reminderDay}
                          onChange={(e) => setReminderDay(parseInt(e.target.value))}
                          className="w-full h-10 rounded-lg border border-border bg-card px-3 text-xs text-foreground"
                        >
                          {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                            <option key={d} value={d}>{d} তারিখ</option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-2">
                        <Label className="text-xs font-semibold">কাস্টম বার্তা (ঐচ্ছিক)</Label>
                        <textarea
                          value={reminderMessage}
                          onChange={(e) => setReminderMessage(e.target.value)}
                          placeholder="যেমন: অনুগ্রহ করে এই মাসের চাঁদা জমা দিন..."
                          className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground min-h-[60px] resize-none"
                        />
                        <p className="text-[9px] text-muted-foreground">ফাঁকা রাখলে ডিফল্ট অনুপ্রেরণামূলক বার্তা পাঠানো হবে।</p>
                      </div>

                      <div className="flex gap-2">
                        <Button onClick={saveReminderConfig} size="sm" className="flex-1 h-9 text-xs" disabled={reminderSaving}>
                          <Save className="h-3.5 w-3.5 mr-1" /> {reminderSaving ? "সেভ হচ্ছে..." : "সেটিংস সেভ করুন"}
                        </Button>
                        <Button onClick={sendTestReminder} variant="outline" size="sm" className="h-9 text-xs" disabled={testingSend}>
                          <Send className="h-3.5 w-3.5 mr-1" /> {testingSend ? "পাঠাচ্ছে..." : "টেস্ট"}
                        </Button>
                      </div>

                      <div className="rounded-lg bg-muted/30 border border-border/50 p-3 space-y-2">
                        <p className="text-[10px] font-bold text-foreground">⚙️ Hostinger Cron Job সেটআপ:</p>
                        <ol className="text-[10px] text-muted-foreground space-y-1.5 list-none">
                          <li className="flex gap-1.5">
                            <span className="text-primary font-bold">১.</span>
                            <span>hPanel → <strong>Advanced → Cron Jobs</strong></span>
                          </li>
                          <li className="flex gap-1.5">
                            <span className="text-primary font-bold">২.</span>
                            <span>কমান্ড লিখুন:</span>
                          </li>
                        </ol>
                        <div className="rounded bg-card p-2 border border-border/50">
                          <code className="text-[9px] font-mono text-foreground break-all">php /home/u123456789/public_html/api/cron.php</code>
                        </div>
                        <ol start={3} className="text-[10px] text-muted-foreground space-y-1.5 list-none">
                          <li className="flex gap-1.5">
                            <span className="text-primary font-bold">৩.</span>
                            <span>Schedule: <strong>Once a day</strong> (প্রতিদিন একবার)</span>
                          </li>
                        </ol>
                        <p className="text-[9px] text-muted-foreground">💡 স্ক্রিপ্ট নিজে চেক করবে আজ নির্ধারিত তারিখ কিনা। তাই প্রতিদিন চালালেও শুধু নির্দিষ্ট দিনেই নোটিফিকেশন যাবে।</p>
                      </div>

                      <div className="rounded-lg bg-accent/10 border border-accent/20 p-2.5">
                        <p className="text-[10px] text-foreground">
                          📋 <strong>নোটিফিকেশনে থাকবে:</strong> সদস্যের নাম, মোট জমা (৳), বকেয়া (৳), চলতি মাসের পেমেন্ট স্ট্যাটাস এবং অনুপ্রেরণামূলক বার্তা।
                        </p>
                      </div>
                    </div>

                    {/* Vercel/Netlify Hosting */}
                    <div className="rounded-lg bg-muted/30 p-4 border border-border/50 space-y-3">
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                        <Globe className="h-4 w-4 text-accent" /> বিকল্প: ফ্রন্টএন্ড হোস্টিং (ফ্রি)
                      </h4>
                      <p className="text-[10px] text-muted-foreground">যদি Hostinger না থাকে তাহলে শুধু ফ্রন্টএন্ড ফ্রিতে হোস্ট করতে পারেন:</p>
                      <ol className="text-[11px] text-muted-foreground space-y-2 list-none">
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent text-[10px] font-bold">১</span><span>Lovable → Settings → GitHub → <strong>GitHub এ এক্সপোর্ট</strong> করুন</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent text-[10px] font-bold">২</span><span><a href="https://vercel.com" target="_blank" rel="noopener" className="text-primary underline">vercel.com</a> এ গিয়ে GitHub রিপো কানেক্ট করুন</span></li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent text-[10px] font-bold">৩</span><span>Framework: <strong>Vite</strong> সিলেক্ট করে Deploy ক্লিক করুন</span></li>
                      </ol>
                      <p className="text-[10px] text-muted-foreground">💡 এক্ষেত্রে ব্যাকএন্ড হিসেবে Google Sheets ব্যবহার করুন (MySQL লাগবে না)।</p>
                    </div>
                  </div>
                )}


                {/* Tab: Domain */}
                {secretTab === "domain" && (
                  <div className="space-y-3 animate-fade-in">
                    {/* মাদার অ্যাডমিনের ডোমেইন */}
                    <div className="rounded-lg bg-muted/30 p-4 border border-border/50 space-y-3">
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                        <Crown className="h-4 w-4 text-amber-500" /> মাদার অ্যাডমিনের ডোমেইন কানেক্ট (আপনার মূল সাইট)
                      </h4>
                      <p className="text-[10px] text-muted-foreground">এই অ্যাপটি (সমিতি ম্যানেজার) আপনার নিজের ডোমেইনে চালাতে:</p>
                      
                      <div className="rounded-lg border border-border/50 p-3 bg-card space-y-2">
                        <p className="text-[11px] font-bold text-foreground">অপশন ১: Lovable থেকে (সবচেয়ে সহজ)</p>
                        <ol className="text-[10px] text-muted-foreground space-y-1.5 list-none">
                          <li>১. Lovable → Project Settings → <strong>Domains</strong></li>
                          <li>২. <strong>"Connect Domain"</strong> ক্লিক করে আপনার ডোমেইন লিখুন</li>
                          <li>৩. Lovable যে DNS রেকর্ড দেখাবে সেগুলো ডোমেইন রেজিস্ট্রারে যোগ করুন:</li>
                        </ol>
                        <div className="rounded-lg bg-muted/50 p-2 space-y-1">
                          <p className="text-[10px] font-mono text-foreground"><strong>A Record</strong> → @ → <strong>185.158.133.1</strong></p>
                          <p className="text-[10px] font-mono text-foreground"><strong>A Record</strong> → www → <strong>185.158.133.1</strong></p>
                        </div>
                      </div>

                      <div className="rounded-lg border border-border/50 p-3 bg-card space-y-2">
                        <p className="text-[11px] font-bold text-foreground">অপশন ২: Hostinger এ হোস্ট করলে</p>
                        <ol className="text-[10px] text-muted-foreground space-y-1.5 list-none">
                          <li>১. ডোমেইন রেজিস্ট্রারে (Namecheap, GoDaddy ইত্যাদি) লগইন</li>
                          <li>২. Nameserver পরিবর্তন করুন:</li>
                        </ol>
                        <div className="rounded-lg bg-muted/50 p-2 space-y-1">
                          <p className="text-[10px] font-mono text-foreground">ns1.dns-parking.com</p>
                          <p className="text-[10px] font-mono text-foreground">ns2.dns-parking.com</p>
                        </div>
                        <p className="text-[10px] text-muted-foreground">অথবা A Record ব্যবহার করুন → hPanel → Hosting → Plan Details থেকে IP কপি করুন</p>
                      </div>
                    </div>

                    {/* সমিতির নিজের ডোমেইন */}
                    <div className="rounded-lg bg-muted/30 p-4 border border-border/50 space-y-3">
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                        <Globe className="h-4 w-4 text-accent" /> সমিতির নিজের ডোমেইন / সাবডোমেইন কানেক্ট
                      </h4>
                      <p className="text-[10px] text-muted-foreground">প্রতিটি সমিতি তাদের নিজের ডোমেইন বা সাবডোমেইন ব্যবহার করতে পারে:</p>
                      
                      <div className="rounded-lg border border-border/50 p-3 bg-card space-y-2">
                        <p className="text-[11px] font-bold text-foreground">সাবডোমেইন পদ্ধতি (প্রস্তাবিত)</p>
                        <p className="text-[10px] text-muted-foreground">আপনার মূল ডোমেইনের অধীনে প্রতিটি সমিতির জন্য সাবডোমেইন:</p>
                        <div className="rounded-lg bg-muted/50 p-2 space-y-1">
                          <p className="text-[10px] font-mono text-foreground">🏠 <strong>dhaka.yourdomain.com</strong> → ঢাকা সমিতি</p>
                          <p className="text-[10px] font-mono text-foreground">🏠 <strong>chittagong.yourdomain.com</strong> → চট্টগ্রাম সমিতি</p>
                        </div>
                        <p className="text-[10px] text-muted-foreground">hPanel → <strong>Websites → Subdomains</strong> → সাবডোমেইন তৈরি করুন → প্রতিটির জন্য আলাদা <code className="bg-muted px-1 rounded">public_html</code> ফোল্ডারে বিল্ড ফাইল আপলোড করুন।</p>
                      </div>

                      <div className="rounded-lg border border-border/50 p-3 bg-card space-y-2">
                        <p className="text-[11px] font-bold text-foreground">আলাদা ডোমেইন পদ্ধতি</p>
                        <p className="text-[10px] text-muted-foreground">সমিতি তাদের নিজের ডোমেইন কিনে কানেক্ট করতে চাইলে:</p>
                        <ol className="text-[10px] text-muted-foreground space-y-1 list-none">
                          <li>১. সমিতি নিজের ডোমেইন কেনে (যেকোনো রেজিস্ট্রার থেকে)</li>
                          <li>২. Hostinger এ ডোমেইন অ্যাড করুন: hPanel → <strong>Domains → Add Domain</strong></li>
                          <li>৩. DNS/Nameserver আপডেট করুন (উপরের Hostinger Nameserver ব্যবহার করুন)</li>
                          <li>৪. SSL সার্টিফিকেট: hPanel → <strong>Security → SSL</strong> → Install</li>
                        </ol>
                      </div>
                    </div>

                    <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 p-3 border border-blue-200 dark:border-blue-800">
                      <p className="text-[10px] text-blue-700 dark:text-blue-300 flex items-center gap-1">
                        <Info className="h-3 w-3" /> DNS পরিবর্তন কার্যকর হতে ২৪-৭২ ঘণ্টা সময় লাগতে পারে। <a href="https://dnschecker.org" target="_blank" rel="noopener" className="underline font-semibold">dnschecker.org</a> দিয়ে চেক করুন।
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
