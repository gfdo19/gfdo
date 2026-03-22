import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, Bell, Send, Trash2, Check, CheckCheck, Loader2,
  Plus, Users, Shield, ShieldCheck, User, Clock, AlertCircle
} from "lucide-react";
import { formatBDShortDate } from "@/lib/dateUtils";
import { sendPushToMembers } from "@/lib/pushNotification";
import { getMembers } from "@/lib/googleSheets";
import AutoReminderCard from "@/components/AutoReminderCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getNotifications, sendNotification, markNotificationRead,
  dismissNotification, deleteNotification, isConfigured
} from "@/lib/googleSheets";
import { getAuth, isAdministrator, isAdmin } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import BottomNav from "@/components/BottomNav";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Notification, NotificationTarget } from "@/lib/types";

const targetLabels: Record<NotificationTarget, string> = {
  all: "সকলের জন্য",
  administrators: "অ্যাডমিনিস্ট্রেটরদের জন্য",
  admins: "অ্যাডমিনদের জন্য",
  members: "সদস্যদের জন্য",
};

const targetIcons: Record<NotificationTarget, typeof Users> = {
  all: Users,
  administrators: ShieldCheck,
  admins: Shield,
  members: User,
};

const Notifications = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const currentUser = getAuth();
  const isAdminUser = isAdmin();
  const isAdministratorUser = isAdministrator();
  const isAdminOnly = isAdminUser && !isAdministratorUser;
  const [showSend, setShowSend] = useState(false);
  const [showReminder, setShowReminder] = useState(false);
  const [form, setForm] = useState({ title: "", message: "", target: "all" as NotificationTarget });
  const [sending, setSending] = useState(false);

  const { data: allNotifications = [], isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: getNotifications,
    enabled: configured,
  });

  // Filter notifications relevant to current user
  // Administrators see ALL notifications for management; others see only their targeted ones
  const notifications = allNotifications.filter(n => {
    if (!currentUser) return false;
    // Check if dismissed by this user (only for non-administrators)
    const dismissedList = (n.dismissedBy || "").split(",").map(s => s.trim()).filter(Boolean);
    if (!isAdministratorUser && dismissedList.includes(currentUser.id)) return false;
    // Administrators see everything for management
    if (isAdministratorUser) return true;
    // Check target audience
    if (n.target === "all") return true;
    if (n.target === "administrators" && currentUser.role === "administrator") return true;
    if (n.target === "admins" && (currentUser.role === "admin" || currentUser.role === "administrator")) return true;
    if (n.target === "members" && currentUser.role === "member") return true;
    // Individual target (member ID match)
    if (n.target === currentUser.id || n.target === currentUser.memberId) return true;
    return false;
  });

  const unreadCount = notifications.filter(n => {
    const readList = (n.readBy || "").split(",").map(s => s.trim()).filter(Boolean);
    return !readList.includes(currentUser?.id || "");
  }).length;

  const markReadMutation = useMutation({
    mutationFn: (notificationId: string) => markNotificationRead(notificationId, currentUser!.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const dismissMutation = useMutation({
    mutationFn: (notificationId: string) => dismissNotification(notificationId, currentUser!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast({ title: "সফল!", description: "নোটিফিকেশন সরানো হয়েছে" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (notificationId: string) => deleteNotification(notificationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast({ title: "সফল!", description: "নোটিফিকেশন সবার জন্য মুছে ফেলা হয়েছে" });
    },
  });

  const handleSend = async () => {
    if (!form.title || !form.message) {
      toast({ title: "ত্রুটি", description: "শিরোনাম ও বার্তা আবশ্যক", variant: "destructive" });
      return;
    }
    setSending(true);
    try {
      await sendNotification({
        title: form.title,
        message: form.message,
        target: form.target,
        createdBy: currentUser!.id,
        createdByName: currentUser!.name,
      });

      // ব্যাকগ্রাউন্ড পুশ নোটিফিকেশন পাঠাও
      const samitiCode = localStorage.getItem("samiti_code") || "";
      if (samitiCode) {
        try {
          // টার্গেট অনুযায়ী সদস্য আইডি বের করো
          let targetIds: string[] | undefined;
          if (form.target !== "all") {
            const allMembers = await getMembers();
            targetIds = allMembers
              .filter(m => {
                if (form.target === "members") return m.role === "member";
                if (form.target === "admins") return m.role === "admin" || m.role === "administrator";
                if (form.target === "administrators") return m.role === "administrator";
                return true;
              })
              .map(m => m.id);
          }
          await sendPushToMembers(samitiCode, form.title, form.message, targetIds);
        } catch (pushErr) {
          console.warn("Push notification failed (non-critical):", pushErr);
        }
      }

      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast({ title: "সফল!", description: "নোটিফিকেশন পাঠানো হয়েছে" });
      setShowSend(false);
      setForm({ title: "", message: "", target: "all" });
    } catch (err) {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "পাঠানো যায়নি", variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const handleNotificationClick = (n: Notification) => {
    const readList = (n.readBy || "").split(",").map(s => s.trim()).filter(Boolean);
    if (!readList.includes(currentUser?.id || "")) {
      markReadMutation.mutate(n.id);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="gradient-hero px-4 pt-12 pb-16">
        <div className="mx-auto max-w-lg">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <button onClick={() => navigate(-1)} className="text-primary-foreground/80 hover:text-primary-foreground">
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h1 className="text-lg font-bold text-primary-foreground">নোটিফিকেশন</h1>
            </div>
            {unreadCount > 0 && (
              <Badge className="bg-accent text-accent-foreground text-[10px]">
                {unreadCount} অপঠিত
              </Badge>
            )}
          </div>
          <p className="text-xs text-primary-foreground/70">সমিতির সকল নোটিশ ও বিজ্ঞপ্তি</p>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-8">
        {/* Send Notification & Auto Reminder Buttons */}
        {(isAdministratorUser || isAdminOnly) && (
          <div className="flex gap-2 mb-4 animate-fade-in">
            <Button
              className="flex-1 h-11 font-semibold"
              onClick={() => setShowSend(true)}
            >
              <Send className="h-4 w-4 mr-2" />
              {isAdminOnly ? "নোটিফিকেশন পাঠান" : "নতুন নোটিফিকেশন পাঠান"}
            </Button>
            {isAdministratorUser && (
              <Button
                variant="outline"
                className="h-11 font-semibold"
                onClick={() => setShowReminder(!showReminder)}
              >
                <Bell className="h-4 w-4 mr-1.5" />
                অটো রিমাইন্ডার
              </Button>
            )}
          </div>
        )}

        {/* অটো মাসিক রিমাইন্ডার - টগল */}
        {isAdministratorUser && showReminder && (
          <div className="mb-4">
            <AutoReminderCard />
          </div>
        )}

        {/* Notification List */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}

        <div className="space-y-2.5">
          {notifications.map((n) => {
            const readList = (n.readBy || "").split(",").map(s => s.trim()).filter(Boolean);
            const isRead = readList.includes(currentUser?.id || "");
            const TargetIcon = targetIcons[n.target] || Users;

            return (
              <div
                key={n.id}
                onClick={() => handleNotificationClick(n)}
                className={`rounded-xl bg-card p-4 shadow-sm border animate-fade-in cursor-pointer transition-all ${
                  isRead ? "border-border/50 opacity-75" : "border-primary/30 bg-primary/5"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    isRead ? "bg-muted" : "bg-primary/10"
                  }`}>
                    <Bell className={`h-5 w-5 ${isRead ? "text-muted-foreground" : "text-primary"}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className={`text-sm font-bold truncate ${isRead ? "text-muted-foreground" : "text-foreground"}`}>
                        {n.title}
                      </h3>
                      {!isRead && (
                        <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                      )}
                    </div>
                    <p className={`text-xs leading-relaxed ${isRead ? "text-muted-foreground/70" : "text-muted-foreground"}`}>
                      {n.message}
                    </p>
                    <div className="flex items-center gap-3 mt-2 flex-wrap">
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Clock className="h-2.5 w-2.5" /> {formatBDShortDate(n.createdAt)}
                      </span>
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <User className="h-2.5 w-2.5" /> {n.createdByName}
                      </span>
                      <Badge variant="outline" className="text-[8px] px-1 py-0 flex items-center gap-0.5">
                        <TargetIcon className="h-2 w-2" />
                        {targetLabels[n.target]}
                      </Badge>
                      {isAdministratorUser && (
                        <Badge variant="secondary" className="text-[8px] px-1.5 py-0 flex items-center gap-0.5">
                          <CheckCheck className="h-2.5 w-2.5" />
                          {readList.length} জন পড়েছেন
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      {isRead ? (
                        <span className="text-[10px] text-success flex items-center gap-0.5">
                          <CheckCheck className="h-3 w-3" /> পঠিত
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 text-[10px] px-2"
                          onClick={(e) => { e.stopPropagation(); markReadMutation.mutate(n.id); }}
                        >
                          <Check className="h-3 w-3 mr-1" /> পঠিত করুন
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 text-[10px] px-2 text-muted-foreground hover:text-destructive"
                        onClick={(e) => { e.stopPropagation(); dismissMutation.mutate(n.id); }}
                      >
                        <Trash2 className="h-3 w-3 mr-1" /> সরান
                      </Button>
                      {isAdministratorUser && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 text-[10px] px-2 text-destructive hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm("সবার কাছ থেকে এই নোটিফিকেশনটি মুছে ফেলতে চান?")) {
                              deleteMutation.mutate(n.id);
                            }
                          }}
                        >
                          <Trash2 className="h-3 w-3 mr-1" /> সবার জন্য মুছুন
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {!isLoading && notifications.length === 0 && (
            <div className="text-center py-12">
              <Bell className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">কোনো নোটিফিকেশন নেই</p>
              <p className="text-xs text-muted-foreground mt-1">নতুন নোটিশ আসলে এখানে দেখা যাবে</p>
            </div>
          )}
        </div>
      </div>

      {/* Send Notification Dialog */}
      {showSend && (
        <Dialog open={showSend} onOpenChange={() => setShowSend(false)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Send className="h-5 w-5 text-primary" />
                নোটিফিকেশন পাঠান
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-1.5">
                <Label>প্রাপক নির্বাচন করুন *</Label>
                {isAdminOnly ? (
                  <div className="rounded-lg bg-secondary/30 p-3 text-sm text-muted-foreground">
                    আপনার আন্ডারের সদস্যদের কাছে পাঠানো হবে
                  </div>
                ) : (
                <Select value={form.target} onValueChange={(v) => setForm(prev => ({ ...prev, target: v as NotificationTarget }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      <span className="flex items-center gap-2"><Users className="h-3 w-3" /> সকলের জন্য</span>
                    </SelectItem>
                    <SelectItem value="administrators">
                      <span className="flex items-center gap-2"><ShieldCheck className="h-3 w-3" /> শুধু অ্যাডমিনিস্ট্রেটর</span>
                    </SelectItem>
                    <SelectItem value="admins">
                      <span className="flex items-center gap-2"><Shield className="h-3 w-3" /> শুধু অ্যাডমিন</span>
                    </SelectItem>
                    <SelectItem value="members">
                      <span className="flex items-center gap-2"><User className="h-3 w-3" /> শুধু সদস্য</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>শিরোনাম *</Label>
                <Input
                  placeholder="যেমন: জরুরি সভা, চাঁদা জমার নোটিশ"
                  value={form.title}
                  onChange={(e) => setForm(prev => ({ ...prev, title: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>বার্তা *</Label>
                <Textarea
                  placeholder="বিস্তারিত বার্তা লিখুন..."
                  value={form.message}
                  onChange={(e) => setForm(prev => ({ ...prev, message: e.target.value }))}
                  rows={4}
                />
              </div>
              <div className="rounded-lg bg-secondary/30 p-3">
                <p className="text-[10px] text-muted-foreground">
                  <AlertCircle className="h-3 w-3 inline mr-1" />
                  এই নোটিফিকেশন <strong>{targetLabels[form.target]}</strong> পাঠানো হবে
                </p>
              </div>
              <Button onClick={handleSend} className="w-full h-11" disabled={sending}>
                {sending ? (
                  <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> পাঠানো হচ্ছে...</>
                ) : (
                  <><Send className="h-4 w-4 mr-2" /> নোটিফিকেশন পাঠান</>
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <BottomNav />
    </div>
  );
};

export default Notifications;
