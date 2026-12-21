"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Truck } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { PaginationBar } from "@/components/PaginationBar";
import { formatDateTime, formatLKR, formatQty } from "@/lib/format";
import type { Product, Purchase, Supplier } from "@/types/pos";

interface GrnLine {
  product_id: string;
  quantity: string;
  unit_cost: string;
  updated_selling_price: string;
}

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);

  // New GRN form
  const [supplierId, setSupplierId] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<
    "paid" | "partial" | "unpaid"
  >("paid");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<GrnLine[]>([
    { product_id: "", quantity: "12", unit_cost: "", updated_selling_price: "" },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadAll = useCallback(async () => {
    try {
      const [puRes, prRes, suRes] = await Promise.all([
        fetch("/api/purchases"),
        fetch("/api/products"),
        fetch("/api/suppliers"),
      ]);
      const [pu, pr, su] = await Promise.all([
        puRes.json(),
        prRes.json(),
        suRes.json(),
      ]);
      setPurchases(pu.purchases || []);
      setProducts(pr.products || []);
      setSuppliers(su.suppliers || []);
    } catch {
      toast.error("Failed to load purchases");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSelectProduct = (idx: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    setLines((prev) =>
      prev.map((line, i) =>
        i === idx
          ? {
              ...line,
              product_id: productId,
              unit_cost: prod ? String(prod.purchase_price) : "",
              updated_selling_price: prod && prod.selling_price > 0 ? String(prod.selling_price) : "",
            }
          : line
      )
    );
  };

  const totalGrn = lines.reduce(
    (sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unit_cost) || 0),
    0
  );

  const handleRecordGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    const validLines = lines.filter(
      (l) => l.product_id && Number(l.quantity) > 0
    );
    if (validLines.length === 0) {
      toast.error("Add at least one valid product line");
      return;
    }
    const supName =
      supplierName.trim() ||
      suppliers.find((s) => s.id === supplierId)?.name ||
      "Direct Supplier";

    setSubmitting(true);
    try {
      const res = await fetch("/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplier_id: supplierId || null,
          supplier_name: supName,
          reference_no: referenceNo.trim() || null,
          payment_status: paymentStatus,
          notes: notes.trim() || null,
          items: validLines.map((l) => ({
            product_id: l.product_id,
            quantity: Number(l.quantity),
            unit_cost: Number(l.unit_cost) || 0,
            updated_selling_price: l.updated_selling_price
              ? Number(l.updated_selling_price)
              : null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save GRN");
      toast.success(`Recorded ${data.purchase.grn_number} — Stock updated!`);
      setReferenceNo("");
      setNotes("");
      setLines([
        {
          product_id: "",
          quantity: "12",
          unit_cost: "",
          updated_selling_price: "",
        },
      ]);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "GRN failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Purchases & Restocking (GRN)
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Replaces your Excel PurchaseLog — automatically adds stock, updates
            purchase cost, and activates pending-price SKUs.
          </p>
        </div>

        {/* New GRN Form */}
        <form
          onSubmit={handleRecordGrn}
          className="rounded-xl border border-line bg-surface p-5 shadow-2xs"
        >
          <div className="flex items-center gap-2 border-b border-line pb-3">
            <Truck className="size-4 text-brand" />
            <h2 className="text-sm font-bold text-ink">
              Receive Stock (New GRN)
            </h2>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary">
                Supplier
              </label>
              <select
                value={supplierId}
                onChange={(e) => {
                  setSupplierId(e.target.value);
                  const found = suppliers.find((s) => s.id === e.target.value);
                  if (found) setSupplierName(found.name);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs font-medium"
              >
                <option value="">Select Supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-secondary">
                Or Custom Supplier Name
              </label>
              <input
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Supplier / Distributor name"
                className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-secondary">
                Supplier Bill / Ref #
              </label>
              <input
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="e.g. INV-99421"
                className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-secondary">
                Payment Status
              </label>
              <select
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(
                    e.target.value as "paid" | "partial" | "unpaid"
                  )
                }
                className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs font-semibold"
              >
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="unpaid">Unpaid / Credit</option>
              </select>
            </div>
          </div>

          {/* Line Items */}
          <div className="mt-4 flex flex-col gap-2">
            <div className="hidden grid-cols-[minmax(0,2.5fr)_100px_130px_130px_120px_36px] gap-2 text-[11px] font-semibold text-ink-muted sm:grid">
              <span>Product</span>
              <span className="text-right">Qty</span>
              <span className="text-right">Unit Cost (LKR)</span>
              <span className="text-right">New Sell Price</span>
              <span className="text-right">Line Total</span>
              <span />
            </div>

            {lines.map((line, idx) => {
              const lt =
                (Number(line.quantity) || 0) * (Number(line.unit_cost) || 0);
              return (
                <div
                  key={idx}
                  className="grid grid-cols-1 items-center gap-2 rounded-lg border border-line bg-surface-subtle p-2 sm:grid-cols-[minmax(0,2.5fr)_100px_130px_130px_120px_36px] sm:border-none sm:bg-transparent sm:p-0"
                >
                  <select
                    value={line.product_id}
                    onChange={(e) => handleSelectProduct(idx, e.target.value)}
                    className="h-9 rounded-lg border border-line bg-white px-2.5 text-xs"
                  >
                    <option value="">Choose lubricant...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name} ({p.pack_size})
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, quantity: e.target.value } : l
                        )
                      )
                    }
                    placeholder="Qty"
                    className="h-9 rounded-lg border border-line bg-white px-2.5 text-right font-mono text-xs tabular-nums"
                  />

                  <input
                    type="number"
                    step="0.01"
                    value={line.unit_cost}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, unit_cost: e.target.value } : l
                        )
                      )
                    }
                    placeholder="Buy LKR"
                    className="h-9 rounded-lg border border-line bg-white px-2.5 text-right font-mono text-xs tabular-nums"
                  />

                  <input
                    type="number"
                    step="0.01"
                    value={line.updated_selling_price}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx
                            ? { ...l, updated_selling_price: e.target.value }
                            : l
                        )
                      )
                    }
                    placeholder="Optional sell"
                    className="h-9 rounded-lg border border-line bg-white px-2.5 text-right font-mono text-xs tabular-nums"
                  />

                  <div className="text-right font-mono text-xs font-bold text-ink tabular-nums">
                    {formatLKR(lt)}
                  </div>

                  <button
                    type="button"
                    disabled={lines.length === 1}
                    onClick={() =>
                      setLines((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="flex size-8 items-center justify-center rounded-md text-ink-muted hover:bg-danger-soft hover:text-danger disabled:opacity-30"
                    aria-label="Remove row"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  {
                    product_id: "",
                    quantity: "6",
                    unit_cost: "",
                    updated_selling_price: "",
                  },
                ])
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-subtle px-3 text-xs font-semibold text-ink hover:border-brand"
            >
              <Plus className="size-3.5" />
              Add Line
            </button>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-[11px] text-ink-muted">Total GRN Value</div>
                <div className="font-mono text-lg font-extrabold text-ink tabular-nums">
                  {formatLKR(totalGrn)}
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="h-10 rounded-lg bg-brand px-5 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
              >
                {submitting ? "Recording..." : "Save GRN & Restock"}
              </button>
            </div>
          </div>
        </form>

        {/* GRN History */}
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-2xs">
          <div className="border-b border-line px-5 py-3.5">
            <h2 className="text-sm font-bold text-ink">
              Purchase History ({purchases.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                  <th className="px-4 py-3">GRN #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Supplier & Ref</th>
                  <th className="px-4 py-3">Items Received</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total (LKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-ink-muted"
                    >
                      Loading GRN history...
                    </td>
                  </tr>
                ) : purchases.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-ink-muted"
                    >
                      No purchase records yet.
                    </td>
                  </tr>
                ) : (
                  purchases
                    .slice((page - 1) * pageSize, page * pageSize)
                    .map((grn) => (
                    <tr key={grn.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3 font-mono font-bold text-ink">
                        {grn.grn_number}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">
                        {formatDateTime(grn.purchased_at)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink">
                          {grn.supplier_name}
                        </div>
                        {grn.reference_no && (
                          <div className="font-mono text-[10.5px] text-ink-muted">
                            Ref: {grn.reference_no}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">
                        {(grn.items || []).map((it) => (
                          <div key={it.id} className="text-[11px]">
                            <span className="font-mono font-semibold text-ink">
                              {formatQty(it.quantity)}x
                            </span>{" "}
                            {it.product_name} @ {formatLKR(it.unit_cost)}
                          </div>
                        ))}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-profit-soft px-2 py-0.5 text-[11px] font-semibold text-profit capitalize">
                          {grn.payment_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-ink">
                        {formatLKR(grn.total_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={purchases.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </div>
    </AppShell>
  );
}
