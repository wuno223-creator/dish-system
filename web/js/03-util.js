/* =====================================================================
   03-util.js · 通用工具与设计原子
   所有者：A（成员侧）  新增工具函数请追加在末尾，不要重排已有顺序
   ===================================================================== */
(function () {
  window.App = window.App || {};

  var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  App.util = {
    esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC_MAP[c]; }); },
    TYPE_CN: { meat: '荤', veg: '素', soup: '汤', staple: '主食' },
    fmt: function (n, d) { return Number(n).toFixed(d === undefined ? 1 : d); },

    toast: function (msg) {
      var el = document.getElementById('toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(App.util.toast._t);
      App.util.toast._t = setTimeout(function () { el.classList.remove('show'); }, 2200);
    },

    copyText: async function (text) {
      try {
        await navigator.clipboard.writeText(text);
        App.util.toast('已复制，去微信群粘贴即可');
      } catch (e) {
        var ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); App.util.toast('已复制，去微信群粘贴即可'); }
        catch (e2) { App.util.toast('复制失败，请长按选择文本'); }
        ta.remove();
      }
    },

    cardText: function () {
      var m = App.state && App.state.menu;
      if (!m) return '';
      var names = m.dishes.map(function (d) { return d.name; }).join('、');
      return '【今日午餐】' + names + '\n' + m.totalMinutes + ' 分钟 · 4 菜 1 汤\n打分/看菜单：' +
        location.origin + location.pathname + '#/';
    },

    /* 统一空态/占位，避免各页面各写一套 */
    empty: function (title, sub) {
      return '<div class="card" style="padding:22px;text-align:center">' +
        '<div class="name">' + App.util.esc(title) + '</div>' +
        '<div class="sub" style="margin-top:6px">' + App.util.esc(sub || '') + '</div></div>';
    }
  };
})();
