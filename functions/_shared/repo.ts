/* =====================================================================
   _shared/repo.ts · 数据访问接口（业务代码只认这个）
   ---------------------------------------------------------------------
   为什么要这层：
     1. 本地测试可以换成内存实现，不需要 Supabase 也能跑通全链路；
     2. 将来换库（Postgres → D1/其他）只改一个文件；
     3. 业务代码里不出现 SQL 与 REST 细节。
   ===================================================================== */

import type {
  DishRow, IngredientRow, InviteRow, MemberRow, MenuRow,
  NominationRow, NotificationRow, RatingRow, StatRow, StockRow,
} from './types.ts';

export interface NewMember {
  real_name: string;
  nickname: string;
  invite_code_used: string;
  device_hash: string;
  allergies: string[];
  diet_flags: string[];
  spice_max: number;
  taste_likes: string[];
  taste_dislikes: string[];
  role?: MemberRow['role'];
}

export interface NewDish {
  name: string;
  dish_type: DishRow['dish_type'];
  source: DishRow['source'];
  spice_level?: number;
  prep_minutes?: number;
  taste_tags?: string[];
  cost_level?: number;
}

export interface MenuUpsert {
  date: string;
  meal: 'lunch' | 'dinner';
  dish_ids: string[];
  plan_type: string;
  total_minutes: number;
  published_at: string | null;
  set_by: string | null;
  dish_sources: Record<string, string>;
  replaced_count: number;
  has_fallback: boolean;
}

export interface RatingUpsert {
  date: string;
  meal: 'lunch' | 'dinner';
  dish_id: string;
  member_id: string;
  ate: boolean;
  score: number;
  tags: string[];
  comment: string | null;
}

export interface NominationWithDish {
  nom: NominationRow;
  dish_name: string | null;
  nickname: string;
}

export interface AuditEntry {
  actor_id: string | null;
  action: string;
  target?: string | null;
  detail?: Record<string, unknown>;
  ip_hash?: string | null;
}

export interface Repo {
  /* 邀请码 */
  getInvite(code: string): Promise<InviteRow | null>;
  /** 原子消耗一次，返回 false 表示已失效/用尽 */
  consumeInvite(code: string): Promise<boolean>;

  /* 成员 */
  findMemberByDevice(deviceHash: string): Promise<MemberRow | null>;
  findMemberByNickname(nickname: string): Promise<MemberRow | null>;
  createMember(input: NewMember): Promise<MemberRow>;
  getMember(id: string): Promise<MemberRow | null>;
  updateMember(id: string, patch: Partial<MemberRow>): Promise<MemberRow>;
  listActiveMembers(): Promise<Array<Pick<MemberRow, 'id' | 'allergies' | 'diet_flags'>>>;

  /* 菜单 */
  getMenu(date: string, meal: 'lunch' | 'dinner'): Promise<MenuRow | null>;
  upsertMenu(input: MenuUpsert): Promise<MenuRow>;

  /* 菜品 */
  getDishes(ids: string[]): Promise<DishRow[]>;
  findDishByName(name: string): Promise<DishRow | null>;
  createDish(input: NewDish): Promise<DishRow>;

  /* 统计与食材 */
  getStats(dishIds: string[]): Promise<StatRow[]>;
  getDishIngredients(dishIds: string[]): Promise<Array<{ dish_id: string; ingredient_id: string }>>;
  getIngredients(ids: string[]): Promise<IngredientRow[]>;
  /** 阿姨录入时用的是食材名，不是 id */
  findIngredientsByNames(names: string[]): Promise<IngredientRow[]>;

  /* 评分 */
  listRatings(date: string, meal: 'lunch' | 'dinner'): Promise<RatingRow[]>;
  getRating(id: string): Promise<RatingRow | null>;
  upsertRatings(rows: RatingUpsert[]): Promise<RatingRow[]>;
  updateRating(id: string, patch: Partial<RatingRow>): Promise<RatingRow>;

  /* 食材库存 / 剩菜 */
  upsertStock(row: Omit<StockRow, 'ingredient_ids'> & { ingredient_ids?: string[] }): Promise<StockRow>;
  /** 只改某一天的某个字段（剩菜标记用，不能把已录的食材清空） */
  patchStock(
    date: string,
    mealScope: 'all' | 'lunch' | 'dinner',
    patch: Partial<StockRow>,
  ): Promise<StockRow | null>;

  /* 提名 */
  listNominations(week: string): Promise<NominationWithDish[]>;
  findVote(memberId: string, dishId: string, week: string): Promise<NominationRow | null>;
  createNomination(input: {
    member_id: string; dish_id: string | null; type: 'vote' | 'new'; week_no: string;
  }): Promise<NominationRow>;

  /* 通知卡片 */
  createNotification(input: {
    type: string; target?: string; payload: Record<string, unknown>;
  }): Promise<NotificationRow>;
  findNotification(type: string, memo: string): Promise<NotificationRow | null>;
  listPendingCards(hours: number): Promise<NotificationRow[]>;

  /* 配置 */
  getSetting(key: string): Promise<unknown>;

  /* 审计与限速 */
  logAudit(entry: AuditEntry): Promise<void>;
  countAttempts(bucket: string, windowSec: number): Promise<number>;
  recordAttempt(bucket: string, endpoint: string, ok: boolean): Promise<void>;
}
