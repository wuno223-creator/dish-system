/* =====================================================================
   _shared/http.ts · 响应信封 / 错误 / CORS
   ---------------------------------------------------------------------
   全站统一 { ok, data, error }（见 docs/api-contract.md）。
   业务代码只管 throw new ApiError(...)，由 router 统一转成 HTTP 响应。
   ===================================================================== */

import { env } from './env.ts';

export type OkBody<T> = { ok: true; data: T; error: null };
export type FailBody = { ok: false; data: null; error: string };
export type Envelope<T> = OkBody<T> | FailBody;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const errors = {
  bad: (m: string) => new ApiError(400, m),
  unauthorized: (m = '请重新进入页面') => new ApiError(401, m),
  forbidden: (m = '没有权限') => new ApiError(403, m),
  notFound: (m = '找不到这条数据') => new ApiError(404, m),
  conflict: (m: string) => new ApiError(409, m),
  tooMany: (m = '操作太频繁，请稍后再试') => new ApiError(429, m),
  server: (m = '服务暂时不可用，请稍后再试') => new ApiError(500, m),
};

export function okBody<T>(data: T): OkBody<T> {
  return { ok: true, data, error: null };
}

export function failBody(error: string): FailBody {
  return { ok: false, data: null, error };
}

/* ---------------- CORS ---------------- */

function allowedOrigins(): string[] {
  // 留空 = 开发期允许全部；上线时在 Edge Function 环境变量里写死域名
  return env('ALLOWED_ORIGINS', '')
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean);
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const list = allowedOrigins();
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'authorization,content-type,apikey,x-client-info',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (!list.length) {
    headers['Access-Control-Allow-Origin'] = '*';
  } else if (origin && list.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
}

export function preflight(origin: string | null): Response {
  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}

export function jsonResponse(
  body: Envelope<unknown>,
  status: number,
  origin: string | null,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(origin),
    },
  });
}
