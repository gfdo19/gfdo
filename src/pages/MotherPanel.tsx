import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, KeyRound, Copy, Shield, Users, MessageSquare, BarChart3, Eye, EyeOff, ShieldCheck, XCircle, RefreshCw, Trash2, CreditCard, Building2, Globe, CheckCircle2, ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { createLicense, getAllLicenses, revokeLicense, updateLicense, getLicenseTypeLabel, syncAllLicensesToServer, type LicenseType, type License } from "@/lib/license";
import { toast } from "sonner";

const MOTHER_PASSWORD_KEY = "mother_panel_password";
const DEFAULT_MOTHER_PASSWORD = "Mother@Admin!2024";
const SMS_CREDITS_KEY = "mother_sms_credits";

interface SmsCredit {
  samitiCode: string;
  samitiName: string;
  totalCredits: number;
  usedCredits: number;
  addedAt: string;
}

interface DomainEntry {
  samitiCode: string;
  samitiName: string;
  subdomain: string;
  customDomain: string;
  status: "active" | "pending" | "inactive";
  addedAt: string;
}

const DOMAINS_KEY = "mother_domains";

const MotherPanel = () => {
  const navigate = useNavigate();
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [activeTab, setActiveTab] = useState<"overview" | "licenses" | "sms" | "domains">("overview");

  // License state
  const [licSamitiCode, setLicSamitiCode] = useState("");
  const [licSamitiName, setLicSamitiName] = useState("");
  const [licType, setLicType] = useState<LicenseType>("1year");
  const [licenses, setLicenses] = useState<License[]>([]);
  const [generatedKey, setGeneratedKey] = useState("");
  const [editingLicenseId, setEditingLicenseId] = useState<string | null>(null);
  const [editLicType, setEditLicType] = useState<LicenseType>("1year");

  // Domain state
  const [domSamitiCode, setDomSamitiCode] = useState("");
  const [domSamitiName, setDomSamitiName] = useState("");
  const [domCustomDomain, setDomCustomDomain] = useState("");
  const [domains, setDomains] = useState<DomainEntry[]>([]);
  const [copiedDns, setCopiedDns] = useState(false);

  // SMS state
  const [smsSamitiCode, setSmsSamitiCode] = useState("");
  const [smsSamitiName, setSmsSamitiName] = useState("");
  const [smsAmount, setSmsAmount] = useState("");
  const [smsCredits, setSmsCredits] = useState<SmsCredit[]>([]);

  useEffect(() => {
    if (authenticated) {
      setLicenses(getAllLicenses());
      setSmsCredits(getSmsCredits());
      setDomains(getDomains());

      // অটো-সিঙ্ক: লোকাল লাইসেন্সগুলো সার্ভারে পুশ করো
      syncAllLicensesToServer().then(({ synced, failed }) => {
        if (synced > 0) {
          toast.success(`✅ ${synced}টি লাইসেন্স সার্ভারে সিঙ্ক হয়েছে`);
        }
        if (failed > 0) {
          toast.warning(`⚠️ ${failed}টি লাইসেন্স সার্ভারে সেভ হয়নি`);
        }
      });
    }
  }, [authenticated]);

  function getDomains(): DomainEntry[] {
    try { return JSON.parse(localStorage.getItem(DOMAINS_KEY) || "[]"); }
    catch { return []; }
  }

  function saveDomains(d: DomainEntry[]) {
    localStorage.setItem(DOMAINS_KEY, JSON.stringify(d));
    setDomains(d);
  }

  function getSmsCredits(): SmsCredit[] {
    try { return JSON.parse(localStorage.getItem(SMS_CREDITS_KEY) || "[]"); }
    catch { return []; }
  }

  function saveSmsCredits(credits: SmsCredit[]) {
    localStorage.setItem(SMS_CREDITS_KEY, JSON.stringify(credits));
    setSmsCredits(credits);
  }

  const handleLogin = () => {
    const saved = localStorage.getItem(MOTHER_PASSWORD_KEY) || DEFAULT_MOTHER_PASSWORD;
    if (password === saved) {
      setAuthenticated(true);
      setPassword("");
      toast.success("মাদার প্যানেলে স্বাগতম!");
    } else {
      toast.error("ভুল পাসওয়ার্ড!");
      setPassword("");
    }
  };

  const handleGenerateLicense = async () => {
    if (!licSamitiCode.trim() || !licSamitiName.trim()) {
      toast.error("সমিতি কোড এবং নাম দিন");
      return;
    }
    const { license, savedToServer } = await createLicense(licSamitiCode.trim(), licSamitiName.trim(), licType);
    setGeneratedKey(license.licenseKey);
    setLicenses(getAllLicenses());
    if (savedToServer) {
      toast.success("✅ লাইসেন্স তৈরি ও সার্ভারে সেভ হয়েছে!");
    } else {
      toast.warning("লাইসেন্স তৈরি হয়েছে, কিন্তু সার্ভারে সেভ হয়নি। পরে অটো-সিঙ্ক হবে।");
    }
  };

  const handleRevokeLicense = async (id: string) => {
    await revokeLicense(id);
    setLicenses(getAllLicenses());
    toast.success("লাইসেন্স বাতিল হয়েছে");
  };

  const handleUpdateLicense = async (id: string) => {
    const { license, savedToServer } = await updateLicense(id, editLicType);
    if (license) {
      setLicenses(getAllLicenses());
      setEditingLicenseId(null);
      if (savedToServer) {
        toast.success(`✅ লাইসেন্স আপডেট ও সার্ভারে সেভ হয়েছে — ${getLicenseTypeLabel(editLicType)}`);
      } else {
        toast.warning(`লাইসেন্স আপডেট হয়েছে, কিন্তু সার্ভারে সেভ হয়নি। পরে অটো-সিঙ্ক হবে।`);
      }
    } else {
      toast.error("লাইসেন্স আপডেট করতে সমস্যা হয়েছে");
    }
  };

  const handleCopyLicense = async (key: string) => {
    await navigator.clipboard.writeText(key);
    toast.success("লাইসেন্স কী কপি হয়েছে!");
  };

  const handleAddSmsCredits = () => {
    if (!smsSamitiCode.trim() || !smsSamitiName.trim() || !smsAmount.trim()) {
      toast.error("সব তথ্য দিন"); return;
    }
    const amount = parseInt(smsAmount);
    if (isNaN(amount) || amount <= 0) { toast.error("সঠিক পরিমাণ দিন"); return; }

    const credits = getSmsCredits();
    const existing = credits.find(c => c.samitiCode === smsSamitiCode.toUpperCase().trim());
    if (existing) {
      existing.totalCredits += amount;
      existing.addedAt = new Date().toISOString();
    } else {
      credits.push({
        samitiCode: smsSamitiCode.toUpperCase().trim(),
        samitiName: smsSamitiName.trim(),
        totalCredits: amount,
        usedCredits: 0,
        addedAt: new Date().toISOString(),
      });
    }
    saveSmsCredits(credits);
    setSmsSamitiCode("");
    setSmsSamitiName("");
    setSmsAmount("");
    toast.success(`${amount} SMS ক্রেডিট যোগ হয়েছে!`);
  };

  const handleAddDomain = () => {
    if (!domSamitiCode.trim() || !domSamitiName.trim()) {
      toast.error("সমিতি কোড এবং নাম দিন"); return;
    }
    const code = domSamitiCode.toUpperCase().trim();
    const subdomain = code.toLowerCase().replace(/[^a-z0-9]/g, "-") + "." + MAIN_DOMAIN;
    const allDomains = getDomains();
    const existing = allDomains.find(d => d.samitiCode === code);
    if (existing) {
      existing.customDomain = domCustomDomain.trim().toLowerCase();
      existing.samitiName = domSamitiName.trim();
    } else {
      allDomains.push({
        samitiCode: code,
        samitiName: domSamitiName.trim(),
        subdomain,
        customDomain: domCustomDomain.trim().toLowerCase(),
        status: domCustomDomain.trim() ? "pending" : "active",
        addedAt: new Date().toISOString(),
      });
    }
    saveDomains(allDomains);
    setDomSamitiCode("");
    setDomSamitiName("");
    setDomCustomDomain("");
    toast.success("ডোমেইন সেটআপ হয়েছে!");
  };

  const handleToggleDomainStatus = (code: string) => {
    const allDomains = getDomains();
    const d = allDomains.find(dm => dm.samitiCode === code);
    if (d) {
      d.status = d.status === "active" ? "inactive" : "active";
      saveDomains(allDomains);
      toast.success("স্ট্যাটাস আপডেট হয়েছে");
    }
  };

  const handleRemoveDomain = (code: string) => {
    saveDomains(getDomains().filter(d => d.samitiCode !== code));
    toast.success("ডোমেইন মুছে ফেলা হয়েছে");
  };

  const SERVER_IP = "31.220.110.249";
  const MAIN_DOMAIN = "goecomtech.com";

  // Stats
  const activeLicenses = licenses.filter(l => l.status === "active").length;
  const totalLicenses = licenses.length;
  const uniqueSamitis = [...new Set(licenses.map(l => l.samitiCode))].length;
  const totalSmsCredits = smsCredits.reduce((s, c) => s + c.totalCredits, 0);
  const totalSmsUsed = smsCredits.reduce((s, c) => s + c.usedCredits, 0);

  // Login screen
  if (!authenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="w-full max-w-sm space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
              <Shield className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-xl font-bold text-foreground">মাদার অ্যাডমিন প্যানেল</h1>
            <p className="text-sm text-muted-foreground">সিস্টেম ওনার অ্যাক্সেস</p>
          </div>

          <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
            <div className="space-y-2">
              <Label className="text-xs font-semibold">ওনার পাসওয়ার্ড</Label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="পাসওয়ার্ড দিন"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleLogin(); }}
                  className="h-11 pr-10"
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <Button onClick={handleLogin} className="w-full h-11 font-semibold">
              <ShieldCheck className="h-4 w-4 mr-2" /> প্রবেশ করুন
            </Button>
          </div>

          <button onClick={() => navigate("/")} className="w-full text-center text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← লগইন পেজে ফিরে যান
          </button>
        </div>
      </div>
    );
  }

  const tabs = [
    { id: "overview" as const, label: "ওভারভিউ", icon: BarChart3 },
    { id: "licenses" as const, label: "লাইসেন্স", icon: KeyRound },
    { id: "sms" as const, label: "SMS", icon: MessageSquare },
    { id: "domains" as const, label: "ডোমেইন", icon: Globe },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-primary px-4 pb-8 pt-12">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <button onClick={() => navigate("/")} className="text-primary-foreground/80 hover:text-primary-foreground">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-primary-foreground">মাদার অ্যাডমিন প্যানেল</h1>
            <p className="text-sm text-primary-foreground/70">সিস্টেম ওনার কন্ট্রোল সেন্টার</p>
          </div>
          <button onClick={() => setAuthenticated(false)} className="text-primary-foreground/60 hover:text-primary-foreground text-xs underline">লগআউট</button>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-3 pb-8">
        {/* Tabs */}
        <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {tabs.map((tab) => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-all ${activeTab === tab.id ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground border border-border/50"}`}
            >
              <tab.icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Overview Tab */}
        {activeTab === "overview" && (
          <div className="space-y-4 animate-fade-in">
            {/* Stats Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 text-center">
                <Building2 className="h-6 w-6 mx-auto mb-2 text-primary" />
                <p className="text-2xl font-bold text-foreground">{uniqueSamitis}</p>
                <p className="text-[10px] text-muted-foreground">মোট সমিতি</p>
              </div>
              <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 text-center">
                <KeyRound className="h-6 w-6 mx-auto mb-2 text-accent" />
                <p className="text-2xl font-bold text-foreground">{activeLicenses}<span className="text-sm text-muted-foreground">/{totalLicenses}</span></p>
                <p className="text-[10px] text-muted-foreground">সক্রিয় লাইসেন্স</p>
              </div>
              <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 text-center">
                <MessageSquare className="h-6 w-6 mx-auto mb-2 text-blue-500" />
                <p className="text-2xl font-bold text-foreground">{totalSmsCredits - totalSmsUsed}</p>
                <p className="text-[10px] text-muted-foreground">বাকি SMS ক্রেডিট</p>
              </div>
              <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 text-center">
                <CreditCard className="h-6 w-6 mx-auto mb-2 text-green-500" />
                <p className="text-2xl font-bold text-foreground">{totalSmsUsed}</p>
                <p className="text-[10px] text-muted-foreground">ব্যবহৃত SMS</p>
              </div>
            </div>

            {/* Recent Licenses */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-3">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" /> সাম্প্রতিক লাইসেন্স
              </h3>
              {licenses.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">কোনো লাইসেন্স নেই</p>
              ) : (
                <div className="space-y-2">
                  {licenses.slice(-5).reverse().map((lic) => (
                    <div key={lic.id} className="flex items-center justify-between rounded-lg p-2.5 border border-border/50 bg-muted/10">
                      <div>
                        <p className="text-xs font-semibold text-foreground">{lic.samitiCode} — {lic.samitiName}</p>
                        <p className="text-[10px] text-muted-foreground">{getLicenseTypeLabel(lic.type)} | {lic.expiresAt === "9999-12-31" ? "আজীবন" : lic.expiresAt}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${lic.status === "active" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300" : "bg-muted text-muted-foreground"}`}>
                        {lic.status === "active" ? "সক্রিয়" : lic.status === "expired" ? "মেয়াদোত্তীর্ণ" : "বাতিল"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* SMS Credits Overview */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-3">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-blue-500" /> SMS ক্রেডিট সামারি
              </h3>
              {smsCredits.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">কোনো SMS ক্রেডিট নেই</p>
              ) : (
                <div className="space-y-2">
                  {smsCredits.map((c, i) => (
                    <div key={i} className="flex items-center justify-between rounded-lg p-2.5 border border-border/50 bg-muted/10">
                      <div>
                        <p className="text-xs font-semibold text-foreground">{c.samitiCode} — {c.samitiName}</p>
                        <p className="text-[10px] text-muted-foreground">ব্যবহৃত: {c.usedCredits}/{c.totalCredits}</p>
                      </div>
                      <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{c.totalCredits - c.usedCredits}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Licenses Tab */}
        {activeTab === "licenses" && (
          <div className="space-y-4 animate-fade-in">
            {/* License Generator */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10">
                  <KeyRound className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-foreground">লাইসেন্স জেনারেটর</h2>
                  <p className="text-xs text-muted-foreground">সমিতির জন্য সার্ভার লাইসেন্স তৈরি করুন</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">সমিতি কোড</Label>
                  <Input placeholder="GFDO" value={licSamitiCode} onChange={(e) => setLicSamitiCode(e.target.value.toUpperCase())} className="h-10 font-mono uppercase" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">সমিতির নাম</Label>
                  <Input placeholder="গ্রামীণ উন্নয়ন সমিতি" value={licSamitiName} onChange={(e) => setLicSamitiName(e.target.value)} className="h-10" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">লাইসেন্সের ধরন</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["30days", "1year", "lifetime"] as LicenseType[]).map((type) => (
                      <button key={type} onClick={() => setLicType(type)}
                        className={`rounded-lg p-2 text-center transition-all border-2 ${licType === type ? "border-accent bg-accent/5" : "border-border/50"}`}>
                        <p className="text-xs font-semibold text-foreground">{getLicenseTypeLabel(type)}</p>
                      </button>
                    ))}
                  </div>
                </div>
                <Button onClick={handleGenerateLicense} className="w-full h-10 font-semibold">
                  <KeyRound className="h-4 w-4 mr-2" /> লাইসেন্স তৈরি করুন
                </Button>
              </div>

              {generatedKey && (
                <div className="rounded-lg bg-green-50 dark:bg-green-900/20 p-3 border border-green-200 dark:border-green-800 space-y-2">
                  <p className="text-xs font-semibold text-green-700 dark:text-green-300">✅ লাইসেন্স তৈরি হয়েছে!</p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 rounded bg-card px-2 py-1 text-[10px] font-mono text-foreground border border-border/50 break-all">{generatedKey}</code>
                    <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={() => handleCopyLicense(generatedKey)}>
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* License List */}
            {licenses.length > 0 && (
              <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-3">
                <h3 className="text-sm font-semibold text-foreground">সকল লাইসেন্স ({licenses.length})</h3>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {licenses.map((lic) => (
                    <div key={lic.id} className={`rounded-lg p-3 border text-xs space-y-1 ${lic.status === "active" ? "border-green-200 bg-green-50/50 dark:border-green-800 dark:bg-green-900/10" : "border-border/50 bg-muted/20 opacity-60"}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">{lic.samitiCode} — {lic.samitiName}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${lic.status === "active" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300" : "bg-muted text-muted-foreground"}`}>
                          {lic.status === "active" ? "সক্রিয়" : lic.status === "expired" ? "মেয়াদোত্তীর্ণ" : "বাতিল"}
                        </span>
                      </div>
                      <p className="font-mono text-[10px] text-muted-foreground break-all">{lic.licenseKey}</p>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-muted-foreground">{getLicenseTypeLabel(lic.type)} | মেয়াদ: {lic.expiresAt === "9999-12-31" ? "আজীবন" : lic.expiresAt}</span>
                        <div className="flex gap-1">
                          <button onClick={() => handleCopyLicense(lic.licenseKey)} className="text-[10px] text-primary underline">কপি</button>
                          <button onClick={() => { setEditingLicenseId(lic.id); setEditLicType(lic.type); }} className={`text-[10px] underline ${lic.status === "active" ? "text-accent" : "text-primary font-semibold"}`}>
                            {lic.status === "active" ? "আপডেট" : "রিনিউ"}
                          </button>
                          {lic.status === "active" && <button onClick={() => handleRevokeLicense(lic.id)} className="text-[10px] text-destructive underline">বাতিল</button>}
                        </div>
                      </div>

                      {/* Inline Edit Panel */}
                      {editingLicenseId === lic.id && (
                        <div className="mt-2 p-2.5 rounded-lg border border-accent/30 bg-accent/5 space-y-2">
                          <p className="text-[10px] font-semibold text-foreground">লাইসেন্স আপডেট করুন</p>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(["30days", "1year", "lifetime"] as LicenseType[]).map((type) => (
                              <button key={type} onClick={() => setEditLicType(type)}
                                className={`rounded-md p-1.5 text-center transition-all border ${editLicType === type ? "border-accent bg-accent/10 font-bold" : "border-border/50"}`}>
                                <p className="text-[10px] text-foreground">{getLicenseTypeLabel(type)}</p>
                              </button>
                            ))}
                          </div>
                          <div className="flex gap-1.5">
                            <Button size="sm" className="h-7 text-[10px] flex-1" onClick={() => handleUpdateLicense(lic.id)}>
                              <RefreshCw className="h-3 w-3 mr-1" /> আপডেট
                            </Button>
                            <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => setEditingLicenseId(null)}>
                              বাতিল
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SMS Tab */}
        {activeTab === "sms" && (
          <div className="space-y-4 animate-fade-in">
            {/* Add Credits */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10">
                  <MessageSquare className="h-5 w-5 text-blue-500" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-foreground">SMS ক্রেডিট যোগ করুন</h2>
                  <p className="text-xs text-muted-foreground">সমিতিকে SMS ক্রেডিট বরাদ্দ করুন</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">সমিতি কোড</Label>
                  <Input placeholder="GFDO" value={smsSamitiCode} onChange={(e) => setSmsSamitiCode(e.target.value.toUpperCase())} className="h-10 font-mono uppercase" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">সমিতির নাম</Label>
                  <Input placeholder="গ্রামীণ উন্নয়ন সমিতি" value={smsSamitiName} onChange={(e) => setSmsSamitiName(e.target.value)} className="h-10" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">ক্রেডিট পরিমাণ</Label>
                  <Input type="number" placeholder="100" value={smsAmount} onChange={(e) => setSmsAmount(e.target.value)} className="h-10" />
                </div>
                <Button onClick={handleAddSmsCredits} className="w-full h-10 font-semibold">
                  <CreditCard className="h-4 w-4 mr-2" /> ক্রেডিট যোগ করুন
                </Button>
              </div>
            </div>

            {/* Credits List */}
            {smsCredits.length > 0 && (
              <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-3">
                <h3 className="text-sm font-semibold text-foreground">সকল SMS ক্রেডিট ({smsCredits.length} সমিতি)</h3>
                <div className="space-y-2">
                  {smsCredits.map((c, i) => {
                    const remaining = c.totalCredits - c.usedCredits;
                    const pct = c.totalCredits > 0 ? (c.usedCredits / c.totalCredits) * 100 : 0;
                    return (
                      <div key={i} className="rounded-lg p-3 border border-border/50 bg-muted/10 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs font-semibold text-foreground">{c.samitiCode} — {c.samitiName}</p>
                            <p className="text-[10px] text-muted-foreground">মোট: {c.totalCredits} | ব্যবহৃত: {c.usedCredits} | বাকি: {remaining}</p>
                          </div>
                          <span className={`text-sm font-bold ${remaining > 20 ? "text-green-600" : remaining > 0 ? "text-amber-600" : "text-destructive"}`}>{remaining}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${pct > 80 ? "bg-destructive" : pct > 50 ? "bg-amber-500" : "bg-green-500"}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Domains Tab */}
        {activeTab === "domains" && (
          <div className="space-y-4 animate-fade-in">
            {/* Domain Assignment Form */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                  <Globe className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-foreground">ডোমেইন অ্যাসাইন করুন</h2>
                  <p className="text-xs text-muted-foreground">সমিতির জন্য সাবডোমেইন বা কাস্টম ডোমেইন সেটআপ</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">সমিতি কোড *</Label>
                  <Input placeholder="GFDO" value={domSamitiCode} onChange={(e) => setDomSamitiCode(e.target.value.toUpperCase())} className="h-10 font-mono uppercase" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">সমিতির নাম *</Label>
                  <Input placeholder="গ্রামীণ উন্নয়ন সমিতি" value={domSamitiName} onChange={(e) => setDomSamitiName(e.target.value)} className="h-10" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">কাস্টম ডোমেইন (ঐচ্ছিক)</Label>
                  <Input placeholder="samiti.example.com" value={domCustomDomain} onChange={(e) => setDomCustomDomain(e.target.value)} className="h-10 font-mono" />
                  <p className="text-[10px] text-muted-foreground">ফাঁকা রাখলে শুধু সাবডোমেইন (code.{MAIN_DOMAIN}) অ্যাসাইন হবে</p>
                </div>
                <Button onClick={handleAddDomain} className="w-full h-10 font-semibold">
                  <Globe className="h-4 w-4 mr-2" /> ডোমেইন অ্যাসাইন করুন
                </Button>
              </div>
            </div>

            {/* DNS Guide for Custom Domain */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <ExternalLink className="h-4 w-4 text-primary" /> কাস্টম ডোমেইন সেটআপ গাইড
              </h3>
              <p className="text-xs text-muted-foreground">
                ইউজার যদি নিজের ডোমেইন (যেমন: samiti.com) কানেক্ট করতে চায়, নিচের দুটি পদ্ধতির যেকোনো একটি অনুসরণ করতে হবে:
              </p>

              {/* Option 1: Nameserver */}
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2">
                <p className="text-[11px] font-bold text-foreground">✅ অপশন ১: নেমসার্ভার পরিবর্তন (সুপারিশকৃত — সবচেয়ে সহজ)</p>
                <p className="text-[10px] text-muted-foreground">ডোমেইন রেজিস্ট্রারে গিয়ে নেমসার্ভার পরিবর্তন করুন:</p>
                <div className="rounded-md bg-muted/40 border border-border/50 p-2.5 space-y-1">
                  <p className="font-mono text-[11px] text-primary font-semibold">ns1.dns-parking.com</p>
                  <p className="font-mono text-[11px] text-primary font-semibold">ns2.dns-parking.com</p>
                </div>
                <p className="text-[10px] text-muted-foreground italic">এতে সব DNS Hostinger থেকে ম্যানেজ হবে। Hostinger hPanel থেকে ডোমেইন যোগ ও SSL ইস্যু করুন।</p>
              </div>

              {/* Option 2: DNS Records */}
              <div className="rounded-lg border border-border/50 bg-muted/10 p-3 space-y-2">
                <p className="text-[11px] font-bold text-foreground">⚙️ অপশন ২: শুধু DNS রেকর্ড পরিবর্তন (নেমসার্ভার অপরিবর্তিত)</p>
                <p className="text-[10px] text-muted-foreground">নেমসার্ভার যেখানে আছে সেখানেই রেখে শুধু নিচের রেকর্ড যোগ করুন:</p>
                <div className="rounded-md bg-muted/30 border border-border/50 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/50 bg-secondary/30">
                        <th className="px-3 py-1.5 text-left font-semibold text-foreground">টাইপ</th>
                        <th className="px-3 py-1.5 text-left font-semibold text-foreground">নেম</th>
                        <th className="px-3 py-1.5 text-left font-semibold text-foreground">ভ্যালু</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-border/30">
                        <td className="px-3 py-1.5 font-mono text-foreground">A</td>
                        <td className="px-3 py-1.5 font-mono text-foreground">@</td>
                        <td className="px-3 py-1.5 font-mono text-primary">{SERVER_IP}</td>
                      </tr>
                      <tr className="border-b border-border/30">
                        <td className="px-3 py-1.5 font-mono text-foreground">A</td>
                        <td className="px-3 py-1.5 font-mono text-foreground">www</td>
                        <td className="px-3 py-1.5 font-mono text-primary">{SERVER_IP}</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-1.5 font-mono text-foreground">CNAME</td>
                        <td className="px-3 py-1.5 font-mono text-foreground">www</td>
                        <td className="px-3 py-1.5 font-mono text-primary">{MAIN_DOMAIN}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="text-xs"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `📌 অপশন ১ — নেমসার্ভার:\nns1.dns-parking.com\nns2.dns-parking.com\n\n📌 অপশন ২ — DNS রেকর্ড:\nA Record: @ → ${SERVER_IP}\nA Record: www → ${SERVER_IP}\nCNAME: www → ${MAIN_DOMAIN}`
                  );
                  setCopiedDns(true);
                  toast.success("সম্পূর্ণ DNS তথ্য কপি হয়েছে!");
                  setTimeout(() => setCopiedDns(false), 2000);
                }}
              >
                {copiedDns ? <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                {copiedDns ? "কপি হয়েছে" : "সম্পূর্ণ DNS তথ্য কপি করুন"}
              </Button>

              <div className="rounded-lg bg-accent/5 border border-accent/20 p-3 space-y-1.5">
                <p className="text-[11px] font-semibold text-foreground">📋 ইউজারকে ধাপে ধাপে জানাবেন:</p>
                <ol className="text-[10px] text-muted-foreground space-y-1 list-decimal list-inside">
                  <li>ডোমেইন রেজিস্ট্রার (Namecheap, GoDaddy, etc.) এ লগইন করুন</li>
                  <li>নেমসার্ভার পরিবর্তন করুন <strong>অথবা</strong> DNS রেকর্ড যোগ করুন</li>
                  <li>Hostinger hPanel → Websites → Add Website → কাস্টম ডোমেইন যোগ করুন</li>
                  <li>DNS প্রপাগেশনের জন্য ২৪-৭২ ঘণ্টা অপেক্ষা করুন</li>
                  <li>Hostinger hPanel → SSL → Force HTTPS চালু করুন</li>
                  <li>ব্রাউজারে ডোমেইন দিয়ে সাইট লোড হচ্ছে কি না পরীক্ষা করুন</li>
                </ol>
              </div>
            </div>

            {/* Domain List */}
            {domains.length > 0 && (
              <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-3">
                <h3 className="text-sm font-semibold text-foreground">সকল ডোমেইন ({domains.length} সমিতি)</h3>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {domains.map((d) => (
                    <div key={d.samitiCode} className={`rounded-lg p-3 border text-xs space-y-1.5 ${d.status === "active" ? "border-green-200 bg-green-50/50 dark:border-green-800 dark:bg-green-900/10" : d.status === "pending" ? "border-amber-200 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-900/10" : "border-border/50 bg-muted/20 opacity-60"}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">{d.samitiCode} — {d.samitiName}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${d.status === "active" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300" : d.status === "pending" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300" : "bg-muted text-muted-foreground"}`}>
                          {d.status === "active" ? "সক্রিয়" : d.status === "pending" ? "অপেক্ষমাণ" : "নিষ্ক্রিয়"}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-[10px] text-muted-foreground">
                          🌐 সাবডোমেইন: <span className="font-mono text-primary">{d.subdomain}</span>
                        </p>
                        {d.customDomain && (
                          <p className="text-[10px] text-muted-foreground">
                            🔗 কাস্টম: <span className="font-mono text-primary">{d.customDomain}</span>
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button onClick={() => handleToggleDomainStatus(d.samitiCode)} className="text-[10px] text-primary underline">
                          {d.status === "active" ? "নিষ্ক্রিয় করুন" : "সক্রিয় করুন"}
                        </button>
                        <button onClick={() => handleRemoveDomain(d.samitiCode)} className="text-[10px] text-destructive underline">মুছুন</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default MotherPanel;
