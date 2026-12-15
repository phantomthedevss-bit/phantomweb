import { NextRequest,NextResponse } from "next/server";
import { attachMemberCookie,createMemberSession,readMemberSession } from "@/lib/member-session";
import { claimMemberProfile,redisReady } from "@/lib/redis-store";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 if(!redisReady())return NextResponse.json({error:"Upstash Redis is not configured."},{status:503});
 let body:{handle?:string;bio?:string};try{body=await request.json() as {handle?:string;bio?:string};}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 let session=readMemberSession(request),token:string|null=null;
 if(!session){const created=createMemberSession();if(!created)return NextResponse.json({error:"Session secret is not configured."},{status:503});session=created.id;token=created.token;}
 try{const profile=await claimMemberProfile(session,body.handle??"",body.bio??"");const response=NextResponse.json({profile});if(token)attachMemberCookie(response,token);return response;}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Could not claim handle."},{status:400});}
}
