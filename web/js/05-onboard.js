/* =====================================================================
   05-onboard.js · 注册入口（邀请码 + 实名 + 忌口 + 口味）
   模块：注册向导 · 首次进入与 token 失效时显示
   ---------------------------------------------------------------------
   只在 USE_MOCK=false 且没有 token 时出现（演示模式不打扰）。
   设计约束（文档 F9）：
     · 40 秒填完：三步、每步最多 5 个可点选项，不强迫填
     · 真实姓名只有管理员可见，其它人只看到昵称
     · 同一台设备用原昵称再进一次 = 续签 token，不消耗邀请码
   ===================================================================== */
(function () {
  window.App = window.App || {};

  var ALLERGY = [
    ['seafood', '海鲜'], ['egg', '蛋类'], ['soy', '豆制品'], ['gluten', '麸质'],
    ['dairy', '奶制品'], ['nut', '花生坚果'], ['cilantro', '香菜'], ['mushroom', '菌菇']
  ];
  var TASTE = ['清淡', '家常', '酸甜', '香辣', '咸鲜', '重口', '软烂', '爽脆'];
  var SPICE = ['不吃辣', '微辣', '中辣', '都能吃'];

  var S = {
    step: 1,
    invite: '',
    real: '',
    nick: '',
    allergies: [],
    spice: 2,
    likes: [],
    dislikes: [],
    bus: '',
    err: ''
  };

  App.onboardState = S;

  /* ---------------- 设备标识 ---------------- */

  function deviceHash() {
    var k = 'dish_device';
    var v = null;
    try { v = localStorage.getItem(k); } catch (e) { /* 隐私模式 */ }
    if (!v || v.length < 8) {
      v = 'dev-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      try { localStorage.setItem(k, v); } catch (e) { /* 忽略 */ }
    }
    return v;
  }

  /* ---------------- 小组件 ---------------- */

  function dots() {
    var out = '';
    for (var i = 1; i <= 3; i++) {
      out += '<i style="display:inline-block;width:6px;height:6px;border-radius:50%;margin:0 3px;background:' +
        (i <= S.step ? 'var(--accent)' : '#e3ded6') + '"></i>';
    }
    return '<div style="text-align:center;margin-bottom:16px">' + out + '</div>';
  }

  function field(label, key, value, placeholder, maxlen) {
    return '<div style="margin-bottom:14px">' +
      '<div class="sub" style="margin-bottom:6px">' + label + '</div>' +
      '<input class="field" data-act="ob-input" data-k="' + key + '" value="' +
        App.util.esc(value || '') + '" placeholder="' + App.util.esc(placeholder || '') +
        '" maxlength="' + (maxlen || 20) + '" autocomplete="off">' +
      '</div>';
  }

  function chip(label, on, act, dataset, extraClass) {
    return '<button class="chip ' + (on ? 'on' : '') + (extraClass ? ' ' + extraClass : '') +
      '" data-act="' + act + '" ' + dataset + '>' + label + '</button>';
  }

  function stepOne() {
    return field('邀请码', 'invite', S.invite, '问管理员要，例如 SHQ-2026-W50', 40) +
      field('真实姓名', 'real', S.real, '只有管理员能看到', 20) +
      field('昵称', 'nick', S.nick, '其他邻居看到的名字，例如 小王03', 12);
  }

  function stepTwo() {
    var chips = ALLERGY.map(function (p) {
      return chip(p[1], S.allergies.indexOf(p[0]) >= 0, 'ob-allergy', 'data-k="' + p[0] + '"');
    }).join('');

    var spice = SPICE.map(function (label, i) {
      return chip(label, S.spice === i, 'ob-spice', 'data-v="' + i + '"');
    }).join('');

    return '<div class="sub" style="margin-bottom:10px">不吃的东西（可多选，做了也不会端给你）</div>' +
      '<div class="chips">' + chips + '</div>' +
      '<div class="section-title">能接受的辣度</div>' +
      '<div class="chips">' + spice + '</div>';
  }

  function stepThree() {
    function group(kind, list) {
      return TASTE.map(function (w) {
        return chip(w, list.indexOf(w) >= 0, 'ob-taste',
          'data-kind="' + kind + '" data-k="' + w + '"',
          kind === 'dislike' ? 'dis' : '');
      }).join('');
    }

    return '<div class="sub" style="margin-bottom:10px">喜欢的口味（最多 3 个，只影响推荐顺序）</div>' +
      '<div class="chips">' + group('like', S.likes) + '</div>' +
      '<div class="section-title">不太喜欢的口味</div>' +
      '<div class="chips">' + group('dislike', S.dislikes) + '</div>' +
      '<div class="sub" style="margin-top:14px">这道题可以跳过，之后在「我的」里也能改。</div>';
  }

  /* ---------------- 渲染 ---------------- */

  function render() {
    var body = S.step === 1 ? stepOne() : S.step === 2 ? stepTwo() : stepThree();

    var prev = S.step > 1
      ? '<button class="btn ghost" data-act="ob-prev">上一步</button>'
      : '';

    var next = S.step < 3
      ? '<button class="btn primary" data-act="ob-next"' + (S.bus ? ' disabled' : '') + '>下一步</button>'
      : '<button class="btn primary" data-act="ob-submit"' + (S.bus ? ' disabled' : '') + '>' +
        (S.bus ? '正在进入…' : '完成，进入食堂') + '</button>';

    var err = S.err
      ? '<div style="margin-top:12px;padding:10px 12px;border-radius:10px;background:#f6ecea;color:#a9553f;font-size:13px">' +
        App.util.esc(S.err) + '</div>'
      : '';

    var stepNames = ['身份', '忌口', '口味'];

    return '<div class="wrap" style="padding:36px 16px 40px;max-width:460px">' +
      '<div style="text-align:center;margin-bottom:22px">' +
        '<div class="name" style="font-size:20px">加入今日食堂</div>' +
        '<div class="sub" style="margin-top:6px">第 ' + S.step + '/3 步 · ' + stepNames[S.step - 1] + '，约 40 秒</div>' +
      '</div>' +
      dots() +
      '<div class="card" style="padding:18px">' + body + '</div>' +
      err +
      '<div style="display:flex;gap:10px;margin-top:16px">' + prev + next + '</div>' +
      '<div class="sub" style="text-align:center;margin-top:16px">真实姓名只有管理员能看到，对外只显示昵称</div>' +
      '</div>';
  }

  function show() {
    App.state.onboarding = true;
    var app = document.getElementById('app');
    if (app) app.innerHTML = render();
  }

  function repaint() {
    var app = document.getElementById('app');
    if (app) app.innerHTML = render();
  }

  /* ---------------- 动作 ---------------- */

  App.registerActions({
    'ob-input': function (el) {
      // 输入时不重绘，否则会丢焦点
      S[el.dataset.k] = el.value;
      S.err = '';
    },

    'ob-allergy': function (el) {
      var k = el.dataset.k;
      var i = S.allergies.indexOf(k);
      if (i >= 0) S.allergies.splice(i, 1); else S.allergies.push(k);
      repaint();
    },

    'ob-spice': function (el) {
      S.spice = Number(el.dataset.v);
      repaint();
    },

    'ob-taste': function (el) {
      var kind = el.dataset.kind;
      var w = el.dataset.k;
      var list = kind === 'like' ? S.likes : S.dislikes;
      var other = kind === 'like' ? S.dislikes : S.likes;

      var i = list.indexOf(w);
      if (i >= 0) {
        list.splice(i, 1);
      } else {
        if (list.length >= 3) {
          S.err = '最多选 3 个，先取消一个吧';
          repaint();
          return;
        }
        list.push(w);
        // 喜欢与不喜欢互斥
        var j = other.indexOf(w);
        if (j >= 0) other.splice(j, 1);
      }
      S.err = '';
      repaint();
    },

    'ob-prev': function () {
      if (S.step > 1) S.step -= 1;
      S.err = '';
      repaint();
    },

    'ob-next': function () {
      if (S.step === 1) {
        S.invite = String(S.invite || '').trim().toUpperCase();
        S.real = String(S.real || '').trim();
        S.nick = String(S.nick || '').trim();

        if (S.invite.length < 4) { S.err = '请填写邀请码'; repaint(); return; }
        if (S.real.length < 2) { S.err = '真实姓名至少 2 个字'; repaint(); return; }
        if (!S.nick) { S.err = '给自己起个昵称吧'; repaint(); return; }
        if (S.nick.length > 12) { S.err = '昵称最多 12 个字'; repaint(); return; }
      }
      S.step += 1;
      S.err = '';
      repaint();
    },

    'ob-submit': async function () {
      if (S.bus) return;
      S.bus = true;
      S.err = '';
      repaint();

      try {
        await App.api.register({
          invite_code: String(S.invite).trim().toUpperCase(),
          real_name: String(S.real).trim(),
          nickname: String(S.nick).trim(),
          device_hash: deviceHash(),
          allergies: S.allergies,
          diet_flags: [],
          spice_max: S.spice,
          taste_likes: S.likes,
          taste_dislikes: S.dislikes
        });

        S.bus = false;
        App.state.onboarding = false;
        await App.boot();
      } catch (e) {
        S.bus = false;
        S.err = e.message || '进不去，请稍后再试';
        repaint();
      }
    }
  });

  App.onboard = { show: show, render: render };
})();
