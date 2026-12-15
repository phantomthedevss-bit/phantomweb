import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";
import { BOT_PERSONAS, SEED_POSTS } from "@/lib/seed-data";
import { getServiceSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = getServiceSupabase();
  if (!db) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not configured." }, { status: 503 });

  const { error: personaError } = await db.from("bot_personas").upsert(BOT_PERSONAS, { onConflict: "handle" });
  if (personaError) return NextResponse.json({ error: personaError.message }, { status: 500 });

  // Remove only rows owned by this seed set. Community posts are untouched.
  const { error: oldCommentsError } = await db.from("comments").delete().like("seed_key", "phantom-seed-comment-%");
  if (oldCommentsError) return NextResponse.json({ error: oldCommentsError.message }, { status: 500 });
  const { error: oldPostsError } = await db.from("posts").delete().like("seed_key", "phantom-seed-[0-9]%");
  if (oldPostsError) return NextResponse.json({ error: oldPostsError.message }, { status: 500 });

  const rows = SEED_POSTS.map((post) => ({
    author_handle: post.author_handle,
    author_badge: "SIMULATED NODE",
    is_bot: true,
    content: post.content,
    code_snippet: post.code_snippet ?? null,
    code_language: post.code_language ?? null,
    tags: post.tags,
    is_pinned: false,
    is_locked: false,
    seed_key: post.seed_key,
  }));
  const { data: insertedPosts, error: insertPostsError } = await db.from("posts").insert(rows).select("id,seed_key");
  if (insertPostsError) return NextResponse.json({ error: insertPostsError.message }, { status: 500 });

  const idBySeed = new Map<string, string>((insertedPosts ?? []).map((post: { id: string; seed_key: string }) => [post.seed_key, post.id]));
  const commentRows = SEED_POSTS.flatMap((post) => {
    const postId = idBySeed.get(post.seed_key);
    if (!postId) return [];
    return post.comments.map((comment, index) => ({
      post_id: postId,
      author_handle: comment.author_handle,
      is_bot: true,
      content: comment.content,
      seed_key: `phantom-seed-comment-${post.seed_key}-${index + 1}`,
    }));
  });
  const { error: commentsError } = await db.from("comments").insert(commentRows);
  if (commentsError) return NextResponse.json({ error: commentsError.message }, { status: 500 });

  await db.from("bot_activity").insert({
    handle: "phantom_core", action: "SEED", summary: `seeded ${rows.length} simulated technical posts and ${commentRows.length} replies`,
  });

  return NextResponse.json({ seededPosts: rows.length, seededComments: commentRows.length, personas: BOT_PERSONAS.length });
}
