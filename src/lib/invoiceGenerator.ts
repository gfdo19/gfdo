import type { PaymentRecord, Member, Expense, Investment, WithdrawalRecord } from "./types";
import { formatBDShortDate } from "./dateUtils";

// --- CSS ---
const baseCss = `
  @import url('https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@300;400;500;600;700&display=swap');
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Hind Siliguri', sans-serif; padding: 20px; color: #1a1a1a; font-size: 12px; }
  .header { text-align: center; border-bottom: 2px solid #047857; padding-bottom: 10px; margin-bottom: 14px; }
  .header h1 { font-size: 18px; color: #047857; margin-bottom: 2px; }
  .header p { font-size: 11px; color: #666; }
  .sub-header { font-size: 14px; font-weight: 600; color: #1e40af; margin: 12px 0 6px; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0 16px; }
  th { background: #047857; color: white; text-align: left; padding: 5px 8px; font-size: 10px; white-space: nowrap; }
  td { padding: 5px 8px; border-bottom: 1px solid #e2e8f0; font-size: 11px; }
  tr:nth-child(even) { background: #f8fafc; }
  .total-row td { font-weight: 700; border-top: 2px solid #047857; background: #ecfdf5; }
  .summary-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 10px 0; }
  .summary-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; }
  .summary-card label { font-size: 10px; color: #64748b; display: block; }
  .summary-card .val { font-size: 16px; font-weight: 700; color: #1e293b; }
  .footer { text-align: center; margin-top: 16px; padding-top: 10px; border-top: 1px dashed #cbd5e1; font-size: 9px; color: #94a3b8; }

  /* Box-style section cards */
  .section-box { border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 16px; overflow: hidden; }
  .section-box .section-title { padding: 10px 14px; font-size: 14px; font-weight: 700; color: #fff; display: flex; align-items: center; gap: 6px; }
  .section-box .section-title.income { background: linear-gradient(135deg, #047857, #059669); }
  .section-box .section-title.expense { background: linear-gradient(135deg, #dc2626, #ef4444); }
  .section-box .section-title.summary { background: linear-gradient(135deg, #1e40af, #3b82f6); }
  .section-box table { margin: 0; }
  .section-box th { background: #f1f5f9; color: #334155; }
  .section-box .total-row td { border-top: 2px solid #cbd5e1; }
  .section-box.income-box .total-row td { background: #ecfdf5; color: #047857; }
  .section-box.expense-box .total-row td { background: #fef2f2; color: #dc2626; }
  .section-box.summary-box .total-row td { background: #eff6ff; color: #1e40af; }
  .highlight-row td { background: #fefce8; font-weight: 600; }
  @media print { body { padding: 12px; } @page { size: A4; margin: 12mm; } }
`;

const fmt = (n: number) => `৳${Number(n || 0).toLocaleString("bn-BD")}`;
const today = () => new Date().toLocaleDateString("bn-BD", { year: "numeric", month: "long", day: "numeric" });

const wrap = (title: string, orgName: string, samitiCode: string, body: string) => `
<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><title>${title}</title><style>${baseCss}</style></head><body>
<div class="header"><h1>${orgName || "সমিতি"}</h1><p>${title} • ${today()}</p></div>
${body}
<div class="footer">সমিতি কোড: ${samitiCode || "—"} | এটি একটি কম্পিউটার জেনারেটেড রিপোর্ট</div>
</body></html>`;

