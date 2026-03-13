import type { AnnualDue, AnnualDuePayment, SpecialDue, SpecialDuePayment } from "./types";

type DueLike = Pick<AnnualDue | SpecialDue, "amount" | "status" | "payments">;
type DuePaymentLike = AnnualDuePayment | SpecialDuePayment;

const toSafeNumber = (value: unknown): number => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

const normalizePayment = (raw: Partial<DuePaymentLike>): DuePaymentLike => ({
  id: String(raw?.id || ""),
  amount: Math.max(0, toSafeNumber(raw?.amount)),
  paidDate: String(raw?.paidDate || ""),
  receiver: String(raw?.receiver || ""),
  receiptNumber: String(raw?.receiptNumber || ""),
  receiptUrl: String(raw?.receiptUrl || ""),
});

export const parseDuePayments = (payments: unknown): DuePaymentLike[] => {
  if (Array.isArray(payments)) {
    return payments.map((p) => normalizePayment(p as Partial<DuePaymentLike>));
  }

  if (typeof payments === "string" && payments.trim()) {
    try {
      const parsed = JSON.parse(payments);
      if (Array.isArray(parsed)) {
        return parsed.map((p) => normalizePayment(p as Partial<DuePaymentLike>));
      }
    } catch {
      return [];
    }
  }

  return [];
};

export const getDuePaidAmount = (due: DueLike): number => {
  const dueAmount = Math.max(0, toSafeNumber(due.amount));
  const dueStatus = String(due.status || "").toLowerCase();
  const payments = parseDuePayments(due.payments);

  if (payments.length === 0) {
    return dueAmount;
  }

  // Stale row guard: amount reset হয়ে গেছে কিন্তু old payments রয়ে গেছে
  if (dueAmount <= 0 && dueStatus === "unpaid") {
    return 0;
  }

  const paidFromPayments = payments.reduce((sum, p) => sum + Math.max(0, toSafeNumber(p.amount)), 0);

  if (dueAmount <= 0) {
    return 0;
  }

  return Math.max(0, Math.min(paidFromPayments, dueAmount));
};

export const getTotalDuePaidAmount = (dues: DueLike[]): number =>
  dues.reduce((sum, due) => sum + getDuePaidAmount(due), 0);

const capPaymentsToAmount = (payments: DuePaymentLike[], target: number): DuePaymentLike[] => {
  let remaining = Math.max(0, toSafeNumber(target));
  const result: DuePaymentLike[] = [];

  for (const payment of payments) {
    if (remaining <= 0) break;
    const amt = Math.max(0, toSafeNumber(payment.amount));
    if (amt <= 0) continue;

    const keepAmount = Math.min(amt, remaining);
    result.push({ ...payment, amount: keepAmount });
    remaining -= keepAmount;
  }

  return result;
};

const deductFromPayments = (
  payments: DuePaymentLike[],
  removeAmount: number,
  matcher: (payment: DuePaymentLike) => boolean
): { updated: DuePaymentLike[]; remaining: number } => {
  let remaining = Math.max(0, removeAmount);
  const updated = payments.map((payment) => {
    if (remaining <= 0 || !matcher(payment)) return payment;

    const amt = Math.max(0, toSafeNumber(payment.amount));
    if (amt <= 0) return payment;

    const deduct = Math.min(amt, remaining);
    remaining -= deduct;
    return { ...payment, amount: Math.max(0, amt - deduct) };
  });

  return {
    updated: updated.filter((payment) => Math.max(0, toSafeNumber(payment.amount)) > 0),
    remaining,
  };
};

export const removePaymentFromDue = (
  due: DueLike,
  options: { paymentId?: string; receiptNumber?: string; removeAmount: number }
): { nextPaid: number; nextPayments: DuePaymentLike[]; latestPayment: DuePaymentLike | null } => {
  const currentPaid = getDuePaidAmount(due);
  const removeAmount = Math.max(0, toSafeNumber(options.removeAmount));
  let remaining = removeAmount;
  let working = parseDuePayments(due.payments);

  const paymentId = String(options.paymentId || "").trim();
  const receiptNumber = String(options.receiptNumber || "").trim();

  if (remaining > 0 && paymentId) {
    const result = deductFromPayments(working, remaining, (p) => String(p.id || "") === paymentId);
    working = result.updated;
    remaining = result.remaining;
  }

  if (remaining > 0 && receiptNumber) {
    const result = deductFromPayments(working, remaining, (p) => String(p.receiptNumber || "") === receiptNumber);
    working = result.updated;
    remaining = result.remaining;
  }

  if (remaining > 0) {
    const result = deductFromPayments(working, remaining, () => true);
    working = result.updated;
    remaining = result.remaining;
  }

  const nextPaid = Math.max(0, currentPaid - removeAmount);
  const nextPayments = capPaymentsToAmount(working, nextPaid);
  const latestPayment = [...nextPayments].sort((a, b) => String(b.paidDate || "").localeCompare(String(a.paidDate || "")))[0] || null;

  return { nextPaid, nextPayments, latestPayment };
};
