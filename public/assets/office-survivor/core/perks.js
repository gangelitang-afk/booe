// core/perks.js — 24 Roguelite Perks across 4 Rarity Tiers (White / Blue / Purple / Gold)

import { getWorkstationRank, isPromotionLevel } from './config.js';

export const PERK_CATEGORIES = {
  attack: { label: '普攻强化', color: '#058541', bg: 'rgba(255,255,255,0.78)' },
  toilet: { label: '带薪如厕 · 防', color: '#0E7490', bg: 'rgba(255,255,255,0.78)' },
  coffee: { label: '冰美式 · 攻', color: '#B45309', bg: 'rgba(255,255,255,0.78)' },
  blame:  { label: '非我负责 · 辅', color: '#1D4ED8', bg: 'rgba(255,255,255,0.78)' },
  util:   { label: '通用摸鱼', color: '#6D28D9', bg: 'rgba(255,255,255,0.78)' }
};

export const RARITY_META = {
  white:  { label: '白 · 普通', order: 1 },
  blue:   { label: '蓝 · 精良', order: 2 },
  purple: { label: '紫 · 史诗', order: 3 },
  gold:   { label: '金 · 传说大技', order: 4 }
};

export const PERKS = [
  // ================= WHITE (7 · 基础数值/减CD) =================
  {
    id: 'rapid_type',
    name: '机械键盘手速',
    icon: '⚡',
    category: 'attack',
    rarity: 'white',
    maxLevel: 4,
    desc: () => '普攻射速 +15%，基础伤害 +14%'
  },
  {
    id: 'slow_reply',
    name: '已读震慑',
    icon: '🧊',
    category: 'attack',
    rarity: 'white',
    maxLevel: 3,
    desc: () => '命中使敌人减速 20%，克制 B 列高速加急需求'
  },
  {
    id: 'toilet_dur',
    name: '深度带薪摸鱼',
    icon: '🚽',
    category: 'toilet',
    rarity: 'white',
    maxLevel: 3,
    desc: () => '「带薪如厕」格子暂停时长 +1.2 秒'
  },
  {
    id: 'toilet_cd',
    name: '肠胃活跃',
    icon: '⏱️',
    category: 'toilet',
    rarity: 'white',
    maxLevel: 3,
    desc: () => '「带薪如厕」冷却时间缩短 18%'
  },
  {
    id: 'coffee_dur',
    name: '超大杯加冰',
    icon: '🥤',
    category: 'coffee',
    rarity: 'white',
    maxLevel: 3,
    desc: () => '「冰美式」兴奋剂持续 +1.5 秒，期间伤害再 +20%'
  },
  {
    id: 'coffee_cd',
    name: '瑞幸买一送一',
    icon: '🎟️',
    category: 'coffee',
    rarity: 'white',
    maxLevel: 3,
    desc: () => '「冰美式」冷却时间缩短 18%'
  },
  {
    id: 'san_max',
    name: '发际线加固',
    icon: '🛡️',
    category: 'util',
    rarity: 'white',
    maxLevel: 3,
    desc: () => '最大心态值 SAN +25，并立刻恢复 25 点 SAN'
  },

  // ================= BLUE (7 · 单技能进阶/效率) =================
  {
    id: 'pierce',
    name: '抄送穿透',
    icon: '📌',
    category: 'attack',
    rarity: 'blue',
    maxLevel: 3,
    desc: () => '回复弹幕可穿透同列额外 +1 个任务，清红点效率倍增'
  },
  {
    id: 'crit_kpi',
    name: '绩效暴击',
    icon: '🎯',
    category: 'attack',
    rarity: 'blue',
    maxLevel: 3,
    desc: () => '暴击率 +14%，暴击伤害 +30%（触发大红字暴击）'
  },
  {
    id: 'toilet_heal',
    name: '带薪深呼吸',
    icon: '💚',
    category: 'toilet',
    rarity: 'blue',
    maxLevel: 3,
    desc: () => '「带薪如厕」暂停期间每秒恢复 +4.5 心态值 SAN'
  },
  {
    id: 'blame_dur',
    name: '甩锅延期',
    icon: '📅',
    category: 'blame',
    rarity: 'blue',
    maxLevel: 3,
    desc: () => '「非我负责」替身存在时长 +2.5 秒，攻速 +15%'
  },
  {
    id: 'blame_cd',
    name: '秒转外包',
    icon: '📤',
    category: 'blame',
    rarity: 'blue',
    maxLevel: 3,
    desc: () => '「非我负责」冷却时间缩短 20%'
  },
  {
    id: 'xp_boost',
    name: '带薪长本事',
    icon: '📈',
    category: 'util',
    rarity: 'blue',
    maxLevel: 3,
    desc: () => '全部经验吸收效率 +25%，更快冲刺下一档工位晋升'
  },
  {
    id: 'global_cd',
    name: '摸鱼快捷键',
    icon: '⚙️',
    category: 'util',
    rarity: 'blue',
    maxLevel: 3,
    desc: () => '全部 3 个主动技能冷却时间统一缩短 14%'
  },

  // ================= PURPLE (5 · 强机制联动) =================
  {
    id: 'splash',
    name: '跨部门溅射',
    icon: '💥',
    category: 'attack',
    rarity: 'purple',
    maxLevel: 3,
    desc: (lv) => `命中产生办公震荡，对相邻赛道造成 ${55 + lv * 20}% 范围溅射伤害`
  },
  {
    id: 'toilet_wave',
    name: '出厕清场波',
    icon: '🌊',
    category: 'toilet',
    rarity: 'purple',
    maxLevel: 2,
    desc: () => '「带薪如厕」结束时全线震退敌人、直接震碎 2 层蓝盾并造成高额清场伤害'
  },
  {
    id: 'defense_reflect',
    name: '防线摸鱼反甲',
    icon: '⚡',
    category: 'toilet',
    rarity: 'purple',
    maxLevel: 2,
    desc: (lv) => `越逼近下班防线的敌人受击越痛（最高 +${32 + lv * 22}% 易伤），越线时反向震伤全屏`
  },
  {
    id: 'coffee_stack',
    name: '咖啡因成瘾',
    icon: '🔥',
    category: 'coffee',
    rarity: 'purple',
    maxLevel: 2,
    desc: () => '每喝 1 杯「冰美式」，本局永久叠加 +7% 基础攻速（最高 8 层）'
  },
  {
    id: 'blame_inherit',
    name: '全权授权',
    icon: '🤝',
    category: 'blame',
    rarity: 'purple',
    maxLevel: 2,
    desc: () => '替身伤害 +40%，并完整继承你的穿透、减速与跨列溅射效果'
  },
  {
    id: 'blame_boom',
    name: '离职大礼包',
    icon: '💣',
    category: 'blame',
    rarity: 'purple',
    maxLevel: 2,
    desc: () => '替身到期撤离时，对所在整列引爆高额清场冲击波'
  },

  // ================= GOLD (5 · 顶级传说质变大技) =================
  {
    id: 'multishot',
    name: '快捷键连发',
    icon: '⌨️',
    category: 'attack',
    rarity: 'gold',
    maxLevel: 2,
    desc: (lv) => `传说质变！普攻每次额外并行发射 +1 条回复弹幕（${lv + 1}→${lv + 2} 连发）`
  },
  {
    id: 'coffee_trilane',
    name: '三倍浓缩齐射',
    icon: '☕',
    category: 'coffee',
    rarity: 'gold',
    maxLevel: 1,
    desc: () => '传说质变！开启「冰美式」狂抖期间，普攻变为 A/B/C 三列全屏齐射'
  },
  {
    id: 'blame_double',
    name: '招个实习生',
    icon: '📂',
    category: 'blame',
    rarity: 'gold',
    maxLevel: 1,
    desc: () => '传说质变！「非我负责」同时派出 2 个智能替身，直接守满另外两条列'
  },
  {
    id: 'exec_overdrive',
    name: '终稿核爆回复',
    icon: '🚀',
    category: 'attack',
    rarity: 'gold',
    maxLevel: 2,
    desc: () => '传说质变！全伤害 +30%，且每 5 发普攻发射一发贯通整列的金色终稿炮'
  },
  {
    id: 'bonus_hunter',
    name: '职场人脉王',
    icon: '🌟',
    category: 'util',
    rarity: 'gold',
    maxLevel: 2,
    desc: () => '传说质变！福利/蛐蛐怪刷新翻倍，击破福利怪额外 +10 SAN 且经验 ×1.5'
  }
];

