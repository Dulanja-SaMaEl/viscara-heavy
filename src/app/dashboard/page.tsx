"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Package,
  ShoppingCart,
  TrendingUp,
  Truck,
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
import { AppShell } from "@/components/AppShell";
import {
  daysAgoISO,
  formatLKR,
  formatLKRCompact,
  formatQty,
  todayISO,
} from "@/lib/format";
import type { ReportsSummary } from "@/types/pos";

export default function DashboardPage() {
  const [data, setData] = useState<ReportsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const from = daysAgoISO(30);
    const to = todayISO();
    fetch(`/api/reports?from=${from}&to=${to}`)
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">
              Shop Dashboard
            </h1>
            <p className="mt-0.5 text-sm text-ink-secondary">
              Last 30 days sales, profit margins, and live lubricant inventory
              health.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/purchases"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-subtle"
            >
              <Truck className="size-4 text-ink-secondary" />
              Record Restock (GRN)
            </Link>
            <Link
              href="/"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-xs font-bold text-white hover:bg-brand-hover"
            >
              <ShoppingCart className="size-4" />
              Open POS Counter
            </Link>
          </div>
        </div>

        {loading || !data ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-xl border border-line bg-surface"
              />
            ))}
          </div>
        ) : (
          <>
            {/* Top KPI Row */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
                  <span>30-Day Revenue</span>
                  <TrendingUp className="size-4 text-brand" />
                </div>
                <div className="mt-2 font-mono text-2xl font-extrabold text-ink tabular-nums">
                  {formatLKR(data.kpis.total_revenue)}
                </div>
                <div className="mt-1.5 text-xs text-ink-muted tabular-nums">
                  {data.kpis.invoice_count} completed invoices · Avg{" "}
                  {formatLKR(data.kpis.avg_ticket)}
                </div>
              </div>

              <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
                  <span>Gross Profit & Margin</span>
                  <BarChart3 className="size-4 text-profit" />
                </div>
                <div className="mt-2 font-mono text-2xl font-extrabold text-profit tabular-nums">
                  {formatLKR(data.kpis.gross_profit)}
                </div>
                <div className="mt-1.5 text-xs text-ink-muted tabular-nums">
                  {data.kpis.gross_margin_pct.toFixed(1)}% gross margin · Net{" "}
                  {formatLKR(data.kpis.net_profit)}
                </div>
              </div>

              <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
                  <span>Stock Retail Value</span>
                  <Package className="size-4 text-ink-secondary" />
                </div>
                <div className="mt-2 font-mono text-2xl font-extrabold text-ink tabular-nums">
                  {formatLKR(data.inventory_valuation.total_retail_value)}
                </div>
                <div className="mt-1.5 text-xs text-ink-muted tabular-nums">
                  Cost {formatLKRCompact(data.inventory_valuation.total_cost_value)} ·{" "}
                  {data.inventory_valuation.active_priced_skus} active SKUs
                </div>
              </div>

              <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
                  <span>Action Alerts</span>
                  <AlertTriangle className="size-4 text-danger" />
                </div>
                <div className="mt-2 flex items-baseline gap-3 font-mono tabular-nums">
                  <span className="text-2xl font-extrabold text-danger">
                    {data.inventory_valuation.low_stock_count}
                  </span>
                  <span className="text-xs font-semibold text-ink-secondary">
                    low/out stock
                  </span>
                </div>
                <div className="mt-1.5 text-xs text-ink-muted tabular-nums">
                  {data.inventory_valuation.pending_pricing_skus} Excel items
                  pending pricing
                </div>
              </div>
            </div>

            {/* Split Analysis: 70% Daily Sales Trend / 30% Category Mix */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-ink">
                      Daily Revenue vs Gross Profit
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Completed sales across the last 30 days (LKR)
                    </p>
                  </div>
                  <Link
                    href="/reports"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                  >
                    Full Reports <ArrowRight className="size-3.5" />
                  </Link>
                </div>

                <div className="mt-4 h-[270px] w-full">
                  {data.daily_trend.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-ink-muted">
                      No completed sales in the last 30 days yet.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.daily_trend}>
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
                          contentStyle={{
                            borderRadius: 10,
                            border: "1px solid #e6e2da",
                            fontSize: 12,
                          }}
                        />
                        <Bar
                          dataKey="revenue"
                          name="Revenue"
                          fill="#141416"
                          radius={[5, 5, 0, 0]}
                        />
                        <Bar
                          dataKey="profit"
                          name="Gross Profit"
                          fill="#c26a08"
                          radius={[5, 5, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Category Breakdown */}
              <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
                <h2 className="text-sm font-bold text-ink">
                  Category Performance
                </h2>
                <p className="text-xs text-ink-muted">
                  Share of revenue & gross margin
                </p>

                <div className="mt-4 flex flex-col gap-3">
                  {data.category_breakdown.length === 0 ? (
                    <p className="py-12 text-center text-xs text-ink-muted">
                      Sales by category will appear here.
                    </p>
                  ) : (
                    data.category_breakdown.map((cat) => {
                      const pct =
                        data.kpis.total_revenue > 0
                          ? (cat.revenue / data.kpis.total_revenue) * 100
                          : 0;
                      return (
                        <div key={cat.category}>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-ink">
                              {cat.category}
                            </span>
                            <span className="font-mono font-bold text-ink tabular-nums">
                              {formatLKR(cat.revenue)}
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-canvas">
                            <div
                              className="h-full rounded-full bg-brand"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                          <div className="mt-1 flex justify-between text-[11px] text-ink-muted tabular-nums">
                            <span>{pct.toFixed(1)}% share</span>
                            <span className="text-profit">
                              Margin {cat.margin_pct.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Two Operational Tables: Top Sellers & Low Stock */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink">
                    Top Selling Lubricants
                  </h2>
                  <Link
                    href="/reports"
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    See All
                  </Link>
                </div>

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line text-[11px] text-ink-muted">
                        <th className="py-2 font-semibold">Product</th>
                        <th className="py-2 text-right font-semibold">Qty</th>
                        <th className="py-2 text-right font-semibold">
                          Revenue
                        </th>
                        <th className="py-2 text-right font-semibold">
                          Profit
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {data.top_products.slice(0, 6).map((item) => (
                        <tr key={item.sku}>
                          <td className="py-2.5 pr-2">
                            <div className="font-semibold text-ink">
                              {item.product_name}
                            </div>
                            <div className="font-mono text-[10.5px] text-ink-muted">
                              {item.sku} · {item.brand}
                            </div>
                          </td>
                          <td className="py-2.5 text-right font-mono">
                            {formatQty(item.units_sold)}
                          </td>
                          <td className="py-2.5 text-right font-mono font-semibold">
                            {formatLKR(item.revenue)}
                          </td>
                          <td className="py-2.5 text-right font-mono font-semibold text-profit">
                            {formatLKR(item.profit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink">
                    Low Stock Reorder Watchlist
                  </h2>
                  <Link
                    href="/inventory"
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    Manage Stock
                  </Link>
                </div>

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line text-[11px] text-ink-muted">
                        <th className="py-2 font-semibold">Product</th>
                        <th className="py-2 text-right font-semibold">Stock</th>
                        <th className="py-2 text-right font-semibold">
                          Reorder
                        </th>
                        <th className="py-2 text-right font-semibold">
                          Buy Rate
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {data.low_stock_items.slice(0, 6).map((item) => (
                        <tr key={item.id}>
                          <td className="py-2.5 pr-2">
                            <div className="font-semibold text-ink">
                              {item.name}
                            </div>
                            <div className="font-mono text-[10.5px] text-ink-muted">
                              {item.sku} · {item.brand} · {item.pack_size}
                            </div>
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold text-danger">
                            {formatQty(item.current_stock, item.is_loose)}
                          </td>
                          <td className="py-2.5 text-right font-mono text-ink-muted">
                            {item.reorder_level}
                          </td>
                          <td className="py-2.5 text-right font-mono">
                            {formatLKR(item.purchase_price)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
