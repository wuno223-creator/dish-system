/* =====================================================================
   _shared/constants.ts · 枚举与文案
   ---------------------------------------------------------------------
   这些值是前后端共用的"词表"，改动必须同步：
     web/js/13-me.js（个人页选项）、db/seed/*.csv（食材过敏原类别）、
     docs/api-contract.md（接口取值）。
   ===================================================================== */

/** 8 类过敏原（类别制，不让居民在 90 项食材里逐个勾） */
export const ALLERGY_CATS = [
  'seafood', 'egg', 'soy', 'gluten', 'dairy', 'nut', 'cilantro', 'mushroom',
] as const;

export const ALLERGY_LABEL: Record<string, string> = {
  seafood: '海鲜',
  egg: '蛋类',
  soy: '豆制品',
  gluten: '麸质',
  dairy: '奶制品',
  nut: '花生坚果',
  cilantro: '香菜',
  mushroom: '菌菇',
};

/** 8 个口味词（软加权，仅影响排序） */
export const TASTE_WORDS = [
  '清淡', '家常', '酸甜', '香辣', '咸鲜', '重口', '软烂', '爽脆',
] as const;

/** 硬约束：饮食禁忌 */
export const DIET_FLAGS = [
  'veg', 'no_beef_mutton', 'no_offal', 'no_spicy', 'no_seafood',
] as const;

export const DIET_LABEL: Record<string, string> = {
  veg: '素食',
  no_beef_mutton: '不吃牛羊',
  no_offal: '不吃内脏',
  no_spicy: '不吃辣',
  no_seafood: '不吃海鲜',
};

/** 评分标签（与 web/js/11-rate.js 的 TAGS 必须一致） */
export const RATE_TAGS = [
  '太咸', '太淡', '太油', '太辣', '太硬', '太烂', '量少', '不合口味', '凉了',
] as const;

export const DISH_TYPES = ['meat', 'veg', 'soup', 'staple'] as const;
export const DISH_TYPE_LABEL: Record<string, string> = {
  meat: '荤菜', veg: '素菜', soup: '汤', staple: '主食',
};

export const PLAN_TYPES = [
  'plan_default', 'budget', 'nutrition', 'popular', 'custom',
] as const;

export const ROLES = ['member', 'aunt', 'admin', 'committee'] as const;

/** 厨房端（可看过敏原人数明细） */
export const STAFF_ROLES = ['aunt', 'admin', 'committee'] as const;

export function isStaff(role: string): boolean {
  return (STAFF_ROLES as readonly string[]).includes(role);
}

/** 留言板敏感词（M5 用，先集中放这里便于运营替换） */
export const BLOCK_WORDS = ['傻', '垃圾', '难吃死了', '恶心'];
