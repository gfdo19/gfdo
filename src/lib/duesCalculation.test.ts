import { describe, it, expect } from "vitest";
import { monthLabelToNumeric, getMonthlyRateForMonth, calculateTotalMonthlyDue, BANGLA_MONTHS_FULL } from "./duesCalculation";
import type { MonthlyRate } from "./types";

describe("monthLabelToNumeric", () => {
  it("should convert জানুয়ারি 2024 correctly", () => {
    expect(monthLabelToNumeric("জানুয়ারি 2024")).toBe(2024 * 12 + 0);
  });

  it("should convert ডিসেম্বর 2025 correctly", () => {
    expect(monthLabelToNumeric("ডিসেম্বর 2025")).toBe(2025 * 12 + 11);
  });

  it("should convert অক্টোবর 2019 correctly", () => {
    expect(monthLabelToNumeric("অক্টোবর 2019")).toBe(2019 * 12 + 9);
  });

  it("should return 0 for empty or invalid string", () => {
    expect(monthLabelToNumeric("")).toBe(0);
    expect(monthLabelToNumeric("invalid")).toBe(0);
  });
});

describe("getMonthlyRateForMonth", () => {
  const rates: MonthlyRate[] = [
    { fromMonth: "অক্টোবর 2019", toMonth: "জুন 2022", amount: 100 },
    { fromMonth: "জুলাই 2022", toMonth: "জুন 2025", amount: 200 },
    { fromMonth: "জুলাই 2025", toMonth: "", amount: 300 },
  ];

  it("should return 100 for months in first range", () => {
    expect(getMonthlyRateForMonth("অক্টোবর 2019", rates)).toBe(100);
    expect(getMonthlyRateForMonth("জানুয়ারি 2021", rates)).toBe(100);
    expect(getMonthlyRateForMonth("জুন 2022", rates)).toBe(100);
  });

  it("should return 200 for months in second range", () => {
    expect(getMonthlyRateForMonth("জুলাই 2022", rates)).toBe(200);
    expect(getMonthlyRateForMonth("জানুয়ারি 2024", rates)).toBe(200);
    expect(getMonthlyRateForMonth("জুন 2025", rates)).toBe(200);
  });

  it("should return 300 for months in open-ended third range", () => {
    expect(getMonthlyRateForMonth("জুলাই 2025", rates)).toBe(300);
    expect(getMonthlyRateForMonth("জানুয়ারি 2026", rates)).toBe(300);
    expect(getMonthlyRateForMonth("ডিসেম্বর 2030", rates)).toBe(300);
  });

  it("should return 0 for empty rates", () => {
    expect(getMonthlyRateForMonth("জানুয়ারি 2024", [])).toBe(0);
    expect(getMonthlyRateForMonth("জানুয়ারি 2024", undefined)).toBe(0);
  });

  it("should return last rate as fallback for months before first range", () => {
    // Month before any range - falls through all checks, returns last rate
    expect(getMonthlyRateForMonth("সেপ্টেম্বর 2019", rates)).toBe(300);
  });
});

describe("calculateTotalMonthlyDue", () => {
  const rates: MonthlyRate[] = [
    { fromMonth: "জানুয়ারি 2024", toMonth: "জুন 2024", amount: 100 },
    { fromMonth: "জুলাই 2024", toMonth: "", amount: 200 },
  ];

  it("should calculate total from start date to now", () => {
    // Start from Jan 2024
    const startDate = new Date(2024, 0, 1);
    const total = calculateTotalMonthlyDue(startDate, rates);
    
    // Should be positive since we're past Jan 2024
    expect(total).toBeGreaterThan(0);
    
    // Jan-Jun 2024 = 6 * 100 = 600
    // Jul 2024 onwards = 200/month
    // At minimum (if now is past Jun 2024), should be >= 600
    const now = new Date();
    if (now >= new Date(2024, 6, 1)) {
      expect(total).toBeGreaterThanOrEqual(600);
    }
  });

  it("should return 0 for empty rates", () => {
    expect(calculateTotalMonthlyDue(new Date(2024, 0, 1), [])).toBe(0);
    expect(calculateTotalMonthlyDue(new Date(2024, 0, 1), undefined)).toBe(0);
  });

  it("should handle future start date", () => {
    const futureDate = new Date(2030, 0, 1);
    const total = calculateTotalMonthlyDue(futureDate, rates);
    expect(total).toBe(0);
  });
});

describe("Cross-range monthly calculation (payment request scenario)", () => {
  const rates: MonthlyRate[] = [
    { fromMonth: "অক্টোবর 2019", toMonth: "জুন 2022", amount: 100 },
    { fromMonth: "জুলাই 2022", toMonth: "জুন 2025", amount: 200 },
    { fromMonth: "জুলাই 2025", toMonth: "", amount: 300 },
  ];

  it("should correctly sum across rate boundaries", () => {
    // Jun 2022 (100) + Jul 2022 (200) = 300
    const months = ["জুন 2022", "জুলাই 2022"];
    let total = 0;
    for (const m of months) {
      total += getMonthlyRateForMonth(m, rates);
    }
    expect(total).toBe(300);
  });

  it("should correctly sum within a single rate period", () => {
    // Jan-Mar 2024, all at 200
    const months = ["জানুয়ারি 2024", "ফেব্রুয়ারি 2024", "মার্চ 2024"];
    let total = 0;
    for (const m of months) {
      total += getMonthlyRateForMonth(m, rates);
    }
    expect(total).toBe(600);
  });

  it("should correctly sum across two rate boundaries", () => {
    // Jun 2025 (200) + Jul 2025 (300) + Aug 2025 (300) = 800
    const months = ["জুন 2025", "জুলাই 2025", "আগস্ট 2025"];
    let total = 0;
    for (const m of months) {
      total += getMonthlyRateForMonth(m, rates);
    }
    expect(total).toBe(800);
  });
});
