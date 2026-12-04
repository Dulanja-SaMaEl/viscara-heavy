import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatLKR(amount: number | null | undefined, symbol = "Rs."): string {
  const val = Number(amount ?? 0);
  if (!Number.isFinite(val)) return `${symbol} 0.00`;
  const sign = val < 0 ? "-" : "";
  const formatted = Math.abs(val).toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}${symbol} ${formatted}`;
}

export function formatLKRCompact(amount: number | null | undefined): string {
  const val = Number(amount ?? 0);
  if (!Number.isFinite(val)) return "Rs. 0";
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}Rs. ${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}Rs. ${(abs / 1_000).toFixed(1)}k`;
  return `${sign}Rs. ${abs.toFixed(0)}`;
}

export function formatQty(qty: number, isLoose?: boolean): string {
  const n = Number(qty ?? 0);
  if (Number.isInteger(n)) return String(n);
  return isLoose ? n.toFixed(2).replace(/\.?0+$/, "") : n.toFixed(2);
}

export function calcMarkupPct(purchase: number, selling: number): number {
  if (!purchase || purchase <= 0 || !selling || selling <= 0) return 0;
  return ((selling - purchase) / purchase) * 100;
}

export function calcGrossMarginPct(revenue: number, cost: number): number {
  if (!revenue || revenue <= 0) return 0;
  return ((revenue - cost) / revenue) * 100;
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateOnly(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      year: "numeric",
      month: "short",
      day: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function daysAgoISO(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
