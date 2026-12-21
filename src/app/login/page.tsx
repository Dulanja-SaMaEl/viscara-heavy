"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, LogIn, ShieldCheck, ShoppingCart, User } from "lucide-react";
import { toast } from "sonner";
import { ViscaraLogo } from "@/components/AppShell";
import { InstallAppButton } from "@/components/PwaInstallProvider";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials");
        return;
      }
      toast.success(`Welcome back, ${data.user.full_name}`);
      router.replace(data.user.role === "admin" ? "/" : "/");
      router.refresh();
    } catch {
      setError("Network error while signing in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[420px]">
        <div className="rounded-2xl border border-line bg-surface p-7 shadow-sm">
          <div className="flex items-center justify-between border-b border-line pb-5">
            <ViscaraLogo />
            <span className="rounded-md bg-[#141416] px-2 py-1 font-mono text-[10px] font-bold text-white uppercase">
              Staff Sign In
            </span>
          </div>

          <div className="mt-5">
            <h1 className="text-xl font-extrabold tracking-tight text-ink">
              Sign in to Viscara POS
            </h1>
            <p className="mt-1 text-xs text-ink-secondary">
              Enter your Admin or POS Cashier username and password.
            </p>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs font-semibold text-danger">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-5 flex flex-col gap-4">
            <div>
              <label
                htmlFor="username"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Username
              </label>
              <div className="relative mt-1.5">
                <User className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
                <input
                  id="username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin1, admin2, or cashier"
                  className="h-11 w-full rounded-lg border border-line bg-surface-subtle pr-3 pl-9 text-sm text-ink focus:border-brand focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="h-11 w-full rounded-lg border border-line bg-surface-subtle pr-3 pl-9 text-sm text-ink focus:border-brand focus:bg-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand text-sm font-bold text-white shadow-xs hover:bg-brand-hover disabled:opacity-50"
            >
              <LogIn className="size-4" />
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          {/* Role Access Summary */}
          <div className="mt-6 grid grid-cols-2 gap-2 border-t border-line pt-4 text-[11px]">
            <div className="rounded-lg border border-line bg-surface-subtle p-2.5">
              <div className="flex items-center gap-1.5 font-bold text-ink">
                <ShieldCheck className="size-3.5 text-brand" />
                Admin Access
              </div>
              <p className="mt-0.5 leading-snug text-ink-muted">
                Full POS, Inventory, Expenses, Reports, Logs & Users
              </p>
            </div>
            <div className="rounded-lg border border-line bg-surface-subtle p-2.5">
              <div className="flex items-center gap-1.5 font-bold text-ink">
                <ShoppingCart className="size-3.5 text-profit" />
                POS User
              </div>
              <p className="mt-0.5 leading-snug text-ink-muted">
                Counter Billing & Printable 80mm / A4 Invoices only
              </p>
            </div>
          </div>

          <InstallAppButton variant="login" />
        </div>
      </div>
    </div>
  );
}
