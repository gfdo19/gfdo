import { Loader2 } from "lucide-react";

const PageLoader = () => (
  <div className="min-h-screen bg-background flex items-center justify-center">
    <div className="flex flex-col items-center gap-3 animate-fade-in">
      <div className="relative">
        <div className="w-12 h-12 rounded-full gradient-primary opacity-20 animate-ping" />
        <Loader2 className="h-6 w-6 animate-spin text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
      </div>
      <p className="text-xs text-muted-foreground font-medium">লোড হচ্ছে...</p>
    </div>
  </div>
);

export default PageLoader;
