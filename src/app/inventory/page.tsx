"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  ArrowUpDown,
  Download,
  Edit3,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { PaginationBar } from "@/components/PaginationBar";
import {
  calcMarkupPct,
  cn,
  formatLKR,
  formatQty,
} from "@/lib/format";
import { PRODUCT_CATEGORIES, type Product } from "@/types/pos";

const EMPTY_FORM = {
  sku: "",
  name: "",
  brand: "",
  category: "Motorcycle Oil",
  subcategory: "",
  viscosity_grade: "",
  pack_size: "1L",
  unit: "bottle",
  is_loose: false,
  purchase_price: "0",
  selling_price: "0",
  min_selling_price: "",
  current_stock: "0",
  reorder_level: "3",
  remarks: "",
  stock_parent_id: "",
  stock_deduct_multiplier: "1",
};

export default function InventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "pending" | "low" | "out" | "loose" | "bage"
  >("all");
  const [sortBy, setSortBy] = useState<
    "sku_asc" | "name_asc" | "sell_desc" | "sell_asc" | "stock_asc" | "stock_desc"
  >("sku_asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Modals
  const [editing, setEditing] = useState<Product | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [adjustDelta, setAdjustDelta] = useState("10");
  const [adjustType, setAdjustType] = useState<
    "adjustment_in" | "adjustment_out" | "opening_stock"
  >("adjustment_in");
  const [adjustNotes, setAdjustNotes] = useState("");

  const loadProducts = useCallback(async () => {
    try {
      const res = await fetch("/api/products");
      const d = await res.json();
      setProducts(d.products || []);
    } catch {
      toast.error("Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const counts = useMemo(() => {
    const active = products.filter((p) => p.pricing_status === "active");
    return {
      total: products.length,
      active: active.length,
      pending: products.filter((p) => p.pricing_status === "pending_pricing")
        .length,
      low: active.filter(
        (p) =>
          !p.stock_parent_id &&
          p.current_stock > 0 &&
          p.current_stock <= p.reorder_level
      ).length,
      out: active.filter((p) => !p.stock_parent_id && p.current_stock <= 0)
        .length,
      loose: products.filter((p) => p.is_loose).length,
      bage: products.filter(
        (p) => Boolean(p.stock_parent_id) || p.subcategory === "Bage / Kala"
      ).length,
    };
  }, [products]);

  const looseBarrels = useMemo(
    () => products.filter((p) => p.is_loose && !p.stock_parent_id),
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (category !== "ALL" && p.category !== category) return false;
      if (statusFilter === "active" && p.pricing_status !== "active")
        return false;
      if (statusFilter === "pending" && p.pricing_status !== "pending_pricing")
        return false;
      if (
        statusFilter === "low" &&
        !(
          !p.stock_parent_id &&
          p.pricing_status === "active" &&
          p.current_stock > 0 &&
          p.current_stock <= p.reorder_level
        )
      )
        return false;
      if (
        statusFilter === "out" &&
        !(
          !p.stock_parent_id &&
          p.pricing_status === "active" &&
          p.current_stock <= 0
        )
      )
        return false;
      if (statusFilter === "loose" && !p.is_loose) return false;
      if (
        statusFilter === "bage" &&
        !p.stock_parent_id &&
        p.subcategory !== "Bage / Kala"
      )
        return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (p.viscosity_grade && p.viscosity_grade.toLowerCase().includes(q)) ||
        (p.remarks && p.remarks.toLowerCase().includes(q))
      );
    });

    const effStock = (p: Product) =>
      p.stock_parent_id ? Number(p.parent_stock ?? 0) : p.current_stock;

    return [...list].sort((a, b) => {
      if (sortBy === "name_asc") return a.name.localeCompare(b.name);
      if (sortBy === "sell_desc") return b.selling_price - a.selling_price;
      if (sortBy === "sell_asc") return a.selling_price - b.selling_price;
      if (sortBy === "stock_asc") return effStock(a) - effStock(b);
      if (sortBy === "stock_desc") return effStock(b) - effStock(a);
      return a.sku.localeCompare(b.sku);
    });
  }, [products, category, statusFilter, search, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [category, statusFilter, search, sortBy]);

  const paginatedProducts = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      sku: `VIS-${String(products.length + 1).padStart(3, "0")}`,
    });
    setShowCreate(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      brand: p.brand,
      category: p.category,
      subcategory: p.subcategory || "",
      viscosity_grade: p.viscosity_grade || "",
      pack_size: p.pack_size,
      unit: p.unit,
      is_loose: p.is_loose,
      purchase_price: String(p.purchase_price),
      selling_price: String(p.selling_price),
      min_selling_price:
        p.min_selling_price !== null ? String(p.min_selling_price) : "",
      current_stock: String(p.current_stock),
      reorder_level: String(p.reorder_level),
      remarks: p.remarks || "",
      stock_parent_id: p.stock_parent_id || "",
      stock_deduct_multiplier: String(p.stock_deduct_multiplier ?? 1),
    });
    setShowCreate(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        sku: form.sku.trim().toUpperCase(),
        name: form.name.trim(),
        brand: form.brand.trim() || "Generic",
        category: form.category,
        subcategory: form.subcategory.trim(),
        viscosity_grade: form.viscosity_grade.trim() || null,
        pack_size: form.pack_size.trim() || "1L",
        unit: form.unit.trim() || "bottle",
        is_loose: form.is_loose,
        purchase_price: Number(form.purchase_price) || 0,
        selling_price: Number(form.selling_price) || 0,
        min_selling_price: form.min_selling_price
          ? Number(form.min_selling_price)
          : null,
        current_stock: Number(form.current_stock) || 0,
        reorder_level: Number(form.reorder_level) || 3,
        remarks: form.remarks.trim() || null,
        stock_parent_id: form.stock_parent_id || null,
        stock_deduct_multiplier: form.stock_parent_id
          ? Number(form.stock_deduct_multiplier) || 1
          : 1,
      };

      const res = editing
        ? await fetch(`/api/products/${editing.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/products", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save product");
      toast.success(editing ? "Product updated" : "Product added to catalog");
      setShowCreate(false);
      await loadProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleStockAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    const raw = Math.abs(Number(adjustDelta) || 0);
    if (raw <= 0) {
      toast.error("Enter a positive quantity");
      return;
    }
    const delta = adjustType === "adjustment_out" ? -raw : raw;
    try {
      const res = await fetch(`/api/products/${adjusting.id}/stock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          delta,
          movement_type: adjustType,
          notes: adjustNotes.trim() || "Manual inventory adjustment",
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Adjustment failed");
      toast.success(
        `Stock updated: ${d.stock_before} → ${d.stock_after}`
      );
      setAdjusting(null);
      setAdjustNotes("");
      await loadProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to adjust");
    }
  };

  const exportExcel = () => {
    const rows = filtered.map((p) => ({
      SKU: p.sku,
      "Item Name": p.name,
      Brand: p.brand,
      Category: p.category,
      Grade: p.viscosity_grade || "",
      "Pack Size": p.pack_size,
      "Loose Oil": p.is_loose ? "Yes" : "No",
      "Purchase Price (LKR)": p.purchase_price,
      "Selling Price (LKR)": p.selling_price,
      "Markup %": Number(calcMarkupPct(p.purchase_price, p.selling_price).toFixed(1)),
      "Unit Profit (LKR)": Number((p.selling_price - p.purchase_price).toFixed(2)),
      "Floor Price (LKR)": p.min_selling_price ?? "",
      "Current Stock": p.current_stock,
      "Reorder Level": p.reorder_level,
      Status: p.pricing_status === "active" ? "Active" : "Pending Pricing",
      Remarks: p.remarks || "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Viscara Price List");
    XLSX.writeFile(wb, `Viscara-Inventory-Pricing-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success("Exported Excel price list");
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">
              Inventory & 2026 Price Matrix
            </h1>
            <p className="mt-0.5 text-sm text-ink-secondary">
              {counts.total} SKUs imported from Viscara 2026 catalog ·{" "}
              {counts.active} priced · {counts.pending} pending market pricing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportExcel}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-subtle"
            >
              <Download className="size-4" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-bold text-white hover:bg-brand-hover"
            >
              <Plus className="size-4" />
              Add Product
            </button>
          </div>
        </div>

        {/* Unified Control Bar */}
        <div className="rounded-xl border border-line bg-surface p-4 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, product name, brand, viscosity grade, or remarks..."
                className="h-10 w-full rounded-lg border border-line bg-surface-subtle pr-3 pl-9 text-sm text-ink focus:border-brand focus:bg-white"
              />
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter category"
              className="h-10 rounded-lg border border-line bg-surface-subtle px-3 text-xs font-semibold text-ink"
            >
              <option value="ALL">All Categories</option>
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort inventory"
              className="h-10 rounded-lg border border-line bg-surface-subtle px-3 text-xs font-semibold text-ink"
            >
              <option value="sku_asc">Sort: SKU (A–Z)</option>
              <option value="name_asc">Sort: Name (A–Z)</option>
              <option value="sell_desc">Price: High to Low</option>
              <option value="sell_asc">Price: Low to High</option>
              <option value="stock_asc">Stock: Low to High</option>
              <option value="stock_desc">Stock: High to Low</option>
            </select>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: `All (${counts.total})` },
                { id: "active", label: `Priced (${counts.active})` },
                { id: "pending", label: `Pending Pricing (${counts.pending})` },
                { id: "low", label: `Low Stock (${counts.low})` },
                { id: "out", label: `Out of Stock (${counts.out})` },
                { id: "loose", label: `Loose Oils (${counts.loose})` },
                { id: "bage", label: `Bage / Kala (${counts.bage})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold",
                  statusFilter === tab.id
                    ? "bg-[#141416] text-white"
                    : "bg-canvas text-ink-secondary hover:text-ink"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Product & Spec</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Buy (LKR)</th>
                  <th className="px-4 py-3 text-right">Markup</th>
                  <th className="px-4 py-3 text-right">Sell (LKR)</th>
                  <th className="px-4 py-3 text-right">Unit Profit</th>
                  <th className="px-4 py-3 text-right">Stock</th>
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
                      Loading Viscara catalog...
                    </td>
                  </tr>
                ) : paginatedProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-10 text-center text-ink-muted"
                    >
                      No products match the active filter.
                    </td>
                  </tr>
                ) : (
                  paginatedProducts.map((p) => {
                    const markup = calcMarkupPct(
                      p.purchase_price,
                      p.selling_price
                    );
                    const unitProfit =
                      p.selling_price > 0
                        ? p.selling_price - p.purchase_price
                        : 0;
                    const isLow =
                      p.pricing_status === "active" &&
                      p.current_stock <= p.reorder_level;

                    return (
                      <tr
                        key={p.id}
                        className="hover:bg-surface-subtle/80"
                      >
                        <td className="px-4 py-3 font-mono text-[11px] font-semibold text-ink-secondary">
                          {p.sku}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-ink">{p.name}</span>
                            {p.viscosity_grade && (
                              <span className="rounded bg-[#141416] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                                {p.viscosity_grade}
                              </span>
                            )}
                            {p.is_loose && (
                              <span className="rounded bg-brand-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand">
                                LOOSE
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-ink-muted">
                            {p.brand} · {p.pack_size}
                            {p.min_selling_price
                              ? ` · Floor ${formatLKR(p.min_selling_price)}`
                              : ""}
                            {p.remarks ? ` · ${p.remarks}` : ""}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">
                          {p.category}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          {p.purchase_price > 0
                            ? formatLKR(p.purchase_price)
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          {markup > 0 ? `${markup.toFixed(0)}%` : "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-ink">
                          {p.selling_price > 0 ? (
                            formatLKR(p.selling_price)
                          ) : (
                            <span className="rounded bg-brand-soft px-1.5 py-0.5 font-sans text-[10.5px] font-semibold text-brand">
                              Needs Price
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-profit">
                          {unitProfit > 0 ? formatLKR(unitProfit) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {p.stock_parent_id ? (
                            <div className="flex flex-col items-end">
                              <span className="inline-flex rounded-md bg-profit-soft px-2 py-0.5 font-mono text-[11px] font-bold text-profit">
                                {formatQty(Number(p.parent_stock ?? 0), true)} L
                              </span>
                              <span className="mt-0.5 font-mono text-[10px] text-ink-muted">
                                via {p.parent_sku} (-{p.stock_deduct_multiplier}L)
                              </span>
                            </div>
                          ) : (
                            <span
                              className={cn(
                                "inline-flex rounded-md px-2 py-0.5 font-mono text-[11px] font-bold",
                                p.current_stock <= 0
                                  ? "bg-danger-soft text-danger"
                                  : isLow
                                    ? "bg-brand-soft text-brand"
                                    : "bg-profit-soft text-profit"
                              )}
                            >
                              {formatQty(p.current_stock, p.is_loose)}
                              {p.is_loose ? " L" : ""}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {!p.stock_parent_id && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjusting(p);
                                  setAdjustDelta("10");
                                  setAdjustType("adjustment_in");
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-semibold text-ink hover:border-brand hover:text-brand"
                                title="Adjust stock"
                              >
                                <ArrowUpDown className="size-3" />
                                Stock
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-semibold text-ink hover:border-brand hover:text-brand"
                              title="Edit product"
                            >
                              <Edit3 className="size-3" />
                              Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={filtered.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </div>

      {/* Create / Edit Product Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-line bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="text-base font-bold text-ink">
                {editing ? `Edit ${editing.sku}` : "Add New Lubricant Product"}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-md p-1 text-ink-muted hover:text-ink"
              >
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  SKU *
                </label>
                <input
                  required
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-xs uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Category *
                </label>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs font-medium"
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Product Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. CALTEX HAVOLINE 10W-30 (1L)"
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Brand
                </label>
                <input
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="CALTEX, SHELL, LAUGFS..."
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Viscosity / Spec Grade
                </label>
                <input
                  value={form.viscosity_grade}
                  onChange={(e) =>
                    setForm({ ...form, viscosity_grade: e.target.value })
                  }
                  placeholder="10W-30, 15W-40, DOT 4, ISO 68"
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Pack Size
                </label>
                <input
                  value={form.pack_size}
                  onChange={(e) =>
                    setForm({ ...form, pack_size: e.target.value })
                  }
                  placeholder="1L, 4L, 6L, 500ml, 1KG, 1L Loose"
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-sm"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={form.is_loose}
                    onChange={(e) =>
                      setForm({ ...form, is_loose: e.target.checked })
                    }
                    className="size-4 accent-brand"
                  />
                  Sold Loose (allows 0.5L / decimal pours)
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Purchase Price (LKR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.purchase_price}
                  onChange={(e) =>
                    setForm({ ...form, purchase_price: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Selling Price (LKR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.selling_price}
                  onChange={(e) =>
                    setForm({ ...form, selling_price: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-sm font-bold tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Minimum / Floor Price (Optional LKR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.min_selling_price}
                  onChange={(e) =>
                    setForm({ ...form, min_selling_price: e.target.value })
                  }
                  placeholder="Warns cashier if discounted below"
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-sm tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">
                    Stock On Hand
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.current_stock}
                    onChange={(e) =>
                      setForm({ ...form, current_stock: e.target.value })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">
                    Reorder Level
                  </label>
                  <input
                    type="number"
                    value={form.reorder_level}
                    onChange={(e) =>
                      setForm({ ...form, reorder_level: e.target.value })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Link to Parent Loose Barrel (Optional — for Bage / Kala)
                </label>
                <select
                  value={form.stock_parent_id}
                  onChange={(e) =>
                    setForm({ ...form, stock_parent_id: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs font-medium"
                >
                  <option value="">None (Standalone Stock)</option>
                  {looseBarrels.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.sku} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Deduct Liters per Sale (0.375 = Bage, 0.180 = Kala)
                </label>
                <input
                  type="number"
                  step="0.005"
                  min="0.01"
                  disabled={!form.stock_parent_id}
                  value={form.stock_deduct_multiplier}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      stock_deduct_multiplier: e.target.value,
                    })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-sm tabular-nums disabled:opacity-50"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Remarks
                </label>
                <input
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  placeholder="Supplier notes, pricing floor notes..."
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-line pt-4 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="h-10 rounded-lg border border-line px-4 text-xs font-semibold text-ink-secondary hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 rounded-lg bg-brand px-5 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Stock Adjustment Modal */}
      {adjusting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-line bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-ink">
                  Adjust Stock — {adjusting.sku}
                </h2>
                <p className="text-xs text-ink-muted">{adjusting.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                className="rounded-md p-1 text-ink-muted hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
            <form onSubmit={handleStockAdjust} className="flex flex-col gap-4 p-5">
              <div className="flex items-center justify-between rounded-lg bg-canvas px-3.5 py-2.5 text-xs">
                <span className="text-ink-secondary">Current Stock</span>
                <span className="font-mono text-sm font-bold text-ink">
                  {formatQty(adjusting.current_stock, adjusting.is_loose)}
                  {adjusting.is_loose ? " L" : " units"}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Adjustment Type
                </label>
                <select
                  value={adjustType}
                  onChange={(e) =>
                    setAdjustType(
                      e.target.value as
                        | "adjustment_in"
                        | "adjustment_out"
                        | "opening_stock"
                    )
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs font-semibold"
                >
                  <option value="adjustment_in">Stock In (+ Add)</option>
                  <option value="opening_stock">Opening Stock (+ Add)</option>
                  <option value="adjustment_out">
                    Stock Out / Damage / Audit (- Subtract)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Quantity ({adjusting.is_loose ? "Liters" : "Units"})
                </label>
                <input
                  type="number"
                  step={adjusting.is_loose ? "0.5" : "1"}
                  min="0.1"
                  required
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Reason / Audit Note
                </label>
                <input
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  placeholder="e.g. Physical shelf count, opened 20L drum"
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjusting(null)}
                  className="h-9 rounded-lg border border-line px-4 text-xs font-semibold text-ink-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-bold text-white hover:bg-brand-hover"
                >
                  <SlidersHorizontal className="size-3.5" />
                  Apply Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