export function getPerkById(id) {
  return PERKS.find(p => p.id === id);
}

function rollRegularRarity(random) {
  // Tuned rarity curve: White 36% | Blue 38% | Purple 20% | Gold 6% (richer choices, smoother difficulty!)
  const r = random();
  if (r < 0.36) return 'white';
  if (r < 0.74) return 'blue';
  if (r < 0.94) return 'purple';
  return 'gold';
}

function pickFromPool(pool, usedIds, usedCats, random) {
  const candidates = pool.filter(p => !usedIds.has(p.id));
  if (candidates.length === 0) return null;
  // Mild preference for category diversity
  const diverse = candidates.filter(p => !usedCats.has(p.category));
  const finalPool = diverse.length > 0 && random() < 0.72 ? diverse : candidates;
  return finalPool[Math.floor(random() * finalPool.length)];
}

/**
 * Roll 3 upgrade cards for the current level-up.
 * Every 5th level (Lv.5 / Lv.10 / Lv.15) is a Major Promotion Upgrade:
 * strictly Purple/Gold cards with at least 1 guaranteed Gold card!
 */
export function rollUpgradeChoices(perkLevels, level, random = Math.random) {
  const available = PERKS.filter(p => (perkLevels[p.id] || 0) < p.maxLevel);
  if (available.length <= 3) {
    return available.map(p => ({ ...p, currentLevel: perkLevels[p.id] || 0 }));
  }

  const promotion = isPromotionLevel(level);
  const picked = [];
  const usedIds = new Set();
  const usedCats = new Set();

  const byRarity = (r) => available.filter(p => p.rarity === r && !usedIds.has(p.id));

  for (let slot = 0; slot < 3; slot++) {
    let targetOrder;
    if (promotion) {
      // Slot 0 guaranteed Gold (if available); slots 1-2 roll 45% Gold / 55% Purple
      if (slot === 0) {
        targetOrder = ['gold', 'purple', 'blue', 'white'];
      } else {
        targetOrder = random() < 0.45
          ? ['gold', 'purple', 'blue', 'white']
          : ['purple', 'gold', 'blue', 'white'];
      }
    } else {
      const rolled = rollRegularRarity(random);
      const fallbacks = {
        gold:   ['gold', 'purple', 'blue', 'white'],
        purple: ['purple', 'blue', 'gold', 'white'],
        blue:   ['blue', 'white', 'purple', 'gold'],
        white:  ['white', 'blue', 'purple', 'gold']
      };
      targetOrder = fallbacks[rolled];
    }

    let chosen = null;
    for (const r of targetOrder) {
      chosen = pickFromPool(byRarity(r), usedIds, usedCats, random);
      if (chosen) break;
    }
    if (chosen) {
      usedIds.add(chosen.id);
      usedCats.add(chosen.category);
      picked.push({ ...chosen, currentLevel: perkLevels[chosen.id] || 0 });
    }
  }

  // Sort promotion cards visually (Gold first) or leave shuffled for excitement
  if (promotion) {
    picked.sort((a, b) => RARITY_META[b.rarity].order - RARITY_META[a.rarity].order);
  }
  return picked;
}

