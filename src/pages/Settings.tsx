import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Settings as SettingsIcon, Save, CheckCircle2, Link, ArrowLeft, Copy, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getScriptUrl, setScriptUrl, getRegistryUrl, setRegistryUrl, registerSamiti } from "@/lib/googleSheets";
import { toast } from "sonner";

const Settings = () => {
  const navigate = useNavigate();
  const [url, setUrl] = useState(getScriptUrl());
  const [registryUrl, setRegistryUrlInput] = useState(getRegistryUrl());
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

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

            <div className="space-y-2">
              <Label htmlFor="registry-url" className="text-sm font-semibold">Central Registry URL (ঐচ্ছিক)</Label>
              <Input 
                id="registry-url" 
                placeholder="https://script.google.com/macros/s/..." 
                value={registryUrl} 
                onChange={(e) => setRegistryUrlInput(e.target.value)} 
                className="h-11 text-xs" 
              />
              <p className="text-[10px] text-muted-foreground">এটি সেন্ট্রাল রেজিস্ট্রি (কোড লুকআপ) URL।</p>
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
        <div className="mt-4 rounded-xl bg-card p-5 shadow-sm border border-border/50">
          <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <SettingsIcon className="h-4 w-4 text-primary" />
            সেটআপ গাইড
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
          </ol>

          <Button
            onClick={handleCopyCode}
            variant="outline"
            className="w-full mt-4 h-10 text-sm font-semibold"
          >
            {copied ? (
              <><Check className="h-4 w-4 mr-2" /> কোড কপি হয়েছে!</>
            ) : (
              <><Copy className="h-4 w-4 mr-2" /> Apps Script কোড কপি করুন</>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Settings;
