import { Redis } from "@upstash/redis";
let client: Redis | null = null;
export function getRedis(): Redis | null {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) return null;
  if (!client) client = Redis.fromEnv();
  return client;
}
export const REDIS_KEYS = {
  posts:"phantom:v1:posts", comments:"phantom:v1:comments", handles:"phantom:v1:handles",
  personas:"phantom:v1:personas", activity:"phantom:v1:activity", config:"phantom:v1:config", bans:"phantom:v1:bans"
} as const;
export const postKey=(id:string)=>`phantom:v1:post:${id}`;
export const commentKey=(id:string)=>`phantom:v1:comment:${id}`;
export const commentIdsKey=(id:string)=>`phantom:v1:post-comments:${id}`;
export const profileKey=(handle:string)=>`phantom:v1:profile:${handle.toLowerCase()}`;
export const memberKey=(session:string)=>`phantom:v1:member:${session}`;
export const ackMemberKey=(session:string)=>`phantom:v1:acks:member:${session}`;
export const ackPostKey=(id:string)=>`phantom:v1:acks:post:${id}`;
export const vaultKey=(session:string)=>`phantom:v1:vault:${session}`;
export const seedPostKey=(seed:string)=>`phantom:v1:seed-post:${seed}`;
