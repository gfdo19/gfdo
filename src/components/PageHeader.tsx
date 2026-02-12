import { Bell } from "lucide-react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  showNotification?: boolean;
  notificationCount?: number;
}

const PageHeader = ({ title, subtitle, showNotification = false, notificationCount = 0 }: PageHeaderProps) => {
  return (
    <div className="gradient-hero px-4 pb-6 pt-12 text-primary-foreground">
      <div className="mx-auto flex max-w-lg items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm opacity-80">{subtitle}</p>}
        </div>
        {showNotification && (
          <button className="relative rounded-full bg-primary-foreground/15 p-2.5 backdrop-blur-sm transition-colors hover:bg-primary-foreground/25">
            <Bell className="h-5 w-5" />
            {notificationCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground">
                {notificationCount}
              </span>
            )}
          </button>
        )}
      </div>
    </div>
  );
};

export default PageHeader;
