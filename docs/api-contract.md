# 接口契约（M1 冻结版）

> 唯一事实源。字段变更走「改本文档 → 改前端 mock → 改实现」三件套，提前一天确认。
> 通用约定：`Content-Type: application/json`；响应统一 `{ ok, data, error }`；错误时 `ok=false`、`error` 为中文可展示文案。
> 鉴权：`Authorization: Bearer <token>`，由 Edge Function 校验；前端不持 service key。

## 1. POST /api/auth/register

注册（邀请码制）。一个邀请码可多人使用，受 `max_uses` 限制。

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
{ "ok": true, "data": { "member_id": "mbr_x", "nickname": "小王03", "token": "eyJ...", "expires_at": "2027-03-01T00:00:00Z" }, "error": null }
```

规则：
- `real_name` 必填，**任何读接口不得返回**，仅 `GET /api/members`（管理员）可见并写 `audit_logs`
- 邀请码过期/用尽 → `ok=false, error="邀请码已失效，请向管理员索取新的"`
- 同 `device_hash` 重复注册 → 拒绝，提示联系管理员
- `allergies` 取值：`seafood|egg|soy|gluten|dairy|nut|cilantro|mushroom`
- `taste_*` 仅软加权，不参与硬过滤

## 2. GET /api/menu/today

```json
{
  "ok": true,
  "data": {
    "date": "2026-12-03", "meal": "lunch", "weekday": "周四",
    "plan_type": "plan_default", "total_minutes": 95, "cost_level": 2,
    "published_at": "2026-12-03T08:45:00+08:00",
    "dishes": [
      { "id": "dsh_012", "name": "清蒸鲈鱼", "dish_type": "meat", "prep_minutes": 25,
        "spice_level": 0, "taste_tags": ["清淡"],
        "stats": { "avg_score": 4.6, "sample_size": 18, "good": 12, "ok": 5, "no": 1 },
        "risk": [] }
    ],
    "personal_hints": ["你不太爱吃辣"]
  },
  "error": null
}
```

规则：
- 未发布时返回 `data=null`，前端显示"今天还没发布菜单"
- `stats` 样本 <8 时 `sample_size` 照常返回，前端加"样本不足"徽标，不参与规则判定
- `personal_hints` 只针对当前 token 用户，不暴露他人偏好
- `risk` 形如 `["含香菜，3 人不吃"]`，仅管理员/阿姨端返回人数明细

## 3. POST /api/cards/generate

生成转发卡片（图 + 短链 + 文案）。发布菜单后自动调用；也可手动重生成。

```json
// 请求
{ "type": "menu_card", "date": "2026-12-03", "meal": "lunch" }
// 响应
{
  "ok": true,
  "data": {
    "card_id": "ntf_abc",
    "image_url": "https://.../card/ntf_abc.png",
    "short_url": "https://s.example.com/m/abc",
    "copy_text": "【今日午餐】清蒸鲈鱼、蒜苗回锅肉、蒜蓉西兰花、醋溜土豆丝、紫菜蛋花汤\n95 分钟 · 4 菜 1 汤\n打分/看菜单：https://s.example.com/m/abc",
    "status": "generated"
  },
  "error": null
}
```

规则：`type ∈ menu_card|rate_reminder|weekly_preview|weekly_locked|nominate_report`；同一天同类型重复生成 → 返回已有卡片（幂等），除非带 `"force": true`。

## 4. GET /api/cards/pending

待转发清单。返回最近 24 小时生成、`status=generated` 的卡片，供委员逐条复制。

## 5. POST /api/stock

```json
{ "date": "2026-12-03", "meal_scope": "all", "ingredient_ids": ["ing_002", "ing_019"],
  "leftover_flag": "normal", "note": "菜心今天很嫩" }
```

规则：同 `date + meal_scope` **覆盖更新**（不是追加）；`leftover_flag` 可为空；`ingredient_ids` ≤ 20 项。

## 6. POST /api/ratings

```json
{ "date": "2026-12-03", "meal": "lunch",
  "items": [ { "dish_id": "dsh_012", "ate": true, "score": 2, "tags": ["太咸"], "comment": "" } ] }
```

规则：
- 唯一键 `(date, meal, dish_id, member_id)`，重复提交走 upsert（幂等）
- `ate=false` 时忽略 `score/tags`
- `comment` ≤50 字；服务端做敏感词过滤
- 24 小时内可 `PATCH /api/ratings/:id`，超时返回 `ok=false, error="评价已超过 24 小时，不能再修改"`

## 7. 错误码约定

| 场景 | HTTP | error 文案示例 |
|---|---|---|
| token 缺失/无效 | 401 | 请重新进入页面 |
| 角色不足（成员调阿姨接口） | 403 | 需要厨房权限 |
| 幂等冲突（重复投票） | 409 | 你已经投过这道菜了 |
| 参数错误 | 400 | 菜名不能为空 |
| 服务异常 | 500 | 服务暂时不可用，请稍后再试 |

---

M2–M4 的契约在实现前补充：`/api/nominations`、`/api/recommend`、`/api/plan/weekly/*`、`/api/messages`（P1）。
