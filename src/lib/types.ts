// Data types matching Google Sheets structure

export type UserRole = "administrator" | "admin" | "member";

export interface NomineeInfo {
  name: string;
  phone: string;
  nidCard: string; // URL to NID image in Google Drive
  relationship: string;
}

export interface Member {
  id: string;
  memberId: string; // Unique 4-digit ID like "0001", "0002"
  name: string;
  phone: string;
  email: string;
  photo: string; // URL to photo in Google Drive
  nidCard: string; // URL to NID image in Google Drive
  dateOfBirth: string;
  group: string;
  assignedAdmin: string; // ID of the admin this member is under
  nominee: NomineeInfo;
  username: string;
  password: string;
  role: UserRole;
  avatar: string;
  joinDate: string;
  active: boolean;
  agreementPaper: string; // URL to agreement paper image (for admin role)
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

export interface Investment {
  id: string;
  description: string;
  amount: number;
  date: string;
  type: string; // "ব্যবসা" | "সঞ্চয়পত্র" | "FDR" | "অন্যান্য"
  status: "active" | "completed" | "cancelled";
  returnAmount: number;
  returnDate: string;
  approvedBy: string;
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
