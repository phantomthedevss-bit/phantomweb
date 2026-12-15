import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";
import { getServiceSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = getServiceSupabase();
  if (!db) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not configured." }, { status: 503 });

  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 }); }

  const banner = typeof body.global_banner === "string" ? body.global_banner.trim().slice(0, 400) : undefined;
  const enabled = typeof body.bot_engine_enabled === "boolean" ? body.bot_engine_enabled : undefined;
  const frequency = ["slow", "normal", "hyperactive"].includes(String(body.bot_frequency)) ? body.bot_frequency as string : undefined;
  if (banner === undefined && enabled === undefined && frequency === undefined) {
    return NextResponse.json({ error: "No valid configuration values supplied." }, { status: 400 });
  }
  const update: Record<string, string | boolean> = {};
  if (banner !== undefined) update.global_banner = banner;
  if (enabled !== undefined) update.bot_engine_enabled = enabled;
  if (frequency !== undefined) update.bot_frequency = frequency;
  update.updated_at = new Date().toISOString();

  const { data, error } = await db.from("system_config").update(update).eq("id", 1).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ config: data });
}
