import { NextRequest,NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";
import { getAdminData,redisReady } from "@/lib/redis-store";
export const runtime="nodejs";
export async function GET(request:NextRequest){
 if(!isAdminRequest(request))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!redisReady())return NextResponse.json({error:"Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to enable the admin data store."},{status:503});
 try{return NextResponse.json(await getAdminData());}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Unable to load admin data."},{status:500});}
}
