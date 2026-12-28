// web/main.js — Thin web shell connecting Canvas, input, HUD, native <dialog> upgrades & ?debug=1 drawer

import { monday, validWeek, WeeklyClock } from '../core/weekly.js';
import { share } from '../../games/duel.js';
import { LANE_META } from '../core/config.js';
import { PERK_CATEGORIES, RARITY_META, getPerkById } from '../core/perks.js';
import { OfficeSurvivorEngine } from '../core/engine.js';
import { OfficeRenderer } from '../core/renderer.js';
import { OfficeAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const weekly = document.getElementById('weekly');
const requested = params.get('week');
let week = validWeek(requested) ? requested : monday();
weekly.checked = validWeek(requested);
document.getElementById('week-date').textContent = week;
let clock = null;
let autoUsed = false;
function input(fn) {
  if (!clock) fn();
  else if (engine.state === 'playing') clock.inputs.push(fn);
}

const BEST_KEY = 'office_survivor_best_v1';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const arenaWrap = document.getElementById('arena-wrap');

const hudDay = document.getElementById('hud-day');
const hudClock = document.getElementById('hud-clock');
const hudSub = document.getElementById('hud-sub');
const hudRank = document.getElementById('hud-rank');
const hudLv = document.getElementById('hud-lv');
const hudSanText = document.getElementById('hud-san-text');
const hudSanBar = document.getElementById('hud-san-bar');
const hudXpText = document.getElementById('hud-xp-text');
const hudXpBar = document.getElementById('hud-xp-bar');
const hudKills = document.getElementById('hud-kills');
const perkBar = document.getElementById('perk-bar');
const laneHeaders = document.querySelectorAll('.lane-tab');

const startOverlay = document.getElementById('start-overlay');
const btnStart = document.getElementById('btn-start');
const btnAuto = document.getElementById('btn-auto');
const autoDot = document.getElementById('auto-dot');
const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');
const btnDebugToggle = document.getElementById('btn-debug-toggle');
const debugDrawer = document.getElementById('debug-drawer');

const upgradeDialog = document.getElementById('upgrade-dialog');
const upgradeTitle = document.getElementById('upgrade-dialog-title');
const upgradeSub = document.getElementById('upgrade-dialog-sub');
const upgradeBadge = document.getElementById('upgrade-lv-badge');
const upgradeList = document.getElementById('upgrade-options');

const resultDialog = document.getElementById('result-dialog');
const resultTitle = document.getElementById('result-title');
const resultSub = document.getElementById('result-sub');
const resultStats = document.getElementById('result-stats');
const resultPerks = document.getElementById('result-perks');
const btnRestart = document.getElementById('btn-restart');

const audio = new OfficeAudio();
const renderer = new OfficeRenderer();

const engine = new OfficeSurvivorEngine({
  width: 390,
  height: 540,
  onEvent(type, payload) {
    if (type === 'shoot') audio.playShoot(payload.powered, payload.isHelper);
    else if (type === 'lane') audio.playLaneSwitch();
    else if (type === 'orb') audio.playOrb(payload.combo);
    else if (type === 'kill') audio.playKill(false, payload.kind);
    else if (type === 'bonus_kill') audio.playKill(true, payload.kind);
    else if (type === 'shield_break') audio.playShieldBreak();
    else if (type === 'clear_all') audio.playClearAll();
    else if (type === 'promotion') audio.playPromotion();
    else if (type === 'boss_defeated') audio.playClearAll();
    else if (type === 'skill') audio.playSkill(payload.key, payload);
    else if (type === 'toilet_end') audio.stopToiletMusic();
    else if (type === 'helper_land') audio.playHelperLand();
    else if (type === 'breach') audio.playBreach();
    else if (type === 'boss_warn' || type === 'boss_spawn') audio.playBossWarn();
    else if (type === 'levelup') {
      audio.stopToiletMusic();
      if (!payload.isPromotion) audio.playLevelUp();
      openUpgradeModal(payload);
    } else if (type === 'pressure_start') {
      audio.playBossWarn();
    } else if (type === 'victory') {
      audio.playVictory();
      saveBest(payload);
      openResultModal(payload);
    } else if (type === 'gameover') {
      audio.stopToiletMusic();
      audio.playBreach();
      saveBest(payload);
      openResultModal(payload);
    } else if (type === 'upgrade_picked') {
      renderOwnedPerks();
    }
  }
});

// --- Responsive HiDPI Canvas Sizing ---
function resizeCanvas() {
  const rect = arenaWrap.getBoundingClientRect();
  const w = Math.max(280, Math.floor(rect.width));
  const h = Math.max(380, Math.floor(rect.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  if (clock) ctx.setTransform(canvas.width / 390, 0, 0, canvas.height / 540, 0, 0);
  else {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    engine.resize(w, h);
  }
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// --- Lane Header & Pointer / Swipe Controls ---
function syncLaneHeaders() {
  laneHeaders.forEach((btn, idx) => {
    btn.classList.toggle('active', idx === engine.activeLane);
  });
}

laneHeaders.forEach((btn, idx) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    input(() => engine.setLane(idx));
    syncLaneHeaders();
  });
});

let swipeStartX = null;
let swipeMoved = false;

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  swipeStartX = e.clientX;
  swipeMoved = false;
  const rect = canvas.getBoundingClientRect();
  const lane = Math.floor(((e.clientX - rect.left) / rect.width) * 3);
  input(() => engine.setLane(lane));
  syncLaneHeaders();
});

