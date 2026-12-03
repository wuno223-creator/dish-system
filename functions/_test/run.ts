/* =====================================================================
   _test/run.ts · 端到端接口测试（真 HTTP，不 mock fetch）
   ---------------------------------------------------------------------
   跑法：
     node functions/_test/run.ts
   它做的事：
     1. 用内存仓库启动一个真 HTTP 服务（同一份 handler.ts）
     2. 按真实用户路径依次打接口：注册 → 发布 → 看菜单 → 评分 → 剩菜 → 提名 → 卡片
     3. 断言状态码、关键字段、以及"该拒绝的必须拒绝"
   ===================================================================== */

process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret-0123456789abcdefghij';
process.env.NODE_ENV = 'test';
process.env.ALLOWED_ORIGINS = '';

import http from 'node:http';
import { createMemoryRepo } from './repo-memory.ts';
import { makeHandler } from '../api/handler.ts';
import { signToken } from '../_shared/auth.ts';

const repo = createMemoryRepo();
const handler = makeHandler(() => repo);

/* ---------------- 微型测试框架 ---------------- */

let pass = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    pass += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failures.push(name);
    console.log(`  ✗ ${name}${extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 300) : ''}`);
  }
}

/* ---------------- 起服务 ---------------- */

const server = http.createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = chunks.length ? Buffer.concat(chunks) : undefined;

  const headers: Record<string, string> = {};
  if (req.headers['content-type']) headers['content-type'] = String(req.headers['content-type']);
  if (req.headers['authorization']) headers['authorization'] = String(req.headers['authorization']);
  if (req.headers['origin']) headers['origin'] = String(req.headers['origin']);

  const request = new Request(`http://127.0.0.1${req.url}`, {
    method: req.method,
    headers,
    body: raw,
  });

  const response = await handler(request);
  const text = await response.text();

  const out: Record<string, string> = {};
  response.headers.forEach((v, k) => { out[k] = v; });
  res.writeHead(response.status, out);
  res.end(text);
});

await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const port = (server.address() as any).port;
const base = `http://127.0.0.1:${port}/functions/v1/api`;

interface R { status: number; body: any }

async function call(method: string, path: string, body?: unknown, token?: string): Promise<R> {
  const res = await fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: any = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  return { status: res.status, body: parsed };
}

/* ---------------- 用例 ---------------- */

console.log('\n[1] 基础与鉴权');
{
  const h = await call('GET', '/health');
  check('健康检查 200', h.status === 200 && h.body?.data?.service === 'dish-api', h.body);

  const nf = await call('GET', '/nope');
  check('未知接口 404', nf.status === 404, nf.body);

  const noToken = await call('GET', '/members/me');
  check('无 token 401', noToken.status === 401, noToken.body);

  const badToken = await call('GET', '/members/me', undefined, 'abc.def.ghi');
  check('伪造 token 401', badToken.status === 401, badToken.body);
}

console.log('\n[2] 注册（邀请码制）');
let memberToken = '';
let memberId = '';
{
  const bad = await call('POST', '/auth/register', {
    invite_code: 'WRONG-CODE', real_name: '王小明', nickname: '小王03', device_hash: 'device-aaaa-0001',
  });
  check('错邀请码被拒', bad.status === 400 && String(bad.body?.error).includes('邀请码'), bad.body);

  const short = await call('POST', '/auth/register', {
    invite_code: 'COMMUNITY-2026', real_name: '王', nickname: '小王03', device_hash: 'device-aaaa-0001',
  });
  check('姓名太短被拒', short.status === 400, short.body);

  const ok = await call('POST', '/auth/register', {
    invite_code: 'COMMUNITY-2026',
    real_name: '王小明',
    nickname: '小王03',
    device_hash: 'device-aaaa-0001',
    allergies: ['cilantro'],
    diet_flags: [],
    spice_max: 2,
    taste_likes: ['清淡', '家常'],
    taste_dislikes: ['香辣', '清淡'],
  });
  check('注册成功 200', ok.status === 200 && !!ok.body?.data?.token, ok.body);
  memberToken = ok.body?.data?.token || '';
  memberId = ok.body?.data?.member_id || '';

  const resume = await call('POST', '/auth/register', {
    invite_code: 'COMMUNITY-2026', real_name: '王小明', nickname: '小王03', device_hash: 'device-aaaa-0001',
  });
  check('同设备同昵称 = 续签 token（不重复注册）',
    resume.status === 200 && resume.body?.data?.resumed === true && !!resume.body?.data?.token, resume.body);
  check('续签不消耗邀请码', (repo._dump() as any).invites[0].used_count === 1,
    (repo._dump() as any).invites[0].used_count);

  const dupDevice = await call('POST', '/auth/register', {
    invite_code: 'COMMUNITY-2026', real_name: '李四', nickname: '另一个人', device_hash: 'device-aaaa-0001',
  });
  check('同设备换昵称 409', dupDevice.status === 409, dupDevice.body);

  const dupNick = await call('POST', '/auth/register', {
    invite_code: 'COMMUNITY-2026', real_name: '李四', nickname: '小王03', device_hash: 'device-bbbb-0002',
  });
  check('昵称重复 409', dupNick.status === 409, dupNick.body);

}

