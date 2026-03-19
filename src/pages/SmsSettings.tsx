import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, MessageSquare, Save, Plus, Trash2, Eye, EyeOff, Info, Clock, Calendar, Hash, User, Wallet, AlertCircle, CheckCircle2, Loader2, Send, ToggleLeft, ToggleRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { getSmsSettings, saveSmsSettings, sendTestSms } from "@/lib/googleSheets";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import BottomNav from "@/components/BottomNav";

// শর্টকোড তালিকা
const SHORTCODES = [
  { code: "{name}", label: "সদস্যের নাম", icon: User },
  { code: "{memberId}", label: "সদস্য আইডি", icon: Hash },
  { code: "{phone}", label: "ফোন নম্বর", icon: MessageSquare },
  { code: "{group}", label: "দলের নাম", icon: User },
  { code: "{totalPaid}", label: "মোট জমা", icon: Wallet },
  { code: "{totalDue}", label: "মোট বকেয়া", icon: AlertCircle },
  { code: "{monthlyDue}", label: "মাসিক বকেয়া", icon: Calendar },
  { code: "{annualDue}", label: "বাৎসরিক বকেয়া", icon: Calendar },
  { code: "{specialDue}", label: "বিশেষ চাঁদা বকেয়া", icon: Wallet },
  { code: "{orgName}", label: "সমিতির নাম", icon: Info },
  { code: "{date}", label: "আজকের তারিখ", icon: Calendar },
  { code: "{month}", label: "বর্তমান মাস", icon: Calendar },
];

export interface SmsRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: "manual" | "scheduled" | "on_payment" | "on_due_reminder";
  target: "all" | "due_members" | "paid_members" | "specific_group" | "administrators" | "admins";
  targetGroup?: string;
  template: string;
  scheduleDay?: number; // মাসের কত তারিখ
  scheduleTime?: string; // সময় (HH:MM)
}

export interface SmsConfig {
  apiUrl: string;
  apiKey: string;
  senderId: string;
  smsType: "masking" | "non-masking";
  enabled: boolean;
  rules: SmsRule[];
}

const DEFAULT_CONFIG: SmsConfig = {
  apiUrl: "",
  apiKey: "",
  senderId: "",
  smsType: "non-masking",
  enabled: false,
  rules: [],
};

const DEFAULT_RULES: SmsRule[] = [
  {
    id: "rule_due_reminder",
    name: "বকেয়া রিমাইন্ডার",
    enabled: true,
    trigger: "scheduled",
    target: "due_members",
    template: "প্রিয় {name}, আপনার সমিতি ({orgName}) এর মোট বকেয়া: ৳{totalDue}। অনুগ্রহ করে পরিশোধ করুন।",
    scheduleDay: 1,
    scheduleTime: "09:00",
  },
  {
    id: "rule_payment_confirm",
    name: "পেমেন্ট নিশ্চিতকরণ",
    enabled: true,
    trigger: "on_payment",
    target: "all",
    template: "প্রিয় {name}, আপনার ৳{totalPaid} টাকা জমা সফলভাবে গৃহীত হয়েছে। বর্তমান বকেয়া: ৳{totalDue}। ধন্যবাদ - {orgName}",
  },
  {
    id: "rule_monthly_reminder",
    name: "মাসিক চাঁদা রিমাইন্ডার",
    enabled: false,
    trigger: "scheduled",
    target: "due_members",
    template: "প্রিয় {name}, {month} মাসের চাঁদা ৳{monthlyDue} বকেয়া আছে। দ্রুত পরিশোধ করুন। - {orgName}",
    scheduleDay: 5,
    scheduleTime: "10:00",
  },
];