canvas.addEventListener('pointermove', (e) => {
  if (swipeStartX === null) return;
  const dx = e.clientX - swipeStartX;
  if (Math.abs(dx) > 36) {
    swipeMoved = true;
    const rect = canvas.getBoundingClientRect();
    const lane = Math.floor(((e.clientX - rect.left) / rect.width) * 3);
    input(() => engine.setLane(lane));
    syncLaneHeaders();
  }
});

window.addEventListener('pointerup', () => {
  swipeStartX = null;
  swipeMoved = false;
});

// Keyboard shortcuts (A/S/D or Left/Right for lanes; 1/2/3 or J/K/L for skills; Space pause)
window.addEventListener('keydown', (e) => {
  if (upgradeDialog.open || resultDialog.open) return;
  const k = e.key.toLowerCase();
  if (k === 'a' || k === 'arrowleft') {
    if (k === 'a') input(() => engine.setLane(0));
    else input(() => engine.shiftLane(-1));
    syncLaneHeaders();
  } else if (k === 's') {
    input(() => engine.setLane(1));
    syncLaneHeaders();
  } else if (k === 'd' || k === 'arrowright') {
    if (k === 'd') input(() => engine.setLane(2));
    else input(() => engine.shiftLane(1));
    syncLaneHeaders();
  } else if (k === '1' || k === 'j') {
    audio.unlock();
    input(() => engine.triggerSkill('toilet'));
  } else if (k === '2' || k === 'k') {
    audio.unlock();
    input(() => engine.triggerSkill('coffee'));
  } else if (k === '3' || k === 'l') {
    audio.unlock();
    input(() => engine.triggerSkill('blame'));
  } else if (k === ' ') {
    e.preventDefault();
    engine.togglePause();
    btnPause.textContent = engine.state === 'paused' ? '继续' : '暂停';
  }
});

