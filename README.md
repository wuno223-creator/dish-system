# 社区菜品库与菜单推荐系统

30 人社区食堂的「周计划 + 日执行」菜单系统。开发依据：仓库根目录 `社区菜品库系统-开发文档-v1.3.md`（定稿）。
开发模式：**单人代码**（代码由一人独写，合作者负责内容、运营与验收），见 `docs/协作分工.md`；给 AI 的硬规则见 `AGENTS.md`。

当前进度：**M1 完成** —— 前端三页面可点、后端 13 个接口可跑、数据库结构与种子数据就绪、端到端测试 53 项通过。

## 仓库

- 地址：`https://github.com/wuno223-creator/dish-system.git`（**私有库**，合作者需被添加为 collaborator 才能 clone）
- 合作者首次 clone：`git clone https://github.com/wuno223-creator/dish-system.git`
- 基线标签：`m1.1`（单人模式切换）、`m1.2`（注册向导）；出问题可 `git diff m1.2` 对照。

## 目录

```
dish-system/
├─ web/
│  ├─ index.html            壳：只放挂载点与 script 清单（不常改）
│  ├─ css/app.css           全部样式
│  └─ js/                   按"一个页面一个文件"切分
│     ├─ 00-config.js       开关 / 契约版本 / 动作注册表
│     ├─ 01-mock.js         演示数据（字段 = 后端返回）
│     ├─ 02-api.js          前端唯一数据出口 + snake_case→camelCase 适配
│     ├─ 03-util.js         esc / toast / 复制 / 卡片文案
│     ├─ 05-onboard.js      注册向导（邀请码/实名/忌口/口味，三步 40 秒）
│     ├─ 10-public.js       公共展示页 #/
│     ├─ 11-rate.js         评分弹层
│     ├─ 12-board.js        推荐榜 + 留言板
│     ├─ 13-me.js           个人页 #/me
│     ├─ 14-aunt.js         厨房工作台 #/aunt
│     ├─ 15-admin.js        管理端 #/admin
│     ├─ 20-shell.js        状态 / 路由 / tabbar
│     ├─ 30-actions.js      动作分发器（几乎不用改）
│     └─ 99-boot.js         启动与兜底
├─ functions/
│  ├─ api/
│  │  ├─ index.ts           入口（Deno.serve）
│  │  ├─ handler.ts         HTTP 胶水（CORS / body / IP 哈希）
│  │  └─ router.ts          全部路由与业务逻辑
│  ├─ _shared/              env / http / auth / validate / repo
│  └─ _test/                内存仓库 + 端到端测试（node 直接跑）
├─ db/
│  ├─ 001_schema.sql        表结构、视图、触发器、RLS
│  ├─ 002_auth_and_audit.sql 审计、限速、唯一约束、视图权限收口
│  ├─ 003_seed_data.sql     种子数据（由 CSV 自动生成）
│  └─ seed/                 ingredients.csv / dishes.csv / build_seed_sql.py
├─ tools/
│  ├─ check.mjs             前端提交门禁（5 项）
│  └─ serve.mjs             零依赖本地静态服务
├─ docs/
│  ├─ api-contract.md       接口契约（唯一事实源，v1.1）
│  └─ 协作分工.md           开发与验收分工
└─ AGENTS.md                给 AI 的硬规则（每次开新会话先读）
```

## 本地预览（零依赖）

```bash
node tools/serve.mjs          # 默认 5173
# 打开 http://127.0.0.1:5173/web/
```

也可以直接双击 `web/index.html`（刻意不用 ES Module，`file://` 也能跑）。

演示路径：
- 首页：今日菜单 → 打分 → 推荐榜 → 留言板（未开放态）
- 注册向导预览：`http://127.0.0.1:5173/web/index.html?onboard=1`（不需要后端，只看界面）
- 右上角头像：个人页（忌口 / 口味偏好，保存在 localStorage）
- 底部「厨房」：口令 `123456` → 常用篮 → 生成默认方案 → 一键发布 → 复制转发文案 → 标记剩菜

## 提交前必跑（两道门禁）

```bash
node tools/check.mjs            # 前端：语法 / 清单 / 交互闭环 / 页面渲染 / 启动链路
node functions/_test/run.ts     # 后端：53 项端到端接口测试（真 HTTP，不需要 Supabase）
```

不绿不要提交。一条命令走完"验 → 提交 → 打标"：

```bash
node tools/check.mjs && node functions/_test/run.ts && \
git add -A && git commit -m "feat: 阿姨端剩菜标记" && git tag m1.2
```

tag 是单人开发的安全网——AI 改坏了、又说不清改哪了，直接回上一个能跑的版本。

## 部署到线上（6 步）

### 1. 建库

Supabase 新建项目 → SQL Editor 里**按顺序**执行：

```
db/001_schema.sql
db/002_auth_and_audit.sql
db/003_seed_data.sql
```

跑完校验三条：`select count(*) from ingredients;`（90）、`dishes`（42）、`dish_ingredients`（89）。

### 2. 部署函数

```bash
supabase login
supabase link --project-ref <项目ref>
supabase functions deploy api --no-verify-jwt
```

> `--no-verify-jwt` 不能省：token 是自签的，Supabase 网关不认识会直接 401。鉴权在函数内部完成。

### 3. 配密钥

```bash
supabase secrets set \
  SUPABASE_URL="https://<ref>.supabase.co" \
  SUPABASE_SERVICE_ROLE_KEY="<service_role>" \
  AUTH_SECRET="<32 位以上随机串>" \
  IP_SALT="<随机串>" \
  ALLOWED_ORIGINS="https://你的站点域名"
```

### 4. 验证

```bash
curl https://<ref>.supabase.co/functions/v1/api/health
# {"ok":true,"data":{"service":"dish-api","version":"m1.1",...}}
```

### 5. 前端切到真接口

改 `web/js/00-config.js` 两行：

```js
App.config.USE_MOCK = false;
App.config.API_BASE = 'https://<ref>.supabase.co/functions/v1/api';
```

### 6. 注册邀请码

种子数据自带 `COMMUNITY-2026`（90 天 / 50 人）。上线前换正式码：

```sql
insert into invite_codes (code, week_no, expires_at, max_uses)
values ('SHQ-2026-W50', week_no(), now() + interval '7 days', 30);
```

> 前端不直连数据库、不持 service key；所有表开启 RLS 且无 anon 策略。
> 页面层不写 `fetch`，一律走 `App.api.*` —— 换后端只动一个文件。

## 种子数据维护

改 CSV 后重新生成 SQL（不要手改 `003_seed_data.sql`）：

```bash
cd db/seed && python build_seed_sql.py
```

脚本会校验主料名称是否都能在食材表里匹配，未匹配会打印 `!! 未匹配的食材`。

## 已约定的事项

- 接口统一返回 `{ ok, data, error }`，字段以 `docs/api-contract.md` 为准
- 时间戳一律服务端生成；评分 24 小时内可改（PATCH）
- 菜品状态：`trial / active / paused / paused_pending`（停做需管理员确认）
- `settings` 里的阈值改配置即可，不改代码
- 新增交互只在自己文件的 `actions` 里注册，**不改** `30-actions.js`
- 过敏原人数明细只对 `aunt/admin/committee` 返回，成员端恒为空

## 尚未实现（按里程碑）

- M2：12:35 提醒、忌口/口味真正影响推荐结果（接口已就绪）
- M3：推荐引擎（规则版）、阿姨端接真接口
- M4：周计划生成、自动锁定、周报
- M5：留言板
