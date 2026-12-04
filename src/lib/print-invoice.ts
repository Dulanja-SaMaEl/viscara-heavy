import { formatDateTime, formatLKR, formatQty } from "@/lib/format";
import type { Sale, ShopSettings } from "@/types/pos";

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash",
  card: "Card",
  bank_transfer: "Bank Transfer / QR",
  credit: "Credit Account",
  split: "Split Payment",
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
      const qtyStr = `${formatQty(item.quantity, item.is_loose)}${item.is_loose ? "L" : "x"}`;
      const rateStr = item.unit_price.toLocaleString("en-LK", {
        minimumFractionDigits: 2,
      });
      const discStr =
        item.discount_amount > 0
          ? ` (-${item.discount_amount.toFixed(0)})`
          : "";
      const totalStr = item.line_total.toLocaleString("en-LK", {
        minimumFractionDigits: 2,
      });
      return `
        <div class="item">
          <div class="item-name">${esc(item.product_name)}</div>
          <div class="row item-meta">
            <span>${esc(qtyStr)} @ ${esc(rateStr)}${esc(discStr)}</span>
            <span class="bold">${esc(totalStr)}</span>
          </div>
        </div>
      `;
    })
    .join("");

  return `
    <div id="receipt-root" class="receipt">
      <div class="center">
        <div class="shop-name">${esc(settings.shop_name)}</div>
        ${settings.tagline ? `<div class="sub">${esc(settings.tagline)}</div>` : ""}
        <div class="addr">${esc(settings.address)}</div>
        <div class="addr">Tel: ${esc(settings.phone)}</div>
        ${settings.registration_no ? `<div class="addr">Reg: ${esc(settings.registration_no)}</div>` : ""}
      </div>

      <div class="dash"></div>

      <div class="meta">
        <div class="row"><span>Invoice:</span><span class="bold">${esc(sale.invoice_number)}</span></div>
        <div class="row"><span>Date:</span><span>${esc(formatDateTime(sale.sold_at))}</span></div>
        <div class="row"><span>Customer:</span><span class="right-trunc bold">${esc(sale.customer_name)}</span></div>
        ${sale.vehicle_no ? `<div class="row"><span>Vehicle:</span><span class="bold">${esc(sale.vehicle_no)}</span></div>` : ""}
        <div class="row"><span>Cashier:</span><span class="right-trunc">${esc(sale.cashier_name)}</span></div>
        ${sale.status !== "completed" ? `<div class="void-box">*** ${esc(sale.status.toUpperCase())} ***</div>` : ""}
      </div>

      <div class="dash"></div>

      <div class="row tbl-head">
        <span>ITEM</span>
        <span>AMOUNT (${esc(sym)})</span>
      </div>
      <div class="thin"></div>

      <div class="items">${itemsHtml}</div>

      <div class="dash"></div>

      <div class="totals">
        <div class="row"><span>Subtotal</span><span>${esc(formatLKR(sale.subtotal, sym))}</span></div>
        ${sale.discount_amount > 0 ? `<div class="row"><span>Bill Discount</span><span>- ${esc(formatLKR(sale.discount_amount, sym))}</span></div>` : ""}
        ${sale.tax_amount > 0 ? `<div class="row"><span>Tax (${settings.tax_rate}%)</span><span>${esc(formatLKR(sale.tax_amount, sym))}</span></div>` : ""}
        <div class="row grand">
          <span>TOTAL</span>
          <span>${esc(formatLKR(sale.total_amount, sym))}</span>
        </div>
      </div>

      <div class="dash"></div>

      <div class="meta">
        <div class="row"><span>Payment:</span><span class="bold">${esc(PAYMENT_LABELS[sale.payment_method] || sale.payment_method)}</span></div>
        ${
          sale.payment_method === "cash"
            ? `<div class="row"><span>Tendered:</span><span>${esc(formatLKR(sale.amount_tendered, sym))}</span></div>
               <div class="row bold"><span>Change Due:</span><span>${esc(formatLKR(sale.change_due, sym))}</span></div>`
            : ""
        }
      </div>

      <div class="dash"></div>

      <div class="footer">
        <div>${esc(settings.receipt_footer)}</div>
        <div class="powered">Powered By Monolith LK 0765917189</div>
      </div>
    </div>
  `;
}

