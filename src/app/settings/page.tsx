"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Database, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { formatLKR, todayISO } from "@/lib/format";
import type { Expense, ShopSettings } from "@/types/pos";

export default function SettingsPage() {
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [storageMode, setStorageMode] = useState<"supabase" | "local">("local");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [saving, setSaving] = useState(false);

  // Quick expense form
  const [expCategory, setExpCategory] = useState("Utilities");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expDate, setExpDate] = useState(todayISO());

  const loadAll = useCallback(async () => {
    try {
      const [sRes, eRes] = await Promise.all([
        fetch("/api/settings"),
        fetch("/api/expenses"),
      ]);
      const [sData, eData] = await Promise.all([sRes.json(), eRes.json()]);
      setSettings(sData.settings || null);
      setStorageMode(sData.storage_mode || "local");
      setExpenses(eData.expenses || []);
    } catch {
      toast.error("Failed to load shop settings");
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Save failed");
      setSettings(d.settings);
      toast.success("Shop & invoice settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expDesc.trim() || !Number(expAmount)) return;
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: expCategory,
          description: expDesc.trim(),
          amount: Number(expAmount),
          payment_method: "cash",
          expense_date: expDate,
        }),
      });
      if (!res.ok) throw new Error("Failed to add expense");
      toast.success("Expense logged");
      setExpDesc("");
      setExpAmount("");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    }
  };

  const handleDeleteExpense = async (id: string) => {
    await fetch(`/api/expenses/${id}`, { method: "DELETE" });
    toast.success("Expense removed");
    await loadAll();
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Shop Settings & Deployment
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Configure Viscara letterhead for 80mm/A4 invoices, record daily shop
            expenses, and manage your Supabase connection.
          </p>
        </div>

        {/* Supabase Status Banner */}
        <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-[#141416] text-white">
                <Database className="size-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-ink">
                    Database Engine Status
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      storageMode === "supabase"
                        ? "bg-profit-soft text-profit"
                        : "bg-brand-soft text-brand"
                    }`}
                  >
                    <CheckCircle2 className="size-3" />
                    {storageMode === "supabase"
                      ? "Live Supabase PostgreSQL"
                      : "Local Preview Mode"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {storageMode === "supabase"
                    ? "All POS sales, inventory, and reports are persisted in Supabase PostgreSQL."
                    : "Running with bundled 2026 Excel catalog locally. Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SECRET_KEY in .env.local or Vercel to connect live Supabase."}
                </p>
              </div>
            </div>
          </div>

          {storageMode === "local" && (
            <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-line bg-surface-subtle p-4 text-xs md:grid-cols-3">
              <div>
                <div className="font-bold text-ink">1. Run Schema & Auth SQL</div>
                <p className="mt-1 text-ink-secondary">
                  In Supabase SQL Editor run{" "}
                  <code className="rounded bg-canvas px-1 py-0.5 font-mono text-[11px]">
                    001_initial_schema.sql
                  </code>{" "}
                  and{" "}
                  <code className="rounded bg-canvas px-1 py-0.5 font-mono text-[11px]">
                    002_auth_expenses_logs.sql
                  </code>
                </p>
              </div>
              <div>
                <div className="font-bold text-ink">2. Seed 2026 Price List</div>
                <p className="mt-1 text-ink-secondary">
                  Run{" "}
                  <code className="rounded bg-canvas px-1 py-0.5 font-mono text-[11px]">
                    supabase/seed.sql
                  </code>{" "}
                  in SQL Editor (loads all 137 cleaned Viscara products).
                </p>
              </div>
              <div>
                <div className="font-bold text-ink">3. Set Vercel Env Vars</div>
                <p className="mt-1 text-ink-secondary">
                  Add{" "}
                  <code className="rounded bg-canvas px-1 py-0.5 font-mono text-[11px]">
                    NEXT_PUBLIC_SUPABASE_URL
                  </code>
                  ,{" "}
                  <code className="rounded bg-canvas px-1 py-0.5 font-mono text-[11px]">
                    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
                  </code>
                  , and{" "}
                  <code className="rounded bg-canvas px-1 py-0.5 font-mono text-[11px]">
                    SUPABASE_SECRET_KEY
                  </code>{" "}
                  in Vercel Project Settings and deploy.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Shop & Invoice Branding Form */}
        {settings && (
          <form
            onSubmit={handleSaveSettings}
            className="rounded-xl border border-line bg-surface p-5 shadow-2xs"
          >
            <h2 className="border-b border-line pb-3 text-sm font-bold text-ink">
              Invoice Letterhead & POS Defaults
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Shop Name (Printed on Invoices)
                </label>
                <input
                  value={settings.shop_name}
                  onChange={(e) =>
                    setSettings({ ...settings, shop_name: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Tagline / Subtitle
                </label>
                <input
                  value={settings.tagline}
                  onChange={(e) =>
                    setSettings({ ...settings, tagline: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Shop Address
                </label>
                <input
                  value={settings.address}
                  onChange={(e) =>
                    setSettings({ ...settings, address: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Phone Number
                </label>
                <input
                  value={settings.phone}
                  onChange={(e) =>
                    setSettings({ ...settings, phone: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Business Reg / VAT No
                </label>
                <input
                  value={settings.registration_no}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      registration_no: e.target.value,
                    })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Invoice Prefix
                </label>
                <input
                  value={settings.invoice_prefix}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      invoice_prefix: e.target.value.toUpperCase(),
                    })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-xs uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Default Print Format
                </label>
                <select
                  value={settings.default_invoice_format}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      default_invoice_format: e.target.value as
                        | "thermal"
                        | "a4",
                    })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs font-semibold"
                >
                  <option value="thermal">80mm Thermal POS Receipt</option>
                  <option value="a4">A4 Formal Invoice</option>
                </select>
              </div>

              <div className="flex items-center gap-4">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={settings.tax_enabled}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        tax_enabled: e.target.checked,
                      })
                    }
                    className="size-4 accent-brand"
                  />
                  Enable VAT / Tax on Invoices
                </label>
                {settings.tax_enabled && (
                  <input
                    type="number"
                    step="0.5"
                    value={settings.tax_rate}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        tax_rate: Number(e.target.value) || 0,
                      })
                    }
                    className="h-9 w-24 rounded-lg border border-line bg-surface-subtle px-2.5 text-right font-mono text-xs"
                    placeholder="Rate %"
                  />
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Receipt Footer / Warranty Note
                </label>
                <textarea
                  rows={2}
                  value={settings.receipt_footer}
                  onChange={(e) =>
                    setSettings({ ...settings, receipt_footer: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-line bg-surface-subtle p-3 text-xs"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end border-t border-line pt-4">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-5 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
              >
                <Save className="size-4" />
                {saving ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </form>
        )}

        {/* Daily Shop Expenses (feeds Net Profit & Z-Report) */}
        <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
          <h2 className="border-b border-line pb-3 text-sm font-bold text-ink">
            Shop Operating Expenses (Deducted in Net Profit & Z-Report)
          </h2>

          <form
            onSubmit={handleAddExpense}
            className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-5"
          >
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value)}
              className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-semibold"
            >
              <option value="Utilities">Utilities</option>
              <option value="Rent">Shop Rent</option>
              <option value="Transport">Delivery / Transport</option>
              <option value="Staff">Staff / Tea / Meals</option>
              <option value="General">General</option>
            </select>
            <input
              required
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              placeholder="Expense description"
              className="h-9 rounded-lg border border-line bg-surface-subtle px-3 text-xs sm:col-span-2"
            />
            <input
              required
              type="number"
              min="1"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="Amount (LKR)"
              className="h-9 rounded-lg border border-line bg-surface-subtle px-3 text-right font-mono text-xs"
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="h-9 w-full rounded-lg border border-line bg-surface-subtle px-2 font-mono text-[11px]"
              />
              <button
                type="submit"
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-[#141416] px-3 text-xs font-bold text-white hover:bg-brand"
                aria-label="Add expense"
              >
                <Plus className="size-4" />
              </button>
            </div>
          </form>

          <div className="mt-4 divide-y divide-line text-xs">
            {expenses.map((ex) => (
              <div
                key={ex.id}
                className="flex items-center justify-between py-2.5 tabular-nums"
              >
                <div>
                  <span className="rounded bg-canvas px-1.5 py-0.5 text-[10.5px] font-semibold text-ink-secondary">
                    {ex.category}
                  </span>{" "}
                  <span className="font-semibold text-ink">
                    {ex.description}
                  </span>
                  <span className="ml-2 font-mono text-[11px] text-ink-muted">
                    {ex.expense_date}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-danger">
                    {formatLKR(ex.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteExpense(ex.id)}
                    className="rounded p-1 text-ink-muted hover:text-danger"
                    aria-label="Delete expense"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
