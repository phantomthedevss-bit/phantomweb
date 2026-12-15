import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";
import { getServiceSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = getServiceSupabase();
  if (!db) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not configured." }, { status: 503 });

  const [posts, comments, profiles, bans, config, activity] = await Promise.all([
    db.from("posts").select("id,author_handle,author_badge,is_bot,content,tags,acks_count,is_pinned,is_locked,created_at").order("created_at", { ascending: false }).limit(1000),
    db.from("comments").select("id,post_id,author_handle,is_bot,content,created_at").order("created_at", { ascending: false }).limit(1000),
    db.from("profiles").select("user_id,handle,bio,badge,created_at").order("created_at", { ascending: false }).limit(1000),
    db.from("banned_handles").select("handle,reason,banned_at").order("banned_at", { ascending: false }),
    db.from("system_config").select("*").eq("id", 1).maybeSingle(),
    db.from("bot_activity").select("*").order("created_at", { ascending: false }).limit(20),
  ]);
  const error = [posts.error, comments.error, profiles.error, bans.error, config.error, activity.error].find(Boolean);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    posts: posts.data ?? [], comments: comments.data ?? [], profiles: profiles.data ?? [],
    bans: bans.data ?? [], config: config.data, activity: activity.data ?? [],
  });
}
