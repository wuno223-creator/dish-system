#!/usr/bin/env node
/* =====================================================================
   tools/check.mjs · 提交门禁（每次提交前跑一次）
   ---------------------------------------------------------------------
   用法：  node tools/check.mjs
   退出码：0 = 可以提交；1 = 有问题，先修再提交

   它检查四件事，全部是"两个 AI 各改各的"最容易踩的坑：
   1. 每个 js 文件语法合法（含中文引号、模板字符串嵌套）
   2. index.html 里 <script> 清单与磁盘文件完全对应，且顺序为数字序
   3. 代码里出现的每个 data-act 都有对应的处理函数（防止点了没反应）
   4. 页面模块齐全（public/me/aunt/admin），且每个模块有 render
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');

let failures = 0;
const fail = (msg) => { failures++; console.error('  ✗ ' + msg); };
const pass = (msg) => console.log('  ✓ ' + msg);

/* ---------- 1. 收集 index.html 里的脚本清单 ---------- */
const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
const listed = [...html.matchAll(/<script\s+src="([^"]+)"><\/script>/g)].map((m) => m[1]);

console.log('\n[1/5] 脚本清单');
if (!listed.length) fail('index.html 里没有找到任何 <script src>');
const onDisk = fs.readdirSync(path.join(WEB, 'js')).filter((f) => f.endsWith('.js')).map((f) => 'js/' + f);
const missing = onDisk.filter((f) => !listed.includes(f));
const ghost = listed.filter((f) => !onDisk.includes(f));
if (ghost.length) fail('index.html 引用了不存在的文件：' + ghost.join(', '));
if (missing.length) fail('磁盘上有文件没被引入（打开页面会静默失效）：' + missing.join(', '));
const sorted = [...listed].sort();
if (JSON.stringify(sorted) !== JSON.stringify(listed)) fail('脚本顺序不是数字序，依赖会错乱：' + listed.join(' → '));
if (!ghost.length && !missing.length) pass(`共 ${listed.length} 个脚本，引用与磁盘一致`);

/* ---------- 2. 语法检查 + 在沙箱里真实求值 ---------- */
console.log('\n[2/5] 语法与加载');
const sandbox = {};
const stubEl = () => ({
  innerHTML: '', textContent: '', value: '', dataset: {},
  classList: { add() {}, remove() {}, contains() { return false; } },
  appendChild() {}, remove() {}, closest() { return null; }
});

/* 捕获 #app 的 HTML，用于验证真实启动链路 */
let appHtml = '';
const appEl = stubEl();
Object.defineProperty(appEl, 'innerHTML', {
  set(v) { appHtml = String(v); },
  get() { return appHtml; }
});

Object.assign(sandbox, {
  console,
  setTimeout, clearTimeout, setInterval, clearInterval,
  addEventListener() {}, removeEventListener() {},
  document: { addEventListener() {}, getElementById: (id) => (id === 'app' ? appEl : stubEl()), createElement: stubEl, body: stubEl() },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  location: { hash: '#/', origin: 'http://localhost', pathname: '/' },
  navigator: { clipboard: { writeText: async () => {} } },
  fetch: async () => ({ json: async () => ({ ok: true, data: null }) }),
  AbortController: globalThis.AbortController
});
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);

/* 99-boot 会自动发请求，跳过；其余按清单顺序加载 */
for (const rel of listed) {
  const file = path.join(WEB, rel);
  if (!fs.existsSync(file)) continue;
  const code = fs.readFileSync(file, 'utf8');
  try {
    new vm.Script(code, { filename: rel });   // 只解析，不执行
  } catch (e) {
    fail(`${rel} 语法错误：${e.message}`);
    continue;
  }
  if (rel.includes('99-boot')) continue;
  try {
    vm.runInContext(code, ctx, { filename: rel });
  } catch (e) {
    fail(`${rel} 加载时抛错：${e.message}`);
  }
}
const App = sandbox.App;
if (!App) fail('App 命名空间没有建立，说明 00-config.js 没先加载');
else pass('所有模块加载完成，App 命名空间正常');

/* ---------- 3. 页面模块齐全 ---------- */
console.log('\n[3/5] 页面模块');
for (const key of ['public', 'me', 'aunt', 'admin']) {
  const page = App && App.pages && App.pages[key];
  if (!page) fail(`缺少页面模块 App.pages.${key}`);
  else if (typeof page.render !== 'function') fail(`App.pages.${key} 缺少 render()`);
  else pass(`App.pages.${key} 就绪`);
}

