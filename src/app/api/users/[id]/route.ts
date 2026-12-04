import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity, updateUser } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";

const updateSchema = z.object({
  full_name: z.string().min(1).optional(),
  role: z.enum(["admin", "cashier"]).optional(),
  is_active: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateSchema.parse(body);
    const user = await updateUser(id, parsed);
    await logActivity({
      session,
      action: "USER_UPDATED",
      entity_type: "user",
      entity_id: user.id,
      summary: `Updated account "${user.username}"${parsed.password ? " (password changed)" : ""}${parsed.is_active === false ? " (deactivated)" : ""}`,
      metadata: {
        username: user.username,
        role: user.role,
        is_active: user.is_active,
        password_changed: Boolean(parsed.password),
      },
    });
    return NextResponse.json({ user });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update user" },
      { status: 400 }
    );
  }
}
