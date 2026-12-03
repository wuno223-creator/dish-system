/* =====================================================================
   _shared/auth.ts · 自签 JWT（HS256）
   ---------------------------------------------------------------------
   为什么不用 Supabase Auth：
     实名注册是我们自己的流程（邀请码 + 真实姓名 + 设备指纹），
     套 Supabase Auth 会多一层账号体系，且无法塞 role/nickname。
     这里用标准 JWT（HS256）自签，Edge Function 自己校验。

   部署注意：函数需以 --no-verify-jwt 部署，否则网关会用 Supabase 的
   JWT secret 先校验一遍，我们自签的 token 会被 401。
   ===================================================================== */

import { env } from './env.ts';

export interface TokenPayload {
  /** member id */
  sub: string;
  role: string;
  nickname: string;
  iat: number;
  exp: number;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

/** token 有效期：90 天（覆盖一个学期，过期后重新输邀请码） */
export const TOKEN_TTL_SEC = 90 * 24 * 60 * 60;

function b64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64url(s: string): Uint8Array {
  const norm = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export function authSecret(): string {
  const s = env('AUTH_SECRET');
  if (!s || s.length < 16) {
    throw new Error('AUTH_SECRET 未配置或过短（至少 16 字符）');
  }
  return s;
}

export async function signToken(
  payload: Omit<TokenPayload, 'iat' | 'exp'>,
  ttlSec: number = TOKEN_TTL_SEC,
): Promise<{ token: string; expiresAt: string }> {
  const now = Math.floor(Date.now() / 1000);
  const full: TokenPayload = { ...payload, iat: now, exp: now + ttlSec };
  const head = b64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = b64url(enc.encode(JSON.stringify(full)));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(authSecret()), enc.encode(`${head}.${body}`));
  return {
    token: `${head}.${body}.${b64url(new Uint8Array(sig))}`,
    expiresAt: new Date(full.exp * 1000).toISOString(),
  };
}

export async function verifyToken(token: string): Promise<TokenPayload | null> {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;

  const [head, body, sig] = parts;
  let valid = false;
  try {
    valid = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(authSecret()),
      unb64url(sig),
      enc.encode(`${head}.${body}`),
    );
  } catch {
    return null;
  }
  if (!valid) return null;

  try {
    const payload = JSON.parse(dec.decode(unb64url(body))) as TokenPayload;
    if (!payload?.sub || !payload?.exp) return null;
    if (payload.exp * 1000 <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/** 从 Authorization 头取 token（容忍 "Bearer xxx" 与裸 token） */
export function bearer(req: { headers: { get(k: string): string | null } }): string {
  const raw = req.headers.get('authorization') || '';
  return raw.replace(/^Bearer\s+/i, '').trim();
}
