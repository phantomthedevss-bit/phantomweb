import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";
import { BOT_PERSONAS, SEED_POSTS } from "@/lib/seed-data";
import { getServiceSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = getServiceSupabase();
  if (!db) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not configured." }, { status: 503 });

  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 }); }

  const action = asString(body.action);
  const id = asString(body.id);
  const handle = asString(body.handle).replace(/^@/, "").toLowerCase();
  let error: { message: string } | null = null;

  switch (action) {
    case "delete-post": {
      if (!id) return NextResponse.json({ error: "Post ID is required." }, { status: 400 });
      const result = await db.from("posts").delete().eq("id", id);
      error = result.error;
      break;
    }
    case "delete-comment": {
      if (!id) return NextResponse.json({ error: "Comment ID is required." }, { status: 400 });
      const result = await db.from("comments").delete().eq("id", id);
      error = result.error;
      break;
    }
    case "pin-post": {
      if (!id) return NextResponse.json({ error: "Post ID is required." }, { status: 400 });
      const result = await db.from("posts").update({ is_pinned: Boolean(body.value) }).eq("id", id);
      error = result.error;
      break;
    }
    case "lock-post": {
      if (!id) return NextResponse.json({ error: "Post ID is required." }, { status: 400 });
      const result = await db.from("posts").update({ is_locked: Boolean(body.value) }).eq("id", id);
      error = result.error;
      break;
    }
    case "ban-handle": {
      if (!/^[a-z0-9_]{3,24}$/.test(handle)) return NextResponse.json({ error: "Invalid handle." }, { status: 400 });
      const result = await db.from("banned_handles").upsert({ handle, reason: asString(body.reason) || "Community moderation" }, { onConflict: "handle" });
      error = result.error;
      if (!error) await db.from("system_config").update({ updated_at: new Date().toISOString() }).eq("id", 1);
      break;
    }
    case "unban-handle": {
      if (!handle) return NextResponse.json({ error: "Handle is required." }, { status: 400 });
      const result = await db.from("banned_handles").delete().eq("handle", handle);
      error = result.error;
      if (!error) await db.from("system_config").update({ updated_at: new Date().toISOString() }).eq("id", 1);
      break;
    }
    case "set-badge": {
      const badge = asString(body.badge);
      if (!handle || !["NODE", "VERIFIED", "ELITE"].includes(badge)) {
        return NextResponse.json({ error: "A valid handle and badge are required." }, { status: 400 });
      }
      const result = await db.from("profiles").update({ badge }).eq("handle", handle);
      error = result.error;
      if (!error) {
        const postResult = await db.from("posts").update({ author_badge: badge }).eq("author_handle", handle).eq("is_bot", false);
        error = postResult.error;
      }
      break;
    }
    case "bot-post": {
      const post = SEED_POSTS[Math.floor(Math.random() * SEED_POSTS.length)];
      const result = await db.from("posts").insert({
        author_handle: post.author_handle,
        author_badge: "SIMULATED NODE",
        is_bot: true,
        content: post.content,
        code_snippet: post.code_snippet ?? null,
        code_language: post.code_language ?? null,
        tags: post.tags,
      }).select("id").single();
      error = result.error;
      if (!error) {
        await db.from("bot_activity").insert({ handle: post.author_handle, action: "POST", summary: "published a new simulated signal" });
      }
      break;
    }
    case "bot-comment": {
      const postId = asString(body.postId);
      if (!postId) return NextResponse.json({ error: "Choose a post first." }, { status: 400 });
      const { data: post, error: postError } = await db.from("posts").select("id,is_locked").eq("id", postId).maybeSingle();
      if (postError) return NextResponse.json({ error: postError.message }, { status: 500 });
      if (!post || post.is_locked) return NextResponse.json({ error: "Post not found or thread is locked." }, { status: 400 });
      const persona = BOT_PERSONAS[Math.floor(Math.random() * BOT_PERSONAS.length)];
      const replies = [
        "Good note. Add a small test so the behavior stays documented.",
        "Scope and reproducibility first. That makes the result useful to the next person.",
        "Worth checking the failure path as well as the happy path.",
        "Clean approach. Keep the example inside a lab you control.",
        "I would add a short README with assumptions and expected output.",
      ];
      const message = replies[Math.floor(Math.random() * replies.length)];
      const result = await db.from("comments").insert({ post_id: postId, author_handle: persona.handle, is_bot: true, content: message });
      error = result.error;
      if (!error) await db.from("bot_activity").insert({ handle: persona.handle, action: "REPLY", summary: "replied to a community thread" });
      break;
    }
    default:
      return NextResponse.json({ error: "Unsupported admin action." }, { status: 400 });
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
