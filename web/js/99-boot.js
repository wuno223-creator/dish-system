/* =====================================================================
   99-boot.js · 启动（最后加载）
   模块：启动与兜底
   ---------------------------------------------------------------------
   启动顺序：路由 → 并行拉数据 → 渲染。
   任一接口失败都不白屏：菜单用缓存兜底，其余降级为空数组。
   ===================================================================== */
(function () {
  window.App = window.App || {};

  function cachedMenu() {
    try { return JSON.parse(localStorage.getItem('menu_cache') || 'null'); }
    catch (e) { return null; }
  }

  App.boot = async function () {
    App.state.route = location.hash || '#/';

    // 真实后端 + 没有 token：先走注册向导（USE_MOCK=true 时保持演示流程）
    if (!App.config.USE_MOCK && (!App.api.getToken() || App.config.PREVIEW_ONBOARD)) {
      App.onboard.show();
      return;
    }

    var results = await Promise.all([
      App.api.getToday().then(function (m) {
        localStorage.setItem('menu_cache', JSON.stringify(m));
        return m;
      }).catch(function () { return null; }),
      App.api.getBoard().catch(function () { return []; }),
      App.api.getMe().catch(function () { return null; })
    ]);

    // token 过期/失效：api 层已清掉 token，这里退回注册入口
    if (!App.config.USE_MOCK && !results[2]) {
      App.onboard.show();
      return;
    }

    App.state.onboarding = false;
    App.state.menu = results[0] || cachedMenu();
    App.state.board = results[1] || [];
    App.state.me = results[2] || App.mock.me;

    if (!App.state.menu) {
      document.getElementById('app').innerHTML =
        '<div class="wrap" style="padding-top:80px;text-align:center">' +
        '<div class="name">今天的菜单还没发布</div>' +
        '<div class="sub" style="margin-top:8px">08:45 前厨房会发布，稍后再来看看</div>' +
        '<div style="margin-top:16px"><button class="btn ghost" data-act="reload">重新加载</button></div></div>';
      App.registerActions({ reload: function () { location.reload(); } });
      return;
    }
    App.render();
  };

  App.boot();
})();
