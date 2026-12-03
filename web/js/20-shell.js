/* =====================================================================
   20-shell.js · 状态 / 路由 / 渲染壳
   模块：状态 / 路由 / 渲染壳 · 影响全部页面，改完手动过四个页面
   ---------------------------------------------------------------------
   为了两人能并行改，壳只做四件事：
     ① 持有全局 state（各页面只读写自己关心的字段）
     ② 把 hash 路由映射到页面模块
     ③ 统一 tabbar
     ④ 渲染时套一层错误兜底，避免一个页面报错全站白屏
   ===================================================================== */
(function () {
  window.App = window.App || {};

  App.state = {
    route: '#/',
    meal: 'lunch',
    tab: 'menu',
    me: null,
    menu: null,
    board: [],
    sheet: null,            // 'rate' | null
    draft: {},              // { dishId: score }
    draftTags: [],
    ratedDishIds: [],
    auntUnlocked: false,
    selected: new Set(),
    defaultPlan: null,
    published: false,
    leftoverMarked: false,
    savedMe: false
  };

  App.go = function (route) {
    if (location.hash === route) App.render();
    else location.hash = route;
  };

  function pageKey(route) {
    if (route === '#/me') return 'me';
    if (route === '#/aunt') return 'aunt';
    if (route === '#/admin') return 'admin';
    return 'public';
  }

  App.currentPage = function () { return pageKey(App.state.route); };

  App.tabbar = function (route) {
    function item(r, label, path) {
      return '<button class="' + (route === r ? 'on' : '') + '" data-act="go" data-to="' + r + '">' + path + '<span>' + label + '</span></button>';
    }
    return '<nav class="tabbar"><div class="tabbar-in">' +
      item('#/', '今日', '<svg viewBox="0 0 24 24"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"/></svg>') +
      item('#/me', '我的', '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>') +
      item('#/aunt', '厨房', '<svg viewBox="0 0 24 24"><path d="M5 3v8a3 3 0 0 0 6 0V3M8 11v10M17 3c-1.7 2-2.5 4-2.5 6.5S15.3 14 17 14v7"/></svg>') +
      '</div></nav>';
  };

  App.render = function () {
    var app = document.getElementById('app');
    if (!app) return;
    // 注册向导期间不接管界面，避免 hashchange 把表单冲掉
    if (App.state.onboarding) return;
    if (!App.state.menu) {
      app.innerHTML = '<div class="wrap" style="padding-top:80px;text-align:center"><div class="sub">加载中…</div></div>';
      return;
    }
    var page = App.pages[pageKey(App.state.route)];
    if (!page) {
      app.innerHTML = '<div class="wrap" style="padding-top:60px">' +
        App.util.empty('页面不存在', '返回首页 ' + App.state.route) + '</div>';
      return;
    }
    try {
      app.innerHTML = page.render();
    } catch (err) {
      app.innerHTML = '<div class="wrap" style="padding-top:60px">' +
        '<div class="card" style="padding:18px"><div class="name">页面渲染出错</div>' +
        '<div class="sub" style="margin-top:6px">' + App.util.esc(err.message) + '</div>' +
        '<div style="margin-top:12px"><button class="btn primary" data-act="go" data-to="#/">回首页</button></div>' +
        '</div></div>';
      if (window.console) console.error('[render]', err);
    }
  };

  window.addEventListener('hashchange', function () {
    App.state.route = location.hash || '#/';
    App.state.sheet = null;
    App.render();
  });
})();
