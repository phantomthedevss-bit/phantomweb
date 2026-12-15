import { createHmac,randomUUID,timingSafeEqual } from "node:crypto";
import type { NextRequest,NextResponse } from "next/server";
export const MEMBER_COOKIE="phantom_member";
const MAX_AGE=60*60*24*365;
function secret(){const value=process.env.PHANTOM_SESSION_SECRET||process.env.ADMIN_SESSION_SECRET;return value&&value.length>=32&&!value.toLowerCase().includes("replace-with")?value:null;}
function sign(id:string,key:string){return createHmac("sha256",key).update(`phantom-member:${id}`).digest("hex");}
export function readMemberSession(request:NextRequest):string|null{
 const key=secret(),token=request.cookies.get(MEMBER_COOKIE)?.value;if(!key||!token)return null;
 const [id,supplied,extra]=token.split(".");if(!id||!supplied||extra||!/^[0-9a-f-]{36}$/i.test(id))return null;
 const expected=Buffer.from(sign(id,key)),actual=Buffer.from(supplied);
 return actual.length===expected.length&&timingSafeEqual(actual,expected)?id:null;
}
export function createMemberSession(){const key=secret();if(!key)return null;const id=randomUUID();return{id,token:`${id}.${sign(id,key)}`};}
export function attachMemberCookie(response:NextResponse,token:string){response.cookies.set(MEMBER_COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:MAX_AGE});}
