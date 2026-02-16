import { useRef } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PaymentRecord } from "@/lib/types";

interface InvoiceDownloadProps {
  record: PaymentRecord;
  orgName: string;
  samitiCode: string;
  memberName?: string;
}

const InvoiceDownload = ({ record, orgName, samitiCode, memberName }: InvoiceDownloadProps) => {
  const invoiceRef = useRef<HTMLDivElement>(null);

  const specialAmounts: Record<string, number> =
    typeof record.specialAmounts === "string"
      ? (() => { try { return JSON.parse(record.specialAmounts); } catch { return {}; } })()
      : (record.specialAmounts || {});

  const handleDownload = () => {
    const content = invoiceRef.current;
    if (!content) return;

    const printWindow = window.open("", "_blank", "width=420,height=600");
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="bn">
      <head>
        <meta charset="UTF-8" />
        <title>ইনভয়েস #${record.receiptNumber || "—"}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Segoe UI', Tahoma, sans-serif; padding: 24px; color: #1a1a1a; font-size: 13px; }
          .header { text-align: center; border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 16px; }
          .header h1 { font-size: 18px; color: #2563eb; margin-bottom: 2px; }
          .header p { font-size: 11px; color: #666; }
          .meta { display: flex; justify-content: space-between; margin-bottom: 14px; font-size: 12px; }
          .meta-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px; }
          .meta-box label { font-size: 10px; color: #94a3b8; display: block; }
          .meta-box span { font-weight: 600; }
          table { width: 100%; border-collapse: collapse; margin: 12px 0; }
          th { background: #2563eb; color: white; text-align: left; padding: 6px 10px; font-size: 11px; }
          td { padding: 6px 10px; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
          .total-row td { font-weight: 700; border-top: 2px solid #2563eb; font-size: 14px; }
          .footer { text-align: center; margin-top: 20px; padding-top: 12px; border-top: 1px dashed #cbd5e1; font-size: 10px; color: #94a3b8; }
          @media print { body { padding: 16px; } }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${orgName || "সমিতি"}</h1>
          <p>পেমেন্ট ইনভয়েস</p>
        </div>
        <div class="meta">
          <div class="meta-box">
            <label>রিসিপ্ট নং</label>
            <span>#${record.receiptNumber || "—"}</span>
          </div>
          <div class="meta-box">
            <label>তারিখ</label>
            <span>${record.paidDate || "—"}</span>
          </div>
          <div class="meta-box">
            <label>সদস্য</label>
            <span>${memberName || record.memberName || "—"}</span>
          </div>
        </div>
        <table>
          <thead>
            <tr><th>বিবরণ</th><th style="text-align:right">পরিমাণ</th></tr>
          </thead>
          <tbody>
            ${Number(record.monthlyAmount || 0) > 0 ? `
              <tr>
                <td>মাসিক চাঁদা (${record.monthFrom || ""} → ${record.monthTo || ""}, ${record.monthCount || 0} মাস × ৳${Number(record.perMonthAmount || 0).toLocaleString("bn-BD")})</td>
                <td style="text-align:right">৳${Number(record.monthlyAmount).toLocaleString("bn-BD")}</td>
              </tr>
            ` : ""}
            ${Number(record.annualAmount || 0) > 0 ? `
              <tr>
                <td>বাৎসরিক এককালীন চাঁদা</td>
                <td style="text-align:right">৳${Number(record.annualAmount).toLocaleString("bn-BD")}</td>
              </tr>
            ` : ""}
            ${Object.entries(specialAmounts).map(([title, amt]) => `
              <tr>
                <td>${title}</td>
                <td style="text-align:right">৳${Number(amt || 0).toLocaleString("bn-BD")}</td>
              </tr>
            `).join("")}
            <tr class="total-row">
              <td>সর্বমোট জমা</td>
              <td style="text-align:right">৳${Number(record.grandTotal || 0).toLocaleString("bn-BD")}</td>
            </tr>
          </tbody>
        </table>
        <p style="font-size:11px;color:#64748b;margin-top:6px;">গ্রহীতা: ${record.receiver || "—"}</p>
        <div class="footer">
          সমিতি কোড: ${samitiCode || "—"} | এটি একটি কম্পিউটার জেনারেটেড ইনভয়েস
        </div>
      </body>
      </html>
    `);
    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
    }, 300);
  };

  return (
    <>
      <button
        onClick={handleDownload}
        className="text-[11px] text-primary hover:underline flex items-center gap-1"
        title="ইনভয়েস ডাউনলোড"
      >
        <Download className="h-3 w-3" /> ইনভয়েস
      </button>
      {/* Hidden ref for potential future use */}
      <div ref={invoiceRef} className="hidden" />
    </>
  );
};

export default InvoiceDownload;