// 1. Finance Summary
export function generateFinanceSummaryHTML(
  data: {
    monthlyIncome: number; annualIncome: number; specialIncome: number;
    investmentProfit: number; addFeeIncome: number;
    totalExpenseAmount: number; investmentLoss: number; activeInvestmentOutstanding: number;
    totalWithdrawals: number;
    bankBalance: number; cashInHand: number;
  },
  orgName: string, samitiCode: string
) {
  const totalIncome = data.monthlyIncome + data.annualIncome + data.specialIncome + data.investmentProfit + data.addFeeIncome;
  const totalExpense = data.totalExpenseAmount + data.investmentLoss + data.activeInvestmentOutstanding + data.totalWithdrawals;
  const balance = totalIncome - totalExpense;

  const body = `
    <div class="section-box income-box">
      <div class="section-title income">📥 আয়ের উৎস</div>
      <table>
        <thead><tr><th>খাত</th><th style="text-align:right">পরিমাণ</th></tr></thead>
        <tbody>
          <tr><td>মাসিক চাঁদা থেকে আয়</td><td style="text-align:right">${fmt(data.monthlyIncome)}</td></tr>
          <tr><td>বাৎসরিক এককালীন চাঁদা থেকে আয়</td><td style="text-align:right">${fmt(data.annualIncome)}</td></tr>
          <tr><td>বিশেষ চাঁদা থেকে আয়</td><td style="text-align:right">${fmt(data.specialIncome)}</td></tr>
          <tr><td>বিনিয়োগ থেকে লাভ</td><td style="text-align:right">${fmt(data.investmentProfit)}</td></tr>
          <tr><td>সদস্য অ্যাড ফি</td><td style="text-align:right">${fmt(data.addFeeIncome)}</td></tr>
          <tr class="total-row"><td><b>সর্বমোট আয়</b></td><td style="text-align:right"><b>${fmt(totalIncome)}</b></td></tr>
        </tbody>
      </table>
    </div>

    <div class="section-box expense-box">
      <div class="section-title expense">📤 ব্যয়ের খাত</div>
      <table>
        <thead><tr><th>খাত</th><th style="text-align:right">পরিমাণ</th></tr></thead>
        <tbody>
          <tr><td>মোট খরচ (Expenses)</td><td style="text-align:right">${fmt(data.totalExpenseAmount)}</td></tr>
          <tr><td>বিনিয়োগে ক্ষতি (Investment Loss)</td><td style="text-align:right">${fmt(data.investmentLoss)}</td></tr>
          <tr><td>চলমান বিনিয়োগে আটকে থাকা অর্থ</td><td style="text-align:right">${fmt(data.activeInvestmentOutstanding)}</td></tr>
          <tr><td>সদস্য উত্তোলন</td><td style="text-align:right">${fmt(data.totalWithdrawals)}</td></tr>
          <tr class="total-row"><td><b>সর্বমোট ব্যয়/বরাদ্দ</b></td><td style="text-align:right"><b>${fmt(totalExpense)}</b></td></tr>
        </tbody>
      </table>
    </div>

    <div class="section-box summary-box">
      <div class="section-title summary">📊 মোট হিসাব</div>
      <table>
        <thead><tr><th>বিবরণ</th><th style="text-align:right">পরিমাণ</th></tr></thead>
        <tbody>
          <tr><td>সর্বমোট আয়</td><td style="text-align:right">${fmt(totalIncome)}</td></tr>
          <tr><td>সর্বমোট ব্যয়/বরাদ্দ</td><td style="text-align:right">${fmt(totalExpense)}</td></tr>
          <tr class="total-row highlight-row"><td><b>অবশিষ্ট ব্যালেন্স</b></td><td style="text-align:right"><b>${fmt(balance)}</b></td></tr>
          <tr><td>ব্যাংকে আছে</td><td style="text-align:right">${fmt(data.bankBalance)}</td></tr>
          <tr><td>অ্যাডমিনদের হাতে আছে</td><td style="text-align:right">${fmt(data.cashInHand)}</td></tr>
        </tbody>
      </table>
    </div>`;
  return wrap("সমিতির মোট হিসাব", orgName, samitiCode, body);
}

