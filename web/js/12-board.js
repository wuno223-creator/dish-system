/* =====================================================================
   12-board.js · 推荐榜 + 留言板（公共页的两个 tab 内容）
   所有者：B（运营侧/后端）  这是 B 唯一可改的前端文件
   ---------------------------------------------------------------------
   设计约束（文档 F12 / Q11）：
   · 只按"菜品"聚合，不做自由时间流 → 天然避免刷屏
   · 展示的是"这道菜怎么样"，不是"谁打了什么分"
   · 每人每菜每周 1 票；每周最多 3 个新菜进入候选池
   · 留言板默认关闭，先给只读预览；M5 第 2 周由 App.flags.msgBoard 打开
   ===================================================================== */
(function () {
  window.App = window.App || {};

  function board() {
    var U = App.util;
    var rows = App.state.board.map(function (b, i) {
      return '<div class="card row">' +
        '<div class="rank">' + (i + 1) + '</div>' +
        '<div class="grow"><div class="name">' + U.esc(b.dish) + '</div>' +
          '<div class="sub">' + U.esc(b.by) + ' 提名 · ' + (b.status === 'trial' ? '待试做' : '在库') + '</div></div>' +
        '<button class="pill" data-act="vote" data-dish="' + U.esc(b.dish) + '">＋1 · ' + b.votes + '</button>' +
      '</div>';
    }).join('');
    return '<div class="list">' + rows + '</div>' +
      '<div class="demo-tip">每人每菜每周 1 票；每周最多 3 个新菜进入候选池</div>';
  }

  function message() {
    var U = App.util;
    if (!App.flags.msgBoard) {
      var preview = App.mock.messages.map(function (m) {
        return '<div style="padding:11px 0;border-bottom:1px solid var(--line)">' +
          '<div class="name" style="font-size:14px">' + U.esc(m.dish) + '</div>' +
          m.items.map(function (it) {
            return '<div class="sub" style="margin-top:3px">“' + U.esc(it.text) + '” · ' + U.esc(it.t) + '</div>';
          }).join('') +
        '</div>';
      }).join('');
      return '<div class="notice"><b>留言板将在试点第 2 周开放</b><br>' +
        '先用「推荐榜 + 匿名评分概览」满足看推荐、看反馈的需求；自由留言观察一周后再放开，避免刷屏。</div>' +
        '<div class="section-title">开放后长这样（只按菜品聚合，匿名展示）</div>' +
        '<div class="card" style="padding:6px 14px">' + preview + '</div>';
    }
    /* 开放态：B 在这里实现「每人每天 ≤3 条、≤50 字、7 天过期」的输入与列表 */
    return '<div class="card" style="padding:14px"><div class="name">留言板已开启</div>' +
      '<div class="sub" style="margin-top:6px">每人每天 ≤3 条 · 单条 ≤50 字 · 仅展示最近 7 天</div></div>';
  }

  App.views.board = board;
  App.views.message = message;

  App.registerActions({
    'vote': function (el) {
      var b = App.state.board.filter(function (x) { return x.dish === el.dataset.dish; })[0];
      if (!b) return;
      /* 先本地 +1 保证手感，再异步落库；失败则回滚 */
      b.votes += 1;
      App.util.toast('已投 1 票给「' + b.dish + '」');
      App.render();
      App.api.vote(b.dish).catch(function () {
        b.votes -= 1;
        App.util.toast('投票失败，请稍后重试');
        App.render();
      });
    }
  });
})();
