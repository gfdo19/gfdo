import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, Clock, CheckCircle2, XCircle, Loader2, Eye, Edit, Send, Receipt, Image, Upload
} from "lucide-react";
import { formatBDShortDate } from "@/lib/dateUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getPaymentRequests, approvePaymentRequest, rejectPaymentRequest,
  getMembers, isConfigured, addMonthlyDue, bulkAddMonthlyDues, addAnnualDue, addAnnualDuePayment,
  getAnnualDues, addPaymentRecord, getGroups, sendNotification,
} from "@/lib/googleSheets";
import { getBackendType } from "@/lib/backendService";
import FileUpload from "@/components/FileUpload";
import type { PaymentRequest } from "@/lib/types";
import { getMonthlyRateForMonth } from "@/lib/duesCalculation";
import { isAdmin, getAuth, isAdministrator } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { getDriveImageUrl } from "@/lib/driveImage";
import { sendPushToMembers } from "@/lib/pushNotification";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const BANGLA_MONTHS_FULL = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  bkash: "বিকাশ",
  nagad: "নগদ",
  rocket: "রকেট",
  bank: "ব্যাংক",
  cash: "নগদ (ক্যাশ)",
};

const statusConfig = {
  pending: { label: "অপেক্ষমাণ", color: "bg-yellow-100 text-yellow-800 border-yellow-200", icon: Clock },
  approved: { label: "অনুমোদিত", color: "bg-green-100 text-green-800 border-green-200", icon: CheckCircle2 },
  rejected: { label: "প্রত্যাখ্যাত", color: "bg-red-100 text-red-800 border-red-200", icon: XCircle },
};

