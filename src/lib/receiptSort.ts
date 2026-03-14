/**
 * Sort records by receipt number (numeric descending), then by date descending as tiebreaker.
 * Bangla digits are auto-converted to English for correct numeric sorting.
 */
export function parseReceiptNumber(value: unknown): number {
  const normalized = String(value ?? "")
    .replace(/[০-৯]/g, (d) => "0123456789"["০১২৩৪৫৬৭৮৯".indexOf(d)])
    .trim();
  const match = normalized.match(/\d+/);
  return match ? parseInt(match[0], 10) : Number.MAX_SAFE_INTEGER;
}

export function sortByReceiptNumber<T extends { receiptNumber?: string; paidDate?: string; createdAt?: string }>(
  list: T[],
  order: "asc" | "desc" = "desc"
): T[] {
  return [...list].sort((a, b) => {
    const rA = parseReceiptNumber(a.receiptNumber);
    const rB = parseReceiptNumber(b.receiptNumber);
    if (rA !== rB) return order === "desc" ? rB - rA : rA - rB;
    // tiebreaker: date descending
    return String(b.paidDate || b.createdAt || "").localeCompare(String(a.paidDate || a.createdAt || ""));
  });
}
