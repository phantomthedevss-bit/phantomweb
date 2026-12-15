import { createFallbackSeed } from "./seed-data";
import type { Comment, FeedSnapshot, Post, Profile } from "./types";

const STORE_KEY="phantom.v1.local-store";
const PROFILE_KEY="phantom.v1.profile";
const DEFAULT_CONFIG={id:1,global_banner:"",bot_engine_enabled:true,bot_frequency:"normal" as const,bot_last_tick_at:null};
let redisOnline=false;
type LocalStore={posts:Post[];comments:Comment[];ackedPostIds:string[];bookmarkedPostIds:string[];activity:FeedSnapshot["activity"];config:FeedSnapshot["config"]};

function localStore():LocalStore {
 if(typeof window==="undefined")return {...createFallbackSeed(),ackedPostIds:[],bookmarkedPostIds:[],activity:[],config:DEFAULT_CONFIG};
 try{const raw=localStorage.getItem(STORE_KEY);if(raw)return JSON.parse(raw) as LocalStore;}catch{/* reset damaged preview data */}
 const seed=createFallbackSeed();
 const initial:LocalStore={...seed,ackedPostIds:[],bookmarkedPostIds:[],config:DEFAULT_CONFIG,activity:[
  {id:"local-a",handle:"v0id_walker",action:"CHECK-IN",summary:"joined the local preview",created_at:new Date().toISOString()},
  {id:"local-b",handle:"cipher_punk",action:"RESEARCH",summary:"published a cryptography note",created_at:new Date(Date.now()-60000).toISOString()}
 ]};
 localStorage.setItem(STORE_KEY,JSON.stringify(initial));return initial;
}
function saveLocal(value:LocalStore){if(typeof window!=="undefined")localStorage.setItem(STORE_KEY,JSON.stringify(value));}
async function api<T>(path:string,init:RequestInit={}):Promise<T>{
 const response=await fetch(path,{...init,headers:{"Content-Type":"application/json",...(init.headers??{})},cache:"no-store"});
 const payload=await response.json() as T & {error?:string};
 if(!response.ok)throw new Error(payload.error||`Request failed (${response.status})`);
 return payload;
}
async function detectStorage():Promise<FeedSnapshot|null>{
 try{const result=await api<FeedSnapshot>("/api/feed");redisOnline=result.storageMode==="redis";return redisOnline?result:null;}
 catch{redisOnline=false;return null;}
}
export async function ensureProfile():Promise<Profile|null>{
 const snapshot=await detectStorage();
 if(snapshot)return snapshot.profile;
 if(typeof window==="undefined")return null;
 try{const raw=localStorage.getItem(PROFILE_KEY);return raw?JSON.parse(raw) as Profile:null;}catch{return null;}
}
export async function claimProfile(handleInput:string,bioInput:string):Promise<Profile>{
 const handle=handleInput.trim().replace(/^@/,"");
 const bio=bioInput.trim().slice(0,160);
 if(!/^[a-zA-Z0-9_]{3,24}$/.test(handle))throw new Error("Handle must be 3–24 characters: letters, numbers, underscores.");
 if(redisOnline){
  const result=await api<{profile:Profile}>("/api/identity",{method:"POST",body:JSON.stringify({handle,bio})});
  return result.profile;
 }
 const raw=typeof window!=="undefined"?localStorage.getItem(PROFILE_KEY):null;
 const previous=raw?JSON.parse(raw) as Profile:null;
 const profile:Profile={user_id:previous?.user_id??`local-${Math.random().toString(36).slice(2)}`,handle,bio,badge:previous?.badge??"NODE",created_at:previous?.created_at??new Date().toISOString()};
 localStorage.setItem(PROFILE_KEY,JSON.stringify(profile));return profile;
}
export async function loadSnapshot(profile:Profile|null):Promise<FeedSnapshot>{
 const remote=await detectStorage();
 if(remote)return remote;
 const local=localStore();
 return {profile,posts:[...local.posts].sort((a,b)=>Number(b.is_pinned)-Number(a.is_pinned)||Date.parse(b.created_at)-Date.parse(a.created_at)),comments:local.comments,ackedPostIds:local.ackedPostIds,bookmarkedPostIds:local.bookmarkedPostIds,personas:[],activity:local.activity,config:local.config,storageMode:"local"};
}
export async function publishPost(profile:Profile,input:{content:string;codeSnippet?:string;codeLanguage?:string;tags:string[]}){
 const content=input.content.trim();if(!content)throw new Error("Write a message before publishing.");
 if(redisOnline){await api("/api/posts",{method:"POST",body:JSON.stringify({content,codeSnippet:input.codeSnippet,codeLanguage:input.codeLanguage,tags:input.tags})});return;}
 const store=localStore();
 store.posts.unshift({id:`local-user-${Date.now()}`,author_handle:profile.handle,author_badge:profile.badge,is_bot:false,content,code_snippet:input.codeSnippet?.trim()||null,code_language:input.codeLanguage||null,tags:input.tags.slice(0,5),acks_count:0,is_pinned:false,is_locked:false,created_at:new Date().toISOString(),author_user_id:profile.user_id});
 saveLocal(store);
}
export async function addComment(profile:Profile,postId:string,contentInput:string,parentCommentId?:string){
 const content=contentInput.trim();if(!content)throw new Error("Write a reply first.");
 if(redisOnline){await api("/api/comments",{method:"POST",body:JSON.stringify({postId,content,parentCommentId})});return;}
 const store=localStore();store.comments.push({id:`local-reply-${Date.now()}`,post_id:postId,author_handle:profile.handle,is_bot:false,content,code_snippet:null,created_at:new Date().toISOString(),parent_comment_id:parentCommentId??null});saveLocal(store);
}
export async function toggleAck(_profile:Profile,postId:string,_currentlyAcked:boolean){
 if(redisOnline){await api("/api/acks",{method:"POST",body:JSON.stringify({postId})});return;}
 const store=localStore();const current=store.ackedPostIds.includes(postId);
 store.ackedPostIds=current?store.ackedPostIds.filter(id=>id!==postId):[...store.ackedPostIds,postId];
 const post=store.posts.find(item=>item.id===postId);if(post)post.acks_count=Math.max(0,post.acks_count+(current?-1:1));saveLocal(store);
}
export async function toggleBookmark(_profile:Profile,postId:string,_current:boolean){
 if(redisOnline){await api("/api/bookmarks",{method:"POST",body:JSON.stringify({postId})});return;}
 const store=localStore();const current=store.bookmarkedPostIds.includes(postId);
 store.bookmarkedPostIds=current?store.bookmarkedPostIds.filter(id=>id!==postId):[...store.bookmarkedPostIds,postId];saveLocal(store);
}
export function subscribeToChanges(_onChange:()=>void):()=>void{return ()=>undefined;}
export async function triggerBotTick(){
 if(!redisOnline)return;
 try{await fetch("/api/bot/tick",{method:"POST",cache:"no-store"});}catch{/* simulated activity is optional */}
}
