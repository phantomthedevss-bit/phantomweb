import { createClient } from "@supabase/supabase-js";
import { BOT_PERSONAS, SEED_POSTS } from "../lib/seed-data";
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!url||!key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.");
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
async function main(){
 const p=await db.from("bot_personas").upsert(BOT_PERSONAS,{onConflict:"handle"});if(p.error)throw p.error;
 const dc=await db.from("comments").delete().like("seed_key","phantom-seed-comment-%");if(dc.error)throw dc.error;
 const dp=await db.from("posts").delete().like("seed_key","phantom-seed-%");if(dp.error)throw dp.error;
 const rows=SEED_POSTS.map(post=>({author_handle:post.author_handle,author_badge:"SIMULATED NODE",is_bot:true,content:post.content,code_snippet:post.code_snippet??null,code_language:post.code_language??null,tags:post.tags,seed_key:post.seed_key}));
 const inserted=await db.from("posts").insert(rows).select("id,seed_key");if(inserted.error)throw inserted.error;
 const byKey=new Map((inserted.data??[]).map((row:{id:string;seed_key:string})=>[row.seed_key,row.id]));
 const comments=SEED_POSTS.flatMap(post=>{const postId=byKey.get(post.seed_key);return postId?post.comments.map((comment,index)=>({post_id:postId,author_handle:comment.author_handle,is_bot:true,content:comment.content,seed_key:`phantom-seed-comment-${post.seed_key}-${index+1}` })):[];});
 const added=await db.from("comments").insert(comments);if(added.error)throw added.error;
 await db.from("bot_activity").insert({handle:"phantom_core",action:"SEED",summary:`seeded ${rows.length} simulated posts and ${comments.length} replies`});
 console.log(`PHANTOM SEED COMPLETE: ${rows.length} posts, ${comments.length} replies, ${BOT_PERSONAS.length} personas.`);
}
main().catch((error:unknown)=>{console.error(error instanceof Error?error.message:String(error));process.exitCode=1;});
