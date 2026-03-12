import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Save, CheckCircle2, Copy, Check, ArrowLeft, Settings as SettingsIcon, RefreshCw, AlertTriangle, CheckCircle, Lock as LockIcon, Eye, EyeOff, ShieldCheck, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { setScriptUrl, registerSamiti, setRegistryUrl, getRegistryUrl, checkSamitiCode, generateSamitiCode } from "@/lib/googleSheets";
import { saveAuth, createDefaultMember } from "@/lib/auth";
import { toast } from "sonner";

const SAMITI_CODE_KEY = "samiti_code";
const SAMITI_REGISTRY_KEY = "samiti_registry_local";

const SamitiSetup = () => {
  const navigate = useNavigate();
  const [registryUrl, setRegistryUrlState] = useState(getRegistryUrl());
  const [samitiName, setSamitiName] = useState("");
  const [samitiCode, setSamitiCode] = useState("");
  const [scriptUrl, setScriptUrlState] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [registryCopied, setRegistryCopied] = useState(false);
  const [step, setStep] = useState<"script" | "setup">("script");
  const [codeStatus, setCodeStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const [generatingCode, setGeneratingCode] = useState(false);
  const [showRegistryPopup, setShowRegistryPopup] = useState(false);
  const [registryPassword, setRegistryPassword] = useState("");
  const [registryUnlocked, setRegistryUnlocked] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);

  const OWNER_PASSWORD_KEY = "registry_owner_password";
  const DEFAULT_OWNER_PASSWORD = "Owner@Registry!2024";

  const handleCopyCode = async () => {
    try {
      const res = await fetch("/apps-script-code.js?v=" + Date.now());
      const code = await res.text();
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("কোড কপি হয়েছে!");
      setTimeout(() => setCopied(false), 3000);
    } catch { toast.error("কপি করতে সমস্যা হয়েছে।"); }
  };

  const handleCopyRegistryCode = async () => {
    try {
      const res = await fetch("/registry-script.js?v=" + Date.now());
      const code = await res.text();
      await navigator.clipboard.writeText(code);
      setRegistryCopied(true);
      toast.success("রেজিস্ট্রি কোড কপি হয়েছে!");
      setTimeout(() => setRegistryCopied(false), 3000);
    } catch { toast.error("কপি করতে সমস্যা হয়েছে।"); }
  };

  const handleCheckCode = async (code: string) => {
    if (!code.trim() || code.length < 3) { setCodeStatus("idle"); return; }
    setCodeStatus("checking");
    try {
      const result = await checkSamitiCode(code.toUpperCase().trim());
      setCodeStatus(result.exists ? "taken" : "available");
      if (result.exists) toast.error(`কোড "${code}" আগে থেকেই ব্যবহৃত।`);
    } catch { setCodeStatus("idle"); }
  };

  const handleGenerateCode = async () => {
    setGeneratingCode(true);
    try {
      const result = await generateSamitiCode();
      setSamitiCode(result.code);
      setCodeStatus("available");
      toast.success(`ইউনিক কোড: ${result.code}`);
    } catch { toast.error("কোড জেনারেট করতে সমস্যা"); }
    finally { setGeneratingCode(false); }
  };

  const handleSave = async () => {
    if (!samitiName.trim() || !samitiCode.trim() || !scriptUrl.trim()) {
      toast.error("সমিতির নাম, কোড এবং Script URL দিন"); return;
    }
    if (codeStatus === "taken") { toast.error("এই কোড আগে থেকেই নেওয়া আছে।"); return; }
    if (!adminName.trim() || !adminUsername.trim() || !adminPassword.trim()) {
      toast.error("অ্যাডমিনিস্ট্রেটরের নাম, ইউজারনেম ও পাসওয়ার্ড দিন"); return;
    }
    setSaving(true);
    try {
      const localRegistry = JSON.parse(localStorage.getItem(SAMITI_REGISTRY_KEY) || "{}");
      localRegistry[samitiCode.toUpperCase().trim()] = scriptUrl.trim();
      localStorage.setItem(SAMITI_REGISTRY_KEY, JSON.stringify(localRegistry));
      if (registryUrl.trim()) {
        setRegistryUrl(registryUrl.trim());
        try { await registerSamiti({ code: samitiCode.toUpperCase().trim(), name: samitiName.trim(), script_url: scriptUrl.trim() }); } catch {}
      }
      setScriptUrl(scriptUrl.trim());
      localStorage.setItem(SAMITI_CODE_KEY, samitiCode.toUpperCase().trim());
      const adminMember = createDefaultMember({ id: "admin-001", name: adminName.trim(), username: adminUsername.trim(), role: "administrator" });
      adminMember.phone = adminPhone.trim();
      adminMember.password = adminPassword;
      saveAuth(adminMember);
      setSaved(true);
      toast.success("সমিতি সফলভাবে তৈরি হয়েছে!");
      setTimeout(() => navigate("/dashboard"), 1500);
    } catch (err) { toast.error(err instanceof Error ? err.message : "আবার চেষ্টা করুন"); }
    finally { setSaving(false); }
  };

  const tabList = [
    { id: "script" as const, label: "১. ডাটাবেস" },
    { id: "setup" as const, label: "২. সমিতি তথ্য" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-primary px-4 pb-8 pt-12">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <button onClick={() => navigate("/")} className="text-primary-foreground/80 hover:text-primary-foreground">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-primary-foreground">নতুন সমিতি সেটআপ</h1>
            <p className="text-sm text-primary-foreground/70">আপনার সমিতির অ্যাকাউন্ট তৈরি করুন</p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-3 pb-8">
        {/* Tabs */}
        <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {tabList.map((tab) => (
            <button key={tab.id} onClick={() => setStep(tab.id)}
              className={`shrink-0 rounded-xl px-3 py-2 text-xs font-medium transition-all ${step === tab.id ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground border border-border/50"}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Registry Popup */}
        {showRegistryPopup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
            <div className="w-full max-w-md rounded-xl bg-card p-5 shadow-2xl border border-border/50 animate-fade-in">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <LockIcon className="h-4 w-4 text-primary" /> সেন্ট্রাল রেজিস্ট্রি সেটিংস
                </h3>
                <button onClick={() => { setShowRegistryPopup(false); setRegistryUnlocked(false); setRegistryPassword(""); }} className="text-muted-foreground hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              </div>
              {!registryUnlocked ? (
                <div className="space-y-3">
                  <p className="text-[11px] text-muted-foreground">ওনার পাসওয়ার্ড দিন।</p>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Input type={showRegPassword ? "text" : "password"} placeholder="ওনার পাসওয়ার্ড" value={registryPassword} onChange={(e) => setRegistryPassword(e.target.value)} className="h-9 text-xs pr-8"
                        onKeyDown={(e) => { if (e.key === "Enter") { const pw = localStorage.getItem(OWNER_PASSWORD_KEY) || DEFAULT_OWNER_PASSWORD; if (registryPassword === pw) { setRegistryUnlocked(true); toast.success("আনলক"); } else toast.error("ভুল!"); setRegistryPassword(""); } }} />
                      <button type="button" onClick={() => setShowRegPassword(!showRegPassword)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground">
                        {showRegPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    <Button size="sm" className="h-9 text-xs" onClick={() => { const pw = localStorage.getItem(OWNER_PASSWORD_KEY) || DEFAULT_OWNER_PASSWORD; if (registryPassword === pw) { setRegistryUnlocked(true); toast.success("আনলক"); } else toast.error("ভুল!"); setRegistryPassword(""); }}>
                      <ShieldCheck className="h-3.5 w-3.5 mr-1" /> আনলক
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Registry Apps Script URL</Label>
                    <Input placeholder="https://script.google.com/macros/s/..." value={registryUrl} onChange={(e) => setRegistryUrlState(e.target.value)} className="h-10 text-xs" />
                  </div>
                  <Button onClick={handleCopyRegistryCode} variant="outline" size="sm" className="w-full h-8 text-[10px]">
                    {registryCopied ? "কোড কপি হয়েছে!" : "রেজিস্ট্রি কোড কপি করুন"}
                  </Button>
                  <Button onClick={() => { setRegistryUrl(registryUrl); toast.success("সেভ হয়েছে"); setShowRegistryPopup(false); setRegistryUnlocked(false); }} className="w-full h-9 text-xs font-semibold">
                    <Save className="h-3.5 w-3.5 mr-1.5" /> সেভ
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 1: Script */}
        {step === "script" && (
          <div className="space-y-4 animate-fade-in">
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50">
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <button onClick={() => setShowRegistryPopup(true)} className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/10 hover:bg-primary/20 transition-colors" title="রেজিস্ট্রি সেটিংস">
                  <SettingsIcon className="h-3.5 w-3.5 text-primary" />
                </button>
                Google Apps Script সেটআপ গাইড
              </h3>
              <ol className="space-y-2 text-xs text-muted-foreground leading-relaxed">
                {["Google Sheets এ নতুন স্প্রেডশিট তৈরি করুন", "Extensions → Apps Script এ যান", "নিচের কোড কপি করে Code.gs ফাইলে পেস্ট করুন", "Project Settings → Show appsscript.json চেক করুন", "appsscript.json এ OAuth স্কোপ বসান", "Deploy → New deployment → Web app → Anyone → Deploy", "Authorize access করুন", "Web App URL কপি করে পরের ধাপে দিন"].map((text, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">{i + 1}</span>
                    <span>{text}</span>
                  </li>
                ))}
              </ol>
              <pre className="mt-3 rounded-lg bg-muted/50 p-3 text-[10px] text-muted-foreground overflow-x-auto border border-border/50 leading-relaxed">
{`{
  "timeZone": "Asia/Dhaka",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "webapp": { "executeAs": "USER_DEPLOYING", "access": "ANYONE_ANONYMOUS" },
  "oauthScopes": [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/script.external_request"
  ]
}`}
              </pre>
              <Button onClick={handleCopyCode} variant="outline" className="w-full mt-4 h-10 text-sm font-semibold">
                {copied ? <><Check className="h-4 w-4 mr-2" /> কপি হয়েছে!</> : <><Copy className="h-4 w-4 mr-2" /> Apps Script কোড কপি</>}
              </Button>
              <Button onClick={() => setStep("setup")} className="w-full mt-3 h-10 text-sm font-semibold">পরের ধাপে →</Button>
            </div>
          </div>
        )}

        {/* Step 2: Samiti Info */}
        {step === "setup" && (
          <div className="space-y-4 animate-fade-in">
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50">
              <h3 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                <SettingsIcon className="h-4 w-4 text-primary" /> সমিতির তথ্য
              </h3>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">সমিতির নাম</Label>
                  <Input placeholder="যেমন: গ্রামীণ উন্নয়ন সমিতি" value={samitiName} onChange={(e) => setSamitiName(e.target.value)} className="h-10" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">সমিতি কোড (ইউনিক)</Label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Input placeholder="যেমন: GFDO" value={samitiCode}
                        onChange={(e) => { setSamitiCode(e.target.value.toUpperCase()); setCodeStatus("idle"); }}
                        onBlur={() => handleCheckCode(samitiCode)}
                        className={`h-10 font-mono uppercase pr-8 ${codeStatus === "taken" ? "border-destructive" : codeStatus === "available" ? "border-green-500" : ""}`}
                      />
                      {codeStatus === "checking" && <RefreshCw className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground animate-spin" />}
                      {codeStatus === "available" && <CheckCircle className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-green-500" />}
                      {codeStatus === "taken" && <AlertTriangle className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-destructive" />}
                    </div>
                    <Button type="button" variant="outline" size="sm" className="h-10 text-[10px] shrink-0 px-3" onClick={handleGenerateCode} disabled={generatingCode}>
                      {generatingCode ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : "অটো"}
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Google Apps Script URL</Label>
                  <Input placeholder="https://script.google.com/macros/s/..." value={scriptUrl} onChange={(e) => setScriptUrlState(e.target.value)} className="h-10 text-xs" />
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50">
              <h3 className="text-sm font-semibold text-foreground mb-4">অ্যাডমিনিস্ট্রেটর তথ্য</h3>
              <div className="space-y-3">
                <div className="space-y-1.5"><Label className="text-xs">নাম</Label><Input placeholder="অ্যাডমিনিস্ট্রেটরের নাম" value={adminName} onChange={(e) => setAdminName(e.target.value)} className="h-10" /></div>
                <div className="space-y-1.5"><Label className="text-xs">ফোন নম্বর</Label><Input placeholder="০১XXXXXXXXX" value={adminPhone} onChange={(e) => setAdminPhone(e.target.value)} className="h-10" /></div>
                <div className="space-y-1.5"><Label className="text-xs">ইউজারনেম</Label><Input placeholder="লগইনের জন্য" value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} className="h-10" /></div>
                <div className="space-y-1.5"><Label className="text-xs">পাসওয়ার্ড</Label><Input type="password" placeholder="পাসওয়ার্ড দিন" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className="h-10" /></div>
              </div>
            </div>

            <Button onClick={handleSave} className="w-full h-11 font-semibold" disabled={saving || saved}>
              {saved ? <><CheckCircle2 className="h-4 w-4 mr-2" /> তৈরি হয়েছে!</> : saving ? "তৈরি হচ্ছে..." : <><Save className="h-4 w-4 mr-2" /> সমিতি তৈরি করুন</>}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default SamitiSetup;
