import { randomUUID } from "node:crypto";
import type { Redis } from "@upstash/redis";
import { BOT_PERSONAS,SEED_POSTS } from "@/lib/seed-data";
import { getRedis,REDIS_KEYS,postKey,commentKey,commentIdsKey,profileKey,memberKey,ackMemberKey,ackPostKey,vaultKey,seedPostKey } from "@/lib/redis";
import type { BotActivity,BotPersona,Comment,FeedSnapshot,Post,Profile,SystemConfig } from "@/lib/types";
const DEFAULT_CONFIG:SystemConfig={id:1,global_banner:"",bot_engine_enabled:true,bot_frequency:"normal",bot_last_tick_at:null};
function db():Redis{const value=getRedis();if(!value)throw new Error("Upstash Redis is not configured.");return value;}
const clean=(value:string)=>value.trim().replace(/^@/,"").toLowerCase();
const id=(prefix:string)=>`${prefix}_${randomUUID()}`;
export function redisReady(){return Boolean(getRedis());}
export async function getConfig():Promise<SystemConfig>{const redis=db();const value=await redis.get<SystemConfig>(REDIS_KEYS.config);if(value)return value;await redis.set(REDIS_KEYS.config,DEFAULT_CONFIG);return DEFAULT_CONFIG;}
export async function updateConfig(patch:Partial<SystemConfig>){const redis=db();const next={...(await getConfig()),...patch,id:1};await redis.set(REDIS_KEYS.config,next);return next;}
export async function getProfileForMember(session:string):Promise<Profile|null>{const redis=db();const handle=await redis.get<string>(memberKey(session));return handle?redis.get<Profile>(profileKey(handle)):null;}
export async function claimMemberProfile(session:string,rawHandle:string,rawBio:string):Promise<Profile>{
 const redis=db(),handle=clean(rawHandle),bio=rawBio.trim().slice(0,160);
 if(!/^[a-z0-9_]{3,24}$/.test(handle))throw new Error("Handle must be 3–24 characters: letters, numbers, underscores.");
 if(await redis.hget(REDIS_KEYS.bans,handle))throw new Error("This handle is restricted from registration.");
 const old=await getProfileForMember(session);
 const next:Profile={user_id:session,handle,bio,badge:old?.badge??"NODE",created_at:old?.created_at??new Date().toISOString()};
 if(old?.handle.toLowerCase()===handle)await redis.set(profileKey(handle),next);
 else {
  const result=await redis.set(profileKey(handle),next,{nx:true});
  if(result!=="OK")throw new Error("That handle is already claimed. Try another one.");
  if(old){await redis.del(profileKey(old.handle));await redis.srem(REDIS_KEYS.handles,old.handle.toLowerCase());}
 }
 await redis.set(memberKey(session),handle);await redis.sadd(REDIS_KEYS.handles,handle);return next;
}
export async function addActivity(handle:string,action:string,summary:string){
 const redis=db(),event:BotActivity={id:id("activity"),handle,action,summary,created_at:new Date().toISOString()};
 await redis.set(`phantom:v1:activity-item:${event.id}`,event);await redis.zadd(REDIS_KEYS.activity,{score:Date.now(),member:event.id});
}
export async function getFeedSnapshot(session:string):Promise<FeedSnapshot>{
 const redis=db();
 const [profile,postIds,commentIds,config,personas,activityIds,acks,saved]=await Promise.all([
  getProfileForMember(session),redis.zrange<string[]>(REDIS_KEYS.posts,0,99,{rev:true}),redis.zrange<string[]>(REDIS_KEYS.comments,0,499,{rev:true}),
  getConfig(),redis.get<BotPersona[]>(REDIS_KEYS.personas),redis.zrange<string[]>(REDIS_KEYS.activity,0,19,{rev:true}),
  redis.smembers<string[]>(ackMemberKey(session)),redis.smembers<string[]>(vaultKey(session))
 ]);
 const [posts,comments,activity]=await Promise.all([
  postIds.length?redis.mget<Post[]>(...postIds.map(postKey)):Promise.resolve([]),
  commentIds.length?redis.mget<Comment[]>(...commentIds.map(commentKey)):Promise.resolve([]),
  activityIds.length?redis.mget<BotActivity[]>(...activityIds.map(key=>`phantom:v1:activity-item:${key}`)):Promise.resolve([])
 ]);
 return{profile,posts:posts.filter((item):item is Post=>Boolean(item)),comments:comments.filter((item):item is Comment=>Boolean(item)),ackedPostIds:acks,bookmarkedPostIds:saved,personas:personas??BOT_PERSONAS,activity:activity.filter((item):item is BotActivity=>Boolean(item)),config,storageMode:"redis"};
}
export async function getAdminData(){
 const redis=db();
 const [postIds,commentIds,handles,config,activityIds,bans]=await Promise.all([
  redis.zrange<string[]>(REDIS_KEYS.posts,0,999,{rev:true}),redis.zrange<string[]>(REDIS_KEYS.comments,0,999,{rev:true}),
  redis.smembers<string[]>(REDIS_KEYS.handles),getConfig(),redis.zrange<string[]>(REDIS_KEYS.activity,0,49,{rev:true}),
  redis.hgetall<Record<string,string>>(REDIS_KEYS.bans)
 ]);
 const [posts,comments,profiles,activity]=await Promise.all([
  postIds.length?redis.mget<Post[]>(...postIds.map(postKey)):Promise.resolve([]),
  commentIds.length?redis.mget<Comment[]>(...commentIds.map(commentKey)):Promise.resolve([]),
  handles.length?redis.mget<Profile[]>(...handles.map(profileKey)):Promise.resolve([]),
  activityIds.length?redis.mget<BotActivity[]>(...activityIds.map(key=>`phantom:v1:activity-item:${key}`)):Promise.resolve([])
 ]);
 return{posts:posts.filter((x):x is Post=>Boolean(x)),comments:comments.filter((x):x is Comment=>Boolean(x)),profiles:profiles.filter((x):x is Profile=>Boolean(x)),bans:Object.entries(bans??{}).map(([handle,reason])=>({handle,reason,banned_at:""})),config,activity:activity.filter((x):x is BotActivity=>Boolean(x))};
}
export async function createPost(session:string,input:{content:string;codeSnippet?:string;codeLanguage?:string;tags?:string[]}){
 const redis=db(),profile=await getProfileForMember(session);
 if(!profile)throw new Error("Claim a handle before publishing.");
 if(await redis.hget(REDIS_KEYS.bans,profile.handle.toLowerCase()))throw new Error("This handle is restricted from posting.");
 if(await redis.set(`phantom:v1:rate:post:${session}`,"1",{nx:true,ex:20})!=="OK")throw new Error("Please wait before publishing another post.");
 const content=input.content.trim(),code=input.codeSnippet?.trim()??"";
 if(!content||content.length>5000)throw new Error("Post content must contain 1–5000 characters.");
 if(code.length>12000)throw new Error("Code snippet is too long.");
 const post:Post={id:id("post"),author_handle:profile.handle,author_badge:profile.badge,is_bot:false,content,code_snippet:code||null,code_language:input.codeLanguage?.slice(0,32)??null,tags:(input.tags??[]).map(tag=>tag.replace(/^#/,"").slice(0,32)).filter(Boolean).slice(0,5),acks_count:0,is_pinned:false,is_locked:false,created_at:new Date().toISOString(),author_user_id:session};
 await redis.set(postKey(post.id),post);await redis.zadd(REDIS_KEYS.posts,{score:Date.now(),member:post.id});return post;
}
export async function addComment(session:string,postId:string,contentInput:string){
 const redis=db(),profile=await getProfileForMember(session);
 if(!profile)throw new Error("Claim a handle before replying.");
 if(await redis.hget(REDIS_KEYS.bans,profile.handle.toLowerCase()))throw new Error("This handle is restricted from posting.");
 const post=await redis.get<Post>(postKey(postId));if(!post||post.is_locked)throw new Error("This thread is unavailable or locked.");
 const rate=Number(await redis.incr(`phantom:v1:rate:comment:${session}`));if(rate===1)await redis.expire(`phantom:v1:rate:comment:${session}`,4);if(rate>3)throw new Error("Please slow down before replying again.");
 const content=contentInput.trim();if(!content||content.length>3000)throw new Error("Reply must contain 1–3000 characters.");
 const comment:Comment={id:id("comment"),post_id:postId,author_handle:profile.handle,is_bot:false,content,code_snippet:null,created_at:new Date().toISOString()};
 await redis.set(commentKey(comment.id),comment);await redis.zadd(REDIS_KEYS.comments,{score:Date.now(),member:comment.id});await redis.sadd(commentIdsKey(postId),comment.id);return comment;
}
export async function togglePostAck(session:string,postId:string){
 const redis=db(),post=await redis.get<Post>(postKey(postId));if(!post)throw new Error("Post not found.");
 const memberSet=ackMemberKey(session),postSet=ackPostKey(postId),already=Number(await redis.sismember(memberSet,postId))===1;
 if(already){await redis.srem(memberSet,postId);await redis.srem(postSet,session);}else{await redis.sadd(memberSet,postId);await redis.sadd(postSet,session);}
 const count=Number(await redis.scard(postSet));await redis.set(postKey(postId),{...post,acks_count:count});return{acked:!already,count};
}
export async function togglePostBookmark(session:string,postId:string){
 const redis=db();if(!(await redis.get<Post>(postKey(postId))))throw new Error("Post not found.");
 const key=vaultKey(session),already=Number(await redis.sismember(key,postId))===1;if(already)await redis.srem(key,postId);else await redis.sadd(key,postId);return{bookmarked:!already};
}
export async function seedDatabase(){
 const redis=db();await redis.set(REDIS_KEYS.personas,BOT_PERSONAS);let postsAdded=0,commentsAdded=0;
 for(const seed of SEED_POSTS){
  const previous=await redis.get<string>(seedPostKey(seed.seed_key)),postId=previous??id("botpost"),old=await redis.get<Post>(postKey(postId));
  const oldComments=await redis.smembers<string[]>(commentIdsKey(postId));
  if(oldComments.length){await redis.del(...oldComments.map(commentKey));await redis.zrem(REDIS_KEYS.comments,...oldComments);await redis.del(commentIdsKey(postId));}
  const createdAt=old?.created_at??new Date(Date.now()-postsAdded*75000).toISOString();
  const post:Post={id:postId,author_handle:seed.author_handle,author_badge:"SIMULATED NODE",is_bot:true,content:seed.content,code_snippet:seed.code_snippet??null,code_language:seed.code_language??null,tags:seed.tags,acks_count:0,is_pinned:old?.is_pinned??false,is_locked:old?.is_locked??false,created_at:createdAt};
  await redis.set(postKey(postId),post);await redis.zadd(REDIS_KEYS.posts,{score:Date.parse(createdAt),member:postId});await redis.set(seedPostKey(seed.seed_key),postId);
  for(let index=0;index<seed.comments.length;index++){
   const source=seed.comments[index],comment:Comment={id:id("seedcomment"),post_id:postId,author_handle:source.author_handle,is_bot:true,content:source.content,code_snippet:null,created_at:new Date(Date.parse(createdAt)+(index+1)*15000).toISOString()};
   await redis.set(commentKey(comment.id),comment);await redis.zadd(REDIS_KEYS.comments,{score:Date.parse(comment.created_at),member:comment.id});await redis.sadd(commentIdsKey(postId),comment.id);commentsAdded++;
  }postsAdded++;
 }
 await addActivity("phantom_core","SEED",`seeded ${postsAdded} simulated technical posts and ${commentsAdded} replies`);
 return{seededPosts:postsAdded,seededComments:commentsAdded,personas:BOT_PERSONAS.length};
}
export async function removePost(postId:string){
 const redis=db(),ids=await redis.smembers<string[]>(commentIdsKey(postId));
 if(ids.length){await redis.del(...ids.map(commentKey));await redis.zrem(REDIS_KEYS.comments,...ids);}
 await redis.del(commentIdsKey(postId),postKey(postId),ackPostKey(postId));await redis.zrem(REDIS_KEYS.posts,postId);
}
export async function removeComment(commentId:string){
 const redis=db(),comment=await redis.get<Comment>(commentKey(commentId));if(!comment)return;
 await redis.del(commentKey(commentId));await redis.zrem(REDIS_KEYS.comments,commentId);await redis.srem(commentIdsKey(comment.post_id),commentId);
}
export async function updatePostFlags(postId:string,patch:Partial<Pick<Post,"is_pinned"|"is_locked">>){
 const redis=db(),post=await redis.get<Post>(postKey(postId));if(!post)throw new Error("Post not found.");await redis.set(postKey(postId),{...post,...patch});
}
export async function banHandle(raw:string,reason:string){
 const redis=db(),handle=clean(raw);if(!/^[a-z0-9_]{3,24}$/.test(handle))throw new Error("Invalid handle.");
 await redis.hset(REDIS_KEYS.bans,{[handle]:reason.trim().slice(0,160)||"Community moderation"});
}
export async function unbanHandle(raw:string){await db().hdel(REDIS_KEYS.bans,clean(raw));}
export async function updateMemberBadge(raw:string,badge:Profile["badge"]){
 const redis=db(),handle=clean(raw),profile=await redis.get<Profile>(profileKey(handle));if(!profile)throw new Error("Profile not found.");
 await redis.set(profileKey(handle),{...profile,badge});
 const ids=await redis.zrange<string[]>(REDIS_KEYS.posts,0,999,{rev:true});
 if(!ids.length)return;
 const posts=await redis.mget<Post[]>(...ids.map(postKey));
 await Promise.all(posts.filter((post):post is Post=>Boolean(post&&post.author_handle.toLowerCase()===handle&&!post.is_bot)).map(post=>redis.set(postKey(post.id),{...post,author_badge:badge})));
}
export async function triggerBotPost(){
 const redis=db(),seed=SEED_POSTS[Math.floor(Math.random()*SEED_POSTS.length)],post:Post={id:id("botpost"),author_handle:seed.author_handle,author_badge:"SIMULATED NODE",is_bot:true,content:seed.content,code_snippet:seed.code_snippet??null,code_language:seed.code_language??null,tags:seed.tags,acks_count:0,is_pinned:false,is_locked:false,created_at:new Date().toISOString()};
 await redis.set(postKey(post.id),post);await redis.zadd(REDIS_KEYS.posts,{score:Date.now(),member:post.id});await addActivity(post.author_handle,"POST","published a new simulated signal");
}
export async function triggerBotComment(postId:string){
 const redis=db(),post=await redis.get<Post>(postKey(postId));if(!post||post.is_locked)throw new Error("Post not found or thread is locked.");
 const persona=BOT_PERSONAS[Math.floor(Math.random()*BOT_PERSONAS.length)],replies=["Good note. Add a small test so the behavior stays documented.","Scope and reproducibility first. That makes the result useful to the next person.","Worth checking the failure path as well as the happy path.","Clean approach. Keep the example inside a lab you control.","I would add a short README with assumptions and expected output."];
 const comment:Comment={id:id("botcomment"),post_id:postId,author_handle:persona.handle,is_bot:true,content:replies[Math.floor(Math.random()*replies.length)],code_snippet:null,created_at:new Date().toISOString()};
 await redis.set(commentKey(comment.id),comment);await redis.zadd(REDIS_KEYS.comments,{score:Date.now(),member:comment.id});await redis.sadd(commentIdsKey(postId),comment.id);await addActivity(persona.handle,"REPLY","replied to a community thread");
}
export async function botTick(){
 const redis=db(),config=await getConfig();if(!config.bot_engine_enabled)return{ticked:false,reason:"disabled"};
 const cooldown=config.bot_frequency==="slow"?1200:config.bot_frequency==="hyperactive"?180:480;
 const lock=await redis.set("phantom:v1:bot-tick-lock",String(Date.now()),{nx:true,ex:cooldown});
 if(lock!=="OK")return{ticked:false,reason:"cooldown"};
 const ids=await redis.zrange<string[]>(REDIS_KEYS.posts,0,99,{rev:true}),posts=ids.length?await redis.mget<Post[]>(...ids.map(postKey)):[];
 const targets=posts.filter((post):post is Post=>Boolean(post&&post.is_bot&&!post.is_locked));
 if(!targets.length)return{ticked:false,reason:"seed-required"};
 const target=targets[Math.floor(Math.random()*targets.length)];await triggerBotComment(target.id);
 const persona=BOT_PERSONAS[Math.floor(Math.random()*BOT_PERSONAS.length)],ackSet=ackPostKey(target.id);
 await redis.sadd(ackSet,`bot:${persona.handle}`);
 const updated=await redis.get<Post>(postKey(target.id));if(updated)await redis.set(postKey(target.id),{...updated,acks_count:Number(await redis.scard(ackSet))});
 await addActivity(persona.handle,"ACK","acknowledged a technical signal");return{ticked:true};
}
