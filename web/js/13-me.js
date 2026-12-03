/* =====================================================================
   13-me.js · 个人页（#/me）
   模块：个人页 · 成员侧
   ---------------------------------------------------------------------
   三组信息的语义必须分开，否则会被当成"许愿单"（文档 §5.3）：
   ① 过敏原 / 忌口 / 辣度上限 = 硬约束，永不进推荐
   ② 我喜欢 / 我不喜欢          = 软加权，封顶 ±0.10，只影响排序
   ③ 我的记录                  = 只给自己看
   ===================================================================== */
(function () {
  window.App = window.App || {};

  var ALLERGY_LIST = [
    ['seafood', '海鲜水产'], ['egg', '蛋类'], ['soy', '豆制品'], ['gluten', '麸质面食'],
    ['dairy', '乳制品'], ['nut', '花生坚果'], ['cilantro', '香菜'], ['mushroom', '蘑菇菌类']
  ];
  var DIET_LIST = [
    ['veg', '素食'], ['no_beef_mutton', '不吃牛羊'], ['no_offal', '不吃内脏'],
    ['no_spicy', '不吃辣'], ['no_seafood', '不吃水产'], ['no_cilantro', '不吃香菜']
  ];
  var TASTE_LIST = ['清淡', '家常', '下饭', '香辣', '重口', '酸甜', '油炸', '清爽'];

  function chips(list, selected, act, kind) {
    var U = App.util;
    return list.map(function (item) {
      var key = Array.isArray(item) ? item[0] : item;
      var label = Array.isArray(item) ? item[1] : item;
      var on = selected.indexOf(key) >= 0;
      var cls = on ? (kind === 'dislike' ? 'dis' : 'on') : '';
      var extra = kind ? ' data-kind="' + kind + '"' : '';
      return '<button class="chip ' + cls + '" data-act="' + act + '" data-key="' + key + '"' + extra + '>' + label + '</button>';
    }).join('');
  }

  function render() {
    var U = App.util, me = App.state.me;
    var spiceBtns = [0, 1, 2, 3].map(function (v) {
      return '<button class="chip ' + (me.spiceMax === v ? 'on' : '') + '" data-act="spice" data-v="' + v + '">' +
        (v === 0 ? '不吃辣' : v + ' 档') + '</button>';
    }).join('');

    return '' +
      '<header class="topbar"><div class="wrap topbar-in">' +
        '<div class="brand">我的<small>实名仅管理员可见，对外只显示昵称</small></div>' +
        '<button class="x" data-act="go" data-to="#/">×</button>' +
      '</div></header>' +
      '<main class="wrap">' +
        '<section class="card" style="padding:16px;margin:16px 0;display:flex;align-items:center;gap:14px">' +
          '<div class="avatar" style="width:54px;height:54px;font-size:20px">' + U.esc(me.initial) + '</div>' +
          '<div class="grow"><div class="name" style="font-size:17px">' + U.esc(me.nickname) + '</div>' +
            '<div class="sub">已实名注册 · 设备已绑定 · 评价对外匿名</div></div>' +
        '</section>' +
        '<div class="section-title">过敏原（硬约束，永不出现在推荐里）</div>' +
        '<div class="chips">' + chips(ALLERGY_LIST, me.allergies, 'toggle-allergy') + '</div>' +
        '<div class="section-title">忌口类别（硬约束）</div>' +
        '<div class="chips">' + chips(DIET_LIST, me.dietFlags, 'toggle-diet') + '</div>' +
        '<div class="section-title">辣度上限</div>' +
        '<div class="chips">' + spiceBtns + '</div>' +
        '<div class="section-title">我喜欢（只影响排序，不影响供餐）</div>' +
        '<div class="chips">' + chips(TASTE_LIST, me.tasteLikes, 'toggle-taste', 'like') + '</div>' +
        '<div class="section-title">我不太喜欢（只降权，不会不做）</div>' +
        '<div class="chips">' + chips(TASTE_LIST, me.tasteDislikes, 'toggle-taste', 'dislike') + '</div>' +
        '<div style="margin:20px 0 8px"><button class="btn primary" style="width:100%" data-act="save-me">' +
          (App.state.savedMe ? '已保存 ✓' : '保存我的偏好') + '</button></div>' +
        '<div class="section-title">我的记录</div>' +
        '<div class="card" style="padding:6px 14px">' +
          '<div class="kv"><span>我评过的菜</span><b>' + App.state.ratedDishIds.length + ' 道</b></div>' +
          '<div class="kv"><span>我的提名</span><b>2 个</b></div>' +
          '<div class="kv"><span>口味偏好填写</span><b>' + (me.tasteLikes.length + me.tasteDislikes.length) + ' 项</b></div>' +
        '</div>' +
        '<div class="demo-tip">演示版：偏好保存在本机；接入后端后写入 members 表</div>' +
      '</main>' + App.tabbar('#/me');
  }

  function toggle(arr, key) {
    var i = arr.indexOf(key);
    if (i >= 0) arr.splice(i, 1); else arr.push(key);
    App.state.savedMe = false;
  }

  App.pages.me = {
    render: render,
    actions: {
      'toggle-allergy': function (el) { toggle(App.state.me.allergies, el.dataset.key); App.render(); },
      'toggle-diet': function (el) { toggle(App.state.me.dietFlags, el.dataset.key); App.render(); },
      'toggle-taste': function (el) {
        var me = App.state.me;
        var isLike = el.dataset.kind === 'like';
        var list = isLike ? me.tasteLikes : me.tasteDislikes;
        var other = isLike ? me.tasteDislikes : me.tasteLikes;
        var val = el.dataset.key;
        var i = list.indexOf(val);
        if (i >= 0) { list.splice(i, 1); }
        else {
          list.push(val);
          var j = other.indexOf(val);
          if (j >= 0) other.splice(j, 1); // 喜欢与不喜欢互斥
        }
        App.state.savedMe = false;
        App.render();
      },
      'spice': function (el) { App.state.me.spiceMax = Number(el.dataset.v); App.state.savedMe = false; App.render(); },
      'save-me': async function () {
        var me = App.state.me;
        try {
          await App.api.saveMe({
            allergies: me.allergies, diet_flags: me.dietFlags, spice_max: me.spiceMax,
            taste_likes: me.tasteLikes, taste_dislikes: me.tasteDislikes
          });
          App.state.savedMe = true;
          App.util.toast('偏好已保存，明天开始生效');
        } catch (e) {
          App.util.toast('保存失败：' + e.message);
        }
        App.render();
      }
    }
  };
})();
