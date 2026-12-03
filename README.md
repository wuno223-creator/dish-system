# 社区菜品库与菜单推荐系统

30 人社区食堂的「周计划 + 日执行」菜单系统。开发依据：仓库根目录 `社区菜品库系统-开发文档-v1.3.md`（定稿）。

当前进度：**M1 骨架**（前端三页面可点、Mock 数据；数据库结构与种子数据就绪）。
开发模式：**单人代码**（代码由一人独写，合作者负责内容、运营与验收），见 `docs/协作分工.md`；给 AI 的硬规则见 `AGENTS.md`。

## 目录

```
dish-system/
├─ web/
│  ├─ index.html            壳：只放挂载点与 script 清单（B 所有，不常改）
│  ├─ css/app.css           全部样式（A）
│  └─ js/                   按"一个页面一个文件"切分，详见 docs/协作分工.md
│     ├─ 00-config.js       开关 / 契约版本 / 动作注册表
│     ├─ 01-mock.js         演示数据（字段 = 后端返回）
│     ├─ 02-api.js          前端唯一数据出口
│     ├─ 03-util.js         esc / toast / 复制 / 卡片文案
│     ├─ 10-public.js       公共展示页 #/
│     ├─ 11-rate.js         评分弹层
│     ├─ 12-board.js        推荐榜 + 留言板
│     ├─ 13-me.js           个人页 #/me
│     ├─ 14-aunt.js         厨房工作台 #/aunt
│     ├─ 15-admin.js        管理端 #/admin
│     ├─ 20-shell.js        状态 / 路由 / tabbar
│     ├─ 30-actions.js      动作分发器（几乎不用改）
│     └─ 99-boot.js         启动与兜底
├─ tools/
│  ├─ check.mjs             提交门禁：语法 / 清单 / 交互闭环 / 页面渲染 / 启动链路
│  └─ serve.mjs             零依赖本地静态服务
├─ db/
│  ├─ 001_schema.sql        表结构、视图、触发器、RLS
│  ├─ 003_seed_data.sql     种子数据（由 CSV 自动生成，可直接执行）
│  └─ seed/                 ingredients.csv / dishes.csv / build_seed_sql.py
├─ functions/               Edge Functions（M1 起逐步填充）
├─ docs/
│  ├─ api-contract.md       接口契约（唯一真相）
│  └─ 协作分工.md           开发与验收分工（单人代码模式）
└─ AGENTS.md                给 AI 的硬规则（每次开新会话先读）
```

## 本地预览（零依赖）

```bash
node tools/serve.mjs          # 默认 5173
# 打开 http://127.0.0.1:5173/web/
```

也可以直接双击 `web/index.html`（本项目刻意不用 ES Module，file:// 也能跑）。

演示路径：
- 首页：今日菜单 → 打分 → 推荐榜 → 留言板（未开放态）
- 右上角头像：个人页（忌口 / 口味偏好，保存在 localStorage）
- 底部「厨房」：口令 `123456` → 常用篮 → 生成默认方案 → 一键发布 → 复制转发文案 → 标记剩菜

## 提交前必跑

```bash
node tools/check.mjs
```

它会做五件事：语法检查、`index.html` 脚本清单与磁盘比对、**每个 `data-act` 是否都有处理函数**、四个页面模块是否都能渲染出内容、以及模拟真实启动链路确认首页不是白屏。不绿不要提交。

单人模式下建议一条命令走完"验 → 提交 → 打标"：

```bash
node tools/check.mjs && git add -A && git commit -m "feat: 阿姨端剩菜标记" && git tag m1.2
```

tag 是单人开发的安全网——AI 改坏了、又说不清改哪了，直接回上一个能跑的版本。

## 接后端（5 步）

1. 建 Supabase 项目，SQL Editor 依次执行 `db/001_schema.sql`、`db/003_seed_data.sql`
2. 部署 `functions/` 下的 Edge Functions（`SUPABASE_SERVICE_ROLE_KEY` 只放服务端环境变量）
3. 改 `web/js/00-config.js`：

```js
App.config.USE_MOCK = false;
App.config.API_BASE = 'https://<project>.supabase.co/functions/v1';
```

4. 注册邀请码：种子数据已带一个 `COMMUNITY-2026`（90 天有效），上线前换成正式码
5. 用手机在微信内置浏览器打开，验证首屏与评分流程

> 前端不直连数据库、不持 service key；所有表开启 RLS 且无 anon 策略（见 `001_schema.sql` 末尾）。
> 页面层不写 `fetch`，一律走 `App.api.*` —— 换后端只动一个文件。

## 种子数据维护

改 CSV 后重新生成 SQL（不要手改 `003_seed_data.sql`）：

```bash
cd db/seed
python build_seed_sql.py
```

脚本会校验主料名称是否都能在食材表里匹配，未匹配会打印 `!! 未匹配的食材`。

## 已约定的事项

- 接口统一返回 `{ ok, data, error }`，路径见文档 §7
- 时间戳一律服务端生成；评分 24 小时内可改（PATCH）
- 菜品状态：`trial / active / paused / paused_pending`（停做需管理员确认）
- `settings` 里的阈值改配置即可，不改代码
- 新增交互只在自己文件的 `actions` 里注册，**不改** `30-actions.js`

## 尚未实现（按里程碑）

- M1：注册/登录、真实菜单接口、卡片生成
- M2：评分/提名接口、忌口与口味偏好落库、12:35 提醒
- M3：推荐引擎（规则版）、阿姨端真实交互
- M4：周计划生成、自动锁定、周报
- M5：留言板
