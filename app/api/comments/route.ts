import { NextRequest,NextResponse } from "next/server";
import { readMemberSession } from "@/lib/member-session";
import { addComment,redisReady } from "@/lib/redis-store";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 if(!redisReady())return NextResponse.json({error:"Upstash Redis is not configured."},{status:503});
 const session=readMemberSession(request);if(!session)return NextResponse.json({error:"Claim a handle before replying."},{status:401});
 let body:{postId?:string;content?:string};try{body=await request.json() as {postId?:string;content?:string};}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 try{const comment=await addComment(session,body.postId??"",body.content??"");return NextResponse.json({comment},{status:201});}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Could not add reply."},{status:400});}
}
