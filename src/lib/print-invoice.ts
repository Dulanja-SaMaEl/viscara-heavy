import {
  formatDateTime,
  formatLKR,
  formatSaleQtyLabel,
} from "@/lib/format";
import type { Sale, ShopSettings } from "@/types/pos";

const PAYMENT_LABELS: Record<string, string> = {
  cash: "CASH",
  card: "CARD",
  bank_transfer: "BANK / QR",
  credit: "CREDIT",
  split: "SPLIT",
};

function esc(str: string | null | undefined): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildThermalHtml(sale: Sale, settings: ShopSettings): string {
  const sym = settings.currency_symbol || "Rs.";
  const items = sale.items || [];

  const itemsHtml = items
    .map((item) => {
      const qtyStr = formatSaleQtyLabel(
        item.quantity,
        item.is_loose,
        item.pack_size
      );
      const rateStr = item.unit_price.toLocaleString("en-LK", {
        minimumFractionDigits: 2,
      });
      const discStr =
        !item.is_loose && item.discount_amount >= 1
          ? ` (Disc -${item.discount_amount.toFixed(0)})`
          : "";
      const totalStr = item.line_total.toLocaleString("en-LK", {
        minimumFractionDigits: 2,
      });
      // For loose oils, print ONLY the poured ml/L amount — never print the 1L unit price
      const leftMeta = item.is_loose
        ? esc(qtyStr)
        : `${esc(qtyStr)} ${esc(rateStr)}${esc(discStr)}`;
      return `
        <div class="item">
          <div class="item-name">${esc(item.product_name)}</div>
          <div class="row item-meta">
            <span>${leftMeta}</span>
            <span class="amt">${esc(totalStr)}</span>
          </div>
        </div>
      `;
    })
    .join("");

  return `
    <div id="receipt-root" class="receipt">
      <div class="header">
        <div class="shop-name">${esc(settings.shop_name)}</div>
        ${settings.tagline ? `<div class="tagline">${esc(settings.tagline)}</div>` : ""}
        <div class="addr">${esc(settings.address)}</div>
        <div class="phone">TEL: ${esc(settings.phone)}</div>
        ${settings.registration_no ? `<div class="addr">REG: ${esc(settings.registration_no)}</div>` : ""}
      </div>

      <div class="rule-heavy"></div>

      <div class="meta">
        <div class="row"><span class="k">INVOICE</span><span class="v bold">${esc(sale.invoice_number)}</span></div>
        <div class="row"><span class="k">DATE</span><span class="v">${esc(formatDateTime(sale.sold_at))}</span></div>
        <div class="row"><span class="k">CUSTOMER</span><span class="v bold right-trunc">${esc(sale.customer_name)}</span></div>
        ${sale.vehicle_no ? `<div class="row"><span class="k">VEHICLE NO</span><span class="v bold">${esc(sale.vehicle_no)}</span></div>` : ""}
        <div class="row"><span class="k">CASHIER</span><span class="v right-trunc">${esc(sale.cashier_name)}</span></div>
        ${sale.status !== "completed" ? `<div class="void-box">*** ${esc(sale.status.toUpperCase())} ***</div>` : ""}
      </div>

      <div class="rule-solid"></div>

      <div class="row tbl-head">
        <span>ITEM / QTY x RATE</span>
        <span>AMOUNT (${esc(sym)})</span>
      </div>
      <div class="rule-solid"></div>

      <div class="items">${itemsHtml}</div>

      <div class="rule-solid"></div>

      <div class="totals">
        <div class="row"><span>SUBTOTAL</span><span class="amt">${esc(formatLKR(sale.subtotal, sym))}</span></div>
        ${sale.discount_amount > 0 ? `<div class="row"><span>DISCOUNT</span><span class="amt">- ${esc(formatLKR(sale.discount_amount, sym))}</span></div>` : ""}
        ${sale.tax_amount > 0 ? `<div class="row"><span>TAX (${settings.tax_rate}%)</span><span class="amt">${esc(formatLKR(sale.tax_amount, sym))}</span></div>` : ""}
      </div>

      <div class="grand-box">
        <span>TOTAL</span>
        <span>${esc(formatLKR(sale.total_amount, sym))}</span>
      </div>

      <div class="meta" style="margin-top:6px;">
        <div class="row"><span class="k">PAYMENT</span><span class="v bold">${esc(PAYMENT_LABELS[sale.payment_method] || sale.payment_method)}</span></div>
        ${
          sale.payment_method === "cash"
            ? `<div class="row"><span class="k">CASH RECEIVED</span><span class="v amt">${esc(formatLKR(sale.amount_tendered, sym))}</span></div>
               <div class="row"><span class="k bold">BALANCE / CHANGE</span><span class="v amt bold">${esc(formatLKR(sale.change_due, sym))}</span></div>`
            : ""
        }
      </div>

      <div class="rule-dashed"></div>

      <div class="footer">
        <div class="thanks">${esc(settings.receipt_footer)}</div>
        <div class="powered">Powered By Monolith LK 0765917189</div>
      </div>
    </div>
  `;
}

