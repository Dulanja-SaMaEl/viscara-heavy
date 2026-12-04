import { NextResponse } from "next/server";
import { z } from "zod";
import { createUser, listUsers, logActivity } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";

const createUserSchema = z.object({
  username: z.string().min(3).max(32),
  full_name: z.string().min(1),
  role: z.enum(["admin", "cashier"]),
  password: z.string().min(6),
});

export async function GET() {
  const { errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const users = await listUsers();
    return NextResponse.json({ users });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load users" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const body = await req.json();
    const parsed = createUserSchema.parse(body);
    const user = await createUser(parsed);
    await logActivity({
      session,
      action: "USER_CREATED",
      entity_type: "user",
      entity_id: user.id,
      summary: `Created ${user.role} login "${user.username}" (${user.full_name})`,
      metadata: { username: user.username, role: user.role },
    });
    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create user" },
      { status: 400 }
    );
  }
}