const PaymentRequests = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();
  const admin = isAdmin();
  const administrator = isAdministrator();
  const user = getAuth();
  const isAdminOnly = admin && !administrator;

  const [activeFilter, setActiveFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [reviewRequest, setReviewRequest] = useState<PaymentRequest | null>(null);
  const [editMonthly, setEditMonthly] = useState("");
  const [editAnnual, setEditAnnual] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [viewImageUrl, setViewImageUrl] = useState<string | null>(null);
  const [rejectConfirm, setRejectConfirm] = useState<PaymentRequest | null>(null);
  const [receiptUrl, setReceiptUrl] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");

  const { data: allRequests = [], isLoading } = useQuery({
    queryKey: ["paymentRequests"],
    queryFn: () => getPaymentRequests(),
    enabled: configured,
  });

  const { data: members = [] } = useQuery({
    queryKey: ["members"],
    queryFn: getMembers,
    enabled: configured,
  });

  const { data: groups = [] } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
    enabled: configured,
  });

  const { data: annualDues = [] } = useQuery({
    queryKey: ["annualDues"],
    queryFn: () => getAnnualDues(),
    enabled: configured,
  });

  // Filter requests based on role
  const myMemberIds = isAdminOnly
    ? members.filter(m => m.assignedAdmin === user?.id || m.assignedAdmin === user?.memberId).map(m => m.id)
    : null;

  const requests = isAdminOnly
    ? allRequests.filter(r => myMemberIds?.includes(r.memberId))
    : allRequests;

  const filteredRequests = activeFilter === "all"
    ? requests
    : requests.filter(r => r.status === activeFilter);

  const pendingCount = requests.filter(r => r.status === "pending").length;

  const openReview = (req: PaymentRequest) => {
    setReviewRequest(req);
    setEditMonthly(String(req.monthlyAmount || 0));
    setEditAnnual(String(req.annualAmount || 0));
    setAdminNote("");
    setReceiptUrl("");
    setReceiptNumber("");
  };

  const handleApprove = async () => {
    if (!reviewRequest) return;
    if (!receiptUrl) {
      toast({ title: "ত্রুটি", description: "অনুমোদনের আগে রিসিপ্টের ছবি আপলোড করুন।", variant: "destructive" });
      return;
    }
    setIsProcessing(true);
    const today = new Date().toISOString().split("T")[0];
    const receiverName = user?.name || "অ্যাডমিন";
    const member = members.find(m => m.id === reviewRequest.memberId);

    try {
      const finalMonthly = Number(editMonthly) || 0;
      const finalAnnual = Number(editAnnual) || 0;
      const finalGrandTotal = finalMonthly + finalAnnual;
      const isMysql = getBackendType() === "mysql";

      // === Step 1: Monthly dues (bulk for MySQL, sequential for Sheets) ===
      const monthlyPromise = (async () => {
        if (!(finalMonthly > 0 && reviewRequest.monthFrom && reviewRequest.monthTo)) return;
        const memberGroupName = member?.role === "admin" ? (member?.memberGroup || member?.group?.split(",")[0]?.trim()) : member?.group;
        const group = groups.find(g => g.name === memberGroupName) || groups.find(g => g.name === member?.group);
        if (!group) return;

        const startDate = new Date(group.startDate);
        const now = new Date();
        const futureLimit = new Date(now.getFullYear() + 2, now.getMonth(), 1);
        const allMonths: string[] = [];
        let current = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
        while (current <= futureLimit) {
          allMonths.push(`${BANGLA_MONTHS_FULL[current.getMonth()]} ${current.getFullYear()}`);
          current.setMonth(current.getMonth() + 1);
        }
        const fromIdx = allMonths.indexOf(reviewRequest.monthFrom);
        const toIdx = allMonths.indexOf(reviewRequest.monthTo);
        const memberShares = member?.shares || 1;
        if (fromIdx < 0 || toIdx < 0) return;

        if (isMysql) {
          // Bulk insert — single API call for all months
          const bulkDues = [];
          for (let i = fromIdx; i <= toIdx; i++) {
            const rateForMonth = getMonthlyRateForMonth(allMonths[i], group.monthlyRates) * memberShares;
            bulkDues.push({
              memberId: reviewRequest.memberId,
              month: allMonths[i],
              amount: rateForMonth,
              status: "paid" as const,
              paidDate: today,
              receiver: receiverName,
              receiptUrl: receiptUrl || reviewRequest.paymentProofUrl,
            });
          }
          await bulkAddMonthlyDues(bulkDues);
        } else {
          // Sequential for Google Sheets
          for (let i = fromIdx; i <= toIdx; i++) {
            const rateForMonth = getMonthlyRateForMonth(allMonths[i], group.monthlyRates) * memberShares;
            await addMonthlyDue({
              memberId: reviewRequest.memberId,
              month: allMonths[i],
              amount: rateForMonth,
              status: "paid",
              paidDate: today,
              receiver: receiverName,
              receiptUrl: receiptUrl || reviewRequest.paymentProofUrl,
            });
          }
        }
      })();

      // === Step 2: Annual due ===
      const annualPromise = (async () => {
        if (!(finalAnnual > 0)) return;
        const memberGroupName = member?.memberGroup || member?.group?.split(",")[0]?.trim() || member?.group;
        const group = groups.find(g => g.name === memberGroupName);
        const memberAnnualDues = annualDues.filter(d => d.memberId === reviewRequest.memberId);
        if (memberAnnualDues.length > 0) {
          const targetDue = memberAnnualDues.find(d => d.status !== "paid") || memberAnnualDues[0];
          await addAnnualDuePayment(targetDue.id, {
            amount: finalAnnual,
            paidDate: today,
            receiver: receiverName,
            receiptNumber: receiptNumber,
            receiptUrl: receiptUrl || reviewRequest.paymentProofUrl,
          });
        } else if (group) {
          const newDue = await addAnnualDue({
            memberId: reviewRequest.memberId,
            year: String(new Date().getFullYear()),
            totalAmount: group.annualDueAmount || 0,
            amount: 0,
            status: "unpaid",
            paidDate: "",
            receiver: "",
            receiptUrl: "",
          });
          await addAnnualDuePayment(newDue.id, {
            amount: finalAnnual,
            paidDate: today,
            receiver: receiverName,
            receiptNumber: receiptNumber,
            receiptUrl: receiptUrl || reviewRequest.paymentProofUrl,
          });
        }
      })();

      // Run monthly & annual in parallel
      await Promise.all([monthlyPromise, annualPromise]);

      // === Step 3, 4, 5: Payment record, approve, notification — parallel ===
      await Promise.all([
        addPaymentRecord({
          memberId: reviewRequest.memberId,
          memberName: reviewRequest.memberName,
          monthFrom: reviewRequest.monthFrom || "",
          monthTo: reviewRequest.monthTo || "",
          monthCount: reviewRequest.monthCount,
          monthlyAmount: finalMonthly,
          perMonthAmount: 0,
          annualAmount: finalAnnual,
          specialAmounts: {},
          grandTotal: finalGrandTotal,
          receiptNumber: receiptNumber,
          receiptUrl: receiptUrl || reviewRequest.paymentProofUrl,
          receiver: receiverName,
          paidDate: today,
        }),
        approvePaymentRequest(reviewRequest.id, {
          monthlyAmount: finalMonthly,
          perMonthAmount: 0,
          annualAmount: finalAnnual,
          grandTotal: finalGrandTotal,
          adminNote,
          reviewedBy: user?.name || "",
        }),
        sendNotification({
          title: "পেমেন্ট রিকোয়েস্ট অনুমোদিত",
          message: `আপনার পেমেন্ট রিকোয়েস্ট অনুমোদন করা হয়েছে। মোট: ৳${finalGrandTotal.toLocaleString("bn-BD")}`,
          target: reviewRequest.memberId,
          createdBy: user?.id || "",
          createdByName: user?.name || "অ্যাডমিন",
        }).catch(err => console.error("নোটিফিকেশন পাঠাতে ব্যর্থ:", err)),
        // ব্যাকগ্রাউন্ড পুশ নোটিফিকেশন
        (async () => {
          try {
            const samitiCode = localStorage.getItem("samiti_code") || "";
            if (samitiCode) {
              await sendPushToMembers(
                samitiCode,
                "পেমেন্ট রিকোয়েস্ট অনুমোদিত ✅",
                `আপনার পেমেন্ট রিকোয়েস্ট অনুমোদন করা হয়েছে। মোট: ৳${finalGrandTotal.toLocaleString("bn-BD")}`,
                [reviewRequest.memberId]
              );
            }
          } catch (pushErr) {
            console.warn("Push notification failed (non-critical):", pushErr);
          }
        })(),
      ]);

       queryClient.invalidateQueries({ queryKey: ["paymentRequests"] });
       queryClient.invalidateQueries({ queryKey: ["paymentRecords"] });
       queryClient.invalidateQueries({ queryKey: ["monthlyDues"] });
       queryClient.invalidateQueries({ queryKey: ["annualDues"] });
       toast({ title: "অনুমোদিত!", description: "পেমেন্ট রিকোয়েস্ট অনুমোদন ও রেকর্ড সম্পন্ন হয়েছে।" });
      setReviewRequest(null);
    } catch (err) {
      toast({ title: "ত্রুটি", description: err instanceof Error ? err.message : "অনুমোদন করা যায়নি।", variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

   const handleReject = async () => {
     if (!rejectConfirm) return;
     setIsProcessing(true);
     try {
       await rejectPaymentRequest(rejectConfirm.id, {
         adminNote,
         reviewedBy: user?.name || "",
       });

       // নোটিফিকেশন ও পুশ পাঠান সদস্যকে
       try {
         await sendNotification({
           title: "পেমেন্ট রিকোয়েস্ট প্রত্যাখ্যাত",
           message: `আপনার পেমেন্ট রিকোয়েস্ট প্রত্যাখ্যান করা হয়েছে।${adminNote ? ` কারণ: ${adminNote}` : ""}`,
           target: rejectConfirm.memberId,
           createdBy: user?.id || "",
           createdByName: user?.name || "অ্যাডমিন",
         });
       } catch (notifErr) {
         console.error("নোটিফিকেশন পাঠাতে ব্যর্থ:", notifErr);
       }

       // ব্যাকগ্রাউন্ড পুশ নোটিফিকেশন
       try {
         const samitiCode = localStorage.getItem("samiti_code") || "";
         if (samitiCode) {
           await sendPushToMembers(
             samitiCode,
             "পেমেন্ট রিকোয়েস্ট প্রত্যাখ্যাত ❌",
             `আপনার পেমেন্ট রিকোয়েস্ট প্রত্যাখ্যান করা হয়েছে।${adminNote ? ` কারণ: ${adminNote}` : ""}`,
             [rejectConfirm.memberId]
           );
         }
       } catch (pushErr) {
         console.warn("Push notification failed (non-critical):", pushErr);
       }

       queryClient.invalidateQueries({ queryKey: ["paymentRequests"] });
       toast({ title: "প্রত্যাখ্যাত", description: "রিকোয়েস্ট প্রত্যাখ্যান করা হয়েছে।" });
       setRejectConfirm(null);
       setReviewRequest(null);
     } catch (err) {
       toast({ title: "ত্রুটি", description: "প্রত্যাখ্যান করা যায়নি।", variant: "destructive" });
     } finally {
       setIsProcessing(false);
     }
   };

  if (!admin) {
    navigate("/profile");
    return null;
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="পেমেন্ট রিকোয়েস্ট" subtitle={`${pendingCount}টি অপেক্ষমাণ`} />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Filter Tabs */}
        <div className="mb-4 flex gap-2 overflow-x-auto">
          {([
            { key: "pending" as const, label: "অপেক্ষমাণ", count: requests.filter(r => r.status === "pending").length },
            { key: "approved" as const, label: "অনুমোদিত", count: requests.filter(r => r.status === "approved").length },
            { key: "rejected" as const, label: "প্রত্যাখ্যাত", count: requests.filter(r => r.status === "rejected").length },
            { key: "all" as const, label: "সব", count: requests.length },
          ]).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveFilter(tab.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                activeFilter === tab.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        {/* Request List */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}

        <div className="space-y-3">
          {filteredRequests.map((req) => {
            const sc = statusConfig[req.status] || statusConfig.pending;
            const StatusIcon = sc.icon;
            return (
              <div key={req.id} className="rounded-xl bg-card p-4 shadow-sm border border-border/50 animate-fade-in">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="text-sm font-bold text-foreground">{req.memberName}</p>
                    <p className="text-[11px] text-muted-foreground">{formatBDShortDate(req.createdAt)}</p>
                  </div>
                  <Badge variant="outline" className={`text-[10px] ${sc.color}`}>
                    <StatusIcon className="h-3 w-3 mr-1" />
                    {sc.label}
                  </Badge>
                </div>

                <div className="space-y-1 text-xs text-muted-foreground">
                  {req.monthCount > 0 && (
                    <p>মাসিক: {req.monthFrom} → {req.monthTo} ({req.monthCount}টি) = ৳{req.monthlyAmount?.toLocaleString("bn-BD")}</p>
                  )}
                  {req.annualAmount > 0 && (
                    <p>বাৎসরিক: ৳{req.annualAmount?.toLocaleString("bn-BD")}</p>
                  )}
                  <p>পদ্ধতি: {PAYMENT_METHOD_LABELS[req.paymentMethod] || req.paymentMethod}</p>
                  <p className="font-semibold text-foreground text-sm">মোট: ৳{req.grandTotal?.toLocaleString("bn-BD")}</p>
                </div>

                <div className="flex items-center gap-2 mt-3">
                  {req.paymentProofUrl && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs h-8"
                      onClick={() => setViewImageUrl(getDriveImageUrl(req.paymentProofUrl))}
                    >
                      <Image className="h-3 w-3 mr-1" /> প্রুফ দেখুন
                    </Button>
                  )}
                  {req.status === "pending" && (
                    <Button size="sm" className="text-xs h-8 ml-auto" onClick={() => openReview(req)}>
                      <Edit className="h-3 w-3 mr-1" /> রিভিউ ও অনুমোদন
                    </Button>
                  )}
                </div>

                {req.adminNote && (
                  <p className="mt-2 text-[11px] text-muted-foreground bg-secondary/50 rounded px-2 py-1">
                    📝 {req.adminNote}
                  </p>
                )}
              </div>
            );
          })}

          {!isLoading && filteredRequests.length === 0 && (
            <div className="text-center py-12">
              <Receipt className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">কোনো রিকোয়েস্ট নেই</p>
            </div>
          )}
        </div>
      </div>

      {/* Review Dialog */}
      {reviewRequest && (
        <Dialog open={!!reviewRequest} onOpenChange={() => setReviewRequest(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit className="h-5 w-5 text-primary" />
                রিভিউ ও অনুমোদন
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="rounded-lg bg-secondary/30 p-3">
                <p className="text-sm font-semibold text-foreground">{reviewRequest.memberName}</p>
                <p className="text-xs text-muted-foreground">পদ্ধতি: {PAYMENT_METHOD_LABELS[reviewRequest.paymentMethod]}</p>
              </div>

              {reviewRequest.monthCount > 0 && (
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">মাসিক চাঁদা ({reviewRequest.monthFrom} → {reviewRequest.monthTo})</Label>
                  <Input
                    type="number"
                    value={editMonthly}
                    onChange={(e) => setEditMonthly(e.target.value)}
                    placeholder="মোট মাসিক টাকা"
                  />
                  {Number(editMonthly) > 0 && reviewRequest.monthCount > 0 && (
                    <p className="text-[10px] text-muted-foreground">
                      প্রতি মাসে: ৳{Math.round(Number(editMonthly) / reviewRequest.monthCount).toLocaleString("bn-BD")}
                    </p>
                  )}
                </div>
              )}

              {reviewRequest.annualAmount > 0 && (
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">বাৎসরিক এককালীন</Label>
                  <Input
                    type="number"
                    value={editAnnual}
                    onChange={(e) => setEditAnnual(e.target.value)}
                    placeholder="বাৎসরিক টাকা"
                  />
                </div>
              )}

              <div className="rounded-lg bg-primary/5 p-3 text-center">
                <p className="text-xs text-muted-foreground">মোট</p>
                <p className="text-lg font-bold text-primary">
                  ৳{((Number(editMonthly) || 0) + (Number(editAnnual) || 0)).toLocaleString("bn-BD")}
                </p>
              </div>

              {reviewRequest.paymentProofUrl && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setViewImageUrl(getDriveImageUrl(reviewRequest.paymentProofUrl))}
                >
                  <Image className="h-4 w-4 mr-2" /> পেমেন্ট প্রুফ দেখুন
                </Button>
              )}

              {/* Receipt Upload - Required for approval */}
              <div className="space-y-1.5 rounded-lg border border-primary/30 bg-primary/5 p-3">
                <Label className="text-sm font-semibold text-primary">রিসিপ্টের ছবি আপলোড করুন *</Label>
                <p className="text-[10px] text-muted-foreground mb-2">অনুমোদনের আগে রিসিপ্ট আপলোড বাধ্যতামূলক</p>
                <FileUpload
                  memberId={reviewRequest.memberId}
                  fileType="receipt"
                  onUploadComplete={(url) => setReceiptUrl(url)}
                  currentUrl={receiptUrl}
                  label="রিসিপ্ট আপলোড করুন"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm">রিসিপ্ট নম্বর (ঐচ্ছিক)</Label>
                <Input
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(e.target.value)}
                  placeholder="রিসিপ্ট নম্বর"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm">মন্তব্য (ঐচ্ছিক)</Label>
                <Textarea
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="মন্তব্য লিখুন..."
                  rows={2}
                />
              </div>

              <div className="flex gap-2">
                <Button
                  className="flex-1 h-11"
                  onClick={handleApprove}
                  disabled={isProcessing}
                >
                  {isProcessing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
                  অনুমোদন করুন
                </Button>
                <Button
                  variant="destructive"
                  className="h-11"
                  onClick={() => setRejectConfirm(reviewRequest)}
                  disabled={isProcessing}
                >
                  <XCircle className="h-4 w-4 mr-1" />
                  প্রত্যাখ্যান
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Reject Confirm */}
      {rejectConfirm && (
        <AlertDialog open={!!rejectConfirm} onOpenChange={() => setRejectConfirm(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>প্রত্যাখ্যান নিশ্চিত করুন</AlertDialogTitle>
              <AlertDialogDescription>
                {rejectConfirm.memberName} এর রিকোয়েস্টটি প্রত্যাখ্যান করতে চান?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="py-2">
              <Textarea
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="কারণ লিখুন (ঐচ্ছিক)"
                rows={2}
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>বাতিল</AlertDialogCancel>
              <AlertDialogAction onClick={handleReject} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                প্রত্যাখ্যান করুন
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {/* Image View */}
      {viewImageUrl && (
        <Dialog open={!!viewImageUrl} onOpenChange={() => setViewImageUrl(null)}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>পেমেন্ট প্রুফ</DialogTitle>
            </DialogHeader>
            <div className="rounded-lg overflow-hidden border border-border">
              <img src={viewImageUrl} alt="Payment proof" className="w-full object-contain max-h-[60vh]" />
            </div>
          </DialogContent>
        </Dialog>
      )}

      <BottomNav />
    </div>
  );
};

export default PaymentRequests;
