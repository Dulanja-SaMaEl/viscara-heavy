"use client";

import { useCallback, useEffect, useState } from "react";
import { Car, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { PaginationBar } from "@/components/PaginationBar";
import { formatLKR } from "@/lib/format";
import type { Customer } from "@/types/pos";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicleNo, setVehicleNo] = useState("");
  const [vehicleType, setVehicleType] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const loadCustomers = useCallback(async () => {
    try {
      const res = await fetch("/api/customers");
      const d = await res.json();
      setCustomers(d.customers || []);
    } catch {
      toast.error("Failed to load customers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone: phone || null,
          vehicle_no: vehicleNo || null,
          vehicle_type: vehicleType || null,
          notes: notes || null,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to save customer");
      toast.success("Customer added");
      setName("");
      setPhone("");
      setVehicleNo("");
      setVehicleType("");
      setNotes("");
      await loadCustomers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  };

  const handleSettleCredit = async (c: Customer) => {
    const raw = window.prompt(
      `Settle credit for ${c.name} (Current due: ${formatLKR(c.credit_balance)}).\nEnter amount paid (LKR):`,
      String(c.credit_balance)
    );
    if (!raw) return;
    const paid = Number(raw);
    if (!Number.isFinite(paid) || paid <= 0) return;
    const nextBalance = Math.max(0, Number((c.credit_balance - paid).toFixed(2)));
    try {
      const res = await fetch(`/api/customers/${c.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credit_balance: nextBalance }),
      });
      if (!res.ok) throw new Error("Failed to update balance");
      toast.success("Credit balance updated");
      await loadCustomers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Customers & Vehicle Fleet
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Save regular motorists, garages, and fleet vehicles for 1-click POS
            billing and credit balance tracking.
          </p>
        </div>

        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-line bg-surface p-5 shadow-2xs"
        >
          <div className="flex items-center gap-2 border-b border-line pb-3">
            <Users className="size-4 text-brand" />
            <h2 className="text-sm font-bold text-ink">Add Customer / Garage</h2>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Customer / Garage Name *"
              className="h-10 rounded-lg border border-line bg-surface-subtle px-3 text-xs"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone (077-...)"
              className="h-10 rounded-lg border border-line bg-surface-subtle px-3 text-xs"
            />
            <input
              value={vehicleNo}
              onChange={(e) => setVehicleNo(e.target.value.toUpperCase())}
              placeholder="Vehicle No (WP CAB-1234)"
              className="h-10 rounded-lg border border-line bg-surface-subtle px-3 font-mono text-xs uppercase"
            />
            <input
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value)}
              placeholder="Vehicle Model / Preferred Oil"
              className="h-10 rounded-lg border border-line bg-surface-subtle px-3 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
            >
              <Plus className="size-4" />
              Save Customer
            </button>
          </div>
        </form>

        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                  <th className="px-4 py-3">Customer / Garage</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Vehicle Plate</th>
                  <th className="px-4 py-3">Vehicle & Oil Notes</th>
                  <th className="px-4 py-3 text-right">Credit Balance</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-ink-muted"
                    >
                      Loading customers...
                    </td>
                  </tr>
                ) : (
                  customers
                    .slice((page - 1) * pageSize, page * pageSize)
                    .map((c) => (
                    <tr key={c.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3 font-bold text-ink">{c.name}</td>
                      <td className="px-4 py-3 font-mono text-ink-secondary">
                        {c.phone || "—"}
                      </td>
                      <td className="px-4 py-3">
                        {c.vehicle_no ? (
                          <span className="inline-flex items-center gap-1 rounded bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-ink">
                            <Car className="size-3 text-brand" />
                            {c.vehicle_no}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">
                        <div>{c.vehicle_type || "—"}</div>
                        {c.notes && (
                          <div className="text-[11px] text-ink-muted">
                            {c.notes}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold">
                        <span
                          className={
                            c.credit_balance > 0 ? "text-danger" : "text-profit"
                          }
                        >
                          {formatLKR(c.credit_balance)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {c.credit_balance > 0 && (
                          <button
                            type="button"
                            onClick={() => handleSettleCredit(c)}
                            className="rounded-md border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-brand hover:text-brand"
                          >
                            Settle Due
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={customers.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </div>
      </div>
    </AppShell>
  );
}
