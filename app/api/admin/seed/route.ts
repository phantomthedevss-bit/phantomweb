import { NextRequest,NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";
import { redisReady,seedDatabase } from "@/lib/redis-store";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 if(!isAdminRequest(request))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!redisReady())return NextResponse.json({error:"Upstash Redis is not configured."},{status:503});
 try{return NextResponse.json(await seedDatabase());}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Seed operation failed."},{status:500});}
}
