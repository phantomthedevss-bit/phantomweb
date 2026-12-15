import { createFallbackSeed } from "./seed-data";
import { getBrowserSupabase, hasSupabaseConfig } from "./supabase/client";
import type { BotActivity, BotPersona, Comment, FeedSnapshot, Post, Profile, SystemConfig } from "./types";

const STORE_KEY = "phantom.v1.local-store";
const PROFILE_KEY = "phantom.v1.profile";
const DEFAULT_CONFIG: SystemConfig = { id: 1, global_banner: "", bot_engine_enabled: true, bot_frequency: "normal", bot_last_tick_at: null };
type LocalStore = { posts: Post[]; comments: Comment[]; ackedPostIds: string[]; bookmarkedPostIds: string[]; activity: BotActivity[]; config: SystemConfig };

function localStore(): LocalStore {
  if (typeof window === "undefined") return { ...createFallbackSeed(), ackedPostIds: [], bookmarkedPostIds: [], activity: [], config: DEFAULT_CONFIG };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as LocalStore;
  } catch { /* reset a damaged preview cache */ }
  const seed = createFallbackSeed();
  const initial: LocalStore = { ...seed, ackedPostIds: [], bookmarkedPostIds: [], config: DEFAULT_CONFIG, activity: [
    { id: "local-a", handle: "v0id_walker", action: "CHECK-IN", summary: "joined the local preview", created_at: new Date().toISOString() },
    { id: "local-b", handle: "cipher_punk", action: "RESEARCH", summary: "published a cryptography note", created_at: new Date(Date.now() - 60000).toISOString() }
  ] };
  localStorage.setItem(STORE_KEY, JSON.stringify(initial));
  return initial;
}
function saveLocal(value: LocalStore) { if (typeof window !== "undefined") localStorage.setItem(STORE_KEY, JSON.stringify(value)); }

async function getUser() {
  const client = getBrowserSupabase();
  if (!client) return null;
  const { data: current, error: currentError } = await client.auth.getSession();
  if (currentError) throw currentError;
  if (current.session?.user) return current.session.user;
  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw error;
  return data.user;
}

export async function ensureProfile(): Promise<Profile | null> {
  if (!hasSupabaseConfig) {
    if (typeof window === "undefined") return null;
    try { const value = localStorage.getItem(PROFILE_KEY); return value ? JSON.parse(value) as Profile : null; } catch { return null; }
  }
  const client = getBrowserSupabase();
  const user = await getUser();
  if (!client || !user) return null;
  const { data, error } = await client.from("profiles").select("user_id,handle,bio,badge,created_at").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export async function claimProfile(handleInput: string, bioInput: string): Promise<Profile> {
  const handle = handleInput.trim().replace(/^@/, "");
  const bio = bioInput.trim().slice(0, 160);
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(handle)) throw new Error("Handle must be 3–24 characters: letters, numbers, underscores.");
  if (hasSupabaseConfig) {
    const client = getBrowserSupabase(); const user = await getUser();
    if (!client || !user) throw new Error("Could not establish a member session.");
    const { data, error } = await client.from("profiles").insert({ user_id: user.id, handle, bio, badge: "NODE" }).select("user_id,handle,bio,badge,created_at").single();
    if (error) { if (error.code === "23505") throw new Error("That handle is already claimed. Try another one."); throw error; }
    return data as Profile;
  }
  const old = typeof window !== "undefined" ? localStorage.getItem(PROFILE_KEY) : null;
  const oldProfile = old ? JSON.parse(old) as Profile : null;
  const profile: Profile = { user_id: oldProfile?.user_id ?? `local-${Math.random().toString(36).slice(2)}`, handle, bio, badge: "NODE", created_at: new Date().toISOString() };
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  return profile;
}

export async function loadSnapshot(profile: Profile | null): Promise<FeedSnapshot> {
  if (!hasSupabaseConfig) {
    const store = localStore();
    return { profile, posts: [...store.posts].sort((a,b) => Number(b.is_pinned)-Number(a.is_pinned) || Date.parse(b.created_at)-Date.parse(a.created_at)), comments: store.comments, ackedPostIds: store.ackedPostIds, bookmarkedPostIds: store.bookmarkedPostIds, personas: [], activity: store.activity, config: store.config };
  }
  const client = getBrowserSupabase(); if (!client) throw new Error("Supabase client is unavailable.");
  const [posts, comments, acks, bookmarks, personas, activity, config] = await Promise.all([
    client.from("posts").select("*").order("is_pinned",{ascending:false}).order("created_at",{ascending:false}).limit(100),
    client.from("comments").select("*").order("created_at",{ascending:true}).limit(500),
    profile ? client.from("post_acks").select("post_id").eq("user_id",profile.user_id) : Promise.resolve({data:[],error:null}),
    profile ? client.from("bookmarks").select("post_id").eq("user_id",profile.user_id) : Promise.resolve({data:[],error:null}),
    client.from("bot_personas").select("*").eq("is_active",true),
    client.from("bot_activity").select("*").order("created_at",{ascending:false}).limit(12),
    client.from("system_config").select("*").eq("id",1).maybeSingle()
  ]);
  const issue = [posts.error,comments.error,acks.error,bookmarks.error,personas.error,activity.error,config.error].find(Boolean);
  if (issue) throw issue;
  return { profile, posts:(posts.data ?? []) as Post[], comments:(comments.data ?? []) as Comment[], ackedPostIds:(acks.data ?? []).map((x:{post_id:string})=>x.post_id), bookmarkedPostIds:(bookmarks.data ?? []).map((x:{post_id:string})=>x.post_id), personas:(personas.data ?? []) as BotPersona[], activity:(activity.data ?? []) as BotActivity[], config:(config.data as SystemConfig | null) ?? DEFAULT_CONFIG };
}

