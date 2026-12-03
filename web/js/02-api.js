/* =====================================================================
   02-api.js · 数据访问层（前端唯一出口）
   模块：数据访问层 · 前端唯一的 fetch 出口
   ---------------------------------------------------------------------
   约定：
   1. 页面层只调用 App.api.xxx()，永不直接 fetch；
   2. 每个方法签名与 docs/api-contract.md 一一对应，返回 data 本体；
   3. 统一拆包 { ok, data, error }，错误抛 Error 供页面 catch 后 toast；
   4. 所有请求带超时（AbortController），避免弱网下白屏。
   ===================================================================== */
(function () {
  window.App = window.App || {};

  var M = function () { return App.mock; };

  function authHeader() {
    var t = localStorage.getItem('token_demo');
    return t ? { Authorization: 'Bearer ' + t } : {};
  }

  function unwrap(body) {
    if (!body || body.ok === false) throw new Error((body && body.error) || '请求失败');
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
      return unwrap(await r.json());
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  App.api = {
    /* GET /api/menu/today */
    async getToday() {
      if (App.config.USE_MOCK) return M().menu;
      return request('/api/menu/today');
    },

    /* GET /api/nominations?week=current */
    async getBoard() {
      if (App.config.USE_MOCK) return M().board;
      return request('/api/nominations?week=current');
    },

    /* GET /api/members/me */
    async getMe() {
      if (App.config.USE_MOCK) return M().loadMe();
      return request('/api/members/me');
    },

    /* PATCH /api/members/me */
    async saveMe(patch) {
      if (App.config.USE_MOCK) return M().saveMe(patch);
      return request('/api/members/me', { method: 'PATCH', body: patch });
    },

    /* POST /api/ratings  payload: [{ dish_id, score, tags }] */
    async submitRatings(payload) {
      if (App.config.USE_MOCK) return { ok: true, saved: payload.length };
      return request('/api/ratings', { method: 'POST', body: payload });
    },

    /* POST /api/menu */
    async publishMenu(dishIds) {
      if (App.config.USE_MOCK) return { ok: true, cardId: 'card_demo' };
      return request('/api/menu', { method: 'POST', body: { meal: 'lunch', dish_ids: dishIds } });
    },

    /* POST /api/cards/generate */
    async generateCard() {
      if (App.config.USE_MOCK) return { ok: true };
      return request('/api/cards/generate', { method: 'POST' });
    },

    /* POST /api/stock （幂等：同餐重提为覆盖，见契约 v1.1） */
    async submitStock(date, meal, items) {
      if (App.config.USE_MOCK) return { ok: true, saved: items.length };
      return request('/api/stock', { method: 'POST', body: { date: date, meal: meal, items: items } });
    },

    /* POST /api/nominations/:id/vote */
    async vote(dishName) {
      if (App.config.USE_MOCK) return { ok: true, votes: 1 };
      return request('/api/nominations/vote', { method: 'POST', body: { dish_name: dishName } });
    },

    /* POST /api/leftovers  body: { date, meal, level: 'none'|'normal'|'much' } */
    async submitLeftover(payload) {
      if (App.config.USE_MOCK) { await new Promise(function (r) { setTimeout(r, 120); }); return { ok: true }; }
      return request('/api/leftovers', { method: 'POST', body: payload });
    },

    authHeader: authHeader
  };
})();
