import { NextResponse } from "next/server";
import { z } from "zod";
import { createExpense, listExpenses } from "@/lib/repository";
import { todayISO } from "@/lib/format";

const expenseSchema = z.object({
  category: z.string().default("General"),
  description: z.string().min(1),
  amount: z.coerce.number().positive(),
  payment_method: z.string().default("cash"),
  expense_date: z.string().default(() => todayISO()),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const from = searchParams.get("from") || undefined;
    const to = searchParams.get("to") || undefined;
    const expenses = await listExpenses(from, to);
    return NextResponse.json({ expenses });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load expenses" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = expenseSchema.parse(body);
    const expense = await createExpense(parsed);
    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record expense" },
      { status: 400 }
    );
  }
}
