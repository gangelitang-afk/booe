// core/config.js — Pure data configuration (zero DOM dependency, WeChat Mini Game ready)

export const LANE_META = [
  {
    id: 0,
    code: 'A',
    name: 'A 列 · 群消息',
    shortName: '群消息',
    accent: '#07C160',
    replies: ['收到', '已读', '好的', '收到+1', '👌'],
    hint: '收到 / 已读'
  },
  {
    id: 1,
    code: 'B',
    name: 'B 列 · 临时需求',
    shortName: '临时需求',
    accent: '#F97316',
    replies: ['排期中', '正在协调', '走流程', '下周看', '评估下'],
    hint: '排期中 / 协调'
  },
  {
    id: 2,
    code: 'C',
    name: 'C 列 · 返工大表',
    shortName: '返工大表',
    accent: '#16A34A',
    replies: ['对不起', '马上改', 'V2再来一次', '重拉一版', '马上调'],
    hint: '对不起 / 马上改'
  }
];

// 4-Tier Career Workstation Progression (major promotion every 5 levels)
export const WORKSTATION_RANKS = [
  {
    tier: 0,
    minLevel: 1,
    name: '专员工位',
    short: '专员',
    badge: '专',
    border: '#07C160',
    bg: '#FFFFFF',
    accent: '#058541',
    shadow: 'rgba(7, 193, 96, 0.22)',
    dmgBonus: 0,
    rateBonus: 0
  },
  {
    tier: 1,
    minLevel: 5,
    name: '高专工位',
    short: '高专',
    badge: '高',
    border: '#2563EB',
    bg: '#EFF6FF',
    accent: '#1D4ED8',
    shadow: 'rgba(37, 99, 235, 0.26)',
    dmgBonus: 0.10,
    rateBonus: 0.06
  },
  {
    tier: 2,
    minLevel: 10,
    name: '资专工位',
    short: '资专',
    badge: '资',
    border: '#7C3AED',
    bg: '#F5F3FF',
    accent: '#6D28D9',
    shadow: 'rgba(124, 58, 237, 0.28)',
    dmgBonus: 0.22,
    rateBonus: 0.12
  },
  {
    tier: 3,
    minLevel: 15,
    name: '总监工位',
    short: '总监',
    badge: '👑',
    border: '#D97706',
    bg: '#FFFBEB',
    accent: '#B45309',
    shadow: 'rgba(217, 119, 6, 0.34)',
    dmgBonus: 0.36,
    rateBonus: 0.18
  }
];

export function getWorkstationRank(level) {
  let rank = WORKSTATION_RANKS[0];
  for (const r of WORKSTATION_RANKS) {
    if (level >= r.minLevel) rank = r;
  }
  return rank;
}

export function getNextRankName(level) {
  if (level < 5) return '高专工位';
  if (level < 10) return '资专工位';
  if (level < 15) return '总监工位';
  return '总监巅峰';
}

export function isPromotionLevel(level) {
  return level >= 5 && level % 5 === 0;
}

// High-tension assessment gate right before major Lv.5 / Lv.10 / Lv.15 promotions!
export function isPrePromotionPressure(level) {
  return level === 4 || level === 9 || level === 14;
}

export const DAYS = [
  { day: 1, label: '周一', subtitle: '早会红点与语音轰炸', startSec: 0,   endSec: 55  },
  { day: 2, label: '周二', subtitle: '加急冲刺与跨部门甩锅', startSec: 55,  endSec: 115 },
  { day: 3, label: '周三', subtitle: '审批护盾与分裂大表', startSec: 115, endSec: 180 },
  { day: 4, label: '周四', subtitle: '周中复盘精英与三线高压', startSec: 180, endSec: 250 },
  { day: 5, label: '周五', subtitle: '18:00 前终极查岗',  startSec: 250, endSec: 330 }
];

export const BOSS_SPAWN_SEC = 270; // Friday 17:55

