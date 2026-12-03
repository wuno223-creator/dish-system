/* =====================================================================
   _shared/validate.ts · 入参校验
   ---------------------------------------------------------------------
   原则：宁可 400 说清哪里错，也不要 500 让人猜。
   所有错误文案直接展示给居民，用中文且不用技术词。
   ===================================================================== */

import { errors } from './http.ts';

export function asRecord(v: unknown, field = '请求内容'): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) {
    throw errors.bad(`${field}格式不对`);
  }
  return v as Record<string, unknown>;
}

export function reqString(v: unknown, field: string, min = 1, max = 200): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length < min) throw errors.bad(`${field}不能为空`);
  if (s.length > max) throw errors.bad(`${field}不能超过 ${max} 个字`);
  return s;
}

export function optString(v: unknown, field: string, max = 200): string | null {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  if (!s) return null;
  if (s.length > max) throw errors.bad(`${field}不能超过 ${max} 个字`);
  return s;
}

export function oneOf<T extends string>(v: unknown, allowed: readonly T[], field: string): T {
  const s = String(v ?? '').trim();
  if (!(allowed as readonly string[]).includes(s)) {
    throw errors.bad(`${field}只能是：${allowed.join(' / ')}`);
  }
  return s as T;
}

/** 枚举数组：去重、限长、逐项校验 */
export function strArray(
  v: unknown,
  allowed: readonly string[],
  field: string,
  max = 8,
): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw errors.bad(`${field}格式不对`);
  const out: string[] = [];
  for (const item of v) {
    const s = String(item ?? '').trim();
    if (!s) continue;
    if (!allowed.includes(s)) throw errors.bad(`${field}里有不认识的选项：${s}`);
    if (!out.includes(s)) out.push(s);
  }
  if (out.length > max) throw errors.bad(`${field}最多选 ${max} 项`);
  return out;
}

/** 自由文本数组（如阿姨手输的食材名），只限长度与条数 */
export function textArray(v: unknown, field: string, max = 20, maxLen = 20): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw errors.bad(`${field}格式不对`);
  const out: string[] = [];
  for (const item of v) {
    const s = String(item ?? '').trim();
    if (!s) continue;
    if (s.length > maxLen) throw errors.bad(`${field}里「${s}」太长了`);
    if (!out.includes(s)) out.push(s);
  }
  if (out.length > max) throw errors.bad(`${field}最多 ${max} 项`);
  return out;
}

export function intIn(v: unknown, min: number, max: number, field: string, dflt?: number): number {
  if ((v === undefined || v === null || v === '') && dflt !== undefined) return dflt;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw errors.bad(`${field}需要是 ${min}–${max} 之间的整数`);
  }
  return n;
}

/** YYYY-MM-DD */
export function isoDate(v: unknown, field = '日期'): string {
  const s = String(v ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw errors.bad(`${field}格式应为 2026-12-03`);
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw errors.bad(`${field}不是有效日期`);
  return s;
}

export function mealOf(v: unknown): 'lunch' | 'dinner' {
  return oneOf(v, ['lunch', 'dinner'] as const, '餐次');
}