export async function publishPost(profile: Profile, input: {content:string; codeSnippet?:string; codeLanguage?:string; tags:string[]}) {
  const content = input.content.trim(); if (!content) throw new Error("Write a message before publishing.");
  if (hasSupabaseConfig) {
    const client=getBrowserSupabase(); if(!client) throw new Error("Supabase is unavailable.");
    const {error}=await client.from("posts").insert({author_handle:profile.handle,author_badge:profile.badge,author_user_id:profile.user_id,is_bot:false,content,code_snippet:input.codeSnippet?.trim()||null,code_language:input.codeLanguage||null,tags:input.tags.slice(0,5)});
    if(error) throw error; return;
  }
  const store=localStore(); store.posts.unshift({id:`local-user-${Date.now()}`,author_handle:profile.handle,author_badge:profile.badge,is_bot:false,content,code_snippet:input.codeSnippet?.trim()||null,code_language:input.codeLanguage||null,tags:input.tags.slice(0,5),acks_count:0,is_pinned:false,is_locked:false,created_at:new Date().toISOString(),author_user_id:profile.user_id}); saveLocal(store);
}

export async function addComment(profile:Profile,postId:string,contentInput:string,parentCommentId?:string) {
  const content=contentInput.trim(); if(!content) throw new Error("Write a reply first.");
  if(hasSupabaseConfig) { const client=getBrowserSupabase(); if(!client) throw new Error("Supabase unavailable."); const {error}=await client.from("comments").insert({post_id:postId,author_handle:profile.handle,author_user_id:profile.user_id,is_bot:false,content,parent_comment_id:parentCommentId??null}); if(error) throw error; return; }
  const store=localStore(); store.comments.push({id:`local-reply-${Date.now()}`,post_id:postId,author_handle:profile.handle,is_bot:false,content,code_snippet:null,created_at:new Date().toISOString(),parent_comment_id:parentCommentId??null}); saveLocal(store);
}

export async function toggleAck(profile:Profile,postId:string,currentlyAcked:boolean) {
  if(hasSupabaseConfig) { const client=getBrowserSupabase(); if(!client) throw new Error("Supabase unavailable."); const result=currentlyAcked?await client.from("post_acks").delete().eq("post_id",postId).eq("user_id",profile.user_id):await client.from("post_acks").insert({post_id:postId,user_id:profile.user_id}); if(result.error) throw result.error; return; }
  const store=localStore(); store.ackedPostIds=currentlyAcked?store.ackedPostIds.filter(x=>x!==postId):[...store.ackedPostIds,postId]; const post=store.posts.find(x=>x.id===postId); if(post) post.acks_count=Math.max(0,post.acks_count+(currentlyAcked?-1:1)); saveLocal(store);
}
export async function toggleBookmark(profile:Profile,postId:string,current:boolean) {
  if(hasSupabaseConfig) { const client=getBrowserSupabase(); if(!client) throw new Error("Supabase unavailable."); const result=current?await client.from("bookmarks").delete().eq("post_id",postId).eq("user_id",profile.user_id):await client.from("bookmarks").insert({post_id:postId,user_id:profile.user_id}); if(result.error) throw result.error; return; }
  const store=localStore(); store.bookmarkedPostIds=current?store.bookmarkedPostIds.filter(x=>x!==postId):[...store.bookmarkedPostIds,postId]; saveLocal(store);
}
export function subscribeToChanges(onChange:()=>void):()=>void {
  if(!hasSupabaseConfig) return ()=>undefined;
  const client=getBrowserSupabase(); if(!client) return ()=>undefined;
  const channel=client.channel("phantom-public-feed")
    .on("postgres_changes",{event:"*",schema:"public",table:"posts"},onChange)
    .on("postgres_changes",{event:"*",schema:"public",table:"comments"},onChange)
    .on("postgres_changes",{event:"*",schema:"public",table:"post_acks"},onChange)
    .on("postgres_changes",{event:"*",schema:"public",table:"system_config"},onChange)
    .on("postgres_changes",{event:"*",schema:"public",table:"bot_activity"},onChange)
    .subscribe();
  return ()=>{ void client.removeChannel(channel); };
}
export async function triggerBotTick() {
  if(!hasSupabaseConfig) return;
  try { await fetch("/api/bot/tick",{method:"POST",cache:"no-store"}); } catch { /* bot activity is optional */ }
}