// 10 distinct office enemy archetypes + 3 friendly bonus events
export const ENEMY_TEMPLATES = {
  // ===== LANE A: 群消息（数量、连发、炸群增殖） =====
  im_small: {
    lane: 0,
    kind: 'im',
    titles: ['在吗？', '看下群', '帮点个赞', '同步下'],
    baseHp: 11,
    speed: 52,
    sanDmg: 9,
    xpTotal: 17,
    orbCount: 4,
    orbTier: 'small',
    widthRatio: 0.78,
    height: 44
  },
  im_voice: {
    lane: 0,
    kind: 'im_voice',
    titles: ['59" 语音条', '60" 方言语音'],
    subtitle: '连发队列',
    baseHp: 9,
    speed: 58,
    sanDmg: 8,
    xpTotal: 14,
    orbCount: 3,
    orbTier: 'small',
    widthRatio: 0.76,
    height: 38
  },
  im_group: {
    lane: 0,
    kind: 'im',
    titles: ['项目大群', '全员通知', '需求对接群'],
    baseHp: 24,
    speed: 40,
    sanDmg: 12,
    xpTotal: 32,
    orbCount: 6,
    orbTier: 'small',
    widthRatio: 0.84,
    height: 48
  },
  im_spammer: {
    lane: 0,
    kind: 'im_spammer',
    titles: ['@所有人 炸群', '群聊99+暴涨'],
    subtitle: '定时+5红点!',
    baseHp: 20,
    speed: 34,
    sanDmg: 14,
    xpTotal: 42,
    orbCount: 7,
    orbTier: 'medium',
    trait: 'grow', // Periodically grows its own red-badge count (+5) until you shut it down!
    widthRatio: 0.86,
    height: 52
  },

  // ===== LANE B: 临时需求（蓄力冲刺、横向跳列、流程护盾、拉群召怪） =====
  urgent_fast: {
    lane: 1,
    kind: 'urgent',
    titles: ['加急需求!', '5分钟改完', '客户催了!'],
    subtitle: '中段加速冲刺',
    baseHp: 16,
    speed: 62,
    sanDmg: 13,
    xpTotal: 34,
    orbCount: 6,
    orbTier: 'medium',
    trait: 'dash', // Triggers a sudden 1.85x sprint mid-lane!
    widthRatio: 0.84,
    height: 50
  },
  urgent_hopper: {
    lane: 1,
    kind: 'hopper',
    titles: ['需求转交⇄', '这归你管⇄', '甩锅过来⇄'],
    subtitle: '会横向跳列!',
    baseHp: 19,
    speed: 50,
    sanDmg: 13,
    xpTotal: 40,
    orbCount: 6,
    orbTier: 'medium',
    trait: 'hop', // Hops sideways to an adjacent lane mid-way or at half HP!
    widthRatio: 0.84,
    height: 50
  },
  urgent_shield: {
    lane: 1,
    kind: 'shielded',
    titles: ['领导签字🔒', '合规审批🔒', '法务过会🔒'],
    subtitle: '带流程蓝盾',
    baseHp: 22,
    shieldHits: 3, // 3-4 shield hits (challenging without brick-walling early builds)
    speed: 42,
    sanDmg: 14,
    xpTotal: 46,
    orbCount: 7,
    orbTier: 'medium',
    trait: 'shield',
    widthRatio: 0.86,
    height: 54
  },
  urgent_meeting: {
    lane: 1,
    kind: 'meeting',
    titles: ['拉群对齐', '紧急评审', '跨部门同步'],
    subtitle: '定时派小改',
    baseHp: 28,
    speed: 38,
    sanDmg: 14,
    xpTotal: 52,
    orbCount: 7,
    orbTier: 'medium',
    trait: 'summon', // Periodically spawns a mini task in an adjacent lane!
    widthRatio: 0.86,
    height: 54
  },

  // ===== LANE C: 返工大表（厚血分裂、超重推土机、精英复盘官） =====
  sheet_mini: {
    lane: 2,
    kind: 'sheet_mini',
    titles: ['V9微调', '字号改小', '再对一遍'],
    baseHp: 12,
    speed: 60,
    sanDmg: 9,
    xpTotal: 15,
    orbCount: 3,
    orbTier: 'small',
    widthRatio: 0.74,
    height: 40
  },
  sheet_heavy: {
    lane: 2,
    kind: 'sheet',
    titles: ['终稿_V8.xlsx', '季度复盘PPT', '预算重算表'],
    subtitle: '击破分裂×2',
    baseHp: 48,
    speed: 27,
    sanDmg: 18,
    xpTotal: 76,
    orbCount: 9,
    orbTier: 'large',
    trait: 'split', // Splits into 2 fast sheet_mini cards across current & adjacent lane on death!
    widthRatio: 0.88,
    height: 60
  },
  sheet_ultra: {
    lane: 2,
    kind: 'sheet_ultra',
    titles: ['终稿_V12_绝对版', '年度汇报总表', '老板亲自看PPT'],
    subtitle: '超重盾表 · 分裂',
    baseHp: 82,
    shieldHits: 3,
    speed: 22,
    sanDmg: 22,
    xpTotal: 115,
    orbCount: 13,
    orbTier: 'large',
    trait: 'split',
    widthRatio: 0.90,
    height: 64
  },
  elite_audit: {
    lane: -1,
    kind: 'elite',
    titles: ['👑 周中绩效审计', '👑 季度大复盘'],
    subtitle: '精英 · 再生护盾',
    baseHp: 135,
    shieldHits: 5,
    speed: 20,
    sanDmg: 26,
    sanHeal: 12,
    xpTotal: 165,
    orbCount: 16,
    orbTier: 'large',
    isElite: true,
    trait: 'elite', // Regenerates 3 shield hits every 6s & drops a mini task
    widthRatio: 0.92,
    height: 68
  },

  // ===== Friendly / Welfare Office Events (never damage SAN on breach) =====
  bonus_gossip: {
    lane: -1,
    kind: 'bonus_gossip',
    titles: ['🍵 茶水间蛐蛐', '🍵 隔壁组吃瓜'],
    subtitle: '福利 · 大回心态',
    baseHp: 11,
    speed: 40,
    sanDmg: 0,
    sanHeal: 18,
    xpTotal: 42,
    orbCount: 8,
    orbTier: 'medium',
    isBonus: true,
    widthRatio: 0.86,
    height: 52
  },
  bonus_friend: {
    lane: -1,
    kind: 'bonus_friend',
    titles: ['🧋 好朋友喊摸鱼', '☕ 饭搭子带奶茶'],
    subtitle: '福利 · 爆多经验',
    baseHp: 14,
    speed: 38,
    sanDmg: 0,
    sanHeal: 10,
    xpTotal: 68,
    orbCount: 12,
    orbTier: 'medium',
    isBonus: true,
    widthRatio: 0.86,
    height: 52
  },
  bonus_milestone: {
    lane: 2,
    kind: 'bonus_milestone',
    titles: ['⭐ 关键难题大单', '⭐ 核心项目破局'],
    subtitle: '高光 · 经验暴涨',
    baseHp: 32,
    speed: 28,
    sanDmg: 0,
    sanHeal: 8,
    xpTotal: 155,
    orbCount: 15,
    orbTier: 'large',
    isBonus: true,
    widthRatio: 0.9,
    height: 58
  },
  bonus_clearall: {
    lane: -1,
    kind: 'bonus_clearall',
    titles: ['🧹 一键全部已读', '✈️ 老板临时出差'],
    subtitle: '爽文 · 全屏清零!',
    baseHp: 14,
    speed: 35,
    sanDmg: 0,
    sanHeal: 12,
    xpTotal: 110,
    orbCount: 24,
    orbTier: 'large',
    isBonus: true,
    widthRatio: 0.88,
    height: 56
  }
};

