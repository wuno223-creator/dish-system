# functions/ · Edge Functions

运行时：**Deno**（Supabase Edge Functions 默认），零 npm 依赖，数据库访问走 PostgREST + `fetch`。

## 结构

```
functions/
├── api/
│   ├── index.ts        入口，只有一行 Deno.serve(handleFetch)
│   ├── handler.ts      HTTP 胶水（CORS / 解析 body / IP 哈希），Node 测试也用它
│   └── router.ts       全部路由与业务逻辑（唯一的业务文件）
├── _shared/
│   ├── env.ts          Deno / Node 通用环境变量
│   ├── http.ts         { ok, data, error } 信封、ApiError、CORS
│   ├── auth.ts         自签 JWT（HS256），token 90 天
│   ├── validate.ts     入参校验（错误文案直接给居民看）
│   ├── constants.ts    过敏原 / 口味 / 标签等词表
│   ├── types.ts        数据行类型
│   ├── repo.ts         数据访问接口
│   └── repo-supabase.ts  PostgREST 实现
└── _test/
    ├── repo-memory.ts  内存实现（语义与 Supabase 对齐）
    └── run.ts          端到端测试，跑真 HTTP
```

**为什么是单函数路由**：一个人开发，一次 `deploy` 就上线；鉴权、错误处理、CORS 只写一份；契约路径本来就是 `/api/xxx`。新增接口在 `router.ts` 的 `ROUTES` 加一行即可。

## 本地测试（不需要 Supabase）

```bash
node functions/_test/run.ts
```

覆盖：注册与邀请码、权限（成员 vs 厨房）、发布菜单、今日菜单与个性化提示、过敏原明细的角色隔离、评分幂等与 24h 修改、食材录入、剩菜标记、提名去重、卡片幂等、CORS。

## 部署

```bash
# 1. 登录并关联项目（只需一次）
supabase login
supabase link --project-ref <项目ref>

# 2. 配置密钥（绝不能进 git）
supabase secrets set \
  SUPABASE_URL="https://<ref>.supabase.co" \
  SUPABASE_SERVICE_ROLE_KEY="<service_role key>" \
  AUTH_SECRET="<至少 32 位随机串>" \
  IP_SALT="<随机串>" \
  ALLOWED_ORIGINS="https://你的站点域名" \
  CARD_BASE_URL="https://你的短链域名"

# 3. 部署（必须 --no-verify-jwt）
supabase functions deploy api --no-verify-jwt

# 4. 验证
curl https://<ref>.supabase.co/functions/v1/api/health
```

### 为什么必须 `--no-verify-jwt`

我们用的是自签 token（`_shared/auth.ts`），Supabase 网关不认识，会在函数执行前直接 401。鉴权在函数内部完成，且 `service_role` 只存在于服务端环境变量。

### 上线前检查清单

- [ ] `ALLOWED_ORIGINS` 已设为真实站点域名（留空 = 允许所有来源）
- [ ] `AUTH_SECRET` ≥32 位随机串，且**不在任何前端文件里**
- [ ] `SUPABASE_SERVICE_ROLE_KEY` 没有出现在 git 历史里（`.env.local` 已在 `.gitignore`）
- [ ] 数据库已执行 `db/001_schema.sql` → `002_auth_and_audit.sql` → `003_seed_data.sql`
- [ ] `GET /health` 返回 200
- [ ] `v_dish_stats` 视图已 `revoke`（002 里有，确认 RLS 不被绕过）

## 本地起函数（可选）

```bash
supabase functions serve api --no-verify-jwt --env-file .env.local
# 默认 http://127.0.0.1:54321/functions/v1/api
```
