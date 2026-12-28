// core/engine.js — Pure game loop & rules (zero DOM dependency, ready for Web & WeChat Mini Game)

import { weeklyStreams } from './weekly.js';
import {
  LANE_META,
  DAYS,
  BOSS_SPAWN_SEC,
  ENEMY_TEMPLATES,
  ORB_TIERS,
  createDefaultTuning,
  xpNeededForLevel,
  getWorkstationRank,
  getNextRankName,
  isPromotionLevel,
  isPrePromotionPressure
} from './config.js';
import {
  rollUpgradeChoices,
  computeRunStats,
  getBuildTitle,
  getPerkById
} from './perks.js';

export class OfficeSurvivorEngine {
  constructor({ width = 390, height = 560, onEvent = () => {} } = {}) {
    this.width = width;
    this.height = height;
    this.onEvent = onEvent;
    this.tuning = createDefaultTuning();
    this.reset();
  }

  resize(width, height) {
    this.width = Math.max(280, width);
    this.height = Math.max(420, height);
  }

  reset() {
    this.state = 'ready'; // ready | playing | paused | levelup | victory | gameover
    this.elapsed = 0;
    this.activeLane = 0;
    this.playerX = this.getLaneCenterX(0);

    this.level = 1;
    this.xp = 0;
    this.xpNeeded = xpNeededForLevel(1);
    this.totalXp = 0;
    this.kills = 0;
    this.bonusCleared = 0;
    this.shotCounter = 0;

    this.perkLevels = {};
    this.pendingChoices = [];
    this.coffeeStacks = 0;
    this.gossipBuffSec = 0;
    this.autoSkill = false;

    const stats = this.getStats();
    this.san = stats.maxSan;
    this.maxSan = stats.maxSan;

    this.skills = {
      toilet: { cd: 0, cdMax: stats.toiletCd, dur: 0, durMax: stats.toiletDuration },
      coffee: { cd: 0, cdMax: stats.coffeeCd, dur: 0, durMax: stats.coffeeDuration },
      blame:  { cd: 0, cdMax: stats.blameCd,  dur: 0, durMax: stats.blameDuration }
    };

    this.helpers = [];
    this.flyingFolders = []; // Parabolic thrown folders for 「非我负责」 spawn FX
    this.toiletBubbles = []; // Gentle floating spa bubbles/petals during 「带薪如厕」
    this.toiletFxAlpha = 0;  // Smooth 0..1 unfold progress for toilet paper & blooming flowers
    this.enemies = [];
    this.bullets = [];
    this.orbs = [];
    this.absorbRings = [];
    this.splashRings = []; // Crisp cross-lane splash feedback
    this.shards = [];      // Ice-blue diamond shards on shield break
    this.pops = [];
    this.particles = [];
    this.waves = [];
    this.stamp = null;     // Big clean stamp banner (Promotion / 18:00 Victory)

    this.boss = null;
    this.bossSpawned = false;
    this.bossWarnings = [];

    this.fireTimer = 0;
    this.spawnTimer = 0.65;
    this.bonusTimer = 18;
    this.comboWaveTimer = 28;
    this.eliteSpawnedDays = new Set();
    this.breachFlash = 0;
    this.absorbBounce = 0;
    this.xpPulse = 0;
    this.orbCombo = 0;
    this.orbComboTimer = 0;
    this.killCombo = 0;
    this.killComboTimer = 0;
    this.comboPop = 0;
    this.hitstop = 0;
    this.shakeMag = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.victorySlowMo = 0;
    this.eid = 1;
    this.lastDayIndex = 0;
    this.announcedPressureLv = 0;
  }

  random(key) {
    return this.streams ? this.streams[key]() : Math.random();
  }

  start(week = null) {
    this.streams = week ? weeklyStreams(week) : null;
    this.waveIndex = 0;
    if (week) {
      this.tuning = Object.freeze(createDefaultTuning());
      this.resize(390, 540);
    } else if (Object.isFrozen(this.tuning)) this.tuning = createDefaultTuning();
    this.reset();
    this.state = 'playing';
    this.spawnTemplate('im_small', 0, 32);
    this.spawnTemplate('im_small', 1, 8);
    this.onEvent('start', {});
  }

  getStats() {
    return computeRunStats(this.perkLevels, this.level, this.coffeeStacks, this.gossipBuffSec, this.tuning);
  }

  getRank() {
    return getWorkstationRank(this.level);
  }

  isPressureWave() {
    return isPrePromotionPressure(this.level);
  }

  getLaneWidth() {
    return this.width / 3;
  }

  getLaneCenterX(lane) {
    return this.getLaneWidth() * (lane + 0.5);
  }

  getDefenseY() {
    return Math.round(this.height * this.tuning.defenseLineRatio);
  }

  getPlayerY() {
    return Math.min(this.height - 34, this.getDefenseY() + 56);
  }

  setLane(lane) {
    const clamped = Math.max(0, Math.min(2, lane));
    if (clamped !== this.activeLane) {
      this.activeLane = clamped;
      this.onEvent('lane', { lane: clamped });
    }
  }

  shiftLane(delta) {
    this.setLane(this.activeLane + delta);
  }

  setAutoSkill(enabled) {
    this.autoSkill = !!enabled;
  }

  togglePause() {
    if (this.state === 'playing') this.state = 'paused';
    else if (this.state === 'paused') this.state = 'playing';
  }

  getCurrentDayInfo() {
    let dayObj = DAYS[DAYS.length - 1];
    let idx = DAYS.length - 1;
    for (let i = 0; i < DAYS.length; i++) {
      if (this.elapsed < DAYS[i].endSec) {
        dayObj = DAYS[i];
        idx = i;
        break;
      }
    }
    const span = Math.max(1, dayObj.endSec - dayObj.startSec);
    const pct = Math.min(1, Math.max(0, (this.elapsed - dayObj.startSec) / span));
    const totalMin = Math.min(540, Math.floor(pct * 540));
    const hh = String(9 + Math.floor(totalMin / 60)).padStart(2, '0');
    const mm = String(totalMin % 60).padStart(2, '0');

    const pressure = this.isPressureWave();
    const nextRank = getNextRankName(this.level);
    let subtitle = dayObj.subtitle;
    if (this.boss) {
      subtitle = '终极查岗 Boss 战!';
    } else if (pressure) {
      subtitle = `⚡ 晋升高压考核 · 冲向${nextRank}!`;
    }

    return {
      index: idx,
      day: dayObj.day,
      label: dayObj.label,
      subtitle,
      pressure,
      clock: this.boss ? '17:55' : `${hh}:${mm}`,
      progress: Math.min(1, this.elapsed / BOSS_SPAWN_SEC)
    };
  }

