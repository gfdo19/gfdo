// Data types matching Google Sheets structure

export type UserRole = "administrator" | "admin" | "member";

export type MemberStatus = "active" | "inactive" | "leave";

export const MEMBER_STATUS_OPTIONS: { value: MemberStatus; label: string }[] = [
  { value: "active", label: "একটিভ" },
  { value: "inactive", label: "ইনঅ্যাক্টিভ" },
  { value: "leave", label: "লিভ মেম্বার" },
];

export interface WithdrawalRecord {
  id: string;
  memberId: string;
  amount: number;
  totalDeposited: number;
  adminId: string;
  adminName: string;
  applicationUrl: string;
  note: string;
  date: string;
  createdAt: string;
}

export interface NomineeInfo {
  name: string;
  phone: string;
  nidCard: string; // URL to NID image in Google Drive
  relationship: string;
}

export type MemberDesignation = "সাধারণ সদস্য" | "সভাপতি" | "সহসভাপতি" | "সেক্রেটারি" | "যুগ্ম সেক্রেটারি" | "কোষাধ্যক্ষ" | "উপদেষ্টা" | "প্রতিষ্ঠাতা পরিচালক" | "পরিচালক" | "সাংগঠনিক সম্পাদক";

export const DESIGNATION_OPTIONS: MemberDesignation[] = [
  "সাধারণ সদস্য",
  "সভাপতি",
  "সহসভাপতি",
  "সেক্রেটারি",
  "যুগ্ম সেক্রেটারি",
  "কোষাধ্যক্ষ",
  "উপদেষ্টা",
  "প্রতিষ্ঠাতা পরিচালক",
  "পরিচালক",
  "সাংগঠনিক সম্পাদক",
];

export interface Member {
  id: string;
  memberId: string;
  name: string;
  phone: string;
  email: string;
  photo: string;
  nidCard: string;
  dateOfBirth: string;
  group: string; // অ্যাডমিনের জন্য: দায়িত্বপ্রাপ্ত দলসমূহ (কমা সেপারেটেড); সদস্যের জন্য: নিজের দল
  memberGroup?: string; // অ্যাডমিনের নিজের সদস্যপদের দল (admin role only)
  assignedAdmin: string;
  designation?: string; // উপাধি - সভাপতি, সেক্রেটারি ইত্যাদি
  shares?: number; // শেয়ার সংখ্যা (১-৩), ডিফল্ট ১
  nominee: NomineeInfo;
  nomineeNidUrl?: string; // নমিনির NID ছবির URL (Google Drive)
  username: string;
  password: string;
  role: UserRole;
  avatar: string;
  joinDate: string;
  active: boolean;
  memberStatus?: MemberStatus; // active | inactive | leave
  agreementPaper: string;
  addFee?: number;
  addFeeReceipt?: string;
}

export interface MonthlyDue {
  id: string;
  memberId: string;
  month: string; // e.g. "ফেব্রুয়ারি ২০২৬"
  amount: number;
  status: "paid" | "unpaid" | "pending";
  paidDate: string;
  receiver: string;
  receiptUrl: string;
}

export interface AnnualDuePayment {
  id: string;
  amount: number;
  paidDate: string;
  receiver: string;
  receiptNumber: string;
  receiptUrl: string;
}

export interface AnnualDue {
  id: string;
  memberId: string;
  year: string;
  totalAmount: number; // Total amount for the year (set by admin)
  amount: number; // Total paid so far (backward compat)
  status: "paid" | "unpaid" | "pending" | "partial";
  paidDate: string;
  receiver: string;
  receiptUrl: string;
  payments?: AnnualDuePayment[]; // Installment history
}

export interface SpecialDuePayment {
  id: string;
  amount: number;
  paidDate: string;
  receiver: string;
  receiptNumber: string;
  receiptUrl: string;
}

