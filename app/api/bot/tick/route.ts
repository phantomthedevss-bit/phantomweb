import { NextResponse } from "next/server";
import { BOT_PERSONAS } from "@/lib/seed-data";
import { getServiceSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

const SIMULATED_REPLIES = [
  "Small reproducible examples make the lesson easier to verify.",
  "Good reminder to document the trust boundary before testing.",
  "I would add one negative test case and keep the expected output in the README.",
  "Nice engineering note. Keep the sample scoped to a system you own or are allowed to test.",
  "The failure path deserves the same attention as the happy path.",
  "Useful reference. Pin the dependency version so the result can be reproduced later.",
];

export async function POST() {
  const db = getServiceSupabase();
  if (!db) return NextResponse.json({ ticked: false, reason: "server-not-configured" });

  const [personasResult, postsResult] = await Promise.all([
    db.from("bot_personas").select("handle").eq("is_active", true),
    db.from("posts").select("id").eq("is_bot", true).eq("is_locked", false).limit(60),
  ]);
  if (personasResult.error || postsResult.error) {
    return NextResponse.json({ ticked: false, error: personasResult.error?.message ?? postsResult.error?.message }, { status: 500 });
  }

  const personas = personasResult.data?.length ? personasResult.data : BOT_PERSONAS;
  const posts = postsResult.data ?? [];
  if (!posts.length || !personas.length) return NextResponse.json({ ticked: false, reason: "seed-required" });

  const { data: claimed, error: claimError } = await db.rpc("claim_bot_tick");
  if (claimError) return NextResponse.json({ ticked: false, error: claimError.message }, { status: 500 });
  if (!claimed) return NextResponse.json({ ticked: false, reason: "cooldown-or-disabled" });

  const persona = personas[Math.floor(Math.random() * personas.length)];
  const target = posts[Math.floor(Math.random() * posts.length)];
  const reply = SIMULATED_REPLIES[Math.floor(Math.random() * SIMULATED_REPLIES.length)];
  const { error: commentError } = await db.from("comments").insert({
    post_id: target.id,
    author_handle: persona.handle,
    is_bot: true,
    content: reply,
  });
  if (commentError) return NextResponse.json({ ticked: false, error: commentError.message }, { status: 500 });

  // A bot may ACK a post once. The unique key prevents duplicate votes.
  const { error: ackError } = await db.from("bot_acks").upsert(
    { post_id: target.id, bot_handle: persona.handle },
    { onConflict: "post_id,bot_handle", ignoreDuplicates: true },
  );
  if (ackError) return NextResponse.json({ ticked: false, error: ackError.message }, { status: 500 });

  await db.from("bot_activity").insert({
    handle: persona.handle,
    action: "SIGNAL",
    summary: "added a simulated reply and reviewed a technical note",
  });

  return NextResponse.json({ ticked: true, persona: persona.handle });
}
