"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { Ban, Download, Printer, Search } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { InvoicePrintModal } from "@/components/PrintableInvoice";
import {
  cn,
  daysAgoISO,
  formatDateTime,
  formatLKR,
  formatQty,
  todayISO,
} from "@/lib/format";
import type { Sale, ShopSettings } from "@/types/pos";

export default function SalesLedgerPage() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const [dateFrom, setDateFrom] = useState(daysAgoISO(30));
  const [dateTo, setDateTo] = useState(todayISO());
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [previewSale, setPreviewSale] = useState<Sale | null>(null);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, cfgRes] = await Promise.all([
        fetch(`/api/sales?from=${dateFrom}&to=${dateTo}`),
        fetch("/api/settings"),
      ]);
      const [sData, cfgData] = await Promise.all([sRes.json(), cfgRes.json()]);
      setSales(sData.sales || []);
      setSettings(cfgData.settings || null);
    } catch {
      toast.error("Failed to load sales history");
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (paymentFilter !== "ALL" && s.payment_method !== paymentFilter)
        return false;
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.invoice_number.toLowerCase().includes(q) ||
        s.customer_name.toLowerCase().includes(q) ||
        (s.vehicle_no && s.vehicle_no.toLowerCase().includes(q)) ||
        (s.items || []).some((it) =>
          it.product_name.toLowerCase().includes(q)
        )
      );
    });
  }, [sales, paymentFilter, statusFilter, search]);

  const summary = useMemo(() => {
    const valid = filtered.filter((s) => s.status === "completed");
    return {
      count: valid.length,
      revenue: valid.reduce((a, s) => a + s.total_amount, 0),
      profit: valid.reduce((a, s) => a + s.gross_profit, 0),
    };
  }, [filtered]);

  const handleVoid = async (sale: Sale) => {
    const reason = window.prompt(
      `Void invoice ${sale.invoice_number}? Stock will be restored automatically.\nEnter reason:`,
      "Customer returned / billing error"
    );
    if (reason === null) return;
    try {
      const res = await fetch(`/api/sales/${sale.id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to void invoice");
      toast.success(`Invoice ${sale.invoice_number} voided and stock restored`);
      await loadSales();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Void failed");
    }
  };

  const exportExcel = () => {
    const rows = filtered.map((s) => ({
      "Invoice #": s.invoice_number,
      Date: formatDateTime(s.sold_at),
      Customer: s.customer_name,
      "Vehicle No": s.vehicle_no || "",
      Items: (s.items || [])
        .map((i) => `${formatQty(i.quantity, i.is_loose)}x ${i.product_name}`)
        .join("; "),
      Payment: s.payment_method,
      Status: s.status,
      "Subtotal (LKR)": s.subtotal,
      "Discount (LKR)": s.discount_amount,
      "Total (LKR)": s.total_amount,
      "Cost (LKR)": s.total_cost,
      "Gross Profit (LKR)": s.gross_profit,
      Cashier: s.cashier_name,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "SalesLog");
    XLSX.writeFile(wb, `Viscara-Sales-${dateFrom}-to-${dateTo}.xlsx`);
    toast.success("Exported Sales Ledger to Excel");
  };

  return (
    <AppShell>
      <div className="no-print flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">
              Sales & Invoices (SalesLog)
            </h1>
            <p className="mt-0.5 text-sm text-ink-secondary">
              Search invoices by number or vehicle plate, reprint 80mm/A4
              receipts, or void with automatic stock restoration.
            </p>
          </div>
          <button
            type="button"
            onClick={exportExcel}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-4 text-xs font-semibold text-ink hover:bg-surface-subtle"
          >
            <Download className="size-4" />
            Export Excel
          </button>
        </div>

        {/* Unified Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-line bg-surface p-3.5 shadow-2xs">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice #, vehicle plate, customer, or product..."
              className="h-9 w-full rounded-lg border border-line bg-surface-subtle pr-3 pl-9 text-xs"
            />
          </div>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 font-mono text-xs"
          />
          <span className="text-xs text-ink-muted">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 font-mono text-xs"
          />

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            aria-label="Filter payment method"
            className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-semibold"
          >
            <option value="ALL">All Payments</option>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="bank_transfer">Bank / QR</option>
            <option value="credit">Credit</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter status"
            className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-semibold"
          >
            <option value="ALL">All Status</option>
            <option value="completed">Completed</option>
            <option value="voided">Voided</option>
          </select>
        </div>

        {/* Compact Summary Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-surface px-4 py-3">
            <div className="text-[11px] font-semibold text-ink-muted">
              Completed Invoices
            </div>
            <div className="mt-1 font-mono text-xl font-extrabold text-ink tabular-nums">
              {summary.count}
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface px-4 py-3">
            <div className="text-[11px] font-semibold text-ink-muted">
              Filtered Revenue
            </div>
            <div className="mt-1 font-mono text-xl font-extrabold text-ink tabular-nums">
              {formatLKR(summary.revenue)}
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface px-4 py-3">
            <div className="text-[11px] font-semibold text-ink-muted">
              Filtered Gross Profit
            </div>
            <div className="mt-1 font-mono text-xl font-extrabold text-profit tabular-nums">
              {formatLKR(summary.profit)}
            </div>
          </div>
        </div>

        {/* Invoices Table */}
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Date & Cashier</th>
                  <th className="px-4 py-3">Customer & Vehicle</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Total (LKR)</th>
                  <th className="px-4 py-3 text-right">Profit</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-ink-muted"
                    >
                      Loading invoices...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-ink-muted"
                    >
                      No invoices found for the selected range.
                    </td>
                  </tr>
                ) : (
                  filtered.map((sale) => (
                    <tr
                      key={sale.id}
                      className={cn(
                        "hover:bg-surface-subtle/60",
                        sale.status !== "completed" && "opacity-60"
                      )}
                    >
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-ink">
                          {sale.invoice_number}
                        </div>
                        {sale.status !== "completed" && (
                          <span className="mt-0.5 inline-block rounded bg-danger-soft px-1.5 py-0.5 text-[10px] font-bold text-danger uppercase">
                            {sale.status}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">
                        <div>{formatDateTime(sale.sold_at)}</div>
                        <div className="text-[10.5px] text-ink-muted">
                          {sale.cashier_name}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink">
                          {sale.customer_name}
                        </div>
                        {sale.vehicle_no && (
                          <span className="mt-0.5 inline-block rounded bg-canvas px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-ink-secondary">
                            {sale.vehicle_no}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">
                        {(sale.items || []).slice(0, 3).map((it) => (
                          <div key={it.id} className="truncate text-[11px]">
                            <span className="font-mono font-semibold text-ink">
                              {formatQty(it.quantity, it.is_loose)}
                              {it.is_loose ? "L" : "x"}
                            </span>{" "}
                            {it.product_name}
                          </div>
                        ))}
                        {(sale.items || []).length > 3 && (
                          <div className="text-[10.5px] text-ink-muted">
                            +{(sale.items || []).length - 3} more items
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 capitalize text-ink-secondary">
                        {sale.payment_method.replace("_", " ")}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-ink">
                        {formatLKR(sale.total_amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-profit">
                        {formatLKR(sale.gross_profit)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewSale(sale)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-white px-2.5 text-[11px] font-semibold text-ink hover:border-brand hover:text-brand"
                          >
                            <Printer className="size-3.5" />
                            Print
                          </button>
                          {sale.status === "completed" && (
                            <button
                              type="button"
                              onClick={() => handleVoid(sale)}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-semibold text-danger hover:border-danger hover:bg-danger-soft"
                              title="Void invoice & restore stock"
                            >
                              <Ban className="size-3.5" />
                              Void
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {previewSale && settings && (
        <InvoicePrintModal
          sale={previewSale}
          settings={settings}
          onClose={() => setPreviewSale(null)}
        />
      )}
    </AppShell>
  );
}
