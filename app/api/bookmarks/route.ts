import { NextRequest,NextResponse } from "next/server";
import { readMemberSession } from "@/lib/member-session";
import { redisReady,togglePostBookmark } from "@/lib/redis-store";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 if(!redisReady())return NextResponse.json({error:"Upstash Redis is not configured."},{status:503});
 const session=readMemberSession(request);if(!session)return NextResponse.json({error:"Claim a handle to use Vault."},{status:401});
 let body:{postId?:string};try{body=await request.json() as {postId?:string};}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 try{return NextResponse.json(await togglePostBookmark(session,body.postId??""));}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Vault update failed."},{status:400});}
}
