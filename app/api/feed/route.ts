import { NextRequest,NextResponse } from "next/server";
import { attachMemberCookie,createMemberSession,readMemberSession } from "@/lib/member-session";
import { getFeedSnapshot,redisReady } from "@/lib/redis-store";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
 if(!redisReady())return NextResponse.json({storageMode:"local"});
 let session=readMemberSession(request),token:string|null=null;
 if(!session){const created=createMemberSession();if(!created)return NextResponse.json({error:"Set a random 32+ character PHANTOM_SESSION_SECRET."},{status:503});session=created.id;token=created.token;}
 try{const data=await getFeedSnapshot(session);const response=NextResponse.json(data);if(token)attachMemberCookie(response,token);return response;}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Feed unavailable."},{status:503});}
}