// 2. Receipt List
export function generateReceiptListHTML(records: PaymentRecord[], orgName: string, samitiCode: string, members?: Member[]) {
  // Aggregate records by receipt number
  const receiptMap = new Map<string, { receiptNumber: string; paidDate: string; memberId: string; memberName: string; monthlyAmount: number; annualAmount: number; specialTotal: number; addFee: number; grandTotal: number }>();

  for (const r of records) {
    const key = String(r.receiptNumber || "—");
    const sp = typeof r.specialAmounts === "string" ? (() => { try { return JSON.parse(r.specialAmounts); } catch { return {}; } })() : (r.specialAmounts || {});
    const specialTotal: number = Object.values(sp).reduce<number>((s, v) => s + Number(v || 0), 0);

    if (receiptMap.has(key)) {
      const existing = receiptMap.get(key)!;
      existing.monthlyAmount += Number(r.monthlyAmount || 0);
      existing.annualAmount += Number(r.annualAmount || 0);
      existing.specialTotal += specialTotal;
      existing.grandTotal += Number(r.grandTotal || 0);
    } else {
      receiptMap.set(key, {
        receiptNumber: key,
        paidDate: formatBDShortDate(r.paidDate || ""),
        memberId: String(r.memberId || "—"),
        memberName: r.memberName || "—",
        monthlyAmount: Number(r.monthlyAmount || 0),
        annualAmount: Number(r.annualAmount || 0),
        specialTotal,
        addFee: 0,
        grandTotal: Number(r.grandTotal || 0),
      });
    }
  }

  // Add member add fees (registration fees) into receipt map — deduplicate by member ID
  if (members) {
    const processedMemberIds = new Set<string>();
    for (const m of members) {
      const memberId = String(m.id || m.memberId || "");
      if (processedMemberIds.has(memberId)) continue;
      processedMemberIds.add(memberId);
      const fee = Number(m.addFee || 0);
      if (fee <= 0) continue;
      const key = String(m.addFeeReceipt || "—");
      if (receiptMap.has(key)) {
        const existing = receiptMap.get(key)!;
        existing.addFee += fee;
        existing.grandTotal += fee;
      } else {
        receiptMap.set(key, {
          receiptNumber: key,
          paidDate: "—",
          memberId: String(m.memberId || m.id || "—"),
          memberName: m.name || "—",
          monthlyAmount: 0,
          annualAmount: 0,
          specialTotal: 0,
          addFee: fee,
          grandTotal: fee,
        });
      }
    }
  }

  // Sort numerically by receipt number
  const aggregated = [...receiptMap.values()].sort((a, b) => {
    const numA = parseInt(a.receiptNumber, 10);
    const numB = parseInt(b.receiptNumber, 10);
    if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
    if (!isNaN(numA)) return -1;
    if (!isNaN(numB)) return 1;
    return a.receiptNumber.localeCompare(b.receiptNumber);
  });

  const rows = aggregated.map(r => `<tr>
      <td>${r.receiptNumber}</td>
      <td>${r.paidDate}</td>
      <td>${r.memberId}</td>
      <td>${r.memberName}</td>
      <td style="text-align:right">${fmt(r.monthlyAmount)}</td>
      <td style="text-align:right">${fmt(r.annualAmount)}</td>
      <td style="text-align:right">${fmt(r.specialTotal)}</td>
      <td style="text-align:right">${fmt(r.addFee)}</td>
      <td style="text-align:right"><b>${fmt(r.grandTotal)}</b></td>
    </tr>`).join("");

  const grandTotal = aggregated.reduce((s, r) => s + r.grandTotal, 0);
  const body = `
    <table>
      <thead><tr><th>রিসিপ্ট নম্বর</th><th>তারিখ</th><th>সদস্য কোড</th><th>নাম</th><th style="text-align:right">মাসিক জমা</th><th style="text-align:right">এককালীন জমা</th><th style="text-align:right">বিশেষ জমা</th><th style="text-align:right">অ্যাড ফি</th><th style="text-align:right">মোট</th></tr></thead>
      <tbody>${rows}
        <tr class="total-row"><td colspan="8">সর্বমোট জমা</td><td style="text-align:right">${fmt(grandTotal)}</td></tr>
      </tbody>
    </table>
    <p style="font-size:10px;color:#64748b;">মোট রিসিপ্ট: ${aggregated.length} টি</p>`;
  return wrap("রিসিপ্ট তালিকা", orgName, samitiCode, body);
}

// 3. Bank Statement
export function generateBankStatementHTML(
  transactions: Array<{ id: string; type: string; amount: number; date: string; description: string; bankName: string; recordedBy: string; status?: string }>,
  orgName: string, samitiCode: string
) {
  const rows = transactions.map(t => `<tr>
    <td>${t.date || "—"}</td>
    <td>${t.type === "deposit" ? "জমা" : "উত্তোলন"}</td>
    <td style="text-align:right">${fmt(t.amount)}</td>
    <td>${t.bankName || "—"}</td>
    <td>${t.description || "—"}</td>
    <td>${t.recordedBy || "—"}</td>
    <td>${t.status === "approved" ? "✅" : t.status === "pending" ? "⏳" : "—"}</td>
  </tr>`).join("");

  const totalDeposit = transactions.filter(t => t.type === "deposit").reduce((s, t) => s + Number(t.amount || 0), 0);
  const totalWithdraw = transactions.filter(t => t.type !== "deposit").reduce((s, t) => s + Number(t.amount || 0), 0);

  const body = `
    <table>
      <thead><tr><th>তারিখ</th><th>ধরন</th><th style="text-align:right">পরিমাণ</th><th>ব্যাংক</th><th>বিবরণ</th><th>রেকর্ডকারী</th><th>স্ট্যাটাস</th></tr></thead>
      <tbody>${rows}
        <tr class="total-row"><td colspan="2">মোট জমা</td><td style="text-align:right">${fmt(totalDeposit)}</td><td colspan="4"></td></tr>
        <tr class="total-row"><td colspan="2">মোট উত্তোলন</td><td style="text-align:right">${fmt(totalWithdraw)}</td><td colspan="4"></td></tr>
        <tr class="total-row"><td colspan="2">নিট ব্যালেন্স</td><td style="text-align:right">${fmt(totalDeposit - totalWithdraw)}</td><td colspan="4"></td></tr>
      </tbody>
    </table>`;
  return wrap("ব্যাংক স্টেটমেন্ট", orgName, samitiCode, body);
}

