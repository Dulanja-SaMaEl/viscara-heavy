"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Car,
  CreditCard,
  Droplets,
  Landmark,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  User,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { InvoicePrintModal } from "@/components/PrintableInvoice";
import { cn, formatLKR, formatQty, parsePackVolumeMl } from "@/lib/format";
import {
  PRODUCT_CATEGORIES,
  type Customer,
  type PaymentMethod,
  type Product,
  type Sale,
  type ShopSettings,
} from "@/types/pos";

interface CartLine {
  product: Product;
  quantity: number;
  unitPrice: number;
  baseUnitPrice: number;
  discount: number;
  mlMode: boolean;
  mlInput: string;
  cashInput: string;
  totalInput: string;
  isCustomTotal: boolean;
}

const ML_PRESETS = [
  { label: "100ml", ml: 100 },
  { label: "180ml", ml: 180 },
  { label: "250ml", ml: 250 },
  { label: "375ml", ml: 375 },
  { label: "500ml", ml: 500 },
  { label: "750ml", ml: 750 },
  { label: "1L", ml: 1000 },
  { label: "1.5L", ml: 1500 },
  { label: "2L", ml: 2000 },
];

const CASH_PRESETS = [200, 300, 400, 500, 750, 1000];

function formatEditableAmount(n: number): string {
  const rounded = Number(Math.max(0, n).toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

/**
 * Computes exact { unitPrice, discount } so round(quantity * unitPrice - discount, 2)
 * equals targetTotal to the exact cent in both Supabase RPC and Local Store.
 */
function resolveLinePricing(
  quantity: number,
  targetTotal: number
): { unitPrice: number; discount: number } {
  const safeQty = Math.max(0.001, Number(quantity.toFixed(3)));
  const safeTotal = Math.max(0, Number(targetTotal.toFixed(2)));
  if (safeTotal === 0) return { unitPrice: 0, discount: 0 };

  const targetCents = Math.round(safeTotal * 100);
  const rawUnit = safeTotal / safeQty;
  const unitRound = Math.round(rawUnit * 100) / 100;
  if (Math.round(safeQty * unitRound * 100) === targetCents) {
    return { unitPrice: unitRound, discount: 0 };
  }

  const unitCeil = Math.ceil(rawUnit * 100) / 100;
  const gross = Number((safeQty * unitCeil).toFixed(2));
  const diff = Number((gross - safeTotal).toFixed(2));
  if (diff >= 0) {
    return { unitPrice: unitCeil, discount: diff };
  }
  return { unitPrice: unitRound, discount: 0 };
}

export function PosTerminal() {
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("ALL");
  const [brandFilter, setBrandFilter] = useState<string>("ALL");
  const [looseOnly, setLooseOnly] = useState(false);
  const [bageKalaOnly, setBageKalaOnly] = useState(false);

  // Cart & Checkout
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [vehicleNo, setVehicleNo] = useState("");
  const [billDiscount, setBillDiscount] = useState<string>("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [amountTendered, setAmountTendered] = useState<string>("");
  const [cashierName, setCashierName] = useState("Counter 1");
  const [userRole, setUserRole] = useState<"admin" | "cashier">("cashier");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Post-sale printable invoice modal
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    try {
      const [pRes, cRes, sRes, meRes] = await Promise.all([
        fetch("/api/products"),
        fetch("/api/customers"),
        fetch("/api/settings"),
        fetch("/api/auth/me"),
      ]);
      const [pData, cData, sData, meData] = await Promise.all([
        pRes.json(),
        cRes.json(),
        sRes.json(),
        meRes.ok ? meRes.json() : Promise.resolve(null),
      ]);
      setProducts(pData.products || []);
      setCustomers(cData.customers || []);
      setSettings(sData.settings || null);
      if (meData?.user) {
        setCashierName(meData.user.full_name);
        setUserRole(meData.user.role);
      }
    } catch {
      toast.error("Failed to load POS catalog");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Keyboard shortcuts: "/" focuses search, "F9" submits checkout
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeProducts = useMemo(
    () => products.filter((p) => p.pricing_status === "active" && p.selling_price > 0),
    [products]
  );

  const brands = useMemo(() => {
    const set = new Set<string>();
    activeProducts.forEach((p) => {
      if (category === "ALL" || p.category === category) {
        set.add(p.brand);
      }
    });
    return Array.from(set).sort();
  }, [activeProducts, category]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (category !== "ALL" && p.category !== category) return false;
      if (brandFilter !== "ALL" && p.brand !== brandFilter) return false;
      if (looseOnly && !p.is_loose) return false;
      if (bageKalaOnly && !p.stock_parent_id && p.subcategory !== "Bage / Kala") {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.legacy_code && p.legacy_code.toLowerCase().includes(q)) ||
        p.brand.toLowerCase().includes(q) ||
        (p.viscosity_grade && p.viscosity_grade.toLowerCase().includes(q)) ||
        p.pack_size.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, category, brandFilter, looseOnly, bageKalaOnly, search]);

  const addToCart = (product: Product) => {
    const baseMl = parsePackVolumeMl(product.pack_size);
    setCart((prev) => {
      const idx = prev.findIndex((line) => line.product.id === product.id);
      if (idx !== -1) {
        const next = [...prev];
        const current = next[idx];
        const step = product.is_loose ? 0.5 : 1;
        const nextQty = Number((current.quantity + step).toFixed(3));
        const rate = current.baseUnitPrice;
        const nextTotal = Math.max(0, nextQty * rate - current.discount);
        next[idx] = {
          ...current,
          quantity: nextQty,
          unitPrice: rate,
          mlInput: String(Math.round(nextQty * baseMl)),
          cashInput: "",
          totalInput: formatEditableAmount(nextTotal),
          isCustomTotal: false,
        };
        return next;
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          unitPrice: product.selling_price,
          baseUnitPrice: product.selling_price,
          discount: 0,
          mlMode: product.is_loose,
          mlInput: String(baseMl),
          cashInput: "",
          totalInput: formatEditableAmount(product.selling_price),
          isCustomTotal: false,
        },
      ];
    });
  };

  const updateLineQty = (productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((l) => l.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((l) => {
        if (l.product.id !== productId) return l;
        const nextQty = Number(qty.toFixed(3));
        const baseMl = parsePackVolumeMl(l.product.pack_size);
        const rate = l.baseUnitPrice;
        const nextDisc = l.isCustomTotal ? 0 : l.discount;
        const nextTotal = Math.max(0, nextQty * rate - nextDisc);
        return {
          ...l,
          quantity: nextQty,
          unitPrice: rate,
          discount: nextDisc,
          mlInput: String(Math.round(nextQty * baseMl)),
          cashInput: "",
          totalInput: formatEditableAmount(nextTotal),
          isCustomTotal: false,
        };
      })
    );
  };

  const updateLineMl = (productId: string, rawMl: string) => {
    setCart((prev) =>
      prev.map((l) => {
        if (l.product.id !== productId) return l;
        const mlNum = parseFloat(rawMl);
        const baseMl = parsePackVolumeMl(l.product.pack_size);
        if (!Number.isFinite(mlNum) || mlNum <= 0) {
          return { ...l, mlInput: rawMl };
        }
        const nextQty = Math.max(0.001, Number((mlNum / baseMl).toFixed(3)));
        const rate = l.baseUnitPrice;
        const nextDisc = l.isCustomTotal ? 0 : l.discount;
        const nextTotal = Math.max(0, nextQty * rate - nextDisc);
        return {
          ...l,
          mlInput: rawMl,
          quantity: nextQty,
          unitPrice: rate,
          discount: nextDisc,
          cashInput: "",
          totalInput: formatEditableAmount(nextTotal),
          isCustomTotal: false,
        };
      })
    );
  };

  // Pour by Cash Amount (e.g. "Give Rs. 300 worth") -> auto-calculates exact ml AND locks exact cash price
  const updateLineByCash = (productId: string, rawCash: string) => {
    setCart((prev) =>
      prev.map((l) => {
        if (l.product.id !== productId) return l;
        const cashNum = parseFloat(rawCash);
        if (!Number.isFinite(cashNum) || cashNum <= 0) {
          return { ...l, cashInput: rawCash };
        }
        const rate =
          l.baseUnitPrice > 0 ? l.baseUnitPrice : l.product.selling_price;
        const baseMl = parsePackVolumeMl(l.product.pack_size);
        if (rate <= 0) {
          return { ...l, cashInput: rawCash };
        }
        const calcMl = Math.max(1, Math.round((cashNum / rate) * baseMl));
        const nextQty = Math.max(0.001, Number((calcMl / baseMl).toFixed(3)));
        const resolved = resolveLinePricing(nextQty, cashNum);
        return {
          ...l,
          quantity: nextQty,
          mlInput: String(calcMl),
          cashInput: rawCash,
          unitPrice: resolved.unitPrice,
          discount: resolved.discount,
          totalInput: formatEditableAmount(cashNum),
          isCustomTotal: true,
        };
      })
    );
  };

  // Directly edit the line Cash Amount (Rs.) while keeping the current ml / Qty untouched
  const updateLineTotal = (productId: string, rawTotal: string) => {
    setCart((prev) =>
      prev.map((l) => {
        if (l.product.id !== productId) return l;
        if (rawTotal.trim() === "") {
          return { ...l, totalInput: "" };
        }
        const target = parseFloat(rawTotal);
        if (!Number.isFinite(target) || target < 0) {
          return { ...l, totalInput: rawTotal };
        }
        const resolved = resolveLinePricing(l.quantity, target);
        return {
          ...l,
          totalInput: rawTotal,
          unitPrice: resolved.unitPrice,
          discount: resolved.discount,
          cashInput: "",
          isCustomTotal: true,
        };
      })
    );
  };

  const resetLinePricing = (productId: string) => {
    setCart((prev) =>
      prev.map((l) => {
        if (l.product.id !== productId) return l;
        const stdRate = l.product.selling_price;
        const nextTotal = Math.max(0, l.quantity * stdRate);
        return {
          ...l,
          unitPrice: stdRate,
          baseUnitPrice: stdRate,
          discount: 0,
          cashInput: "",
          totalInput: formatEditableAmount(nextTotal),
          isCustomTotal: false,
        };
      })
    );
  };

  const toggleLineMlMode = (productId: string) => {
    setCart((prev) =>
      prev.map((l) => {
        if (l.product.id !== productId) return l;
        const baseMl = parsePackVolumeMl(l.product.pack_size);
        return {
          ...l,
          mlMode: !l.mlMode,
          mlInput: String(Math.round(l.quantity * baseMl)),
        };
      })
    );
  };

  const updateLinePrice = (productId: string, unitPrice: number) => {
    const safeRate = Math.max(0, unitPrice);
    setCart((prev) =>
      prev.map((l) => {
        if (l.product.id !== productId) return l;
        const nextDisc = l.isCustomTotal ? 0 : l.discount;
        const nextTotal = Math.max(0, l.quantity * safeRate - nextDisc);
        return {
          ...l,
          unitPrice: safeRate,
          baseUnitPrice: safeRate,
          discount: nextDisc,
          cashInput: "",
          totalInput: formatEditableAmount(nextTotal),
          isCustomTotal: false,
        };
      })
    );
  };

  const updateLineDiscount = (productId: string, discount: number) => {
    const safeDisc = Math.max(0, discount);
    setCart((prev) =>
      prev.map((l) => {
        if (l.product.id !== productId) return l;
        const nextTotal = Math.max(0, l.quantity * l.unitPrice - safeDisc);
        return {
          ...l,
          discount: safeDisc,
          totalInput: formatEditableAmount(nextTotal),
          isCustomTotal: false,
        };
      })
    );
  };

  const removeLine = (productId: string) => {
    setCart((prev) => prev.filter((l) => l.product.id !== productId));
  };

  const handleSelectCustomer = (id: string) => {
    setSelectedCustomerId(id);
    if (!id) {
      setCustomerName("");
      setCustomerPhone("");
      setVehicleNo("");
      return;
    }
    const found = customers.find((c) => c.id === id);
    if (found) {
      setCustomerName(found.name);
      setCustomerPhone(found.phone || "");
      setVehicleNo(found.vehicle_no || "");
    }
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let totalCost = 0;
    for (const line of cart) {
      const lt = Math.max(
        0,
        Number((line.quantity * line.unitPrice - line.discount).toFixed(2))
      );
      subtotal += lt;
      totalCost += line.quantity * line.product.purchase_price;
    }
    const orderDisc = Math.max(0, Number(billDiscount) || 0);
    const netPreTax = Math.max(0, subtotal - orderDisc);
    const taxRate =
      settings?.tax_enabled && settings.tax_rate > 0 ? settings.tax_rate : 0;
    const taxAmount = Number(((netPreTax * taxRate) / 100).toFixed(2));
    const grandTotal = Number((netPreTax + taxAmount).toFixed(2));
    const grossProfit = Number((netPreTax - totalCost).toFixed(2));
    const tenderedNum =
      paymentMethod === "cash"
        ? Number(amountTendered) || grandTotal
        : grandTotal;
    const changeDue =
      paymentMethod === "cash"
        ? Math.max(0, Number((tenderedNum - grandTotal).toFixed(2)))
        : 0;

    return {
      subtotal,
      orderDisc,
      taxAmount,
      grandTotal,
      grossProfit,
      tenderedNum,
      changeDue,
    };
  }, [cart, billDiscount, settings, paymentMethod, amountTendered]);

  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.error("Add products to the cart before completing a sale.");
      return;
    }
    if (
      paymentMethod === "cash" &&
      amountTendered !== "" &&
      Number(amountTendered) < totals.grandTotal
    ) {
      toast.error("Cash tendered is less than the grand total.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: selectedCustomerId || null,
          customer_name: customerName.trim() || "Walk-in Customer",
          customer_phone: customerPhone.trim() || null,
          vehicle_no: vehicleNo.trim().toUpperCase() || null,
          discount_amount: totals.orderDisc,
          payment_method: paymentMethod,
          amount_tendered:
            paymentMethod === "cash"
              ? Number(amountTendered) || totals.grandTotal
              : totals.grandTotal,
          cashier_name: cashierName.trim() || "Counter 1",
          notes: notes.trim() || null,
          items: cart.map((line) => ({
            product_id: line.product.id,
            quantity: line.quantity,
            unit_price: line.unitPrice,
            discount_amount: line.discount,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout failed");

      toast.success(`Invoice ${data.sale.invoice_number} created`);
      setCompletedSale(data.sale);
      setCart([]);
      setBillDiscount("0");
      setAmountTendered("");
      setSelectedCustomerId("");
      setCustomerName("");
      setCustomerPhone("");
      setVehicleNo("");
      setNotes("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="no-print grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        {/* LEFT: Product Catalog & Filters */}
        <section className="flex flex-col gap-3">
          {/* Page Control Bar */}
          <div className="rounded-xl border border-line bg-surface p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
                <input
                  ref={searchRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search oil name, grade (10W-30, 15W-40), brand, or SKU...  [/]"
                  className="h-10 w-full rounded-lg border border-line bg-surface-subtle pr-8 pl-9 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-white"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-ink-muted hover:text-ink"
                    aria-label="Clear search"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>

              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                aria-label="Filter by brand"
                className="h-10 rounded-lg border border-line bg-surface-subtle px-3 text-xs font-semibold text-ink"
              >
                <option value="ALL">All Brands ({brands.length})</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setLooseOnly((v) => !v);
                  setBageKalaOnly(false);
                }}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold",
                  looseOnly
                    ? "border-brand bg-brand-soft text-brand"
                    : "border-line bg-surface-subtle text-ink-secondary hover:text-ink"
                )}
              >
                <Droplets className="size-3.5" />
                Loose Oils
              </button>

              <button
                type="button"
                onClick={() => {
                  setBageKalaOnly((v) => !v);
                  setLooseOnly(false);
                }}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold",
                  bageKalaOnly
                    ? "border-[#141416] bg-[#141416] text-white"
                    : "border-line bg-surface-subtle text-ink-secondary hover:text-ink"
                )}
              >
                Bage / Kala
              </button>
            </div>

            {/* Category Pills */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCategory("ALL");
                  setBrandFilter("ALL");
                }}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold",
                  category === "ALL"
                    ? "bg-[#141416] text-white"
                    : "bg-canvas text-ink-secondary hover:bg-line/70 hover:text-ink"
                )}
              >
                All ({activeProducts.length})
              </button>
              {PRODUCT_CATEGORIES.map((cat) => {
                const count = activeProducts.filter(
                  (p) => p.category === cat
                ).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      setBrandFilter("ALL");
                    }}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-semibold",
                      category === cat
                        ? "bg-brand text-white"
                        : "bg-canvas text-ink-secondary hover:bg-line/70 hover:text-ink"
                    )}
                  >
                    {cat}{" "}
                    <span className="opacity-75">({count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product Grid */}
          {loading ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 9 }).map((_, i) => (
                <div
                  key={i}
                  className="h-32 animate-pulse rounded-xl border border-line bg-surface"
                />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-surface py-16 text-center">
              <ShoppingBag className="size-8 text-ink-muted" />
              <p className="mt-3 text-sm font-semibold text-ink">
                No priced products match your filter
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Clear filters or activate pending-price items in Inventory &
                Pricing.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((prod) => {
                const inCart = cart.find((c) => c.product.id === prod.id);
                const isLinked = Boolean(prod.stock_parent_id);
                const displayStock = isLinked
                  ? Number(prod.parent_stock ?? 0)
                  : prod.current_stock;
                const isLow =
                  displayStock > 0 &&
                  displayStock <= (isLinked ? 3 : prod.reorder_level);
                const isOut = displayStock <= 0;

                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => addToCart(prod)}
                    className={cn(
                      "group relative flex flex-col justify-between rounded-xl border bg-surface p-3.5 text-left shadow-2xs hover:border-brand hover:shadow-sm",
                      inCart
                        ? "border-brand ring-1 ring-brand/30"
                        : "border-line"
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium text-ink-muted">
                          {prod.sku}
                        </span>
                        <div className="flex items-center gap-1">
                          {prod.viscosity_grade && (
                            <span className="rounded bg-[#141416] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                              {prod.viscosity_grade}
                            </span>
                          )}
                          {prod.is_loose && (
                            <span className="rounded bg-brand-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand">
                              LOOSE
                            </span>
                          )}
                          {isLinked && (
                            <span className="rounded bg-profit-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-profit">
                              {prod.pack_size}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 line-clamp-2 text-[13.5px] font-bold leading-snug text-ink group-hover:text-brand">
                        {prod.name}
                      </div>

                      <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-ink-secondary">
                        <span className="font-semibold">{prod.brand}</span>
                        <span>·</span>
                        <span>{prod.pack_size}</span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-end justify-between border-t border-line/80 pt-2.5">
                      <div>
                        <div className="font-mono text-[15px] font-extrabold text-ink tabular-nums">
                          {formatLKR(prod.selling_price)}
                        </div>
                        {prod.min_selling_price && (
                          <div className="font-mono text-[10px] text-ink-muted tabular-nums">
                            Floor {formatLKR(prod.min_selling_price)}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                            isOut
                              ? "bg-danger-soft text-danger"
                              : isLow
                                ? "bg-brand-soft text-brand"
                                : "bg-profit-soft text-profit"
                          )}
                        >
                          {formatQty(displayStock, prod.is_loose || isLinked)}
                          {prod.is_loose || isLinked ? "L" : ""}
                        </span>
                        {inCart && (
                          <span className="flex size-6 items-center justify-center rounded-full bg-brand font-mono text-[11px] font-bold text-white tabular-nums">
                            {formatQty(inCart.quantity, prod.is_loose)}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT: Active Bill & Checkout Terminal */}
        <aside className="flex flex-col rounded-xl border border-line bg-surface shadow-sm xl:sticky xl:top-5 xl:h-[calc(100vh-2.5rem)]">
          {/* Bill Header */}
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <h1 className="text-sm font-bold text-ink">Current Bill</h1>
              <p className="text-[11px] text-ink-muted">
                {cart.length} {cart.length === 1 ? "line" : "lines"} ·{" "}
                {cashierName}
              </p>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs font-semibold text-danger hover:underline"
              >
                Clear Cart
              </button>
            )}
          </div>

          {/* Customer & Vehicle Plate Strip */}
          <div className="border-b border-line bg-surface-subtle px-4 py-3">
            <div className="grid grid-cols-1 gap-2">
              <select
                value={selectedCustomerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                aria-label="Select existing customer"
                className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-ink"
              >
                <option value="">Walk-in Customer (or select saved)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.vehicle_no ? ` — ${c.vehicle_no}` : ""}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <div className="relative">
                  <User className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Customer name"
                    className="h-9 w-full rounded-lg border border-line bg-white pr-2 pl-8 text-xs text-ink placeholder:text-ink-muted"
                  />
                </div>
                <div className="relative">
                  <Car className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="text"
                    value={vehicleNo}
                    onChange={(e) => setVehicleNo(e.target.value.toUpperCase())}
                    placeholder="Vehicle e.g. WP CAB-1234"
                    className="h-9 w-full rounded-lg border border-line bg-white pr-2 pl-8 font-mono text-xs uppercase text-ink placeholder:font-sans placeholder:normal-case placeholder:text-ink-muted"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Cart Items Scroll Area */}
          <div className="flex-1 overflow-y-auto px-4 py-3">
            {cart.length === 0 ? (
              <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center">
                <div className="flex size-11 items-center justify-center rounded-full bg-canvas text-ink-muted">
                  <ShoppingBag className="size-5" />
                </div>
                <p className="mt-2.5 text-xs font-semibold text-ink">
                  Tap any lubricant to start a bill
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Loose oils support 0.5L, 1.5L, and custom decimal pours.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {cart.map((line) => {
                  const lineTotal = Math.max(
                    0,
                    Number(
                      (line.quantity * line.unitPrice - line.discount).toFixed(2)
                    )
                  );
                  const belowFloor =
                    line.product.min_selling_price !== null &&
                    line.unitPrice < line.product.min_selling_price;
                  const requiredStock = line.product.stock_parent_id
                    ? line.quantity * (line.product.stock_deduct_multiplier || 1)
                    : line.quantity;
                  const availableStock = line.product.stock_parent_id
                    ? Number(line.product.parent_stock ?? 0)
                    : line.product.current_stock;
                  const exceedsStock = requiredStock > availableStock;

                  return (
                    <div
                      key={line.product.id}
                      className="rounded-lg border border-line bg-surface-subtle p-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-ink">
                            {line.product.name}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10.5px] text-ink-muted">
                            <span>{line.product.sku}</span>
                            <span>·</span>
                            <span>{line.product.pack_size}</span>
                            {line.product.min_selling_price && (
                              <span className="text-brand">
                                · Min Rs.{line.product.min_selling_price}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleLineMlMode(line.product.id)}
                            className={cn(
                              "rounded px-1.5 py-0.5 font-mono text-[10px] font-bold",
                              line.mlMode
                                ? "bg-brand text-white"
                                : "border border-line bg-white text-ink-secondary hover:border-brand hover:text-brand"
                            )}
                            title="Adjust by exact ml or by cash amount (Rs.)"
                          >
                            ml / Rs.
                          </button>
                          <button
                            type="button"
                            onClick={() => removeLine(line.product.id)}
                            className="rounded p-1 text-ink-muted hover:bg-danger-soft hover:text-danger"
                            aria-label={`Remove ${line.product.name}`}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Universal ml & Cash-Amount helper panel (auto-open for loose oils, 1-click toggle for ANY product) */}
                      {line.mlMode && (
                        <div className="mt-2 flex flex-col gap-2 rounded-md border border-line bg-white p-2">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <label className="font-mono text-[10px] font-bold text-ink-secondary">
                                  Custom ml:
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  step="10"
                                  value={line.mlInput}
                                  onChange={(e) =>
                                    updateLineMl(line.product.id, e.target.value)
                                  }
                                  placeholder="e.g. 350"
                                  aria-label="Custom ml amount"
                                  className="h-7 w-20 rounded border border-brand/50 bg-surface-subtle px-2 text-right font-mono text-xs font-bold text-ink tabular-nums focus:border-brand focus:bg-white"
                                />
                                <span className="font-mono text-[10px] font-semibold text-ink-muted">
                                  ml
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                                = {formatQty(line.quantity, true)}{" "}
                                {line.product.is_loose ? "L" : `× ${line.product.pack_size}`}
                              </span>
                            </div>

                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {ML_PRESETS.map((preset) => {
                                const activeMl =
                                  Math.round(
                                    line.quantity *
                                      parsePackVolumeMl(line.product.pack_size)
                                  ) === preset.ml;
                                return (
                                  <button
                                    key={preset.ml}
                                    type="button"
                                    onClick={() =>
                                      updateLineMl(
                                        line.product.id,
                                        String(preset.ml)
                                      )
                                    }
                                    className={cn(
                                      "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                                      activeMl
                                        ? "bg-brand text-white"
                                        : "border border-line bg-surface-subtle text-ink-secondary hover:border-brand"
                                    )}
                                  >
                                    {preset.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Pour by Cash (e.g. "Give Rs. 300 worth") -> auto-calculates ml */}
                          <div className="border-t border-dashed border-line pt-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <label className="font-mono text-[10px] font-bold text-ink-secondary">
                                  For Rs. (auto ml):
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  step="10"
                                  value={line.cashInput}
                                  onChange={(e) =>
                                    updateLineByCash(
                                      line.product.id,
                                      e.target.value
                                    )
                                  }
                                  placeholder="e.g. 300"
                                  aria-label="Pour by cash amount in rupees"
                                  className="h-7 w-20 rounded border border-profit/50 bg-surface-subtle px-2 text-right font-mono text-xs font-bold text-ink tabular-nums focus:border-profit focus:bg-white"
                                />
                              </div>
                              <span className="text-[10px] text-ink-muted">
                                Auto-sets ml
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {CASH_PRESETS.map((amt) => {
                                const activeCash =
                                  line.cashInput !== "" &&
                                  Math.round(lineTotal) === amt;
                                return (
                                  <button
                                    key={amt}
                                    type="button"
                                    onClick={() =>
                                      updateLineByCash(
                                        line.product.id,
                                        String(amt)
                                      )
                                    }
                                    className={cn(
                                      "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                                      activeCash
                                        ? "bg-[#141416] text-white"
                                        : "border border-line bg-surface-subtle text-ink-secondary hover:border-[#141416] hover:text-ink"
                                    )}
                                  >
                                    Rs.{amt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        {/* Qty Controls */}
                        <div className="flex items-center rounded-md border border-line bg-white">
                          <button
                            type="button"
                            onClick={() =>
                              updateLineQty(
                                line.product.id,
                                line.quantity - (line.product.is_loose ? 0.25 : 1)
                              )
                            }
                            className="flex size-7 items-center justify-center text-ink-secondary hover:bg-canvas"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="size-3" />
                          </button>
                          <input
                            type="number"
                            step="0.001"
                            min="0.001"
                            value={line.quantity}
                            onChange={(e) =>
                              updateLineQty(
                                line.product.id,
                                parseFloat(e.target.value) || 0
                              )
                            }
                            aria-label="Quantity"
                            className="w-14 border-x border-line text-center font-mono text-xs font-bold tabular-nums focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateLineQty(
                                line.product.id,
                                line.quantity + (line.product.is_loose ? 0.25 : 1)
                              )
                            }
                            className="flex size-7 items-center justify-center text-ink-secondary hover:bg-canvas"
                            aria-label="Increase quantity"
                          >
                            <Plus className="size-3" />
                          </button>
                        </div>

                        {/* Editable Rate */}
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-ink-muted">@</span>
                          <input
                            type="number"
                            value={line.unitPrice}
                            onChange={(e) =>
                              updateLinePrice(
                                line.product.id,
                                parseFloat(e.target.value) || 0
                              )
                            }
                            aria-label="Unit selling price"
                            title="Unit rate (per 1L or per pack)"
                            className="h-7 w-[68px] rounded border border-line bg-white px-1.5 text-right font-mono text-[11px] tabular-nums"
                          />
                        </div>

                        {/* Editable Line Cash Amount (Rs.) — keeps current ml/Qty, lets cashier set any price */}
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-[10px] font-bold text-ink-secondary">
                            Rs.
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={line.totalInput}
                            onChange={(e) =>
                              updateLineTotal(line.product.id, e.target.value)
                            }
                            onBlur={() => {
                              if (line.totalInput.trim() === "") {
                                updateLineTotal(
                                  line.product.id,
                                  formatEditableAmount(lineTotal)
                                );
                              }
                            }}
                            aria-label="Line cash amount in rupees"
                            title="Editable line cash amount (Rs.) — change to any custom price while keeping ml/Qty"
                            className={cn(
                              "h-7 w-[78px] rounded border px-1.5 text-right font-mono text-xs font-extrabold tabular-nums focus:bg-white",
                              line.isCustomTotal
                                ? "border-brand bg-brand-soft/40 text-brand"
                                : "border-line-strong bg-white text-ink hover:border-brand"
                            )}
                          />
                          {line.isCustomTotal && (
                            <button
                              type="button"
                              onClick={() => resetLinePricing(line.product.id)}
                              title="Reset to standard price"
                              aria-label="Reset to standard price"
                              className="rounded p-0.5 text-ink-muted hover:bg-canvas hover:text-ink"
                            >
                              <RotateCcw className="size-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Optional Line Discount + Alerts */}
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <label className="text-[10px] text-ink-muted">
                            Disc Rs.
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={line.discount || ""}
                            placeholder="0"
                            onChange={(e) =>
                              updateLineDiscount(
                                line.product.id,
                                parseFloat(e.target.value) || 0
                              )
                            }
                            className="h-6 w-16 rounded border border-line bg-white px-1.5 text-right font-mono text-[11px] tabular-nums"
                          />
                        </div>
                        <div className="flex items-center gap-2 text-[10px]">
                          {belowFloor && (
                            <span className="inline-flex items-center gap-0.5 font-semibold text-danger">
                              <AlertTriangle className="size-3" />
                              Below floor
                            </span>
                          )}
                          {exceedsStock && (
                            <span className="inline-flex items-center gap-0.5 font-semibold text-brand">
                              Low stock ({formatQty(availableStock, line.product.is_loose || Boolean(line.product.stock_parent_id))}
                              {line.product.is_loose || line.product.stock_parent_id ? "L" : ""})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Payment & Totals Footer */}
          <div className="border-t border-line bg-surface-subtle p-4">
            {/* Payment Method Selector */}
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: "cash", label: "Cash", icon: Banknote },
                  { id: "card", label: "Card", icon: CreditCard },
                  { id: "bank_transfer", label: "Bank/QR", icon: Landmark },
                  { id: "credit", label: "Credit", icon: Wallet },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 rounded-lg border py-2 text-[11px] font-semibold",
                      paymentMethod === m.id
                        ? "border-[#141416] bg-[#141416] text-white"
                        : "border-line bg-white text-ink-secondary hover:text-ink"
                    )}
                  >
                    <Icon className="size-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>

            {/* Bill Discount & Cash Tendered */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-ink-secondary">
                  Bill Discount (Rs.)
                </label>
                <input
                  type="number"
                  min="0"
                  value={billDiscount}
                  onChange={(e) => setBillDiscount(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-right font-mono text-xs font-semibold tabular-nums"
                />
              </div>

              {paymentMethod === "cash" ? (
                <div>
                  <label className="block text-[11px] font-medium text-ink-secondary">
                    Cash Tendered (Rs.)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={amountTendered}
                    onChange={(e) => setAmountTendered(e.target.value)}
                    placeholder={
                      totals.grandTotal > 0 ? String(totals.grandTotal) : "0"
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-right font-mono text-xs font-semibold tabular-nums"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-medium text-ink-secondary">
                    Cashier
                  </label>
                  <input
                    type="text"
                    value={cashierName}
                    onChange={(e) => setCashierName(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-xs"
                  />
                </div>
              )}
            </div>

            {/* Quick Cash Denominations (LKR) */}
            {paymentMethod === "cash" && totals.grandTotal > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setAmountTendered(String(totals.grandTotal))}
                  className="rounded border border-line bg-white px-2 py-0.5 font-mono text-[10.5px] font-semibold text-ink-secondary hover:border-brand hover:text-brand"
                >
                  Exact
                </button>
                {[500, 1000, 2000, 5000, 10000, 20000].map((note) => (
                  <button
                    key={note}
                    type="button"
                    onClick={() => setAmountTendered(String(note))}
                    className="rounded border border-line bg-white px-2 py-0.5 font-mono text-[10.5px] font-medium text-ink-secondary hover:border-brand hover:text-brand"
                  >
                    {note.toLocaleString()}
                  </button>
                ))}
              </div>
            )}

            {/* Totals Summary */}
            <div className="mt-3 flex flex-col gap-1 border-t border-line pt-2.5 text-xs tabular-nums">
              <div className="flex justify-between text-ink-secondary">
                <span>Subtotal</span>
                <span className="font-mono">{formatLKR(totals.subtotal)}</span>
              </div>
              {totals.orderDisc > 0 && (
                <div className="flex justify-between text-danger">
                  <span>Discount</span>
                  <span className="font-mono">
                    - {formatLKR(totals.orderDisc)}
                  </span>
                </div>
              )}
              {totals.taxAmount > 0 && (
                <div className="flex justify-between text-ink-secondary">
                  <span>Tax ({settings?.tax_rate}%)</span>
                  <span className="font-mono">
                    {formatLKR(totals.taxAmount)}
                  </span>
                </div>
              )}
              <div className="mt-1 flex items-baseline justify-between border-t border-line pt-2">
                <span className="text-sm font-bold text-ink">Grand Total</span>
                <span className="font-mono text-xl font-extrabold text-ink">
                  {formatLKR(totals.grandTotal)}
                </span>
              </div>
              {paymentMethod === "cash" && totals.changeDue > 0 && (
                <div className="flex justify-between font-semibold text-profit">
                  <span>Change Due</span>
                  <span className="font-mono">
                    {formatLKR(totals.changeDue)}
                  </span>
                </div>
              )}
              {userRole === "admin" && cart.length > 0 && (
                <div className="flex justify-between text-[11px] text-ink-muted">
                  <span>Est. Gross Profit</span>
                  <span className="font-mono font-semibold text-profit">
                    {formatLKR(totals.grossProfit)}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={cart.length === 0 || submitting}
              onClick={handleCheckout}
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand text-sm font-bold text-white shadow-sm hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Printer className="size-4" />
              {submitting
                ? "Processing Sale..."
                : "Complete Sale & Print Invoice"}
            </button>
          </div>
        </aside>
      </div>

      {/* Printable Invoice Modal immediately after checkout */}
      {completedSale && settings && (
        <InvoicePrintModal
          sale={completedSale}
          settings={settings}
          onClose={() => setCompletedSale(null)}
        />
      )}
    </>
  );
}
