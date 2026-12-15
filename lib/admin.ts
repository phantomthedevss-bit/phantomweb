import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
export const ADMIN_COOKIE = "phantom_admin_session";
const MAX_AGE = 60 * 60 * 8;
function secret(): string | null { const value = process.env.ADMIN_SESSION_SECRET; return value && value.length >= 32 && !value.toLowerCase().includes("replace-with") ? value : null; }
function sign(timestamp: string, key: string): string { return createHmac("sha256", key).update(`phantom-admin:${timestamp}`).digest("hex"); }
export function validateAdminPassword(value: string): boolean {
  const expected = process.env.PHANTOM_ADMIN_PASSWORD;
  if (!expected || !value) return false;
  const a = Buffer.from(value); const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function createAdminSessionToken(): string | null {
  const key = secret(); if (!key) return null;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  return `${timestamp}.${sign(timestamp, key)}`;
}
export function isAdminRequest(request: NextRequest): boolean {
  const key = secret(); const token = request.cookies.get(ADMIN_COOKIE)?.value; if (!key || !token) return false;
  const [timestamp, supplied, extra] = token.split("."); if (!timestamp || !supplied || extra) return false;
  const issuedAt = Number(timestamp); const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(issuedAt) || issuedAt > now + 30 || now - issuedAt > MAX_AGE) return false;
  const expected = Buffer.from(sign(timestamp, key)); const actual = Buffer.from(supplied);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
