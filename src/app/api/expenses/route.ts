import { NextResponse } from "next/server";
import { z } from "zod";
import { createExpense, listExpenses, logActivity } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";
import { formatLKR, todayISO } from "@/lib/format";

const expenseSchema = z.object({
  category: z.string().min(1).default("General"),
  description: z.string().min(1),
  amount: z.coerce.number().positive(),
  payment_method: z.string().default("cash"),
  paid_to: z.string().nullable().optional(),
  reference_no: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  expense_date: z.string().default(() => todayISO()),
});

export async function GET(req: Request) {
  const { errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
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
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const body = await req.json();
    const parsed = expenseSchema.parse(body);
    const expense = await createExpense({
      category: parsed.category.trim(),
      description: parsed.description.trim(),
      amount: parsed.amount,
      payment_method: parsed.payment_method,
      paid_to: parsed.paid_to?.trim() || null,
      reference_no: parsed.reference_no?.trim() || null,
      notes: parsed.notes?.trim() || null,
      recorded_by: session.fullName,
      expense_date: parsed.expense_date,
    });
    await logActivity({
      session,
      action: "EXPENSE_CREATED",
      entity_type: "expense",
      entity_id: expense.id,
      summary: `Logged ${expense.category} expense: ${expense.description} (${formatLKR(expense.amount)})`,
      metadata: {
        category: expense.category,
        amount: expense.amount,
        payment_method: expense.payment_method,
        expense_date: expense.expense_date,
      },
    });
    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record expense" },
      { status: 400 }
    );
  }
}
