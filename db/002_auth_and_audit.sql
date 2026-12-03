-- =============================================================
-- 002_auth_and_audit.sql · v1.3 实施补丁
-- 在 001_schema.sql 之后执行，可重复执行
--
-- 解决 001 遗留的五个问题：
--   1. 契约提到 audit_logs，但 001 没有建这张表
--   2. 邀请码 used_count 并发下会超发（需要原子函数）
--   3. 昵称、设备指纹没有唯一约束，可重复注册
--   4. 登录/注册爆破没有限速表
--   5. v_dish_stats 视图默认以 owner 权限执行，会绕过 RLS 被 anon 直接读
-- =============================================================

-- ---------- 1. 审计日志（真实姓名查阅必须留痕） ----------
create table if not exists audit_logs (
  id         bigserial primary key,
  actor_id   text references members(id),
  action     text not null,                 -- member.list / member.reveal_name / dish.merge ...
  target     text,                          -- 被操作对象 id
  detail     jsonb not null default '{}'::jsonb,
  ip_hash    text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_created on audit_logs (created_at desc);
create index if not exists idx_audit_action  on audit_logs (action, created_at desc);

-- ---------- 2. 限速表 ----------
create table if not exists auth_attempts (
  id         bigserial primary key,
  bucket     text not null,                 -- sha256(ip + endpoint)，不存原始 IP
  endpoint   text not null,
  ok         boolean not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_attempts_bucket on auth_attempts (bucket, created_at desc);

-- 限速表只保留 24 小时，避免无限增长（由 cron 或手动清理）
create or replace function prune_auth_attempts() returns void as $$
begin
  delete from auth_attempts where created_at < now() - interval '24 hours';
end;
$$ language plpgsql security definer;

-- ---------- 3. 唯一约束 ----------
-- 昵称对外可见，必须唯一（大小写不敏感），否则无法在留言板/推荐榜上指认
create unique index if not exists uq_members_nickname
  on members (lower(nickname)) where is_active;

-- 一台设备只能注册一个账号（device_hash 由前端生成，见文档 F9）
create unique index if not exists uq_members_device
  on members (device_hash) where device_hash is not null;

-- ---------- 4. 邀请码原子消耗 ----------
-- 先 update 再判断：并发下靠行锁串行化，不会超发
create or replace function consume_invite(p_code text) returns boolean as $$
declare
  v_ok boolean;
begin
  update invite_codes
     set used_count = used_count + 1
   where code = p_code
     and is_active
     and expires_at > now()
     and used_count < max_uses
  returning true into v_ok;

  return coalesce(v_ok, false);
end;
$$ language plpgsql security definer;

-- ---------- 5. 视图权限收口 ----------
-- 关键：Postgres 视图默认按 owner 权限执行，会绕过底层表的 RLS，
-- 导致 anon key 能通过 /rest/v1/v_dish_stats 读到全量评分统计。
alter view v_dish_stats set (security_invoker = on);
revoke all on v_dish_stats from anon, authenticated;

-- ---------- 6. 查询索引 ----------
create index if not exists idx_menus_date_meal on menus (date, meal);
create index if not exists idx_invites_valid    on invite_codes (is_active, expires_at);
create index if not exists idx_members_active   on members (is_active);

-- ---------- 7. 便捷函数：取本周编号（周一开始） ----------
create or replace function week_no(d date default current_date) returns text as $$
  select to_char(d, 'IYYY-"W"IW');
$$ language sql immutable;

-- ---------- 8. 校验 ----------
do $$
declare
  n_members int;
  n_dishes  int;
begin
  select count(*) into n_members from members;
  select count(*) into n_dishes  from dishes;
  raise notice '成员 % 人 / 菜品 % 道（空库属正常，说明 003_seed_data.sql 还没跑）', n_members, n_dishes;
end $$;
