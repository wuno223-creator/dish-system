/* =====================================================================
   14-aunt.js · 厨房工作台（#/aunt）
   模块：厨房工作台 · 运营侧
   ---------------------------------------------------------------------
   目标（文档 F11 / G10）：她每天全部操作 ≤3 分钟
   · 常用采购篮 / 按昨天改 → 食材录入 ≤1 分钟
   · 默认方案确认制 （命中 ≥4 道直接给确认卡，不让她在 3 套里挑）
   · 只处理"缺主料"的格子，其余默认通过
   · 发布后 3 秒标记剩菜（唯一的额外动作，换回最客观的信号）
   ===================================================================== */
(function () {
  window.App = window.App || {};

  function pinView() {
    return '' +
      '<header class="topbar"><div class="wrap topbar-in"><div class="brand">厨房工作台<small>需要 6 位口令</small></div>' +
        '<button class="x" data-act="go" data-to="#/">×</button></div></header>' +
      '<main class="wrap">' +
        '<section class="card" style="padding:20px;margin-top:20px">' +
          '<div class="name">口令进入</div>' +
          '<div class="sub" style="margin-bottom:12px">演示口令：123456（每日失败 5 次将锁定 1 小时）</div>' +
          '<input id="pin" class="field" inputmode="numeric" maxlength="6" placeholder="输入 6 位口令">' +
          '<div style="margin-top:12px"><button class="btn primary" style="width:100%" data-act="unlock">进入工作台</button></div>' +
        '</section>' +
      '</main>' + App.tabbar('#/aunt');
  }

  function stockView() {
    var U = App.util;
    var groups = App.mock.stock.map(function (g) {
      return '<div class="section-title">' + g.cat + '</div><div class="chips">' +
        g.items.map(function (n) {
          return '<button class="chip ' + (App.state.selected.has(n) ? 'on' : '') + '" data-act="toggle-stock" data-name="' + U.esc(n) + '">' + U.esc(n) + '</button>';
        }).join('') + '</div>';
    }).join('');
    var n = App.state.selected.size;
    return '' +
      '<header class="topbar"><div class="wrap topbar-in"><div class="brand">厨房工作台<small>周四 · 午餐 · 目标 ≤3 分钟</small></div>' +
        '<button class="x" data-act="go" data-to="#/">×</button></div></header>' +
      '<main class="wrap">' +
        '<section class="card" style="padding:14px;margin:16px 0">' +
          '<div class="name">常用采购篮</div>' +
          '<div class="sub">按近 30 天采购组合自动生成，一键勾选</div>' +
          '<div class="chips" style="margin-top:10px">' +
            '<button class="pill" data-act="basket">常规荤素篮 · 12 项</button>' +
            '<button class="pill" data-act="yesterday">按昨天改</button>' +
          '</div>' +
        '</section>' +
        '<div class="section-title">今天到手食材 <span style="color:var(--accent)">已选 ' + n + ' 项</span></div>' +
        groups +
        '<div style="position:sticky;bottom:calc(72px + env(safe-area-inset-bottom));margin:18px 0 6px">' +
          '<button class="btn primary" style="width:100%" data-act="gen-plan" ' + (n < 5 ? 'disabled' : '') + '>' +
            (n < 5 ? '至少勾 5 项食材' : '生成今日默认方案') + '</button>' +
        '</div>' +
        '<div class="demo-tip">周计划匹配 ≥4 道时直接给确认卡，不让你在 3 套方案里挑</div>' +
      '</main>' + App.tabbar('#/aunt');
  }

  function confirmView() {
    var U = App.util, p = App.state.defaultPlan;
    var rows = p.dishes.map(function (d) {
      return '<div class="rate-row"><div class="grow"><div class="name" style="font-size:14px">' + U.esc(d.name) + '</div>' +
        '<div class="sub">' + U.TYPE_CN[d.type] + ' · ' + d.minutes + ' 分钟' + (d.hit ? ' · 主料已到手' : ' · 缺主料') + '</div></div>' +
        (d.hit ? '<span class="badge">命中</span>' : '<button class="pill" data-act="swap">换一道</button>') +
      '</div>';
    }).join('');

    var leftover = App.state.leftoverMarked
      ? '<div class="notice" style="margin-top:14px"><b>已记录剩菜情况</b><br>谢谢，这个信号比打分更准。</div>'
      : '<div class="card" style="padding:14px;margin-top:14px">' +
          '<div class="name" style="font-size:14px">昨晚剩菜多吗？<span class="sub">（3 秒，可跳过）</span></div>' +
          '<div class="chips" style="margin-top:10px">' +
            '<button class="chip" data-act="leftover" data-level="none">基本没剩</button>' +
            '<button class="chip" data-act="leftover" data-level="normal">正常</button>' +
            '<button class="chip" data-act="leftover" data-level="much">剩很多</button>' +
          '</div>' +
        '</div>';

    return '' +
      '<header class="topbar"><div class="wrap topbar-in"><div class="brand">确认今日菜单<small>按周计划执行 · 命中 ' + p.hits + '/5</small></div>' +
        '<button class="x" data-act="go" data-to="#/">×</button></div></header>' +
      '<main class="wrap">' +
        '<section class="card" style="padding:6px 14px;margin:16px 0">' + rows + '</section>' +
        '<div class="card" style="padding:14px">' +
          '<div class="kv"><span>总备菜工时</span><b>' + p.minutes + ' 分钟（上限 100）</b></div>' +
          '<div class="kv"><span>荤素结构</span><b>2 荤 2 素 1 汤 ✓</b></div>' +
          '<div class="kv"><span>成本档</span><b>人均 2（上限 2）</b></div>' +
          '<div class="kv"><span>忌口校验</span><b style="color:var(--green)">无冲突</b></div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;margin-top:16px">' +
          '<button class="btn ghost" data-act="back-edit">返回改食材</button>' +
          '<button class="btn primary" data-act="publish" style="flex:1">' + (App.state.published ? '已发布 ✓' : '一键发布') + '</button>' +
        '</div>' +
        (App.state.published ?
          '<div class="notice" style="margin-top:14px"><b>转发卡片已生成</b><br>复制文案贴到微信群即可，约 20 秒。</div>' +
          '<div style="margin-top:10px"><button class="btn ghost" style="width:100%" data-act="copy-card">复制菜单文案</button></div>' +
          leftover : '') +
        '<div class="demo-tip">发布后系统自动记录 dish_sources=plan，用于统计执行率 G8</div>' +
      '</main>' + App.tabbar('#/aunt');
  }

  function render() {
    if (!App.state.auntUnlocked) return pinView();
    if (App.state.defaultPlan) return confirmView();
    return stockView();
  }

  App.pages.aunt = {
    render: render,
    actions: {
      'unlock': function () {
        var pin = document.getElementById('pin');
        if (pin && pin.value === '123456') { App.state.auntUnlocked = true; App.render(); }
        else App.util.toast('口令不对（演示口令 123456）');
      },
      'basket': function () {
        App.mock.basket.forEach(function (n) { App.state.selected.add(n); });
        App.util.toast('已勾选 10 项常用食材');
        App.render();
      },
      'yesterday': function () {
        App.mock.basket.slice(0, 9).forEach(function (n) { App.state.selected.add(n); });
        App.util.toast('已复制昨日清单，请增删');
        App.render();
      },
      'toggle-stock': function (el) {
        var n = el.dataset.name;
        if (App.state.selected.has(n)) App.state.selected.delete(n); else App.state.selected.add(n);
        App.render();
      },
      'gen-plan': function () {
        App.state.defaultPlan = {
          hits: 4,
          minutes: 95,
          dishes: [
            { name: '清蒸鲈鱼', type: 'meat', minutes: 25, hit: true },
            { name: '蒜苗回锅肉', type: 'meat', minutes: 30, hit: true },
            { name: '蒜蓉西兰花', type: 'veg', minutes: 12, hit: true },
            { name: '醋溜土豆丝', type: 'veg', minutes: 12, hit: true },
            { name: '番茄蛋汤', type: 'soup', minutes: 10, hit: false }
          ]
        };
        App.render();
      },
      'swap': function () { App.util.toast('已替换为「紫菜蛋花汤」（安全汤品）'); },
      'back-edit': function () { App.state.defaultPlan = null; App.render(); },
      'publish': async function () {
        if (App.state.published) return;
        try {
          // 后端按菜名解析菜品，没有的自动建为 source=aunt 的新菜
          await App.api.publishMenu(App.state.defaultPlan.dishes.map(function (d) {
            return { name: d.name, dish_type: d.type, prep_minutes: d.minutes };
          }));
          await App.api.submitStock(App.state.menu.date, 'lunch', Array.from(App.state.selected));
          App.state.published = true;
          App.util.toast('已发布，转发卡片已生成');
        } catch (e) {
          App.util.toast('发布失败：' + e.message);
        }
        App.render();
      },
      'leftover': async function (el) {
        var level = el.dataset.level;
        App.state.leftoverMarked = true;
        App.render();
        try { await App.api.submitLeftover({ date: App.state.menu.date, meal: 'lunch', level: level }); }
        catch (e) { /* 非阻塞：标记失败不影响主流程 */ }
      }
    }
  };
})();
