/* =====================================================================
   _test/repo-memory.ts · 内存仓库（本地跑通全链路用）
   ---------------------------------------------------------------------
   只服务于测试：不追求性能与并发，追求"语义与 Supabase 实现一致"。
   如果某个行为在生产端改了，这里必须同步改，否则测试会给出假绿灯。
   ===================================================================== */

import type { AuditEntry, MenuUpsert, NewDish, NewMember, NominationWithDish, RatingUpsert, Repo } from '../_shared/repo.ts';
import type {
  DishRow, IngredientRow, InviteRow, MemberRow, MenuRow,
  NominationRow, NotificationRow, RatingRow, StatRow, StockRow,
} from '../_shared/types.ts';

let seq = 0;
const uid = (p: string) => `${p}${String(++seq).padStart(4, '0')}`;

/* ---------------- 初始数据 ---------------- */

const SEED_DISHES: DishRow[] = [
  { id: 'dsh_001', name: '清蒸鲈鱼', status: 'active', source: 'seed', dish_type: 'meat', protein_level: 'high', dark_veg: false, spice_level: 0, taste_tags: ['清淡', '咸鲜'], months: [], cost_level: 2, work_level: 2, prep_minutes: 25, recipe_note: null },
  { id: 'dsh_002', name: '蒜苗回锅肉', status: 'active', source: 'seed', dish_type: 'meat', protein_level: 'high', dark_veg: false, spice_level: 2, taste_tags: ['香辣', '重口'], months: [], cost_level: 2, work_level: 2, prep_minutes: 30, recipe_note: null },
  { id: 'dsh_003', name: '蒜蓉西兰花', status: 'active', source: 'seed', dish_type: 'veg', protein_level: 'low', dark_veg: true, spice_level: 0, taste_tags: ['清淡'], months: [], cost_level: 1, work_level: 1, prep_minutes: 12, recipe_note: null },
  { id: 'dsh_004', name: '醋溜土豆丝', status: 'active', source: 'seed', dish_type: 'veg', protein_level: 'low', dark_veg: false, spice_level: 1, taste_tags: ['酸甜', '爽脆'], months: [], cost_level: 1, work_level: 1, prep_minutes: 12, recipe_note: null },
  { id: 'dsh_005', name: '紫菜蛋花汤', status: 'active', source: 'seed', dish_type: 'soup', protein_level: 'mid', dark_veg: false, spice_level: 0, taste_tags: ['清淡'], months: [], cost_level: 1, work_level: 1, prep_minutes: 8, recipe_note: null },
];

const SEED_INGREDIENTS: IngredientRow[] = [
  { id: 'ing_001', name: '鲈鱼', category: '水产', allergen_cats: ['seafood'] },
  { id: 'ing_002', name: '五花肉', category: '肉类', allergen_cats: [] },
  { id: 'ing_003', name: '西兰花', category: '蔬菜', allergen_cats: [] },
  { id: 'ing_004', name: '土豆', category: '蔬菜', allergen_cats: [] },
  { id: 'ing_005', name: '紫菜', category: '水产', allergen_cats: ['seafood'] },
  { id: 'ing_006', name: '鸡蛋', category: '蛋豆', allergen_cats: ['egg'] },
  { id: 'ing_007', name: '香菜', category: '蔬菜', allergen_cats: ['cilantro'] },
];

const SEED_LINKS = [
  { dish_id: 'dsh_001', ingredient_id: 'ing_001' },
  { dish_id: 'dsh_001', ingredient_id: 'ing_007' },
  { dish_id: 'dsh_002', ingredient_id: 'ing_002' },
  { dish_id: 'dsh_003', ingredient_id: 'ing_003' },
  { dish_id: 'dsh_004', ingredient_id: 'ing_004' },
  { dish_id: 'dsh_005', ingredient_id: 'ing_005' },
  { dish_id: 'dsh_005', ingredient_id: 'ing_006' },
];

function member(over: Partial<MemberRow>): MemberRow {
  return {
    id: uid('mbr_'),
    real_name: '测试',
    nickname: '测试',
    invite_code_used: null,
    device_hash: null,
    role: 'member',
    allergies: [],
    diet_flags: [],
    spice_max: 3,
    taste_likes: [],
    taste_dislikes: [],
    is_active: true,
    created_at: new Date().toISOString(),
    ...over,
  };
}

export interface MemoryRepo extends Repo {
  /** 测试辅助：直接读取内部数据 */
  _dump(): {
    members: MemberRow[]; invites: InviteRow[]; menus: MenuRow[]; ratings: RatingRow[];
    stock: StockRow[]; nominations: NominationRow[]; notifications: NotificationRow[];
    audits: AuditEntry[];
  };
  _promote(id: string, role: MemberRow['role']): void;
}

