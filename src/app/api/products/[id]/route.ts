import { NextResponse } from "next/server";
import { deleteProduct, logActivity, updateProduct } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";
import { formatLKR } from "@/lib/format";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { id } = await context.params;
    const body = await req.json();
    const updated = await updateProduct(id, body);
    await logActivity({
      session,
      action: "PRODUCT_UPDATED",
      entity_type: "product",
      entity_id: updated.sku,
      summary: `Updated ${updated.sku} (${updated.name}) — Buy ${formatLKR(updated.purchase_price)}, Sell ${formatLKR(updated.selling_price)}`,
    });
    return NextResponse.json({ product: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update product" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { id } = await context.params;
    await deleteProduct(id);
    await logActivity({
      session,
      action: "PRODUCT_ARCHIVED",
      entity_type: "product",
      entity_id: id,
      summary: `Archived product (${id.slice(0, 8)})`,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to archive product" },
      { status: 400 }
    );
  }
}
