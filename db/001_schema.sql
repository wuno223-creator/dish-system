-- =============================================================
-- 社区菜品库与菜单推荐系统 · 数据库结构 v1.3
-- 目标库：Supabase Postgres（也可跑在任意 PG 14+）
-- 执行方式：Supabase SQL Editor 全量粘贴执行，或在本地 psql -f 执行
--
-- 安全模型（对应文档 §10）：
--   前端不直连数据库，所有读写走 Edge Functions（持有 service_role）。
--   因此所有表开启 RLS 且**不创建任何 anon/authenticated 策略**，
--   默认即为拒绝访问；service_role 自动绕过 RLS。
-- =============================================================

create extension if not exists pgcrypto;

-- ---------- 成员 ----------
create table if not exists members (
  id               text primary key default ('mbr_' || encode(gen_random_bytes(8), 'hex')),
  real_name        text not null,
  nickname         text not null,
  invite_code_used text,
  device_hash      text,
  role             text not null default 'member'
                   check (role in ('member', 'aunt', 'admin', 'committee')),
  allergies        text[] not null default '{}',   -- seafood/egg/soy/gluten/dairy/nut/cilantro/mushroom
  diet_flags       text[] not null default '{}',   -- veg/no_beef_mutton/no_offal/no_spicy/no_seafood
  spice_max        int  not null default 3 check (spice_max between 0 and 3),
  taste_likes      text[] not null default '{}',   -- v1.3 口味偏好（软加权）
  taste_dislikes   text[] not null default '{}',
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);

comment on column members.real_name is '真实姓名，仅管理员可见，任何对外接口不得返回';
comment on column members.taste_likes is '口味偏好，仅软加权，不参与硬过滤';

