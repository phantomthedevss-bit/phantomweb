import { Redis } from "@upstash/redis";
import { BOT_PERSONAS, SEED_POSTS } from "../lib/seed-data";
import { randomUUID } from "node:crypto";

const redis = Redis.fromEnv();
const key = {
 posts:"phantom:v1:posts",comments:"phantom:v1:comments",personas:"phantom:v1:personas",activity:"phantom:v1:activity"
};
const postKey=(id:string)=>`phantom:v1:post:${id}`;
const commentKey=(id:string)=>`phantom:v1:comment:${id}`;
const postComments=(id:string)=>`phantom:v1:post-comments:${id}`;
const seedPost=(seedKey:string)=>`phantom:v1:seed-post:${seedKey}`;

async function main(){
 await redis.set(key.personas,BOT_PERSONAS);
 let posts=0,comments=0;
 for(const seed of SEED_POSTS){
  const previous=await redis.get<string>(seedPost(seed.seed_key));
  const id=previous??`botpost_${randomUUID()}`;
  const oldComments=await redis.smembers<string[]>(postComments(id));
  if(oldComments.length){await redis.del(...oldComments.map(commentKey));await redis.zrem(key.comments,...oldComments);await redis.del(postComments(id));}
  const createdAt=new Date(Date.now()-posts*75000).toISOString();
  const post={id,author_handle:seed.author_handle,author_badge:"SIMULATED NODE",is_bot:true,content:seed.content,code_snippet:seed.code_snippet??null,code_language:seed.code_language??null,tags:seed.tags,acks_count:0,is_pinned:false,is_locked:false,created_at:createdAt};
  await redis.set(postKey(id),post);await redis.zadd(key.posts,{score:Date.parse(createdAt),member:id});await redis.set(seedPost(seed.seed_key),id);
  for(let index=0;index<seed.comments.length;index++){
   const source=seed.comments[index];const commentId=`seedcomment_${seed.seed_key}_${index+1}`;
   const comment={id:commentId,post_id:id,author_handle:source.author_handle,is_bot:true,content:source.content,code_snippet:null,created_at:new Date(Date.parse(createdAt)+(index+1)*15000).toISOString()};
   await redis.set(commentKey(commentId),comment);await redis.zadd(key.comments,{score:Date.parse(comment.created_at),member:commentId});await redis.sadd(postComments(id),commentId);comments++;
  }
  posts++;
 }
 const eventId=`activity_${randomUUID()}`;await redis.set(`phantom:v1:activity-item:${eventId}`,{id:eventId,handle:"phantom_core",action:"SEED",summary:`seeded ${posts} technical posts and ${comments} replies`,created_at:new Date().toISOString()});await redis.zadd(key.activity,{score:Date.now(),member:eventId});
 console.log(`PHANTOM SEED COMPLETE: ${posts} posts, ${comments} replies, ${BOT_PERSONAS.length} personas.`);
}
main().catch((error:unknown)=>{console.error(error instanceof Error?error.message:String(error));process.exitCode=1;});
