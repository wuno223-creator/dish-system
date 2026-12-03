/* =====================================================================
   01-mock.js · 演示数据（Mock 与真接口的字段必须逐字一致）
   所有者：B（技术）  但字段命名以 docs/api-contract.md 为准，改数据不改结构
   ---------------------------------------------------------------------
   规则：这里只放"后端会返回什么"，不放任何界面文案。
   界面要加字段，先改契约，再改这里，最后改页面 —— 顺序错了就会联调爆炸。
   ===================================================================== */
(function () {
  window.App = window.App || {};

  App.mock = {
    settings: { msgBoardEnabled: false, msgRetentionDays: 7 },

    me: {
      id: 'mbr_demo01',
      nickname: '小王03',
      initial: '王',
      allergies: ['cilantro'],
      dietFlags: [],
      spiceMax: 2,
      tasteLikes: ['清淡', '家常'],
      tasteDislikes: ['香辣', '重口']
    },

    menu: {
      date: '2026-12-03',
      weekday: '周四',
      meal: 'lunch',
      planType: 'plan_default',
      totalMinutes: 95,
      costLevel: 2,
      publishedAt: '08:45',
      dishes: [
        { id: 'dsh_012', name: '清蒸鲈鱼', type: 'meat', minutes: 25, score: 4.6, n: 18, good: 12, ok: 5, no: 1, spicy: 0 },
        { id: 'dsh_010', name: '蒜苗回锅肉', type: 'meat', minutes: 30, score: 3.9, n: 17, good: 8, ok: 6, no: 3, spicy: 2 },
        { id: 'dsh_025', name: '蒜蓉西兰花', type: 'veg', minutes: 12, score: 4.2, n: 16, good: 10, ok: 4, no: 2, spicy: 0 },
        { id: 'dsh_021', name: '醋溜土豆丝', type: 'veg', minutes: 12, score: 4.4, n: 19, good: 13, ok: 5, no: 1, spicy: 1 },
        { id: 'dsh_035', name: '紫菜蛋花汤', type: 'soup', minutes: 8, score: 4.0, n: 15, good: 9, ok: 4, no: 2, spicy: 0 }
      ]
    },

    board: [
      { dish: '可乐鸡翅', votes: 12, by: '小林', status: 'trial' },
      { dish: '干煸豆角', votes: 9, by: '阿浩', status: 'active' },
      { dish: '香煎罗非鱼', votes: 7, by: '小陈', status: 'active' },
      { dish: '地三鲜', votes: 5, by: '小周', status: 'active' }
    ],

    messages: [
      { dish: '清蒸鲈鱼', items: [{ text: '今天的鱼很嫩，姜丝再多点更好', t: '12:52' }] },
      { dish: '蒜苗回锅肉', items: [{ text: '有点咸，但很下饭', t: '12:48' }] },
      { dish: '醋溜土豆丝', items: [{ text: '酸度刚好，希望多做', t: '12:41' }] }
    ],

    stock: [
      { cat: '蔬菜', items: ['菜心', '小白菜', '番茄', '土豆', '青椒', '茄子'] },
      { cat: '肉类', items: ['排骨', '鸡腿', '猪梅肉', '肉末'] },
      { cat: '水产', items: ['鲈鱼', '虾', '紫菜'] },
      { cat: '蛋豆', items: ['鸡蛋', '豆腐', '豆干'] }
    ],

    basket: ['菜心', '番茄', '土豆', '鸡蛋', '排骨', '鸡腿', '猪梅肉', '肉末', '鲈鱼', '紫菜']
  };

  /* 本地覆盖：让演示时改过的偏好能刷新后保留 */
  App.mock.loadMe = function () {
    var base = App.mock.me;
    try {
      var saved = JSON.parse(localStorage.getItem('me_demo') || '{}');
      return Object.assign({}, base, saved);
    } catch (e) {
      return Object.assign({}, base);
    }
  };

  App.mock.saveMe = function (patch) {
    var me = Object.assign(App.mock.loadMe(), patch);
    localStorage.setItem('me_demo', JSON.stringify(me));
    return me;
  };
})();
