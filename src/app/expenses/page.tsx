"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  Download,
  FolderPlus,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { PaginationBar } from "@/components/PaginationBar";
import { daysAgoISO, formatLKR, todayISO } from "@/lib/format";
import type { Expense, ExpenseCategory } from "@/types/pos";

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Sorting & Pagination
  const [dateFrom, setDateFrom] = useState(daysAgoISO(30));
  const [dateTo, setDateTo] = useState(todayISO());
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<
    "date_desc" | "date_asc" | "amount_desc" | "amount_asc"
  >("date_desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // New Expense Form
  const [category, setCategory] = useState("Rent");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paidTo, setPaidTo] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [expenseDate, setExpenseDate] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Add Custom Category Modal
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [savingCat, setSavingCat] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [eRes, cRes] = await Promise.all([
        fetch(`/api/expenses?from=${dateFrom}&to=${dateTo}`),
        fetch("/api/expense-categories"),
      ]);
      const [eData, cData] = await Promise.all([eRes.json(), cRes.json()]);
      setExpenses(eData.expenses || []);
      const cats: ExpenseCategory[] = cData.categories || [];
      setCategories(cats);
      if (cats.length > 0 && !cats.some((c) => c.name === category)) {
        setCategory(cats[0].name);
      }
    } catch {
      toast.error("Failed to load expenses");
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, category]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = expenses.filter((ex) => {
      if (dateFrom && ex.expense_date < dateFrom) return false;
      if (dateTo && ex.expense_date > dateTo) return false;
      if (categoryFilter !== "ALL" && ex.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ex.description.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q) ||
        (ex.paid_to && ex.paid_to.toLowerCase().includes(q)) ||
        (ex.reference_no && ex.reference_no.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "date_asc") {
        return (
          a.expense_date.localeCompare(b.expense_date) ||
          a.created_at.localeCompare(b.created_at)
        );
      }
      if (sortBy === "amount_desc") return b.amount - a.amount;
      if (sortBy === "amount_asc") return a.amount - b.amount;
      return (
        b.expense_date.localeCompare(a.expense_date) ||
        b.created_at.localeCompare(a.created_at)
      );
    });
  }, [expenses, dateFrom, dateTo, categoryFilter, search, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [dateFrom, dateTo, categoryFilter, search, sortBy]);

  const paginatedExpenses = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const metrics = useMemo(() => {
    const total = filtered.reduce((s, e) => s + e.amount, 0);
    const cash = filtered
      .filter((e) => e.payment_method === "cash")
      .reduce((s, e) => s + e.amount, 0);
    const nonCash = total - cash;
    const byCatMap = new Map<string, number>();
    for (const e of filtered) {
      byCatMap.set(e.category, (byCatMap.get(e.category) || 0) + e.amount);
    }
    const byCat = Array.from(byCatMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    return { total, cash, nonCash, byCat };
  }, [filtered]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || !(Number(amount) > 0)) {
      toast.error("Enter expense description and a valid amount");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          description: description.trim(),
          amount: Number(amount),
          payment_method: paymentMethod,
          paid_to: paidTo.trim() || null,
          reference_no: referenceNo.trim() || null,
          notes: notes.trim() || null,
          expense_date: expenseDate,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to record expense");
      toast.success(`${category} expense recorded`);
      setDescription("");
      setAmount("");
      setPaidTo("");
      setReferenceNo("");
      setNotes("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setSavingCat(true);
    try {
      const res = await fetch("/api/expense-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCatName.trim(),
          description: newCatDesc.trim() || null,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to add category");
      toast.success(`Category "${d.category.name}" added`);
      setCategory(d.category.name);
      setNewCatName("");
      setNewCatDesc("");
      setShowNewCat(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSavingCat(false);
    }
  };

  const handleDelete = async (ex: Expense) => {
    if (!window.confirm(`Delete expense "${ex.description}" (${formatLKR(ex.amount)})?`)) {
      return;
    }
    const res = await fetch(`/api/expenses/${ex.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Expense deleted");
      await loadData();
    } else {
      toast.error("Failed to delete expense");
    }
  };

  const exportExcel = () => {
    const rows = filtered.map((ex) => ({
      Date: ex.expense_date,
      Category: ex.category,
      Description: ex.description,
      "Paid To": ex.paid_to || "",
      "Ref / Bill #": ex.reference_no || "",
      "Payment Method": ex.payment_method,
      "Amount (LKR)": ex.amount,
      "Recorded By": ex.recorded_by,
      Notes: ex.notes || "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Shop Expenses");
    XLSX.writeFile(wb, `Viscara-Expenses-${dateFrom}-to-${dateTo}.xlsx`);
    toast.success("Exported expenses to Excel");
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">
              Shop Expenses
            </h1>
            <p className="mt-0.5 text-sm text-ink-secondary">
              Track Rent, Electricity Bills, Salaries, and add custom expense
              categories anytime — automatically reflected in Net Profit &
              Z-Report.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewCat(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:border-brand hover:text-brand"
            >
              <FolderPlus className="size-4" />
              New Category
            </button>
            <button
              type="button"
              onClick={exportExcel}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-subtle"
            >
              <Download className="size-4" />
              Export Excel
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="text-xs font-semibold text-ink-muted">
              Total Expenses (Filtered)
            </div>
            <div className="mt-1.5 font-mono text-2xl font-extrabold text-danger tabular-nums">
              {formatLKR(metrics.total)}
            </div>
            <div className="mt-1 text-xs text-ink-muted tabular-nums">
              {filtered.length} recorded entries
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="text-xs font-semibold text-ink-muted">
              Paid via Cash Drawer
            </div>
            <div className="mt-1.5 font-mono text-2xl font-extrabold text-ink tabular-nums">
              {formatLKR(metrics.cash)}
            </div>
            <div className="mt-1 text-xs text-ink-muted">
              Deducted from Daily Z-Report cash
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="text-xs font-semibold text-ink-muted">
              Paid via Bank / Card
            </div>
            <div className="mt-1.5 font-mono text-2xl font-extrabold text-ink tabular-nums">
              {formatLKR(metrics.nonCash)}
            </div>
            <div className="mt-1 text-xs text-ink-muted">
              Transfers, cheques & card payments
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="text-xs font-semibold text-ink-muted">
              Highest Cost Category
            </div>
            <div className="mt-1.5 truncate text-lg font-extrabold text-ink">
              {metrics.byCat[0]?.name || "—"}
            </div>
            <div className="mt-1 font-mono text-xs font-semibold text-ink-secondary tabular-nums">
              {metrics.byCat[0] ? formatLKR(metrics.byCat[0].value) : "No entries"}
            </div>
          </div>
        </div>

        {/* Add Expense Form + Category Breakdown Split */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <form
            onSubmit={handleAddExpense}
            className="rounded-xl border border-line bg-surface p-5 shadow-2xs"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <Wallet className="size-4 text-brand" />
                <h2 className="text-sm font-bold text-ink">
                  Record New Expense
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowNewCat(true)}
                className="text-xs font-semibold text-brand hover:underline"
              >
                + Add Custom Category
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Expense Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs font-semibold text-ink"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Amount (LKR) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 45000"
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-right font-mono text-sm font-bold tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Description *
                </label>
                <input
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. December shop rent, CEB electricity bill, Technician monthly salary..."
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Paid To / Vendor (Optional)
                </label>
                <input
                  value={paidTo}
                  onChange={(e) => setPaidTo(e.target.value)}
                  placeholder="Landlord, CEB, Staff member..."
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Bill / Receipt Ref # (Optional)
                </label>
                <input
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="Bill number or transfer ref"
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs font-semibold"
                >
                  <option value="cash">Cash (Shop Drawer)</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="card">Card</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Expense Date
                </label>
                <input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 font-mono text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Notes (Optional)
                </label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any extra remark for records..."
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end border-t border-line pt-4">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-5 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
              >
                <Plus className="size-4" />
                {saving ? "Saving..." : "Record Expense"}
              </button>
            </div>
          </form>

          {/* Breakdown by Category */}
          <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
            <h2 className="text-sm font-bold text-ink">
              Spending by Category
            </h2>
            <p className="text-xs text-ink-muted">
              Distribution for selected date range
            </p>

            <div className="mt-4 flex flex-col gap-3">
              {metrics.byCat.length === 0 ? (
                <p className="py-10 text-center text-xs text-ink-muted">
                  No expenses logged in this date range.
                </p>
              ) : (
                metrics.byCat.map((item) => {
                  const pct =
                    metrics.total > 0 ? (item.value / metrics.total) * 100 : 0;
                  return (
                    <div key={item.name}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-ink">
                          {item.name}
                        </span>
                        <span className="font-mono font-bold text-ink tabular-nums">
                          {formatLKR(item.value)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-canvas">
                        <div
                          className="h-full rounded-full bg-[#141416]"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <div className="mt-0.5 text-right font-mono text-[10.5px] text-ink-muted tabular-nums">
                        {pct.toFixed(1)}%
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Filter Bar & Expenses Table */}
        <div className="rounded-xl border border-line bg-surface shadow-2xs">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-4">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search description, vendor, or bill #..."
                className="h-9 w-full rounded-lg border border-line bg-surface-subtle pr-3 pl-9 text-xs"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter expense category"
              className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-semibold"
            >
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort expenses"
              className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-semibold"
            >
              <option value="date_desc">Date: Newest First</option>
              <option value="date_asc">Date: Oldest First</option>
              <option value="amount_desc">Amount: High to Low</option>
              <option value="amount_asc">Amount: Low to High</option>
            </select>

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
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description & Vendor</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Recorded By</th>
                  <th className="px-4 py-3 text-right">Amount (LKR)</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-10 text-center text-ink-muted"
                    >
                      Loading expenses...
                    </td>
                  </tr>
                ) : paginatedExpenses.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-10 text-center text-ink-muted"
                    >
                      No expense entries match this filter.
                    </td>
                  </tr>
                ) : (
                  paginatedExpenses.map((ex) => (
                    <tr key={ex.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3 font-mono text-ink-secondary">
                        {ex.expense_date}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-canvas px-2 py-0.5 text-[11px] font-bold text-ink">
                          {ex.category}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink">
                          {ex.description}
                        </div>
                        {(ex.paid_to || ex.reference_no || ex.notes) && (
                          <div className="mt-0.5 text-[11px] text-ink-muted">
                            {[
                              ex.paid_to ? `To: ${ex.paid_to}` : null,
                              ex.reference_no ? `Ref: ${ex.reference_no}` : null,
                              ex.notes,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 capitalize text-ink-secondary">
                        {ex.payment_method.replace("_", " ")}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">
                        {ex.recorded_by}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-danger">
                        {formatLKR(ex.amount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(ex)}
                          className="rounded-md p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                          aria-label={`Delete ${ex.description}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </td>
                    </tr>
                  ))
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

      {/* Add Custom Expense Category Modal */}
      {showNewCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-line bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-ink">
                  Add Custom Expense Category
                </h2>
                <p className="text-xs text-ink-muted">
                  Create a new category whenever a new type of bill or cost
                  arises.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewCat(false)}
                className="rounded-md p-1 text-ink-muted hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateCategory}
              className="flex flex-col gap-4 p-5"
            >
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Category Name *
                </label>
                <input
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g. Internet / WiFi, Generator Fuel, Security, Tax"
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Description (Optional)
                </label>
                <input
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Short note about this expense type"
                  className="mt-1 h-10 w-full rounded-lg border border-line bg-surface-subtle px-3 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewCat(false)}
                  className="h-9 rounded-lg border border-line px-4 text-xs font-semibold text-ink-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="h-9 rounded-lg bg-brand px-4 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
                >
                  {savingCat ? "Adding..." : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