// --- Skill Buttons ---
const skillBtns = {
  toilet: {
    btn: document.getElementById('skill-toilet'),
    bar: document.getElementById('cd-toilet-bar'),
    badge: document.getElementById('cd-toilet-txt'),
    sub: document.getElementById('sub-toilet'),
    defaultSub: '格子暂停 [1]',
    defaultTag: '防',
    defaultCls: 'tag-防'
  },
  coffee: {
    btn: document.getElementById('skill-coffee'),
    bar: document.getElementById('cd-coffee-bar'),
    badge: document.getElementById('cd-coffee-txt'),
    sub: document.getElementById('sub-coffee'),
    defaultSub: '兴奋爆发 [2]',
    defaultTag: '攻',
    defaultCls: 'tag-攻'
  },
  blame: {
    btn: document.getElementById('skill-blame'),
    bar: document.getElementById('cd-blame-bar'),
    badge: document.getElementById('cd-blame-txt'),
    sub: document.getElementById('sub-blame'),
    defaultSub: '智能副炮 [3]',
    defaultTag: '辅',
    defaultCls: 'tag-辅'
  }
};

function getSkillMastery(skillKey) {
  let totalLv = 0;
  let hasPurple = false;
  let hasGold = false;
  for (const [id, lv] of Object.entries(engine.perkLevels)) {
    if (!lv) continue;
    const p = getPerkById(id);
    if (!p || p.category !== skillKey) continue;
    totalLv += lv;
    if (p.rarity === 'purple') hasPurple = true;
    if (p.rarity === 'gold') hasGold = true;
  }
  let tier = 0;
  if (hasGold || totalLv >= 5) tier = 3;
  else if (hasPurple || totalLv >= 3) tier = 2;
  else if (totalLv >= 1) tier = 1;
  return { tier, totalLv };
}

function updateSkillMasteryUI() {
  for (const [key, ui] of Object.entries(skillBtns)) {
    const { tier, totalLv } = getSkillMastery(key);
    ui.btn.classList.remove('tier-1', 'tier-2', 'tier-3');
    if (tier > 0) ui.btn.classList.add(`tier-${tier}`);
    if (ui.sub) {
      if (tier === 3) ui.sub.textContent = `👑 传说觉醒 · 强化+${totalLv}`;
      else if (tier === 2) ui.sub.textContent = `★★ 史诗 · 强化+${totalLv}`;
      else if (tier === 1) ui.sub.textContent = `★ 精良 · 强化+${totalLv}`;
      else ui.sub.textContent = ui.defaultSub;
    }
  }
}

Object.entries(skillBtns).forEach(([key, ui]) => {
  ui.btn.addEventListener('click', () => {
    audio.unlock();
    input(() => engine.triggerSkill(key));
  });
});

// --- Start, Auto, Mute, Pause ---
function startGame() {
  audio.unlock();
  audio.stopToiletMusic();
  startOverlay.classList.add('hidden');
  if (resultDialog.open) resultDialog.close();
  if (weekly.checked) {
    if (!clock && !validWeek(requested)) week = monday();
    clock = new WeeklyClock();
    weekly.disabled = true;
    resizeCanvas();
    lastTime = performance.now();
  }
  engine.start(clock ? week : null);
  if (clock) {
    autoUsed = btnAuto.getAttribute('aria-pressed') === 'true';
    engine.setAutoSkill(autoUsed);
  }
  syncLaneHeaders();
  renderOwnedPerks();
  btnPause.textContent = '暂停';
}

btnStart.addEventListener('click', startGame);
btnRestart.addEventListener('click', startGame);

btnAuto.addEventListener('click', () => {
  if (clock && engine.state !== 'playing') return;
  audio.unlock();
  const next = clock ? btnAuto.getAttribute('aria-pressed') !== 'true' : !engine.autoSkill;
  input(() => {
    engine.setAutoSkill(next);
    if (clock && next) autoUsed = true;
  });
  btnAuto.setAttribute('aria-pressed', String(next));
  autoDot.className = 'dot ' + (next ? 'on' : '');
});

btnMute.addEventListener('click', () => {
  audio.unlock();
  audio.setMuted(!audio.muted);
  btnMute.textContent = audio.muted ? '🔇' : '🔊';
});

btnPause.addEventListener('click', () => {
  engine.togglePause();
  btnPause.textContent = engine.state === 'paused' ? '继续' : '暂停';
});

