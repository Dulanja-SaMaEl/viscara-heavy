import { NextResponse } from "next/server";
import { logActivity, updateCustomer } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { id } = await context.params;
    const body = await req.json();
    const customer = await updateCustomer(id, body);
    await logActivity({
      session,
      action: "CUSTOMER_UPDATED",
      entity_type: "customer",
      entity_id: customer.id,
      summary: `Updated customer ${customer.name} (Credit balance Rs. ${customer.credit_balance})`,
    });
    return NextResponse.json({ customer });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update customer" },
      { status: 400 }
    );
  }
}
