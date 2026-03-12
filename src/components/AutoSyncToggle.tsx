import { useState, useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { getAutoSync, setAutoSync } from "@/lib/backendService";
import { getScriptUrl } from "@/lib/googleSheets";
import { toast } from "sonner";

const AutoSyncToggle = () => {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAutoSync()
      .then((config) => setEnabled(config.enabled))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleToggle = async (checked: boolean) => {
    const sheetsUrl = getScriptUrl();
    if (!sheetsUrl && checked) {
      toast.error("আগে Google Sheets URL কনফিগার করুন");
      return;
    }
    setEnabled(checked);
    try {
      await setAutoSync(checked, sheetsUrl);
      toast.success(checked ? "✅ অটো-সিঙ্ক চালু হয়েছে" : "অটো-সিঙ্ক বন্ধ হয়েছে");
    } catch (err) {
      setEnabled(!checked);
      toast.error("সেটিংস সেভ করতে সমস্যা: " + (err instanceof Error ? err.message : ""));
    }
  };

  if (loading) return null;

  return (
    <div className="flex items-center justify-between rounded-lg border border-border/50 bg-muted/20 p-3">
      <div className="flex items-center gap-2">
        <RefreshCw className={`h-4 w-4 ${enabled ? "text-primary animate-spin" : "text-muted-foreground"}`} style={enabled ? { animationDuration: "3s" } : {}} />
        <Label className="text-xs font-semibold cursor-pointer">
          অটো-সিঙ্ক (সার্ভার → Sheets)
        </Label>
      </div>
      <Switch checked={enabled} onCheckedChange={handleToggle} />
    </div>
  );
};

export default AutoSyncToggle;