const SmsSettings = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [config, setConfig] = useState<SmsConfig>(DEFAULT_CONFIG);
  const [showApiKey, setShowApiKey] = useState(false);
  const [editingRule, setEditingRule] = useState<SmsRule | null>(null);
  const [isNewRule, setIsNewRule] = useState(false);
  const [showShortcodes, setShowShortcodes] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: savedConfig, isLoading } = useQuery({
    queryKey: ["smsSettings"],
    queryFn: getSmsSettings,
  });

  useEffect(() => {
    if (savedConfig) {
      setConfig({
        ...DEFAULT_CONFIG,
        ...savedConfig,
        rules: savedConfig.rules && savedConfig.rules.length > 0 ? savedConfig.rules : DEFAULT_RULES,
      });
    } else if (!isLoading) {
      setConfig({ ...DEFAULT_CONFIG, rules: DEFAULT_RULES });
    }
  }, [savedConfig, isLoading]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveSmsSettings(config);
      queryClient.invalidateQueries({ queryKey: ["smsSettings"] });
      toast.success("এসএমএস সেটিংস সেভ হয়েছে!");
    } catch (err: any) {
      toast.error(err.message || "সেভ করতে সমস্যা হয়েছে");
    } finally {
      setSaving(false);
    }
  };

  const handleTestSms = async () => {
    if (!testPhone.trim()) {
      toast.error("টেস্ট নম্বর দিন");
      return;
    }
    if (!config.apiUrl || !config.apiKey || (config.smsType === "masking" && !config.senderId)) {
      toast.error("প্রথমে API সেটিংস পূরণ করুন");
      return;
    }
    try {
      const result: any = await sendTestSms(testPhone.trim());
      toast.success("টেস্ট এসএমএস পাঠানো হয়েছে! রেসপন্স: " + JSON.stringify(result?.response || result));
    } catch (err: any) {
      toast.error("এসএমএস ব্যর্থ: " + (err.message || "অজানা সমস্যা"));
    }
  };

  const addNewRule = () => {
    const newRule: SmsRule = {
      id: `rule_${Date.now()}`,
      name: "নতুন রুল",
      enabled: false,
      trigger: "manual",
      target: "all",
      template: "প্রিয় {name}, {orgName} থেকে জানানো যাচ্ছে...",
    };
    setIsNewRule(true);
    setEditingRule(newRule);
  };

  const saveRule = async (rule: SmsRule) => {
    const exists = config.rules.find(r => r.id === rule.id);
    let newConfig: SmsConfig;
    if (exists) {
      newConfig = { ...config, rules: config.rules.map(r => r.id === rule.id ? rule : r) };
    } else {
      newConfig = { ...config, rules: [...config.rules, rule] };
    }
    setConfig(newConfig);
    setEditingRule(null);
    setIsNewRule(false);
    // Auto-save to backend
    try {
      await saveSmsSettings(newConfig);
      queryClient.invalidateQueries({ queryKey: ["smsSettings"] });
      toast.success(exists ? "রুল আপডেট হয়েছে!" : "নতুন রুল যোগ হয়েছে!");
    } catch (err: any) {
      toast.error(err.message || "সেভ করতে সমস্যা হয়েছে");
    }
  };

  const deleteRule = (id: string) => {
    setConfig(prev => ({ ...prev, rules: prev.rules.filter(r => r.id !== id) }));
    toast.success("রুল মুছে ফেলা হয়েছে");
  };

  const toggleRule = (id: string) => {
    setConfig(prev => ({
      ...prev,
      rules: prev.rules.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r),
    }));
  };

  const insertShortcode = (code: string) => {
    if (editingRule) {
      setEditingRule(prev => prev ? { ...prev, template: prev.template + code } : null);
    }
  };

  const triggerLabels: Record<string, string> = {
    manual: "ম্যানুয়াল",
    scheduled: "সময়সূচী অনুযায়ী",
    on_payment: "পেমেন্টের পর",
    on_due_reminder: "বকেয়া রিমাইন্ডার",
  };

  const targetLabels: Record<string, string> = {
    all: "সকল সদস্য",
    administrators: "অ্যাডমিনিস্ট্রেটর",
    admins: "অ্যাডমিন",
    due_members: "বকেয়া আছে এমন সদস্য",
    paid_members: "জমা দিয়েছে এমন সদস্য",
    specific_group: "নির্দিষ্ট দল",
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <div className="gradient-primary px-4 pb-8 pt-12">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-primary-foreground/80 hover:text-primary-foreground">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-primary-foreground flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              এসএমএস সেটিংস
            </h1>
            <p className="text-sm text-primary-foreground/70">এসএমএস API ও রুলস কনফিগার করুন</p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-3 space-y-4">
        {/* API Configuration */}
        <div className="rounded-xl bg-card p-5 shadow-sm border border-border/50 animate-fade-in space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <MessageSquare className="h-5 w-5 text-primary" />
            </div>
            <div className="flex-1">
              <h2 className="text-base font-semibold text-foreground">এসএমএস API কনফিগারেশন</h2>
              <p className="text-xs text-muted-foreground">আপনার SMS গেটওয়ে তথ্য দিন</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{config.enabled ? "চালু" : "বন্ধ"}</span>
              <Switch
                checked={config.enabled}
                onCheckedChange={(checked) => setConfig(prev => ({ ...prev, enabled: checked }))}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">API URL</Label>
              <Input
                placeholder="https://api.smsgateway.com/send"
                value={config.apiUrl}
                onChange={(e) => setConfig(prev => ({ ...prev, apiUrl: e.target.value }))}
                className="h-10 text-xs"
              />
              <p className="text-[10px] text-muted-foreground">এসএমএস পাঠানোর API এন্ডপয়েন্ট URL</p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">API Key</Label>
              <div className="relative">
                <Input
                  type={showApiKey ? "text" : "password"}
                  placeholder="আপনার API Key দিন"
                  value={config.apiKey}
                  onChange={(e) => setConfig(prev => ({ ...prev, apiKey: e.target.value }))}
                  className="h-10 text-xs pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* SMS Type Selection */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">এসএমএস টাইপ</Label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfig(prev => ({ ...prev, smsType: "non-masking" }))}
                  className={`flex-1 rounded-lg border px-3 py-2.5 text-xs font-medium transition-all ${
                    config.smsType === "non-masking"
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-muted/30 text-muted-foreground border-border hover:bg-muted/50"
                  }`}
                >
                  নন-মাস্কিং
                </button>
                <button
                  type="button"
                  onClick={() => setConfig(prev => ({ ...prev, smsType: "masking" }))}
                  className={`flex-1 rounded-lg border px-3 py-2.5 text-xs font-medium transition-all ${
                    config.smsType === "masking"
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-muted/30 text-muted-foreground border-border hover:bg-muted/50"
                  }`}
                >
                  মাস্কিং
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                {config.smsType === "masking"
                  ? "মাস্কিং: প্রাপক আপনার সমিতির নাম/ব্র্যান্ড দেখবে"
                  : "নন-মাস্কিং: প্রাপক একটি র‍্যান্ডম নম্বর থেকে SMS পাবে"}
              </p>
            </div>

            {/* Sender ID - always show with different labels */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                {config.smsType === "masking" ? "Sender ID (ব্র্যান্ড নাম)" : "Sender ID (রেজিস্টার্ড নম্বর)"}
              </Label>
              <Input
                placeholder={config.smsType === "masking" ? "GFDO বা আপনার সমিতির নাম" : "01XXXXXXXXX (গেটওয়ে প্যানেলে রেজিস্টার্ড নম্বর)"}
                value={config.senderId}
                onChange={(e) => setConfig(prev => ({ ...prev, senderId: e.target.value }))}
                className="h-10 text-xs"
              />
              <p className="text-[10px] text-muted-foreground">
                {config.smsType === "masking"
                  ? "প্রাপকের ফোনে যে নাম দেখাবে"
                  : "⚠️ smsinbd/bulksmsbd তে নন-মাস্কিং এও Sender ID বাধ্যতামূলক। আপনার গেটওয়ে প্যানেল থেকে অনুমোদিত Sender ID/নম্বর দিন।"}
              </p>
            </div>

            {/* Test SMS */}
            <div className="rounded-lg bg-muted/30 border border-border/50 p-3 space-y-2">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Send className="h-3.5 w-3.5 text-primary" />
                টেস্ট এসএমএস
              </Label>
              <div className="flex gap-2">
                <Input
                  placeholder="01XXXXXXXXX"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  className="h-9 text-xs flex-1"
                />
                <Button size="sm" className="h-9 text-xs" onClick={handleTestSms}>
                  পাঠান
                </Button>
              </div>
            </div>
          </div>
          {/* Auto SMS Guide */}
          <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 space-y-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              <span className="text-xs font-semibold text-foreground">অটো SMS সেটআপ গাইড</span>
            </div>
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              নির্দিষ্ট সময়ে স্বয়ংক্রিয়ভাবে SMS পাঠাতে Apps Script-এ ট্রিগার সেট করুন:
            </p>
            <ol className="text-[10px] text-muted-foreground leading-relaxed space-y-1 list-decimal list-inside">
              <li>Google Apps Script এডিটরে যান</li>
              <li><strong>Triggers</strong> (ঘড়ি আইকন) ক্লিক করুন</li>
              <li><strong>Add Trigger</strong> → Function: <code className="bg-muted px-1 rounded text-[9px]">sendScheduledSms</code></li>
              <li>Event source: <strong>Time-driven</strong> → Day timer → সময় সিলেক্ট করুন</li>
              <li><strong>Save</strong> করুন — প্রতিদিন নির্ধারিত সময়ে SMS পাঠাবে</li>
            </ol>
          </div>
        </div>


        {/* Shortcodes Reference */}
        <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
          <button
            onClick={() => setShowShortcodes(!showShortcodes)}
            className="w-full flex items-center justify-between"
          >
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Hash className="h-4 w-4 text-primary" />
              শর্টকোড রেফারেন্স
            </h3>
            <Badge variant="outline" className="text-[10px]">
              {showShortcodes ? "লুকান" : "দেখুন"}
            </Badge>
          </button>
          {showShortcodes && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {SHORTCODES.map(sc => (
                <div
                  key={sc.code}
                  className="flex items-center gap-2 rounded-lg bg-muted/30 px-2.5 py-2 cursor-pointer hover:bg-primary/10 transition-colors"
                  onClick={() => {
                    navigator.clipboard.writeText(sc.code);
                    toast.success(`${sc.code} কপি হয়েছে`);
                  }}
                >
                  <sc.icon className="h-3.5 w-3.5 text-primary shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-mono font-bold text-primary truncate">{sc.code}</p>
                    <p className="text-[9px] text-muted-foreground truncate">{sc.label}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* SMS Rules */}
        <div className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              এসএমএস রুলস
            </h3>
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={addNewRule}>
              <Plus className="h-3.5 w-3.5 mr-1" /> নতুন রুল
            </Button>
          </div>

          {config.rules.length === 0 && (
            <div className="text-center py-6 text-muted-foreground text-xs">
              কোনো রুল নেই। নতুন রুল যোগ করুন।
            </div>
          )}

          <div className="space-y-2">
            {config.rules.map(rule => (
              <div
                key={rule.id}
                className={`rounded-lg border p-3 transition-all ${
                  rule.enabled ? "bg-success/5 border-success/30" : "bg-muted/20 border-border/50"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-xs font-semibold text-foreground truncate">{rule.name}</p>
                      <Badge variant={rule.enabled ? "default" : "secondary"} className="text-[9px] shrink-0">
                        {rule.enabled ? "চালু" : "বন্ধ"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      <Badge variant="outline" className="text-[9px]">
                        {triggerLabels[rule.trigger]}
                      </Badge>
                      <Badge variant="outline" className="text-[9px]">
                        {targetLabels[rule.target]}
                      </Badge>
                      {rule.trigger === "scheduled" && rule.scheduleDay && (
                        <Badge variant="outline" className="text-[9px]">
                          প্রতি মাসের {rule.scheduleDay} তারিখ {rule.scheduleTime || ""}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground bg-muted/30 rounded px-2 py-1.5 font-mono leading-relaxed">
                      {rule.template.length > 100 ? rule.template.substring(0, 100) + "..." : rule.template}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <Switch
                      checked={rule.enabled}
                      onCheckedChange={() => toggleRule(rule.id)}
                    />
                    <button
                      onClick={() => { setIsNewRule(false); setEditingRule({ ...rule }); }}
                      className="text-[10px] text-primary underline"
                    >
                      সম্পাদনা
                    </button>
                    <button
                      onClick={() => deleteRule(rule.id)}
                      className="text-[10px] text-destructive underline"
                    >
                      মুছুন
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Rule Editor Modal */}
        {editingRule && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center">
          <div className="w-full max-w-lg bg-card rounded-t-2xl p-5 pb-28 max-h-[85vh] overflow-y-auto animate-fade-in space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-foreground">{isNewRule ? "নতুন রুল তৈরি" : "রুল সম্পাদনা"}</h3>
                <button
                  onClick={() => setEditingRule(null)}
                  className="text-sm text-muted-foreground"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">রুলের নাম</Label>
                  <Input
                    value={editingRule.name}
                    onChange={(e) => setEditingRule(prev => prev ? { ...prev, name: e.target.value } : null)}
                    className="h-10 text-xs"
                    placeholder="যেমন: বকেয়া রিমাইন্ডার"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">কখন এসএমএস যাবে?</Label>
                  <Select
                    value={editingRule.trigger}
                    onValueChange={(val) => setEditingRule(prev => prev ? { ...prev, trigger: val as SmsRule["trigger"] } : null)}
                  >
                    <SelectTrigger className="h-10 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manual">ম্যানুয়ালি পাঠাবো</SelectItem>
                      <SelectItem value="scheduled">নির্দিষ্ট সময়ে স্বয়ংক্রিয়</SelectItem>
                      <SelectItem value="on_payment">পেমেন্টের পর স্বয়ংক্রিয়</SelectItem>
                      <SelectItem value="on_due_reminder">বকেয়া রিমাইন্ডার</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {editingRule.trigger === "scheduled" && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">মাসের কত তারিখ</Label>
                      <Select
                        value={String(editingRule.scheduleDay || 1)}
                        onValueChange={(val) => setEditingRule(prev => prev ? { ...prev, scheduleDay: Number(val) } : null)}
                      >
                        <SelectTrigger className="h-10 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 28 }, (_, i) => i + 1).map(d => (
                            <SelectItem key={d} value={String(d)}>{d} তারিখ</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">সময়</Label>
                      <Input
                        type="time"
                        value={editingRule.scheduleTime || "09:00"}
                        onChange={(e) => setEditingRule(prev => prev ? { ...prev, scheduleTime: e.target.value } : null)}
                        className="h-10 text-xs"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">কাদের কাছে যাবে?</Label>
                  <Select
                    value={editingRule.target}
                    onValueChange={(val) => setEditingRule(prev => prev ? { ...prev, target: val as SmsRule["target"] } : null)}
                  >
                    <SelectTrigger className="h-10 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">সকল সদস্য</SelectItem>
                      <SelectItem value="administrators">অ্যাডমিনিস্ট্রেটর</SelectItem>
                      <SelectItem value="admins">অ্যাডমিন</SelectItem>
                      <SelectItem value="due_members">বকেয়া আছে এমন সদস্য</SelectItem>
                      <SelectItem value="paid_members">জমা দিয়েছে এমন সদস্য</SelectItem>
                      <SelectItem value="specific_group">নির্দিষ্ট দল</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {editingRule.target === "specific_group" && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">দলের নাম</Label>
                    <Input
                      value={editingRule.targetGroup || ""}
                      onChange={(e) => setEditingRule(prev => prev ? { ...prev, targetGroup: e.target.value } : null)}
                      className="h-10 text-xs"
                      placeholder="দলের নাম লিখুন"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">এসএমএস টেমপ্লেট</Label>
                    <button
                      onClick={() => setShowShortcodes(!showShortcodes)}
                      className="text-[10px] text-primary underline"
                    >
                      শর্টকোড ঢোকান
                    </button>
                  </div>
                  <Textarea
                    value={editingRule.template}
                    onChange={(e) => setEditingRule(prev => prev ? { ...prev, template: e.target.value } : null)}
                    className="text-xs min-h-[100px]"
                    placeholder="এসএমএস টেমপ্লেট লিখুন... শর্টকোড ব্যবহার করুন যেমন {name}, {totalDue}"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    অক্ষর: {editingRule.template.length} | আনুমানিক SMS: {Math.ceil(editingRule.template.length / 160)} পার্ট
                  </p>
                </div>

                {/* Inline Shortcode Insert */}
                {showShortcodes && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {SHORTCODES.map(sc => (
                      <button
                        key={sc.code}
                        onClick={() => insertShortcode(sc.code)}
                        className="text-[9px] font-mono bg-primary/10 text-primary rounded px-2 py-1.5 hover:bg-primary/20 transition-colors truncate"
                      >
                        {sc.code}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={editingRule.enabled}
                      onCheckedChange={(checked) => setEditingRule(prev => prev ? { ...prev, enabled: checked } : null)}
                    />
                    <span className="text-xs text-muted-foreground">
                      {editingRule.enabled ? "চালু" : "বন্ধ"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => setEditingRule(null)}>
                      বাতিল
                    </Button>
                    <Button size="sm" className="h-9 text-xs" onClick={() => saveRule(editingRule)}>
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> সংরক্ষণ
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Save Button */}
        <Button onClick={handleSave} className="w-full h-12 font-semibold text-sm" disabled={saving}>
          {saving ? (
            <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> সেভ হচ্ছে...</>
          ) : (
            <><Save className="h-4 w-4 mr-2" /> সকল সেটিংস সেভ করুন</>
          )}
        </Button>

        {/* Info */}
        <div className="rounded-lg bg-info/10 border border-info/20 p-3 space-y-2">
          <p className="text-[11px] font-bold text-info flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5" /> এসএমএস সিস্টেম সম্পর্কে
          </p>
          <ul className="text-[10px] text-info/80 leading-relaxed space-y-1 list-disc list-inside">
            <li>এসএমএস API হিসেবে যেকোনো বাংলাদেশী SMS গেটওয়ে (smsinbd, BulkSMSBD, Elitbuzz, Sms.net.bd ইত্যাদি) ব্যবহার করতে পারেন</li>
            <li>শর্টকোড ব্যবহার করলে প্রতিটি সদস্যের জন্য আলাদা আলাদা তথ্য স্বয়ংক্রিয়ভাবে বসে যাবে</li>
            <li>টেস্ট এসএমএস পাঠিয়ে আগে যাচাই করুন API সঠিকভাবে কাজ করছে কিনা</li>
          </ul>
        </div>

        {/* GAS Trigger Setup Guide */}
        <div className="rounded-lg bg-muted/30 border border-border/50 p-4 space-y-3">
          <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-primary" /> Google Apps Script Time-driven Trigger সেটআপ
          </p>
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            সময়সূচী অনুযায়ী স্বয়ংক্রিয়ভাবে এসএমএস পাঠাতে হলে Google Apps Script এ একটি Time-driven Trigger সেট করতে হবে। নিচের ধাপগুলো অনুসরণ করুন:
          </p>

          <div className="space-y-2">
            <div className="rounded-lg bg-card border border-border/50 p-3 space-y-1.5">
              <p className="text-[11px] font-bold text-foreground">ধাপ ১: Apps Script Editor খুলুন</p>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                আপনার Google Spreadsheet থেকে <strong>Extensions → Apps Script</strong> এ যান।
              </p>
            </div>

            <div className="rounded-lg bg-card border border-border/50 p-3 space-y-1.5">
              <p className="text-[11px] font-bold text-foreground">ধাপ ২: Trigger পেজে যান</p>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                বাম পাশে ⏰ (ঘড়ি) আইকনে ক্লিক করুন অথবা <strong>Edit → Current project's triggers</strong> মেনুতে যান। তারপর <strong>"+ Add Trigger"</strong> বাটনে ক্লিক করুন।
              </p>
            </div>

            <div className="rounded-lg bg-card border border-border/50 p-3 space-y-1.5">
              <p className="text-[11px] font-bold text-foreground">ধাপ ৩: Trigger কনফিগারেশন</p>
              <div className="text-[10px] text-muted-foreground leading-relaxed space-y-1.5">
                <p>নিচের অপশনগুলো সেট করুন:</p>
                <div className="bg-muted/50 rounded p-2 space-y-1 font-mono">
                  <p>• <strong>Choose which function to run:</strong> <code>autoSendScheduledSms</code></p>
                  <p>• <strong>Choose which deployment should run:</strong> <code>Head</code></p>
                  <p>• <strong>Select event source:</strong> <code>Time-driven</code></p>
                  <p>• <strong>Select type of time based trigger:</strong></p>
                  <p className="pl-3">— <code>Day timer</code> = প্রতিদিন নির্দিষ্ট সময়ে চলবে</p>
                  <p className="pl-3">— <code>Hour timer</code> = প্রতি X ঘণ্টা পর পর চলবে</p>
                  <p className="pl-3">— <code>Minutes timer</code> = প্রতি X মিনিট পর চলবে (বেশি API কল হবে)</p>
                  <p className="pl-3">— <code>Week timer</code> = সপ্তাহে নির্দিষ্ট দিনে চলবে</p>
                  <p className="pl-3">— <code>Month timer</code> = মাসে নির্দিষ্ট দিনে চলবে</p>
                  <p>• <strong>Select time of day (Day timer):</strong> <code>9am to 10am</code> (সকাল ৯-১০টা, আপনার পছন্দ অনুযায়ী)</p>
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-card border border-border/50 p-3 space-y-1.5">
              <p className="text-[11px] font-bold text-foreground">ধাপ ৪: Authorization দিন</p>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                প্রথমবার Trigger সেট করলে Google পারমিশন চাইবে। <strong>"Review Permissions" → আপনার অ্যাকাউন্ট সিলেক্ট → "Advanced" → "Go to (project name)" → "Allow"</strong> ক্লিক করুন।
              </p>
            </div>

            <div className="rounded-lg bg-card border border-border/50 p-3 space-y-1.5">
              <p className="text-[11px] font-bold text-foreground">ধাপ ৫: যাচাই করুন</p>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                Trigger সেট হওয়ার পর <strong>"Executions"</strong> পেজে (▶ আইকন) গিয়ে দেখুন ফাংশনটি সফলভাবে রান হচ্ছে কিনা। ব্যর্থ হলে লাল রঙে এরর দেখাবে।
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-primary/5 border border-primary/20 p-2.5 space-y-1">
            <p className="text-[10px] font-bold text-primary">💡 প্রস্তাবিত সেটিং:</p>
            <p className="text-[10px] text-primary/80 leading-relaxed">
              বকেয়া রিমাইন্ডারের জন্য <strong>Day timer</strong> ব্যবহার করুন এবং সময় <strong>9am to 10am</strong> সিলেক্ট করুন। 
              এতে প্রতিদিন সকালে সিস্টেম চেক করবে আজকের তারিখে কোনো রুল ম্যাচ করে কিনা এবং ম্যাচ করলে এসএমএস পাঠাবে।
            </p>
          </div>

          <div className="rounded-lg bg-destructive/5 border border-destructive/20 p-2.5 space-y-1">
            <p className="text-[10px] font-bold text-destructive">⚠️ গুরুত্বপূর্ণ:</p>
            <ul className="text-[10px] text-destructive/80 leading-relaxed space-y-0.5 list-disc list-inside">
              <li>Apps Script এ কোড পরিবর্তন করলে অবশ্যই <strong>নতুন Deployment</strong> করতে হবে</li>
              <li>Trigger এর ফাংশন নাম অবশ্যই <code>autoSendScheduledSms</code> হতে হবে</li>
              <li>প্রতি মাসে Google Apps Script এর ফ্রি কোটা: ৬ ঘণ্টা রানটাইম ও ১০০টি ইমেইল/দিন</li>
              <li>SMS গেটওয়ের ব্যালেন্স ফুরিয়ে গেলে এসএমএস পাঠানো বন্ধ হয়ে যাবে</li>
            </ul>
          </div>
        </div>
      </div>

      <BottomNav />
    </div>
  );
};

export default SmsSettings;