/* ---------- 4. 每个 data-act 都必须有处理函数 ---------- */
console.log('\n[4/5] 交互闭环（data-act 是否都有处理函数）');
if (App && App.pages) {
  App.state.menu = App.mock.menu;
  App.state.me = App.mock.me;
  App.state.board = App.mock.board;

  /* 渲染多种状态，把运行时真正生成的 HTML 都抓出来 */
  const scenes = [
    ['首页·菜单', '#/', {}],
    ['首页·推荐榜', '#/', { tab: 'board' }],
    ['首页·留言板', '#/', { tab: 'msg' }],
    ['首页·评分弹层', '#/', { sheet: 'rate', draft: { dsh_012: 2 } }],
    ['个人页', '#/me', {}],
    ['厨房·口令', '#/aunt', { auntUnlocked: false }],
    ['厨房·食材', '#/aunt', { auntUnlocked: true, defaultPlan: null }],
    ['厨房·确认', '#/aunt', { auntUnlocked: true, defaultPlan: { hits: 4, minutes: 95, dishes: [{ name: '清蒸鲈鱼', type: 'meat', minutes: 25, hit: true }] }, published: true }],
    ['管理端', '#/admin', {}]
  ];

  const acts = new Set();
  for (const [name, route, patch] of scenes) {
    Object.assign(App.state, { route, sheet: null, tab: 'menu', draftTags: [], published: false, leftoverMarked: false }, patch);
    let out = '';
    try {
      out = String(App.pages[App.currentPage()].render() || '');
    } catch (e) {
      fail(`渲染「${name}」时抛错：${e.message}`);
      continue;
    }
    if (!out.trim()) fail(`渲染「${name}」结果是空的（页面会白屏）`);
    for (const m of out.matchAll(/data-act="([^"]+)"/g)) acts.add(m[1]);
  }

  /* 注册向导：不在路由里（无 token 时直接接管页面），三步各渲染一次 */
  if (App.onboard && typeof App.onboard.render === 'function') {
    for (const step of [1, 2, 3]) {
      if (App.onboardState) App.onboardState.step = step;
      let out = '';
      try {
        out = String(App.onboard.render() || '');
      } catch (e) {
        fail(`渲染「注册向导 第${step}步」时抛错：${e.message}`);
        continue;
      }
      if (!out.trim()) fail(`注册向导第 ${step} 步渲染为空（首次进入会白屏）`);
      for (const m of out.matchAll(/data-act="([^"]+)"/g)) acts.add(m[1]);
    }
    if (App.onboardState) App.onboardState.step = 1;
    pass('注册向导三步渲染正常');
  }

  const unhandled = [];
  for (const act of acts) {
    const inGlobal = typeof App.actions[act] === 'function';
    const inAnyPage = Object.values(App.pages).some((p) => p.actions && typeof p.actions[act] === 'function');
    if (!inGlobal && !inAnyPage) unhandled.push(act);
  }
  if (unhandled.length) fail('这些按钮点了会没反应：' + unhandled.join(', '));
  else pass(`${acts.size} 个交互全部有处理函数`);

  /* 反向检查：注册了但页面没用到的动作，只提示不报错 */
  const unused = Object.keys(App.actions).filter((k) => !acts.has(k));
  if (unused.length) console.log('  · 提示：注册但当前未渲染到的动作 → ' + unused.join(', '));
}

/* ---------- 5. 真实启动链路（避免"文件都对、首页打不开"） ---------- */
console.log('\n[5/5] 启动链路');
const bootRel = listed.find((r) => r.includes('99-boot'));
if (!bootRel) {
  fail('没有找到 99-boot.js，页面不会启动');
} else if (App && App.state) {
  App.state.route = '#/';
  App.state.menu = null;
  appHtml = '';
  try {
    vm.runInContext(fs.readFileSync(path.join(WEB, bootRel), 'utf8'), ctx, { filename: bootRel });
  } catch (e) {
    fail('启动脚本抛错：' + e.message);
  }
  await new Promise((r) => setTimeout(r, 60));
  if (!appHtml.trim()) fail('启动后 #app 是空的（真机上会白屏）');
  else if (!appHtml.includes('今日食堂')) fail('启动后首页内容不对，没渲染出菜单卡');
  else pass(`启动成功，首页渲染 ${appHtml.length} 字符`);
}

/* ---------- 结果 ---------- */
console.log('');
if (failures) {
  console.error(`检查未通过：${failures} 项问题。修完再提交。\n`);
  process.exit(1);
}
console.log('检查通过 · 可以提交\n');
