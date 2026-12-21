"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Ban,
  Download,
  Printer,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { PaginationBar } from "@/components/PaginationBar";
import { InvoicePrintModal } from "@/components/PrintableInvoice";
import {
  cn,
  daysAgoISO,
  formatDateTime,
  formatLKR,
  formatSaleQtyLabel,
  formatTimeOnly,
  todayISO,
  toSriLankaDateISO,
} from "@/lib/format";
import type { Sale, ShopSettings } from "@/types/pos";

type SortKey = "sold_at" | "invoice_number" | "total_amount" | "gross_profit";
type SortDir = "asc" | "desc";
type DatePreset = "today" | "yesterday" | "7d" | "30d" | "month" | "all" | "custom";

export default function SalesLedgerPage() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [loading, setLoading] = useState(true);

  // Default to TODAY ONLY
  const [preset, setPreset] = useState<DatePreset>("today");
  const [dateFrom, setDateFrom] = useState(todayISO());
  const [dateTo, setDateTo] = useState(todayISO());
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Sorting & Pagination
  const [sortKey, setSortKey] = useState<SortKey>("sold_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [previewSale, setPreviewSale] = useState<Sale | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (dateFrom) qs.set("from", dateFrom);
      if (dateTo) qs.set("to", dateTo);
      const [sRes, cfgRes] = await Promise.all([
        fetch(`/api/sales?${qs.toString()}`),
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

  // Reset to page 1 and clear selection when filters or sort order change
  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
  }, [dateFrom, dateTo, search, paymentFilter, statusFilter, sortKey, sortDir]);

  const applyPreset = (next: Exclude<DatePreset, "custom">) => {
    const today = todayISO();
    setPreset(next);
    if (next === "today") {
      setDateFrom(today);
      setDateTo(today);
    } else if (next === "yesterday") {
      const y = daysAgoISO(1);
      setDateFrom(y);
      setDateTo(y);
    } else if (next === "7d") {
      setDateFrom(daysAgoISO(6));
      setDateTo(today);
    } else if (next === "30d") {
      setDateFrom(daysAgoISO(29));
      setDateTo(today);
    } else if (next === "month") {
      setDateFrom(`${today.slice(0, 7)}-01`);
      setDateTo(today);
    } else {
      setDateFrom("");
      setDateTo("");
    }
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortedFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = sales.filter((s) => {
      // Extra client-side date guard in Sri Lanka local date (+05:30)
      const saleDay = toSriLankaDateISO(s.sold_at);
      if (dateFrom && saleDay < dateFrom) return false;
      if (dateTo && saleDay > dateTo) return false;
      if (paymentFilter !== "ALL" && s.payment_method !== paymentFilter)
        return false;
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.invoice_number.toLowerCase().includes(q) ||
        s.customer_name.toLowerCase().includes(q) ||
        (s.vehicle_no && s.vehicle_no.toLowerCase().includes(q)) ||
        (s.items || []).some((it) => it.product_name.toLowerCase().includes(q))
      );
    });

    const mult = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === "sold_at") {
        return (
          (new Date(a.sold_at).getTime() - new Date(b.sold_at).getTime()) * mult
        );
      }
      if (sortKey === "invoice_number") {
        return a.invoice_number.localeCompare(b.invoice_number) * mult;
      }
      if (sortKey === "total_amount") {
        return (a.total_amount - b.total_amount) * mult;
      }
      return (a.gross_profit - b.gross_profit) * mult;
    });
  }, [
    sales,
    dateFrom,
    dateTo,
    paymentFilter,
    statusFilter,
    search,
    sortKey,
    sortDir,
  ]);

  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedFiltered.slice(start, start + pageSize);
  }, [sortedFiltered, page, pageSize]);

  const summary = useMemo(() => {
    const valid = sortedFiltered.filter((s) => s.status === "completed");
    return {
      count: valid.length,
      revenue: valid.reduce((a, s) => a + s.total_amount, 0),
      profit: valid.reduce((a, s) => a + s.gross_profit, 0),
    };
  }, [sortedFiltered]);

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

  const handleDelete = async (sale: Sale) => {
    const msg =
      sale.status === "completed"
        ? `Permanently delete invoice ${sale.invoice_number} (${formatLKR(sale.total_amount)})?\n\nThis will remove the invoice completely and automatically restore deducted stock.`
        : `Permanently delete ${sale.status} invoice ${sale.invoice_number}?\n\nStock was already restored. This action cannot be undone.`;
    if (!window.confirm(msg)) return;

    setDeletingId(sale.id);
    try {
      const res = await fetch(`/api/sales/${sale.id}`, { method: "DELETE" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to delete invoice");
      toast.success(
        d.stock_restored
          ? `Deleted ${sale.invoice_number} and restored stock`
          : `Deleted ${sale.invoice_number}`
      );
      setSelectedIds((prev) => prev.filter((id) => id !== sale.id));
      await loadSales();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingId(null);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    if (
      !window.confirm(
        `Permanently delete ${count} selected invoice${count > 1 ? "s" : ""}?\n\nStock will be automatically restored for any active (completed) invoices. This cannot be undone.`
      )
    ) {
      return;
    }

    setBulkDeleting(true);
    let deleted = 0;
    let failed = 0;
    for (const id of selectedIds) {
      try {
        const res = await fetch(`/api/sales/${id}`, { method: "DELETE" });
        if (res.ok) deleted++;
        else failed++;
      } catch {
        failed++;
      }
    }
    setBulkDeleting(false);
    setSelectedIds([]);
    if (deleted > 0) {
      toast.success(
        `Deleted ${deleted} invoice${deleted > 1 ? "s" : ""}${failed > 0 ? ` (${failed} failed)` : ""}`
      );
    } else if (failed > 0) {
      toast.error("Failed to delete selected invoices");
    }
    await loadSales();
  };

  const allPageSelected =
    paginatedRows.length > 0 &&
    paginatedRows.every((s) => selectedIds.includes(s.id));

  const toggleSelectAllPage = () => {
    if (allPageSelected) {
      const pageIds = new Set(paginatedRows.map((s) => s.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        paginatedRows.forEach((s) => next.add(s.id));
        return Array.from(next);
      });
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const exportExcel = () => {
    if (sortedFiltered.length === 0) {
      toast.error("No sales in the active date filter to export");
      return;
    }
    // Exports the EXACT date-filtered & sorted rows in the exact active sort order
    const rows = sortedFiltered.map((s) => ({
      "Invoice #": s.invoice_number,
      Date: toSriLankaDateISO(s.sold_at),
      Time: formatTimeOnly(s.sold_at),
      "Date & Time": formatDateTime(s.sold_at),
      Customer: s.customer_name,
      "Vehicle No": s.vehicle_no || "",
      Items: (s.items || [])
        .map(
          (i) =>
            `${formatSaleQtyLabel(i.quantity, i.is_loose, i.pack_size)} ${i.product_name}`
        )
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
    const label =
      dateFrom && dateTo
        ? dateFrom === dateTo
          ? dateFrom
          : `${dateFrom}-to-${dateTo}`
        : "all-dates";
    XLSX.writeFile(wb, `Viscara-Sales-${label}-${sortKey}-${sortDir}.xlsx`);
    toast.success(`Exported ${rows.length} sorted sales to Excel`);
  };

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ArrowUpDown className="size-3 opacity-45" />;
    return sortDir === "asc" ? (
      <ArrowUp className="size-3 text-brand" />
    ) : (
      <ArrowDown className="size-3 text-brand" />
    );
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
              Defaults to today&apos;s sales — switch dates, sort by date or
              amount, reprint 80mm/A4 invoices, or export sorted Excel.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={handleBulkDelete}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-danger bg-danger px-4 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 className="size-4" />
                {bulkDeleting
                  ? "Deleting..."
                  : `Delete Selected (${selectedIds.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={exportExcel}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-4 text-xs font-semibold text-ink hover:border-brand hover:text-brand"
            >
              <Download className="size-4" />
              Export Excel ({sortedFiltered.length})
            </button>
          </div>
        </div>

        {/* Unified Date Presets, Filter & Sort Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "yesterday", label: "Yesterday" },
                  { id: "7d", label: "Last 7 Days" },
                  { id: "30d", label: "Last 30 Days" },
                  { id: "month", label: "This Month" },
                  { id: "all", label: "All Dates" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-semibold",
                    preset === p.id
                      ? "bg-[#141416] text-white"
                      : "bg-canvas text-ink-secondary hover:text-ink"
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setPreset("custom");
                  setDateFrom(e.target.value);
                }}
                aria-label="From date"
                className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 font-mono text-xs"
              />
              <span className="text-xs text-ink-muted">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setPreset("custom");
                  setDateTo(e.target.value);
                }}
                aria-label="To date"
                className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 border-t border-line pt-3">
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

            <select
              value={`${sortKey}:${sortDir}`}
              onChange={(e) => {
                const [k, d] = e.target.value.split(":") as [SortKey, SortDir];
                setSortKey(k);
                setSortDir(d);
              }}
              aria-label="Sort sales"
              className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-semibold text-ink"
            >
              <option value="sold_at:desc">Date: Newest First</option>
              <option value="sold_at:asc">Date: Oldest First</option>
              <option value="total_amount:desc">Total: High to Low</option>
              <option value="total_amount:asc">Total: Low to High</option>
              <option value="gross_profit:desc">Profit: High to Low</option>
              <option value="invoice_number:desc">Invoice #: Z to A</option>
              <option value="invoice_number:asc">Invoice #: A to Z</option>
            </select>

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

        {/* Invoices Table + Pagination */}
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                  <th className="w-10 px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectAllPage}
                      aria-label="Select all invoices on this page"
                      className="size-3.5 cursor-pointer rounded border-line accent-brand"
                    />
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("invoice_number")}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      Invoice # <SortIcon col="invoice_number" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("sold_at")}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      Date & Cashier <SortIcon col="sold_at" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Customer & Vehicle</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("total_amount")}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      Total (LKR) <SortIcon col="total_amount" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("gross_profit")}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      Profit <SortIcon col="gross_profit" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {loading ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-10 text-center text-ink-muted"
                    >
                      Loading invoices...
                    </td>
                  </tr>
                ) : paginatedRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-10 text-center text-ink-muted"
                    >
                      No invoices found for the selected date range.
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((sale) => (
                    <tr
                      key={sale.id}
                      className={cn(
                        "hover:bg-surface-subtle/60",
                        sale.status !== "completed" && "opacity-60",
                        selectedIds.includes(sale.id) && "bg-danger-soft/25"
                      )}
                    >
                      <td className="w-10 px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(sale.id)}
                          onChange={() => toggleSelectOne(sale.id)}
                          aria-label={`Select invoice ${sale.invoice_number}`}
                          className="size-3.5 cursor-pointer rounded border-line accent-brand"
                        />
                      </td>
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
                              {formatSaleQtyLabel(
                                it.quantity,
                                it.is_loose,
                                it.pack_size
                              )}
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
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-semibold text-brand hover:border-brand hover:bg-brand-soft/40"
                              title="Void invoice & restore stock (keeps voided record)"
                            >
                              <Ban className="size-3.5" />
                              Void
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={deletingId === sale.id}
                            onClick={() => handleDelete(sale)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-semibold text-danger hover:border-danger hover:bg-danger-soft disabled:opacity-50"
                            title="Permanently delete invoice (restores stock if completed)"
                          >
                            <Trash2 className="size-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <PaginationBar
            totalItems={sortedFiltered.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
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
