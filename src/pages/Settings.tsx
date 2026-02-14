import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Settings as SettingsIcon, Save, CheckCircle2, Link, ArrowLeft, Copy, Check, Lock, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getScriptUrl, setScriptUrl, getRegistryUrl, setRegistryUrl, registerSamiti } from "@/lib/googleSheets";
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
    
    // Also update registry sheet if configured
    const samitiCode = localStorage.getItem("samiti_code");
    if (samitiCode && registryUrl.trim()) {
      try {
        await registerSamiti({
          code: samitiCode,
          name: "GFDO Samiti", // Default name
          script_url: url.trim(),
        });
      } catch (err) {
        console.error("Registry update failed:", err);
      }
    }
    
    setSaved(true);
    toast.success("সংযোগ সেভ হয়েছে!");
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-primary px-4 pb-8 pt-12">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-primary-foreground/80 hover:text-primary-foreground">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-primary-foreground">সেটিংস</h1>
            <p className="text-sm text-primary-foreground/70">সংযোগ কনফিগার করুন</p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-3 pb-8">
        <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 animate-fade-in space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <Link className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">সংযোগ কনফিগারেশন</h2>
              <p className="text-xs text-muted-foreground">Google Sheets সংযোগ তথ্য</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="script-url" className="text-sm font-semibold">Database Apps Script URL</Label>
              <Input
                id="script-url"
                placeholder="https://script.google.com/macros/s/..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="h-11 text-xs"
              />
              <p className="text-[10px] text-muted-foreground">আপনার সমিতির নিজস্ব ডেটাবেস URL।</p>
            </div>

            {/* Registry URL - Password Protected */}
            <div className="space-y-2 rounded-lg border border-border/50 p-3 bg-muted/20">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-primary" />
                  Central Registry URL
                </Label>
                {registryUnlocked ? (
                  <button
                    type="button"
                    onClick={() => { setRegistryUnlocked(false); setShowPasswordInput(false); setOwnerPassword(""); }}
                    className="text-[10px] text-destructive underline"
                  >
                    লক করুন
                  </button>
                ) : null}
              </div>

              {registryUnlocked ? (
                <>
                  <Input
                    id="registry-url"
                    placeholder="https://script.google.com/macros/s/..."
                    value={registryUrl}
                    onChange={(e) => setRegistryUrlInput(e.target.value)}
                    className="h-11 text-xs"
                  />
                  <p className="text-[10px] text-muted-foreground">🔓 আনলক অবস্থায় আছে। পরিবর্তন করতে পারেন।</p>
                </>
              ) : (
                <>
                  <p className="text-[10px] text-muted-foreground">
                    🔒 এই URL সুরক্ষিত। দেখতে বা পরিবর্তন করতে ওনার পাসওয়ার্ড দিন।
                  </p>
                  {showPasswordInput ? (
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Input
                          type={showPassword ? "text" : "password"}
                          placeholder="ওনার পাসওয়ার্ড দিন"
                          value={ownerPassword}
                          onChange={(e) => setOwnerPassword(e.target.value)}
                          className="h-9 text-xs pr-8"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              const savedPw = localStorage.getItem(OWNER_PASSWORD_KEY) || DEFAULT_OWNER_PASSWORD;
                              if (ownerPassword === savedPw) {
                                setRegistryUnlocked(true);
                                toast.success("রেজিস্ট্রি আনলক হয়েছে");
                              } else {
                                toast.error("ভুল পাসওয়ার্ড!");
                              }
                              setOwnerPassword("");
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
                        >
                          {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <Button
                        size="sm"
                        className="h-9 text-xs"
                        onClick={() => {
                          const savedPw = localStorage.getItem(OWNER_PASSWORD_KEY) || DEFAULT_OWNER_PASSWORD;
                          if (ownerPassword === savedPw) {
                            setRegistryUnlocked(true);
                            toast.success("রেজিস্ট্রি আনলক হয়েছে");
                          } else {
                            toast.error("ভুল পাসওয়ার্ড!");
                          }
                          setOwnerPassword("");
                        }}
                      >
                        <ShieldCheck className="h-3.5 w-3.5 mr-1" /> আনলক
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full h-9 text-xs"
                      onClick={() => setShowPasswordInput(true)}
                    >
                      <Lock className="h-3.5 w-3.5 mr-1.5" /> আনলক করুন
                    </Button>
                  )}
                </>
              )}
            </div>

            <Button onClick={handleSave} className="w-full h-11 font-semibold" disabled={saved}>
              {saved ? (
                <><CheckCircle2 className="h-4 w-4 mr-2" /> সেভ হয়েছে</>
              ) : (
                <><Save className="h-4 w-4 mr-2" /> সকল পরিবর্তন সেভ করুন</>
              )}
            </Button>
          </div>
        </div>

        {/* Setup Guide */}
        <div className="mt-4 rounded-xl bg-card p-5 shadow-sm border border-border/50 space-y-4">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <SettingsIcon className="h-4 w-4 text-primary" />
            পূর্ণাঙ্গ সেটআপ গাইড
          </h3>

          {/* ধাপ ১ */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">১</span>
              Google Sheets তৈরি করুন
            </h4>
            <p className="text-[11px] text-muted-foreground leading-relaxed pl-7">
              <a href="https://sheets.google.com" target="_blank" rel="noreferrer" className="text-primary underline">sheets.google.com</a> এ গিয়ে একটি <strong>নতুন স্প্রেডশিট</strong> তৈরি করুন। নাম দিন যেমন: "আমার সমিতি ডেটাবেস"।
            </p>
          </div>

          {/* ধাপ ২ */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">২</span>
              Apps Script ওপেন করুন
            </h4>
            <p className="text-[11px] text-muted-foreground leading-relaxed pl-7">
              স্প্রেডশিটের মেনু থেকে <strong>Extensions → Apps Script</strong> এ ক্লিক করুন। একটি নতুন স্ক্রিপ্ট এডিটর খুলবে।
            </p>
          </div>

          {/* ধাপ ৩ */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৩</span>
              কোড পেস্ট করুন
            </h4>
            <p className="text-[11px] text-muted-foreground leading-relaxed pl-7">
              নিচের বাটন থেকে কোড কপি করুন। Apps Script এডিটরে <strong>Code.gs</strong> ফাইলের সব পুরনো কোড মুছে নতুন কোড পেস্ট করুন। তারপর <strong>Ctrl+S</strong> দিয়ে সেভ করুন।
            </p>
            <div className="pl-7">
              <Button
                onClick={handleCopyCode}
                variant="outline"
                size="sm"
                className="w-full h-9 text-xs font-semibold"
              >
                {copied ? (
                  <><Check className="h-3.5 w-3.5 mr-1.5" /> কোড কপি হয়েছে!</>
                ) : (
                  <><Copy className="h-3.5 w-3.5 mr-1.5" /> Apps Script কোড কপি করুন</>
                )}
              </Button>
            </div>
          </div>

          {/* ধাপ ৪ */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৪</span>
              appsscript.json কনফিগার করুন
            </h4>
            <p className="text-[11px] text-muted-foreground leading-relaxed pl-7">
              Apps Script এডিটরে বাম পাশে <strong>⚙️ Project Settings</strong> এ গিয়ে <strong>"Show 'appsscript.json' manifest file in editor"</strong> চেকবক্সে টিক দিন। তারপর <strong>appsscript.json</strong> ফাইলে গিয়ে সব মুছে নিচের কোড পেস্ট করুন:
            </p>
            <div className="pl-7">
              <pre className="bg-muted/50 rounded-lg p-3 text-[10px] text-foreground overflow-x-auto border border-border/50 leading-relaxed">
{`{
  "timeZone": "Asia/Dhaka",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "webapp": {
    "access": "ANYONE_ANONYMOUS",
    "executeAs": "USER_DEPLOYING"
  },
  "oauthScopes": [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/script.external_request"
  ]
}`}
              </pre>
            </div>
          </div>

          {/* ধাপ ৫ */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">৫</span>
              ডিপ্লয় করুন
            </h4>
            <ol className="text-[11px] text-muted-foreground leading-relaxed pl-7 space-y-1 list-decimal list-inside">
              <li>উপরে <strong>Deploy → New deployment</strong> ক্লিক করুন</li>
              <li>Type হিসেবে <strong>"Web app"</strong> সিলেক্ট করুন</li>
              <li>Description লিখুন (যেমন: "v1")</li>
              <li><strong>"Who has access"</strong> এ <strong>"Anyone"</strong> সিলেক্ট করুন</li>
              <li><strong>Deploy</strong> ক্লিক করুন ও পারমিশন <strong>Allow</strong> করুন</li>
              <li>প্রাপ্ত <strong>Web App URL</strong> কপি করে উপরের "Database Apps Script URL" ফিল্ডে পেস্ট করুন</li>
            </ol>
          </div>

          {/* সতর্কতা */}
          <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 space-y-1.5">
            <p className="text-[11px] font-bold text-destructive flex items-center gap-1.5">
              ⚠️ গুরুত্বপূর্ণ সতর্কতা
            </p>
            <ul className="text-[10px] text-destructive/80 leading-relaxed space-y-1 list-disc list-inside">
              <li>কোডে কোনো পরিবর্তন করলে সবসময় <strong>New deployment</strong> তৈরি করুন — "Manage deployments" করলে নতুন পারমিশন কাজ করবে না।</li>
              <li>নতুন ডিপ্লয়মেন্টে <strong>নতুন URL</strong> পাবেন — সেটি অবশ্যই এখানে আপডেট করুন।</li>
              <li>ফাইল আপলোড (ছবি, NID) কাজ করতে হলে <strong>appsscript.json</strong> এ Drive স্কোপ থাকা বাধ্যতামূলক।</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
