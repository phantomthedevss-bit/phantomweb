import { NextRequest,NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";
import { redisReady,updateConfig } from "@/lib/redis-store";
export const runtime="nodejs";
export async function PATCH(request:NextRequest){
 if(!isAdminRequest(request))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!redisReady())return NextResponse.json({error:"Upstash Redis is not configured."},{status:503});
 let body:Record<string,unknown>;try{body=await request.json() as Record<string,unknown>;}catch{return NextResponse.json({error:"Invalid JSON body."},{status:400});}
 const patch:Record<string,unknown>={};
 if(typeof body.global_banner==="string")patch.global_banner=body.global_banner.trim().slice(0,400);
 if(typeof body.bot_engine_enabled==="boolean")patch.bot_engine_enabled=body.bot_engine_enabled;
 if(["slow","normal","hyperactive"].includes(String(body.bot_frequency)))patch.bot_frequency=body.bot_frequency;
 if(!Object.keys(patch).length)return NextResponse.json({error:"No valid configuration values supplied."},{status:400});
 try{return NextResponse.json({config:await updateConfig(patch)});}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Unable to update config."},{status:500});}
}
