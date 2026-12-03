/* =====================================================================
   _shared/env.ts · 环境变量（Deno 与 Node 通用）
   ---------------------------------------------------------------------
   Edge Functions 跑在 Deno，本地测试跑在 Node。
   统一从这里读，避免在业务代码里出现 `Deno.env` / `process.env`。
   ===================================================================== */

declare const Deno: any;
declare const process: any;

export function env(key: string, fallback = ''): string {
  try {
    if (typeof Deno !== 'undefined' && Deno && typeof Deno.env?.get === 'function') {
      const v = Deno.env.get(key);
      if (v !== undefined && v !== null && v !== '') return String(v);
    }
  } catch { /* 无 --allow-env 时忽略 */ }

  try {
    if (typeof process !== 'undefined' && process?.env) {
      const v = process.env[key];
      if (v !== undefined && v !== null && v !== '') return String(v);
    }
  } catch { /* ignore */ }

  return fallback;
}

export function envInt(key: string, fallback: number): number {
  const n = Number(env(key, ''));
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** 本地测试用：判断是否开发环境 */
export function isDev(): boolean {
  return env('DENO_ENV', env('NODE_ENV', 'development')) !== 'production';
}
