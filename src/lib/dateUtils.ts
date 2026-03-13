// Date formatting utilities for Bangladesh timezone (UTC+6)

const BANGLA_MONTHS_SHORT = ["জানু", "ফেব", "মার্চ", "এপ্রি", "মে", "জুন", "জুলা", "আগ", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];
const BANGLA_MONTHS_LONG = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

const toBanglaDigits = (n: number | string): string =>
  String(n).replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

/** Get date parts adjusted to Asia/Dhaka (UTC+6) */
const getDhakaParts = (date: Date) => {
  const utc = date.getTime() + date.getTimezoneOffset() * 60000;
  const dhaka = new Date(utc + 6 * 3600000);
  return { day: dhaka.getDate(), month: dhaka.getMonth(), year: dhaka.getFullYear() };
};

export const formatBDDate = (dateStr: string): string => {
  if (!dateStr) return "—";
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    const p = getDhakaParts(date);
    return `${toBanglaDigits(p.day)} ${BANGLA_MONTHS_LONG[p.month]} ${toBanglaDigits(p.year)}`;
  } catch {
    return dateStr;
  }
};

export const formatBDDateTime = (dateStr: string): string => {
  if (!dateStr) return "—";
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    const p = getDhakaParts(date);
    return `${toBanglaDigits(p.day)} ${BANGLA_MONTHS_SHORT[p.month]} ${toBanglaDigits(p.year)}`;
  } catch {
    return dateStr;
  }
};

export const formatBDShortDate = (dateStr: string): string => {
  if (!dateStr) return "—";
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    const p = getDhakaParts(date);
    return `${toBanglaDigits(p.day)} ${BANGLA_MONTHS_SHORT[p.month]} ${toBanglaDigits(p.year)}`;
  } catch {
    return dateStr;
  }
};
