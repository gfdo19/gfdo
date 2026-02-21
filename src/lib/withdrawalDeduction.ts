/**
 * উত্তোলনের টাকা ক্রমানুসারে কর্তন করে:
 * ১. মাসিক চাঁদা থেকে (সবচেয়ে সাম্প্রতিক মাস আগে)
 * ২. এককালীন বাৎসরিক চাঁদা থেকে
 * ৩. বিশেষ এককালীন চাঁদা থেকে
 *
 * রিটার্ন করে প্রতিটি খাতে কতটুকু কেটেছে এবং কার্যকর জমা কত
 */
export function applyWithdrawalDeduction(
  totalMonthlyPaid: number,
  totalAnnualPaid: number,
  totalSpecialPaid: number,
  totalWithdrawn: number
): {
  effectiveMonthlyPaid: number;
  effectiveAnnualPaid: number;
  effectiveSpecialPaid: number;
  monthlyDeducted: number;
  annualDeducted: number;
  specialDeducted: number;
} {
  let remaining = totalWithdrawn;

  // ১. মাসিক থেকে কর্তন
  const monthlyDeducted = Math.min(remaining, totalMonthlyPaid);
  remaining -= monthlyDeducted;

  // ২. এককালীন বাৎসরিক থেকে কর্তন
  const annualDeducted = Math.min(remaining, totalAnnualPaid);
  remaining -= annualDeducted;

  // ৩. বিশেষ চাঁদা থেকে কর্তন
  const specialDeducted = Math.min(remaining, totalSpecialPaid);

  return {
    effectiveMonthlyPaid: totalMonthlyPaid - monthlyDeducted,
    effectiveAnnualPaid: totalAnnualPaid - annualDeducted,
    effectiveSpecialPaid: totalSpecialPaid - specialDeducted,
    monthlyDeducted,
    annualDeducted,
    specialDeducted,
  };
}