export function createMemoryRepo(): MemoryRepo {
  const members: MemberRow[] = [
    member({ id: 'mbr_aunt', real_name: '李阿姨', nickname: '厨房李阿姨', role: 'aunt', device_hash: 'dev_aunt' }),
    member({ id: 'mbr_n1', real_name: '张三', nickname: '小林', allergies: ['seafood'], device_hash: 'dev_n1' }),
    member({ id: 'mbr_n2', real_name: '李四', nickname: '阿浩', allergies: ['cilantro', 'egg'], device_hash: 'dev_n2' }),
  ];

  const invites: InviteRow[] = [{
    code: 'COMMUNITY-2026',
    week_no: '2026-W49',
    created_by: null,
    expires_at: new Date(Date.now() + 90 * 86400e3).toISOString(),
    max_uses: 50,
    used_count: 0,
    is_active: true,
  }];

  const menus: MenuRow[] = [];
  const ratings: RatingRow[] = [];
  const stock: StockRow[] = [];
  const nominations: NominationRow[] = [];
  const notifications: NotificationRow[] = [];
  const audits: AuditEntry[] = [];
  const attempts: Array<{ bucket: string; endpoint: string; ok: boolean; at: number }> = [];

  const settings: Record<string, unknown> = {
    min_sample: 8,
    reject_threshold: 0.3,
    cooldown_days: 7,
    msg_board_enabled: false,
  };

  // 每个 repo 实例持有一份独立副本，避免测试用例之间互相污染
  const dishes: DishRow[] = SEED_DISHES.map((d) => ({ ...d }));
  const ingredients: IngredientRow[] = SEED_INGREDIENTS.map((i) => ({ ...i }));
  const links = SEED_LINKS.map((l) => ({ ...l }));

  function stats(dishIds: string[]): StatRow[] {
    return dishes.filter((d) => dishIds.includes(d.id)).map((d) => {
      const rs = ratings.filter((r) => r.dish_id === d.id && r.ate);
      const sum = rs.reduce((s, r) => s + r.score, 0);
      return {
        dish_id: d.id,
        name: d.name,
        status: d.status,
        sample_size: rs.length,
        avg_score: rs.length ? Math.round((sum / rs.length) * 100) / 100 : null,
        reject_rate: rs.length ? rs.filter((r) => r.score === 0).length / rs.length : null,
        good_cnt: rs.filter((r) => r.score === 2).length,
        ok_cnt: rs.filter((r) => r.score === 1).length,
        no_cnt: rs.filter((r) => r.score === 0).length,
        last_rated_at: rs.length ? rs[rs.length - 1].created_at : null,
      };
    });
  }

  return {
    /* 邀请码 */
    async getInvite(code) {
      return invites.find((i) => i.code === code) || null;
    },
    async consumeInvite(code) {
      const inv = invites.find((i) => i.code === code);
      if (!inv || !inv.is_active) return false;
      if (new Date(inv.expires_at).getTime() <= Date.now()) return false;
      if (inv.used_count >= inv.max_uses) return false;
      inv.used_count += 1;
      return true;
    },

    /* 成员 */
    async findMemberByDevice(hash) {
      return members.find((m) => m.device_hash === hash) || null;
    },
    async findMemberByNickname(nickname) {
      const n = nickname.toLowerCase();
      return members.find((m) => m.is_active && m.nickname.toLowerCase() === n) || null;
    },
    async createMember(input: NewMember) {
      const m = member({
        real_name: input.real_name,
        nickname: input.nickname,
        invite_code_used: input.invite_code_used,
        device_hash: input.device_hash,
        allergies: input.allergies,
        diet_flags: input.diet_flags,
        spice_max: input.spice_max,
        taste_likes: input.taste_likes,
        taste_dislikes: input.taste_dislikes,
        role: input.role || 'member',
      });
      members.push(m);
      return m;
    },
    async getMember(id) {
      return members.find((m) => m.id === id) || null;
    },
    async updateMember(id, patch) {
      const m = members.find((x) => x.id === id);
      if (!m) throw new Error('member not found');
      Object.assign(m, patch);
      return m;
    },
    async listActiveMembers() {
      return members.filter((m) => m.is_active).map((m) => ({
        id: m.id, allergies: m.allergies, diet_flags: m.diet_flags,
      }));
    },

    /* 菜单 */
    async getMenu(date, meal) {
      return menus.find((m) => m.date === date && m.meal === meal) || null;
    },
    async upsertMenu(input: MenuUpsert) {
      const i = menus.findIndex((m) => m.date === input.date && m.meal === input.meal);
      const row: MenuRow = {
        id: i >= 0 ? menus[i].id : uid('mnu_'),
        ...input,
      };
      if (i >= 0) menus[i] = row; else menus.push(row);
      return row;
    },

    /* 菜品 */
    async getDishes(ids) {
      return dishes.filter((d) => ids.includes(d.id));
    },
    async findDishByName(name) {
      return dishes.find((d) => d.name === name) || null;
    },
    async createDish(input: NewDish) {
      const d: DishRow = {
        id: uid('dsh_'),
        name: input.name,
        status: 'trial',
        source: input.source,
        dish_type: input.dish_type,
        protein_level: 'mid',
        dark_veg: false,
        spice_level: input.spice_level ?? 0,
        taste_tags: input.taste_tags ?? [],
        months: [],
        cost_level: input.cost_level ?? 1,
        work_level: 1,
        prep_minutes: input.prep_minutes ?? 20,
        recipe_note: null,
      };
      dishes.push(d);
      return d;
    },

    /* 统计 */
    async getStats(dishIds) {
      return stats(dishIds);
    },
    async getDishIngredients(dishIds) {
      return links.filter((l) => dishIds.includes(l.dish_id));
    },
    async getIngredients(ids) {
      return ingredients.filter((i) => ids.includes(i.id));
    },
    async findIngredientsByNames(names) {
      return ingredients.filter((i) => names.includes(i.name));
    },

    /* 评分 */
    async listRatings(date, meal) {
      return ratings.filter((r) => r.date === date && r.meal === meal);
    },
    async getRating(id) {
      return ratings.find((r) => r.id === id) || null;
    },
    async upsertRatings(rows: RatingUpsert[]) {
      const out: RatingRow[] = [];
      for (const r of rows) {
        const i = ratings.findIndex(
          (x) => x.date === r.date && x.meal === r.meal
            && x.dish_id === r.dish_id && x.member_id === r.member_id,
        );
        if (i >= 0) {
          ratings[i] = { ...ratings[i], ...r, updated_at: new Date().toISOString() };
          out.push(ratings[i]);
        } else {
          const now = new Date().toISOString();
          const row: RatingRow = { id: uid('rat_'), ...r, created_at: now, updated_at: now };
          ratings.push(row);
          out.push(row);
        }
      }
      return out;
    },
    async updateRating(id, patch) {
      const r = ratings.find((x) => x.id === id);
      if (!r) throw new Error('rating not found');
      Object.assign(r, patch, { updated_at: new Date().toISOString() });
      return r;
    },

    /* 库存 */
    async upsertStock(row) {
      const i = stock.findIndex((s) => s.date === row.date && s.meal_scope === row.meal_scope);
      if (i >= 0) {
        const cur = stock[i];
        stock[i] = {
          ...cur,
          // 与 PostgREST merge-duplicates 语义一致：未传的字段保留原值
          ingredient_ids: row.ingredient_ids ?? cur.ingredient_ids,
          recorded_by: row.recorded_by ?? cur.recorded_by,
          note: row.note !== undefined ? row.note : cur.note,
          leftover_flag: row.leftover_flag !== undefined ? row.leftover_flag : cur.leftover_flag,
        };
        return stock[i];
      }
      const created: StockRow = {
        date: row.date,
        meal_scope: row.meal_scope,
        ingredient_ids: row.ingredient_ids || [],
        recorded_by: row.recorded_by ?? null,
        note: row.note ?? null,
        leftover_flag: row.leftover_flag ?? null,
      };
      stock.push(created);
      return created;
    },
    async patchStock(date, mealScope, patch) {
      const s = stock.find((x) => x.date === date && x.meal_scope === mealScope);
      if (!s) return null;
      Object.assign(s, patch);
      return s;
    },

    /* 提名 */
    async listNominations(week): Promise<NominationWithDish[]> {
      return nominations
        .filter((n) => n.week_no === week)
        .map((n) => {
          const d = dishes.find((x) => x.id === n.dish_id);
          const m = members.find((x) => x.id === n.member_id);
          return { nom: n, dish_name: d?.name ?? null, nickname: m?.nickname ?? '邻居' };
        });
    },
    async findVote(memberId, dishId, week) {
      return nominations.find(
        (n) => n.member_id === memberId && n.dish_id === dishId
          && n.week_no === week && n.type === 'vote',
      ) || null;
    },
    async createNomination(input) {
      const row: NominationRow = {
        id: uid('nom_'),
        status: 'pending',
        created_at: new Date().toISOString(),
        ...input,
      };
      nominations.push(row);
      return row;
    },

    /* 通知 */
    async createNotification(input) {
      const row: NotificationRow = {
        id: uid('ntf_'),
        type: input.type,
        target: input.target || 'card_copy',
        payload: input.payload,
        status: 'generated',
        created_at: new Date().toISOString(),
      };
      notifications.push(row);
      return row;
    },
    async findNotification(type, memo) {
      return notifications
        .filter((n) => n.type === type && (n.payload as any)?.memo === memo)
        .slice(-1)[0] || null;
    },
    async listPendingCards(hours) {
      const since = Date.now() - hours * 3600e3;
      return notifications.filter(
        (n) => n.status === 'generated' && new Date(n.created_at).getTime() >= since,
      );
    },

    /* 配置 */
    async getSetting(key) {
      return settings[key] ?? null;
    },

    /* 审计 / 限速 */
    async logAudit(entry) {
      audits.push(entry);
    },
    async countAttempts(bucket, windowSec) {
      const since = Date.now() - windowSec * 1000;
      return attempts.filter((a) => a.bucket === bucket && !a.ok && a.at >= since).length;
    },
    async recordAttempt(bucket, endpoint, ok) {
      attempts.push({ bucket, endpoint, ok, at: Date.now() });
    },

    /* 测试辅助 */
    _dump() {
      return { members, invites, menus, ratings, stock, nominations, notifications, audits };
    },
    _promote(id, role) {
      const m = members.find((x) => x.id === id);
      if (m) m.role = role;
    },
  };
}
