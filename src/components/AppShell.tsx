"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { InstallAppButton } from "@/components/PwaInstallProvider";
import { cn } from "@/lib/format";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "POS Counter", icon: ShoppingCart },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, adminOnly: true },
  { href: "/inventory", label: "Inventory & Pricing", icon: Package, adminOnly: true },
  { href: "/purchases", label: "Purchases (GRN)", icon: Truck, adminOnly: true },
  { href: "/sales", label: "Sales & Invoices", icon: ReceiptText, adminOnly: true },
  { href: "/expenses", label: "Shop Expenses", icon: Wallet, adminOnly: true },
  { href: "/reports", label: "Reports & Z-Report", icon: BarChart3, adminOnly: true },
  { href: "/customers", label: "Customers & Fleet", icon: Users, adminOnly: true },
  { href: "/activity", label: "Logs & Staff Logins", icon: Activity, adminOnly: true },
  { href: "/settings", label: "Shop Settings", icon: Settings, adminOnly: true },
];

interface CurrentUser {
  id: string;
  username: string;
  full_name: string;
  role: "admin" | "cashier";
}

export function ViscaraLogo({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#c26a08] text-white shadow-sm">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="size-5"
          aria-hidden="true"
        >
          <path
            d="M12 2.75C12 2.75 6.25 9.4 6.25 14.1C6.25 17.35 8.82 20 12 20C15.18 20 17.75 17.35 17.75 14.1C17.75 9.4 12 2.75 12 2.75Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9.6 14.3C9.6 15.7 10.65 16.85 12 16.85"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="min-w-0 leading-tight">
        <div
          className={cn(
            "text-sm font-bold tracking-tight",
            light ? "text-white" : "text-ink"
          )}
        >
          VISCARA HEAVY
        </div>
        <div
          className={cn(
            "truncate text-[11px] font-medium",
            light ? "text-zinc-400" : "text-ink-muted"
          )}
        >
          Lubricant POS
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  children,
  fullWidth = false,
}: {
  children: React.ReactNode;
  fullWidth?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [storageMode, setStorageMode] = useState<"supabase" | "local" | null>(
    null
  );
  const [user, setUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setUser(d.user);
      })
      .catch(() => {});

    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.storage_mode) setStorageMode(d.storage_mode);
      })
      .catch(() => {});
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Signed out");
    router.replace("/login");
    router.refresh();
  };

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (!item.adminOnly) return true;
    return user?.role === "admin";
  });

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-[#141416] text-zinc-100">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <ViscaraLogo light />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="size-5" />
        </button>
      </div>

      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex min-h-[38px] items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                active
                  ? "bg-[#c26a08] text-white shadow-xs"
                  : "text-zinc-300 hover:bg-white/8 hover:text-white"
              )}
            >
              <Icon className="size-[17px] shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Signed-in User Card + Storage Badge */}
      <div className="flex flex-col gap-2 border-t border-white/10 p-3">
        {user && (
          <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-white">
                  {user.full_name}
                </div>
                <div className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-zinc-400">
                  {user.role === "admin" ? (
                    <ShieldCheck className="size-3 text-amber-400" />
                  ) : (
                    <ShoppingCart className="size-3 text-emerald-400" />
                  )}
                  <span className="uppercase">
                    {user.role === "admin" ? "Admin" : "POS User"}
                  </span>
                  <span>· @{user.username}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="flex size-8 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <LogOut className="size-4" />
              </button>
            </div>
          </div>
        )}

        <InstallAppButton variant="sidebar" />

        <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[11px]">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "size-2 rounded-full",
                storageMode === "supabase" ? "bg-emerald-400" : "bg-amber-400"
              )}
            />
            <span className="font-medium text-zinc-300">
              {storageMode === "supabase" ? "Supabase Live" : "Local Preview"}
            </span>
          </div>
          <span className="font-mono text-[10px] text-zinc-400">LKR</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas">
      {/* Desktop Fixed Sidebar */}
      <aside className="no-print hidden w-[236px] shrink-0 lg:fixed lg:inset-y-0 lg:left-0 lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-[256px] max-w-[82vw]">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[236px]">
        {/* Mobile Header */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface px-4 lg:hidden">
          <ViscaraLogo />
          <div className="flex items-center gap-2">
            <InstallAppButton variant="compact" />
            {user && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-line px-2.5 text-xs font-semibold text-ink-secondary"
              >
                <LogOut className="size-3.5" />
                Sign out
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex size-10 items-center justify-center rounded-lg border border-line bg-surface-subtle text-ink hover:bg-canvas"
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </button>
          </div>
        </header>

        <main
          className={cn(
            "flex-1",
            fullWidth
              ? "p-3 sm:p-4 lg:p-5"
              : "mx-auto w-full max-w-[1440px] p-4 sm:p-6 lg:p-7"
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
