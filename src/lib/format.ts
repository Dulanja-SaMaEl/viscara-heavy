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
      timeZone: "Asia/Colombo",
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

export function formatTimeOnly(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Colombo",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return "";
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

export function toSriLankaDateISO(isoOrDate: string | Date): string {
  try {
    const dt = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
    // Asia/Colombo is fixed UTC+05:30 year-round (no DST)
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Colombo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(dt);
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return typeof isoOrDate === "string" ? isoOrDate.slice(0, 10) : todayISO();
  }
}

export function todayISO(): string {
  return toSriLankaDateISO(new Date());
}

export function daysAgoISO(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - days);
  return toSriLankaDateISO(dt);
}
