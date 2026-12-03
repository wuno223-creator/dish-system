/* =====================================================================
   02-api.js · 数据访问层（前端唯一出口）
   模块：数据访问层 · 前端唯一的 fetch 出口
   ---------------------------------------------------------------------
   约定：
   1. 页面层只调用 App.api.xxx()，永不直接 fetch；
   2. 每个方法签名与 docs/api-contract.md 一一对应；
   3. 接口返回 snake_case，这里统一转成页面用的 camelCase（适配器集中在这一个文件）；
   4. 统一拆包 { ok, data, error }，错误抛 Error 供页面 catch 后 toast；
   5. 所有请求带超时（AbortController），避免弱网下白屏。
   ===================================================================== */
(function () {
  window.App = window.App || {};

  var M = function () { return App.mock; };

  /* ---------------- token ---------------- */

  function tokenKey() { return App.config.TOKEN_KEY || 'dish_token'; }

  function getToken() {
    try { return localStorage.getItem(tokenKey()) || ''; } catch (e) { return ''; }
  }

  function setToken(t) {
    try {
      if (t) localStorage.setItem(tokenKey(), t);
      else localStorage.removeItem(tokenKey());
    } catch (e) { /* 隐私模式下忽略 */ }
  }

  function authHeader() {
    var t = getToken();
    return t ? { Authorization: 'Bearer ' + t } : {};
  }

  /* ---------------- 适配器：后端 snake_case → 页面 camelCase ---------------- */

  function hhmm(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  function adaptDish(d) {
    var s = d.stats || {};
    return {
      id: d.id,
      name: d.name,
      type: d.dish_type,
      minutes: d.prep_minutes,
      // 库里是 0-2 分，页面显示 5 分制
      score: s.avg_score == null ? null : Math.round(s.avg_score * 25) / 10,
      n: s.sample_size || 0,
      good: s.good || 0,
      ok: s.ok || 0,
      no: s.no || 0,
      spicy: d.spice_level || 0,
      tags: d.taste_tags || [],
      risk: d.risk || [],
      enough: (s.sample_size || 0) >= (App.config.MIN_SAMPLE || 8)
    };
  }

  function adaptMenu(raw) {
    if (!raw) return null;
    return {
      date: raw.date,
      weekday: raw.weekday,
      meal: raw.meal,
      planType: raw.plan_type,
      totalMinutes: raw.total_minutes,
      costLevel: raw.cost_level,
      publishedAt: hhmm(raw.published_at),
      dishes: (raw.dishes || []).map(adaptDish),
      personalHints: raw.personal_hints || []
    };
  }

  function adaptMe(raw) {
    if (!raw) return null;
    return {
      id: raw.id,
      nickname: raw.nickname,
      initial: raw.initial || String(raw.nickname || '?').slice(0, 1),
      allergies: raw.allergies || [],
      dietFlags: raw.diet_flags || [],
      spiceMax: raw.spice_max == null ? 3 : raw.spice_max,
      tasteLikes: raw.taste_likes || [],
      tasteDislikes: raw.taste_dislikes || []
    };
  }

  function adaptBoard(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.map(function (x) {
      return { dish: x.dish, votes: x.votes, by: x.by, status: x.status };
    });
  }

  /* ---------------- 请求 ---------------- */

  function unwrap(body) {
    if (!body || body.ok === false) {
      var err = new Error((body && body.error) || '请求失败');
      err.status = body && body.status;
      throw err;
    }
    return body.data;
  }

  async function request(path, opts) {
    opts = opts || {};
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, App.config.TIMEOUT_MS) : null;
    try {
      var r = await fetch(App.config.API_BASE + path, {
        method: opts.method || 'GET',
        headers: Object.assign({ 'Content-Type': 'application/json' }, authHeader(), opts.headers || {}),
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: ctrl ? ctrl.signal : undefined
      });

      var body = null;
      try { body = await r.json(); } catch (e) { body = null; }

      if (!body) throw new Error('服务暂时不可用，请稍后再试');

      // token 失效：清掉本地 token，让页面回到入口
      if (!body.ok && (r.status === 401 || body.error === '请重新进入页面')) {
        setToken('');
        App.state && (App.state.me = null);
      }
      return unwrap(body);
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('网络有点慢，请再试一次');
      throw e;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function todayOf() {
    var m = App.state && App.state.menu;
    return m && m.date ? m.date : new Date().toISOString().slice(0, 10);
  }

  function mealOf() {
    var m = App.state && App.state.menu;
    return (m && m.meal) || 'lunch';
  }

  /* ---------------- 对外方法 ---------------- */

  App.api = {
    /* 注册 / 身份 */
    async register(payload) {
      var data = App.config.USE_MOCK
        ? { member_id: 'mbr_demo01', nickname: payload.nickname, token: 'demo' }
        : await request('/auth/register', { method: 'POST', body: payload });
      setToken(data.token);
      return data;
    },

    async getMe() {
      if (App.config.USE_MOCK) return M().loadMe();
      return adaptMe(await request('/members/me'));
    },

    async saveMe(patch) {
      if (App.config.USE_MOCK) return M().saveMe(patch);
      // patch 允许两种写法：camelCase（页面）与 snake_case（契约）
      var body = {};
      if (patch.allergies !== undefined) body.allergies = patch.allergies;
      if (patch.diet_flags !== undefined) body.diet_flags = patch.diet_flags;
      if (patch.dietFlags !== undefined) body.diet_flags = patch.dietFlags;
      if (patch.spice_max !== undefined) body.spice_max = patch.spice_max;
      if (patch.spiceMax !== undefined) body.spice_max = patch.spiceMax;
      if (patch.taste_likes !== undefined) body.taste_likes = patch.taste_likes;
      if (patch.tasteLikes !== undefined) body.taste_likes = patch.tasteLikes;
      if (patch.taste_dislikes !== undefined) body.taste_dislikes = patch.taste_dislikes;
      if (patch.tasteDislikes !== undefined) body.taste_dislikes = patch.tasteDislikes;
      return adaptMe(await request('/members/me', { method: 'PATCH', body: body }));
    },

    /* GET /menu/today */
    async getToday() {
      if (App.config.USE_MOCK) return M().menu;
      return adaptMenu(await request('/menu/today'));
    },

    /* GET /nominations?week=current */
    async getBoard() {
      if (App.config.USE_MOCK) return M().board;
      return adaptBoard(await request('/nominations?week=current'));
    },

    /* POST /ratings  items: [{ dish_id|id, score, tags, ate, comment }] */
    async submitRatings(items) {
      if (App.config.USE_MOCK) return { saved: items.length };
      var payload = {
        date: todayOf(),
        meal: mealOf(),
        items: items.map(function (x) {
          return {
            dish_id: x.dish_id || x.id,
            ate: x.ate === undefined ? true : x.ate,
            score: x.score,
            tags: x.tags || [],
            comment: x.comment || ''
          };
        })
      };
      return await request('/ratings', { method: 'POST', body: payload });
    },

    /* PATCH /ratings/:id */
    async patchRating(id, patch) {
      if (App.config.USE_MOCK) return patch;
      return await request('/ratings/' + encodeURIComponent(id), { method: 'PATCH', body: patch });
    },

    /* POST /menu  dishes: [{ name, dish_type, prep_minutes }] */
    async publishMenu(dishes) {
      if (App.config.USE_MOCK) return { ok: true, cardId: 'card_demo' };
      return await request('/menu', {
        method: 'POST',
        body: { meal: mealOf(), dishes: dishes }
      });
    },

    /* POST /cards/generate */
    async generateCard(date, meal) {
      if (App.config.USE_MOCK) return { ok: true };
      return await request('/cards/generate', {
        method: 'POST',
        body: { type: 'menu_card', date: date || todayOf(), meal: meal || mealOf() }
      });
    },

    /* POST /stock  items: 食材名数组 */
    async submitStock(date, meal, items) {
      if (App.config.USE_MOCK) return { saved: items.length };
      return await request('/stock', {
        method: 'POST',
        body: { date: date, meal_scope: meal, ingredient_names: items }
      });
    },

    /* POST /leftovers */
    async submitLeftover(payload) {
      if (App.config.USE_MOCK) {
        await new Promise(function (r) { setTimeout(r, 120); });
        return { ok: true };
      }
      return await request('/leftovers', { method: 'POST', body: payload });
    },

    /* POST /nominations/vote */
    async vote(dishName) {
      if (App.config.USE_MOCK) return { votes: 1 };
      return await request('/nominations/vote', { method: 'POST', body: { dish_name: dishName } });
    },

    /* token 管理（注册向导 / 退出用） */
    getToken: getToken,
    setToken: setToken,
    authHeader: authHeader,
    adaptMenu: adaptMenu,
    adaptMe: adaptMe
  };
})();
