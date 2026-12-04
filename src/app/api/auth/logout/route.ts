import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/server-auth";
import { logActivity } from "@/lib/repository";
import { SESSION_COOKIE_NAME } from "@/lib/session";

export async function POST() {
  const session = await getServerSession();
  if (session) {
    await logActivity({
      session,
      action: "LOGOUT",
      entity_type: "auth",
      entity_id: session.userId,
      summary: `${session.fullName} signed out`,
    });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
