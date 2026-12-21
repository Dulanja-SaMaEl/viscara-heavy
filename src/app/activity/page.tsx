"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  Activity,
  Download,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { PaginationBar } from "@/components/PaginationBar";
import { cn, daysAgoISO, formatDateTime, todayISO, toSriLankaDateISO } from "@/lib/format";
import type { ActivityLog, AppUser } from "@/types/pos";

const ACTION_TYPES = [
  "ALL",
  "LOGIN",
  "LOGOUT",
  "SALE_CREATED",
  "SALE_VOIDED",
  "EXPENSE_CREATED",
  "EXPENSE_DELETED",
  "EXPENSE_CATEGORY_ADDED",
  "PURCHASE_RECORDED",
  "PRODUCT_CREATED",
  "PRODUCT_UPDATED",
  "STOCK_ADJUSTED",
  "SETTINGS_UPDATED",
  "USER_CREATED",
  "USER_UPDATED",
];

export default function ActivityAndUsersPage() {
  const [tab, setTab] = useState<"logs" | "users">("logs");

  // Logs state
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [dateFrom, setDateFrom] = useState(daysAgoISO(30));
  const [dateTo, setDateTo] = useState(todayISO());
  const [actionFilter, setActionFilter] = useState("ALL");
  const [userFilter, setUserFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Create user form
  const [newUsername, setNewUsername] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "cashier">("cashier");
  const [newPassword, setNewPassword] = useState("");
  const [creating, setCreating] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        from: dateFrom,
        to: dateTo,
        action: actionFilter,
        username: userFilter,
        limit: "300",
      });
      const [lRes, uRes] = await Promise.all([
        fetch(`/api/activity?${qs.toString()}`),
        fetch("/api/users"),
      ]);
      const [lData, uData] = await Promise.all([lRes.json(), uRes.json()]);
      setLogs(lData.logs || []);
      setUsers(uData.users || []);
    } catch {
      toast.error("Failed to load logs and accounts");
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, actionFilter, userFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = logs.filter((l) => {
      const d = toSriLankaDateISO(l.created_at);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      if (!q) return true;
      return (
        l.summary.toLowerCase().includes(q) ||
        l.username.toLowerCase().includes(q) ||
        l.user_name.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        (l.entity_id && l.entity_id.toLowerCase().includes(q))
      );
    });
    const mult = sortDir === "asc" ? 1 : -1;
    return [...list].sort(
      (a, b) =>
        (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) *
        mult
    );
  }, [logs, dateFrom, dateTo, search, sortDir]);

  useEffect(() => {
    setPage(1);
  }, [dateFrom, dateTo, actionFilter, userFilter, search, sortDir]);

  const paginatedLogs = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, page, pageSize]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: newUsername.trim().toLowerCase(),
          full_name: newFullName.trim(),
          role: newRole,
          password: newPassword,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to create login");
      toast.success(`Created ${newRole} login "${d.user.username}"`);
      setNewUsername("");
      setNewFullName("");
      setNewPassword("");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setCreating(false);
    }
  };

  const handleResetPassword = async (user: AppUser) => {
    const pw = window.prompt(
      `Enter new password for "${user.username}" (min 6 characters):`
    );
    if (!pw) return;
    if (pw.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    const res = await fetch(`/api/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw }),
    });
    if (res.ok) {
      toast.success(`Password updated for ${user.username}`);
      await loadAll();
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "Password update failed");
    }
  };

  const handleToggleActive = async (user: AppUser) => {
    const next = !user.is_active;
    const res = await fetch(`/api/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: next }),
    });
    if (res.ok) {
      toast.success(
        `${user.username} ${next ? "re-activated" : "disabled"}`
      );
      await loadAll();
    } else {
      toast.error("Failed to update status");
    }
  };

  const exportLogs = () => {
    const rows = filteredLogs.map((l) => ({
      Timestamp: formatDateTime(l.created_at),
      User: `${l.user_name} (${l.username})`,
      Role: l.user_role,
      Action: l.action,
      Entity: l.entity_type,
      "Ref / ID": l.entity_id || "",
      Summary: l.summary,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Activity Logs");
    XLSX.writeFile(wb, `Viscara-Activity-Logs-${dateFrom}-to-${dateTo}.xlsx`);
    toast.success("Exported Activity Logs to Excel");
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">
              Activity Logs & Staff Logins
            </h1>
            <p className="mt-0.5 text-sm text-ink-secondary">
              Complete audit trail of all logins, POS sales, voids, expenses,
              stock changes, and role-based user accounts.
            </p>
          </div>
          {tab === "logs" && (
            <button
              type="button"
              onClick={exportLogs}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-4 text-xs font-semibold text-ink hover:bg-surface-subtle"
            >
              <Download className="size-4" />
              Export Logs (.xlsx)
            </button>
          )}
        </div>

        {/* Tab Bar */}
        <div className="inline-flex w-fit rounded-xl border border-line bg-surface p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setTab("logs")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold",
              tab === "logs"
                ? "bg-[#141416] text-white"
                : "text-ink-secondary hover:text-ink"
            )}
          >
            <Activity className="size-3.5" />
            Activity & Audit Records ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("users")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold",
              tab === "users"
                ? "bg-[#141416] text-white"
                : "text-ink-secondary hover:text-ink"
            )}
          >
            <Users className="size-3.5" />
            Staff Logins ({users.length})
          </button>
        </div>

        {/* TAB 1: AUDIT LOGS */}
        {tab === "logs" && (
          <div className="rounded-xl border border-line bg-surface shadow-2xs">
            <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-4">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search summary, invoice #, user, or action..."
                  className="h-9 w-full rounded-lg border border-line bg-surface-subtle pr-3 pl-9 text-xs"
                />
              </div>

              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                aria-label="Filter action type"
                className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-semibold"
              >
                {ACTION_TYPES.map((a) => (
                  <option key={a} value={a}>
                    {a === "ALL" ? "All Actions" : a.replace(/_/g, " ")}
                  </option>
                ))}
              </select>

              <select
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
                aria-label="Filter by staff user"
                className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-semibold"
              >
                <option value="ALL">All Staff</option>
                {users.map((u) => (
                  <option key={u.id} value={u.username}>
                    {u.full_name} ({u.username})
                  </option>
                ))}
              </select>

              <select
                value={sortDir}
                onChange={(e) => setSortDir(e.target.value as "desc" | "asc")}
                aria-label="Sort activity logs by date"
                className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-semibold"
              >
                <option value="desc">Date: Newest First</option>
                <option value="asc">Date: Oldest First</option>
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
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3">Staff Member</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Record / Ref</th>
                    <th className="px-4 py-3">Activity Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {loading ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-ink-muted"
                      >
                        Loading activity records...
                      </td>
                    </tr>
                  ) : paginatedLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-ink-muted"
                      >
                        No activity records match your filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-surface-subtle/60">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-ink-secondary">
                          {formatDateTime(log.created_at)}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-ink">
                            {log.user_name}
                          </div>
                          <div className="font-mono text-[10.5px] text-ink-muted">
                            @{log.username} · {log.user_role}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={cn(
                              "inline-block rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase",
                              log.action.includes("VOID") ||
                                log.action.includes("DELETE")
                                ? "bg-danger-soft text-danger"
                                : log.action.includes("SALE") ||
                                    log.action.includes("LOGIN")
                                  ? "bg-profit-soft text-profit"
                                  : "bg-brand-soft text-brand"
                            )}
                          >
                            {log.action.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-ink-secondary">
                          {log.entity_id || log.entity_type}
                        </td>
                        <td className="px-4 py-2.5 text-ink">{log.summary}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={filteredLogs.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[10, 25, 50, 100]}
            />
          </div>
        )}

        {/* TAB 2: STAFF LOGINS & ROLES */}
        {tab === "users" && (
          <div className="flex flex-col gap-5">
            {/* Add Staff Login Form */}
            <form
              onSubmit={handleCreateUser}
              className="rounded-xl border border-line bg-surface p-5 shadow-2xs"
            >
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <UserPlus className="size-4 text-brand" />
                <h2 className="text-sm font-bold text-ink">
                  Create Staff Login
                </h2>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <input
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="Username (e.g. cashier2)"
                  className="h-10 rounded-lg border border-line bg-surface-subtle px-3 font-mono text-xs"
                />
                <input
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Full Name (e.g. Kamal POS)"
                  className="h-10 rounded-lg border border-line bg-surface-subtle px-3 text-xs"
                />
                <select
                  value={newRole}
                  onChange={(e) =>
                    setNewRole(e.target.value as "admin" | "cashier")
                  }
                  className="h-10 rounded-lg border border-line bg-surface-subtle px-3 text-xs font-semibold"
                >
                  <option value="cashier">POS User (POS & Print Only)</option>
                  <option value="admin">Admin (Full Access)</option>
                </select>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="h-10 rounded-lg border border-line bg-surface-subtle px-3 text-xs"
                />
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
                >
                  <Plus className="size-4" />
                  {creating ? "Creating..." : "Create Login"}
                </button>
              </div>
            </form>

            {/* Users Table */}
            <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle text-[11px] font-semibold text-ink-secondary">
                      <th className="px-4 py-3">Username</th>
                      <th className="px-4 py-3">Full Name</th>
                      <th className="px-4 py-3">Role & Permissions</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Last Login</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-surface-subtle/60">
                        <td className="px-4 py-3 font-mono font-bold text-ink">
                          @{u.username}
                        </td>
                        <td className="px-4 py-3 font-semibold text-ink">
                          {u.full_name}
                        </td>
                        <td className="px-4 py-3">
                          {u.role === "admin" ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand">
                              <ShieldCheck className="size-3.5" />
                              Admin · Full Access
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-profit-soft px-2 py-0.5 text-[11px] font-bold text-profit">
                              <ShoppingCart className="size-3.5" />
                              POS User · Counter & Print Only
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                              u.is_active
                                ? "bg-profit-soft text-profit"
                                : "bg-danger-soft text-danger"
                            )}
                          >
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                u.is_active ? "bg-profit" : "bg-danger"
                              )}
                            />
                            {u.is_active ? "Active" : "Disabled"}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-ink-secondary">
                          {u.last_login_at
                            ? formatDateTime(u.last_login_at)
                            : "Never"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleResetPassword(u)}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-white px-2.5 text-[11px] font-semibold text-ink hover:border-brand hover:text-brand"
                            >
                              <KeyRound className="size-3.5" />
                              Password
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className={cn(
                                "inline-flex h-8 items-center gap-1 rounded-md border border-line bg-white px-2.5 text-[11px] font-semibold",
                                u.is_active
                                  ? "text-danger hover:border-danger hover:bg-danger-soft"
                                  : "text-profit hover:border-profit hover:bg-profit-soft"
                              )}
                            >
                              {u.is_active ? (
                                <>
                                  <UserX className="size-3.5" />
                                  Disable
                                </>
                              ) : (
                                <>
                                  <UserCheck className="size-3.5" />
                                  Enable
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
