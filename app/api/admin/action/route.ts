import { NextRequest,NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";
import { banHandle,removeComment,removePost,redisReady,triggerBotComment,triggerBotPost,unbanHandle,updateMemberBadge,updatePostFlags } from "@/lib/redis-store";
export const runtime="nodejs";
const str=(value:unknown)=>typeof value==="string"?value.trim():"";
export async function POST(request:NextRequest){
 if(!isAdminRequest(request))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!redisReady())return NextResponse.json({error:"Upstash Redis is not configured."},{status:503});
 let body:Record<string,unknown>;try{body=await request.json() as Record<string,unknown>;}catch{return NextResponse.json({error:"Invalid JSON."},{status:400});}
 const action=str(body.action);const id=str(body.id);const handle=str(body.handle);
 try{
  switch(action){
   case "delete-post": if(!id)throw new Error("Post ID is required.");await removePost(id);break;
   case "delete-comment": if(!id)throw new Error("Comment ID is required.");await removeComment(id);break;
   case "pin-post": if(!id)throw new Error("Post ID is required.");await updatePostFlags(id,{is_pinned:Boolean(body.value)});break;
   case "lock-post": if(!id)throw new Error("Post ID is required.");await updatePostFlags(id,{is_locked:Boolean(body.value)});break;
   case "ban-handle": if(!handle)throw new Error("Handle is required.");await banHandle(handle,str(body.reason));break;
   case "unban-handle": if(!handle)throw new Error("Handle is required.");await unbanHandle(handle);break;
   case "set-badge": {
    const badge=str(body.badge);
    if(!["NODE","VERIFIED","ELITE"].includes(badge))throw new Error("Invalid badge.");
    await updateMemberBadge(handle,badge as "NODE"|"VERIFIED"|"ELITE");break;
   }
   case "bot-post": await triggerBotPost();break;
   case "bot-comment": if(!str(body.postId))throw new Error("Choose a post first.");await triggerBotComment(str(body.postId));break;
   default:return NextResponse.json({error:"Unsupported admin action."},{status:400});
  }
  return NextResponse.json({ok:true});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Action failed."},{status:400});}
}
