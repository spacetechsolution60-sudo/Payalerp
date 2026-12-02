import React from "react";
import { CheckCircle2, Printer, FileDown, Receipt, X } from "lucide-react";
import { OrderRow } from "../types";
import payalLogo from "../assets/payal-logo.png";

interface InvoiceModalProps {
  receipt: OrderRow;
  onClose: () => void;
}

function fmtMoney(n: number): string {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n || 0);
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ receipt, onClose }) => {
  const storeName = receipt.store?.name || "Payal Trends — Main Retail Store";
  const storeAddress = receipt.store?.address || "124 Commercial Street, Bengaluru 560001";
  const storePhone = receipt.store?.phone || "+91 80 4123 8900";
  const storeGstin = receipt.store?.gstin || "29AABCP1234F1Z5";
  const cgst = Math.round((receipt.taxAmount / 2) * 100) / 100;
  const sgst = Math.round((receipt.taxAmount / 2) * 100) / 100;
  const dateStr = new Date(receipt.orderedAt).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const printIsolated = (mode: "thermal" | "a4") => {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) return;

    const itemRowsThermal = receipt.items
      .map(
        (it) => `
        <tr>
          <td colspan="3" style="padding-top:4px;font-weight:600;">${it.title}</td>
        </tr>
        <tr>
          <td style="font-size:10px;color:#555;">${it.sku || ""} (${it.gstRate ?? 0}% GST)</td>
          <td style="text-align:center;">${it.quantity} × ${fmtMoney(it.unitPrice)}</td>
          <td style="text-align:right;font-weight:600;">₹${fmtMoney(it.totalPrice)}</td>
        </tr>`
      )
      .join("");

    const itemRowsA4 = receipt.items
      .map(
        (it, idx) => `
        <tr>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${idx + 1}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;">
            <div style="font-weight:600;">${it.title}</div>
            <div style="font-size:11px;color:#64748b;">SKU: ${it.sku || "N/A"}</div>
          </td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;">${it.quantity}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">₹${fmtMoney(it.unitPrice)}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;">${it.gstRate ?? 0}%</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">₹${fmtMoney(it.taxAmount ?? 0)}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600;">₹${fmtMoney(it.totalPrice)}</td>
        </tr>`
      )
      .join("");

    const html =
      mode === "thermal"
        ? `<!doctype html>
<html>
<head>
  <title>Receipt ${receipt.orderNumber}</title>
  <style>
    @page { size: 80mm auto; margin: 3mm; }
    body { font-family: 'Courier New', monospace; width: 74mm; margin: 0 auto; font-size: 11px; color: #111; }
    .center { text-align: center; }
    .dash { border-top: 1px dashed #444; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; }
    img { max-height: 36px; margin-bottom: 4px; }
  </style>
</head>
<body>
  <div class="center">
    <img src="${payalLogo}" alt="Payal Trends" />
    <div style="font-weight:700;font-size:13px;">PAYAL TRENDS</div>
    <div style="font-size:10px;">${storeAddress}</div>
    <div style="font-size:10px;">Ph: ${storePhone}</div>
    <div style="font-size:10px;font-weight:700;">GSTIN: ${storeGstin}</div>
  </div>
  <div class="dash"></div>
  <div style="display:flex;justify-content:space-between;font-size:10px;">
    <span>Inv: <b>${receipt.orderNumber}</b></span>
    <span>Mode: <b>${receipt.paymentMethod}</b></span>
  </div>
  <div style="font-size:10px;">Date: ${dateStr}</div>
  <div style="font-size:10px;">Cust: ${receipt.customer?.name || "Walk-in Customer"} ${receipt.customer?.phone ? `(${receipt.customer.phone})` : ""}</div>
  <div class="dash"></div>
  <table>${itemRowsThermal}</table>
  <div class="dash"></div>
  <table>
    <tr><td>Taxable Value</td><td style="text-align:right;">₹${fmtMoney(receipt.subtotal)}</td></tr>
    <tr><td>CGST</td><td style="text-align:right;">₹${fmtMoney(cgst)}</td></tr>
    <tr><td>SGST</td><td style="text-align:right;">₹${fmtMoney(sgst)}</td></tr>
    ${receipt.discountAmount > 0 ? `<tr><td>Discount</td><td style="text-align:right;">-₹${fmtMoney(receipt.discountAmount)}</td></tr>` : ""}
    <tr style="font-size:13px;font-weight:700;border-top:1px dashed #444;">
      <td style="padding-top:5px;">GRAND TOTAL</td>
      <td style="padding-top:5px;text-align:right;">₹${fmtMoney(receipt.totalAmount)}</td>
    </tr>
  </table>
  <div class="dash"></div>
  <div class="center" style="font-size:10px;margin-top:6px;">
    Thank you for shopping with Payal Trends!<br/>
    Exchange within 7 days with original tag &amp; bill.
  </div>
</body>
</html>`
        : `<!doctype html>
<html>
<head>
  <title>Tax Invoice ${receipt.orderNumber}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: 'Inter', Arial, sans-serif; color: #1e293b; font-size: 12px; margin: 0; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #5b122f; padding-bottom: 14px; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th { background: #5b122f; color: #fff; padding: 8px; text-align: left; font-size: 11px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <img src="${payalLogo}" alt="Payal Trends" style="height:48px;margin-bottom:6px;" />
      <div style="font-weight:700;font-size:15px;color:#5b122f;">PAYAL TRENDS (${storeName})</div>
      <div style="color:#475569;font-size:11px;">${storeAddress}</div>
      <div style="color:#475569;font-size:11px;">Phone: ${storePhone} • <b>GSTIN: ${storeGstin}</b></div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:18px;font-weight:700;color:#5b122f;">TAX INVOICE</div>
      <div style="margin-top:4px;">Invoice #: <b>${receipt.orderNumber}</b></div>
      <div>Date: ${dateStr}</div>
      <div>Payment: <b>${receipt.paymentMethod}</b></div>
    </div>
  </div>
  <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 14px;margin-bottom:12px;">
    <div style="font-size:10px;text-transform:uppercase;color:#64748b;font-weight:700;">Billed To</div>
    <div style="font-weight:700;font-size:13px;margin-top:2px;">${receipt.customer?.name || "Walk-in Customer"}</div>
    <div style="font-size:11px;color:#475569;">${receipt.customer?.phone || ""} ${receipt.customer?.email ? `• ${receipt.customer.email}` : ""}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Item &amp; SKU</th>
        <th style="text-align:center;">Qty</th>
        <th style="text-align:right;">Rate</th>
        <th style="text-align:center;">GST %</th>
        <th style="text-align:right;">Tax Amt</th>
        <th style="text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>${itemRowsA4}</tbody>
  </table>
  <div style="display:flex;justify-content:flex-end;margin-top:16px;">
    <table style="width:280px;">
      <tr><td style="padding:4px 0;color:#475569;">Taxable Subtotal</td><td style="text-align:right;font-weight:600;">₹${fmtMoney(receipt.subtotal)}</td></tr>
      <tr><td style="padding:4px 0;color:#475569;">CGST</td><td style="text-align:right;">₹${fmtMoney(cgst)}</td></tr>
      <tr><td style="padding:4px 0;color:#475569;">SGST</td><td style="text-align:right;">₹${fmtMoney(sgst)}</td></tr>
      ${receipt.discountAmount > 0 ? `<tr><td style="padding:4px 0;color:#e11d48;">Discount</td><td style="text-align:right;color:#e11d48;">-₹${fmtMoney(receipt.discountAmount)}</td></tr>` : ""}
      <tr style="border-top:2px solid #5b122f;font-size:15px;font-weight:700;color:#5b122f;">
        <td style="padding-top:8px;">Grand Total</td>
        <td style="padding-top:8px;text-align:right;">₹${fmtMoney(receipt.totalAmount)}</td>
      </tr>
    </table>
  </div>
  <div style="margin-top:36px;display:flex;justify-content:space-between;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px;">
    <div>Thank you for shopping at Payal Trends!</div>
    <div>Authorized Signatory</div>
  </div>
</body>
</html>`;

    doc.open();
    doc.write(html);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 1500);
    }, 250);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-modal rounded-3xl max-w-lg w-full p-6 animate-scale-in">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <img src={payalLogo} alt="Payal Trends" className="h-8 object-contain" />
            <span className="text-xs font-bold text-[#6b1637] uppercase tracking-wider">Tax Invoice</span>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-2xl bg-emerald-50/90 border border-emerald-200 mb-4">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
          <div>
            <p className="text-xs font-bold text-emerald-900">Invoice {receipt.orderNumber} Generated!</p>
            <p className="text-[11px] text-emerald-700">Stock deducted in ERP &amp; synced to payaltrends.com</p>
          </div>
        </div>

        <div className="bg-white/80 rounded-2xl p-4 text-xs space-y-2 border border-white max-h-64 overflow-y-auto">
          <div className="flex justify-between font-bold text-slate-800 border-b pb-2">
            <div>
              <p>Payal Trends • {storeName}</p>
              <p className="text-[10px] font-normal text-slate-500">GSTIN: {storeGstin}</p>
            </div>
            <div className="text-right">
              <p>{receipt.paymentMethod}</p>
              <p className="text-[10px] font-normal text-slate-500">{dateStr}</p>
            </div>
          </div>

          {receipt.items.map((it) => (
            <div key={it.id} className="flex justify-between py-1 border-b border-slate-100">
              <div>
                <p className="font-semibold text-slate-800">{it.title}</p>
                <p className="text-[10px] text-slate-500">
                  {it.sku} • {it.quantity} × ₹{fmtMoney(it.unitPrice)} (GST {it.gstRate ?? 0}%)
                </p>
              </div>
              <span className="font-bold text-slate-900">₹{fmtMoney(it.totalPrice)}</span>
            </div>
          ))}

          <div className="pt-2 space-y-1 text-[11px] text-slate-600">
            <div className="flex justify-between">
              <span>Taxable Value</span>
              <span>₹{fmtMoney(receipt.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span>CGST + SGST</span>
              <span>₹{fmtMoney(receipt.taxAmount)}</span>
            </div>
            {receipt.discountAmount > 0 && (
              <div className="flex justify-between text-rose-600">
                <span>Discount</span>
                <span>-₹{fmtMoney(receipt.discountAmount)}</span>
              </div>
            )}
            <div className="border-t pt-2 flex justify-between font-bold text-sm text-[#6b1637]">
              <span>Grand Total</span>
              <span>₹{fmtMoney(receipt.totalAmount)}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 mt-5">
          <button
            onClick={() => printIsolated("thermal")}
            className="py-2.5 px-3 rounded-xl bg-[#3c0c1f] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
          >
            <Receipt className="w-4 h-4" /> Thermal 80mm
          </button>
          <button
            onClick={() => printIsolated("a4")}
            className="py-2.5 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
          >
            <Printer className="w-4 h-4" /> A4 Print
          </button>
          <button
            onClick={() => printIsolated("a4")}
            className="py-2.5 px-3 rounded-xl bg-violet-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
          >
            <FileDown className="w-4 h-4" /> Save PDF
          </button>
        </div>

        <button
          onClick={onClose}
          className="w-full mt-2.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50"
        >
          Start New Sale
        </button>
      </div>
    </div>
  );
};
