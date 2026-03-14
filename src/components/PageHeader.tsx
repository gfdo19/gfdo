import { Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getDriveImageUrl } from "@/lib/driveImage";
import gfdoLogo from "@/assets/gfdo-logo.jpg";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  showNotification?: boolean;
  notificationCount?: number;
}

const PageHeader = ({ title, subtitle, showNotification = false, notificationCount = 0 }: PageHeaderProps) => {
  const navigate = useNavigate();
  const customLogo = localStorage.getItem("samiti_logo");
  const logoSrc = customLogo ? getDriveImageUrl(customLogo) : gfdoLogo;

  return (
    <div className="gradient-hero px-4 pb-6 pt-12 text-primary-foreground">
      <div className="mx-auto flex max-w-lg items-center justify-between">
        <div className="flex items-center gap-3">
          <img src={logoSrc} alt="লোগো" className="h-9 w-9 rounded-full object-cover border border-primary-foreground/20 shadow-sm" />
          <div>
            <h1 className="text-xl font-bold">{title}</h1>
            {subtitle && <p className="mt-0.5 text-sm opacity-80">{subtitle}</p>}
          </div>
        </div>
        {showNotification && (
          <button
            onClick={() => navigate("/notifications")}
            className="relative rounded-full bg-primary-foreground/15 p-2.5 backdrop-blur-sm transition-colors hover:bg-primary-foreground/25"
          >
            <Bell className="h-5 w-5" />
            {notificationCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground">
                {notificationCount > 9 ? "9+" : notificationCount}
              </span>
            )}
          </button>
        )}
      </div>
    </div>
  );
};

export default PageHeader;