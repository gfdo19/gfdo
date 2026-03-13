// Date formatting utilities for Bangladesh timezone (UTC+6)

const BANGLA_MONTHS_SHORT = ["জানু", "ফেব", "মার্চ", "এপ্রি", "মে", "জুন", "জুলা", "আগ", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];
const BANGLA_MONTHS_LONG = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

const toBanglaDigits = (n: number | string): string =>
  String(n).replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

const extractISODateParts = (value: string): { day: number; month: number; year: number } | null => {
  const m = String(value || "").match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;

  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);

  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;

  return { day, month, year };
};

/** Get date parts adjusted to Asia/Dhaka (UTC+6) */
const getDhakaParts = (date: Date) => {
  const utc = date.getTime() + date.getTimezoneOffset() * 60000;
  const dhaka = new Date(utc + 6 * 3600000);
  return { day: dhaka.getDate(), month: dhaka.getMonth(), year: dhaka.getFullYear() };
};

const getDateParts = (dateStr: string): { day: number; month: number; year: number } | null => {
  const isoParts = extractISODateParts(dateStr);
  if (isoParts) return isoParts; // টাইম অংশ থাকলেও শুধুমাত্র তারিখ নেবে

  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return null;
  return getDhakaParts(date);
};

export const formatBDDate = (dateStr: string): string => {
  if (!dateStr) return "—";
  try {
    const p = getDateParts(dateStr);
    if (!p) return dateStr;
    return `${toBanglaDigits(p.day)} ${BANGLA_MONTHS_LONG[p.month]} ${toBanglaDigits(p.year)}`;
  } catch {
    return dateStr;
  }
};

export const formatBDDateTime = (dateStr: string): string => {
  if (!dateStr) return "—";
  try {
    const p = getDateParts(dateStr);
    if (!p) return dateStr;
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