console.log('\n[3] 个人页');
{
  const me = await call('GET', '/members/me', undefined, memberToken);
  check('读取本人信息 200', me.status === 200, me.body);
  check('不返回真实姓名', me.body?.data && !('real_name' in me.body.data), me.body?.data);
  check('口味互斥（清淡只在喜欢里）', 
    (me.body?.data?.taste_likes || []).includes('清淡')
    && !(me.body?.data?.taste_dislikes || []).includes('清淡'), me.body?.data);

  const badAllergy = await call('PATCH', '/members/me', { allergies: ['不存在的类别'] }, memberToken);
  check('非法忌口被拒 400', badAllergy.status === 400, badAllergy.body);

  const patched = await call('PATCH', '/members/me', { spice_max: 1, taste_dislikes: ['香辣', '重口'] }, memberToken);
  check('修改偏好 200', patched.status === 200 && patched.body?.data?.spice_max === 1, patched.body);
}

console.log('\n[4] 发布菜单（权限）');
let auntToken = '';
{
  const denied = await call('POST', '/menu', {
    meal: 'lunch',
    dishes: [{ name: '清蒸鲈鱼', dish_type: 'meat', prep_minutes: 25 }],
  }, memberToken);
  check('成员发布菜单 403', denied.status === 403, denied.body);

  const t = await signToken({ sub: 'mbr_aunt', role: 'aunt', nickname: '厨房李阿姨' });
  auntToken = t.token;
  check('已签发厨房 token', !!auntToken);
}

console.log('\n[5] 今日菜单');
{
  const before = await call('GET', '/menu/today', undefined, memberToken);
  check('未发布时 data=null', before.status === 200 && before.body?.data === null, before.body);

  const pub = await call('POST', '/menu', {
    meal: 'lunch',
    plan_type: 'plan_default',
    dishes: [
      { name: '清蒸鲈鱼', dish_type: 'meat', prep_minutes: 25 },
      { name: '蒜苗回锅肉', dish_type: 'meat', prep_minutes: 30 },
      { name: '蒜蓉西兰花', dish_type: 'veg', prep_minutes: 12 },
      { name: '醋溜土豆丝', dish_type: 'veg', prep_minutes: 12 },
      { name: '紫菜蛋花汤', dish_type: 'soup', prep_minutes: 8 },
    ],
  }, auntToken);
  check('厨房发布菜单 200', pub.status === 200, pub.body);
  check('总用时 87 分钟', pub.body?.data?.total_minutes === 87, pub.body?.data?.total_minutes);
  check('自动生成转发卡片', !!pub.body?.data?.card?.copy_text, pub.body?.data?.card);

  const menu = await call('GET', '/menu/today', undefined, memberToken);
  check('成员看菜单 200', menu.status === 200 && !!menu.body?.data, menu.body);
  check('菜品 5 道且有序', menu.body?.data?.dishes?.length === 5
    && menu.body?.data?.dishes?.[0]?.name === '清蒸鲈鱼', menu.body?.data?.dishes?.map((d: any) => d.name));
  check('成员看不到过敏原人数明细', (menu.body?.data?.dishes?.[0]?.risk || []).length === 0, menu.body?.data?.dishes?.[0]);
  check('口味提示命中（已把香辣设为不喜欢）',
    (menu.body?.data?.personal_hints || []).some((h: string) => h.includes('香辣')),
    menu.body?.data?.personal_hints);

  const asAunt = await call('GET', '/menu/today', undefined, auntToken);
  const fishRisk = (asAunt.body?.data?.dishes?.[0]?.risk || []).join(' ');
  check('厨房端能看到过敏原明细', fishRisk.includes('香菜') || fishRisk.includes('海鲜'), fishRisk);

  const week = await call('GET', '/menu/today?date=2026-12-03&meal=dinner', undefined, memberToken);
  check('指定日期无菜单返回 null', week.body?.data === null, week.body);
}

