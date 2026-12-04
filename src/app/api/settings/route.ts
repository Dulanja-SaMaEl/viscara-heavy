import { NextResponse } from "next/server";
import { getSettings, getStorageMode, updateSettings } from "@/lib/repository";
import { getSupabaseKeyMode } from "@/lib/supabase";

export async function GET() {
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
  try {
    const body = await req.json();
    const settings = await updateSettings(body);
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
