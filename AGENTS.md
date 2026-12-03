# AGENTS.md · 给 AI 干活前的硬规则

> 这份文件是给 **WorkBuddy / 任何编码助手** 读的，不是给人看的散文。
> 每次新开会话，先把这份文件读一遍，再动手。

---

## 1. 你在什么项目里

社区共享食堂的菜品库系统。单页前端（无框架、无构建）+ Supabase Edge Functions + Postgres。
用户是普通居民和一位厨房阿姨，手机为主，网络一般。

**先读这两份，再写代码：**

- `docs/api-contract.md` —— 接口字段的唯一真相
- `docs/协作分工.md` —— 谁拥有哪些文件

---

## 2. 领地规则（最重要）

本项目有两个人同时开发，**每个文件都有唯一所有者**（见各文件头部注释）。

- **只修改用户（当前会话的主人）名下的文件**
- 需要改对方的文件 → 停下来，说明原因，让用户去通知对方，**不要直接改**
- 尤其不要碰：`web/index.html`、`00-config.js` 的已有键、`20-shell.js` 的 `App.state` 已有字段、任何已执行过的 `.sql`

判断归属：

| 目录 / 文件 | 所有者 |
|---|---|
| `web/js/10-public.js` `11-rate.js` `13-me.js` | A（成员侧） |
| `web/js/12-board.js` `14-aunt.js` `15-admin.js` | B（运营侧） |
| `web/js/00-config.js` `01-mock.js` `02-api.js` `99-boot.js` | B |
| `web/js/03-util.js` `20-shell.js` `30-actions.js` `web/css/` | A |
| `db/` `functions/` | B |
| `docs/`、界面文案 | A |

---

## 3. 禁止事项（做了就是返工）

1. ❌ 引入框架、打包器、TypeScript、npm 依赖。这是刻意选择的零构建单页，双击就能开。
2. ❌ 在页面文件里直接 `fetch`。所有请求只能走 `App.api.*`。
3. ❌ 在 `web/` 里出现任何 key / token / 数据库密码。
4. ❌ 修改已执行过的 SQL 文件。要改结构，新增 `004_xxx.sql`。
5. ❌ 未经用户确认就改 `docs/api-contract.md` 的字段名或类型。
6. ❌ 把未转义的字符串拼进 `innerHTML`。必须走 `App.util.esc()`。
7. ❌ "顺手重构"不在本次需求范围内的代码。看到问题写在回复里，不要动。
8. ❌ 声称"已完成"却没跑 `node tools/check.mjs`。

---

## 4. 代码风格（两人保持一致，AI 才不会写出第三种风格）

- 纯 ES5 + `async/await`，**不用** `import/export`、不用可选链 `?.`（老安卓 WebView 会崩）
- 每个文件一个 IIFE，挂到 `window.App` 上
- **注释用中文**，写"为什么"，不写"这行在干什么"
- `data-act` 用 kebab-case：`toggle-stock`、`save-me`
- 颜色、圆角一律用 `app.css` 里的 CSS 变量，不写裸色值
- 金额/工时/评分展示统一走 `App.util.fmt()`

---

## 5. 加一个交互（三步，别多别少）

```js
// ① 在 render 里写按钮
'<button data-act="mark-leftover" data-level="much">剩很多</button>'

// ② 在自己模块的 actions 里注册
App.pages.aunt.actions['mark-leftover'] = function (el) { ... };

// ③ 不需要动 30-actions.js —— 它是通用分发器
```

改完跑 `node tools/check.mjs`，它会告诉你有没有按钮没接上。

---

## 6. 加一个接口（三步，顺序不能反）

1. 先改 `docs/api-contract.md`：路径、方法、请求体、响应体、错误码，并升 `API_CONTRACT` 版本
2. 再改 `01-mock.js`：字段必须和契约**逐字一致**
3. 最后在 `02-api.js` 加方法，页面只调用 `App.api.xxx()`

---

## 7. 交付前自检

- [ ] `node tools/check.mjs` 全绿
- [ ] 我改的文件全部在"我名下"
- [ ] 没有新增依赖、没有 `fetch` 出现在页面文件
- [ ] 手机宽度（375px）下按钮不挤、文字不溢出
- [ ] 出错路径有提示（toast 或空态），不是白屏
- [ ] 回复里列出：改了哪些文件、每个文件改了什么、还有什么没做

---

## 8. 说话方式

给用户看的回复：先说结论，再说改了什么，最后说下一步。
不要复述代码，不要列一堆"我将会…"，直接做完给结果。
