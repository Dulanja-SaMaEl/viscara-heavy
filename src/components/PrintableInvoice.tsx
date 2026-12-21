"use client";

import { useEffect, useState } from "react";
import { ExternalLink, FileText, Printer, Receipt, X } from "lucide-react";
import {
  cn,
  formatDateTime,
  formatLKR,
  formatSaleQtyLabel,
} from "@/lib/format";
import { printInvoiceDocument } from "@/lib/print-invoice";
import type { Sale, ShopSettings } from "@/types/pos";

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash",
  card: "Card",
  bank_transfer: "Bank Transfer / QR",
  credit: "Credit Account",
  split: "Split Payment",
};

export function ThermalReceiptView({
  sale,
  settings,
}: {
  sale: Sale;
  settings: ShopSettings;
}) {
  const sym = settings.currency_symbol || "Rs.";
  const items = sale.items || [];

  return (
    <div className="mx-auto w-[276px] bg-white px-3 py-3 font-sans text-[12px] font-semibold leading-[1.35] text-black tabular-nums">
      <div className="text-center">
        <div className="text-[18px] font-black tracking-wide uppercase leading-tight">
          {settings.shop_name}
        </div>
        {settings.tagline && (
          <div className="mt-0.5 text-[10.5px] font-bold">
            {settings.tagline}
          </div>
        )}
        <div className="mt-0.5 text-[11px] font-semibold">{settings.address}</div>
        <div className="mt-0.5 text-[12px] font-extrabold">TEL: {settings.phone}</div>
        {settings.registration_no && (
          <div className="text-[10.5px] font-semibold">REG: {settings.registration_no}</div>
        )}
      </div>

      <div className="my-2 border-t-2 border-black" />

      <div className="flex flex-col gap-0.5 text-[11px]">
        <div className="flex justify-between">
          <span className="font-bold">INVOICE</span>
          <span className="font-extrabold">{sale.invoice_number}</span>
        </div>
        <div className="flex justify-between">
          <span className="font-bold">DATE</span>
          <span>{formatDateTime(sale.sold_at)}</span>
        </div>
        <div className="flex justify-between">
          <span className="font-bold">CUSTOMER</span>
          <span className="max-w-[160px] truncate text-right font-extrabold">
            {sale.customer_name}
          </span>
        </div>
        {sale.vehicle_no && (
          <div className="flex justify-between">
            <span className="font-bold">VEHICLE NO</span>
            <span className="font-extrabold">{sale.vehicle_no}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="font-bold">CASHIER</span>
          <span className="max-w-[160px] truncate text-right">{sale.cashier_name}</span>
        </div>
        {sale.status !== "completed" && (
          <div className="mt-1 border-2 border-black py-0.5 text-center font-black uppercase">
            *** {sale.status} ***
          </div>
        )}
      </div>

      <div className="my-2 border-t-[1.5px] border-black" />

      <div className="flex justify-between text-[10.5px] font-extrabold uppercase">
        <span>ITEM / QTY x RATE</span>
        <span>AMOUNT ({sym})</span>
      </div>
      <div className="my-1.5 border-t-[1.5px] border-black" />

      <div className="flex flex-col gap-2">
        {items.map((item) => (
          <div key={item.id}>
            <div className="text-[12px] font-extrabold leading-tight">
              {item.product_name}
            </div>
            <div className="mt-0.5 flex justify-between text-[11.5px] font-bold">
              <span>
                {formatSaleQtyLabel(item.quantity, item.is_loose, item.pack_size)}
                {!item.is_loose && (
                  <>
                    {" "}
                    {item.unit_price.toLocaleString("en-LK", {
                      minimumFractionDigits: 2,
                    })}
                    {item.discount_amount >= 1
                      ? ` (-${item.discount_amount.toFixed(0)})`
                      : ""}
                  </>
                )}
              </span>
              <span className="font-extrabold">
                {item.line_total.toLocaleString("en-LK", {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="my-2 border-t-[1.5px] border-black" />

      <div className="flex flex-col gap-1 text-[11.5px] font-bold">
        <div className="flex justify-between">
          <span>SUBTOTAL</span>
          <span className="font-extrabold">{formatLKR(sale.subtotal, sym)}</span>
        </div>
        {sale.discount_amount > 0 && (
          <div className="flex justify-between">
            <span>DISCOUNT</span>
            <span className="font-extrabold">- {formatLKR(sale.discount_amount, sym)}</span>
          </div>
        )}
        {sale.tax_amount > 0 && (
          <div className="flex justify-between">
            <span>TAX ({settings.tax_rate}%)</span>
            <span className="font-extrabold">{formatLKR(sale.tax_amount, sym)}</span>
          </div>
        )}
        <div className="mt-1 flex justify-between border-y-2 border-black py-1.5 text-[15px] font-black">
          <span>TOTAL</span>
          <span>{formatLKR(sale.total_amount, sym)}</span>
        </div>
      </div>

      <div className="mt-2 flex flex-col gap-0.5 text-[11px]">
        <div className="flex justify-between">
          <span className="font-bold">PAYMENT</span>
          <span className="font-extrabold">
            {PAYMENT_LABELS[sale.payment_method] || sale.payment_method}
          </span>
        </div>
        {sale.payment_method === "cash" && (
          <>
            <div className="flex justify-between">
              <span className="font-bold">CASH RECEIVED</span>
              <span className="font-extrabold">
                {formatLKR(sale.amount_tendered, sym)}
              </span>
            </div>
            <div className="flex justify-between font-extrabold">
              <span>BALANCE / CHANGE</span>
              <span>{formatLKR(sale.change_due, sym)}</span>
            </div>
          </>
        )}
      </div>

      <div className="my-2.5 border-t-[1.5px] border-dashed border-black" />

      <div className="text-center text-[10.5px] font-bold leading-snug">
        {settings.receipt_footer}
      </div>
      <div className="mt-1.5 text-center text-[11px] font-black text-black">
        Powered By Monolith LK 0765917189
      </div>
    </div>
  );
}

export function A4InvoiceView({
  sale,
  settings,
}: {
  sale: Sale;
  settings: ShopSettings;
}) {
  const sym = settings.currency_symbol || "Rs.";
  const items = sale.items || [];
  const totalLineDiscounts = items.some(
    (i) => !i.is_loose && i.discount_amount >= 1
  )
    ? 1
    : 0;

  return (
    <div className="mx-auto w-full max-w-[794px] bg-white p-8 text-[#141416] print:max-w-none print:p-4">
      {/* Header */}
      <div className="flex items-start justify-between border-b-2 border-[#141416] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-md bg-[#c26a08] text-white">
              <svg viewBox="0 0 24 24" fill="none" className="size-5">
                <path
                  d="M12 2.75C12 2.75 6.25 9.4 6.25 14.1C6.25 17.35 8.82 20 12 20C15.18 20 17.75 17.35 17.75 14.1C17.75 9.4 12 2.75 12 2.75Z"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight uppercase">
                {settings.shop_name}
              </h1>
              <p className="text-xs text-neutral-600">{settings.tagline}</p>
            </div>
          </div>
          <div className="mt-3 text-xs leading-relaxed text-neutral-700">
            <div>{settings.address}</div>
            <div>
              Phone: {settings.phone}
              {settings.email ? ` | Email: ${settings.email}` : ""}
            </div>
            {settings.registration_no && (
              <div>Reg / Tax No: {settings.registration_no}</div>
            )}
          </div>
        </div>

        <div className="text-right">
          <div className="text-2xl font-extrabold tracking-tight text-[#c26a08]">
            {settings.tax_enabled ? "TAX INVOICE" : "SALES INVOICE"}
          </div>
          <div className="mt-2 font-mono text-sm font-bold">
            {sale.invoice_number}
          </div>
          <div className="mt-1 text-xs text-neutral-600">
            Date: {formatDateTime(sale.sold_at)}
          </div>
          {sale.status !== "completed" && (
            <div className="mt-2 inline-block rounded border border-red-600 px-2.5 py-0.5 text-xs font-bold text-red-600 uppercase">
              {sale.status}
            </div>
          )}
        </div>
      </div>

      {/* Customer & Vehicle Meta */}
      <div className="mt-5 grid grid-cols-2 gap-4 rounded-lg border border-neutral-200 bg-neutral-50/70 p-4 text-xs">
        <div>
          <div className="text-[11px] font-semibold text-neutral-500">
            Billed To
          </div>
          <div className="mt-1 text-sm font-bold text-neutral-900">
            {sale.customer_name}
          </div>
          {sale.customer_phone && (
            <div className="mt-0.5 text-neutral-700">
              Tel: {sale.customer_phone}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="text-[11px] font-semibold text-neutral-500">
              Vehicle Number
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-neutral-900">
              {sale.vehicle_no || "—"}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-neutral-500">
              Payment Method
            </div>
            <div className="mt-1 text-sm font-semibold text-neutral-900">
              {PAYMENT_LABELS[sale.payment_method] || sale.payment_method}
            </div>
          </div>
        </div>
      </div>

      {/* Line Items Table */}
      <div className="mt-6 overflow-hidden rounded-lg border border-neutral-200">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-100 text-[11px] font-semibold text-neutral-700">
              <th className="px-3 py-2.5">#</th>
              <th className="px-3 py-2.5">SKU</th>
              <th className="px-3 py-2.5">Product Description</th>
              <th className="px-3 py-2.5">Pack / Grade</th>
              <th className="px-3 py-2.5 text-right">Qty</th>
              <th className="px-3 py-2.5 text-right">Unit Price ({sym})</th>
              {totalLineDiscounts > 0 && (
                <th className="px-3 py-2.5 text-right">Disc ({sym})</th>
              )}
              <th className="px-3 py-2.5 text-right">Total ({sym})</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 tabular-nums">
            {items.map((item, idx) => (
              <tr key={item.id}>
                <td className="px-3 py-2.5 text-neutral-500">{idx + 1}</td>
                <td className="px-3 py-2.5 font-mono text-[11px] text-neutral-600">
                  {item.sku}
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-neutral-900">
                    {item.product_name}
                  </div>
                  <div className="text-[10.5px] text-neutral-500">
                    {item.brand} · {item.category}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-neutral-700">
                  {item.pack_size}
                  {item.viscosity_grade ? ` · ${item.viscosity_grade}` : ""}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-medium">
                  {formatSaleQtyLabel(
                    item.quantity,
                    item.is_loose,
                    item.pack_size
                  ).replace(/ x$/, "")}
                </td>
                <td className="px-3 py-2.5 text-right font-mono">
                  {item.is_loose
                    ? "—"
                    : item.unit_price.toLocaleString("en-LK", {
                        minimumFractionDigits: 2,
                      })}
                </td>
                {totalLineDiscounts > 0 && (
                  <td className="px-3 py-2.5 text-right font-mono text-red-600">
                    {!item.is_loose && item.discount_amount >= 1
                      ? `-${item.discount_amount.toFixed(2)}`
                      : "—"}
                  </td>
                )}
                <td className="px-3 py-2.5 text-right font-mono font-semibold text-neutral-900">
                  {item.line_total.toLocaleString("en-LK", {
                    minimumFractionDigits: 2,
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals & Notes */}
      <div className="mt-6 flex flex-col justify-between gap-6 sm:flex-row">
        <div className="max-w-sm text-xs text-neutral-600">
          <div className="font-semibold text-neutral-800">Notes & Terms</div>
          <p className="mt-1 leading-relaxed">{settings.receipt_footer}</p>
          {sale.notes && (
            <p className="mt-2 rounded bg-neutral-100 p-2 text-neutral-700">
              Note: {sale.notes}
            </p>
          )}
        </div>

        <div className="w-full sm:w-72">
          <div className="flex flex-col gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-xs tabular-nums">
            <div className="flex justify-between text-neutral-700">
              <span>Subtotal</span>
              <span className="font-mono">{formatLKR(sale.subtotal, sym)}</span>
            </div>
            {sale.discount_amount > 0 && (
              <div className="flex justify-between text-red-600">
                <span>Invoice Discount</span>
                <span className="font-mono">
                  - {formatLKR(sale.discount_amount, sym)}
                </span>
              </div>
            )}
            {sale.tax_amount > 0 && (
              <div className="flex justify-between text-neutral-700">
                <span>Tax ({settings.tax_rate}%)</span>
                <span className="font-mono">
                  {formatLKR(sale.tax_amount, sym)}
                </span>
              </div>
            )}
            <div className="mt-1 flex justify-between border-t border-neutral-300 pt-2 text-base font-extrabold text-neutral-900">
              <span>Grand Total</span>
              <span className="font-mono">
                {formatLKR(sale.total_amount, sym)}
              </span>
            </div>
            {sale.payment_method === "cash" && (
              <div className="mt-1 border-t border-dashed border-neutral-300 pt-1.5 text-[11px] text-neutral-600">
                <div className="flex justify-between">
                  <span>Cash Tendered</span>
                  <span className="font-mono">
                    {formatLKR(sale.amount_tendered, sym)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-neutral-900">
                  <span>Balance / Change</span>
                  <span className="font-mono">
                    {formatLKR(sale.change_due, sym)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Signatures */}
      <div className="mt-12 grid grid-cols-2 gap-12 pt-4 text-xs text-neutral-600">
        <div className="border-t border-neutral-400 pt-2 text-center">
          Customer Signature
        </div>
        <div className="border-t border-neutral-400 pt-2 text-center">
          Authorized Signature ({sale.cashier_name})
        </div>
      </div>
      <div className="mt-6 text-center text-[11px] font-semibold text-neutral-500">
        Powered By Monolith LK 0765917189
      </div>
    </div>
  );
}

export function InvoicePrintModal({
  sale,
  settings,
  onClose,
}: {
  sale: Sale;
  settings: ShopSettings;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<"thermal" | "a4">(
    settings.default_invoice_format || "thermal"
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handlePrint = () => {
    printInvoiceDocument(sale, settings, format);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs print:static print:block print:bg-white print:p-0">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:border-none print:shadow-none">
        {/* Modal Control Bar (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-subtle px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-ink">
              Invoice {sale.invoice_number}
            </h2>
            <p className="text-xs text-ink-muted">
              Choose 80mm thermal slip or A4 invoice layout and print directly.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setFormat("thermal")}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold",
                  format === "thermal"
                    ? "bg-[#141416] text-white"
                    : "text-ink-secondary hover:text-ink"
                )}
              >
                <Receipt className="size-3.5" />
                80mm Thermal
              </button>
              <button
                type="button"
                onClick={() => setFormat("a4")}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold",
                  format === "a4"
                    ? "bg-[#141416] text-white"
                    : "text-ink-secondary hover:text-ink"
                )}
              >
                <FileText className="size-3.5" />
                A4 Invoice
              </button>
            </div>

            <a
              href={`/invoices/${sale.id}/print?format=${format}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas"
            >
              <ExternalLink className="size-3.5" />
              Print Tab
            </a>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              <Printer className="size-3.5" />
              Print Invoice
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-ink-muted hover:bg-canvas hover:text-ink"
              aria-label="Close invoice preview"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Surface */}
        <div className="overflow-y-auto bg-canvas/80 p-6 print:overflow-visible print:bg-white print:p-0">
          <div className="mx-auto w-fit rounded-lg border border-line bg-white shadow-sm print:w-full print:rounded-none print:border-none print:shadow-none">
            {format === "thermal" ? (
              <ThermalReceiptView sale={sale} settings={settings} />
            ) : (
              <A4InvoiceView sale={sale} settings={settings} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