// 4. Expense List
export function generateExpenseListHTML(expenses: Expense[], orgName: string, samitiCode: string) {
  const rows = expenses.map(e => `<tr>
    <td>${e.date || "—"}</td>
    <td>${e.description || "—"}</td>
    <td>${e.category || "—"}</td>
    <td style="text-align:right">${fmt(e.amount)}</td>
    <td>${e.approvedBy || "—"}</td>
  </tr>`).join("");
  const total = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const body = `
    <table>
      <thead><tr><th>তারিখ</th><th>বিবরণ</th><th>ক্যাটাগরি</th><th style="text-align:right">পরিমাণ</th><th>অনুমোদনকারী</th></tr></thead>
      <tbody>${rows}
        <tr class="total-row"><td colspan="3">মোট খরচ</td><td style="text-align:right">${fmt(total)}</td><td></td></tr>
      </tbody>
    </table>`;
  return wrap("খরচের তালিকা", orgName, samitiCode, body);
}

// 5. Investment List
export function generateInvestmentListHTML(investments: Investment[], orgName: string, samitiCode: string) {
  const rows = investments.map(inv => `<tr>
    <td>${inv.description || "—"}</td>
    <td>${inv.type || "—"}</td>
    <td>${inv.recipientName || "—"}</td>
    <td style="text-align:right">${fmt(inv.amount)}</td>
    <td style="text-align:right">${fmt(inv.totalPaid || 0)}</td>
    <td style="text-align:right">${fmt(inv.profitAmount || 0)}</td>
    <td style="text-align:right">${fmt(inv.lossAmount || 0)}</td>
    <td>${inv.status === "active" ? "চলমান" : inv.status === "completed" ? "সম্পন্ন" : "বাতিল"}</td>
  </tr>`).join("");
  const totalInvested = investments.reduce((s, i) => s + Number(i.amount || 0), 0);
  const totalCollected = investments.reduce((s, i) => s + Number(i.totalPaid || 0), 0);
  const body = `
    <table>
      <thead><tr><th>বিবরণ</th><th>ধরন</th><th>গ্রহীতা</th><th style="text-align:right">পরিমাণ</th><th style="text-align:right">আদায়</th><th style="text-align:right">লাভ</th><th style="text-align:right">ক্ষতি</th><th>অবস্থা</th></tr></thead>
      <tbody>${rows}
        <tr class="total-row"><td colspan="3">সর্বমোট</td><td style="text-align:right">${fmt(totalInvested)}</td><td style="text-align:right">${fmt(totalCollected)}</td><td colspan="3"></td></tr>
      </tbody>
    </table>`;
  return wrap("বিনিয়োগ তালিকা", orgName, samitiCode, body);
}

// 6. Member List
export function generateMemberListHTML(members: Member[], orgName: string, samitiCode: string) {
  const rows = members.map(m => `<tr>
    <td>${m.memberId || "—"}</td>
    <td>${m.name}</td>
    <td>${m.phone || "—"}</td>
    <td>${m.group || "—"}</td>
    <td>${m.designation || "সাধারণ সদস্য"}</td>
    <td>${m.shares || 1}</td>
    <td>${m.active !== false ? "✅" : "❌"}</td>
  </tr>`).join("");
  const body = `
    <table>
      <thead><tr><th>সদস্য কোড</th><th>নাম</th><th>ফোন</th><th>দল</th><th>পদবি</th><th>শেয়ার</th><th>সক্রিয়</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p style="font-size:10px;color:#64748b;">মোট সদস্য: ${members.length} জন</p>`;
  return wrap("সদস্যদের তালিকা", orgName, samitiCode, body);
}

