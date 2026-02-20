import React from "react";
import { LucideIcon } from "lucide-react";

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  subtext?: string;
  variant?: "primary" | "accent" | "info" | "default";
}

const variantStyles = {
  primary: "bg-primary/10 text-primary",
  accent: "bg-accent/10 text-accent",
  info: "bg-info/10 text-info",
  default: "bg-muted text-muted-foreground",
};

const StatCard = React.forwardRef<HTMLDivElement, StatCardProps>(
  ({ icon: Icon, label, value, subtext, variant = "default" }, ref) => {
    return (
      <div ref={ref} className="rounded-xl bg-card p-4 shadow-sm stat-shadow animate-fade-in border border-border/50">
        <div className="flex items-center gap-3">
          <div className={`rounded-lg p-2.5 ${variantStyles[variant]}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-lg font-bold text-foreground">{value}</p>
            {subtext && <p className="text-[11px] text-muted-foreground">{subtext}</p>}
          </div>
        </div>
      </div>
    );
  }
);
StatCard.displayName = "StatCard";

export default StatCard;
