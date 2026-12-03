/* =====================================================================
   10-public.js · 公共展示页（默认首页 #/）
   模块：公共展示页 · 成员侧
   ---------------------------------------------------------------------
   职责：今日菜单卡、个性化提醒、页签容器（菜单/推荐榜/留言板）。
   注意：推荐榜与留言板的具体渲染在 12-board.js，本文件只负责挂载，
        避免两人同时改同一文件。
   ===================================================================== */
(function () {
  window.App = window.App || {};
  var U = null; // 延迟取，避免加载顺序问题

  function u() { return U || (U = App.util); }

  function dishTile(d) {
    var wide = d.type === 'soup' ? ' wide' : '';
    var meta = u().TYPE_CN[d.type] + ' · ' + d.minutes + ' 分钟';
    if (wide) {
      return '<div class="dish wide"><div><div class="dish-name">' + u().esc(d.name) + '</div>' +
        '<div class="dish-meta">' + meta + '</div></div>' +
        '<div class="dish-score"><b>' + u().fmt(d.score) + '</b><span>' + d.n + ' 人评</span></div></div>';
    }
    return '<div class="dish"><div class="dish-name">' + u().esc(d.name) + '</div>' +
      '<div class="dish-meta">' + meta + '</div>' +
      '<div class="dish-score"><b>' + u().fmt(d.score) + '</b><span>' + d.n + ' 人评</span></div></div>';
  }

  /* 个性化提醒：只给"本人"看，不改变菜单本身（避免变成谁嗓门大听谁的） */
  function personalizedHints(m) {
    var me = App.state.me || {};
    var out = [];
    var dislikes = me.tasteDislikes || [];
    if (dislikes.indexOf('香辣') >= 0 && m.dishes.some(function (d) { return d.spicy >= 2; })) {
      out.push('你不太爱吃辣');
    }
    if ((me.allergies || []).indexOf('cilantro') >= 0) out.push('含香菜，请留意');
    return out;
  }

  function hero() {
    var m = App.state.menu;
    var hints = personalizedHints(m);
    var rated = App.state.ratedDishIds.length;
    return '' +
      '<section class="hero card">' +
        '<div class="hero-top"><span class="badge">按周计划执行</span>' +
          '<span class="muted">' + m.totalMinutes + ' 分钟 · 成本档 ' + m.costLevel + ' · ' + (m.publishedAt || '') + ' 发布</span></div>' +
        '<div class="dishes">' + m.dishes.map(dishTile).join('') + '</div>' +
        (hints.length ? '<div class="risk">' + hints.join(' · ') + '</div>' : '') +
        '<div class="hero-actions">' +
          '<button class="btn primary" data-act="open-rate">' + (rated ? '继续评价（已评 ' + rated + ' 道）' : '给今天的菜打分') + '</button>' +
          '<button class="btn ghost" data-act="copy-card">复制转发文案</button>' +
        '</div>' +
      '</section>';
  }

  function tabs() {
    var t = App.state.tab;
    return '<div class="tabs">' +
      '<button class="' + (t === 'menu' ? 'on' : '') + '" data-act="tab" data-tab="menu">今日菜单</button>' +
      '<button class="' + (t === 'board' ? 'on' : '') + '" data-act="tab" data-tab="board">推荐榜</button>' +
      '<button class="' + (t === 'msg' ? 'on' : '') + '" data-act="tab" data-tab="msg">留言板</button>' +
      '</div>';
  }

  function quickFacts() {
    var m = App.state.menu;
    var good = 0, ok = 0, no = 0;
    m.dishes.forEach(function (d) { good += d.good; ok += d.ok; no += d.no; });
    var total = (good + ok + no) || 1;
    var g = Math.round(good / total * 100), o = Math.round(ok / total * 100);
    var html = '' +
      '<div class="card" style="padding:14px">' +
        '<div class="name">本餐整体反馈</div>' +
        '<div class="sub">' + (good + ok + no) + ' 人次评价 · 匿名聚合</div>' +
        '<div class="stat-line" style="margin-top:10px">' +
          '<div class="bar"><i class="g" style="width:' + g + '%"></i><i class="o" style="width:' + o + '%"></i><i class="n" style="width:' + (100 - g - o) + '%"></i></div>' +
          '<span class="muted">好吃 ' + g + '% · 还行 ' + o + '% · 别再做 ' + (100 - g - o) + '%</span>' +
        '</div>' +
        '<div style="margin-top:12px;font-size:13px;color:var(--muted)">标签云：太咸 4 · 有点油 3 · 量少 2 · 希望多做 6</div>' +
      '</div>';
    if (App.flags.showReason) {
      html += '<div class="section-title">为什么是这几道</div>' +
        '<div class="card" style="padding:14px;font-size:14px;line-height:1.7">' +
          '· 鲈鱼：当季 + 高蛋白，近 30 天均分 4.6<br>' +
          '· 回锅肉：提名 9 票，间隔 12 天未做<br>' +
          '· 西兰花、土豆丝：补足深色蔬菜与工时平衡<br>' +
          '· 紫菜蛋花汤：安全汤品，覆盖忌口人群' +
        '</div>';
    }
    return html + '<div class="demo-tip">演示数据 · 正式版由规则引擎生成理由</div>';
  }

  function tabBody() {
    var tab = App.state.tab;
    if (tab === 'board' && App.views.board) return App.views.board();
    if (tab === 'msg' && App.views.message) return App.views.message();
    return quickFacts();
  }

  function render() {
    var m = App.state.menu;
    var me = App.state.me || {};
    return '' +
      '<header class="topbar"><div class="wrap topbar-in">' +
        '<div class="brand">今日食堂<small>' + m.date.slice(5).replace('-', ' 月 ') + ' 日 · ' + m.weekday + ' · 午餐</small></div>' +
        '<button class="avatar" data-act="go" data-to="#/me">' + u().esc(me.initial || '我') + '</button>' +
      '</div></header>' +
      '<main class="wrap">' + hero() + tabs() + tabBody() + '</main>' +
      App.tabbar('#/') +
      (App.rateSheet ? App.rateSheet.html() : '');
  }

  App.pages.public = {
    render: render,
    actions: {
      tab: function (el) { App.state.tab = el.dataset.tab; App.render(); }
    }
  };
})();
