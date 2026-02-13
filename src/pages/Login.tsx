import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { login, isConfigured } from "@/lib/googleSheets";
import { saveAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import gfdoLogo from "@/assets/gfdo-logo.jpg";

const Login = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!username || !password) {
      toast({ title: "ত্রুটি", description: "ইউজারনেম ও পাসওয়ার্ড দিন", variant: "destructive" });
      return;
    }

    // If Google Sheets not configured, use demo mode
    if (!isConfigured()) {
      if (username === "admin") {
        saveAuth({
          id: "demo-admin",
          name: "অ্যাডমিন",
          phone: "",
          group: "",
          username: "admin",
          password: "",
          role: "admin",
          avatar: "",
          joinDate: "",
          active: true,
        });
        navigate("/dashboard");
      } else {
        saveAuth({
          id: "demo-member",
          name: "ডেমো সদস্য",
          phone: "",
          group: "",
          username,
          password: "",
          role: "member",
          avatar: "",
          joinDate: "",
          active: true,
        });
        navigate("/profile");
      }
      return;
    }

    // Real Google Sheets login
    setLoading(true);
    try {
      const result = await login(username, password);
      if (result.success && result.member) {
        saveAuth(result.member);
        toast({ title: "সফল!", description: `স্বাগতম, ${result.member.name}` });
        navigate(result.member.role === "admin" ? "/dashboard" : "/profile");
      } else {
        toast({ title: "ত্রুটি", description: result.error || "ভুল ইউজারনেম বা পাসওয়ার্ড", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "সার্ভার ত্রুটি", description: err instanceof Error ? err.message : "আবার চেষ্টা করুন", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col gradient-hero">
      <div className="flex flex-1 flex-col items-center justify-center px-6">
         <div className="mb-8 flex flex-col items-center animate-fade-in">
           <img src={gfdoLogo} alt="GFDO Logo" className="mb-4 h-24 w-24 rounded-full shadow-lg" />
           <h1 className="text-2xl font-bold text-primary-foreground">GFDO</h1>
           <p className="mt-0.5 text-sm text-primary-foreground/90">Gujarati Friends Development Organization</p>
           <p className="mt-2 text-xs text-primary-foreground/70">আপনার সমিতি, আপনার নিয়ন্ত্রণে</p>
         </div>

        <div className="w-full max-w-sm animate-slide-up">
          <div className="rounded-2xl bg-card p-6 shadow-xl">
            <h2 className="mb-5 text-center text-lg font-semibold text-foreground">লগইন করুন</h2>
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">ইউজারনেম / মোবাইল নম্বর</Label>
                <Input
                  id="username"
                  placeholder="আপনার ইউজারনেম দিন"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="h-11"
                  disabled={loading}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">পাসওয়ার্ড</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="আপনার পাসওয়ার্ড দিন"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 pr-10"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" className="h-11 w-full text-base font-semibold" disabled={loading}>
                {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> লগইন হচ্ছে...</> : "লগইন"}
              </Button>
            </form>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              পাসওয়ার্ড ভুলে গেছেন? অ্যাডমিনের সাথে যোগাযোগ করুন
            </p>
            <p className="mt-1 text-center text-xs text-muted-foreground">
              📞 অ্যাডমিন: <a href="tel:" className="font-semibold text-primary underline">ফোন করুন</a>
            </p>
          </div>

          {!isConfigured() && (
            <div className="mt-4 rounded-xl bg-primary-foreground/10 p-3 backdrop-blur-sm">
              <p className="text-center text-xs text-primary-foreground/80">
                ডেমো মোড: <span className="font-semibold">admin</span> দিয়ে অ্যাডমিন ড্যাশবোর্ড দেখুন
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Login;
