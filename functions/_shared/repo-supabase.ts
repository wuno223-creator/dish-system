/* =====================================================================
   _shared/repo-supabase.ts · PostgREST 实现（不依赖任何 npm 包）
   ---------------------------------------------------------------------
   直接用 fetch 调 Supabase 的 REST 接口，而不是引 @supabase/supabase-js：
     · Edge Functions 冷启动更快（少一层依赖）
     · 本地 Node 测试也能跑（虽然测试用的是内存实现）
     · service_role key 只在服务端环境变量里，永不进前端
   ===================================================================== */

import { env } from './env.ts';
import type {
  AuditEntry, MenuUpsert, NewDish, NewMember, NominationWithDish,
  RatingUpsert, Repo,
} from './repo.ts';
import type {
  DishRow, IngredientRow, InviteRow, MemberRow, MenuRow,
  NominationRow, NotificationRow, RatingRow, StatRow, StockRow,
} from './types.ts';

function conf(): { url: string; key: string } {
  const url = env('SUPABASE_URL').replace(/\/$/, '');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 未配置');
  return { url, key };
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  const { key } = conf();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function pg(path: string, init: any = {}): Promise<any> {
  const { url } = conf();
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: headers(init.headers || {}),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`DB ${res.status} ${path.split('?')[0]} :: ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : null;
}

async function pgCount(path: string): Promise<number> {
  const { url } = conf();
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method: 'HEAD',
    headers: headers({ Prefer: 'count=exact', Range: '0-0' }),
  });
  const range = res.headers.get('content-range') || '';
  const n = Number(range.split('/')[1]);
  return Number.isFinite(n) ? n : 0;
}

function list(values: string[]): string {
  return `(${values.map((v) => `"${String(v).replace(/"/g, '')}"`).join(',')})`;
}

function enc(v: string): string {
  return encodeURIComponent(v);
}

/* ------------------------------------------------------------------ */

export function createSupabaseRepo(): Repo {
  return {
    /* ---------------- 邀请码 ---------------- */
    async getInvite(code) {
      const rows = await pg(`invite_codes?code=eq.${enc(code)}&select=*&limit=1`);
      return (rows?.[0] as InviteRow) || null;
    },

    async consumeInvite(code) {
      const ok = await pg('rpc/consume_invite', {
        method: 'POST',
        body: JSON.stringify({ p_code: code }),
      });
      return ok === true;
    },

    /* ---------------- 成员 ---------------- */
    async findMemberByDevice(hash) {
      const rows = await pg(`members?device_hash=eq.${enc(hash)}&select=*&limit=1`);
      return (rows?.[0] as MemberRow) || null;
    },

    async findMemberByNickname(nickname) {
      const rows = await pg(
        `members?nickname=ilike.${enc(nickname)}&is_active=eq.true&select=*&limit=1`,
      );
      return (rows?.[0] as MemberRow) || null;
    },

    async createMember(input) {
      const body: NewMember = {
        ...input,
        role: input.role || 'member',
      };
      const rows = await pg('members', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(body),
      });
      return rows[0] as MemberRow;
    },

    async getMember(id) {
      const rows = await pg(`members?id=eq.${enc(id)}&select=*&limit=1`);
      return (rows?.[0] as MemberRow) || null;
    },

    async updateMember(id, patch) {
      const rows = await pg(`members?id=eq.${enc(id)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(patch),
      });
      return rows[0] as MemberRow;
    },

    async listActiveMembers() {
      return await pg('members?is_active=eq.true&select=id,allergies,diet_flags');
    },

    /* ---------------- 菜单 ---------------- */
    async getMenu(date, meal) {
      const rows = await pg(`menus?date=eq.${enc(date)}&meal=eq.${enc(meal)}&select=*&limit=1`);
      return (rows?.[0] as MenuRow) || null;
    },

    async upsertMenu(input) {
      const rows = await pg('menus?on_conflict=date,meal', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(input),
      });
      return rows[0] as MenuRow;
    },

    /* ---------------- 菜品 ---------------- */
    async getDishes(ids) {
      if (!ids.length) return [];
      return await pg(`dishes?id=in.${list(ids)}&select=*`);
    },

    async findDishByName(name) {
      const rows = await pg(`dishes?name=eq.${enc(name)}&select=*&limit=1`);
      return (rows?.[0] as DishRow) || null;
    },

    async createDish(input) {
      const body: NewDish = {
        spice_level: 0,
        prep_minutes: 20,
        taste_tags: [],
        cost_level: 1,
        ...input,
      };
      const rows = await pg('dishes', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(body),
      });
      return rows[0] as DishRow;
    },

    /* ---------------- 统计 / 食材 ---------------- */
    async getStats(dishIds) {
      if (!dishIds.length) return [];
      return await pg(`v_dish_stats?dish_id=in.${list(dishIds)}&select=*`);
    },

    async getDishIngredients(dishIds) {
      if (!dishIds.length) return [];
      return await pg(
        `dish_ingredients?dish_id=in.${list(dishIds)}&select=dish_id,ingredient_id`,
      );
    },

    async getIngredients(ids) {
      if (!ids.length) return [];
      return await pg(`ingredients?id=in.${list(ids)}&select=id,name,category,allergen_cats`);
    },

    async findIngredientsByNames(names) {
      if (!names.length) return [];
      return await pg(
        `ingredients?name=in.${list(names)}&select=id,name,category,allergen_cats`,
      );
    },

    /* ---------------- 评分 ---------------- */
    async listRatings(date, meal) {
      return await pg(
        `ratings?date=eq.${enc(date)}&meal=eq.${enc(meal)}&select=*`,
      );
    },

    async getRating(id) {
      const rows = await pg(`ratings?id=eq.${enc(id)}&select=*&limit=1`);
      return (rows?.[0] as RatingRow) || null;
    },

    async upsertRatings(rowsIn: RatingUpsert[]) {
      if (!rowsIn.length) return [];
      return await pg('ratings?on_conflict=date,meal,dish_id,member_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(rowsIn),
      });
    },

    async updateRating(id, patch) {
      const rows = await pg(`ratings?id=eq.${enc(id)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(patch),
      });
      return rows[0] as RatingRow;
    },

    /* ---------------- 库存 / 剩菜 ---------------- */
    async upsertStock(row) {
      const rows = await pg('daily_stock?on_conflict=date,meal_scope', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(row),
      });
      return rows[0] as StockRow;
    },

    async patchStock(date, mealScope, patch) {
      const rows = await pg(
        `daily_stock?date=eq.${enc(date)}&meal_scope=eq.${enc(mealScope)}`,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(patch),
        },
      );
      return (rows?.[0] as StockRow) || null;
    },

    /* ---------------- 提名 ---------------- */
    async listNominations(week) {
      const rows = await pg(
        `nominations?week_no=eq.${enc(week)}&status=in.("pending","accepted")` +
        `&select=*,dishes(name),members(nickname)&order=created_at.asc`,
      );
      return (rows || []).map((r: any): NominationWithDish => ({
        nom: {
          id: r.id,
          member_id: r.member_id,
          dish_id: r.dish_id,
          type: r.type,
          week_no: r.week_no,
          status: r.status,
          created_at: r.created_at,
        },
        dish_name: r.dishes?.name ?? null,
        nickname: r.members?.nickname ?? '邻居',
      }));
    },

    async findVote(memberId, dishId, week) {
      const rows = await pg(
        `nominations?member_id=eq.${enc(memberId)}&dish_id=eq.${enc(dishId)}` +
        `&week_no=eq.${enc(week)}&type=eq.vote&select=*&limit=1`,
      );
      return (rows?.[0] as NominationRow) || null;
    },

    async createNomination(input) {
      const rows = await pg('nominations', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(input),
      });
      return rows[0] as NominationRow;
    },

    /* ---------------- 通知卡片 ---------------- */
    async createNotification(input) {
      const rows = await pg('notifications', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          type: input.type,
          target: input.target || 'card_copy',
          payload: input.payload,
        }),
      });
      return rows[0] as NotificationRow;
    },

    async findNotification(type, memo) {
      const rows = await pg(
        `notifications?type=eq.${enc(type)}&select=*&order=created_at.desc&limit=20`,
      );
      const hit = (rows || []).find((r: any) => r?.payload?.memo === memo);
      return (hit as NotificationRow) || null;
    },

    async listPendingCards(hours) {
      const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
      return await pg(
        `notifications?status=eq.generated&created_at=gte.${enc(since)}` +
        `&select=*&order=created_at.desc&limit=20`,
      );
    },

    /* ---------------- 配置 ---------------- */
    async getSetting(key) {
      const rows = await pg(`settings?key=eq.${enc(key)}&select=value&limit=1`);
      return rows?.[0]?.value ?? null;
    },

    /* ---------------- 审计 / 限速 ---------------- */
    async logAudit(entry: AuditEntry) {
      await pg('audit_logs', {
        method: 'POST',
        body: JSON.stringify({
          actor_id: entry.actor_id,
          action: entry.action,
          target: entry.target ?? null,
          detail: entry.detail ?? {},
          ip_hash: entry.ip_hash ?? null,
        }),
      });
    },

    async countAttempts(bucket, windowSec) {
      const since = new Date(Date.now() - windowSec * 1000).toISOString();
      return await pgCount(
        `auth_attempts?bucket=eq.${enc(bucket)}&ok=eq.false&created_at=gte.${enc(since)}`,
      );
    },

    async recordAttempt(bucket, endpoint, ok) {
      await pg('auth_attempts', {
        method: 'POST',
        body: JSON.stringify({ bucket, endpoint, ok }),
      });
    },
  };
}
