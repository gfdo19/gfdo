import { useState, useEffect } from "react";
import { Bell, Clock, Send, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { isMysqlConfigured, getMysqlApiUrl, getMysqlApiToken, resolveMysqlApiEndpoint } from "@/lib/backendService";
import { getAuth } from "@/lib/auth";

const AutoReminderCard = () => {
  const [enabled, setEnabled] = useState(false);
  const [day, setDay] = useState(1);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    if (!isMysqlConfigured()) return;
    setLoading(true);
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
        setEnabled(!!data.result.enabled);
        setDay(data.result.day_of_month || 1);
        setMessage(data.result.custom_message || "");
      }
    } catch (err) {
      console.error("Reminder config load failed:", err);
    }
    setLoading(false);
  };

  const saveConfig = async () => {
    if (!isMysqlConfigured()) { toast.error("MySQL কনফিগার করুন আগে"); return; }
    setSaving(true);
    try {
      const endpoint = resolveMysqlApiEndpoint(getMysqlApiUrl());
      const token = getMysqlApiToken();
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Api-Token": token },
        body: JSON.stringify({ action: "setAutoReminderConfig", enabled, day_of_month: day, custom_message: message }),
      });
      const data = await res.json();
      if (data.result?.success) {
        toast.success("✅ অটো রিমাইন্ডার সেটিংস সেভ হয়েছে!");
      } else {
        toast.error("সেভ করতে সমস্যা হয়েছে");
      }
    } catch {
      toast.error("সেভ করতে ব্যর্থ");
    }
    setSaving(false);
  };

  const sendTest = async () => {
    if (!isMysqlConfigured()) { toast.error("MySQL কনফিগার করুন আগে"); return; }
    setTesting(true);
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
        toast.success("✅ টেস্ট রিমাইন্ডার পাঠানো হয়েছে!");
      } else {
        toast.warning("⚠️ পুশ সাবস্ক্রিপশন পাওয়া যায়নি। আগে নোটিফিকেশন পারমিশন দিন।");
      }
    } catch {
      toast.error("টেস্ট পাঠাতে ব্যর্থ");
    }
    setTesting(false);
  };

  if (!isMysqlConfigured()) return null;

  return (
    <div className="rounded-xl bg-gradient-to-br from-primary/5 to-accent/5 p-4 border-2 border-primary/20 space-y-4 animate-fade-in">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
          <Bell className="h-4 w-4 text-primary" /> অটো মাসিক রিমাইন্ডার
        </h4>
        {loading && <span className="text-[10px] text-muted-foreground animate-pulse">লোড হচ্ছে...</span>}
      </div>
      <p className="text-[10px] text-muted-foreground">
        প্রতি মাসে নির্দিষ্ট তারিখে সকল সদস্যকে তাদের মোট জমা, বকেয়া এবং চলতি মাসের স্ট্যাটাস সহ অটো পুশ নোটিফিকেশন পাঠান।
      </p>

      <div className="flex items-center justify-between rounded-lg bg-card p-3 border border-border/50">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-primary" />
          <span className="text-xs font-semibold text-foreground">অটো রিমাইন্ডার সক্রিয়</span>
        </div>
        <Switch checked={enabled} onCheckedChange={setEnabled} />
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-primary" /> প্রতি মাসের কত তারিখে?
        </Label>
        <select
          value={day}
          onChange={(e) => setDay(parseInt(e.target.value))}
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
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="যেমন: প্রিয় {name}, আপনার মোট জমা {total_paid}, বকেয়া {arrears}। অনুগ্রহ করে {month} মাসের চাঁদা জমা দিন।"
          className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground min-h-[70px] resize-none"
        />
        <p className="text-[9px] text-muted-foreground">ফাঁকা রাখলে ডিফল্ট বার্তা পাঠানো হবে।</p>
        <div className="rounded-lg bg-muted/40 border border-border/50 p-2.5 space-y-1.5">
          <p className="text-[10px] font-bold text-foreground">🏷️ ব্যবহারযোগ্য কিওয়ার্ড:</p>
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: "{name}", label: "সদস্যের নাম" },
              { key: "{total_paid}", label: "মোট জমা" },
              { key: "{arrears}", label: "বকেয়া" },
              { key: "{month}", label: "চলতি মাস" },
              { key: "{status}", label: "পেমেন্ট স্ট্যাটাস" },
              { key: "{group}", label: "গ্রুপ নাম" },
              { key: "{shares}", label: "শেয়ার সংখ্যা" },
            ].map((kw) => (
              <button
                key={kw.key}
                type="button"
                onClick={() => setMessage((prev) => prev + kw.key)}
                className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 text-[9px] font-mono text-primary hover:bg-primary/20 transition-colors cursor-pointer"
                title={kw.label}
              >
                {kw.key} <span className="font-sans text-muted-foreground">({kw.label})</span>
              </button>
            ))}
          </div>
          <p className="text-[9px] text-muted-foreground mt-1">👆 ক্লিক করলে বার্তায় যুক্ত হবে</p>
        </div>
      </div>

      <div className="flex gap-2">
        <Button onClick={saveConfig} size="sm" className="flex-1 h-9 text-xs" disabled={saving}>
          <Save className="h-3.5 w-3.5 mr-1" /> {saving ? "সেভ হচ্ছে..." : "সেটিংস সেভ করুন"}
        </Button>
        <Button onClick={sendTest} variant="outline" size="sm" className="h-9 text-xs" disabled={testing}>
          <Send className="h-3.5 w-3.5 mr-1" /> {testing ? "পাঠাচ্ছে..." : "টেস্ট"}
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
  );
};

export default AutoReminderCard;
