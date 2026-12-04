"use client";

import { Suspense, use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, FileText, Printer, Receipt } from "lucide-react";
import Link from "next/link";
import {
  A4InvoiceView,
  ThermalReceiptView,
} from "@/components/PrintableInvoice";
import { cn } from "@/lib/format";
import type { Sale, ShopSettings } from "@/types/pos";

function PrintInvoiceContent({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const initialFmt =
    searchParams.get("format") === "a4" ? "a4" : "thermal";

  const [format, setFormat] = useState<"thermal" | "a4">(initialFmt);
  const [sale, setSale] = useState<Sale | null>(null);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/sales/${id}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error);
        else {
          setSale(d.sale);
          setSettings(d.settings);
          if (!searchParams.get("format") && d.settings?.default_invoice_format) {
            setFormat(d.settings.default_invoice_format);
          }
        }
      })
      .catch(() => setError("Failed to load invoice"));
  }, [id, searchParams]);

  const triggerPrint = () => {
    if (format === "thermal") {
      document.body.classList.add("print-thermal");
    } else {
      document.body.classList.remove("print-thermal");
    }
    window.print();
    setTimeout(() => document.body.classList.remove("print-thermal"), 400);
  };

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm font-semibold text-danger">{error}</p>
        <Link
          href="/sales"
          className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Sales
        </Link>
      </div>
    );
  }

  if (!sale || !settings) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-ink-muted">
        Loading invoice...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas print:bg-white">
      <div className="no-print sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3">
        <div className="flex items-center gap-3">
          <Link
            href="/sales"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas"
          >
            <ArrowLeft className="size-3.5" />
            Back
          </Link>
          <span className="font-mono text-sm font-bold">
            {sale.invoice_number}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-line bg-surface-subtle p-0.5">
            <button
              type="button"
              onClick={() => setFormat("thermal")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold",
                format === "thermal"
                  ? "bg-[#141416] text-white"
                  : "text-ink-secondary"
              )}
            >
              <Receipt className="size-3.5" />
              80mm Thermal
            </button>
            <button
              type="button"
              onClick={() => setFormat("a4")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold",
                format === "a4"
                  ? "bg-[#141416] text-white"
                  : "text-ink-secondary"
              )}
            >
              <FileText className="size-3.5" />
              A4 Invoice
            </button>
          </div>
          <button
            type="button"
            onClick={triggerPrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
          >
            <Printer className="size-4" />
            Print Now
          </button>
        </div>
      </div>

      <div className="p-6 print:p-0">
        <div className="mx-auto w-fit rounded-xl border border-line bg-white shadow-sm print:w-full print:rounded-none print:border-none print:shadow-none">
          {format === "thermal" ? (
            <ThermalReceiptView sale={sale} settings={settings} />
          ) : (
            <A4InvoiceView sale={sale} settings={settings} />
          )}
        </div>
      </div>
    </div>
  );
}

export default function DedicatedPrintInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-ink-muted">
          Preparing printable invoice...
        </div>
      }
    >
      <PrintInvoiceContent id={id} />
    </Suspense>
  );
}
