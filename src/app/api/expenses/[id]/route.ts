import { NextResponse } from "next/server";
import { deleteExpense, logActivity } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { id } = await context.params;
    await deleteExpense(id);
    await logActivity({
      session,
      action: "EXPENSE_DELETED",
      entity_type: "expense",
      entity_id: id,
      summary: `Deleted expense record (${id.slice(0, 8)})`,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete expense" },
      { status: 400 }
    );
  }
}
