"use client";

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/format";

interface PaginationBarProps {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
  pageSizeOptions?: number[];
}

export function PaginationBar({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  const pageNumbers: number[] = [];
  const windowSize = 5;
  let winStart = Math.max(1, safePage - Math.floor(windowSize / 2));
  const winEnd = Math.min(totalPages, winStart + windowSize - 1);
  if (winEnd - winStart + 1 < windowSize) {
    winStart = Math.max(1, winEnd - windowSize + 1);
  }
  for (let i = winStart; i <= winEnd; i++) {
    pageNumbers.push(i);
  }

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-subtle px-4 py-3 text-xs">
      <div className="flex items-center gap-3 text-ink-secondary tabular-nums">
        <span>
          Showing{" "}
          <strong className="font-mono text-ink">
            {start}–{end}
          </strong>{" "}
          of <strong className="font-mono text-ink">{totalItems}</strong>
        </span>

        {onPageSizeChange && (
          <div className="flex items-center gap-1.5">
            <span className="text-ink-muted">Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                onPageChange(1);
              }}
              aria-label="Rows per page"
              className="h-7 rounded-md border border-line bg-white px-2 font-mono text-xs font-semibold text-ink"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(1)}
          aria-label="First page"
          className="flex size-8 items-center justify-center rounded-md border border-line bg-white text-ink-secondary hover:border-brand hover:text-brand disabled:opacity-40"
        >
          <ChevronsLeft className="size-3.5" />
        </button>
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Previous page"
          className="flex size-8 items-center justify-center rounded-md border border-line bg-white text-ink-secondary hover:border-brand hover:text-brand disabled:opacity-40"
        >
          <ChevronLeft className="size-3.5" />
        </button>

        {pageNumbers.map((num) => (
          <button
            key={num}
            type="button"
            onClick={() => onPageChange(num)}
            className={cn(
              "flex h-8 min-w-[32px] items-center justify-center rounded-md px-2 font-mono text-xs font-bold tabular-nums",
              num === safePage
                ? "bg-[#141416] text-white"
                : "border border-line bg-white text-ink-secondary hover:border-brand hover:text-brand"
            )}
          >
            {num}
          </button>
        ))}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Next page"
          className="flex size-8 items-center justify-center rounded-md border border-line bg-white text-ink-secondary hover:border-brand hover:text-brand disabled:opacity-40"
        >
          <ChevronRight className="size-3.5" />
        </button>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(totalPages)}
          aria-label="Last page"
          className="flex size-8 items-center justify-center rounded-md border border-line bg-white text-ink-secondary hover:border-brand hover:text-brand disabled:opacity-40"
        >
          <ChevronsRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