  triggerSkill(key) {
    if (this.state !== 'playing') return false;
    const s = this.skills[key];
    if (!s || s.cd > 0) return false;
    const stats = this.getStats();

    if (key === 'toilet') {
      s.durMax = stats.toiletDuration;
      s.cdMax = stats.toiletCd;
      s.dur = s.durMax;
      s.cd = s.cdMax;
      // Seed gentle floating spa bubbles/petals across arena
      this.toiletBubbles = [];
      for (let i = 0; i < 12; i++) {
        this.toiletBubbles.push({
          x: 22 + this.random('visual') * (this.width - 44),
          y: 30 + this.random('visual') * (this.getDefenseY() - 50),
          r: 4 + this.random('visual') * 5,
          vy: -(8 + this.random('visual') * 10),
          phase: this.random('visual') * Math.PI * 2,
          isFlower: i % 3 === 0
        });
      }
      this.addPop(this.width * 0.5, this.getDefenseY() - 24, '🧻 带薪如厕 · 隔间静音暂停!', '#0891B2', 14);
      this.onEvent('skill', { key, duration: s.durMax });
      return true;
    }

    if (key === 'coffee') {
      s.durMax = stats.coffeeDuration;
      s.cdMax = stats.coffeeCd;
      s.dur = s.durMax;
      s.cd = s.cdMax;
      this.coffeeStacks += 1;
      const label = stats.coffeeTrilane ? '☕ 三倍浓缩 · 三列齐射!' : '☕ 冰美式过载 · 疯狂抖动!';
      this.addPop(this.playerX, this.getPlayerY() - 30, label, '#D97706', 14);
      this.onEvent('skill', { key });
      return true;
    }

    if (key === 'blame') {
      s.durMax = stats.blameDuration;
      s.cdMax = stats.blameCd;
      s.dur = s.durMax;
      s.cd = s.cdMax;
      this.rebuildHelpers(stats.blameCount, true);
      this.addPop(
        this.playerX,
        this.getPlayerY() - 30,
        stats.blameCount > 1 ? '📂 双倍甩锅 · 全线补位!' : '📂 非我负责 · 已转隔壁组!',
        '#2563EB',
        14
      );
      this.onEvent('skill', { key, count: stats.blameCount });
      return true;
    }

    return false;
  }

  rebuildHelpers(count, withThrowFx = false) {
    const lanes = this.pickSmartHelperLanes(count);
    const py = this.getPlayerY();
    const quips = ['已转隔壁组!', '这归你管!', '实习生顶上!', '抄送给你了!'];
    this.helpers = lanes.map((lane, idx) => {
      const tx = this.getLaneCenterX(lane);
      if (withThrowFx) {
        this.flyingFolders.push({
          fromX: this.playerX,
          fromY: py - 10,
          toX: tx,
          toY: py - 2,
          t: 0,
          dur: 0.22 + idx * 0.06
        });
      }
      return {
        lane,
        x: tx,
        fireTimer: 0.22 + idx * 0.06,
        deployDelay: withThrowFx ? (0.22 + idx * 0.06) : 0,
        landPop: 0,
        recoil: 0,
        quip: quips[(lane + idx + Math.floor(this.random('visual') * quips.length)) % quips.length],
        quipTimer: 1.55
      };
    });
  }

  pickSmartHelperLanes(count) {
    const otherLanes = [0, 1, 2].filter(l => l !== this.activeLane);
    if (count >= 2) return otherLanes;
    const scores = otherLanes.map(lane => {
      let maxThreat = 0;
      for (const e of this.enemies) {
        if (e.lane === lane && !e.isBonus) maxThreat = Math.max(maxThreat, e.y);
      }
      if (this.boss && this.boss.weakLane === lane) maxThreat += 120;
      return { lane, score: maxThreat };
    });
    scores.sort((a, b) => b.score - a.score);
    return [scores[0].lane];
  }

  chooseUpgrade(perkId) {
    if (this.state !== 'levelup') return false;
    const perk = getPerkById(perkId);
    if (!perk) return false;

    const prevMaxSan = this.getStats().maxSan;
    this.perkLevels[perkId] = (this.perkLevels[perkId] || 0) + 1;
    const nextStats = this.getStats();

    if (nextStats.maxSan > prevMaxSan) {
      const diff = nextStats.maxSan - prevMaxSan;
      this.maxSan = nextStats.maxSan;
      this.san = Math.min(this.maxSan, this.san + diff);
    } else {
      this.maxSan = nextStats.maxSan;
    }

    if (perkId === 'blame_double' && this.skills.blame.dur > 0) {
      this.rebuildHelpers(nextStats.blameCount);
    }

    this.skills.toilet.cdMax = nextStats.toiletCd;
    this.skills.coffee.cdMax = nextStats.coffeeCd;
    this.skills.blame.cdMax = nextStats.blameCd;

    this.pendingChoices = [];
    this.state = 'playing';
    this.addPop(this.playerX, this.getPlayerY() - 32, `✨ ${perk.name} 生效!`, '#058541', 14);
    this.onEvent('upgrade_picked', { perkId, level: this.perkLevels[perkId] });

    // Announce pre-promotion assessment pressure immediately when entering Lv.4 / Lv.9 / Lv.14
    if (this.isPressureWave() && this.announcedPressureLv !== this.level) {
      this.announcedPressureLv = this.level;
      const nextRank = getNextRankName(this.level);
      this.addPop(this.width * 0.5, 118, `⚡ 考核高压期！熬过 Lv.${this.level} 晋升${nextRank}!`, '#DC2626', 14);
      this.onEvent('pressure_start', { level: this.level, nextRank });
    }
    return true;
  }

  // --- Debug Helpers ---
  debugForceLevelUp() {
    if (this.state !== 'playing') return;
    this.xp = this.xpNeeded;
    this.checkLevelUp();
  }

  debugJumpToBoss() {
    if (this.state !== 'playing') return;
    this.elapsed = Math.max(this.elapsed, BOSS_SPAWN_SEC - 0.5);
    this.enemies = this.enemies.filter(e => e.isBonus);
    if (!this.bossSpawned) this.spawnBoss();
  }

  debugHealFull() {
    this.san = this.maxSan;
    this.addPop(this.width * 0.5, this.getDefenseY() - 20, '心态满血复活!', '#058541', 14);
  }

  spawnTemplate(templateKey, forcedLane = null, startY = -28, laneRoll) {
    const tpl = ENEMY_TEMPLATES[templateKey];
    if (!tpl) return null;

    const pressure = this.isPressureWave();
    const dayIdx = Math.min(4, Math.floor(this.elapsed / 55));
    // Gentle Day 1-2 onboarding, steep Day 3-5 synergy test so late game stays thrilling!
    const dayTable = [0.95, 1.32, 2.05, 3.15, 4.35];
    const dayScale = dayTable[dayIdx] + (this.level - 1) * 0.075;
    const pressureHpMult = pressure && !tpl.isBonus ? (this.level === 4 ? 1.08 : 1.24) : 1.0;
    const pressureSpdMult = pressure && !tpl.isBonus ? (this.level === 4 ? 1.06 : 1.15) : 1.0;

    const lane = forcedLane !== null
      ? forcedLane
      : (tpl.lane >= 0 ? tpl.lane : Math.floor((laneRoll ?? this.random(tpl.isBonus ? 'bonus' : 'combat')) * 3));

    const hp = tpl.isBonus
      ? Math.round(tpl.baseHp * (1 + (dayScale - 1) * 0.45))
      : Math.round(tpl.baseHp * dayScale * pressureHpMult);

    const title = tpl.titles[Math.floor(this.random('visual') * tpl.titles.length)];
    const effectiveStartY = this.boss && startY < this.boss.y + this.boss.h * 0.5 + 32
      ? this.boss.y + this.boss.h * 0.5 + 32
      : startY;

    const shieldMax = tpl.shieldHits ? tpl.shieldHits + (dayIdx >= 3 ? 1 : 0) : 0;

    const enemy = {
      id: this.eid++,
      templateKey,
      lane,
      kind: tpl.kind,
      title,
      subtitle: tpl.subtitle || '',
      trait: tpl.trait || null,
      isBonus: !!tpl.isBonus,
      isElite: !!tpl.isElite,
      x: this.getLaneCenterX(lane),
      y: effectiveStartY,
      w: Math.round(this.getLaneWidth() * tpl.widthRatio),
      h: tpl.height,
      hp,
      maxHp: hp,
      shield: shieldMax,
      maxShield: shieldMax,
      speed: tpl.speed * (1 + Math.min(0.42, this.elapsed / 460)) * pressureSpdMult,
      sanDmg: tpl.sanDmg,
      sanHeal: tpl.sanHeal || 0,
      xpTotal: tpl.xpTotal,
      orbCount: tpl.orbCount,
      orbTier: tpl.orbTier,
      hitFlash: 0,
      slowTimer: 0,
      traitTimer: tpl.trait === 'grow' ? 3.2 : tpl.trait === 'summon' ? 4.4 : tpl.trait === 'elite' ? 5.8 : 0,
      dashed: false,
      hopsLeft: tpl.trait === 'hop' ? (dayIdx >= 3 ? 2 : 1) : 0
    };
    this.enemies.push(enemy);
    return enemy;
  }

