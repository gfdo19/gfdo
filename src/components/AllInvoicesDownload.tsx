import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PaymentRecord } from "@/lib/types";

interface AllInvoicesDownloadProps {
  records: PaymentRecord[];
  orgName: string;
  samitiCode: string;
  memberName?: string;
}

const toBanglaNum = (n: number) => n.toLocaleString("bn-BD");

const AllInvoicesDownload = ({ records, orgName, samitiCode, memberName }: AllInvoicesDownloadProps) => {
  if (!records || records.length === 0) return null;

  const handleDownloadAll = () => {
    // Sort by receipt number descending (numeric)
    const sorted = [...records].sort((a, b) => {
      const na = parseInt(String(a.receiptNumber || "0").replace(/[^\d]/g, "")) || 0;
      const nb = parseInt(String(b.receiptNumber || "0").replace(/[^\d]/g, "")) || 0;
      return nb - na;
    });

    const grandTotal = sorted.reduce((s, r) => s + Number(r.grandTotal || 0), 0);

    const tableRows = sorted.map((record, idx) => {
      const specialAmounts: Record<string, number> =
        typeof record.specialAmounts === "string"
          ? (() => { try { return JSON.parse(record.specialAmounts); } catch { return {}; } })()
          : (record.specialAmounts || {});

      const details: string[] = [];
      if (Number(record.monthlyAmount || 0) > 0) {
        details.push(`মাসিক: ${record.monthFrom || ""} → ${record.monthTo || ""} (${record.monthCount || 0} মাস)`);
      }
      if (Number(record.annualAmount || 0) > 0) {
        details.push(`বাৎসরিক: ৳${toBanglaNum(Number(record.annualAmount))}`);
      }
      Object.entries(specialAmounts).forEach(([title, amt]) => {
        details.push(`${title}: ৳${toBanglaNum(Number(amt || 0))}`);
      });

      return `
        <tr class="${idx % 2 === 0 ? 'even' : 'odd'}">
          <td class="center">${record.receiptNumber || "—"}</td>
          <td>${record.paidDate || "—"}</td>
          <td class="details">${details.join('<br/>') || "—"}</td>
          <td class="right">৳${toBanglaNum(Number(record.grandTotal || 0))}</td>
          <td>${record.receiver || "—"}</td>
        </tr>
      `;
    }).join("");

    const printWindow = window.open("", "_blank", "width=800,height=600");
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="bn">
      <head>
        <meta charset="UTF-8" />
        <title>সকল ইনভয়েস — ${orgName || "সমিতি"}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Segoe UI', Tahoma, sans-serif; color: #1a1a1a; font-size: 12px; padding: 20px; }
          .header { text-align: center; border-bottom: 2px solid #2563eb; padding-bottom: 10px; margin-bottom: 6px; }
          .header h1 { font-size: 17px; color: #2563eb; margin-bottom: 2px; }
          .header p { font-size: 11px; color: #666; }
          .meta-row { display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 11px; color: #64748b; }
          table { width: 100%; border-collapse: collapse; }
          th { background: #2563eb; color: white; padding: 7px 8px; font-size: 11px; text-align: left; white-space: nowrap; }
          th.center, td.center { text-align: center; }
          th.right, td.right { text-align: right; }
          td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; font-size: 11px; vertical-align: top; }
          tr.even { background: #ffffff; }
          tr.odd { background: #f8fafc; }
          td.details { font-size: 10px; color: #475569; line-height: 1.5; }
          .total-row td { font-weight: 700; border-top: 2px solid #2563eb; font-size: 13px; background: #eff6ff; }
          .footer { text-align: center; margin-top: 14px; padding-top: 10px; border-top: 1px dashed #cbd5e1; font-size: 10px; color: #94a3b8; }
          @media print { body { padding: 12px; } }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${orgName || "সমিতি"}</h1>
          <p>সকল পেমেন্ট ইনভয়েস</p>
        </div>
        <div class="meta-row">
          <span>সদস্য: <strong>${memberName || "—"}</strong></span>
          <span>মোট রিসিট: <strong>${sorted.length}</strong></span>
          <span>সমিতি কোড: <strong>${samitiCode || "—"}</strong></span>
        </div>
        <table>
          <thead>
            <tr>
              <th class="center">রিসিট নং</th>
              <th>তারিখ</th>
              <th>বিবরণ</th>
              <th class="right">পরিমাণ</th>
              <th>গ্রহীতা</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
            <tr class="total-row">
              <td colspan="3" class="right">সর্বমোট জমা</td>
              <td class="right">৳${toBanglaNum(grandTotal)}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
        <div class="footer">
          এটি একটি কম্পিউটার জেনারেটেড ইনভয়েস
        </div>
      </body>
      </html>
    `);
    printWindow.document.close();
    setTimeout(() => { printWindow.print(); }, 300);
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleDownloadAll}
      className="gap-1.5"
    >
      <Download className="h-3.5 w-3.5" />
      সকল ইনভয়েস ({records.length})
    </Button>
  );
};

export default AllInvoicesDownload;