// --- Native <dialog> 3-Pick Roguelite Upgrade Modal (White/Blue/Purple/Gold full-card tint) ---
function openUpgradeModal({ level, isPromotion, rank, choices }) {
  upgradeBadge.classList.toggle('is-promo', !!isPromotion);
  if (isPromotion) {
    upgradeBadge.textContent = `🎉 职级晋升 · Lv.${level} ${rank.name}`;
    upgradeTitle.textContent = `恭喜晋升【${rank.name}】· 大升级必出紫/金！`;
    upgradeSub.textContent = '基础战力已提升并回复 +15 SAN，快挑一项强力大技能！';
  } else {
    upgradeBadge.textContent = `摸鱼升级 · Lv.${level}（${rank.name}）`;
    upgradeTitle.textContent = '请选择 1 项当局肉鸽强化（立刻生效）';
    upgradeSub.textContent = '品质色阶：白 · 普通 / 蓝 · 精良 / 紫 · 史诗 / 金 · 传说大技';
  }
  upgradeList.innerHTML = '';

  choices.forEach((p, idx) => {
    const cat = PERK_CATEGORIES[p.category];
    const rar = RARITY_META[p.rarity];
    const btn = document.createElement('button');
    btn.type = 'submit';
    btn.value = p.id;
    btn.className = `perk-choice rarity-${p.rarity}`;
    if (idx === 0) btn.autofocus = true;

    const lvBadge = p.currentLevel === 0
      ? '新获得'
      : `Lv.${p.currentLevel} → Lv.${p.currentLevel + 1}`;

    btn.innerHTML = `
      <div class="perk-choice-top">
        <span class="perk-choice-name">${p.icon} ${p.name}</span>
        <span class="perk-lv-chip">${lvBadge}</span>
      </div>
      <div class="perk-choice-tags">
        <span class="rarity-pill rarity-pill-${p.rarity}">${rar.label}</span>
        <span class="cat-pill" style="background:${cat.bg};color:${cat.color}">${cat.label}</span>
      </div>
      <p class="perk-choice-desc">${p.desc(p.currentLevel)}</p>
    `;
    upgradeList.appendChild(btn);
  });

  if (!upgradeDialog.open) {
    upgradeDialog.showModal();
  }
}

// Keep upgrade modal open on Esc until player picks one perk (honors closedby="none" fallback)
upgradeDialog.addEventListener('cancel', (e) => {
  if (engine.state === 'levelup') {
    e.preventDefault();
  }
});

upgradeDialog.addEventListener('close', () => {
  const picked = upgradeDialog.returnValue;
  upgradeDialog.returnValue = '';
  if (picked) {
    engine.chooseUpgrade(picked);
  }
});

// Render owned run perks strip right above skill dock
function renderOwnedPerks() {
  updateSkillMasteryUI();
  const entries = Object.entries(engine.perkLevels);
  if (entries.length === 0) {
    perkBar.innerHTML = '<span class="perk-empty">升级后这里会显示当局已生效的肉鸽强化</span>';
    return;
  }
  perkBar.innerHTML = entries.map(([id, lv]) => {
    const p = getPerkById(id);
    if (!p) return '';
    return `<span class="owned-chip chip-${p.rarity}" title="${p.name}">${p.icon} ${p.name}<b>×${lv}</b></span>`;
  }).join('');
}

// --- Result Summary Modal & Local Best ---
function saveBest(summary) {
  try {
    const prev = JSON.parse(localStorage.getItem(BEST_KEY) || 'null');
    const best = {
      bestKills: Math.max(prev?.bestKills || 0, summary.kills),
      bestLevel: Math.max(prev?.bestLevel || 1, summary.level),
      victories: (prev?.victories || 0) + (summary.victory ? 1 : 0)
    };
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {}
}

function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || 'null');
  } catch {
    return null;
  }
}

