import { NextResponse } from "next/server";
import { z } from "zod";
import {
  findUserByUsername,
  logActivity,
  touchUserLogin,
} from "@/lib/repository";
import { verifyPassword } from "@/lib/password";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { username, password } = loginSchema.parse(body);

    const user = await findUserByUsername(username);
    if (!user || !user.is_active) {
      return NextResponse.json(
        { error: "Invalid username or password" },
        { status: 401 }
      );
    }

    const ok = verifyPassword(password, user.password_hash);
    if (!ok) {
      return NextResponse.json(
        { error: "Invalid username or password" },
        { status: 401 }
      );
    }

    const sessionUser = {
      userId: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
    };

    const token = await createSessionToken(sessionUser);
    await touchUserLogin(user.id);
    await logActivity({
      session: { ...sessionUser, exp: 0 },
      action: "LOGIN",
      entity_type: "auth",
      entity_id: user.id,
      summary: `${user.full_name} (${user.role}) signed in`,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Login failed" },
      { status: 400 }
    );
  }
}
