"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  LayoutDashboard,
  Menu,
  Package,
  ReceiptText,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/format";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "POS Counter", icon: ShoppingCart },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inventory", label: "Inventory & Pricing", icon: Package },
  { href: "/purchases", label: "Purchases (GRN)", icon: Truck },
  { href: "/sales", label: "Sales & Invoices", icon: ReceiptText },
  { href: "/reports", label: "Reports & Z-Report", icon: BarChart3 },
  { href: "/customers", label: "Customers & Fleet", icon: Users },
  { href: "/settings", label: "Shop Settings", icon: Settings },
];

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
          VISCARA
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [storageMode, setStorageMode] = useState<"supabase" | "local" | null>(
    null
  );

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.storage_mode) setStorageMode(d.storage_mode);
      })
      .catch(() => {});
  }, []);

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
        {NAV_ITEMS.map((item) => {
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
                "flex min-h-[40px] items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors",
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

      <div className="border-t border-white/10 p-3">
        <Link
          href="/settings"
          className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs hover:bg-white/10"
        >
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "size-2 rounded-full",
                storageMode === "supabase"
                  ? "bg-emerald-400"
                  : "bg-amber-400"
              )}
            />
            <span className="font-medium text-zinc-200">
              {storageMode === "supabase"
                ? "Supabase Connected"
                : "Local Preview Mode"}
            </span>
          </div>
          <span className="font-mono text-[10px] text-zinc-400">LKR</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas">
      {/* Desktop Fixed Sidebar */}
      <aside className="no-print hidden w-[232px] shrink-0 lg:fixed lg:inset-y-0 lg:left-0 lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-[250px] max-w-[82vw]">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[232px]">
        {/* Mobile Header */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface px-4 lg:hidden">
          <ViscaraLogo />
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex size-10 items-center justify-center rounded-lg border border-line bg-surface-subtle text-ink hover:bg-canvas"
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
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
