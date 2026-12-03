/* =====================================================================
   00-config.js · 全局配置（唯一切换开关）
   模块：全局配置 · 改动影响全部页面，改完必须跑门禁
   ---------------------------------------------------------------------
   USE_MOCK = true  全部走本地演示数据，不联网，可 file:// 直接打开
   USE_MOCK = false 走 Edge Functions，需把 API_BASE 指到部署域名
   前端永不持有 service key（见开发文档 §10）
   ===================================================================== */
(function () {
  window.App = window.App || {};

  App.config = {
    USE_MOCK: true,
    API_BASE: '',
    APP_VERSION: '1.4.0-m1',
    // 契约版本：任何接口字段变动都必须同时升这个号，并在 api-contract.md 记 changelog
    API_CONTRACT: 'v1.0',
    // 超时保护：日推荐/菜单接口 3 秒未返回则降级到缓存的上一份菜单
    TIMEOUT_MS: 3000
  };

  /* ---- 事件注册表：页面模块只管注册自己的 data-act，动作分发器统一调用 ----
     这样每个模块只注册自己的按钮，新增交互不必改分发器，也不会牵动别的页面。 */
  App.pages = {};          // { public|me|aunt|admin: { render(), actions:{} } }
  App.views = {};          // 页面内可复用的子视图（推荐榜、留言板等）
  App.actions = {};        // 跨页面共享动作（复制卡片、关闭弹层…）

  App.registerActions = function (map) {
    Object.keys(map || {}).forEach(function (k) { App.actions[k] = map[k]; });
  };

  App.flags = {
    // 留言板总开关（M5 试点第 2 周打开；打开前只读预览态）
    msgBoard: false,
    // 是否显示"为什么是这几道"的解释卡（A 可关，避免解释不准确时被质疑）
    showReason: true
  };
})();