// Sleek minimalist XP particles with luminous absorption trails
export const ORB_TIERS = {
  small:  { radius: 4.3, color: '#38BDF8', trail: 'rgba(56, 189, 248, 0.45)' },
  medium: { radius: 5.5, color: '#10B981', trail: 'rgba(16, 185, 129, 0.50)' },
  large:  { radius: 6.8, color: '#F59E0B', trail: 'rgba(245, 158, 11, 0.55)' }
};

export const SKILL_DEFAULTS = {
  toilet: {
    key: 'toilet',
    name: '带薪如厕',
    tag: '防',
    desc: '格子暂停',
    cd: 15,
    duration: 2.8
  },
  coffee: {
    key: 'coffee',
    name: '冰美式',
    tag: '攻',
    desc: '兴奋爆发',
    cd: 13,
    duration: 4.6
  },
  blame: {
    key: 'blame',
    name: '非我负责',
    tag: '辅',
    desc: '智能副炮',
    cd: 11,
    duration: 6.5
  }
};

export function createDefaultTuning() {
  return {
    spawnRateMult: 1.0,
    enemySpeedMult: 1.0,
    playerDamageMult: 1.0,
    xpOrbMult: 1.0,
    defenseLineRatio: 0.78
  };
}

export function xpNeededForLevel(level) {
  // Calibrated for a 5-min run to land cleanly at Lv.13-17:
  // Lv.2 ~10s | Lv.4 ~45-60s | Lv.9 ~145-175s | Lv.14 ~235-265s
  const base = 115 + (level - 1) * 68 + Math.pow(level - 1, 2.0) * 7.6;
  const gateMult = isPrePromotionPressure(level) ? 1.16 : 1.0;
  return Math.round(base * gateMult);
}
