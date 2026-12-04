import { NextResponse } from "next/server";
import {
  getSettings,
  getStorageMode,
  logActivity,
  updateSettings,
} from "@/lib/repository";
import { getSupabaseKeyMode } from "@/lib/supabase";
import { requireApiAuth } from "@/lib/server-auth";

export async function GET() {
  const { errorResponse } = await requireApiAuth(["admin", "cashier"]);
  if (errorResponse) return errorResponse;
  try {
    const settings = await getSettings();
    return NextResponse.json({
      settings,
      storage_mode: getStorageMode(),
      supabase_key_mode: getSupabaseKeyMode(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load settings" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const body = await req.json();
    const settings = await updateSettings(body);
    await logActivity({
      session,
      action: "SETTINGS_UPDATED",
      entity_type: "settings",
      entity_id: "shop_settings",
      summary: `Updated shop letterhead & POS settings (${settings.shop_name})`,
    });
    return NextResponse.json({
      settings,
      storage_mode: getStorageMode(),
      supabase_key_mode: getSupabaseKeyMode(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings" },
      { status: 400 }
    );
  }
}
