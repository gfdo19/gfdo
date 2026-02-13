import { useState, useEffect } from "react";
import { Download, Smartphone, CheckCircle2, Share, MoreVertical, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const Install = () => {
  const navigate = useNavigate();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    // Check if already installed
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstalled(true);
    }

    // Detect iOS
    const ua = navigator.userAgent;
    const isIOSDevice = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
    setIsIOS(isIOSDevice);

    // Listen for install prompt (Android/Chrome)
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);

    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
    }
    setDeferredPrompt(null);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="gradient-hero px-4 pt-12 pb-16">
        <div className="mx-auto max-w-lg flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-primary-foreground/80 hover:text-primary-foreground">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-lg font-bold text-primary-foreground">অ্যাপ ইনস্টল করুন</h1>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-10">
        <div className="rounded-2xl bg-card p-6 shadow-lg border border-border/50 animate-fade-in text-center space-y-6">
          {isInstalled ? (
            <>
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-success/10">
                <CheckCircle2 className="h-10 w-10 text-success" />
              </div>
              <h2 className="text-xl font-bold text-foreground">অ্যাপ ইনস্টল হয়ে গেছে! ✅</h2>
              <p className="text-sm text-muted-foreground">
                GFDO অ্যাপ আপনার ডিভাইসে ইনস্টল আছে। হোম স্ক্রিন থেকে খুলুন।
              </p>
            </>
          ) : (
            <>
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
                <Smartphone className="h-10 w-10 text-primary" />
              </div>
              <h2 className="text-xl font-bold text-foreground">GFDO অ্যাপ ইনস্টল করুন</h2>
              <p className="text-sm text-muted-foreground">
                আপনার মোবাইলে অ্যাপটি ইনস্টল করুন — অফলাইনেও চলবে, নেটিভ অ্যাপের মতো অনুভূতি পাবেন।
              </p>

              {/* Android / Chrome - direct install */}
              {deferredPrompt && (
                <Button onClick={handleInstall} size="lg" className="w-full h-12 text-base gap-2">
                  <Download className="h-5 w-5" />
                  এখনই ইনস্টল করুন
                </Button>
              )}

              {/* iOS Instructions */}
              {isIOS && !deferredPrompt && (
                <div className="rounded-xl bg-secondary/50 p-4 text-left space-y-3">
                  <h3 className="text-sm font-semibold text-foreground">
                    আইফোনে ইনস্টলের পদ্ধতি:
                  </h3>
                  <div className="space-y-2">
                    <div className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">১</span>
                      <p className="text-sm text-muted-foreground">
                        Safari ব্রাউজারের নিচে <Share className="inline h-4 w-4 text-primary" /> (Share) বাটনে ট্যাপ করুন
                      </p>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">২</span>
                      <p className="text-sm text-muted-foreground">
                        স্ক্রল করে <strong>"Add to Home Screen"</strong> অপশনে ট্যাপ করুন
                      </p>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">৩</span>
                      <p className="text-sm text-muted-foreground">
                        <strong>"Add"</strong> বাটনে ট্যাপ করুন — ব্যাস, ইনস্টল হয়ে যাবে!
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Generic Android Instructions (if no prompt available) */}
              {!isIOS && !deferredPrompt && (
                <div className="rounded-xl bg-secondary/50 p-4 text-left space-y-3">
                  <h3 className="text-sm font-semibold text-foreground">
                    অ্যান্ড্রয়েডে ইনস্টলের পদ্ধতি:
                  </h3>
                  <div className="space-y-2">
                    <div className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">১</span>
                      <p className="text-sm text-muted-foreground">
                        Chrome ব্রাউজারে ওপরে <MoreVertical className="inline h-4 w-4 text-primary" /> (তিন ডট) মেনুতে ট্যাপ করুন
                      </p>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">২</span>
                      <p className="text-sm text-muted-foreground">
                        <strong>"Install app"</strong> বা <strong>"Add to Home screen"</strong> অপশনে ট্যাপ করুন
                      </p>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">৩</span>
                      <p className="text-sm text-muted-foreground">
                        <strong>"Install"</strong> বাটনে ট্যাপ করুন — ব্যাস!
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          <Button variant="outline" onClick={() => navigate("/")} className="w-full">
            হোমে যান
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Install;
