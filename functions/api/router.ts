/* =====================================================================
   api/router.ts · 全部接口（单函数路由）
   ---------------------------------------------------------------------
   为什么合成一个函数而不是 10 个：
     · 一个人开发，一次 supabase functions deploy 就上线；
     · 鉴权、错误处理、CORS 只写一份；
     · 契约路径本来就是 /api/xxx，部署后 base = .../functions/v1/api。
   新增接口只需在 ROUTES 里加一行，无需新建目录。
   ===================================================================== */

import { verifyToken, signToken, TOKEN_TTL_SEC } from '../_shared/auth.ts';
import {
  ALLERGY_CATS, ALLERGY_LABEL, DIET_FLAGS, DISH_TYPES, RATE_TAGS, TASTE_WORDS,
  isStaff,
} from '../_shared/constants.ts';
import { ApiError, errors, failBody, okBody } from '../_shared/http.ts';
import type { Envelope } from '../_shared/http.ts';
import type { RatingUpsert, Repo } from '../_shared/repo.ts';
import type { DishRow, MemberRow, MenuRow, NotificationRow } from '../_shared/types.ts';
import * as V from '../_shared/validate.ts';
import { env } from '../_shared/env.ts';

export interface RequestLike {
  method: string;
  /** 相对 base 的路径，如 /auth/register */
  path: string;
  query: URLSearchParams;
  /** Authorization 原始头 */
  auth: string;
  body: unknown;
  /** 已哈希的客户端标识，用于限速与审计，不存原始 IP */
  ipHash: string;
}

export interface Result {
  status: number;
  body: Envelope<unknown>;
}

export const API_VERSION = 'm1.1';

/* ------------------------------------------------------------------ *
 * 时间（全部按中国时区，避免服务器 UTC 导致"今天"错一天）
 * ------------------------------------------------------------------ */

