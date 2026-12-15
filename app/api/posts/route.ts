import { NextRequest,NextResponse } from "next/server";
import { readMemberSession } from "@/lib/member-session";
import { createPost,redisReady } from "@/lib/redis-store";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 if(!redisReady())return NextResponse.json({error:"Upstash Redis is not configured."},{status:503});
 const session=readMemberSession(request);if(!session)return NextResponse.json({error:"Claim a handle before publishing."},{status:401});
 let body:Record<string,unknown>;try{body=await request.json() as Record<string,unknown>;}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 try{const post=await createPost(session,{content:typeof body.content==="string"?body.content:"",codeSnippet:typeof body.codeSnippet==="string"?body.codeSnippet:"",codeLanguage:typeof body.codeLanguage==="string"?body.codeLanguage:"",tags:Array.isArray(body.tags)?body.tags.filter((tag):tag is string=>typeof tag==="string"):[]});return NextResponse.json({post},{status:201});}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Could not publish post."},{status:400});}
}