-- ---------- 邀请码 ----------
create table if not exists invite_codes (
  code       text primary key,
  week_no    text not null,                 -- 2026-W49
  created_by text references members(id),
  expires_at timestamptz not null,
  max_uses   int not null default 50,
  used_count int not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- 食材 ----------
create table if not exists ingredients (
  id            text primary key,           -- ing_ 前缀
  name          text not null unique,
  category      text not null
                check (category in ('蔬菜', '肉类', '水产', '蛋豆', '主食', '辅料')),
  allergen_cats text[] not null default '{}',
  season_months int[]  not null default '{}',  -- 空 = 全年
  price_level   int not null default 1 check (price_level between 1 and 3),
  unit          text not null default '斤',
  is_active     boolean not null default true
);

-- ---------- 菜品 ----------
create table if not exists dishes (
  id            text primary key,           -- dsh_ 前缀
  name          text not null unique,
  status        text not null default 'trial'
                check (status in ('trial', 'active', 'paused', 'paused_pending')),
  source        text not null default 'seed'
                check (source in ('seed', 'member', 'aunt')),
  dish_type     text not null check (dish_type in ('meat', 'veg', 'soup', 'staple')),
  protein_level text not null default 'mid' check (protein_level in ('high', 'mid', 'low')),
  dark_veg      boolean not null default false,
  spice_level   int not null default 0 check (spice_level between 0 and 3),
  taste_tags    text[] not null default '{}',
  months        int[]  not null default '{}',
  cost_level    int not null default 1 check (cost_level between 1 and 3),
  work_level    int not null default 1 check (work_level between 1 and 3),
  prep_minutes  int not null default 20,
  recipe_note   text,
  created_at    timestamptz not null default now()
);

create index if not exists idx_dishes_status on dishes (status);
create index if not exists idx_dishes_type on dishes (dish_type);

-- ---------- 菜品主料 ----------
create table if not exists dish_ingredients (
  dish_id       text not null references dishes(id) on delete cascade,
  ingredient_id text not null references ingredients(id),
  is_main       boolean not null default true,
  qty_note      text,
  primary key (dish_id, ingredient_id)
);

create index if not exists idx_dish_ing_ing on dish_ingredients (ingredient_id);

-- ---------- 提名 ----------
create table if not exists nominations (
  id            text primary key default ('nom_' || encode(gen_random_bytes(6), 'hex')),
  member_id     text not null references members(id),
  dish_id       text references dishes(id),
  type          text not null check (type in ('vote', 'new')),
  week_no       text not null,
  status        text not null default 'pending'
                check (status in ('pending', 'accepted', 'rejected', 'merged')),
  reject_reason text check (reject_reason in
                ('out_of_scope', 'over_budget', 'out_of_season', 'duplicate')),
  created_at    timestamptz not null default now()
);

-- 一人一周一菜一票
create unique index if not exists uq_nomination_vote
  on nominations (member_id, dish_id, week_no) where type = 'vote';

create index if not exists idx_nominations_week on nominations (week_no, status);

-- ---------- 每日到手食材 ----------
create table if not exists daily_stock (
  date           date not null,
  meal_scope     text not null default 'all' check (meal_scope in ('all', 'lunch', 'dinner')),
  ingredient_ids text[] not null default '{}',
  recorded_by    text references members(id),
  note           text,
  leftover_flag  text check (leftover_flag in ('none', 'normal', 'much')),
  created_at     timestamptz not null default now(),
  primary key (date, meal_scope)
);

-- ---------- 日菜单 ----------
create table if not exists menus (
  id             text primary key default ('mnu_' || encode(gen_random_bytes(8), 'hex')),
  date           date not null,
  meal           text not null check (meal in ('lunch', 'dinner')),
  dish_ids       text[] not null,
  plan_type      text not null default 'custom'
                 check (plan_type in ('plan_default', 'budget', 'nutrition', 'popular', 'custom')),
  total_minutes  int not null default 0,
  published_at   timestamptz,
  set_by         text references members(id),
  plan_week      text,
  dish_sources   jsonb not null default '{}'::jsonb,  -- {dish_id: plan|replace|aunt|fallback}
  replaced_count int not null default 0,
  has_fallback   boolean not null default false,
  created_at     timestamptz not null default now(),
  unique (date, meal)
);

-- ---------- 周计划 ----------
create table if not exists weekly_plans (
  week_no          text primary key,        -- 2026-W49
  status           text not null default 'draft'
                   check (status in ('draft', 'published', 'locked')),
  slots            jsonb not null default '[]'::jsonb,
  generated_by     text not null default 'rules'
                   check (generated_by in ('rules', 'ai', 'manual')),
  weight_snapshot  jsonb not null default '{}'::jsonb,
  shopping_hint    jsonb not null default '{}'::jsonb,
  edited_count     int not null default 0,
  avg_work_per_day int,
  published_at     timestamptz,
  locked_at        timestamptz,
  created_at       timestamptz not null default now()
);

-- ---------- 评分 ----------
create table if not exists ratings (
  id         text primary key default ('rat_' || encode(gen_random_bytes(8), 'hex')),
  date       date not null,
  meal       text not null check (meal in ('lunch', 'dinner')),
  dish_id    text not null references dishes(id),
  member_id  text not null references members(id),
  ate        boolean not null default true,
  score      int not null default 1 check (score between 0 and 2),  -- 2 好吃 / 1 还行 / 0 别再做
  tags       text[] not null default '{}',
  comment    text check (char_length(comment) <= 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (date, meal, dish_id, member_id)
);

create index if not exists idx_ratings_dish on ratings (dish_id, date);
create index if not exists idx_ratings_date on ratings (date, meal);

-- ---------- 留言板（v1.3，P1） ----------
create table if not exists messages (
  id         text primary key default ('msg_' || encode(gen_random_bytes(8), 'hex')),
  dish_id    text not null references dishes(id) on delete cascade,
  member_id  text not null references members(id),
  content    text not null check (char_length(content) between 1 and 50),
  status     text not null default 'visible'
             check (status in ('visible', 'hidden', 'deleted')),
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_dish on messages (dish_id, created_at desc);

-- ---------- 通知/卡片记录 ----------
create table if not exists notifications (
  id         text primary key default ('ntf_' || encode(gen_random_bytes(8), 'hex')),
  type       text not null check (type in
             ('menu_card', 'rate_reminder', 'weekly_preview', 'weekly_locked',
              'nominate_report', 'veto_digest')),
  target     text not null default 'card_copy',
  payload    jsonb not null default '{}'::jsonb,
  status     text not null default 'generated'
             check (status in ('generated', 'copied', 'degraded')),
  created_at timestamptz not null default now()
);

-- ---------- 配置 ----------
create table if not exists settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

insert into settings (key, value) values
  ('min_sample',              '8'::jsonb),
  ('reject_threshold',        '0.30'::jsonb),
  ('cooldown_days',           '7'::jsonb),
  ('max_work_minutes',        '100'::jsonb),
  ('max_cost_level',          '2'::jsonb),
  ('weekly_new_dish_limit',   '3'::jsonb),
  ('weekly_replace_limit',    '2'::jsonb),
  ('weekly_day_work_limit',   '160'::jsonb),
  ('weekly_veto_threshold',   '0.30'::jsonb),
  ('weekly_min_aunt_dish',    '1'::jsonb),
  ('plan_default_hit_min',    '4'::jsonb),
  ('nutrition_dark_veg_min',  '2'::jsonb),
  ('solve_timeout_ms',        '3000'::jsonb),
  ('msg_board_enabled',       'false'::jsonb),
  ('msg_daily_limit',         '3'::jsonb),
  ('msg_retention_days',      '7'::jsonb)
on conflict (key) do nothing;

-- ---------- 派生视图：菜品统计 ----------
create or replace view v_dish_stats as
select
  d.id                                                   as dish_id,
  d.name,
  d.status,
  count(r.id) filter (where r.ate)                        as sample_size,
  round(avg(r.score) filter (where r.ate), 2)             as avg_score,
  round(
    count(*) filter (where r.ate and r.score = 0)::numeric
    / nullif(count(*) filter (where r.ate), 0), 3
  )                                                       as reject_rate,
  count(*) filter (where r.ate and r.score = 2)           as good_cnt,
  count(*) filter (where r.ate and r.score = 1)           as ok_cnt,
  count(*) filter (where r.ate and r.score = 0)           as no_cnt,
  max(r.date)                                             as last_rated_at
from dishes d
left join ratings r on r.dish_id = d.id
group by d.id, d.name, d.status;

-- ---------- updated_at 触发器 ----------
create or replace function touch_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_ratings_touch on ratings;
create trigger trg_ratings_touch
  before update on ratings
  for each row execute function touch_updated_at();

-- ---------- RLS：全部启用，前端无直连权限 ----------
alter table members         enable row level security;
alter table invite_codes    enable row level security;
alter table ingredients     enable row level security;
alter table dishes          enable row level security;
alter table dish_ingredients enable row level security;
alter table nominations     enable row level security;
alter table daily_stock     enable row level security;
alter table menus           enable row level security;
alter table weekly_plans    enable row level security;
alter table ratings         enable row level security;
alter table messages        enable row level security;
alter table notifications   enable row level security;
alter table settings        enable row level security;

-- 刻意不创建任何策略：anon / authenticated 一律拒绝；Edge Functions 用 service_role 访问。
