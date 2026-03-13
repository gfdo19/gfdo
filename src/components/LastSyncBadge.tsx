import { useState, useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface LastSyncBadgeProps {
  lastSyncTime: Date | null;
  label?: string;
}

const formatTimeAgo = (date: Date): string => {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 5) return "এইমাত্র";
  if (diffSec < 60) return `${diffSec} সেকেন্ড আগে`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} মিনিট আগে`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr} ঘণ্টা আগে`;
};

const LastSyncBadge = ({ lastSyncTime, label = "সর্বশেষ আপডেট" }: LastSyncBadgeProps) => {
  const [, setTick] = useState(0);

  // Re-render every 10s to update relative time
  useEffect(() => {
    if (!lastSyncTime) return;
    const interval = setInterval(() => setTick(t => t + 1), 10000);
    return () => clearInterval(interval);
  }, [lastSyncTime]);

  if (!lastSyncTime) return null;

  return (
    <Badge variant="outline" className="gap-1 text-[10px] font-normal text-muted-foreground border-border/50 py-0.5">
      <RefreshCw className="h-2.5 w-2.5" />
      {label}: {formatTimeAgo(lastSyncTime)}
    </Badge>
  );
};

export default LastSyncBadge;
