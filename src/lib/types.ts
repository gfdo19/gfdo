// Data types matching Google Sheets structure

export interface Member {
  id: string;
  name: string;
  phone: string;
  group: string;
  username: string;
  password: string;
  role: "admin" | "member";
  avatar: string;
  joinDate: string;
  active: boolean;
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

export interface AnnualDue {
  id: string;
  memberId: string;
  year: string;
  amount: number;
  status: "paid" | "unpaid" | "pending";
  paidDate: string;
  receiver: string;
  receiptUrl: string;
}

export interface SpecialDue {
  id: string;
  memberId: string;
  title: string;
  amount: number;
  status: "paid" | "unpaid" | "pending";
  paidDate: string;
  receiver: string;
  receiptUrl: string;
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  date: string;
  category: string;
  approvedBy: string;
}

export interface AppSettings {
  monthlyAmount: number;
  orgName: string;
  orgDescription: string;
}

export interface LoginResult {
  success: boolean;
  member?: Member;
  error?: string;
}
