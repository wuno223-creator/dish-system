/* =====================================================================
   30-actions.js · 动作分发器（唯一的事件入口）
   模块：动作分发器 · 新增交互只注册，不改分发器原文
   ---------------------------------------------------------------------
   为什么要有它：
   原来所有按钮都挤在一个 click 监听里，两人同时加按钮必冲突。
   现在每个页面模块只往 App.registerActions 里注册自己那几项，
   这里永远不用改 —— 新增功能 = 新增一行注册，不改分发器原文。

   查找顺序：全局动作 → 当前页面动作 → 无匹配则忽略（不报错）
   ===================================================================== */
(function () {
  window.App = window.App || {};

  App.dispatch = async function (el) {
    var act = el.dataset.act;
    if (!act) return;

    var handler = App.actions[act];
    if (!handler) {
      var page = App.pages[App.currentPage()];
      handler = page && page.actions && page.actions[act];
    }
    if (!handler) {
      if (window.console) console.warn('[dispatch] 未注册的 data-act:', act);
      return;
    }
    try {
      await handler(el);
    } catch (err) {
      App.util.toast('操作失败：' + err.message);
      if (window.console) console.error('[action]', act, err);
    }
  };

  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (el) App.dispatch(el);
  });

  /* 路由跳转：全局动作，任何页面都能用 */
  App.registerActions({
    'go': function (el) {
      App.state.sheet = null;
      App.go(el.dataset.to);
    }
  });
})();