  spawnBoss() {
    this.bossSpawned = true;
    const hp = Math.round(3600 + this.level * 220);
    this.boss = {
      name: '老板画大饼 · 周五终极查岗',
      quote: '“年轻人多赋能，周五晚上把闭环拉齐！”',
      y: -60,
      targetY: 74,
      h: 72,
      hp,
      maxHp: hp,
      phase2: false,
      weakLane: 1,
      weakSwitchTimer: 5.0,
      attackTimer: 3.4,
      summonTimer: 5.2,
      hitFlash: 0
    };
    this.addPop(this.width * 0.5, 130, '⚠️ 周五 17:55 老板查岗!', '#E11D48', 16);
    this.onEvent('boss_spawn', {});
  }

  triggerShake(mag, hitstopSec = 0) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    if (hitstopSec > 0) {
      this.hitstop = Math.max(this.hitstop, hitstopSec);
    }
  }

  showStamp(text, subtext, color) {
    this.stamp = { text, subtext, color, life: 1.05, maxLife: 1.05 };
  }

  addShieldShards(x, y) {
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8 + (this.random('visual') - 0.5) * 0.4;
      const spd = 85 + this.random('visual') * 95;
      this.shards.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        rot: this.random('visual') * Math.PI,
        vrot: (this.random('visual') - 0.5) * 14,
        size: 5 + this.random('visual') * 4,
        life: 0.34,
        maxLife: 0.34
      });
    }
  }

  addPop(x, y, text, color, size = 12) {
    this.pops.push({ x, y, text, color, size, life: 0.78, maxLife: 0.78 });
  }

  addKillBits(x, y, color, count = 5) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (this.random('visual') - 0.5) * 0.5;
      const spd = 48 + this.random('visual') * 72;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 3 + this.random('visual') * 2.5,
        color,
        life: 0.32 + this.random('visual') * 0.14,
        maxLife: 0.46
      });
    }
  }

  spawnOrbs(x, y, count, totalXp, tierKey) {
    const tier = ORB_TIERS[tierKey] || ORB_TIERS.small;
    const perOrbXp = totalXp / Math.max(1, count);
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (this.random('reward') - 0.5) * 0.55;
      const speed = 90 + this.random('reward') * 125;
      // Stagger absorption start slightly so orbs stream in as a satisfying visible ribbon!
      const delay = 0.08 + i * 0.022;
      this.orbs.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 26,
        xp: perOrbXp,
        radius: tier.radius,
        color: tier.color,
        trailColor: tier.trail,
        trail: [{ x, y }],
        age: 0,
        delay,
        curveSign: (i % 2 === 0 ? 1 : -1) * (0.45 + this.random('reward') * 0.35)
      });
    }
  }

  fireFromUnit(lane, isHelper, stats) {
    const coffeeActive = this.skills.coffee.dur > 0;
    const toiletSteal = this.skills.toilet.dur > 0 ? stats.toiletStealDmgMult : 1;
    const lanesToFire = (!isHelper && coffeeActive && stats.coffeeTrilane) ? [0, 1, 2] : [lane];
    const shotCount = isHelper ? 1 : stats.multishot;
    const spawnY = this.getDefenseY() + (isHelper ? 18 : 10);
    const comboCritBonus = Math.min(0.12, this.killCombo * 0.004);

    let isExecCannon = false;
    if (!isHelper && stats.execOverdriveLv > 0) {
      this.shotCounter += 1;
      if (this.shotCounter >= 5) {
        this.shotCounter = 0;
        isExecCannon = true;
      }
    }

    for (const targetLane of lanesToFire) {
      const replies = LANE_META[targetLane].replies;
      const centerX = this.getLaneCenterX(targetLane);
      const dmgBase = stats.baseDamage
        * toiletSteal
        * (isHelper ? stats.blameDmgMult : 1)
        * (!isHelper && coffeeActive ? stats.coffeeDmgMult : 1);

      if (isExecCannon) {
        this.bullets.push({
          lane: targetLane,
          x: centerX,
          y: spawnY - 4,
          speed: 560,
          dmg: dmgBase * (2.6 + stats.execOverdriveLv * 0.7),
          isCrit: true,
          isHelper: false,
          powered: true,
          isExecCannon: true,
          hasPierce: true,
          text: '终稿核爆!',
          pierceLeft: 8,
          splashRatio: Math.max(0.45, stats.splashRatio),
          slowPct: stats.slowPct,
          hitIds: new Set()
        });
      }

      for (let s = 0; s < shotCount; s++) {
        const offsetX = shotCount === 1 ? 0 : (s - (shotCount - 1) / 2) * 24;
        const isCrit = this.random('combat') < (stats.critChance + comboCritBonus);
        const dmg = dmgBase * (isCrit ? stats.critMult : 1);
        const text = replies[Math.floor(this.random('visual') * replies.length)];
        const pierceLeft = isHelper ? (stats.blameInherit ? stats.pierce : 0) : stats.pierce;
        const splashRatio = isHelper ? (stats.blameInherit ? stats.splashRatio : 0) : stats.splashRatio;
        const slowPct = isHelper ? (stats.blameInherit ? stats.slowPct : 0) : stats.slowPct;

        this.bullets.push({
          lane: targetLane,
          x: centerX + offsetX,
          y: spawnY - s * 10,
          speed: coffeeActive && !isHelper ? 520 : 410,
          dmg,
          isCrit,
          isHelper,
          powered: !isHelper && coffeeActive,
          isExecCannon: false,
          hasPierce: pierceLeft > 0,
          text,
          pierceLeft,
          splashRatio,
          slowPct,
          hitIds: new Set()
        });
      }
    }
    this.onEvent('shoot', { isHelper, powered: (!isHelper && coffeeActive) || isExecCannon });
  }

  checkLevelUp() {
    if (this.xp >= this.xpNeeded && this.state === 'playing') {
      this.xp -= this.xpNeeded;
      this.level += 1;
      this.xpNeeded = xpNeededForLevel(this.level);

      const promotion = isPromotionLevel(this.level);
      const rank = this.getRank();
      const choices = rollUpgradeChoices(this.perkLevels, this.level, this.streams?.perks);

      if (promotion) {
        // Promotion Rescue Wave: immediately knock back all enemies & stamp promotion!
        this.san = Math.min(this.maxSan, this.san + 18);
        const defY = this.getDefenseY();
        this.waves.push({ y: defY, life: 0.4, maxLife: 0.4, color: rank.border });
        for (const e of this.enemies) {
          if (!e.isBonus) {
            e.y = Math.max(24, e.y - 125);
            if (e.shield > 0) e.shield = Math.max(0, e.shield - 2);
          }
        }
        this.triggerShake(4.2, 0.04);
        this.showStamp(`晋升 · ${rank.name}`, '全线解围震退 +18 SAN', rank.border);
        this.onEvent('promotion', { level: this.level, rank });
      }

      if (choices.length > 0) {
        this.pendingChoices = choices;
        this.state = 'levelup';
        this.onEvent('levelup', { level: this.level, isPromotion: promotion, rank, choices });
      } else {
        this.san = Math.min(this.maxSan, this.san + 25);
        this.addPop(this.width * 0.5, this.getDefenseY() - 30, '满级奖励 +25 SAN!', '#058541', 14);
      }
    }
  }

  applyDamageToEnemy(enemy, dmg, isCrit, slowPct) {
    enemy.hitFlash = 0.085;
    if (enemy.shield > 0) {
      enemy.shield -= 1;
      if (enemy.shield === 0) {
        this.addShieldShards(enemy.x, enemy.y);
        this.triggerShake(3.0, 0.032);
        this.addPop(enemy.x, enemy.y - 16, '🔓 咔嚓破盾!', '#0284C7', 13);
        this.onEvent('shield_break', {});
      }
      return;
    }

    // Defense Reflect perk: enemies close to the defense line take heavy bonus vulnerability!
    const stats = this.getStats();
    let finalDmg = dmg;
    if (stats.defenseReflectLv > 0 && !enemy.isBonus) {
      const proximity = Math.max(0, Math.min(1, enemy.y / this.getDefenseY()));
      if (proximity >= 0.48) {
        const vulnMult = 1 + (0.32 + stats.defenseReflectLv * 0.22) * ((proximity - 0.48) / 0.52);
        finalDmg *= vulnMult;
      }
    }

    enemy.hp -= finalDmg;
    if (slowPct > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 1.3);
    if (isCrit) {
      this.addPop(enemy.x + (this.random('visual') - 0.5) * 18, enemy.y - 16, `-${Math.round(finalDmg)}!`, '#DC2626', 13);
    }
  }

  triggerClearAllEvent(originX, originY, stats) {
    this.waves.push({ y: this.getDefenseY(), life: 0.45, maxLife: 0.45, color: '#07C160' });
    this.triggerShake(4.8, 0.045);
    this.showStamp('一键全部已读!', '全屏红点清零 · 爽!', '#058541');
    this.onEvent('clear_all', {});

    // Sweep all normal enemies, shatter shields & chunk elites/heavy sheets
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const other = this.enemies[i];
      if (other.isBonus) continue;
      other.shield = 0;
      if (other.isElite || other.kind === 'sheet_ultra') {
        other.hp -= Math.round(other.maxHp * 0.58);
        this.addPop(other.x, other.y, '🧹 重创破盾!', '#058541', 13);
      } else {
        this.enemies.splice(i, 1);
        this.kills += 1;
        this.killCombo += 1;
        this.killComboTimer = 2.8;
        this.spawnOrbs(other.x, other.y, Math.max(2, Math.floor(other.orbCount * 0.6)), other.xpTotal * stats.xpMult, other.orbTier);
        this.addKillBits(other.x, other.y, '#07C160', 4);
      }
    }
    if (this.boss) {
      this.boss.hp = Math.max(1, this.boss.hp - Math.round(this.boss.maxHp * 0.14));
      this.addPop(this.width * 0.5, this.boss.y + 32, '🧹 老板临时出差 -14% HP!', '#058541', 14);
    }
  }

  handleEnemyDefeated(enemy, stats) {
    this.kills += 1;
    this.killCombo += 1;
    this.killComboTimer = 2.8;
    this.comboPop = 1.0;

    const bonusXpMult = enemy.isBonus && stats.bonusHunterLv > 0 ? (1 + stats.bonusHunterLv * 0.5) : 1;
    const xpTotal = enemy.xpTotal * stats.xpMult * bonusXpMult;
    this.spawnOrbs(enemy.x, enemy.y, enemy.orbCount, xpTotal, enemy.orbTier);

    const bitColor = enemy.kind === 'im' || enemy.kind === 'im_spammer' ? '#FA5151'
      : enemy.kind === 'urgent' || enemy.kind === 'hopper' ? '#FB923C'
      : enemy.kind === 'meeting' || enemy.kind === 'shielded' ? '#3B82F6'
      : enemy.kind === 'sheet' || enemy.kind === 'sheet_ultra' ? '#16A34A'
      : enemy.isElite ? '#9333EA'
      : '#F59E0B';
    this.addKillBits(enemy.x, enemy.y, bitColor, enemy.isBonus || enemy.isElite ? 10 : 4);

    // Restrained hitstop + micro shake on chunky kills!
    if (enemy.kind === 'sheet' || enemy.kind === 'sheet_ultra' || enemy.isElite) {
      this.triggerShake(enemy.isElite ? 4.5 : 3.2, enemy.isElite ? 0.042 : 0.028);
    }

    // Split mechanic for heavy spreadsheets
    if (enemy.trait === 'split' && enemy.y < this.getDefenseY() - 55) {
      const neighbor = enemy.lane === 2 ? 1 : (enemy.lane === 0 ? 1 : (this.random('combat') < 0.5 ? 0 : 2));
      this.spawnTemplate('sheet_mini', enemy.lane, Math.max(24, enemy.y - 14));
      this.spawnTemplate('sheet_mini', neighbor, Math.max(24, enemy.y - 4));
      this.addPop(enemy.x, enemy.y - 14, '📑 返工分裂 ×2!', '#15803D', 12);
    }

    if (enemy.kind === 'bonus_clearall') {
      this.bonusCleared += 1;
      const totalHeal = (enemy.sanHeal || 0) + (stats.bonusHunterLv > 0 ? 10 : 0);
      this.san = Math.min(this.maxSan, this.san + totalHeal);
      this.triggerClearAllEvent(enemy.x, enemy.y, stats);
    } else if (enemy.isElite) {
      if (enemy.sanHeal > 0) this.san = Math.min(this.maxSan, this.san + enemy.sanHeal);
      this.addPop(enemy.x, enemy.y - 12, `👑 复盘过关! +${enemy.sanHeal} SAN`, '#7E22CE', 14);
      this.onEvent('bonus_kill', { kind: 'elite' });
    } else if (enemy.isBonus) {
      this.bonusCleared += 1;
      const totalHeal = (enemy.sanHeal || 0) + (stats.bonusHunterLv > 0 ? 10 : 0);
      if (totalHeal > 0) this.san = Math.min(this.maxSan, this.san + totalHeal);
      if (enemy.kind === 'bonus_gossip') {
        this.gossipBuffSec = 6.0;
        this.addPop(enemy.x, enemy.y - 10, `🍵 蛐蛐爽了! +${totalHeal} SAN`, '#059669', 14);
      } else if (enemy.kind === 'bonus_friend') {
        this.addPop(enemy.x, enemy.y - 10, `🧋 摸鱼大丰收! +${totalHeal} SAN`, '#D97706', 14);
      } else if (enemy.kind === 'bonus_milestone') {
        this.addPop(enemy.x, enemy.y - 10, '⭐ 难题破局! 经验暴涨!', '#7E22CE', 14);
      }
      this.onEvent('bonus_kill', { kind: enemy.kind });
    } else {
      this.onEvent('kill', { kind: enemy.kind });
    }
  }

  update(dt) {
    if (this.state !== 'playing') return;
    const rawStep = Math.min(0.05, dt);

    // Update screen shake & stamp even during hitstop/slowmo
    if (this.shakeMag > 0.1) {
      this.shakeMag *= Math.pow(0.002, rawStep);
      this.shakeX = (this.random('visual') - 0.5) * 2 * this.shakeMag;
      this.shakeY = (this.random('visual') - 0.5) * 2 * this.shakeMag;
    } else {
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }
    if (this.stamp) {
      this.stamp.life -= rawStep;
      if (this.stamp.life <= 0) this.stamp = null;
    }

    // Victory slow-motion dramatic climax after Boss defeat
    if (this.victorySlowMo > 0) {
      this.victorySlowMo -= rawStep;
      const slowStep = rawStep * 0.24;
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= slowStep;
        pt.x += pt.vx * slowStep;
        pt.y += pt.vy * slowStep;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.orbs.length - 1; i >= 0; i--) {
        const o = this.orbs[i];
        o.x += o.vx * slowStep;
        o.y += o.vy * slowStep;
        o.trail.push({ x: o.x, y: o.y });
        if (o.trail.length > 8) o.trail.shift();
      }
      if (this.victorySlowMo <= 0) {
        this.state = 'victory';
        this.onEvent('victory', this.getSummary());
      }
      return;
    }

    // Crisp micro-hitstop for meaty shield breaks & big kills
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - rawStep);
      return;
    }

    const step = rawStep;
    this.elapsed += step;

    const stats = this.getStats();
    this.maxSan = stats.maxSan;

    const targetPlayerX = this.getLaneCenterX(this.activeLane);
    this.playerX += (targetPlayerX - this.playerX) * Math.min(1, step * 18);

    // Day transition banner
    const dayInfo = this.getCurrentDayInfo();
    if (dayInfo.index > this.lastDayIndex) {
      this.lastDayIndex = dayInfo.index;
      this.addPop(this.width * 0.5, 118, `📅 进入${dayInfo.label} · ${DAYS[dayInfo.index].subtitle}`, '#1D4ED8', 14);
      this.onEvent('new_day', dayInfo);
    }

    if (this.gossipBuffSec > 0) this.gossipBuffSec = Math.max(0, this.gossipBuffSec - step);
    if (this.breachFlash > 0) this.breachFlash = Math.max(0, this.breachFlash - step);
    if (this.absorbBounce > 0) this.absorbBounce = Math.max(0, this.absorbBounce - step * 6.5);
    if (this.xpPulse > 0) this.xpPulse = Math.max(0, this.xpPulse - step * 4.5);
    if (this.comboPop > 0) this.comboPop = Math.max(0, this.comboPop - step * 5.0);
    if (this.orbComboTimer > 0) {
      this.orbComboTimer -= step;
      if (this.orbComboTimer <= 0) this.orbCombo = 0;
    }
    if (this.killComboTimer > 0) {
      this.killComboTimer -= step;
      if (this.killComboTimer <= 0) this.killCombo = 0;
    }

    const prevToiletActive = this.skills.toilet.dur > 0;
    const prevBlameActive = this.skills.blame.dur > 0;

    for (const k of ['toilet', 'coffee', 'blame']) {
      if (this.skills[k].dur > 0) this.skills[k].dur = Math.max(0, this.skills[k].dur - step);
      if (this.skills[k].cd > 0) this.skills[k].cd = Math.max(0, this.skills[k].cd - step);
    }

    if (this.skills.toilet.dur > 0 && stats.toiletHealPerSec > 0) {
      this.san = Math.min(this.maxSan, this.san + stats.toiletHealPerSec * step);
    }

    // Toilet end shockwave perk (buffed: breaks 2 shield layers + big knockback & damage!)
    if (prevToiletActive && this.skills.toilet.dur <= 0 && stats.toiletWaveLv > 0) {
      const defY = this.getDefenseY();
      this.waves.push({ y: defY, life: 0.38, maxLife: 0.38, color: '#06B6D4' });
      this.triggerShake(3.8, 0.032);
      for (const e of this.enemies) {
        if (!e.isBonus) {
          e.y = Math.max(24, e.y - 125 * stats.toiletWaveLv);
          if (e.shield > 0) {
            e.shield = Math.max(0, e.shield - 2 * stats.toiletWaveLv);
            if (e.shield === 0) this.addShieldShards(e.x, e.y);
          }
          this.applyDamageToEnemy(e, stats.baseDamage * 6.5 * stats.toiletWaveLv, true, 0.35);
        }
      }
      this.addPop(this.width * 0.5, defY - 24, '🌊 出厕破盾清场波!', '#0891B2', 14);
      this.onEvent('shockwave', {});
    }

    // Blame helper end boom perk + playful departure pop
    if (prevBlameActive && this.skills.blame.dur <= 0) {
      if (stats.blameBoomLv > 0) {
        for (const h of this.helpers) {
          this.addKillBits(h.x, this.getDefenseY() - 30, '#2563EB', 8);
          for (const e of this.enemies) {
            if (e.lane === h.lane && !e.isBonus) {
              this.applyDamageToEnemy(e, stats.baseDamage * 5.5 * stats.blameBoomLv, true, 0);
            }
          }
          this.addPop(h.x, this.getDefenseY() - 40, '💣 离职大礼包!', '#1D4ED8', 13);
        }
        this.onEvent('shockwave', {});
      } else {
        for (const h of this.helpers) {
          this.addPop(h.x, this.getPlayerY() - 24, '先润了~', '#3B82F6', 11.5);
        }
      }
      this.helpers = [];
    }

    // Smooth toilet soothing ambiance transition (paper ribbons & blooming flowers unfold/retract)
    const toiletTarget = this.skills.toilet.dur > 0 ? 1 : 0;
    this.toiletFxAlpha += (toiletTarget - this.toiletFxAlpha) * Math.min(1, step * (toiletTarget ? 7.5 : 6.0));
    if (this.toiletFxAlpha < 0.01 && toiletTarget === 0) this.toiletFxAlpha = 0;

    if (prevToiletActive && this.skills.toilet.dur <= 0) {
      this.onEvent('toilet_end', {});
    }

    // Animate gentle floating spa bubbles/petals during toilet pause
    for (const tb of this.toiletBubbles) {
      tb.y += tb.vy * step;
      tb.phase += step * 2.2;
      if (tb.y < 14) tb.y = this.getDefenseY() - 16;
    }

    // Update flying parabolic blame folders
    for (let i = this.flyingFolders.length - 1; i >= 0; i--) {
      const f = this.flyingFolders[i];
      f.t += step;
      if (f.t >= f.dur) {
        this.absorbRings.push({ x: f.toX, y: f.toY, r: 10, maxR: 52, color: '#2563EB', life: 0.28, maxLife: 0.28 });
        this.flyingFolders.splice(i, 1);
      }
    }

    // Optional Auto-Skill AI
    if (this.autoSkill) {
      const defY = this.getDefenseY();
      const urgentDanger = this.enemies.some(e => !e.isBonus && e.y > defY - 72) || this.bossWarnings.some(w => w.timer < 0.45);
      if (urgentDanger && this.skills.toilet.cd <= 0) this.triggerSkill('toilet');
      if (this.skills.blame.cd <= 0 && (this.enemies.length >= 2 || this.boss)) this.triggerSkill('blame');
      if (this.skills.coffee.cd <= 0 && (this.enemies.length >= 3 || this.boss)) this.triggerSkill('coffee');
    }

    // Player auto-fire
    const currentFireRate = stats.fireRate * (this.skills.coffee.dur > 0 ? stats.coffeeRateMult : 1);
    this.fireTimer += step;
    if (this.fireTimer >= 1 / currentFireRate) {
      this.fireTimer = 0;
      this.fireFromUnit(this.activeLane, false, stats);
    }

    // Helper smart repositioning, squash-land pop, recoil & auto-fire
    if (this.skills.blame.dur > 0 && this.helpers.length > 0) {
      const desiredLanes = this.pickSmartHelperLanes(this.helpers.length);
      for (let i = 0; i < this.helpers.length; i++) {
        const h = this.helpers[i];
        if (h.deployDelay > 0) {
          h.deployDelay = Math.max(0, h.deployDelay - step);
          if (h.deployDelay === 0) {
            h.landPop = 1.0;
            this.onEvent('helper_land', { lane: h.lane });
          }
          continue;
        }
        if (h.landPop > 0) h.landPop = Math.max(0, h.landPop - step * 5.5);
        if (h.recoil > 0) h.recoil = Math.max(0, h.recoil - step * 7.5);
        if (h.quipTimer > 0) h.quipTimer = Math.max(0, h.quipTimer - step);

        h.lane = desiredLanes[i] ?? desiredLanes[0];
        const tx = this.getLaneCenterX(h.lane);
        h.x += (tx - h.x) * Math.min(1, step * 14);
        h.fireTimer += step;
        if (h.fireTimer >= 1 / stats.blameFireRate) {
          h.fireTimer = 0;
          h.recoil = 1.0;
          this.fireFromUnit(h.lane, true, stats);
        }
      }
    }

    // Grid freeze during 「带薪如厕」
    const gridFrozen = this.skills.toilet.dur > 0;
    if (!gridFrozen) {
      if (!this.bossSpawned && this.elapsed >= BOSS_SPAWN_SEC) {
        this.spawnBoss();
      } else {
        this.updateSpawner(step, stats);
      }
    }

    if (this.boss) {
      if (gridFrozen) {
        if (this.boss.hitFlash > 0) this.boss.hitFlash = Math.max(0, this.boss.hitFlash - step);
      } else {
        this.updateBoss(step);
      }
    }

    // Move bullets & collisions
    const defY = this.getDefenseY();
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.y -= b.speed * step;

      let removeBullet = b.y < -20;

      if (!removeBullet && this.boss && b.y <= this.boss.y + this.boss.h * 0.55) {
        const isWeak = b.lane === this.boss.weakLane;
        const dealt = b.dmg * (isWeak ? 1.55 : 1);
        this.boss.hp -= dealt;
        this.boss.hitFlash = 0.07;
        if (isWeak || b.isCrit) {
          this.addPop(b.x, this.boss.y + 34, isWeak ? `弱点 -${Math.round(dealt)}!` : `-${Math.round(dealt)}`, isWeak ? '#D97706' : '#DC2626', 13);
        }
        removeBullet = true;
        if (this.boss.hp <= 0) {
          this.spawnOrbs(this.width * 0.5, this.boss.y + 20, 28, 320, 'large');
          this.addKillBits(this.width * 0.5, this.boss.y + 10, '#F59E0B', 24);
          this.boss = null;
          this.bossWarnings = [];
          this.triggerShake(6.0, 0);
          this.showStamp('18:00 打卡下班!', '老板大饼已粉碎 · 恭喜通关', '#058541');
          this.victorySlowMo = 0.58;
          this.onEvent('boss_defeated', {});
          return;
        }
      }

      if (!removeBullet) {
        let hitEnemy = null;
        for (const e of this.enemies) {
          if (e.lane === b.lane && !b.hitIds.has(e.id)) {
            if (Math.abs(b.y - e.y) <= e.h * 0.52 + 10) {
              if (!hitEnemy || e.y > hitEnemy.y) hitEnemy = e;
            }
          }
        }
        if (hitEnemy) {
          b.hitIds.add(hitEnemy.id);
          this.applyDamageToEnemy(hitEnemy, b.dmg, b.isCrit, b.slowPct);

          if (b.splashRatio > 0) {
            this.splashRings.push({ x: hitEnemy.x, y: hitEnemy.y, r: 10, maxR: 104, life: 0.22, maxLife: 0.22 });
            for (const other of this.enemies) {
              if (other.id !== hitEnemy.id && Math.abs(other.lane - b.lane) === 1 && Math.abs(other.y - hitEnemy.y) < 82) {
                this.applyDamageToEnemy(other, b.dmg * b.splashRatio, false, b.slowPct * 0.5);
              }
            }
          }

          if (b.pierceLeft > 0) {
            b.pierceLeft -= 1;
          } else {
            removeBullet = true;
          }
        }
      }

      if (removeBullet) this.bullets.splice(i, 1);
    }

    // Update enemies (guard index because clear-all bonus can remove multiple enemies mid-loop)
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (i >= this.enemies.length) {
        i = this.enemies.length - 1;
        if (i < 0) break;
      }
      const e = this.enemies[i];
      if (!e) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - step);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - step);

      if (e.hp <= 0) {
        this.enemies.splice(i, 1);
        this.handleEnemyDefeated(e, stats);
        continue;
      }

      if (!gridFrozen) {
        // 1. Mid-lane Dash trait (加急需求 sudden sprint!)
        if (e.trait === 'dash' && !e.dashed && e.y >= defY * 0.42) {
          e.dashed = true;
          e.speed *= 1.55;
          this.addPop(e.x, e.y - 16, '🔥 老板催了! 冲刺!', '#EA580C', 12);
        }

        // 2. Sideways Lane-Hop trait (跨部门甩锅怪 jumps to adjacent lane!)
        if (e.trait === 'hop' && e.hopsLeft > 0) {
          const triggerByY = e.y >= defY * 0.34 && e.hopsLeft === 1;
          const triggerByHp = e.hp <= e.maxHp * 0.60;
          if (triggerByY || triggerByHp) {
            e.hopsLeft -= 1;
            const choices = e.lane === 0 ? [1] : e.lane === 2 ? [1] : [0, 2];
            e.lane = choices[Math.floor(this.random('combat') * choices.length)];
            this.addPop(e.x, e.y - 14, '⇄ 甩锅切列!', '#D97706', 12);
          }
        }

        // 3. Spammer Grow trait (@所有人 red badge grows +5!)
        if (e.trait === 'grow') {
          e.traitTimer -= step;
          if (e.traitTimer <= 0) {
            e.traitTimer = 3.4;
            e.hp += 5;
            e.maxHp = Math.max(e.maxHp, e.hp);
            this.addPop(e.x, e.y - 16, '💬 +5 新消息!', '#DC2626', 12);
          }
        }

        // 4. Meeting Summon trait (拉群对齐 drops mini tasks into neighbor lane!)
        if (e.trait === 'summon') {
          e.traitTimer -= step;
          if (e.traitTimer <= 0 && this.enemies.length < 16) {
            e.traitTimer = 4.6;
            const neighbor = e.lane === 1 ? (this.random('combat') < 0.5 ? 0 : 2) : 1;
            this.spawnTemplate('im_small', neighbor, Math.max(24, e.y + 6));
            this.addPop(e.x, e.y - 16, '📢 拉人入群!', '#2563EB', 11.5);
          }
        }

        // 5. Elite Audit trait (regenerates shield + drops mini add!)
        if (e.trait === 'elite') {
          e.traitTimer -= step;
          if (e.traitTimer <= 0) {
            e.traitTimer = 6.2;
            e.shield = Math.min(e.maxShield, e.shield + 3);
            const neighbor = (e.lane + 1) % 3;
            if (this.enemies.length < 15) this.spawnTemplate('sheet_mini', neighbor, Math.max(28, e.y + 12));
            this.addPop(e.x, e.y - 20, '🔒 复盘补盾 +3!', '#7E22CE', 12);
          }
        }

        const slowFactor = e.slowTimer > 0 ? (1 - stats.slowPct) : 1;
        e.y += e.speed * slowFactor * this.tuning.enemySpeedMult * step;
      }
      // Smooth horizontal slide so lane-hopping looks snappy & readable
      const targetEx = this.getLaneCenterX(e.lane);
      e.x += (targetEx - e.x) * Math.min(1, step * 16);

      if (e.y + e.h * 0.42 >= defY) {
        this.enemies.splice(i, 1);
        if (!e.isBonus) {
          this.san = Math.max(0, this.san - e.sanDmg);
          this.breachFlash = 0.3;
          this.triggerShake(3.5, 0);
          this.addPop(e.x, defY - 12, `-${e.sanDmg} SAN`, '#E11D48', 14);
          this.onEvent('breach', { dmg: e.sanDmg, san: this.san });

          // Defense Reflect perk: counter-shockwave damages & slows all enemies on breach!
          if (stats.defenseReflectLv > 0 && this.san > 0) {
            this.waves.push({ y: defY, life: 0.34, maxLife: 0.34, color: '#7C3AED' });
            for (const other of this.enemies) {
              if (!other.isBonus) {
                other.y = Math.max(24, other.y - 60);
                if (other.shield > 0) other.shield = Math.max(0, other.shield - 1);
                this.applyDamageToEnemy(other, stats.baseDamage * 4.5 * stats.defenseReflectLv, true, 0.4);
              }
            }
            this.addPop(this.width * 0.5, defY - 30, '⚡ 摸鱼反甲反震全屏!', '#7C3AED', 13);
          }

          if (this.san <= 0) {
            this.state = 'gameover';
            this.onEvent('gameover', this.getSummary());
            return;
          }
        }
      }
    }

    // Global Auto-Absorb Orbs with curved ribbon trails + workstation bounce!
    const px = this.playerX;
    const py = this.getPlayerY();
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.age += step;

      if (o.age < o.delay) {
        o.x += o.vx * step;
        o.y += o.vy * step;
        o.vx *= Math.pow(0.05, step);
        o.vy *= Math.pow(0.05, step);
        o.x = Math.max(10, Math.min(this.width - 10, o.x));
        o.y = Math.max(16, Math.min(defY - 6, o.y));
      } else {
        const dx = px - o.x;
        const dy = py - o.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const flyTime = o.age - o.delay;
        const speed = 460 + flyTime * 920;

        // Add subtle perpendicular curve early in flight so absorption streams look super fluid
        const curveFade = Math.max(0, 1 - flyTime * 2.2);
        const nx = dx / dist;
        const ny = dy / dist;
        const perpX = -ny * o.curveSign * curveFade * 0.55;
        const perpY = nx * o.curveSign * curveFade * 0.55;

        o.x += (nx + perpX) * speed * step;
        o.y += (ny + perpY) * speed * step;

        if (dist < 26) {
          this.xp += o.xp;
          this.totalXp += o.xp;
          this.absorbBounce = 1.0;
          this.xpPulse = 1.0;
          this.absorbRings.push({ x: px, y: py, r: 12, maxR: 44, color: o.color, life: 0.24, maxLife: 0.24 });
          this.orbCombo = Math.min(18, this.orbCombo + 1);
          this.orbComboTimer = 0.65;
          this.orbs.splice(i, 1);
          this.onEvent('orb', { combo: this.orbCombo });
          this.checkLevelUp();
          if (this.state !== 'playing') return;
          continue;
        }
      }

      // Record ribbon trail points
      o.trail.push({ x: o.x, y: o.y });
      if (o.trail.length > 8) o.trail.shift();
    }

    // Update absorption pulse rings, splash rings, shield shards, pops, particles, shockwaves
    for (let i = this.absorbRings.length - 1; i >= 0; i--) {
      const r = this.absorbRings[i];
      r.life -= step;
      if (r.life <= 0) this.absorbRings.splice(i, 1);
    }
    for (let i = this.splashRings.length - 1; i >= 0; i--) {
      const r = this.splashRings[i];
      r.life -= step;
      if (r.life <= 0) this.splashRings.splice(i, 1);
    }
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life -= step;
      s.x += s.vx * step;
      s.y += s.vy * step;
      s.rot += s.vrot * step;
      if (s.life <= 0) this.shards.splice(i, 1);
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.life -= step;
      p.y -= 36 * step;
      if (p.life <= 0) this.pops.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= step;
      pt.x += pt.vx * step;
      pt.y += pt.vy * step;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.life -= step;
      w.y -= 340 * step;
      if (w.life <= 0) this.waves.splice(i, 1);
    }
  }

  triggerComboWave(dayIdx) {
    const patterns = dayIdx === 0
      ? ['voice_squad', 'three_lane_rush']
      : dayIdx === 1
      ? ['voice_squad', 'blame_hoppers', 'three_lane_rush']
      : ['blame_hoppers', 'shield_jam', 'rework_storm', 'three_lane_rush'];
    const pick = patterns[Math.floor(this.random('combo') * patterns.length)];

    if (pick === 'voice_squad') {
      this.spawnTemplate('im_voice', 0, -18);
      this.spawnTemplate('im_voice', 0, -64);
      this.spawnTemplate('im_voice', 0, -110);
      this.spawnTemplate('urgent_fast', 1, -24);
      this.addPop(this.width * 0.5, 114, '🎙️ 60秒语音方阵压境!', '#DC2626', 14);
    } else if (pick === 'blame_hoppers') {
      this.spawnTemplate('urgent_hopper', 0, -20);
      this.spawnTemplate('urgent_hopper', 2, -46);
      this.spawnTemplate('im_spammer', 1, -30);
      this.addPop(this.width * 0.5, 114, '🔀 跨部门大甩锅 · 满屏跳列!', '#D97706', 14);
    } else if (pick === 'shield_jam') {
      this.spawnTemplate('urgent_shield', 1, -20);
      this.spawnTemplate('urgent_shield', 0, -56);
      this.spawnTemplate('sheet_heavy', 2, -24);
      this.addPop(this.width * 0.5, 114, '🔒 审批堵车 · 蓝盾夹击!', '#1D4ED8', 14);
    } else if (pick === 'rework_storm') {
      this.spawnTemplate('sheet_heavy', 2, -20);
      this.spawnTemplate('urgent_fast', 1, -36);
      this.spawnTemplate('im_spammer', 0, -24);
      this.addPop(this.width * 0.5, 114, '📊 返工风暴 · 三线齐压!', '#15803D', 14);
    } else {
      this.spawnTemplate('im_group', 0, -20);
      this.spawnTemplate('urgent_fast', 1, -20);
      this.spawnTemplate(dayIdx >= 2 ? 'sheet_heavy' : 'urgent_hopper', 2, -20);
      this.addPop(this.width * 0.5, 114, '📢 全员拉群 · 三线总攻!', '#E11D48', 14);
    }
    this.onEvent('boss_warn', {});
  }

  updateSpawner(step, stats) {
    const dayIdx = this.getCurrentDayInfo().index;
    const pressure = this.isPressureWave();
    const pressureRateMult = pressure ? (this.level === 4 ? 1.20 : 1.36) : 1.0;
    const maxEnemies = pressure ? (this.level === 4 ? 13 : 17) : 14;

    // Spawn Mid-Week Elite Auditor once on Day 3 (Wed) and Day 4 (Thu)
    if (!this.boss && (dayIdx === 2 || dayIdx === 3) && !this.eliteSpawnedDays.has(dayIdx)) {
      const dayStart = DAYS[dayIdx].startSec;
      if (this.elapsed >= dayStart + 24) {
        this.eliteSpawnedDays.add(dayIdx);
        this.spawnTemplate('elite_audit', 1, -36);
        this.addPop(this.width * 0.5, 118, '👑 精英降临 · 周中绩效审计!', '#7E22CE', 15);
        this.onEvent('boss_warn', {});
      }
    }

    // Coordinated "手忙脚乱" multi-lane combo waves
    if (!this.boss) {
      this.comboWaveTimer -= step * (pressure ? 1.20 : 1.0);
      if (this.comboWaveTimer <= 0 && this.enemies.length < maxEnemies - 2) {
        this.comboWaveTimer = Math.max(15, 25 - dayIdx * 2.2);
        this.triggerComboWave(dayIdx);
      }
    }

    const baseInterval = this.boss ? 2.0 : Math.max(0.52, 1.42 - dayIdx * 0.21);
    this.spawnTimer -= step * this.tuning.spawnRateMult * pressureRateMult;

    if (this.spawnTimer <= 0 && this.enemies.length < maxEnemies) {
      const row = this.streams?.wave(this.waveIndex++);
      this.spawnTimer = baseInterval * (0.82 + (row?.interval ?? Math.random()) * 0.34);
      const r = (row?.type ?? Math.random());

      if (pressure) {
        if (this.level === 4) {
          // Exciting Lv.4 gate without brick-walling early non-DPS builds
          this.spawnTemplate(r < 0.32 ? 'im_small' : r < 0.56 ? 'im_group' : r < 0.80 ? 'urgent_fast' : 'urgent_hopper');
        } else if (this.level === 9) {
          this.spawnTemplate(r < 0.18 ? 'im_spammer' : r < 0.40 ? 'urgent_fast' : r < 0.58 ? 'urgent_hopper' : r < 0.76 ? 'urgent_shield' : 'sheet_heavy');
        } else {
          this.spawnTemplate(r < 0.16 ? 'im_spammer' : r < 0.34 ? 'urgent_fast' : r < 0.50 ? 'urgent_hopper' : r < 0.68 ? 'urgent_shield' : r < 0.85 ? 'sheet_heavy' : 'sheet_ultra');
        }
      } else if (dayIdx === 0) {
        this.spawnTemplate(r < 0.52 ? 'im_small' : r < 0.74 ? 'im_voice' : r < 0.90 ? 'im_group' : 'urgent_fast');
      } else if (dayIdx === 1) {
        this.spawnTemplate(r < 0.26 ? 'im_group' : r < 0.42 ? 'im_spammer' : r < 0.66 ? 'urgent_fast' : r < 0.86 ? 'urgent_hopper' : 'urgent_meeting');
      } else if (dayIdx === 2) {
        this.spawnTemplate(r < 0.18 ? 'im_spammer' : r < 0.36 ? 'urgent_fast' : r < 0.52 ? 'urgent_hopper' : r < 0.70 ? 'urgent_shield' : r < 0.86 ? 'urgent_meeting' : 'sheet_heavy');
      } else {
        this.spawnTemplate(r < 0.16 ? 'im_spammer' : r < 0.32 ? 'urgent_fast' : r < 0.48 ? 'urgent_hopper' : r < 0.64 ? 'urgent_shield' : r < 0.80 ? 'sheet_heavy' : 'sheet_ultra');
      }
    }

    // Periodic friendly welfare events (including rare 「🧹 一键全部已读」!)
    const bonusFreqMult = stats.bonusHunterLv > 0 ? (1 + stats.bonusHunterLv * 0.9) : 1;
    this.bonusTimer -= step * bonusFreqMult;
    if (this.bonusTimer <= 0 && !this.boss) {
      this.bonusTimer = 18 + this.random('bonus') * 6;
      const roll = this.random('bonus');
      if (roll < 0.34) this.spawnTemplate('bonus_gossip');
      else if (roll < 0.66) this.spawnTemplate('bonus_friend');
      else if (roll < 0.84) this.spawnTemplate('bonus_milestone');
      else this.spawnTemplate('bonus_clearall');
    }
  }

  updateBoss(step) {
    const b = this.boss;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - step);
    if (b.y < b.targetY) {
      b.y = Math.min(b.targetY, b.y + 110 * step);
      return;
    }

    // Boss Phase 2 enrage at 50% HP
    if (!b.phase2 && b.hp <= b.maxHp * 0.5) {
      b.phase2 = true;
      b.quote = '“红温了！今晚不改完谁也别想下班！！”';
      this.addPop(this.width * 0.5, b.y + 48, '🔥 老板红温二阶段 · 双列重砸!', '#DC2626', 14);
      this.onEvent('boss_warn', {});
    }

    b.weakSwitchTimer -= step;
    if (b.weakSwitchTimer <= 0) {
      b.weakSwitchTimer = b.phase2 ? 4.2 : 5.0;
      b.weakLane = (b.weakLane + 1 + Math.floor(this.random('boss') * 2)) % 3;
      this.addPop(this.getLaneCenterX(b.weakLane), b.y + 46, '⚡ 老板破绽切换至此列!', '#D97706', 12);
    }

    b.attackTimer -= step;
    if (b.attackTimer <= 0) {
      b.attackTimer = b.phase2 ? 4.0 : 4.8;
      const lane1 = Math.floor(this.random('boss') * 3);
      this.bossWarnings.push({ lane: lane1, timer: 1.65, maxTimer: 1.65 });
      if (b.phase2) {
        const lane2 = (lane1 + 1 + Math.floor(this.random('boss') * 2)) % 3;
        this.bossWarnings.push({ lane: lane2, timer: 1.65, maxTimer: 1.65 });
      }
      this.onEvent('boss_warn', { lane: lane1 });
    }

    b.summonTimer -= step;
    if (b.summonTimer <= 0 && this.enemies.length < 7) {
      b.summonTimer = b.phase2 ? 4.6 : 5.5;
      const addType = b.phase2 ? (this.random('boss') < 0.5 ? 'urgent_hopper' : 'urgent_shield') : (this.random('boss') < 0.5 ? 'im_group' : 'urgent_fast');
      this.spawnTemplate(addType, Math.floor(this.random('boss') * 3), b.y + 38);
    }

    const defY = this.getDefenseY();
    for (let i = this.bossWarnings.length - 1; i >= 0; i--) {
      const w = this.bossWarnings[i];
      w.timer -= step;
      if (w.timer <= 0) {
        this.bossWarnings.splice(i, 1);
        const cx = this.getLaneCenterX(w.lane);
        if (this.activeLane === w.lane) {
          this.san = Math.max(0, this.san - 18);
          this.breachFlash = 0.35;
          this.addPop(cx, defY - 18, '-18 SAN 周末加班重砸!', '#E11D48', 14);
          this.onEvent('breach', { dmg: 18, san: this.san });
          if (this.san <= 0) {
            this.state = 'gameover';
            this.onEvent('gameover', this.getSummary());
            return;
          }
        } else {
          this.addPop(cx, defY - 18, '惊险躲过周末加班!', '#058541', 13);
        }
      }
    }
  }

  getSummary() {
    const dayInfo = this.getCurrentDayInfo();
    const rank = this.getRank();
    return {
      victory: this.state === 'victory',
      dayLabel: dayInfo.label,
      clock: this.state === 'victory' ? '18:00' : dayInfo.clock,
      elapsedSec: Math.round(this.elapsed),
      level: this.level,
      rankName: rank.name,
      kills: this.kills,
      bonusCleared: this.bonusCleared,
      totalXp: Math.round(this.totalXp),
      title: getBuildTitle(this.perkLevels, this.level, { kills: this.kills }),
      perks: Object.entries(this.perkLevels).map(([id, lv]) => ({
        ...getPerkById(id),
        level: lv
      }))
    };
  }
}
