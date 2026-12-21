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

export function formatQty(qty: number, _isLoose?: boolean): string {
  const n = Number(qty ?? 0);
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(3).replace(/\.?0+$/, "");
}

export function parsePackVolumeMl(packSize: string | null | undefined): number {
  if (!packSize) return 1000;
  const s = packSize.toUpperCase();
  const mlMatch = s.match(/(\d+(?:\.\d+)?)\s*ML/);
  if (mlMatch) return Math.max(1, Math.round(parseFloat(mlMatch[1])));
  const lMatch = s.match(/(\d+(?:\.\d+)?)\s*L/);
  if (lMatch) return Math.max(1, Math.round(parseFloat(lMatch[1]) * 1000));
  const kgMatch = s.match(/(\d+(?:\.\d+)?)\s*KG/);
  if (kgMatch) return Math.max(1, Math.round(parseFloat(kgMatch[1]) * 1000));
  const gMatch = s.match(/(\d+(?:\.\d+)?)\s*G\b/);
  if (gMatch) return Math.max(1, Math.round(parseFloat(gMatch[1])));
  return 1000;
}

export function formatSaleQtyLabel(
  qty: number,
  isLoose?: boolean,
  packSize?: string | null
): string {
  const n = Number(qty ?? 0);
  if (isLoose) {
    if (n > 0 && n < 1) {
      return `${Math.round(n * 1000)}ml`;
    }
    return `${formatQty(n, true)}L`;
  }
  if (!Number.isInteger(n) && n > 0) {
    const baseMl = parsePackVolumeMl(packSize);
    const ml = Math.round(n * baseMl);
    const isWeight = /\b(KG|G)\b/i.test(packSize || "");
    return isWeight ? `${ml}g` : `${ml}ml`;
  }
  return `${formatQty(n, false)} x`;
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
