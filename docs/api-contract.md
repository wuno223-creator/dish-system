# 接口契约 · v1.1（M1 实现版）

> **唯一事实源**。字段变更走「改本文档 → 改前端适配器 → 改实现」三件套。
> 通用约定：`Content-Type: application/json`；响应统一 `{ ok, data, error }`；失败时 `ok=false`、`error` 为中文可展示文案。
> 鉴权：`Authorization: Bearer <token>`，token 由 `POST /auth/register` 签发，服务端自签 HS256，有效期 90 天。
> Base URL：`https://<项目ref>.supabase.co/functions/v1/api`（单函数路由，路径与下表一致）。

## 0. 变更记录

| 版本 | 日期 | 变更 |
|---|---|---|
| v1.0 | 2026-12-03 | 冻结 M1 六个接口 |
| **v1.1** | 2026-12-03 | 实施时对齐：① `POST /menu` 改收菜品对象（阿姨手输场景，按名字解析/建菜）② `POST /stock` 改收食材**名**（原 id 阿姨无法输入）③ `POST /ratings` 明确信封 `{date,meal,items}` ④ 补齐 `members/me`、`nominations`、`leftovers`、`cards/pending`、`PATCH /ratings/:id`、`/health` ⑥ 补 409/429 错误码 |

---

## 1. POST /auth/register

注册（邀请码制）。一个邀请码可多人使用，受 `max_uses` 限制；**一台设备只能注册一个账号**。

```json
// 请求
{
  "invite_code": "COMMUNITY-2026",
  "real_name": "王小明",
  "nickname": "小王03",
  "device_hash": "sha256:...",
  "allergies": ["cilantro", "seafood"],
  "diet_flags": [],
  "spice_max": 2,
  "taste_likes": ["清淡", "家常"],
  "taste_dislikes": ["香辣"]
}
// 响应
{
  "ok": true,
  "data": {
    "member_id": "mbr_x",
    "nickname": "小王03",
    "token": "eyJ...",
    "expires_at": "2027-03-01T00:00:00Z"
  },
  "error": null
}
```

规则：

- `real_name` 必填（2–20 字），**任何读接口不得返回**；仅管理员接口可见并写 `audit_logs`
- `nickname` 1–12 字，全局唯一（大小写不敏感），重复 → 409
- 邀请码过期 / 用尽 / 停用 → 400 `邀请码已失效，请向管理员索取新的`
- 同 `device_hash` 重复注册 → 409
- `allergies` 取值：`seafood|egg|soy|gluten|dairy|nut|cilantro|mushroom`
- `diet_flags` 取值：`veg|no_beef_mutton|no_offal|no_spicy|no_seafood`
- `taste_likes/taste_dislikes` 取值：`清淡|家常|酸甜|香辣|咸鲜|重口|软烂|爽脆`，各 ≤5 项，**两边互斥**（同词以喜欢为准，服务端自动去重）
- 同一 IP 每小时失败 ≥8 次 → 429

## 2. GET /menu/today

查询今日菜单。可选 `?date=2026-12-03&meal=lunch|dinner`，不传则按中国时区当前餐次。

```json
{
  "ok": true,
  "data": {
    "date": "2026-12-03", "meal": "lunch", "weekday": "周四",
    "plan_type": "plan_default", "total_minutes": 87, "cost_level": 2,
    "published_at": "2026-12-03T08:45:00+08:00",
    "dishes": [
      { "id": "dsh_001", "name": "清蒸鲈鱼", "dish_type": "meat", "prep_minutes": 25,
        "spice_level": 0, "taste_tags": ["清淡"],
        "stats": { "avg_score": 1.61, "sample_size": 18, "good": 12, "ok": 5, "no": 1 },
        "risk": [] }
    ],
    "personal_hints": ["你不太爱吃辣"]
  },
  "error": null
}
```

规则：

- 未发布时 `data = null`，前端显示「今天还没发布菜单」
- `stats.avg_score` 为 **0–2 分制**（2 好吃 / 1 还行 / 0 别再做），前端 ×2.5 显示成 5 分制
- 样本 <8 时 `sample_size` 照常返回，前端加「样本不足」徽标，不参与规则判定
- `personal_hints` 只针对当前 token 用户，最多 2 条，不暴露他人偏好
- `risk` 形如 `["含香菜，2 人不吃"]`，**仅 `aunt/admin/committee` 角色返回**，成员恒为 `[]`

## 3. POST /menu

发布菜单（`aunt/admin`）。菜品按名称解析，库里没有的自动创建为 `source=aunt` 的新菜（`status=trial`）。

```json
// 请求
{
  "date": "2026-12-03",
  "meal": "lunch",
  "plan_type": "plan_default",
  "dishes": [
    { "name": "清蒸鲈鱼", "dish_type": "meat", "prep_minutes": 25 },
    { "name": "蒜蓉西兰花", "dish_type": "veg", "prep_minutes": 12 }
  ]
}
// 响应
{
  "ok": true,
  "data": {
    "menu_id": "mnu_x", "date": "2026-12-03", "meal": "lunch",
    "total_minutes": 37, "dish_count": 2,
    "published_at": "2026-12-03T08:45:00Z",
    "card": { "card_id": "ntf_x", "copy_text": "【12月03日午餐】...", "short_url": null, "image_url": null, "status": "generated" }
  },
  "error": null
}
```

