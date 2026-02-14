import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Save, CheckCircle2, Link, Copy, Check, ArrowLeft, Settings as SettingsIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { setScriptUrl } from "@/lib/googleSheets";
import { saveAuth, createDefaultMember } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const SAMITI_CODE_KEY = "samiti_code";
const SAMITI_REGISTRY_KEY = "samiti_registry_local";

const SamitiSetup = () => {
  const navigate = useNavigate();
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
  const [step, setStep] = useState<"setup" | "script">("script");

  const handleCopyCode = async () => {
    try {
      const res = await fetch("/apps-script-code.js?v=" + Date.now());
      const code = await res.text();
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("কোড কপি হয়েছে! Apps Script এ পেস্ট করুন।");
      setTimeout(() => setCopied(false), 3000);
    } catch {
      toast.error("কপি করতে সমস্যা হয়েছে।");
    }
  };

  const handleSave = async () => {
    if (!samitiName.trim() || !samitiCode.trim() || !scriptUrl.trim()) {
      toast.error("সমিতির নাম, কোড এবং Script URL দিন");
      return;
    }
    if (!adminName.trim() || !adminUsername.trim() || !adminPassword.trim()) {
      toast.error("অ্যাডমিনিস্ট্রেটরের নাম, ইউজারনেম ও পাসওয়ার্ড দিন");
      return;
    }

    setSaving(true);
    try {
      // Save samiti in local registry
      const localRegistry = JSON.parse(localStorage.getItem(SAMITI_REGISTRY_KEY) || "{}");
      localRegistry[samitiCode.toUpperCase().trim()] = scriptUrl.trim();
      localStorage.setItem(SAMITI_REGISTRY_KEY, JSON.stringify(localRegistry));

      // Also save to cloud registry so other devices can find it
      try {
        await supabase.from("samiti_registry").upsert({
          code: samitiCode.toUpperCase().trim(),
          name: samitiName.trim(),
          script_url: scriptUrl.trim(),
        }, { onConflict: "code" });
      } catch {
        // Cloud save failed, local is enough for now
      }

      // Set the script URL locally
      setScriptUrl(scriptUrl.trim());
      localStorage.setItem(SAMITI_CODE_KEY, samitiCode.toUpperCase().trim());

      // Create administrator as a member in Google Sheets via login attempt
      // The administrator needs to be created in the Google Sheet first
      // For now, save auth locally and navigate to dashboard
      const adminMember = createDefaultMember({
        id: "admin-001",
        name: adminName.trim(),
        username: adminUsername.trim(),
        role: "administrator",
      });
      adminMember.phone = adminPhone.trim();
      adminMember.password = adminPassword;

      saveAuth(adminMember);
      setSaved(true);
      toast.success("সমিতি সফলভাবে তৈরি হয়েছে!");

      setTimeout(() => {
        navigate("/dashboard");
      }, 1500);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "আবার চেষ্টা করুন");
    } finally {
      setSaving(false);
    }
  };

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
        {/* Step Tabs */}
        <div className="mb-4 flex gap-2">
          <button
            onClick={() => setStep("script")}
            className={`flex-1 rounded-xl py-2.5 text-sm font-medium transition-all ${
              step === "script" ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground border border-border/50"
            }`}
          >
            ১. স্ক্রিপ্ট সেটআপ
          </button>
          <button
            onClick={() => setStep("setup")}
            className={`flex-1 rounded-xl py-2.5 text-sm font-medium transition-all ${
              step === "setup" ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground border border-border/50"
            }`}
          >
            ২. সমিতি তথ্য
          </button>
        </div>

        {step === "script" && (
          <div className="space-y-4 animate-fade-in">
            {/* Setup Guide */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50">
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <SettingsIcon className="h-4 w-4 text-primary" />
                Google Apps Script সেটআপ গাইড
              </h3>
              <ol className="space-y-2 text-xs text-muted-foreground leading-relaxed">
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">১</span>
                  <span><a href="https://sheets.google.com" target="_blank" rel="noreferrer" className="text-primary underline">Google Sheets</a> এ একটি নতুন স্প্রেডশিট তৈরি করুন</span>
                </li>
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">২</span>
                  <span>Extensions → Apps Script এ যান</span>
                </li>
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৩</span>
                  <span>নিচের কোড কপি করে Apps Script এর Code.gs ফাইলে পেস্ট করুন</span>
                </li>
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৪</span>
                  <span>Project Settings (⚙️) → "Show appsscript.json manifest file" চেক করুন</span>
                </li>
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৫</span>
                  <span>appsscript.json ফাইলে নিচের কোড পেস্ট করুন:</span>
                </li>
              </ol>

              <pre className="mt-2 rounded-lg bg-muted/50 p-3 text-[10px] text-muted-foreground overflow-x-auto border border-border/50 leading-relaxed">
{`{
  "timeZone": "Asia/Dhaka",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "webapp": {
    "executeAs": "USER_DEPLOYING",
    "access": "ANYONE_ANONYMOUS"
  },
  "oauthScopes": [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/script.external_request"
  ]
}`}
              </pre>

              <ol start={6} className="mt-3 space-y-2 text-xs text-muted-foreground leading-relaxed">
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৬</span>
                  <span>Deploy → <strong>New deployment</strong> → Web app → Anyone → Deploy</span>
                </li>
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৭</span>
                  <span>Authorize access এ ক্লিক করে পারমিশন দিন</span>
                </li>
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৮</span>
                  <span>Web App URL কপি করে পরের ধাপে পেস্ট করুন</span>
                </li>
              </ol>

              <Button onClick={handleCopyCode} variant="outline" className="w-full mt-4 h-10 text-sm font-semibold">
                {copied ? <><Check className="h-4 w-4 mr-2" /> কোড কপি হয়েছে!</> : <><Copy className="h-4 w-4 mr-2" /> Apps Script কোড কপি করুন</>}
              </Button>

              <Button onClick={() => setStep("setup")} className="w-full mt-3 h-10 text-sm font-semibold">
                পরের ধাপে যান →
              </Button>
            </div>
          </div>
        )}

        {step === "setup" && (
          <div className="space-y-4 animate-fade-in">
            {/* Samiti Info */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50">
              <h3 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                <SettingsIcon className="h-4 w-4 text-primary" />
                সমিতির তথ্য
              </h3>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="samiti-name" className="text-xs">সমিতির নাম</Label>
                  <Input id="samiti-name" placeholder="যেমন: গ্রামীণ উন্নয়ন সমিতি" value={samitiName} onChange={(e) => setSamitiName(e.target.value)} className="h-10" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="samiti-code" className="text-xs">সমিতি কোড (ইউনিক)</Label>
                  <Input id="samiti-code" placeholder="যেমন: GFDO (বড় হাতের ইংরেজি)" value={samitiCode} onChange={(e) => setSamitiCode(e.target.value.toUpperCase())} className="h-10 font-mono uppercase" />
                  <p className="text-[10px] text-muted-foreground">এই কোড দিয়ে সদস্যরা লগইন করবে</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="script-url" className="text-xs">Google Apps Script URL</Label>
                  <Input id="script-url" placeholder="https://script.google.com/macros/s/..." value={scriptUrl} onChange={(e) => setScriptUrlState(e.target.value)} className="h-10 text-xs" />
                </div>
              </div>
            </div>

            {/* Administrator Info */}
            <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50">
              <h3 className="text-sm font-semibold text-foreground mb-4">অ্যাডমিনিস্ট্রেটর তথ্য</h3>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-name" className="text-xs">নাম</Label>
                  <Input id="admin-name" placeholder="অ্যাডমিনিস্ট্রেটরের নাম" value={adminName} onChange={(e) => setAdminName(e.target.value)} className="h-10" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="admin-phone" className="text-xs">ফোন নম্বর</Label>
                  <Input id="admin-phone" placeholder="০১XXXXXXXXX" value={adminPhone} onChange={(e) => setAdminPhone(e.target.value)} className="h-10" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="admin-username" className="text-xs">ইউজারনেম</Label>
                  <Input id="admin-username" placeholder="লগইনের জন্য ইউজারনেম" value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} className="h-10" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="admin-password" className="text-xs">পাসওয়ার্ড</Label>
                  <Input id="admin-password" type="password" placeholder="পাসওয়ার্ড দিন" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className="h-10" />
                </div>
              </div>
            </div>

            <Button onClick={handleSave} className="w-full h-11 font-semibold" disabled={saving || saved}>
              {saved ? <><CheckCircle2 className="h-4 w-4 mr-2" /> সমিতি তৈরি হয়েছে!</> : saving ? "তৈরি হচ্ছে..." : <><Save className="h-4 w-4 mr-2" /> সমিতি তৈরি করুন</>}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default SamitiSetup;
