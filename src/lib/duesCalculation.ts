import type { MonthlyRate } from "./types";

const BANGLA_MONTHS_FULL = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

/** Convert Bangla month label (e.g., "জানুয়ারি 2024") to numeric value for chronological comparison */
export const monthLabelToNumeric = (label: string): number => {
  for (let mi = 0; mi < BANGLA_MONTHS_FULL.length; mi++) {
    if (label.startsWith(BANGLA_MONTHS_FULL[mi])) {
      const yearStr = label.replace(BANGLA_MONTHS_FULL[mi], "").trim();
      const year = parseInt(yearStr, 10) || 0;
      return year * 12 + mi;
    }
  }
  return 0;
};

/** Get the monthly rate for a specific month label based on rate ranges */
export const getMonthlyRateForMonth = (monthLabel: string, rates?: MonthlyRate[]): number => {
  if (!rates || rates.length === 0) return 0;
  const monthNum = monthLabelToNumeric(monthLabel);
  for (const rate of rates) {
    const fromNum = monthLabelToNumeric(rate.fromMonth);
    const hasToMonth = rate.toMonth && rate.toMonth.trim() !== "";
    if (hasToMonth) {
      const toNum = monthLabelToNumeric(rate.toMonth);
      if (monthNum >= fromNum && monthNum <= toNum) return rate.amount;
    } else {
      if (monthNum >= fromNum) return rate.amount;
    }
  }
  return rates[rates.length - 1]?.amount || 0;
};

/** Calculate total monthly dues based on rate ranges for all months from group start to now */
export const calculateTotalMonthlyDue = (
  groupStartDate: Date,
  rates?: MonthlyRate[]
): number => {
  if (!rates || rates.length === 0) return 0;
  const now = new Date();
  let total = 0;
  const current = new Date(groupStartDate.getFullYear(), groupStartDate.getMonth(), 1);
  while (current <= now) {
    const label = `${BANGLA_MONTHS_FULL[current.getMonth()]} ${current.getFullYear()}`;
    total += getMonthlyRateForMonth(label, rates);
    current.setMonth(current.getMonth() + 1);
  }
  return total;
};

export { BANGLA_MONTHS_FULL };
