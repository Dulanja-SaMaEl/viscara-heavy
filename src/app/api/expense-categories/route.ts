import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createExpenseCategory,
  listExpenseCategories,
  logActivity,
} from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";

const catSchema = z.object({
  name: z.string().min(1).max(64),
  description: z.string().nullable().optional(),
});

export async function GET() {
  const { errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const categories = await listExpenseCategories();
    return NextResponse.json({ categories });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load categories" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const body = await req.json();
    const parsed = catSchema.parse(body);
    const category = await createExpenseCategory(parsed.name, parsed.description);
    await logActivity({
      session,
      action: "EXPENSE_CATEGORY_ADDED",
      entity_type: "expense_category",
      entity_id: category.id,
      summary: `Added custom expense category "${category.name}"`,
    });
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add category" },
      { status: 400 }
    );
  }
}