function buildA4Html(sale: Sale, settings: ShopSettings): string {
  const sym = settings.currency_symbol || "Rs.";
  const items = sale.items || [];
  const hasLineDisc = items.some((i) => !i.is_loose && i.discount_amount >= 1);

  const rowsHtml = items
    .map(
      (item, idx) => `
      <tr>
        <td class="idx">${idx + 1}</td>
        <td class="mono">${esc(item.sku)}</td>
        <td>
          <div class="bold">${esc(item.product_name)}</div>
          <div class="sub-line">${esc(item.brand)} · ${esc(item.category)}</div>
        </td>
        <td>${esc(item.pack_size)}${item.viscosity_grade ? ` · ${esc(item.viscosity_grade)}` : ""}</td>
        <td class="num mono bold">${esc(formatSaleQtyLabel(item.quantity, item.is_loose, item.pack_size).replace(/ x$/, ""))}</td>
        <td class="num mono">${item.is_loose ? "—" : esc(item.unit_price.toLocaleString("en-LK", { minimumFractionDigits: 2 }))}</td>
        ${hasLineDisc ? `<td class="num mono">${!item.is_loose && item.discount_amount >= 1 ? `-${item.discount_amount.toFixed(2)}` : "—"}</td>` : ""}
        <td class="num mono bold">${esc(item.line_total.toLocaleString("en-LK", { minimumFractionDigits: 2 }))}</td>
      </tr>
    `
    )
    .join("");

  return `
    <div class="a4">
      <div class="a4-head">
        <div class="brand-block">
          <div class="logo-mark">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
              <path d="M12 2.75C12 2.75 6.25 9.4 6.25 14.1C6.25 17.35 8.82 20 12 20C15.18 20 17.75 17.35 17.75 14.1C17.75 9.4 12 2.75 12 2.75Z" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div>
            <div class="a4-shop">${esc(settings.shop_name)}</div>
            <div class="a4-tag">${esc(settings.tagline)}</div>
            <div class="a4-addr">${esc(settings.address)}</div>
            <div class="a4-addr">Tel: ${esc(settings.phone)}${settings.email ? ` · ${esc(settings.email)}` : ""}</div>
            ${settings.registration_no ? `<div class="a4-addr">Reg / Tax No: ${esc(settings.registration_no)}</div>` : ""}
          </div>
        </div>
        <div class="right">
          <div class="a4-title">${settings.tax_enabled ? "TAX INVOICE" : "SALES INVOICE"}</div>
          <div class="mono bold inv-no">${esc(sale.invoice_number)}</div>
          <div class="inv-date">Date: ${esc(formatDateTime(sale.sold_at))}</div>
          ${sale.status !== "completed" ? `<div class="void-tag">${esc(sale.status.toUpperCase())}</div>` : ""}
        </div>
      </div>

      <div class="a4-meta">
        <div>
          <div class="label">Billed To</div>
          <div class="meta-val">${esc(sale.customer_name)}</div>
          ${sale.customer_phone ? `<div class="sub-line">Tel: ${esc(sale.customer_phone)}</div>` : ""}
        </div>
        <div>
          <div class="label">Vehicle Number</div>
          <div class="meta-val mono">${esc(sale.vehicle_no || "—")}</div>
        </div>
        <div>
          <div class="label">Payment Method</div>
          <div class="meta-val">${esc(PAYMENT_LABELS[sale.payment_method] || sale.payment_method)}</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>SKU</th>
            <th>Product Description</th>
            <th>Pack / Grade</th>
            <th class="num">Qty</th>
            <th class="num">Rate (${esc(sym)})</th>
            ${hasLineDisc ? `<th class="num">Disc (${esc(sym)})</th>` : ""}
            <th class="num">Amount (${esc(sym)})</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="a4-bottom">
        <div class="a4-notes">
          <div class="bold" style="margin-bottom:4px;">Notes & Terms</div>
          <p>${esc(settings.receipt_footer)}</p>
          ${sale.notes ? `<p style="margin-top:6px;"><strong>Note:</strong> ${esc(sale.notes)}</p>` : ""}
        </div>
        <div class="a4-totals">
          <div class="row"><span>Subtotal</span><span class="mono">${esc(formatLKR(sale.subtotal, sym))}</span></div>
          ${sale.discount_amount > 0 ? `<div class="row"><span>Invoice Discount</span><span class="mono">- ${esc(formatLKR(sale.discount_amount, sym))}</span></div>` : ""}
          ${sale.tax_amount > 0 ? `<div class="row"><span>Tax (${settings.tax_rate}%)</span><span class="mono">${esc(formatLKR(sale.tax_amount, sym))}</span></div>` : ""}
          <div class="row a4-grand"><span>Grand Total</span><span class="mono">${esc(formatLKR(sale.total_amount, sym))}</span></div>
          ${
            sale.payment_method === "cash"
              ? `<div class="row" style="margin-top:6px;font-size:11px;"><span>Cash Tendered</span><span class="mono">${esc(formatLKR(sale.amount_tendered, sym))}</span></div>
                 <div class="row bold" style="font-size:11.5px;"><span>Balance / Change</span><span class="mono">${esc(formatLKR(sale.change_due, sym))}</span></div>`
              : ""
          }
        </div>
      </div>

      <div class="a4-sigs">
        <div>Customer Signature</div>
        <div>Authorized Signature (${esc(sale.cashier_name)})</div>
      </div>
      <div class="a4-powered">Powered By Monolith LK 0765917189</div>
    </div>
  `;
}

