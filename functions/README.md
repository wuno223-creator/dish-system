# Edge Functions（M1 起逐步实现）

## 约定

- 运行时：Deno（Supabase Edge Functions 默认）
- 入口：每个目录一个函数，`index.ts` 导出 `Deno.serve`
- 环境变量（仅服务端）：
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`（**绝不进前端、绝不进 git**）
  - `CARD_BASE_URL`（卡片短链域名）
- 所有函数统一返回 `{ ok, data, error }`，CORS 只允许线上域名与本地调试端口

## 计划清单

| 函数 | 里程碑 | 说明 |
|---|---|---|
| `auth-register` | M1 | 邀请码校验 + 建成员 + 签 token |
| `menu-today` | M1 | 今日菜单 + 聚合统计 + 个性化提示 |
| `cards-generate` | M1 | 转发卡片（图 + 短链 + 文案） |
| `stock` | M1 | 食材录入（覆盖语义） |
| `ratings` | M2 | 评分 upsert / 24h PATCH |
| `nominations` | M2 | 提名与限额 |
| `recommend` | M3 | 规则引擎出方案（3s 上限） |
| `plan-weekly` | M4 | 生成 / 替换 / 锁定 |
| `cron-reminders` | M2 | 12:35 提醒卡片、周日锁定 |
| `messages` | M5 | 留言板（P1） |

## 共用模块建议

```
functions/_shared/
├─ cors.ts        统一 CORS
├─ respond.ts     ok() / fail()
├─ auth.ts        token 校验、角色判断
├─ db.ts          service client
└─ settings.ts    读 settings 表（带 60s 缓存）
```

## 本地调试

```bash
supabase functions serve menu-today --env-file .env.local
```

`.env.local` 已在 `.gitignore` 中，禁止提交。
