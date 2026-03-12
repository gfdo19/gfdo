import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Settings as SettingsIcon, Save, CheckCircle2, Link, ArrowLeft, Copy, Check, Lock, Eye, EyeOff, ShieldCheck, Globe, Database, RefreshCw, ArrowRightLeft, Server, Wifi, XCircle, Download, Upload, KeyRound } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getScriptUrl, setScriptUrl, getRegistryUrl, setRegistryUrl, registerSamiti, getMembers, getMonthlyDues, getAnnualDues, getSpecialDues, getExpenses, getInvestments, getGroups, getNotifications, getPaymentRecords, getBankTransactions, getWithdrawals, getSpecialDueDefinitions } from "@/lib/googleSheets";
import { getBackendType, setBackendType, getMysqlApiUrl, setMysqlApiUrl, getMysqlApiToken, setMysqlApiToken, testMysqlConnection, isMysqlConfigured, importToMysql, exportFromMysql, type BackendType } from "@/lib/backendService";
import { validateLicenseKey, setActiveLicense, getActiveLicense } from "@/lib/license";
import { toast } from "sonner";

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
  const [activeTab, setActiveTab] = useState<"sheets" | "server" | "domain">("sheets");
  const [backendType, setBackendTypeState] = useState<BackendType>(getBackendType());
  const [mysqlUrl, setMysqlUrl] = useState(getMysqlApiUrl());
  const [mysqlToken, setMysqlToken] = useState(getMysqlApiToken());
  const [mysqlTestStatus, setMysqlTestStatus] = useState<"idle" | "testing" | "ok" | "error">("idle");
  const [licenseKey, setLicenseKey] = useState(getActiveLicense() || "");
  const [licenseStatus, setLicenseStatus] = useState<"idle" | "valid" | "invalid">(getActiveLicense() ? "valid" : "idle");
  const [migrating, setMigrating] = useState(false);
  const [migrationProgress, setMigrationProgress] = useState("");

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

  const handleSave = async () => {
    if (!url.trim()) {
      toast.error("Apps Script URL দিন");
      return;
    }
    setScriptUrl(url.trim());
    setRegistryUrl(registryUrl.trim());
    
    const samitiCode = localStorage.getItem("samiti_code");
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

  const handleSaveMysql = () => {
    setMysqlApiUrl(mysqlUrl.trim());
    setMysqlApiToken(mysqlToken.trim());
    toast.success("MySQL সেটিংস সেভ হয়েছে!");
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

  const handleVerifyLicense = () => {
    if (!licenseKey.trim()) {
      toast.error("লাইসেন্স কী দিন");
      return;
    }
    const result = validateLicenseKey(licenseKey.trim());
    if (result.valid) {
      setLicenseStatus("valid");
      setActiveLicense(licenseKey.trim());
      toast.success("✅ লাইসেন্স ভেরিফাই হয়েছে!");
    } else {
      setLicenseStatus("invalid");
      toast.error(`❌ ${result.reason}`);
    }
  };

  const handleSwitchBackend = (type: BackendType) => {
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
  };

  // Migration: Google Sheets → MySQL
  const handleMigrateToMysql = async () => {
    if (!isMysqlConfigured()) { toast.error("MySQL কনফিগার করুন আগে"); return; }
    setMigrating(true);
    try {
      const tables = [
        { name: "members", fetch: getMembers, transform: (items: any[]) => items.map((m: any) => ({ ...m, group_name: m.group, nominee_name: m.nominee?.name || '', nominee_phone: m.nominee?.phone || '', nominee_nidCard: m.nominee?.nidCard || '', nominee_relationship: m.nominee?.relationship || '' })) },
        { name: "monthly_dues", fetch: getMonthlyDues },
        { name: "annual_dues", fetch: getAnnualDues },
        { name: "special_dues", fetch: getSpecialDues },
        { name: "expenses", fetch: getExpenses },
        { name: "investments", fetch: getInvestments },
        { name: "groups_table", fetch: getGroups, transform: (items: any[]) => items.map((g: any) => ({ ...g, monthlyRates: JSON.stringify(g.monthlyRates || []) })) },
        { name: "notifications", fetch: getNotifications },
        { name: "payment_records", fetch: getPaymentRecords, transform: (items: any[]) => items.map((r: any) => ({ ...r, specialAmounts: JSON.stringify(r.specialAmounts || {}) })) },
        { name: "bank_transactions", fetch: getBankTransactions },
        { name: "withdrawals", fetch: getWithdrawals },
        { name: "special_due_definitions", fetch: getSpecialDueDefinitions },
      ];

      let total = 0;
      for (let i = 0; i < tables.length; i++) {
        const t = tables[i];
        setMigrationProgress(`${i + 1}/${tables.length}: ${t.name}...`);
        try {
          const data = await t.fetch();
          const rows = t.transform ? t.transform(data) : data;
          if (rows.length > 0) {
            const result = await importToMysql(t.name, rows);
            total += result.imported;
          }
        } catch (err) {
          console.error(`Migration failed for ${t.name}:`, err);
        }
      }
      toast.success(`✅ মাইগ্রেশন সম্পন্ন! মোট ${total} টি রেকর্ড ট্রান্সফার হয়েছে।`);
    } catch (err) {
      toast.error("মাইগ্রেশনে সমস্যা হয়েছে: " + (err instanceof Error ? err.message : "অজানা ত্রুটি"));
    } finally {
      setMigrating(false);
      setMigrationProgress("");
    }
  };

  // Migration: MySQL → Google Sheets (via export)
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

  const tabs = [
    { id: "sheets" as const, label: "Google Sheets", icon: Link },
    { id: "server" as const, label: "হোস্টিং সার্ভার", icon: Server },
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

      <div className="mx-auto max-w-lg px-4 -mt-3 pb-8">
        {/* Backend Status Badge */}
        <div className="mb-3 flex items-center justify-center">
          <div className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold ${backendType === "mysql" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300" : "bg-primary/10 text-primary"}`}>
            <Database className="h-3.5 w-3.5" />
            বর্তমান ব্যাকএন্ড: {backendType === "mysql" ? "হোস্টিং সার্ভার (MySQL)" : "Google Sheets"}
          </div>
        </div>

        {/* Tabs */}
        <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                activeTab === tab.id ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground border border-border/50"
              }`}
            >
              <tab.icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Google Sheets Tab */}
        {activeTab === "sheets" && (
          <div className="space-y-4 animate-fade-in">
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                  <Link className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-foreground">Google Sheets সংযোগ</h2>
                  <p className="text-xs text-muted-foreground">ডাটাবেস Apps Script URL</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="script-url" className="text-sm font-semibold">Database Apps Script URL</Label>
                  <Input id="script-url" placeholder="https://script.google.com/macros/s/..." value={url} onChange={(e) => setUrl(e.target.value)} className="h-11 text-xs" />
                </div>

                {/* Registry URL - Password Protected */}
                <div className="space-y-2 rounded-lg border border-border/50 p-3 bg-muted/20">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-primary" />
                      Central Registry URL
                    </Label>
                    {registryUnlocked && (
                      <button type="button" onClick={() => { setRegistryUnlocked(false); setShowPasswordInput(false); setOwnerPassword(""); }} className="text-[10px] text-destructive underline">লক করুন</button>
                    )}
                  </div>

                  {registryUnlocked ? (
                    <>
                      <Input id="registry-url" placeholder="https://script.google.com/macros/s/..." value={registryUrl} onChange={(e) => setRegistryUrlInput(e.target.value)} className="h-11 text-xs" />
                      <p className="text-[10px] text-muted-foreground">🔓 আনলক অবস্থায় আছে।</p>
                    </>
                  ) : (
                    <>
                      <p className="text-[10px] text-muted-foreground">🔒 সুরক্ষিত। পরিবর্তন করতে ওনার পাসওয়ার্ড দিন।</p>
                      {showPasswordInput ? (
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <Input type={showPassword ? "text" : "password"} placeholder="ওনার পাসওয়ার্ড দিন" value={ownerPassword} onChange={(e) => setOwnerPassword(e.target.value)} className="h-9 text-xs pr-8"
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  const savedPw = localStorage.getItem(OWNER_PASSWORD_KEY) || DEFAULT_OWNER_PASSWORD;
                                  if (ownerPassword === savedPw) { setRegistryUnlocked(true); toast.success("আনলক হয়েছে"); } else { toast.error("ভুল পাসওয়ার্ড!"); }
                                  setOwnerPassword("");
                                }
                              }}
                            />
                            <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground">
                              {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                          <Button size="sm" className="h-9 text-xs" onClick={() => {
                            const savedPw = localStorage.getItem(OWNER_PASSWORD_KEY) || DEFAULT_OWNER_PASSWORD;
                            if (ownerPassword === savedPw) { setRegistryUnlocked(true); toast.success("আনলক হয়েছে"); } else { toast.error("ভুল পাসওয়ার্ড!"); }
                            setOwnerPassword("");
                          }}>
                            <ShieldCheck className="h-3.5 w-3.5 mr-1" /> আনলক
                          </Button>
                        </div>
                      ) : (
                        <Button variant="outline" size="sm" className="w-full h-9 text-xs" onClick={() => setShowPasswordInput(true)}>
                          <Lock className="h-3.5 w-3.5 mr-1.5" /> আনলক করুন
                        </Button>
                      )}
                    </>
                  )}
                </div>

                <Button onClick={handleSave} className="w-full h-11 font-semibold" disabled={saved}>
                  {saved ? <><CheckCircle2 className="h-4 w-4 mr-2" /> সেভ হয়েছে</> : <><Save className="h-4 w-4 mr-2" /> সংযোগ সেভ করুন</>}
                </Button>
              </div>
            </div>

            {/* Setup Guide */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <SettingsIcon className="h-4 w-4 text-primary" /> সেটআপ গাইড
              </h3>
              <div className="space-y-2">
                <p className="text-[11px] text-muted-foreground">Google Sheets সেটআপের জন্য নিচের কোড কপি করে Apps Script এ পেস্ট করুন।</p>
                <Button onClick={handleCopyCode} variant="outline" size="sm" className="w-full h-9 text-xs font-semibold">
                  {copied ? <><Check className="h-3.5 w-3.5 mr-1.5" /> কোড কপি হয়েছে!</> : <><Copy className="h-3.5 w-3.5 mr-1.5" /> Apps Script কোড কপি করুন</>}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Server Tab */}
        {activeTab === "server" && (
          <div className="space-y-4 animate-fade-in">
            {/* License Verification */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10">
                  <KeyRound className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-foreground">লাইসেন্স ভেরিফিকেশন</h2>
                  <p className="text-xs text-muted-foreground">সার্ভারে সুইচ করতে লাইসেন্স কী প্রয়োজন</p>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-semibold">লাইসেন্স কী</Label>
                <div className="flex gap-2">
                  <Input placeholder="LIC-XXXX-XXXX-XXXX" value={licenseKey} onChange={(e) => { setLicenseKey(e.target.value.toUpperCase()); setLicenseStatus("idle"); }} className="h-10 text-xs font-mono uppercase" />
                  <Button size="sm" className="h-10 shrink-0" onClick={handleVerifyLicense}>
                    <ShieldCheck className="h-3.5 w-3.5 mr-1" /> ভেরিফাই
                  </Button>
                </div>
                {licenseStatus === "valid" && <p className="text-[10px] text-green-600 font-medium">✅ লাইসেন্স সক্রিয়</p>}
                {licenseStatus === "invalid" && <p className="text-[10px] text-destructive font-medium">❌ অবৈধ লাইসেন্স</p>}
              </div>
            </div>

            {/* MySQL Connection */}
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

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">API Base URL</Label>
                  <Input placeholder="https://yourdomain.com/api" value={mysqlUrl} onChange={(e) => setMysqlUrl(e.target.value)} className="h-10 text-xs" />
                  <p className="text-[10px] text-muted-foreground">Hostinger-এ আপলোড করা API ফোল্ডারের URL</p>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">API Secret Token</Label>
                  <Input type="password" placeholder="config.php তে দেওয়া টোকেন" value={mysqlToken} onChange={(e) => setMysqlToken(e.target.value)} className="h-10 text-xs" />
                </div>
                <div className="flex gap-2">
                  <Button onClick={handleTestMysql} variant="outline" size="sm" className="flex-1 h-9 text-xs" disabled={mysqlTestStatus === "testing"}>
                    {mysqlTestStatus === "testing" ? <><RefreshCw className="h-3 w-3 mr-1 animate-spin" /> পরীক্ষা হচ্ছে...</> :
                     mysqlTestStatus === "ok" ? <><CheckCircle2 className="h-3 w-3 mr-1 text-green-500" /> সংযোগ সফল</> :
                     mysqlTestStatus === "error" ? <><XCircle className="h-3 w-3 mr-1 text-destructive" /> ব্যর্থ</> :
                     <><Wifi className="h-3 w-3 mr-1" /> সংযোগ পরীক্ষা</>}
                  </Button>
                  <Button onClick={handleSaveMysql} size="sm" className="h-9 text-xs">
                    <Save className="h-3 w-3 mr-1" /> সেভ
                  </Button>
                </div>
              </div>
            </div>

            {/* Backend Switcher */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <ArrowRightLeft className="h-4 w-4 text-primary" /> ব্যাকএন্ড সুইচ
              </h3>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleSwitchBackend("google_sheets")}
                  className={`rounded-xl p-3 text-center transition-all border-2 ${backendType === "google_sheets" ? "border-primary bg-primary/5" : "border-border/50 bg-muted/20"}`}
                >
                  <Link className={`h-6 w-6 mx-auto mb-1.5 ${backendType === "google_sheets" ? "text-primary" : "text-muted-foreground"}`} />
                  <p className="text-xs font-semibold text-foreground">Google Sheets</p>
                  <p className="text-[10px] text-muted-foreground">বর্তমান ডিফল্ট</p>
                </button>
                <button
                  onClick={() => handleSwitchBackend("mysql")}
                  className={`rounded-xl p-3 text-center transition-all border-2 ${backendType === "mysql" ? "border-blue-500 bg-blue-500/5" : "border-border/50 bg-muted/20"}`}
                >
                  <Server className={`h-6 w-6 mx-auto mb-1.5 ${backendType === "mysql" ? "text-blue-500" : "text-muted-foreground"}`} />
                  <p className="text-xs font-semibold text-foreground">হোস্টিং সার্ভার</p>
                  <p className="text-[10px] text-muted-foreground">MySQL (দ্রুত)</p>
                </button>
              </div>
            </div>

            {/* Data Migration */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Database className="h-4 w-4 text-primary" /> ডাটা মাইগ্রেশন
              </h3>
              <p className="text-[10px] text-muted-foreground">এক ক্লিকে ডাটা ট্রান্সফার করুন। বিদ্যমান ডাটা মুছে যাবে না।</p>
              
              {migrating && migrationProgress && (
                <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 p-3 border border-blue-200 dark:border-blue-800">
                  <p className="text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" /> {migrationProgress}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Button onClick={handleMigrateToMysql} variant="outline" size="sm" className="h-10 text-[10px]" disabled={migrating}>
                  <Upload className="h-3.5 w-3.5 mr-1" /> Sheets → সার্ভার
                </Button>
                <Button onClick={handleMigrateToSheets} variant="outline" size="sm" className="h-10 text-[10px]" disabled={migrating}>
                  <Download className="h-3.5 w-3.5 mr-1" /> সার্ভার → ব্যাকআপ
                </Button>
              </div>
            </div>

            {/* Hostinger Setup Guide */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-3">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <SettingsIcon className="h-4 w-4 text-primary" /> Hostinger সেটআপ গাইড
              </h3>
              <ol className="text-[11px] text-muted-foreground space-y-2 list-none">
                <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">১</span><span>Hostinger hPanel → <strong>Databases → MySQL Databases</strong> → নতুন ডাটাবেস তৈরি করুন</span></li>
                <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">২</span><span>hPanel → <strong>File Manager</strong> → public_html ফোল্ডারে <strong>api</strong> নামে ফোল্ডার তৈরি করুন</span></li>
                <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৩</span><span><strong>config.php, api.php, setup.php, .htaccess</strong> ফাইলগুলো api ফোল্ডারে আপলোড করুন</span></li>
                <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৪</span><span><strong>config.php</strong> ফাইলে ডাটাবেসের নাম, ইউজার, পাসওয়ার্ড ও API Token পরিবর্তন করুন</span></li>
                <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৫</span><span>ব্রাউজারে <strong>yourdomain.com/api/setup.php</strong> লিখুন — সব টেবিল অটো তৈরি হবে</span></li>
                <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৬</span><span>উপরে <strong>API Base URL</strong> ও <strong>Token</strong> দিয়ে সংযোগ পরীক্ষা করুন</span></li>
              </ol>
              <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-2.5">
                <p className="text-[10px] text-destructive font-medium">⚠️ সেটআপের পর অবশ্যই setup.php ফাইলটি ডিলিট করুন!</p>
              </div>
            </div>
          </div>
        )}

        {/* Domain Tab */}
        {activeTab === "domain" && (
          <div className="space-y-4 animate-fade-in">
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10">
                  <Globe className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-foreground">কাস্টম ডোমেইন সংযোগ</h2>
                  <p className="text-xs text-muted-foreground">নিজের ডোমেইনে অ্যাপ চালান</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-lg bg-muted/30 p-4 border border-border/50 space-y-3">
                  <h4 className="text-xs font-bold text-foreground">DNS/Nameserver পরিবর্তনের নির্দেশনা:</h4>
                  <ol className="text-[11px] text-muted-foreground space-y-2 list-none">
                    <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent text-[10px] font-bold">১</span><span>আপনার ডোমেইন রেজিস্ট্রারে (যেমন: Namecheap, GoDaddy) লগইন করুন</span></li>
                    <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent text-[10px] font-bold">২</span><span><strong>DNS Management</strong> বা <strong>Nameservers</strong> সেকশনে যান</span></li>
                    <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent text-[10px] font-bold">৩</span><span>Hostinger-এর Nameserver সেট করুন:</span></li>
                  </ol>
                  <div className="rounded-lg bg-card p-3 border border-border/50 space-y-1">
                    <p className="text-[10px] font-mono text-foreground">ns1.dns-parking.com</p>
                    <p className="text-[10px] font-mono text-foreground">ns2.dns-parking.com</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground">অথবা <strong>A Record</strong> পয়েন্ট করুন Hostinger-এর IP তে (hPanel → Hosting → Details থেকে পাবেন)।</p>
                </div>

                <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 p-3 border border-blue-200 dark:border-blue-800">
                  <p className="text-[10px] text-blue-700 dark:text-blue-300">
                    💡 <strong>সাবডোমেইন:</strong> প্রতিটি নতুন সমিতি রেজিস্ট্রেশনের সময় একটি সাবডোমেইন (যেমন: dhaka.yourdomain.com) অটোমেটিক তৈরি হবে।
                  </p>
                </div>

                <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3">
                  <p className="text-[10px] text-destructive font-medium">⚠️ DNS পরিবর্তন কার্যকর হতে ২৪-৭২ ঘণ্টা সময় লাগতে পারে।</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Settings;
