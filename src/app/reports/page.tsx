"use client";

import { useCallback, useEffect, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  BarChart3,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Layers,
  Package,
  Printer,
  Receipt,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { PaginationBar } from "@/components/PaginationBar";
import {
  cn,
  daysAgoISO,
  formatDateTime,
  formatLKR,
  formatQty,
  todayISO,
} from "@/lib/format";
import type { ReportsSummary, StockMovement } from "@/types/pos";

type ReportTab =
  | "overview"
  | "products"
  | "categories"
  | "inventory"
  | "movements"
  | "zreport";

export default function ReportsPage() {
  const [tab, setTab] = useState<ReportTab>("overview");
  const [dateFrom, setDateFrom] = useState(todayISO());
  const [dateTo, setDateTo] = useState(todayISO());
  const [report, setReport] = useState<ReportsSummary | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [prodPage, setProdPage] = useState(1);
  const [reorderPage, setReorderPage] = useState(1);
  const [movePage, setMovePage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [moveSortDir, setMoveSortDir] = useState<"desc" | "asc">("desc");

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, mRes] = await Promise.all([
        fetch(`/api/reports?from=${dateFrom}&to=${dateTo}`),
        fetch("/api/movements?limit=200"),
      ]);
      const [rData, mData] = await Promise.all([rRes.json(), mRes.json()]);
      setReport(rData);
      setMovements(mData.movements || []);
      setProdPage(1);
      setReorderPage(1);
      setMovePage(1);
    } catch {
      toast.error("Failed to generate reports");
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const applyPreset = (preset: "today" | "7d" | "30d" | "month") => {
    const today = todayISO();
    if (preset === "today") {
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === "7d") {
      setDateFrom(daysAgoISO(7));
      setDateTo(today);
    } else if (preset === "30d") {
      setDateFrom(daysAgoISO(30));
      setDateTo(today);
    } else {
      const first = `${today.slice(0, 7)}-01`;
      setDateFrom(first);
      setDateTo(today);
    }
  };

  const exportFullWorkbook = () => {
    if (!report) return;
    const wb = XLSX.utils.book_new();

    // 1. Executive Summary
    const summaryRows = [
      { Metric: "Report Period", Value: `${report.date_from} to ${report.date_to}` },
      { Metric: "Total Revenue (LKR)", Value: report.kpis.total_revenue },
      { Metric: "Total Cost of Goods Sold (LKR)", Value: report.kpis.total_cost },
      { Metric: "Gross Profit (LKR)", Value: report.kpis.gross_profit },
      { Metric: "Gross Margin %", Value: report.kpis.gross_margin_pct },
      { Metric: "Total Discounts (LKR)", Value: report.kpis.total_discounts },
      { Metric: "Shop Expenses (LKR)", Value: report.kpis.total_expenses },
      { Metric: "Net Profit (LKR)", Value: report.kpis.net_profit },
      { Metric: "Completed Invoices", Value: report.kpis.invoice_count },
      { Metric: "Voided Invoices", Value: report.kpis.voided_count },
      { Metric: "Average Invoice Value (LKR)", Value: report.kpis.avg_ticket },
      { Metric: "Inventory Cost Value (LKR)", Value: report.inventory_valuation.total_cost_value },
      { Metric: "Inventory Retail Value (LKR)", Value: report.inventory_valuation.total_retail_value },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), "Summary");

    // 2. Daily Sales Trend (sorted chronologically by date)
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        [...report.daily_trend].sort((a, b) => a.date.localeCompare(b.date))
      ),
      "Daily Sales"
    );

    // 3. Product Profit Report
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(report.top_products),
      "Product Profit"
    );

    // 4. Category Performance
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(report.category_breakdown),
      "Categories"
    );

    // 5. Inventory Valuation
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(report.inventory_valuation.by_category),
      "Inventory Valuation"
    );

    // 6. Low Stock Reorder Sheet
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        report.low_stock_items.map((p) => ({
          SKU: p.sku,
          Name: p.name,
          Brand: p.brand,
          Category: p.category,
          Pack: p.pack_size,
          "Current Stock": p.current_stock,
          "Reorder Level": p.reorder_level,
          "Buy Price (LKR)": p.purchase_price,
        }))
      ),
      "Low Stock Reorder"
    );

    // 7. Pending Pricing Items
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        report.pending_pricing_items.map((p) => ({
          SKU: p.sku,
          Name: p.name,
          Brand: p.brand,
          Category: p.category,
          Pack: p.pack_size,
          Remarks: p.remarks || "Needs supplier quote",
        }))
      ),
      "Pending Pricing"
    );

    // 8. Stock Movements (sorted by active sort direction)
    const sortedMovementsForExport = [...movements].sort((a, b) => {
      const diff =
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return moveSortDir === "asc" ? diff : -diff;
    });
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        sortedMovementsForExport.map((m) => ({
          Date: formatDateTime(m.created_at),
          SKU: m.sku,
          Product: m.product_name,
          Type: m.movement_type,
          Change: m.quantity_delta,
          Before: m.stock_before,
          After: m.stock_after,
          Ref: m.reference_id || "",
          Notes: m.notes || "",
        }))
      ),
      "Stock Movements"
    );

    XLSX.writeFile(
      wb,
      `Viscara-Full-Reports-${dateFrom}-to-${dateTo}.xlsx`
    );
    toast.success("Downloaded 8-sheet Viscara Business Report Workbook (.xlsx)");
  };

  const tabs: Array<{
    id: ReportTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "overview", label: "Sales & P&L", icon: TrendingUp },
    { id: "products", label: "Product Profit", icon: BarChart3 },
    { id: "categories", label: "Categories & Brands", icon: Layers },
    { id: "inventory", label: "Valuation & Reorder", icon: Package },
    { id: "movements", label: "Stock Audit Log", icon: ClipboardList },
    { id: "zreport", label: "Daily Z-Report", icon: Receipt },
  ];

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        {/* Page Header */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">
              All Reports & Business Analytics
            </h1>
            <p className="mt-0.5 text-sm text-ink-secondary">
              Sales, Profit & Loss, Category/Brand Breakdown, Stock Valuation,
              Reorder Alerts, Audit Trail, and Printable Z-Report.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-subtle"
            >
              <Printer className="size-4" />
              Print Active Report
            </button>
            <button
              type="button"
              onClick={exportFullWorkbook}
              disabled={!report}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
            >
              <FileSpreadsheet className="size-4" />
              Export All Reports (.xlsx)
            </button>
          </div>
        </div>

        {/* Unified Page-Level Date Range & Tab Control Bar */}
        <div className="no-print rounded-xl border border-line bg-surface p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "7d", label: "Last 7 Days" },
                  { id: "30d", label: "Last 30 Days" },
                  { id: "month", label: "This Month" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className="rounded-md border border-line bg-surface-subtle px-2.5 py-1.5 text-xs font-semibold text-ink-secondary hover:border-brand hover:text-brand"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Report start date"
                className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 font-mono text-xs"
              />
              <span className="text-xs text-ink-muted">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Report end date"
                className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 font-mono text-xs"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
            {tabs.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold",
                    tab === t.id
                      ? "bg-[#141416] text-white"
                      : "bg-canvas text-ink-secondary hover:text-ink"
                  )}
                >
                  <Icon className="size-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Print Header (visible only when printing) */}
        <div className="hidden border-b-2 border-black pb-3 print:block">
          <div className="text-lg font-extrabold uppercase">
            VISCARA LUBRICANT SHOP — BUSINESS REPORT
          </div>
          <div className="font-mono text-xs">
            Period: {dateFrom} to {dateTo} · Printed:{" "}
            {new Date().toLocaleString()}
          </div>
        </div>

        {loading || !report ? (
          <div className="h-64 animate-pulse rounded-xl border border-line bg-surface" />
        ) : (
          <>
            {/* TAB 1: SALES & P&L OVERVIEW */}
            {tab === "overview" && (
              <div className="flex flex-col gap-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs font-semibold text-ink-muted">
                      Total Revenue
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-extrabold text-ink tabular-nums">
                      {formatLKR(report.kpis.total_revenue)}
                    </div>
                    <div className="mt-1 text-xs text-ink-muted tabular-nums">
                      {report.kpis.invoice_count} invoices ·{" "}
                      {formatQty(report.kpis.units_sold)} units/L sold
                    </div>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs font-semibold text-ink-muted">
                      Cost of Goods Sold (COGS)
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-extrabold text-ink tabular-nums">
                      {formatLKR(report.kpis.total_cost)}
                    </div>
                    <div className="mt-1 text-xs text-ink-muted tabular-nums">
                      Discounts: {formatLKR(report.kpis.total_discounts)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs font-semibold text-ink-muted">
                      Gross Profit
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-extrabold text-profit tabular-nums">
                      {formatLKR(report.kpis.gross_profit)}
                    </div>
                    <div className="mt-1 text-xs text-profit tabular-nums">
                      Margin: {report.kpis.gross_margin_pct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs font-semibold text-ink-muted">
                      Net Profit (After Expenses)
                    </div>
                    <div
                      className={cn(
                        "mt-1.5 font-mono text-2xl font-extrabold tabular-nums",
                        report.kpis.net_profit >= 0
                          ? "text-profit"
                          : "text-danger"
                      )}
                    >
                      {formatLKR(report.kpis.net_profit)}
                    </div>
                    <div className="mt-1 text-xs text-ink-muted tabular-nums">
                      Expenses: {formatLKR(report.kpis.total_expenses)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <div className="rounded-xl border border-line bg-surface p-5">
                    <h2 className="text-sm font-bold text-ink">
                      Daily Revenue, Cost & Profit Trend
                    </h2>
                    <div className="mt-4 h-[280px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={report.daily_trend}>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#e6e2da"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="date"
                            tick={{ fontSize: 11, fill: "#7c7a74" }}
                            tickFormatter={(v) => String(v).slice(5)}
                          />
                          <YAxis
                            tick={{ fontSize: 11, fill: "#7c7a74" }}
                            tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                          />
                          <Tooltip
                            formatter={(val: number) => formatLKR(val)}
                          />
                          <Bar
                            dataKey="revenue"
                            name="Revenue"
                            fill="#141416"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="profit"
                            name="Gross Profit"
                            fill="#0f766e"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="rounded-xl border border-line bg-surface p-5">
                    <h2 className="text-sm font-bold text-ink">
                      Payment Method Breakdown
                    </h2>
                    <div className="mt-4 flex flex-col gap-3">
                      {report.payment_breakdown.map((pm) => {
                        const pct =
                          report.kpis.total_revenue > 0
                            ? (pm.amount / report.kpis.total_revenue) * 100
                            : 0;
                        return (
                          <div
                            key={pm.method}
                            className="rounded-lg border border-line bg-surface-subtle p-3"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold capitalize text-ink">
                                {pm.method.replace("_", " ")}
                              </span>
                              <span className="font-mono font-bold text-ink tabular-nums">
                                {formatLKR(pm.amount)}
                              </span>
                            </div>
                            <div className="mt-1 flex justify-between text-[11px] text-ink-muted tabular-nums">
                              <span>{pm.count} invoices</span>
                              <span>{pct.toFixed(1)}%</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: PRODUCT PROFITABILITY */}
            {tab === "products" && (
              <div className="overflow-hidden rounded-xl border border-line bg-surface">
                <div className="border-b border-line px-5 py-3.5">
                  <h2 className="text-sm font-bold text-ink">
                    Product-Level Revenue, Cost & Profit Report
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                        <th className="px-4 py-3">SKU</th>
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3 text-right">Units/L</th>
                        <th className="px-4 py-3 text-right">Revenue</th>
                        <th className="px-4 py-3 text-right">COGS</th>
                        <th className="px-4 py-3 text-right">Gross Profit</th>
                        <th className="px-4 py-3 text-right">Margin %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {report.top_products.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="px-4 py-10 text-center text-ink-muted"
                          >
                            No product sales in selected date range.
                          </td>
                        </tr>
                      ) : (
                        report.top_products
                          .slice((prodPage - 1) * pageSize, prodPage * pageSize)
                          .map((p) => (
                          <tr key={p.sku} className="hover:bg-surface-subtle/60">
                            <td className="px-4 py-3 font-mono font-semibold text-ink-secondary">
                              {p.sku}
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-bold text-ink">
                                {p.product_name}
                              </div>
                              <div className="text-[11px] text-ink-muted">
                                {p.brand}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-ink-secondary">
                              {p.category}
                            </td>
                            <td className="px-4 py-3 text-right font-mono">
                              {formatQty(p.units_sold)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold">
                              {formatLKR(p.revenue)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-ink-secondary">
                              {formatLKR(p.cost)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-profit">
                              {formatLKR(p.profit)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold">
                              {p.margin_pct.toFixed(1)}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  totalItems={report.top_products.length}
                  page={prodPage}
                  pageSize={pageSize}
                  onPageChange={setProdPage}
                  onPageSizeChange={setPageSize}
                />
              </div>
            )}

            {/* TAB 3: CATEGORIES & BRANDS */}
            {tab === "categories" && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="overflow-hidden rounded-xl border border-line bg-surface">
                  <div className="border-b border-line px-5 py-3.5">
                    <h2 className="text-sm font-bold text-ink">
                      Sales by Lubricant Category
                    </h2>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3 text-right">Qty</th>
                        <th className="px-4 py-3 text-right">Revenue</th>
                        <th className="px-4 py-3 text-right">Profit</th>
                        <th className="px-4 py-3 text-right">Margin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {report.category_breakdown.map((c) => (
                        <tr key={c.category}>
                          <td className="px-4 py-3 font-bold text-ink">
                            {c.category}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">
                            {formatQty(c.units)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold">
                            {formatLKR(c.revenue)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-profit">
                            {formatLKR(c.profit)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">
                            {c.margin_pct.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="overflow-hidden rounded-xl border border-line bg-surface">
                  <div className="border-b border-line px-5 py-3.5">
                    <h2 className="text-sm font-bold text-ink">
                      Top Performing Brands
                    </h2>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                        <th className="px-4 py-3">Brand</th>
                        <th className="px-4 py-3 text-right">Qty</th>
                        <th className="px-4 py-3 text-right">Revenue</th>
                        <th className="px-4 py-3 text-right">Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {report.brand_breakdown.map((b) => (
                        <tr key={b.brand}>
                          <td className="px-4 py-3 font-bold text-ink">
                            {b.brand}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">
                            {formatQty(b.units)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold">
                            {formatLKR(b.revenue)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-profit">
                            {formatLKR(b.profit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 4: INVENTORY VALUATION, REORDER & PENDING PRICING */}
            {tab === "inventory" && (
              <div className="flex flex-col gap-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs font-semibold text-ink-muted">
                      Stock Value at Cost
                    </div>
                    <div className="mt-1.5 font-mono text-xl font-extrabold text-ink tabular-nums">
                      {formatLKR(report.inventory_valuation.total_cost_value)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs font-semibold text-ink-muted">
                      Stock Value at Retail
                    </div>
                    <div className="mt-1.5 font-mono text-xl font-extrabold text-ink tabular-nums">
                      {formatLKR(report.inventory_valuation.total_retail_value)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs font-semibold text-ink-muted">
                      Potential Stock Profit
                    </div>
                    <div className="mt-1.5 font-mono text-xl font-extrabold text-profit tabular-nums">
                      {formatLKR(report.inventory_valuation.potential_profit)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs font-semibold text-ink-muted">
                      Low / Pending SKUs
                    </div>
                    <div className="mt-1.5 font-mono text-xl font-extrabold text-danger tabular-nums">
                      {report.inventory_valuation.low_stock_count} low ·{" "}
                      {report.inventory_valuation.pending_pricing_skus} unpriced
                    </div>
                  </div>
                </div>

                {/* Category Valuation Table */}
                <div className="overflow-hidden rounded-xl border border-line bg-surface">
                  <div className="border-b border-line px-5 py-3.5">
                    <h2 className="text-sm font-bold text-ink">
                      Inventory Valuation by Category
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3 text-right">SKUs</th>
                          <th className="px-4 py-3 text-right">Units/L On Hand</th>
                          <th className="px-4 py-3 text-right">Cost Value</th>
                          <th className="px-4 py-3 text-right">Retail Value</th>
                          <th className="px-4 py-3 text-right">Low Stock SKUs</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line tabular-nums">
                        {report.inventory_valuation.by_category.map((row) => (
                          <tr key={row.category}>
                            <td className="px-4 py-3 font-bold text-ink">
                              {row.category}
                            </td>
                            <td className="px-4 py-3 text-right font-mono">
                              {row.skus}
                            </td>
                            <td className="px-4 py-3 text-right font-mono">
                              {formatQty(row.units)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono">
                              {formatLKR(row.cost_value)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold">
                              {formatLKR(row.retail_value)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-danger">
                              {row.low_stock}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Reorder Purchase List */}
                <div className="overflow-hidden rounded-xl border border-line bg-surface">
                  <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="size-4 text-danger" />
                      <h2 className="text-sm font-bold text-ink">
                        Reorder List ({report.low_stock_items.length} items at or
                        below reorder level)
                      </h2>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                          <th className="px-4 py-2.5">SKU</th>
                          <th className="px-4 py-2.5">Item</th>
                          <th className="px-4 py-2.5">Category</th>
                          <th className="px-4 py-2.5 text-right">Current</th>
                          <th className="px-4 py-2.5 text-right">Reorder At</th>
                          <th className="px-4 py-2.5 text-right">Est. Buy Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line tabular-nums">
                        {report.low_stock_items
                          .slice((reorderPage - 1) * pageSize, reorderPage * pageSize)
                          .map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-2.5 font-mono text-ink-secondary">
                              {p.sku}
                            </td>
                            <td className="px-4 py-2.5 font-semibold text-ink">
                              {p.name} ({p.brand})
                            </td>
                            <td className="px-4 py-2.5 text-ink-secondary">
                              {p.category}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold text-danger">
                              {formatQty(p.current_stock, p.is_loose)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono">
                              {p.reorder_level}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono">
                              {formatLKR(p.purchase_price)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <PaginationBar
                    totalItems={report.low_stock_items.length}
                    page={reorderPage}
                    pageSize={pageSize}
                    onPageChange={setReorderPage}
                    onPageSizeChange={setPageSize}
                  />
                </div>
              </div>
            )}

            {/* TAB 5: STOCK MOVEMENT AUDIT LOG */}
            {tab === "movements" && (
              <div className="overflow-hidden rounded-xl border border-line bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
                  <h2 className="text-sm font-bold text-ink">
                    Stock Movement Audit Trail (Latest {movements.length} events)
                  </h2>
                  <select
                    value={moveSortDir}
                    onChange={(e) => {
                      setMoveSortDir(e.target.value as "desc" | "asc");
                      setMovePage(1);
                    }}
                    aria-label="Sort stock movements by date"
                    className="no-print h-8 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-semibold"
                  >
                    <option value="desc">Date: Newest First</option>
                    <option value="asc">Date: Oldest First</option>
                  </select>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                        <th className="px-4 py-3">Date & Time</th>
                        <th className="px-4 py-3">SKU & Product</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3 text-right">Change</th>
                        <th className="px-4 py-3 text-right">Before → After</th>
                        <th className="px-4 py-3">Ref / Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {[...movements]
                        .sort((a, b) => {
                          const diff =
                            new Date(a.created_at).getTime() -
                            new Date(b.created_at).getTime();
                          return moveSortDir === "asc" ? diff : -diff;
                        })
                        .slice((movePage - 1) * pageSize, movePage * pageSize)
                        .map((m) => (
                        <tr key={m.id}>
                          <td className="px-4 py-2.5 text-ink-secondary">
                            {formatDateTime(m.created_at)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="font-mono text-[11px] text-ink-muted">
                              {m.sku}
                            </span>{" "}
                            <span className="font-semibold text-ink">
                              {m.product_name}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="rounded bg-canvas px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase text-ink-secondary">
                              {m.movement_type.replace("_", " ")}
                            </span>
                          </td>
                          <td
                            className={cn(
                              "px-4 py-2.5 text-right font-mono font-bold",
                              m.quantity_delta >= 0
                                ? "text-profit"
                                : "text-danger"
                            )}
                          >
                            {m.quantity_delta >= 0 ? "+" : ""}
                            {formatQty(m.quantity_delta)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-ink-secondary">
                            {formatQty(m.stock_before)} →{" "}
                            <strong className="text-ink">
                              {formatQty(m.stock_after)}
                            </strong>
                          </td>
                          <td className="px-4 py-2.5 text-ink-muted">
                            {m.reference_id ? `${m.reference_id} — ` : ""}
                            {m.notes}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  totalItems={movements.length}
                  page={movePage}
                  pageSize={pageSize}
                  onPageChange={setMovePage}
                  onPageSizeChange={setPageSize}
                />
              </div>
            )}

            {/* TAB 6: PRINTABLE DAILY Z-REPORT */}
            {tab === "zreport" && (
              <div className="mx-auto w-full max-w-xl rounded-xl border border-line bg-white p-6 shadow-sm print:border-none print:shadow-none">
                <div className="flex items-start justify-between border-b-2 border-[#141416] pb-4">
                  <div>
                    <div className="text-lg font-extrabold tracking-tight uppercase text-ink">
                      VISCARA END-OF-DAY Z-REPORT
                    </div>
                    <div className="mt-0.5 font-mono text-xs text-ink-secondary">
                      Business Date: {report.z_report.date}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-hover"
                  >
                    <Printer className="size-3.5" />
                    Print Z-Report
                  </button>
                </div>

                <div className="mt-5 flex flex-col gap-2.5 font-mono text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span>Completed Invoices</span>
                    <span className="font-bold">
                      {report.z_report.completed_invoices}
                    </span>
                  </div>
                  <div className="flex justify-between text-danger">
                    <span>Voided Invoices</span>
                    <span className="font-bold">
                      {report.z_report.voided_invoices}
                    </span>
                  </div>

                  <div className="my-1 border-t border-dashed border-line-strong" />

                  <div className="flex justify-between">
                    <span>Gross Sales</span>
                    <span>{formatLKR(report.z_report.gross_sales)}</span>
                  </div>
                  <div className="flex justify-between text-danger">
                    <span>Discounts Given</span>
                    <span>- {formatLKR(report.z_report.discounts)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tax Collected</span>
                    <span>{formatLKR(report.z_report.tax)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-extrabold text-ink">
                    <span>NET SALES</span>
                    <span>{formatLKR(report.z_report.net_sales)}</span>
                  </div>

                  <div className="my-1 border-t border-dashed border-line-strong" />

                  <div className="flex justify-between text-ink-secondary">
                    <span>Cost of Goods Sold</span>
                    <span>{formatLKR(report.z_report.cogs)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-profit">
                    <span>Day Gross Profit</span>
                    <span>{formatLKR(report.z_report.gross_profit)}</span>
                  </div>

                  <div className="my-1 border-t border-dashed border-line-strong" />
                  <div className="text-[11px] font-bold uppercase text-ink-muted">
                    Tender Breakdown
                  </div>

                  <div className="flex justify-between">
                    <span>Cash Sales</span>
                    <span>{formatLKR(report.z_report.cash_sales)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Card Sales</span>
                    <span>{formatLKR(report.z_report.card_sales)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Bank Transfer / QR</span>
                    <span>
                      {formatLKR(report.z_report.bank_transfer_sales)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Credit Sales</span>
                    <span>{formatLKR(report.z_report.credit_sales)}</span>
                  </div>
                  <div className="flex justify-between text-danger">
                    <span>Shop Cash Expenses</span>
                    <span>- {formatLKR(report.z_report.expenses_today)}</span>
                  </div>

                  <div className="mt-2 flex justify-between rounded-lg bg-canvas p-3 text-sm font-extrabold text-ink">
                    <span>EXPECTED CASH IN DRAWER</span>
                    <span>
                      {formatLKR(report.z_report.expected_cash_in_drawer)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