// 7. Member personal summary
export function generateMemberSummaryHTML(
  member: Member,
  records: PaymentRecord[],
  summary: { totalMonthly: number; paidMonthly: number; totalAnnual: number; totalSpecial: number; grandTotal: number },
  orgName: string, samitiCode: string
) {
  const dueTotal = summary.grandTotal;
  const paid = records.reduce((s, r) => s + Number(r.grandTotal || 0), 0);

  const receiptRows = records.map(r => {
    const sp = typeof r.specialAmounts === "string" ? (() => { try { return JSON.parse(r.specialAmounts); } catch { return {}; } })() : (r.specialAmounts || {});
    const specialTotal: number = Object.values(sp).reduce<number>((s, v) => s + Number(v || 0), 0);
    return `<tr>
      <td>${r.receiptNumber || "—"}</td>
      <td>${formatBDShortDate(r.paidDate || "")}</td>
      <td style="text-align:right">${fmt(r.monthlyAmount)}</td>
      <td style="text-align:right">${fmt(r.annualAmount)}</td>
      <td style="text-align:right">${fmt(specialTotal)}</td>
      <td style="text-align:right"><b>${fmt(r.grandTotal)}</b></td>
    </tr>`;
  }).join("");

  const body = `
    <div class="summary-grid">
      <div class="summary-card"><label>সদস্যের নাম</label><div class="val" style="font-size:14px">${member.name}</div></div>
      <div class="summary-card"><label>সদস্য কোড</label><div class="val" style="font-size:14px">${member.memberId || "—"}</div></div>
      <div class="summary-card"><label>মোট বকেয়া</label><div class="val">${fmt(dueTotal)}</div></div>
      <div class="summary-card"><label>মোট জমা</label><div class="val">${fmt(paid)}</div></div>
      <div class="summary-card"><label>অবশিষ্ট বকেয়া</label><div class="val">${fmt(Math.max(0, dueTotal - paid))}</div></div>
      <div class="summary-card"><label>দল</label><div class="val" style="font-size:14px">${member.group || "—"}</div></div>
    </div>
    ${records.length > 0 ? `
    <p class="sub-header">পেমেন্ট রেকর্ড</p>
    <table>
      <thead><tr><th>রিসিপ্ট</th><th>তারিখ</th><th style="text-align:right">মাসিক</th><th style="text-align:right">এককালীন</th><th style="text-align:right">বিশেষ</th><th style="text-align:right">মোট</th></tr></thead>
      <tbody>${receiptRows}
        <tr class="total-row"><td colspan="5">সর্বমোট জমা</td><td style="text-align:right">${fmt(paid)}</td></tr>
      </tbody>
    </table>` : "<p>কোনো পেমেন্ট রেকর্ড নেই</p>"}`;
  return wrap(`সদস্য সামারি — ${member.name}`, orgName, samitiCode, body);
}

// 8. Withdrawal List
export function generateWithdrawalListHTML(
  withdrawals: WithdrawalRecord[],
  memberMap: Map<string, Member>,
  title: string,
  orgName: string,
  samitiCode: string
) {
  const rows = [...withdrawals]
    .sort((a, b) => (b.date || b.createdAt || "").localeCompare(a.date || a.createdAt || ""))
    .map(w => {
      const member = memberMap.get(w.memberId);
      return `<tr>
        <td>${member?.memberId || "—"}</td>
        <td>${member?.name || "—"}</td>
        <td>${w.date || "—"}</td>
        <td style="text-align:right">${fmt(w.amount)}</td>
        <td style="text-align:right">${fmt(w.totalDeposited)}</td>
        <td>${w.adminName || "—"}</td>
        <td>${w.note || "—"}</td>
      </tr>`;
    }).join("");

  const totalWithdrawn = withdrawals.reduce((s, w) => s + Number(w.amount || 0), 0);
  const body = `
    <table>
      <thead><tr><th>সদস্য কোড</th><th>নাম</th><th>তারিখ</th><th style="text-align:right">উত্তোলন</th><th style="text-align:right">মোট জমা</th><th>অ্যাডমিন</th><th>নোট</th></tr></thead>
      <tbody>${rows}
        <tr class="total-row"><td colspan="3">সর্বমোট উত্তোলন</td><td style="text-align:right">${fmt(totalWithdrawn)}</td><td colspan="3"></td></tr>
      </tbody>
    </table>
    <p style="font-size:10px;color:#64748b;">মোট রেকর্ড: ${withdrawals.length} টি</p>`;
  return wrap(title, orgName, samitiCode, body);
}

// Print utility
export function printHTML(html: string) {
  const w = window.open("", "_blank", "width=800,height=600");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  setTimeout(() => w.print(), 350);
}
