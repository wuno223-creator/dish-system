/* =====================================================================
   api/handler.ts · HTTP 入口（标准 Request/Response，Deno 与 Node 通用）
   ---------------------------------------------------------------------
   把"读请求 / 打日志 / 算 IP 哈希 / 写响应"从 Deno.serve 里剥出来，
   本地测试才能用 Node 起一个真 HTTP 服务跑同一份代码，
   而不是测一份"跟线上不一样的仿制品"。
   ===================================================================== */

import { env } from '../_shared/env.ts';
import { failBody, jsonResponse, preflight } from '../_shared/http.ts';
import type { Repo } from '../_shared/repo.ts';
import { createSupabaseRepo } from '../_shared/repo-supabase.ts';
import { route } from './router.ts';

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** /functions/v1/api/menu/today → /menu/today */
export function relativePath(pathname: string): string {
  const marker = '/api';
  const i = pathname.indexOf(marker);
  const rel = i >= 0 ? pathname.slice(i + marker.length) : pathname;
  return rel || '/';
}

export function makeHandler(getRepo: () => Repo = createSupabaseRepo) {
  return async function handleFetch(req: Request): Promise<Response> {
    const origin = req.headers.get('origin');

    if (req.method === 'OPTIONS') return preflight(origin);

    const url = new URL(req.url);

    const fwd = req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || '';
    const ip = fwd.split(',')[0].trim() || 'unknown';
    const ipHash = (await sha256Hex(`${env('IP_SALT', 'dish-system')}:${ip}`)).slice(0, 32);

    let body: unknown = null;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const text = await req.text();
      if (text) {
        try {
          body = JSON.parse(text);
        } catch {
          return jsonResponse(failBody('请求内容不是合法的 JSON'), 400, origin);
        }
      }
    }

    try {
      const result = await route(
        {
          method: req.method,
          path: relativePath(url.pathname),
          query: url.searchParams,
          auth: req.headers.get('authorization') || '',
          body,
          ipHash,
        },
        getRepo(),
      );
      return jsonResponse(result.body, result.status, origin);
    } catch (e) {
      console.error('[api] fatal', (e as Error)?.message || e);
      return jsonResponse(failBody('服务暂时不可用，请稍后再试'), 500, origin);
    }
  };
}

export const handleFetch = makeHandler();
