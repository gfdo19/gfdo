import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Users, Eye, EyeOff } from "lucide-react";

const Login = () => {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    // Demo: admin/admin goes to admin dashboard, else member dashboard
    if (username === "admin") {
      navigate("/dashboard");
    } else {
      navigate("/profile");
    }
  };

  return (
    <div className="flex min-h-screen flex-col gradient-hero">
      <div className="flex flex-1 flex-col items-center justify-center px-6">
        <div className="mb-8 flex flex-col items-center animate-fade-in">
          <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-primary-foreground/15 backdrop-blur-sm">
            <Users className="h-10 w-10 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold text-primary-foreground">সমিতি ম্যানেজার</h1>
          <p className="mt-1 text-sm text-primary-foreground/70">আপনার সমিতি, আপনার নিয়ন্ত্রণে</p>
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
              <Button type="submit" className="h-11 w-full text-base font-semibold">
                লগইন
              </Button>
            </form>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              সমস্যা হলে অ্যাডমিনের সাথে যোগাযোগ করুন
            </p>
          </div>

          <div className="mt-4 rounded-xl bg-primary-foreground/10 p-3 backdrop-blur-sm">
            <p className="text-center text-xs text-primary-foreground/80">
              ডেমো: <span className="font-semibold">admin</span> দিয়ে অ্যাডমিন ড্যাশবোর্ড দেখুন
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