console.log('\n[6] 评分');
let ratingId = '';
{
  const wrong = await call('POST', '/ratings', {
    meal: 'lunch',
    items: [{ dish_id: 'dsh_999', score: 2 }],
  }, memberToken);
  check('评不在菜单里的菜 400', wrong.status === 400, wrong.body);

  const ok = await call('POST', '/ratings', {
    meal: 'lunch',
    items: [
      { dish_id: 'dsh_001', score: 2, tags: [], comment: '鱼很嫩' },
      { dish_id: 'dsh_002', score: 0, tags: ['太咸'] },
    ],
  }, memberToken);
  check('提交评分 200', ok.status === 200 && ok.body?.data?.saved === 2, ok.body);

  const menu = await call('GET', '/menu/today', undefined, memberToken);
  const fish = menu.body?.data?.dishes?.find((d: any) => d.id === 'dsh_001');
  check('统计已回写（样本 1）', fish?.stats?.sample_size === 1, fish?.stats);

  const again = await call('POST', '/ratings', {
    meal: 'lunch',
    items: [{ dish_id: 'dsh_001', score: 1 }],
  }, memberToken);
  check('重复提交为覆盖（幂等）', again.status === 200 && again.body?.data?.saved === 1, again.body);

  const rows = (repo._dump() as any).ratings.filter((r: any) => r.member_id === memberId);
  check('同菜同人只有一条记录', rows.filter((r: any) => r.dish_id === 'dsh_001').length === 1,
    rows.filter((r: any) => r.dish_id === 'dsh_001'));

  ratingId = rows.find((r: any) => r.dish_id === 'dsh_001')?.id || '';
  const patched = await call('PATCH', `/ratings/${ratingId}`, { score: 2, comment: '再吃了一块' }, memberToken);
  check('24 小时内可改 200', patched.status === 200 && patched.body?.data?.score === 2, patched.body);

  const other = await call('PATCH', `/ratings/${ratingId}`, { score: 0 }, auntToken);
  check('不能改别人的评价 403', other.status === 403, other.body);
}

console.log('\n[7] 食材与剩菜');
{
  const bad = await call('POST', '/stock', {
    meal_scope: 'lunch', ingredient_names: ['不存在的食材'],
  }, auntToken);
  check('未知食材 400', bad.status === 400 && String(bad.body?.error).includes('不存在'), bad.body);

  const ok = await call('POST', '/stock', {
    meal_scope: 'lunch', ingredient_names: ['鲈鱼', '鸡蛋', '西兰花'], note: '菜心今天很嫩',
  }, auntToken);
  check('录入食材 200', ok.status === 200 && ok.body?.data?.count === 3, ok.body);

  const lo = await call('POST', '/leftovers', { meal: 'lunch', level: 'much' }, auntToken);
  check('剩菜标记 200', lo.status === 200 && lo.body?.data?.level === 'much', lo.body);

  const st = (repo._dump() as any).stock.find((s: any) => s.meal_scope === 'lunch');
  check('剩菜标记不清空已录食材', (st?.ingredient_ids || []).length === 3, st);

  const denied = await call('POST', '/stock', { ingredient_names: ['鲈鱼'] }, memberToken);
  check('成员录食材 403', denied.status === 403, denied.body);
}

console.log('\n[8] 提名与推荐榜');
{
  const v1 = await call('POST', '/nominations/vote', { dish_name: '可乐鸡翅' }, memberToken);
  check('提名新菜 200（自动建 trial 菜）', v1.status === 200 && v1.body?.data?.votes === 1, v1.body);

  const v2 = await call('POST', '/nominations/vote', { dish_name: '可乐鸡翅' }, memberToken);
  check('同一道菜重复投票 409', v2.status === 409, v2.body);

  const v3 = await call('POST', '/nominations/vote', { dish_name: '清蒸鲈鱼' }, memberToken);
  check('投第二道菜 200', v3.status === 200, v3.body);

  const board = await call('GET', '/nominations?week=current', undefined, memberToken);
  check('推荐榜返回 2 道', board.status === 200 && board.body?.data?.length === 2, board.body);
  check('榜单按票数降序', board.body?.data?.[0]?.votes >= board.body?.data?.[1]?.votes, board.body?.data);
  check('榜单不泄露真实姓名', JSON.stringify(board.body).indexOf('王小明') < 0, board.body);
}

console.log('\n[9] 转发卡片');
{
  const c1 = await call('POST', '/cards/generate', { type: 'menu_card', meal: 'lunch' }, auntToken);
  check('生成卡片 200', c1.status === 200 && !!c1.body?.data?.copy_text, c1.body);
  check('卡片文案含菜名', String(c1.body?.data?.copy_text).includes('清蒸鲈鱼'), c1.body?.data?.copy_text);

  const c2 = await call('POST', '/cards/generate', { type: 'menu_card', meal: 'lunch' }, auntToken);
  check('重复生成幂等（同 card_id）', c2.body?.data?.card_id === c1.body?.data?.card_id,
    [c1.body?.data?.card_id, c2.body?.data?.card_id]);

  const pending = await call('GET', '/cards/pending', undefined, auntToken);
  check('待转发清单 200', pending.status === 200 && Array.isArray(pending.body?.data), pending.body);

  const denied = await call('GET', '/cards/pending', undefined, memberToken);
  check('成员读待转发 403', denied.status === 403, denied.body);
}

console.log('\n[10] CORS');
{
  const res = await fetch(base + '/health', {
    method: 'OPTIONS',
    headers: { origin: 'http://localhost:5177' },
  });
  check('预检 204', res.status === 204, res.status);
  check('允许来源头存在', !!res.headers.get('access-control-allow-origin'), [...res.headers.keys()].join(','));
}

/* ---------------- 收尾 ---------------- */

server.close();

console.log(`\n${failures.length ? '✗' : '✓'} ${pass} 通过，${failures.length} 失败`);
if (failures.length) {
  console.log('失败用例：');
  failures.forEach((f) => console.log('  · ' + f));
  process.exit(1);
}