function openResultModal(summary) {
  resultTitle.textContent = summary.victory ? '🎉 打卡成功 · 准点下班！' : '😵 心态崩了 · 被迫加班';
  resultSub.textContent = summary.victory
    ? `成功熬过周五 18:00，获得本周职场称号：【${summary.title}】`
    : `阵亡于 ${summary.dayLabel} ${summary.clock}，获得称号：【${summary.title}】`;

  resultStats.innerHTML = `
    <div class="stat-box"><span>最终工位</span><strong>${summary.rankName} (Lv.${summary.level})</strong></div>
    <div class="stat-box"><span>处理任务</span><strong>${summary.kills} 个</strong></div>
    <div class="stat-box"><span>职场福利</span><strong>${summary.bonusCleared} 次</strong></div>
    <div class="stat-box"><span>存活时长</span><strong>${summary.elapsedSec}s</strong></div>
  `;

  resultPerks.innerHTML = summary.perks.length
    ? summary.perks.map(p => `<span class="owned-chip chip-${p.rarity}">${p.icon} ${p.name}<b>Lv.${p.level}</b></span>`).join('')
    : '<span class="perk-empty">本局尚未选择强化</span>';

  if (clock) {
    const build = summary.perks.slice().sort((a,b) => b.level-a.level).slice(0,3)
      .map(p => p.name+' ×'+p.level).join('、') || '尚未强化';
    share(document.getElementById('weekly-share'), '撑到周五 · 本周工单',
      (summary.victory ? '准点下班' : '未通关')+' · '+summary.dayLabel+' '+summary.clock,
      location.origin+'/office-survivor?week='+week+'&v=1', [
        week+' · 第 1 版 · 自动技能'+(autoUsed ? '曾开启' : '关闭'),
        summary.rankName+' Lv.'+summary.level+' · 击破 '+summary.kills+' 件',
        '核心构筑　'+build,
        '同周基础工单，看看你能撑到几点？'
      ]);
  }
  if (!resultDialog.open) resultDialog.showModal();
}

resultDialog.addEventListener('close', () => {
  resultDialog.returnValue = '';
});

// --- ?debug=1 Producer Tuning Drawer ---
function lockTuning() {
  const locked = weekly.checked || !!clock;
  btnDebugToggle.classList.toggle('hidden', locked || params.get('debug') !== '1');
  debugDrawer.classList.toggle('hidden', locked || params.get('debug') !== '1');
  debugDrawer.inert = locked;
  for (const el of debugDrawer.querySelectorAll('button,input')) el.disabled = locked;
}
weekly.addEventListener('change', lockTuning);
lockTuning();
for (const type of ['click','input']) debugDrawer.addEventListener(type, e => {
  if (weekly.checked || clock) e.stopImmediatePropagation();
}, true);
btnDebugToggle.addEventListener('click', () => {
  debugDrawer.classList.toggle('hidden');
});
document.getElementById('btn-debug-close').addEventListener('click', () => {
  debugDrawer.classList.add('hidden');
});

function bindRange(id, readoutId, key, fmt) {
  const input = document.getElementById(id);
  const out = document.getElementById(readoutId);
  input.addEventListener('input', () => {
    const val = Number(input.value);
    engine.tuning[key] = val;
    out.textContent = fmt(val);
  });
}

bindRange('dbg-spawn', 'dbg-spawn-val', 'spawnRateMult', v => v.toFixed(1) + '×');
bindRange('dbg-speed', 'dbg-speed-val', 'enemySpeedMult', v => v.toFixed(1) + '×');
bindRange('dbg-dmg', 'dbg-dmg-val', 'playerDamageMult', v => v.toFixed(1) + '×');
bindRange('dbg-xp', 'dbg-xp-val', 'xpOrbMult', v => v.toFixed(1) + '×');