function buildA4Html(sale: Sale, settings: ShopSettings): string {
  const sym = settings.currency_symbol || "Rs.";
  const items = sale.items || [];
  const hasLineDisc = items.some((i) => i.discount_amount > 0);

  const rowsHtml = items
    .map(
      (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td class="mono">${esc(item.sku)}</td>
        <td>
          <div class="bold">${esc(item.product_name)}</div>
          <div class="muted">${esc(item.brand)} · ${esc(item.category)}</div>
        </td>
        <td>${esc(item.pack_size)}${item.viscosity_grade ? ` · ${esc(item.viscosity_grade)}` : ""}</td>
        <td class="num mono">${esc(formatQty(item.quantity, item.is_loose))}${item.is_loose ? " L" : ""}</td>
        <td class="num mono">${esc(item.unit_price.toLocaleString("en-LK", { minimumFractionDigits: 2 }))}</td>
        ${hasLineDisc ? `<td class="num mono">${item.discount_amount > 0 ? `-${item.discount_amount.toFixed(2)}` : "—"}</td>` : ""}
        <td class="num mono bold">${esc(item.line_total.toLocaleString("en-LK", { minimumFractionDigits: 2 }))}</td>
      </tr>
    `
    )
    .join("");

  return `
    <div class="a4">
      <div class="a4-head">
        <div>
          <div class="a4-shop">${esc(settings.shop_name)}</div>
          <div class="muted">${esc(settings.tagline)}</div>
          <div class="a4-addr">${esc(settings.address)}</div>
          <div class="a4-addr">Tel: ${esc(settings.phone)}${settings.email ? ` | ${esc(settings.email)}` : ""}</div>
          ${settings.registration_no ? `<div class="a4-addr">Reg: ${esc(settings.registration_no)}</div>` : ""}
        </div>
        <div class="right">
          <div class="a4-title">${settings.tax_enabled ? "TAX INVOICE" : "SALES INVOICE"}</div>
          <div class="mono bold" style="margin-top:6px;font-size:13px;">${esc(sale.invoice_number)}</div>
          <div class="muted" style="margin-top:3px;">Date: ${esc(formatDateTime(sale.sold_at))}</div>
          ${sale.status !== "completed" ? `<div class="void-tag">${esc(sale.status.toUpperCase())}</div>` : ""}
        </div>
      </div>

      <div class="a4-meta">
        <div>
          <div class="label">Billed To</div>
          <div class="bold" style="font-size:13px;margin-top:2px;">${esc(sale.customer_name)}</div>
          ${sale.customer_phone ? `<div class="muted">Tel: ${esc(sale.customer_phone)}</div>` : ""}
        </div>
        <div>
          <div class="label">Vehicle Number</div>
          <div class="mono bold" style="font-size:13px;margin-top:2px;">${esc(sale.vehicle_no || "—")}</div>
        </div>
        <div>
          <div class="label">Payment Method</div>
          <div class="bold" style="font-size:13px;margin-top:2px;">${esc(PAYMENT_LABELS[sale.payment_method] || sale.payment_method)}</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>SKU</th>
            <th>Description</th>
            <th>Pack / Grade</th>
            <th class="num">Qty</th>
            <th class="num">Unit (${esc(sym)})</th>
            ${hasLineDisc ? `<th class="num">Disc (${esc(sym)})</th>` : ""}
            <th class="num">Total (${esc(sym)})</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="a4-bottom">
        <div class="a4-notes">
          <div class="bold">Notes & Terms</div>
          <p>${esc(settings.receipt_footer)}</p>
          ${sale.notes ? `<p>Note: ${esc(sale.notes)}</p>` : ""}
        </div>
        <div class="a4-totals">
          <div class="row"><span>Subtotal</span><span class="mono">${esc(formatLKR(sale.subtotal, sym))}</span></div>
          ${sale.discount_amount > 0 ? `<div class="row"><span>Invoice Discount</span><span class="mono">- ${esc(formatLKR(sale.discount_amount, sym))}</span></div>` : ""}
          ${sale.tax_amount > 0 ? `<div class="row"><span>Tax (${settings.tax_rate}%)</span><span class="mono">${esc(formatLKR(sale.tax_amount, sym))}</span></div>` : ""}
          <div class="row a4-grand"><span>Grand Total</span><span class="mono">${esc(formatLKR(sale.total_amount, sym))}</span></div>
          ${
            sale.payment_method === "cash"
              ? `<div class="row muted" style="margin-top:4px;"><span>Cash Tendered</span><span class="mono">${esc(formatLKR(sale.amount_tendered, sym))}</span></div>
                 <div class="row bold"><span>Change Due</span><span class="mono">${esc(formatLKR(sale.change_due, sym))}</span></div>`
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
 * Prints an invoice in an isolated hidden iframe with exact dynamic paper height
 * for 80mm thermal printers (Xprinter XP-80 etc.), eliminating trailing blank feed
 * and preventing right-edge clipping on 72mm printable thermal heads.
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

  const thermalStyles = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 72mm;
      height: auto;
      margin: 0;
      padding: 0;
      background: #fff;
      color: #000;
      font-family: "Courier New", Consolas, monospace;
      font-size: 11px;
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .receipt { width: 70mm; padding: 2mm 2.5mm 3mm 2mm; }
    .center { text-align: center; }
    .shop-name { font-size: 14px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.2px; }
    .sub { font-size: 9.5px; margin-top: 2px; }
    .addr { font-size: 9.5px; margin-top: 1px; }
    .dash { border-top: 1px dashed #000; margin: 5px 0; }
    .thin { border-top: 1px solid #000; margin: 3px 0 4px; }
    .row { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }
    .meta { display: flex; flex-direction: column; gap: 2px; font-size: 10px; }
    .right-trunc { max-width: 44mm; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bold { font-weight: 700; }
    .tbl-head { font-size: 9.5px; font-weight: 700; }
    .items { display: flex; flex-direction: column; gap: 4px; }
    .item-name { font-size: 10.5px; font-weight: 700; word-break: break-word; }
    .item-meta { font-size: 10px; }
    .totals { display: flex; flex-direction: column; gap: 2px; font-size: 10.5px; }
    .grand { border-top: 1px solid #000; padding-top: 4px; margin-top: 2px; font-size: 13px; font-weight: 800; }
    .void-box { border: 1px solid #000; text-align: center; font-weight: 800; padding: 2px; margin-top: 3px; }
    .footer { text-align: center; font-size: 9.5px; line-height: 1.35; }
    .powered { margin-top: 4px; font-size: 9.5px; font-weight: 700; }
  `;

  const a4Styles = `
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; background: #fff; color: #141416;
      font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
      font-size: 12px; line-height: 1.45;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    .a4 { width: 100%; }
    .a4-head { display: flex; justify-content: space-between; border-bottom: 2px solid #141416; padding-bottom: 14px; }
    .a4-shop { font-size: 20px; font-weight: 800; text-transform: uppercase; }
    .a4-addr { font-size: 11px; color: #444; margin-top: 2px; }
    .a4-title { font-size: 22px; font-weight: 800; color: #c26a08; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .mono { font-family: "JetBrains Mono", Consolas, monospace; font-variant-numeric: tabular-nums; }
    .muted { color: #666; font-size: 11px; }
    .label { font-size: 10px; font-weight: 700; color: #666; text-transform: uppercase; }
    .void-tag { display: inline-block; border: 1px solid #c82333; color: #c82333; padding: 2px 8px; margin-top: 6px; font-weight: 700; font-size: 11px; }
    .a4-meta { display: grid; grid-template-columns: 1.5fr 1fr 1fr; gap: 12px; margin-top: 14px; padding: 10px 12px; background: #f8f7f4; border: 1px solid #e2dfd8; border-radius: 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th { background: #f3f1ec; border-bottom: 1px solid #d5d0c7; padding: 8px 6px; text-align: left; font-size: 11px; }
    td { border-bottom: 1px solid #ece9e2; padding: 8px 6px; vertical-align: top; }
    .num { text-align: right; }
    .a4-bottom { display: flex; justify-content: space-between; gap: 24px; margin-top: 18px; }
    .a4-notes { max-width: 340px; font-size: 11px; color: #555; }
    .a4-totals { width: 250px; background: #f8f7f4; border: 1px solid #e2dfd8; border-radius: 6px; padding: 10px 12px; }
    .row { display: flex; justify-content: space-between; padding: 2px 0; }
    .a4-grand { border-top: 1px solid #aaa; margin-top: 6px; padding-top: 6px; font-size: 15px; font-weight: 800; }
    .a4-sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; margin-top: 44px; text-align: center; font-size: 11px; color: #555; }
    .a4-sigs div { border-top: 1px solid #888; padding-top: 6px; }
    .a4-powered { margin-top: 22px; text-align: center; font-size: 10.5px; font-weight: 600; color: #666; }
  `;

  doc.open();
  doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${esc(sale.invoice_number)}</title><style id="base-style">${format === "thermal" ? thermalStyles : a4Styles}</style></head><body>${format === "thermal" ? buildThermalHtml(sale, settings) : buildA4Html(sale, settings)}</body></html>`);
  doc.close();

  setTimeout(() => {
    try {
      if (format === "thermal") {
        const root = doc.getElementById("receipt-root");
        const heightPx = root ? root.scrollHeight : doc.body.scrollHeight;
        // Convert CSS px (96dpi) -> mm and add 6mm cut margin so printer stops immediately after footer
        const heightMm = Math.max(45, Math.ceil(heightPx * 0.264583) + 6);
        const pageStyle = doc.createElement("style");
        pageStyle.textContent = `@page { size: 72mm ${heightMm}mm; margin: 0; }`;
        doc.head.appendChild(pageStyle);
      }

      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 120);
}
