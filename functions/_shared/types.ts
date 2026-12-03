/* =====================================================================
   _shared/types.ts · 数据行类型（与 db/*.sql 一一对应）
   --------------------------------------------------------------------- */

export interface MemberRow {
  id: string;
  real_name: string;
  nickname: string;
  invite_code_used: string | null;
  device_hash: string | null;
  role: 'member' | 'aunt' | 'admin' | 'committee';
  allergies: string[];
  diet_flags: string[];
  spice_max: number;
  taste_likes: string[];
  taste_dislikes: string[];
  is_active: boolean;
  created_at: string;
}

export interface InviteRow {
  code: string;
  week_no: string;
  created_by: string | null;
  expires_at: string;
  max_uses: number;
  used_count: number;
  is_active: boolean;
}

export interface DishRow {
  id: string;
  name: string;
  status: 'trial' | 'active' | 'paused' | 'paused_pending';
  source: 'seed' | 'member' | 'aunt';
  dish_type: 'meat' | 'veg' | 'soup' | 'staple';
  protein_level: 'high' | 'mid' | 'low';
  dark_veg: boolean;
  spice_level: number;
  taste_tags: string[];
  months: number[];
  cost_level: number;
  work_level: number;
  prep_minutes: number;
  recipe_note: string | null;
}

export interface StatRow {
  dish_id: string;
  name: string;
  status: string;
  sample_size: number | null;
  avg_score: number | null;
  reject_rate: number | null;
  good_cnt: number | null;
  ok_cnt: number | null;
  no_cnt: number | null;
  last_rated_at: string | null;
}

export interface MenuRow {
  id: string;
  date: string;
  meal: 'lunch' | 'dinner';
  dish_ids: string[];
  plan_type: string;
  total_minutes: number;
  published_at: string | null;
  set_by: string | null;
  plan_week: string | null;
  dish_sources: Record<string, string>;
  replaced_count: number;
  has_fallback: boolean;
}

export interface RatingRow {
  id: string;
  date: string;
  meal: 'lunch' | 'dinner';
  dish_id: string;
  member_id: string;
  ate: boolean;
  score: number;
  tags: string[];
  comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface StockRow {
  date: string;
  meal_scope: 'all' | 'lunch' | 'dinner';
  ingredient_ids: string[];
  recorded_by: string | null;
  note: string | null;
  leftover_flag: 'none' | 'normal' | 'much' | null;
}

export interface IngredientRow {
  id: string;
  name: string;
  category: string;
  allergen_cats: string[];
}

export interface NominationRow {
  id: string;
  member_id: string;
  dish_id: string | null;
  type: 'vote' | 'new';
  week_no: string;
  status: string;
  created_at: string;
}

export interface NotificationRow {
  id: string;
  type: string;
  target: string;
  payload: Record<string, unknown>;
  status: string;
  created_at: string;
}
