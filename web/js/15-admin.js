/* =====================================================================
   15-admin.js · 管理端（#/admin，M1 占位）
   模块：管理端 · 运营侧
   ---------------------------------------------------------------------
   M2 要补的三件事（文档 §5.8 / F9）：
   · 每周轮换邀请码
   · 确认「待停做」菜（paused_pending → paused）
   · 周报：参与率 G3、执行率 G8、剩菜标记
   ===================================================================== */
(function () {
  window.App = window.App || {};

  var SETTINGS = [
    ['规则判定最小样本', '8'],
    ['停做提议阈值', '30%（需管理员确认）'],
    ['重复冷却', '7 天（同日午晚互斥）'],
    ['单餐工时上限', '100 分钟'],
    ['每日替换上限', '2 道（不硬拦）'],
    ['留言板开关', '关闭（M5 开启）']
  ];

  function render() {
    var rows = SETTINGS.map(function (kv) {
      return '<div class="kv"><span>' + kv[0] + '</span><b>' + kv[1] + '</b></div>';
    }).join('');
    return '' +
      '<header class="topbar"><div class="wrap topbar-in"><div class="brand">管理端<small>参数与成员</small></div>' +
        '<button class="x" data-act="go" data-to="#/">×</button></div></header>' +
      '<main class="wrap">' +
        '<div class="section-title">规则参数（settings）</div>' +
        '<div class="card" style="padding:6px 14px">' + rows + '</div>' +
        '<div class="section-title">待办</div>' +
        '<div class="card" style="padding:14px;font-size:14px;line-height:1.8">' +
          '· 生成本周邀请码（每周轮换）<br>' +
          '· 确认 2 道「待停做」菜（paused_pending）<br>' +
          '· 查看周报：参与率、执行率、剩菜标记' +
        '</div>' +
        '<div class="demo-tip">M1 占位页 · 接口 /api/members、/api/report/weekly 接后端后启用</div>' +
      '</main>' + App.tabbar('#/admin');
  }

  App.pages.admin = { render: render, actions: {} };
})();