export interface SpecialDue {
  id: string;
  memberId: string;
  title: string;
  totalAmount: number;
  amount: number; // total paid so far
  status: "paid" | "unpaid" | "pending" | "partial";
  paidDate: string;
  receiver: string;
  receiptUrl: string;
  payments?: SpecialDuePayment[];
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  date: string;
  category: string;
  approvedBy: string;
}

export interface InvestmentPayment {
  id: string;
  amount: number;
  paidDate: string;
  receiptUrl: string;
  note: string;
  type: "installment" | "return"; // কিস্তি জমা বা রিটার্ন
}

export interface Investment {
  id: string;
  description: string;
  amount: number; // মোট ইনভেস্ট পরিমাণ
  date: string;
  type: string; // "ব্যবসা" | "সঞ্চয়পত্র" | "FDR" | "জমি/সম্পত্তি" | "অন্যান্য"
  status: "active" | "completed" | "cancelled";
  // গ্রহীতার তথ্য
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  recipientNidUrl: string;
  agreementUrl: string;
  // কিস্তি তথ্য
  totalInstallments: number;
  installmentAmount: number;
  // রিটার্ন
  returnAmount: number;
  returnDate: string;
  profitAmount: number;
  lossAmount: number;
  // পেমেন্ট হিস্ট্রি
  totalPaid: number; // মোট জমা হয়েছে
  payments?: InvestmentPayment[];
  approvedBy: string;
  adminId?: string; // দায়িত্বপ্রাপ্ত অ্যাডমিনের ID
}

export interface MonthlyRate {
  fromMonth: string; // e.g. "জানুয়ারি ২০২৫"
  toMonth: string;   // e.g. "জুন ২০২৫"
  amount: number;    // per month amount
}

export interface Group {
  id: string;
  name: string;
  startDate: string;
  description: string;
  annualDueAmount: number; // প্রতি বছর এককালীন চাঁদার পরিমাণ
  monthlyRates?: MonthlyRate[]; // মাস রেঞ্জ ভিত্তিক চাঁদার পরিমাণ
  createdAt: string;
}

export interface SpecialDueDefinition {
  id: string;
  title: string;
  amount: number;
  description: string;
  createdAt: string;
}

export interface AppSettings {
  monthlyAmount: number;
  orgName: string;
  orgDescription: string;
}

export type NotificationTarget = "all" | "administrators" | "admins" | "members";

export interface Notification {
  id: string;
  title: string;
  message: string;
  target: NotificationTarget;
  createdBy: string; // member ID of creator
  createdByName: string;
  createdAt: string;
  readBy: string; // comma-separated member IDs who read it
  dismissedBy: string; // comma-separated member IDs who dismissed/deleted it
}

export interface PaymentRecord {
  id: string;
  memberId: string;
  memberName: string;
  monthFrom: string;
  monthTo: string;
  monthCount: number;
  monthlyAmount: number;
  perMonthAmount: number;
  annualAmount: number;
  specialAmounts: Record<string, number>;
  grandTotal: number;
  receiptNumber: string;
  receiptUrl: string;
  receiver: string;
  paidDate: string;
  createdAt: string;
}

export type PaymentMethod = "bkash" | "nagad" | "rocket" | "bank" | "cash";

export type PaymentRequestStatus = "pending" | "approved" | "rejected";

export interface PaymentRequest {
  id: string;
  memberId: string;
  memberName: string;
  assignedAdmin: string; // admin who should approve
  monthFrom: string;
  monthTo: string;
  monthCount: number;
  monthlyAmount: number;
  perMonthAmount: number;
  annualAmount: number;
  grandTotal: number;
  paymentMethod: PaymentMethod;
  paymentProofUrl: string;
  status: PaymentRequestStatus;
  adminNote: string;
  createdAt: string;
  reviewedAt: string;
  reviewedBy: string;
}

export interface LoginResult {
  success: boolean;
  member?: Member;
  error?: string;
}
