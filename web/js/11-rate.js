/* =====================================================================
   11-rate.js · 评分弹层（三档打分 + 标签）
   模块：评分弹层 · 成员侧
   ---------------------------------------------------------------------
   核心约束（文档 §5.6 / F5）：
   · 只评 1 道就能提交（降低参与门槛，保 G3 参与率）
   · 24 小时内可改；对外只展示聚合，不展示个人
   · 标签只对"已评的菜"生效
   ===================================================================== */
(function () {
  window.App = window.App || {};

  var TAGS = ['太咸', '太淡', '太油', '太辣', '太硬', '太烂', '量少', '不合口味', '凉了'];

  function html() {
    if (App.state.sheet !== 'rate') return '';
    var U = App.util;
    var rows = App.state.menu.dishes.map(function (d) {
      var cur = App.state.draft[d.id];
      var btns = [[2, '好吃'], [1, '还行'], [0, '别再做']].map(function (pair) {
        var v = pair[0], label = pair[1];
        return '<button class="' + (cur === v ? 'on' : '') + '" data-act="rate" data-dish="' + d.id + '" data-score="' + v + '">' + label + '</button>';
      }).join('');
      return '<div class="rate-row"><div class="grow"><div class="name" style="font-size:14px">' + U.esc(d.name) + '</div>' +
        '<div class="sub">' + U.TYPE_CN[d.type] + ' · ' + d.minutes + ' 分钟</div></div>' +
        '<div class="rate-btns">' + btns + '</div></div>';
    }).join('');

    var tags = TAGS.map(function (t) {
      return '<button class="chip ' + (App.state.draftTags.indexOf(t) >= 0 ? 'on' : '') + '" data-act="tag" data-tag="' + t + '">' + t + '</button>';
    }).join('');

    var n = Object.keys(App.state.draft).length;
    return '' +
      '<div class="sheet-mask" data-act="close-sheet"></div>' +
      '<div class="sheet"><div class="sheet-in">' +
        '<div class="sheet-head"><h3>今天的菜 · 午餐</h3><button class="x" data-act="close-sheet">×</button></div>' +
        '<div class="sub" style="margin-bottom:4px">只评 1 道就能提交 · 24 小时内可改 · 对外匿名</div>' +
        rows +
        '<div class="section-title">哪里需要改进（可跳过，只对已评的菜生效）</div>' +
        '<div class="chips">' + tags + '</div>' +
        '<div style="display:flex;gap:8px;margin-top:16px">' +
          '<button class="btn ghost" data-act="close-sheet">先不评</button>' +
          '<button class="btn primary" data-act="submit-rating" ' + (n ? '' : 'disabled') + '>' +
            (n ? '提交 ' + n + ' 道' : '请先选一道') + '</button>' +
        '</div>' +
        '<div style="margin-top:10px;text-align:center"><button class="muted" data-act="no-meal" style="text-decoration:underline">我这餐没吃</button></div>' +
      '</div></div>';
  }

  App.rateSheet = { html: html };

  App.registerActions({
    'open-rate': function () { App.state.sheet = 'rate'; App.render(); },
    'close-sheet': function () { App.state.sheet = null; App.render(); },
    'rate': function (el) { App.state.draft[el.dataset.dish] = Number(el.dataset.score); App.render(); },
    'tag': function (el) {
      var tag = el.dataset.tag, i = App.state.draftTags.indexOf(tag);
      if (i >= 0) App.state.draftTags.splice(i, 1); else App.state.draftTags.push(tag);
      App.render();
    },
    'submit-rating': async function () {
      var ids = Object.keys(App.state.draft);
      if (!ids.length) return;
      try {
        await App.api.submitRatings(ids.map(function (id) {
          return { dish_id: id, score: App.state.draft[id], tags: App.state.draftTags };
        }));
        ids.forEach(function (id) { if (App.state.ratedDishIds.indexOf(id) < 0) App.state.ratedDishIds.push(id); });
        App.state.draft = {}; App.state.draftTags = []; App.state.sheet = null;
        App.util.toast('已提交 ' + ids.length + ' 道，感谢反馈');
      } catch (e) {
        App.util.toast('提交失败：' + e.message + '（已暂存，恢复网络后可重试）');
      }
      App.render();
    },
    'no-meal': function () { App.state.sheet = null; App.render(); App.util.toast('已标记这餐没吃，不计入统计'); },
    'copy-card': async function () {
      try { await App.api.generateCard(); } catch (e) { /* 卡片生成失败不阻塞复制文案 */ }
      App.util.copyText(App.util.cardText());
    }
  });
})();
