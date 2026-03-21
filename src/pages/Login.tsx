import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, Loader2, CheckCircle2, XCircle, Wifi } from "lucide-react";
import { login, isConfigured, setScriptUrl, getScriptUrl, lookupSamiti, getRegistryUrl } from "@/lib/googleSheets";
import { saveAuth, createDefaultMember } from "@/lib/auth";
import { isMysqlConfigured, saveMysqlConfigToRegistry } from "@/lib/backendService";
import { lookupFullConfig, applyRegistryConfig } from "@/lib/registryLookup";
import { useToast } from "@/hooks/use-toast";
import { detectSubdomainCode } from "@/lib/subdomainDetect";

import gfdoLogo from "@/assets/gfdo-logo.jpg";
import { getDriveImageUrl } from "@/lib/driveImage";

const SAMITI_CODE_KEY = "samiti_code";
const SAMITI_REGISTRY_KEY = "samiti_registry_local";
const SETUP_USERNAME = "setup";
const SETUP_PASSWORD = "New@somity!";

const Login = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [samitiCode, setSamitiCode] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showCodeField, setShowCodeField] = useState(true);
  const [urlStatus, setUrlStatus] = useState<"idle" | "checking" | "ok" | "error">("idle");
  const [subdomainDetected, setSubdomainDetected] = useState(false);

  useEffect(() => {
    // Priority 1: Detect from subdomain
    const subCode = detectSubdomainCode();
    if (subCode) {
      setSamitiCode(subCode);
      setShowCodeField(false);
      setSubdomainDetected(true);
      localStorage.setItem(SAMITI_CODE_KEY, subCode);
      return;
    }
    // Priority 2: Saved code in localStorage
    const savedCode = localStorage.getItem(SAMITI_CODE_KEY);
    if (savedCode) {
      setSamitiCode(savedCode);
      setShowCodeField(false);
    }
  }, []);

  const handleChangeSamiti = () => {
    localStorage.removeItem(SAMITI_CODE_KEY);
    setSamitiCode("");
    setShowCodeField(true);
    setUrlStatus("idle");
  };

  const handleTestUrl = async () => {
    if (!samitiCode) {
      toast({ title: "ত্রুটি", description: "প্রথমে সমিতি কোড দিন", variant: "destructive" });
      return;
    }
    if (samitiCode.toUpperCase() === "NEW") return;

    setUrlStatus("checking");
    try {
      let scriptUrl = getScriptUrl();
      if (!scriptUrl) {
        const localRegistry = JSON.parse(localStorage.getItem(SAMITI_REGISTRY_KEY) || "{}");
        scriptUrl = localRegistry[samitiCode.toUpperCase()];
      }
      if (!scriptUrl && getRegistryUrl()) {
        try {
          const data = await lookupSamiti(samitiCode.toUpperCase());
          if (data?.script_url) scriptUrl = data.script_url;
        } catch {}
      }

      if (!scriptUrl) {
        setUrlStatus("error");
        toast({ title: "URL পাওয়া যায়নি", description: "এই সমিতি কোডের জন্য কোনো স্ক্রিপ্ট URL নেই।", variant: "destructive" });
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ action: "ping" }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        setUrlStatus("ok");
        toast({ title: "সংযোগ সফল ✅", description: "স্ক্রিপ্ট সার্ভার সচল আছে।" });
      } else {
        setUrlStatus("error");
        toast({ title: "সংযোগ ব্যর্থ", description: `সার্ভার স্ট্যাটাস: ${res.status}`, variant: "destructive" });
      }
    } catch (err) {
      setUrlStatus("error");
      toast({
        title: "সংযোগ ব্যর্থ ❌",
        description: "স্ক্রিপ্ট সার্ভারে পৌঁছানো যাচ্ছে না। URL পুরনো হতে পারে বা স্ক্রিপ্ট বন্ধ আছে। Google Apps Script রি-ডিপ্লয় করুন।",
        variant: "destructive",
      });
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!samitiCode || !username || !password) {
      toast({ title: "ত্রুটি", description: "সমিতি কোড, ইউজারনেম ও পাসওয়ার্ড দিন", variant: "destructive" });
      return;
    }

    // Secret NEW samiti setup flow
    if (samitiCode.toUpperCase() === "NEW") {
      if (username === SETUP_USERNAME && password === SETUP_PASSWORD) {
        navigate("/samiti-setup");
        return;
      } else {
        toast({ title: "ত্রুটি", description: "ভুল তথ্য দেওয়া হয়েছে", variant: "destructive" });
        return;
      }
    }

    // Normal login
    setLoading(true);
    try {
      // ===== Unified lookup: Supabase → Mother Sheet =====
      const registryConfig = await lookupFullConfig(samitiCode);
      
      let scriptUrl = getScriptUrl();
      
      if (registryConfig) {
        // সব কনফিগ (MySQL, License, Backend Type) একসাথে localStorage-এ সেভ
        applyRegistryConfig(registryConfig, samitiCode);
        if (registryConfig.script_url) {
          scriptUrl = registryConfig.script_url;
        }
      }
      
      // Fallback: local cache
      if (!scriptUrl) {
        const localRegistry = JSON.parse(localStorage.getItem(SAMITI_REGISTRY_KEY) || "{}");
        scriptUrl = localRegistry[samitiCode.toUpperCase()];
      }

      // Fallback: Mother Sheet direct lookup (if unified failed)
      if (!scriptUrl && getRegistryUrl()) {
        try {
          const data = await lookupSamiti(samitiCode.toUpperCase());
          if (data?.script_url) {
            scriptUrl = data.script_url;
            const reg = JSON.parse(localStorage.getItem(SAMITI_REGISTRY_KEY) || "{}");
            reg[samitiCode.toUpperCase()] = scriptUrl;
            localStorage.setItem(SAMITI_REGISTRY_KEY, JSON.stringify(reg));
          }
        } catch (err) {
          console.error("Registry lookup failed:", err);
        }
      }

      if (!scriptUrl) {
        toast({ 
          title: "URL পাওয়া যায়নি", 
          description: "এই সমিতি কোডটি পাওয়া যায়নি। সঠিক কোড দিন অথবা অ্যাডমিনের সাথে যোগাযোগ করুন।", 
          variant: "destructive" 
        });
        setLoading(false);
        return;
      }

      setScriptUrl(scriptUrl);
      localStorage.setItem(SAMITI_CODE_KEY, samitiCode.toUpperCase());

      // পুরনো ডিভাইসে লোকাল কনফিগ থাকলে সেন্ট্রালে ব্যাকফিল
      if (!registryConfig && isMysqlConfigured()) {
        await saveMysqlConfigToRegistry(samitiCode).catch(() => {});
      }

      const result = await login(username, password);
      if (result.success && result.member) {
        saveAuth(result.member);
        // লগইনে নোটিফিকেশন পারমিশন চাওয়া ও সাবস্ক্রাইব
        try {
          const { requestPushPermission, subscribeToPush, isPushPermissionGranted, isPushSupported } = await import("@/lib/pushNotification");
          if (isPushSupported() && !isPushPermissionGranted()) {
            await requestPushPermission();
          }
          // পারমিশন থাকলে সাবস্ক্রিপশন সেভ করো
          if (isPushPermissionGranted()) {
            const samitiCode = localStorage.getItem("samiti_code") || "";
            await subscribeToPush(samitiCode, result.member.id);
            console.log("✅ Push subscribed for", result.member.id);
          } else {
            console.warn("⚠️ Push permission not granted:", typeof Notification !== "undefined" ? Notification.permission : "N/A");
          }
        } catch (err) {
          console.warn("Push subscription error:", err);
        }
        toast({ title: "সফল!", description: `স্বাগতম, ${result.member.name}` });
        navigate("/dashboard");
      } else {
        toast({ title: "ত্রুটি", description: result.error || "ভুল ইউজারনেম বা পাসওয়ার্ড", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "সার্ভার ত্রুটি", description: err instanceof Error ? err.message : "আবার চেষ্টা করুন", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col gradient-hero">
      <div className="flex flex-1 flex-col items-center justify-center px-6">
         <div className="mb-8 flex flex-col items-center animate-fade-in">
           <img src={localStorage.getItem("samiti_logo") ? getDriveImageUrl(localStorage.getItem("samiti_logo")!) : gfdoLogo} alt="সমিতি লোগো" className="mb-4 h-24 w-24 rounded-full shadow-lg object-cover" />
           <h1 className="text-2xl font-bold text-primary-foreground">সমিতি ম্যানেজার</h1>
           <p className="mt-0.5 text-sm text-primary-foreground/90">আপনার সমিতি, আপনার নিয়ন্ত্রণে</p>
         </div>

        <div className="w-full max-w-sm animate-slide-up">
          <div className="rounded-2xl bg-card p-6 shadow-xl">
            <h2 className="mb-5 text-center text-lg font-semibold text-foreground">লগইন করুন</h2>
            <form onSubmit={handleLogin} className="space-y-4">
              {showCodeField ? (
                <div className="space-y-2">
                  <Label htmlFor="samitiCode">সমিতি কোড</Label>
                  <Input
                    id="samitiCode"
                    placeholder="সমিতির কোড দিন (যেমন: GFDO)"
                    value={samitiCode}
                    onChange={(e) => setSamitiCode(e.target.value.toUpperCase())}
                    className="h-11 font-mono uppercase"
                    disabled={loading}
                  />
                   <Button
                     type="button"
                     variant="outline"
                     size="sm"
                     onClick={handleTestUrl}
                     disabled={urlStatus === "checking" || !samitiCode}
                     className="mt-1 w-full text-xs"
                   >
                     {urlStatus === "checking" ? (
                       <><Loader2 className="h-3 w-3 mr-1 animate-spin" /> পরীক্ষা করা হচ্ছে...</>
                     ) : urlStatus === "ok" ? (
                       <><CheckCircle2 className="h-3 w-3 mr-1 text-primary" /> সংযোগ সফল</>
                     ) : urlStatus === "error" ? (
                       <><XCircle className="h-3 w-3 mr-1 text-destructive" /> সংযোগ ব্যর্থ — আবার চেষ্টা করুন</>
                     ) : (
                       <><Wifi className="h-3 w-3 mr-1" /> স্ক্রিপ্ট সংযোগ পরীক্ষা</>
                     )}
                   </Button>
                 </div>
              ) : (
                <div className="flex items-center justify-between rounded-lg bg-primary/5 px-3 py-2">
                  <div>
                    <p className="text-xs text-muted-foreground">সমিতি কোড</p>
                    <p className="text-sm font-bold font-mono text-primary">{samitiCode}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleChangeSamiti}
                    className="text-xs text-primary underline"
                  >
                    পরিবর্তন
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="username">ইউজারনেম / মোবাইল নম্বর / সদস্য আইডি</Label>
                <Input
                  id="username"
                  placeholder="ইউজারনেম, মোবাইল বা সদস্য আইডি"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="h-11"
                  disabled={loading}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">পাসওয়ার্ড</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="আপনার পাসওয়ার্ড দিন"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 pr-10"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" className="h-11 w-full text-base font-semibold" disabled={loading}>
                {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> লগইন হচ্ছে...</> : "লগইন"}
              </Button>
            </form>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              পাসওয়ার্ড ভুলে গেছেন? অ্যাডমিনের সাথে যোগাযোগ করুন
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