const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function todayCN(): string {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function hourCN(): number {
  return new Date(Date.now() + 8 * 3600 * 1000).getUTCHours();
}

function autoMeal(): 'lunch' | 'dinner' {
  // 15:00 之前算午餐；发布晚餐菜单时前端会显式传 meal
  return hourCN() < 15 ? 'lunch' : 'dinner';
}

function weekdayCN(date: string): string {
  return WD[new Date(`${date}T12:00:00+08:00`).getUTCDay()];
}

function isoWeek(date: string): string {
  const t = new Date(`${date}T00:00:00Z`);
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------ *
 * 鉴权
 * ------------------------------------------------------------------ */

async function requireUser(r: RequestLike, repo: Repo): Promise<MemberRow> {
  const raw = String(r.auth || '').replace(/^Bearer\s+/i, '').trim();
  if (!raw) throw errors.unauthorized();
  const payload = await verifyToken(raw);
  if (!payload) throw errors.unauthorized();
  const member = await repo.getMember(payload.sub);
  if (!member) throw errors.unauthorized('账号找不到，请重新进入页面');
  if (!member.is_active) throw errors.unauthorized('账号已停用，请联系管理员');
  return member;
}

function requireStaff(m: MemberRow): void {
  if (!isStaff(m.role)) throw errors.forbidden('需要厨房权限');
}

/** 对外返回的成员信息：不含 real_name */
function publicMember(m: MemberRow) {
  return {
    id: m.id,
    nickname: m.nickname,
    initial: (m.nickname || '?').slice(0, 1),
    role: m.role,
    allergies: m.allergies || [],
    diet_flags: m.diet_flags || [],
    spice_max: m.spice_max,
    taste_likes: m.taste_likes || [],
    taste_dislikes: m.taste_dislikes || [],
  };
}

async function assertRate(repo: Repo, bucket: string, maxFail: number, windowSec: number): Promise<void> {
  const n = await repo.countAttempts(bucket, windowSec);
  if (n >= maxFail) throw errors.tooMany('尝试次数太多了，请过一会儿再试');
}

/* ------------------------------------------------------------------ *
 * 菜单组装
 * ------------------------------------------------------------------ */

async function computeRisk(repo: Repo, dishes: DishRow[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!dishes.length) return out;

  const links = await repo.getDishIngredients(dishes.map((d) => d.id));
  if (!links.length) return out;

  const ings = await repo.getIngredients([...new Set(links.map((l) => l.ingredient_id))]);
  const catOf = new Map(ings.map((i) => [i.id, i.allergen_cats || []]));
  const members = await repo.listActiveMembers();

  for (const d of dishes) {
    const cats = new Set<string>();
    for (const l of links) {
      if (l.dish_id !== d.id) continue;
      for (const c of catOf.get(l.ingredient_id) || []) cats.add(c);
    }
    if (!cats.size) continue;

    const msgs: string[] = [];
    for (const cat of cats) {
      const n = members.filter((m) => (m.allergies || []).includes(cat)).length;
      if (n > 0) msgs.push(`含${ALLERGY_LABEL[cat] || cat}，${n} 人不吃`);
    }
    if (msgs.length) out.set(d.id, msgs);
  }
  return out;
}

function buildHints(me: MemberRow, dishes: DishRow[]): string[] {
  const hints: string[] = [];

  for (const word of me.taste_dislikes || []) {
    if (hints.length >= 2) break;
    const n = dishes.filter((d) => (d.taste_tags || []).includes(word)).length;
    if (n > 0) hints.push(`今天有 ${n} 道菜偏「${word}」，你不太爱吃`);
  }

  const maxSpice = dishes.reduce((mx, d) => Math.max(mx, d.spice_level || 0), 0);
  if (maxSpice > me.spice_max && hints.length < 2) {
    hints.push('今天的菜偏辣，可以挑不辣的那道');
  }
  return hints;
}

async function buildMenu(repo: Repo, menu: MenuRow, me: MemberRow) {
  const rows = await repo.getDishes(menu.dish_ids);
  const byId = new Map(rows.map((d) => [d.id, d]));
  const dishes = menu.dish_ids.map((id) => byId.get(id)).filter(Boolean) as DishRow[];

  const stats = await repo.getStats(dishes.map((d) => d.id));
  const statOf = new Map(stats.map((s) => [s.dish_id, s]));
  const risk = isStaff(me.role) ? await computeRisk(repo, dishes) : new Map<string, string[]>();

  return {
    date: menu.date,
    meal: menu.meal,
    weekday: weekdayCN(menu.date),
    plan_type: menu.plan_type,
    total_minutes: menu.total_minutes,
    cost_level: dishes.reduce((mx, d) => Math.max(mx, d.cost_level || 1), 0),
    published_at: menu.published_at,
    dishes: dishes.map((d) => {
      const s = statOf.get(d.id);
      return {
        id: d.id,
        name: d.name,
        dish_type: d.dish_type,
        prep_minutes: d.prep_minutes,
        spice_level: d.spice_level,
        taste_tags: d.taste_tags || [],
        stats: {
          avg_score: s?.avg_score ?? null,
          sample_size: s?.sample_size ?? 0,
          good: s?.good_cnt ?? 0,
          ok: s?.ok_cnt ?? 0,
          no: s?.no_cnt ?? 0,
        },
        risk: risk.get(d.id) || [],
      };
    }),
    personal_hints: buildHints(me, dishes),
  };
}

/* ------------------------------------------------------------------ *
 * 转发卡片
 * ------------------------------------------------------------------ */

const MEAL_CN: Record<string, string> = { lunch: '午餐', dinner: '晚餐' };

function cardBase(): string {
  return env('CARD_BASE_URL', '').replace(/\/$/, '');
}

function buildCardText(menu: { date: string; meal: string; total_minutes: number; dishes: Array<{ name: string }> }, shortUrl: string | null) {
  const title = `【${menu.date.slice(5).replace('-', '月')}日${MEAL_CN[menu.meal] || ''}】`;
  const names = menu.dishes.map((d) => d.name).join('、');
  const lines = [`${title}${names}`, `${menu.total_minutes} 分钟 · ${menu.dishes.length} 道菜`];
  if (shortUrl) lines.push(`打分/看菜单：${shortUrl}`);
  return lines.join('\n');
}

function cardPayload(n: NotificationRow) {
  const p = n.payload || {};
  return {
    card_id: n.id,
    image_url: (p.image_url as string) ?? null,
    short_url: (p.short_url as string) ?? null,
    copy_text: (p.copy_text as string) ?? '',
    status: n.status,
    created_at: n.created_at,
  };
}

async function makeMenuCard(
  repo: Repo,
  date: string,
  meal: 'lunch' | 'dinner',
  force: boolean,
): Promise<ReturnType<typeof cardPayload>> {
  const memo = `${date}:${meal}`;
  if (!force) {
    const existing = await repo.findNotification('menu_card', memo);
    if (existing) return cardPayload(existing);
  }

  const menu = await repo.getMenu(date, meal);
  if (!menu || !menu.published_at) throw errors.bad('菜单还没发布，无法生成卡片');

  const dishes = await repo.getDishes(menu.dish_ids);
  const byId = new Map(dishes.map((d) => [d.id, d]));
  const ordered = menu.dish_ids.map((id) => byId.get(id)).filter(Boolean) as DishRow[];

  const draft = {
    date: menu.date,
    meal: menu.meal,
    total_minutes: menu.total_minutes,
    dishes: ordered.map((d) => ({ name: d.name })),
  };
  const copy = buildCardText(draft, null);

  const n = await repo.createNotification({
    type: 'menu_card',
    payload: {
      memo,
      date,
      meal,
      copy_text: copy,
      short_url: null,
      image_url: null,
      dish_names: ordered.map((d) => d.name),
    },
  });
  return cardPayload(n);
}

/* ------------------------------------------------------------------ *
 * 各接口
 * ------------------------------------------------------------------ */

async function register(r: RequestLike, repo: Repo) {
  const bucket = `${r.ipHash}:register`;
  await assertRate(repo, bucket, 8, 3600);

  const b = V.asRecord(r.body);
  const inviteCode = V.reqString(b.invite_code, '邀请码', 4, 40).toUpperCase();
  const realName = V.reqString(b.real_name, '真实姓名', 2, 20);
  const nickname = V.reqString(b.nickname, '昵称', 1, 12);
  const deviceHash = V.reqString(b.device_hash, '设备标识', 8, 128);
  const allergies = V.strArray(b.allergies, ALLERGY_CATS, '忌口', 8);
  const dietFlags = V.strArray(b.diet_flags, DIET_FLAGS, '饮食禁忌', 5);
  const spiceMax = V.intIn(b.spice_max, 0, 3, '能接受的辣度', 3);

  // 喜欢与不喜欢互斥
  const likes = V.strArray(b.taste_likes, TASTE_WORDS, '喜欢的口味', 5);
  const dislikes = V.strArray(b.taste_dislikes, TASTE_WORDS, '不喜欢的口味', 5)
    .filter((w) => !likes.includes(w));

  const fail = async (msg: string) => {
    await repo.recordAttempt(bucket, 'register', false);
    return errors.bad(msg);
  };

  // 同一台设备 + 同一个昵称 = 续签 token（换手机、清了缓存、token 过期）
  // 不消耗邀请码，也不新建成员——否则用户清了浏览器就永远进不来了
  const byDevice = await repo.findMemberByDevice(deviceHash);
  if (byDevice) {
    if (!byDevice.is_active) throw errors.unauthorized('账号已停用，请联系管理员');
    if (byDevice.nickname.trim().toLowerCase() !== nickname.toLowerCase()) {
      throw errors.conflict(`这台设备已经注册过「${byDevice.nickname}」，请用原昵称进入`);
    }
    await repo.recordAttempt(bucket, 'register', true);
    await repo.logAudit({
      actor_id: byDevice.id,
      action: 'member.resume',
      target: byDevice.id,
      ip_hash: r.ipHash,
    });
    const again = await signToken(
      { sub: byDevice.id, role: byDevice.role, nickname: byDevice.nickname },
      TOKEN_TTL_SEC,
    );
    return {
      member_id: byDevice.id,
      nickname: byDevice.nickname,
      token: again.token,
      expires_at: again.expiresAt,
      resumed: true,
    };
  }

  const invite = await repo.getInvite(inviteCode);
  if (!invite || !invite.is_active) throw await fail('邀请码已失效，请向管理员索取新的');
  if (new Date(invite.expires_at).getTime() <= Date.now()) {
    throw await fail('邀请码已过期，请向管理员索取新的');
  }
  if (invite.used_count >= invite.max_uses) {
    throw await fail('邀请码名额用完了，请向管理员索取新的');
  }

  const byNick = await repo.findMemberByNickname(nickname);
  if (byNick) throw errors.conflict('这个昵称已经有人用了，换一个吧');

  const consumed = await repo.consumeInvite(inviteCode);
  if (!consumed) throw await fail('邀请码已失效，请向管理员索取新的');

  let member: MemberRow;
  try {
    member = await repo.createMember({
      real_name: realName,
      nickname,
      invite_code_used: inviteCode,
      device_hash: deviceHash,
      allergies,
      diet_flags: dietFlags,
      spice_max: spiceMax,
      taste_likes: likes,
      taste_dislikes: dislikes,
      role: 'member',
    });
  } catch (e) {
    const msg = String((e as Error)?.message || '');
    if (msg.includes('409') || /duplicate|unique/i.test(msg)) {
      const again = await repo.findMemberByDevice(deviceHash);
      if (again) throw errors.conflict('这台设备已经注册过了，请联系管理员');
      throw errors.conflict('这个昵称刚刚被人用了，换一个吧');
    }
    throw e;
  }

  await repo.recordAttempt(bucket, 'register', true);
  await repo.logAudit({
    actor_id: member.id,
    action: 'member.register',
    target: member.id,
    detail: { invite: inviteCode },
    ip_hash: r.ipHash,
  });

  const { token, expiresAt } = await signToken(
    { sub: member.id, role: member.role, nickname: member.nickname },
    TOKEN_TTL_SEC,
  );

  return {
    member_id: member.id,
    nickname: member.nickname,
    token,
    expires_at: expiresAt,
  };
}

async function menuToday(r: RequestLike, repo: Repo) {
  const me = await requireUser(r, repo);
  const date = r.query.get('date') ? V.isoDate(r.query.get('date')) : todayCN();
  const meal = r.query.get('meal') ? V.mealOf(r.query.get('meal')) : autoMeal();

  const menu = await repo.getMenu(date, meal);
  if (!menu || !menu.published_at) return null;

  return await buildMenu(repo, menu, me);
}

async function publishMenu(r: RequestLike, repo: Repo) {
  const me = await requireUser(r, repo);
  requireStaff(me);

  const b = V.asRecord(r.body);
  const date = b.date ? V.isoDate(b.date) : todayCN();
  const meal = b.meal ? V.mealOf(b.meal) : autoMeal();

  const raw = Array.isArray(b.dishes) ? b.dishes : [];
  if (raw.length < 1) throw errors.bad('菜单至少要有一道菜');
  if (raw.length > 8) throw errors.bad('一份菜单最多 8 道菜');

  const resolved: DishRow[] = [];
  for (const item of raw) {
    const x = V.asRecord(item, '菜品');
    const name = V.reqString(x.name, '菜名', 1, 20);
    if (resolved.some((d) => d.name === name)) continue;

    let dish = await repo.findDishByName(name);
    if (!dish) {
      dish = await repo.createDish({
        name,
        dish_type: V.oneOf(x.dish_type ?? 'veg', DISH_TYPES, '菜品类型') as DishRow['dish_type'],
        source: 'aunt',
        prep_minutes: V.intIn(x.prep_minutes, 1, 180, '用时', 20),
        spice_level: V.intIn(x.spice_level, 0, 3, '辣度', 0),
      });
    }
    resolved.push(dish);
  }

  const sources: Record<string, string> = {};
  for (const d of resolved) sources[d.id] = 'plan';

  const menu = await repo.upsertMenu({
    date,
    meal,
    dish_ids: resolved.map((d) => d.id),
    plan_type: typeof b.plan_type === 'string' ? b.plan_type : 'plan_default',
    total_minutes: resolved.reduce((s, d) => s + (d.prep_minutes || 0), 0),
    published_at: new Date().toISOString(),
    set_by: me.id,
    dish_sources: sources,
    replaced_count: 0,
    has_fallback: false,
  });

  // 发布时强制重建卡片：菜可能换了，旧卡片文案就是错的
  const card = await makeMenuCard(repo, date, meal, true);

  return {
    menu_id: menu.id,
    date: menu.date,
    meal: menu.meal,
    total_minutes: menu.total_minutes,
    dish_count: resolved.length,
    published_at: menu.published_at,
    card,
  };
}

async function submitStock(r: RequestLike, repo: Repo) {
  const me = await requireUser(r, repo);
  requireStaff(me);

  const b = V.asRecord(r.body);
  const date = b.date ? V.isoDate(b.date) : todayCN();
  const scope = V.oneOf(b.meal_scope ?? b.meal ?? 'all', ['all', 'lunch', 'dinner'] as const, '餐次');

  const names = V.textArray(b.ingredient_names ?? b.ingredients ?? [], '食材', 20, 20);
  const found = await repo.findIngredientsByNames(names);
  const missing = names.filter((n) => !found.some((f) => f.name === n));
  if (missing.length) {
    throw errors.bad(`这些食材库里还没有：${missing.join('、')}`);
  }

  const row = await repo.upsertStock({
    date,
    meal_scope: scope,
    ingredient_ids: found.map((f) => f.id),
    recorded_by: me.id,
    note: V.optString(b.note, '备注', 60),
    ...(b.leftover_flag ? { leftover_flag: V.oneOf(b.leftover_flag, ['none', 'normal', 'much'] as const, '剩菜') } : {}),
  });

  return { date: row.date, meal_scope: row.meal_scope, count: (row.ingredient_ids || []).length };
}

async function submitLeftover(r: RequestLike, repo: Repo) {
  const me = await requireUser(r, repo);
  requireStaff(me);

  const b = V.asRecord(r.body);
  const date = b.date ? V.isoDate(b.date) : todayCN();
  const meal = V.oneOf(b.meal ?? 'all', ['all', 'lunch', 'dinner'] as const, '餐次');
  const level = V.oneOf(b.level, ['none', 'normal', 'much'] as const, '剩菜程度');

  const patched = await repo.patchStock(date, meal, {
    leftover_flag: level,
    recorded_by: me.id,
  });
  if (!patched) {
    await repo.upsertStock({ date, meal_scope: meal, leftover_flag: level, recorded_by: me.id });
  }
  return { date, meal, level };
}

async function submitRatings(r: RequestLike, repo: Repo) {
  const me = await requireUser(r, repo);

  // 兼容两种入参：{ date, meal, items: [...] } 与直接给数组（旧前端）
  const isBare = Array.isArray(r.body);
  const b = isBare ? {} : V.asRecord(r.body);

  const date = (b as any).date ? V.isoDate((b as any).date) : todayCN();
  const meal = (b as any).meal ? V.mealOf((b as any).meal) : autoMeal();

  const items = isBare ? (r.body as unknown[]) : Array.isArray((b as any).items) ? (b as any).items : [];
  if (!items.length) throw errors.bad('至少评一道菜');
  if (items.length > 10) throw errors.bad('一次最多评 10 道菜');

  const menu = await repo.getMenu(date, meal);
  if (!menu || !menu.published_at) throw errors.bad('今天的菜单还没发布');
  const allowed = new Set(menu.dish_ids);

  const rows: RatingUpsert[] = items.map((item) => {
    const x = V.asRecord(item, '评分');
    const dishId = V.reqString(x.dish_id, '菜品', 3, 40);
    if (!allowed.has(dishId)) throw errors.bad('这道菜不在今天的菜单里');

    const ate = x.ate === undefined ? true : Boolean(x.ate);
    return {
      date,
      meal,
      dish_id: dishId,
      member_id: me.id,
      ate,
      score: ate ? V.intIn(x.score, 0, 2, '评分') : 1,
      tags: ate ? V.strArray(x.tags, RATE_TAGS, '标签', 4) : [],
      comment: V.optString(x.comment, '留言', 50),
    };
  });

  const saved = await repo.upsertRatings(rows);
  return { saved: saved.length };
}

const DAY_MS = 24 * 3600 * 1000;

async function patchRating(r: RequestLike, repo: Repo, ratingId: string) {
  const me = await requireUser(r, repo);
  const rating = await repo.getRating(ratingId);
  if (!rating) throw errors.notFound('找不到这条评价');
  if (rating.member_id !== me.id) throw errors.forbidden('只能改自己的评价');

  const age = Date.now() - new Date(rating.created_at).getTime();
  if (age > DAY_MS) throw errors.bad('评价已超过 24 小时，不能再修改');

  const b = V.asRecord(r.body);
  const patch: Record<string, unknown> = {};
  if (b.score !== undefined) patch.score = V.intIn(b.score, 0, 2, '评分');
  if (b.tags !== undefined) patch.tags = V.strArray(b.tags, RATE_TAGS, '标签', 4);
  if (b.comment !== undefined) patch.comment = V.optString(b.comment, '留言', 50);

  const updated = await repo.updateRating(ratingId, patch as any);
  return { id: updated.id, score: updated.score, tags: updated.tags, comment: updated.comment };
}

async function getMe(r: RequestLike, repo: Repo) {
  return publicMember(await requireUser(r, repo));
}

async function patchMe(r: RequestLike, repo: Repo) {
  const me = await requireUser(r, repo);
  const b = V.asRecord(r.body);

  const patch: Partial<MemberRow> = {};

  if (b.allergies !== undefined) patch.allergies = V.strArray(b.allergies, ALLERGY_CATS, '忌口', 8);
  if (b.diet_flags !== undefined) patch.diet_flags = V.strArray(b.diet_flags, DIET_FLAGS, '饮食禁忌', 5);
  if (b.spice_max !== undefined) patch.spice_max = V.intIn(b.spice_max, 0, 3, '能接受的辣度');

  if (b.taste_likes !== undefined || b.taste_dislikes !== undefined) {
    const likes = b.taste_likes !== undefined
      ? V.strArray(b.taste_likes, TASTE_WORDS, '喜欢的口味', 5)
      : me.taste_likes;
    const dislikes = (b.taste_dislikes !== undefined
      ? V.strArray(b.taste_dislikes, TASTE_WORDS, '不喜欢的口味', 5)
      : me.taste_dislikes).filter((w) => !likes.includes(w));
    patch.taste_likes = likes;
    patch.taste_dislikes = dislikes;
  }

  const updated = await repo.updateMember(me.id, patch);
  return publicMember(updated);
}

async function getNominations(r: RequestLike, repo: Repo) {
  await requireUser(r, repo);
  const q = r.query.get('week');
  const week = !q || q === 'current' ? isoWeek(todayCN()) : V.reqString(q, '周编号', 6, 10);

  const rows = await repo.listNominations(week);
  if (!rows.length) return [];

  const dishIds = [...new Set(rows.map((x) => x.nom.dish_id).filter(Boolean))] as string[];
  const dishes = await repo.getDishes(dishIds);
  const dishOf = new Map(dishes.map((d) => [d.id, d]));

  const grouped = new Map<string, { dish: string; votes: number; by: string; status: string }>();
  for (const row of rows) {
    if (!row.nom.dish_id) continue;
    const name = row.dish_name || dishOf.get(row.nom.dish_id)?.name || '未知菜';
    const cur = grouped.get(row.nom.dish_id);
    if (cur) cur.votes += 1;
    else {
      grouped.set(row.nom.dish_id, {
        dish: name,
        votes: 1,
        by: row.nickname,
        status: dishOf.get(row.nom.dish_id)?.status || 'trial',
      });
    }
  }

  return [...grouped.values()].sort((a, b) => b.votes - a.votes);
}

async function voteDish(r: RequestLike, repo: Repo) {
  const me = await requireUser(r, repo);
  const b = V.asRecord(r.body);
  const name = V.reqString(b.dish_name, '菜名', 1, 20);
  const week = isoWeek(todayCN());

  let dish = await repo.findDishByName(name);
  if (!dish) {
    dish = await repo.createDish({ name, dish_type: 'veg', source: 'member' });
  }

  const dup = await repo.findVote(me.id, dish.id, week);
  if (dup) throw errors.conflict('你已经投过这道菜了');

  const mine = (await repo.listNominations(week)).filter(
    (x) => x.nom.member_id === me.id && x.nom.type === 'vote',
  );
  if (mine.length >= 3) throw errors.conflict('每周最多推荐 3 道菜');

  await repo.createNomination({ member_id: me.id, dish_id: dish.id, type: 'vote', week_no: week });

  const all = await repo.listNominations(week);
  const votes = all.filter((x) => x.nom.dish_id === dish!.id).length;
  return { dish: dish.name, votes };
}

async function generateCard(r: RequestLike, repo: Repo) {
  await requireUser(r, repo);
  const b = V.asRecord(r.body || {});
  const type = V.oneOf(b.type ?? 'menu_card', ['menu_card'] as const, '卡片类型');
  const date = b.date ? V.isoDate(b.date) : todayCN();
  const meal = b.meal ? V.mealOf(b.meal) : autoMeal();

  const card = await makeMenuCard(repo, date, meal, Boolean(b.force));
  return { ...card, type };
}

async function pendingCards(r: RequestLike, repo: Repo) {
  const me = await requireUser(r, repo);
  requireStaff(me);
  const rows = await repo.listPendingCards(24);
  return rows.map(cardPayload);
}

/* ------------------------------------------------------------------ *
 * 路由表
 * ------------------------------------------------------------------ */

type Handler = (r: RequestLike, repo: Repo) => Promise<unknown>;

const ROUTES: Record<string, Handler> = {
  'POST /auth/register': register,
  'GET /menu/today': menuToday,
  'POST /menu': publishMenu,
  'POST /stock': submitStock,
  'POST /leftovers': submitLeftover,
  'POST /ratings': submitRatings,
  'GET /members/me': getMe,
  'PATCH /members/me': patchMe,
  'GET /nominations': getNominations,
  'POST /nominations/vote': voteDish,
  'POST /cards/generate': generateCard,
  'GET /cards/pending': pendingCards,
  'GET /health': async () => ({ service: 'dish-api', version: API_VERSION, now: new Date().toISOString() }),
};

export async function route(r: RequestLike, repo: Repo): Promise<Result> {
  const method = String(r.method || 'GET').toUpperCase();
  const path = '/' + String(r.path || '/').replace(/^\/+|\/+$/g, '');

  try {
    // 动态段：PATCH /ratings/:id
    const m = path.match(/^\/ratings\/([A-Za-z0-9_]+)$/);
    if (m && method === 'PATCH') {
      return { status: 200, body: okBody(await patchRating(r, repo, m[1])) };
    }

    const handler = ROUTES[`${method} ${path}`];
    if (!handler) throw errors.notFound('没有这个接口');

    return { status: 200, body: okBody(await handler(r, repo)) };
  } catch (e) {
    if (e instanceof ApiError) {
      return { status: e.status, body: failBody(e.message) };
    }
    // 内部错误只记日志，不把堆栈抛给前端
    console.error('[api]', path, (e as Error)?.message || e);
    return { status: 500, body: failBody('服务暂时不可用，请稍后再试') };
  }
}
