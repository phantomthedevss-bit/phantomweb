import { NextResponse } from "next/server";
import { botTick,redisReady } from "@/lib/redis-store";
export const runtime="nodejs";
export async function POST(){
 if(!redisReady())return NextResponse.json({ticked:false,reason:"redis-not-configured"});
 try{return NextResponse.json(await botTick());}
 catch(error){return NextResponse.json({ticked:false,error:error instanceof Error?error.message:"Bot tick failed."},{status:500});}
}