规则：1–8 道菜；同名去重；`total_minutes` 由菜品用时求和；发布后**自动生成转发卡片**（幂等，同日同餐只生成一次）。

## 4. POST /stock

录入当日到手食材（`aunt/admin`）。同 `date + meal_scope` **覆盖更新**，未传的字段保留原值。

```json
{
  "date": "2026-12-03",
  "meal_scope": "lunch",
  "ingredient_names": ["鲈鱼", "鸡蛋", "西兰花"],
  "note": "菜心今天很嫩",
  "leftover_flag": "normal"
}
```

规则：≤20 项；任一食材名在 `ingredients` 表里不存在 → 400 并列出缺失名称（**不做静默丢弃**）。

## 5. POST /leftovers

剩菜一键标记（`aunt/admin`）。3 秒操作，是「评分礼貌化」时最客观的信号。

```json
{ "date": "2026-12-03", "meal": "lunch", "level": "none|normal|much" }
```

规则：只改 `leftover_flag`，不得清空当天已录的 `ingredient_ids`。

## 6. POST /ratings

```json
{
  "date": "2026-12-03",
  "meal": "lunch",
  "items": [
    { "dish_id": "dsh_001", "ate": true, "score": 2, "tags": ["太咸"], "comment": "鱼很嫩" }
  ]
}
```

规则：

- 一次 1–10 道；**只评 1 道也能提交**（保参与率）
- 唯一键 `(date, meal, dish_id, member_id)`，重复提交 upsert（幂等）
- `dish_id` 必须在该餐菜单里，否则 400
- `ate=false` 时忽略 `score/tags`，不计入统计
- `comment` ≤50 字，服务端做敏感词过滤
- 兼容旧前端：直接传数组时按「当前餐次」处理

## 7. PATCH /ratings/:id

```json
{ "score": 1, "tags": ["太油"], "comment": "" }
```

规则：只能改自己的；超过 24 小时 → 400 `评价已超过 24 小时，不能再修改`。

## 8. GET /members/me · PATCH /members/me

```json
// GET 响应（不含 real_name）
{
  "id": "mbr_x", "nickname": "小王03", "initial": "小", "role": "member",
  "allergies": ["cilantro"], "diet_flags": [], "spice_max": 2,
  "taste_likes": ["清淡"], "taste_dislikes": ["香辣"]
}
```

`PATCH` 可改：`allergies` / `diet_flags` / `spice_max` / `taste_likes` / `taste_dislikes`（其余字段静默忽略）。

## 9. GET /nominations?week=current

推荐榜。按菜品聚合，**不暴露真实姓名，也不暴露逐人投票明细**。

```json
[
  { "dish": "可乐鸡翅", "votes": 3, "by": "小林", "status": "trial" }
]
```

## 10. POST /nominations/vote

```json
{ "dish_name": "可乐鸡翅" }
// → { "dish": "可乐鸡翅", "votes": 1 }
```

规则：库里没有该菜 → 自动创建为 `source=member` 的 trial 菜；同人同菜同周重复投票 → 409 `你已经投过这道菜了`；每人每周最多 3 道。

## 11. POST /cards/generate

```json
{ "type": "menu_card", "date": "2026-12-03", "meal": "lunch", "force": false }
```

响应同 `POST /menu` 的 `card` 字段。同日同类型重复生成 → 返回已有卡片（幂等），`force=true` 才重建。

M1 输出纯文本卡片（`copy_text`），`image_url` 为 `null`；图片版在 P1 用 satori/Canvas 补。

## 12. GET /cards/pending

返回最近 24 小时 `status=generated` 的卡片，供委员逐条复制。**仅 `aunt/admin/committee`**。

## 13. GET /health

```json
{ "ok": true, "data": { "service": "dish-api", "version": "m1.1", "now": "..." } }
```

部署后第一件事就是打这个接口，确认函数活着、环境变量齐全。

---

## 14. 错误码约定

| 场景 | HTTP | error 文案示例 |
|---|---|---|
| token 缺失 / 无效 / 过期 | 401 | 请重新进入页面 |
| 账号已停用 | 401 | 账号已停用，请联系管理员 |
| 角色不足（成员调厨房接口） | 403 | 需要厨房权限 |
| 幂等冲突（重复投票 / 同设备注册） | 409 | 你已经投过这道菜了 |
| 参数错误 | 400 | 菜名不能为空 |
| 频率限制 | 429 | 尝试次数太多了，请过一会儿再试 |
| 服务异常 | 500 | 服务暂时不可用，请稍后再试 |

> 500 一律不返回堆栈或数据库报错原文，只记服务端日志。

---

M2–M5 待实现：`/api/recommend`（规则引擎，3s 上限）、`/api/plan/weekly/*`（生成/替换/锁定）、`/api/messages`（留言板，P1）。