/**
 * Compute live run stats combining Workstation Rank + Owned Perks + Buffs
 */
export function computeRunStats(perkLevels, level, coffeeStacks, gossipBuffSec, tuning) {
  const lv = (id) => perkLevels[id] || 0;
  const rank = getWorkstationRank(level);
  const globalCdMult = Math.pow(0.88, lv('global_cd'));
  const coffeeStackBonus = lv('coffee_stack') > 0 ? Math.min(8, coffeeStacks) * 0.06 * lv('coffee_stack') : 0;
  const gossipBonus = gossipBuffSec > 0 ? 0.20 : 0;

  // Balanced base power: playable in Day 1-2 with any starter perks,
  // while Day 3-5 exponential scaling demands real Build synergy to survive!
  const baseDamage = 2.45
    * (1 + rank.dmgBonus + lv('rapid_type') * 0.13 + lv('exec_overdrive') * 0.28)
    * tuning.playerDamageMult;

  const fireRate = 3.05
    * (1 + rank.rateBonus + lv('rapid_type') * 0.14 + coffeeStackBonus + gossipBonus);

  return {
    rank,
    baseDamage,
    fireRate,
    multishot: 1 + lv('multishot'),
    pierce: lv('pierce'),
    splashRatio: lv('splash') > 0 ? 0.35 + lv('splash') * 0.20 : 0,
    critChance: 0.06 + lv('crit_kpi') * 0.13,
    critMult: 1.70 + lv('crit_kpi') * 0.28,
    slowPct: Math.min(0.62, lv('slow_reply') * 0.20),
    execOverdriveLv: lv('exec_overdrive'),

    // Active skills (defense/control buffed to play "守中带攻" cleanly)
    toiletDuration: 2.9 + lv('toilet_dur') * 1.15,
    toiletCd: Math.max(5.5, 14.5 * Math.pow(0.84, lv('toilet_cd')) * globalCdMult),
    toiletWaveLv: lv('toilet_wave'),
    toiletHealPerSec: lv('toilet_heal') * 4.5,
    toiletStealDmgMult: 1.25, // +25% bonus DPS while grid is frozen!
    defenseReflectLv: lv('defense_reflect'),

    coffeeDuration: 4.8 + lv('coffee_dur') * 1.4,
    coffeeCd: Math.max(5.5, 12.5 * Math.pow(0.84, lv('coffee_cd')) * globalCdMult),
    coffeeDmgMult: 1.50 + lv('coffee_dur') * 0.18,
    coffeeRateMult: 1.92,
    coffeeTrilane: lv('coffee_trilane') > 0,

    blameDuration: 7.0 + lv('blame_dur') * 2.4,
    blameCd: Math.max(4.5, 10.5 * Math.pow(0.82, lv('blame_cd')) * globalCdMult),
    blameCount: lv('blame_double') > 0 ? 2 : 1,
    blameDmgMult: 1.02 + lv('blame_inherit') * 0.44,
    blameInherit: lv('blame_inherit') > 0,
    blameFireRate: 2.78 * (1 + lv('blame_dur') * 0.16),
    blameBoomLv: lv('blame_boom'),

    xpMult: (1 + lv('xp_boost') * 0.22) * tuning.xpOrbMult,
    bonusHunterLv: lv('bonus_hunter'),
    maxSan: 100 + lv('san_max') * 25
  };
}

export function getBuildTitle(perkLevels, level, statsSnapshot) {
  const lv = (id) => perkLevels[id] || 0;
  const rank = getWorkstationRank(level);
  if (lv('coffee_trilane') > 0 || lv('coffee_stack') >= 2) return `${rank.short}·冰美式战神`;
  if (lv('blame_double') > 0 || lv('blame_inherit') >= 2) return `${rank.short}·顶级甩锅王`;
  if (lv('exec_overdrive') > 0 || lv('multishot') >= 2) return `${rank.short}·终稿核爆手`;
  if (lv('toilet_wave') > 0 || lv('toilet_heal') >= 2) return `${rank.short}·带薪暂停宗师`;
  if (lv('bonus_hunter') > 0) return `${rank.short}·职场人脉王`;
  if (statsSnapshot.kills >= 120) return `${rank.short}·工位清道夫`;
  return `${rank.short}·准点下班人`;
}
