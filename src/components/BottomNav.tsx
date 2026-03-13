import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Home, Users, Wallet, Bell, User } from "lucide-react";
import { isAdmin } from "@/lib/auth";

const adminNavItems = [
  { path: "/dashboard", icon: Home, label: "হোম" },
  { path: "/members", icon: Users, label: "সদস্য" },
  { path: "/payments", icon: Wallet, label: "চাঁদা" },
  { path: "/notifications", icon: Bell, label: "নোটিশ" },
  { path: "/profile", icon: User, label: "প্রোফাইল" },
];

const memberNavItems = [
  { path: "/dashboard", icon: Home, label: "হোম" },
  { path: "/profile", icon: User, label: "প্রোফাইল" },
];

const BottomNav = React.forwardRef<HTMLElement, Record<string, never>>(
  (_props, ref) => {
    const location = useLocation();
    const navigate = useNavigate();
    const admin = isAdmin();

    const navItems = admin ? adminNavItems : memberNavItems;

    return (
      <nav ref={ref} className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-card/95 backdrop-blur-lg safe-area-bottom">
        <div className="mx-auto flex max-w-lg items-center justify-around px-2 py-1">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-2 touch-feedback transition-all duration-200 ${
                  isActive
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <item.icon
                  className={`h-5 w-5 transition-transform duration-200 ${
                    isActive ? "scale-110" : ""
                  }`}
                  strokeWidth={isActive ? 2.5 : 2}
                />
                <span className="text-[10px] font-medium">{item.label}</span>
                {isActive && (
                  <div className="h-0.5 w-4 rounded-full bg-primary animate-scale-in" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    );
  }
);
BottomNav.displayName = "BottomNav";

export default BottomNav;