/**
 * High-contrast, razor-sharp print renderer engineered specifically for:
 * - 80mm (72mm printable width) 203-DPI thermal printers (Xprinter XP-80):
 *   pure #000000 solid black ink (zero gray dithering), heavy geometric typography,
 *   tabular numbers, top-anchored layout with @page margin: 0 so printer auto-cuts cleanly.
 * - Crisp A4 executive invoice layout for laser/inkjet printers.
 */
export function printInvoiceDocument(
  sale: Sale,
  settings: ShopSettings,
  format: "thermal" | "a4"
): void {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = format === "thermal" ? "72mm" : "210mm";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  // High-contrast 1-bit monochrome optimized CSS for 203 DPI thermal printheads
  const thermalStyles = `
    @page {
      margin: 0 !important;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      color: #000000 !important;
    }
    html, body {
      width: 72mm;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff;
      color: #000000;
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      font-size: 12px;
      font-weight: 600;
      line-height: 1.35;
      font-variant-numeric: tabular-nums;
      -webkit-font-smoothing: none;
      text-rendering: geometricPrecision;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .receipt {
      width: 71mm;
      margin: 0;
      padding: 2mm 2mm 4mm 2mm;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .header { text-align: center; }
    .shop-name {
      font-size: 19px;
      font-weight: 900;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      line-height: 1.15;
    }
    .tagline {
      font-size: 10.5px;
      font-weight: 700;
      margin-top: 2px;
    }
    .addr {
      font-size: 11px;
      font-weight: 600;
      margin-top: 2px;
    }
    .phone {
      font-size: 12.5px;
      font-weight: 800;
      margin-top: 2px;
      letter-spacing: 0.3px;
    }
    .rule-heavy { border-top: 2px solid #000000; margin: 6px 0; }
    .rule-solid { border-top: 1.5px solid #000000; margin: 5px 0; }
    .rule-dashed { border-top: 1.5px dashed #000000; margin: 7px 0; }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 6px;
    }
    .meta {
      display: flex;
      flex-direction: column;
      gap: 2.5px;
      font-size: 11px;
    }
    .k { font-weight: 700; font-size: 10.5px; }
    .v { font-weight: 600; text-align: right; }
    .right-trunc {
      max-width: 45mm;
      text-align: right;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bold { font-weight: 800 !important; }
    .amt { font-weight: 800; white-space: nowrap; }
    .tbl-head {
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.2px;
    }
    .items {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 2px 0;
    }
    .item-name {
      font-size: 12px;
      font-weight: 800;
      line-height: 1.25;
      word-break: break-word;
    }
    .item-meta {
      font-size: 11.5px;
      font-weight: 700;
      margin-top: 1px;
    }
    .totals {
      display: flex;
      flex-direction: column;
      gap: 3px;
      font-size: 11.5px;
      font-weight: 700;
    }
    .grand-box {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 5px;
      padding: 5px 6px;
      border-top: 2px solid #000000;
      border-bottom: 2px solid #000000;
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 0.2px;
    }
    .void-box {
      border: 2px solid #000000;
      text-align: center;
      font-weight: 900;
      font-size: 12px;
      padding: 3px;
      margin-top: 4px;
    }
    .footer {
      text-align: center;
      line-height: 1.35;
    }
    .thanks {
      font-size: 10.5px;
      font-weight: 700;
    }
    .powered {
      margin-top: 5px;
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.2px;
    }
  `;

  const a4Styles = `
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; background: #ffffff; color: #000000;
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      font-size: 12px; line-height: 1.45;
      font-variant-numeric: tabular-nums;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    .a4 { width: 100%; }
    .a4-head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2.5px solid #000000; padding-bottom: 14px; }
    .brand-block { display: flex; gap: 12px; align-items: flex-start; }
    .logo-mark { width: 38px; height: 38px; border-radius: 7px; background: #c26a08; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .a4-shop { font-size: 22px; font-weight: 900; text-transform: uppercase; letter-spacing: -0.2px; color: #000000; }
    .a4-tag { font-size: 11px; font-weight: 600; color: #333333; margin-top: 1px; }
    .a4-addr { font-size: 11.5px; font-weight: 500; color: #111111; margin-top: 2px; }
    .a4-title { font-size: 22px; font-weight: 900; color: #c26a08; letter-spacing: 0.3px; }
    .inv-no { margin-top: 6px; font-size: 14px; color: #000000; }
    .inv-date { margin-top: 3px; font-size: 11.5px; color: #222222; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .mono { font-family: "Consolas", "Courier New", monospace; font-variant-numeric: tabular-nums; }
    .sub-line { color: #333333; font-size: 10.5px; margin-top: 1px; }
    .label { font-size: 10px; font-weight: 800; color: #333333; text-transform: uppercase; letter-spacing: 0.3px; }
    .meta-val { font-size: 13.5px; font-weight: 800; color: #000000; margin-top: 2px; }
    .void-tag { display: inline-block; border: 2px solid #c82333; color: #c82333; padding: 2px 8px; margin-top: 6px; font-weight: 800; font-size: 11px; }
    .a4-meta { display: grid; grid-template-columns: 1.6fr 1fr 1fr; gap: 12px; margin-top: 14px; padding: 11px 14px; background: #f5f4f0; border: 1.5px solid #222222; border-radius: 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th { background: #141416; color: #ffffff; padding: 9px 7px; text-align: left; font-size: 11px; font-weight: 700; }
    td { border-bottom: 1px solid #cccccc; padding: 8px 7px; vertical-align: top; color: #000000; }
    .idx { font-weight: 700; color: #333333; }
    .num { text-align: right; }
    .a4-bottom { display: flex; justify-content: space-between; gap: 24px; margin-top: 18px; }
    .a4-notes { max-width: 340px; font-size: 11.5px; color: #222222; }
    .a4-totals { width: 265px; background: #f5f4f0; border: 1.5px solid #222222; border-radius: 6px; padding: 11px 14px; }
    .row { display: flex; justify-content: space-between; padding: 2.5px 0; }
    .a4-grand { border-top: 2px solid #000000; margin-top: 6px; padding-top: 6px; font-size: 16px; font-weight: 900; color: #000000; }
    .a4-sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; margin-top: 48px; text-align: center; font-size: 11.5px; font-weight: 600; color: #111111; }
    .a4-sigs div { border-top: 1.5px solid #000000; padding-top: 6px; }
    .a4-powered { margin-top: 24px; text-align: center; font-size: 11px; font-weight: 800; color: #111111; }
  `;

  doc.open();
  doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8" /><title></title><style id="base-style">${format === "thermal" ? thermalStyles : a4Styles}</style></head><body>${format === "thermal" ? buildThermalHtml(sale, settings) : buildA4Html(sale, settings)}</body></html>`);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 120);
}