document.getElementById('dbg-lvup').addEventListener('click', () => engine.debugForceLevelUp());
document.getElementById('dbg-promo').addEventListener('click', () => {
  if (engine.state !== 'playing') return;
  if (engine.level < 4) {
    engine.level = 4;
    engine.xp = Math.round(engine.xpNeeded * 0.72);
    engine.announcedPressureLv = 0;
    engine.addPop(engine.width * 0.5, 118, '⚡ 已跳至 Lv.4 晋升考核高压期！', '#DC2626', 14);
  } else {
    engine.debugForceLevelUp();
  }
});
document.getElementById('dbg-boss').addEventListener('click', () => engine.debugJumpToBoss());
document.getElementById('dbg-heal').addEventListener('click', () => engine.debugHealFull());
document.getElementById('dbg-gossip').addEventListener('click', () => engine.spawnTemplate('bonus_gossip'));
document.getElementById('dbg-clearall').addEventListener('click', () => engine.spawnTemplate('bonus_clearall'));

// Show personal record on start screen if available
const prevBest = loadBest();
if (prevBest) {
  document.getElementById('start-best').textContent =
    `历史纪录：最高 Lv.${prevBest.bestLevel} · 最多处理 ${prevBest.bestKills} 个任务 · 准点下班 ${prevBest.victories} 次`;
}

// --- HUD Sync & Main RAF Loop ---
function syncHud() {
  const day = engine.getCurrentDayInfo();
  const rank = engine.getRank();
  hudDay.textContent = day.label;
  hudClock.textContent = day.clock;
  hudSub.textContent = day.subtitle;
  hudSub.classList.toggle('pressure', !!day.pressure);

  hudRank.textContent = rank.short;
  hudRank.className = `rank-pill rank-${rank.tier}`;
  hudLv.textContent = 'Lv.' + engine.level;
  hudKills.textContent = `已消 ${engine.kills}`;

  const sanPct = Math.max(0, Math.min(100, (engine.san / engine.maxSan) * 100));
  hudSanText.textContent = `${Math.ceil(engine.san)} / ${engine.maxSan}`;
  hudSanBar.style.width = sanPct + '%';
  hudSanBar.style.background = sanPct > 40 ? '#07C160' : '#FA5151';

  const xpPct = Math.max(0, Math.min(100, (engine.xp / engine.xpNeeded) * 100));
  hudXpText.textContent = `${Math.floor(xpPct)}%`;
  hudXpBar.style.width = xpPct + '%';
  hudXpBar.classList.toggle('xp-pulse', engine.xpPulse > 0.15);

  for (const [key, ui] of Object.entries(skillBtns)) {
    const s = engine.skills[key];
    ui.btn.classList.toggle('is-active', s.dur > 0);
    ui.btn.classList.toggle('on-cd', s.cd > 0 && s.dur <= 0);
    ui.bar.style.height = s.cd > 0 ? Math.min(100, (s.cd / s.cdMax) * 100) + '%' : '0%';
    if (s.dur > 0) {
      ui.badge.textContent = s.dur.toFixed(1) + 's';
      ui.badge.className = 'skill-tag tag-active';
    } else if (s.cd > 0) {
      ui.badge.textContent = Math.ceil(s.cd) + 's';
      ui.badge.className = 'skill-tag tag-cd';
    } else {
      ui.badge.textContent = ui.defaultTag;
      ui.badge.className = 'skill-tag ' + ui.defaultCls;
    }
  }
}

document.addEventListener('visibilitychange', () => {
  if (clock && document.hidden && engine.state === 'playing') {
    engine.togglePause();
    clock.inputs.length = 0;
    btnPause.textContent = '继续';
  }
});
let lastTime = performance.now();
function loop(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  if (clock) {
    clock.advance(dt, engine);
    syncLaneHeaders();
    if (engine.state === 'paused') {
      btnPause.textContent = '继续';
      btnAuto.setAttribute('aria-pressed', String(engine.autoSkill));
      autoDot.className = 'dot ' + (engine.autoSkill ? 'on' : '');
    }
  } else engine.update(Math.min(0.05, dt));
  renderer.draw(ctx, engine);
  syncHud();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
