// core/renderer.js — Pure Canvas 2D renderer (Theme A: Daylight Workstation OS, zero DOM dependency)

import { LANE_META, getNextRankName } from './config.js';

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export class OfficeRenderer {
  draw(ctx, engine) {
    const W = engine.width;
    const H = engine.height;
    const lw = engine.getLaneWidth();
    const defY = engine.getDefenseY();
    const gridFrozen = engine.skills.toilet.dur > 0;
    const pressure = engine.isPressureWave();

    // 1. Clean Excel spreadsheet white background + hairline grid
    ctx.save();
    if (engine.shakeMag > 0.1) {
      ctx.translate(engine.shakeX, engine.shakeY);
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-8, -8, W + 16, H + 16);

    // Subtle horizontal spreadsheet rows
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.82)';
    ctx.lineWidth = 1;
    for (let y = 34; y < H; y += 34) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
      ctx.stroke();
    }

    // Active lane highlight
    const hlGrad = ctx.createLinearGradient(0, 0, 0, defY);
    hlGrad.addColorStop(0, 'rgba(7, 193, 96, 0.03)');
    hlGrad.addColorStop(1, 'rgba(7, 193, 96, 0.12)');
    ctx.fillStyle = hlGrad;
    ctx.fillRect(engine.activeLane * lw, 0, lw, H);

    // Vertical column borders
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.85)';
    ctx.lineWidth = 1;
    for (let c = 1; c < 3; c++) {
      ctx.beginPath();
      ctx.moveTo(Math.round(c * lw) + 0.5, 0);
      ctx.lineTo(Math.round(c * lw) + 0.5, H);
      ctx.stroke();
    }

    // Active column crisp side accent
    ctx.strokeStyle = 'rgba(7, 193, 96, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(engine.activeLane * lw + 1, 0, lw - 2, defY);

    // 2. Boss warning slam lanes
    for (const w of engine.bossWarnings) {
      const pulse = 0.14 + 0.14 * Math.sin((w.maxTimer - w.timer) * 18);
      ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
      ctx.fillRect(w.lane * lw + 4, 114, lw - 8, defY - 120);
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2;
      roundRectPath(ctx, w.lane * lw + 5, 116, lw - 10, defY - 124, 8);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#B91C1C';
      ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`⚠ 加班重砸 ${w.timer.toFixed(1)}s`, engine.getLaneCenterX(w.lane), defY - 46);
    }

    // 3. Raised Defense Line + tightly hugging label
    const warnGrad = ctx.createLinearGradient(0, defY, 0, defY + 22);
    warnGrad.addColorStop(0, gridFrozen ? 'rgba(6, 182, 212, 0.16)' : 'rgba(250, 81, 81, 0.13)');
    warnGrad.addColorStop(1, 'rgba(250, 81, 81, 0)');
    ctx.fillStyle = warnGrad;
    ctx.fillRect(0, defY, W, 22);

    // Subtle cool pause tint + soothing toilet-paper ribbons & blooming flowers during 「带薪如厕」
    if (engine.toiletFxAlpha > 0.01) {
      this.drawToiletSanctuary(ctx, engine, W, defY, engine.toiletFxAlpha);
    }

    if (gridFrozen) {
      const pw = 196;
      const ph = 24;
      const px = (W - pw) / 2;
      const py = 10;
      roundRectPath(ctx, px, py, pw, ph, 12);
      ctx.fillStyle = 'rgba(14, 116, 144, 0.90)';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`🧻 带薪如厕 · 舒缓暂停 ${engine.skills.toilet.dur.toFixed(1)}s`, W / 2, py + ph / 2 + 0.5);
    } else if (pressure && !engine.boss) {
      // Pre-promotion tension pill (Lv.4 / Lv.9 / Lv.14)
      const nextRank = getNextRankName(engine.level);
      const pw = 224;
      const ph = 23;
      const px = (W - pw) / 2;
      const py = 8;
      roundRectPath(ctx, px, py, pw, ph, 11.5);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.90)';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`⚡ 晋升考核高压 · 冲破 Lv.${engine.level} 升${nextRank}`, W / 2, py + ph / 2 + 0.5);
    }

    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = gridFrozen ? '#06B6D4' : '#FA5151';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, defY);
    ctx.lineTo(W, defY);
    ctx.stroke();
    ctx.restore();

    // Label directly hugging the line
    const badgeW = gridFrozen ? 156 : 140;
    const badgeH = 20;
    const badgeX = 8;
    const badgeY = defY - badgeH - 3;
    roundRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 5);
    ctx.fillStyle = gridFrozen ? 'rgba(236, 254, 255, 0.96)' : 'rgba(255, 241, 242, 0.96)';
    ctx.fill();
    ctx.strokeStyle = gridFrozen ? '#22D3EE' : '#FECDD3';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = gridFrozen ? '#0E7490' : '#E11D48';
    ctx.font = 'bold 11.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const defText = gridFrozen
      ? `⏸ 格子暂停中 ${engine.skills.toilet.dur.toFixed(1)}s`
      : '下班防线 · 越线掉 SAN';
    ctx.fillText(defText, badgeX + 7, badgeY + badgeH / 2 + 0.5);

    // 4. Shockwave bars & cross-lane splash rings
    for (const wave of engine.waves) {
      const alpha = wave.life / wave.maxLife;
      ctx.fillStyle = wave.color || '#06B6D4';
      ctx.globalAlpha = alpha * 0.36;
      ctx.fillRect(0, wave.y - 7, W, 14);
      ctx.globalAlpha = 1;
    }
    for (const sr of engine.splashRings) {
      const prog = 1 - sr.life / sr.maxLife;
      const rad = sr.r + (sr.maxR - sr.r) * prog;
      ctx.save();
      ctx.globalAlpha = (1 - prog) * 0.72;
      ctx.beginPath();
      ctx.arc(sr.x, sr.y, rad, 0, Math.PI * 2);
      ctx.strokeStyle = '#9333EA';
      ctx.lineWidth = 2.6 * (1 - prog * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Enemies
    for (const e of engine.enemies) {
      this.drawEnemy(ctx, e, gridFrozen);
    }

    // 6. Boss ("老板画大饼")
    if (engine.boss) {
      this.drawBoss(ctx, engine, engine.boss);
    }

    // 7. Bullets
    for (const b of engine.bullets) {
      this.drawBullet(ctx, b);
    }

    // 8. Sleek Minimalist XP Orbs + Prominent Curved Absorption Trails (drawn above enemies so suction ribbon pops!)
    for (const o of engine.orbs) {
      ctx.save();
      if (o.trail && o.trail.length > 1) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let t = 1; t < o.trail.length; t++) {
          const frac = t / (o.trail.length - 1);
          ctx.beginPath();
          ctx.moveTo(o.trail[t - 1].x, o.trail[t - 1].y);
          ctx.lineTo(o.trail[t].x, o.trail[t].y);
          ctx.strokeStyle = o.trailColor;
          ctx.lineWidth = Math.max(1.2, o.radius * 1.45 * frac);
          ctx.globalAlpha = frac * 0.85;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.radius, 0, Math.PI * 2);
      ctx.fillStyle = o.color;
      ctx.fill();
      ctx.restore();
    }

    // 9. Absorption pulse rings around player workstation
    for (const r of engine.absorbRings) {
      const progress = 1 - r.life / r.maxLife;
      const curR = r.r + (r.maxR - r.r) * progress;
      ctx.save();
      ctx.globalAlpha = (1 - progress) * 0.65;
      ctx.beginPath();
      ctx.arc(r.x, r.y, curR, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }

    // 10. Helper Turrets ("非我负责") + Flying parabolic blame folders
    const playerY = engine.getPlayerY();
    for (const f of engine.flyingFolders) {
      this.drawFlyingFolder(ctx, f);
    }
    for (const h of engine.helpers) {
      if (h.deployDelay > 0) continue;
      this.drawHelper(ctx, h, playerY - 2, lw, engine.skills.blame.dur);
    }

    // 11. Player Workstation (4-tier rank + absorb bounce + caffeine jitter)
    this.drawPlayer(ctx, engine, playerY, lw);

    // 12. Restrained kill bits & shattered blue shield diamond shards
    for (const pt of engine.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    for (const sh of engine.shards) {
      const alpha = Math.max(0, sh.life / sh.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -sh.size);
      ctx.lineTo(sh.size * 0.65, 0);
      ctx.lineTo(0, sh.size);
      ctx.lineTo(-sh.size * 0.65, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // 12b. Top-right Kill Combo Counter (clean, punchy feedback when >= 3 streak)
    if (engine.killCombo >= 3) {
      const cScale = 1 + engine.comboPop * 0.22;
      const tierColor = engine.killCombo >= 25 ? '#D97706' : engine.killCombo >= 12 ? '#7C3AED' : '#058541';
      const tierTag = engine.killCombo >= 25 ? '下班战神!' : engine.killCombo >= 12 ? '手感火热!' : '连消';
      ctx.save();
      ctx.translate(W - 14, 34);
      ctx.scale(cScale, cScale);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.font = '900 16px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      const txt = `${engine.killCombo} ${tierTag}`;
      ctx.strokeText(txt, 0, 0);
      ctx.fillStyle = tierColor;
      ctx.fillText(txt, 0, 0);
      ctx.restore();
    }

    // 13. Floating crisp pop texts (clamped inside horizontal bounds)
    for (const p of engine.pops) {
      const alpha = Math.min(1, (p.life / p.maxLife) * 1.35);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${p.size}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
      const halfW = ctx.measureText(p.text).width / 2 + 8;
      const drawX = Math.max(halfW, Math.min(W - halfW, p.x));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeText(p.text, drawX, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, drawX, p.y);
      ctx.restore();
    }

    // 13b. Office Ink Stamp Overlay (Promotion / Clear-All / 18:00 Victory)
    if (engine.stamp) {
      const st = engine.stamp;
      const prog = 1 - st.life / st.maxLife;
      const slamScale = prog < 0.14 ? (1.6 - (prog / 0.14) * 0.6) : 1.0;
      const alpha = prog > 0.72 ? Math.max(0, (1 - prog) / 0.28) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(W / 2, H * 0.40);
      ctx.rotate(-0.07);
      ctx.scale(slamScale, slamScale);

      const sw = 248;
      const sh = 64;
      roundRectPath(ctx, -sw / 2, -sh / 2, sw, sh, 12);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = st.color;
      ctx.stroke();

      ctx.strokeStyle = st.color;
      ctx.lineWidth = 1;
      roundRectPath(ctx, -sw / 2 + 5, -sh / 2 + 5, sw - 10, sh - 10, 8);
      ctx.stroke();

      ctx.fillStyle = st.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 19px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(st.text, 0, -9);
      ctx.font = '700 11.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(st.subtext, 0, 14);
      ctx.restore();
    }

    // 14. Screen edge feedback
    if (engine.skills.coffee.dur > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, W - 6, H - 6);
      ctx.restore();
    } else if (pressure && !engine.boss) {
      ctx.save();
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.25)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, W - 4, H - 4);
      ctx.restore();
    }
    if (engine.breachFlash > 0) {
      ctx.fillStyle = `rgba(250, 81, 81, ${engine.breachFlash * 0.7})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  drawEnemy(ctx, e, gridFrozen = false) {
    ctx.save();
    const scale = e.hitFlash > 0 ? 0.95 : 1;
    ctx.translate(e.x, e.y);
    ctx.scale(scale, scale);

    const x = -e.w / 2;
    const y = -e.h / 2;

    let bg = '#FFFFFF', border = '#CBD5E1', textCol = '#1D2129', barCol = '#FA5151', subCol = '#64748B';
    if (e.kind === 'im_voice') {
      bg = '#ECFDF5'; border = '#34D399'; textCol = '#065F46'; barCol = '#10B981'; subCol = '#047857';
    } else if (e.kind === 'im_spammer') {
      bg = '#FFF1F2'; border = '#F43F5E'; textCol = '#9F1239'; barCol = '#E11D48'; subCol = '#BE123C';
    } else if (e.kind === 'urgent') {
      bg = e.dashed ? '#FFEDD5' : '#FFF7ED';
      border = e.dashed ? '#EA580C' : '#FB923C';
      textCol = '#9A3412'; barCol = '#EA580C'; subCol = '#C2410C';
    } else if (e.kind === 'hopper') {
      bg = '#FEFCE8'; border = '#EAB308'; textCol = '#854D0E'; barCol = '#CA8A04'; subCol = '#A16207';
    } else if (e.kind === 'shielded') {
      bg = '#EFF6FF'; border = '#3B82F6'; textCol = '#1E3A8A'; barCol = '#2563EB'; subCol = '#1D4ED8';
    } else if (e.kind === 'meeting') {
      bg = '#EFF6FF'; border = '#60A5FA'; textCol = '#1E3A8A'; barCol = '#3B82F6'; subCol = '#2563EB';
    } else if (e.kind === 'sheet' || e.kind === 'sheet_ultra' || e.kind === 'sheet_mini') {
      bg = '#F0FDF4'; border = '#16A34A'; textCol = '#14532D'; barCol = '#16A34A'; subCol = '#15803D';
    } else if (e.kind === 'elite') {
      bg = '#FAF5FF'; border = '#7E22CE'; textCol = '#581C87'; barCol = '#9333EA'; subCol = '#6B21A8';
    } else if (e.kind === 'bonus_gossip') {
      bg = '#ECFDF5'; border = '#10B981'; textCol = '#065F46'; barCol = '#10B981'; subCol = '#047857';
    } else if (e.kind === 'bonus_friend') {
      bg = '#FFFBEB'; border = '#F59E0B'; textCol = '#92400E'; barCol = '#F59E0B'; subCol = '#B45309';
    } else if (e.kind === 'bonus_milestone') {
      bg = '#FAF5FF'; border = '#9333EA'; textCol = '#581C87'; barCol = '#9333EA'; subCol = '#7E22CE';
    } else if (e.kind === 'bonus_clearall') {
      bg = '#ECFEFF'; border = '#059669'; textCol = '#065F46'; barCol = '#059669'; subCol = '#047857';
    }

    ctx.shadowColor = e.isElite ? 'rgba(126, 34, 206, 0.22)' : 'rgba(15, 23, 42, 0.08)';
    ctx.shadowBlur = e.isElite ? 10 : 6;
    ctx.shadowOffsetY = 2;

    roundRectPath(ctx, x, y, e.w, e.h, 9);
    ctx.fillStyle = e.hitFlash > 0 ? '#FFFFFF' : bg;
    ctx.fill();
    ctx.shadowColor = 'transparent';

    if (e.kind === 'hopper' && !gridFrozen) {
      ctx.setLineDash([5, 3]);
    }
    ctx.lineWidth = e.shield > 0 ? 2.6 : (gridFrozen || e.isElite || e.dashed || e.kind === 'sheet' || e.kind === 'sheet_ultra' || e.isBonus ? 2.2 : 1.5);
    ctx.strokeStyle = gridFrozen ? '#06B6D4' : (e.shield > 0 ? '#0284C7' : (e.slowTimer > 0 ? '#38BDF8' : border));
    ctx.stroke();
    ctx.setLineDash([]);

    if (gridFrozen) {
      ctx.fillStyle = 'rgba(207, 250, 254, 0.34)';
      roundRectPath(ctx, x, y, e.w, e.h, 9);
      ctx.fill();
      ctx.fillStyle = '#0E7490';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('⏸', x + 5, y + 3);
    }

    const isBadgeKind = e.kind === 'im' || e.kind === 'im_spammer' || e.kind === 'im_voice';
    const hasSub = !!(e.subtitle) || e.kind === 'sheet' || e.kind === 'sheet_ultra' || e.isElite;

    ctx.fillStyle = textCol;
    ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(e.title, 0, hasSub ? -11 : -4);

    if (hasSub) {
      ctx.fillStyle = e.dashed ? '#DC2626' : subCol;
      ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      const subText = e.dashed
        ? '🔥 冲刺中!!'
        : (e.subtitle || `厚血 · 剩余 ${Math.ceil(e.hp)}`);
      ctx.fillText(subText, 0, 4);
    }

    // Top-right Red Badge for A-lane chat/spammer/voice tasks
    if (isBadgeKind) {
      const countText = String(Math.max(0, Math.ceil(e.hp)));
      const bw = Math.max(24, countText.length * 8 + 12);
      const bh = 18;
      roundRectPath(ctx, e.w / 2 - bw + 6, -e.h / 2 - 7, bw, bh, 9);
      ctx.fillStyle = '#FA5151';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(countText, e.w / 2 - bw / 2 + 6, -e.h / 2 + 2.5);
    }

    // Top-left Blue Approval Shield Badge when shielded
    if (e.shield > 0) {
      const sTxt = `🔒${e.shield}`;
      const sw = 34;
      const sh = 18;
      roundRectPath(ctx, -e.w / 2 - 4, -e.h / 2 - 7, sw, sh, 9);
      ctx.fillStyle = '#0284C7';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 10.5px monospace';
      ctx.fillText(sTxt, -e.w / 2 - 4 + sw / 2, -e.h / 2 + 2.5);
    }

    // HP bar at bottom of card
    const pct = Math.max(0, e.hp / e.maxHp);
    const barY = e.h / 2 - 9;
    roundRectPath(ctx, x + 8, barY, e.w - 16, 4.5, 2.2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
    ctx.fill();
    if (pct > 0) {
      roundRectPath(ctx, x + 8, barY, Math.max(4, (e.w - 16) * pct), 4.5, 2.2);
      ctx.fillStyle = e.shield > 0 ? '#0284C7' : barCol;
      ctx.fill();
    }

    ctx.restore();
  }

  drawBoss(ctx, engine, boss) {
    const W = engine.width;
    const x = 10;
    const y = boss.y - boss.h / 2;
    const w = W - 20;

    ctx.save();
    ctx.shadowColor = 'rgba(217, 119, 6, 0.24)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    roundRectPath(ctx, x, y, w, boss.h, 12);
    const grad = ctx.createLinearGradient(x, y, x + w, y + boss.h);
    grad.addColorStop(0, boss.hitFlash > 0 ? '#FFFFFF' : '#FFFBEB');
    grad.addColorStop(1, '#FEF3C7');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#D97706';
    ctx.stroke();

    ctx.fillStyle = '#78350F';
    ctx.font = 'bold 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('👑 ' + boss.name, x + 12, y + 18);

    ctx.textAlign = 'right';
    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = '#B45309';
    ctx.fillText(`${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`, x + w - 12, y + 18);

    const pct = Math.max(0, boss.hp / boss.maxHp);
    roundRectPath(ctx, x + 12, y + 31, w - 24, 9, 4.5);
    ctx.fillStyle = 'rgba(120, 53, 15, 0.16)';
    ctx.fill();
    if (pct > 0) {
      roundRectPath(ctx, x + 12, y + 31, Math.max(6, (w - 24) * pct), 9, 4.5);
      const hpGrad = ctx.createLinearGradient(x + 12, 0, x + w - 12, 0);
      hpGrad.addColorStop(0, '#F59E0B');
      hpGrad.addColorStop(1, '#EF4444');
      ctx.fillStyle = hpGrad;
      ctx.fill();
    }

    const weakCode = LANE_META[boss.weakLane].code;
    ctx.textAlign = 'left';
    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillStyle = '#92400E';
    ctx.fillText(boss.quote, x + 12, y + 55);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#DC2626';
    ctx.font = 'bold 11.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(`破绽：${weakCode}列 (1.5×)`, x + w - 12, y + 55);

    ctx.restore();
  }

  drawBullet(ctx, b) {
    ctx.save();
    // Sleek velocity tail for piercing shots so build evolution is instantly visible!
    if (b.hasPierce) {
      const tailGrad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + 34);
      tailGrad.addColorStop(0, b.powered ? 'rgba(245, 158, 11, 0.65)' : (b.isHelper ? 'rgba(37, 99, 235, 0.55)' : 'rgba(7, 193, 96, 0.58)'));
      tailGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.strokeStyle = tailGrad;
      ctx.lineWidth = b.isExecCannon ? 8 : 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x, b.y + 6);
      ctx.lineTo(b.x, b.y + 34);
      ctx.stroke();
    }

    ctx.font = b.isExecCannon
      ? '900 12.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
      : 'bold 11.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    const tw = ctx.measureText(b.text).width;
    const pw = Math.max(b.isExecCannon ? 72 : 40, tw + 14);
    const ph = b.isExecCannon ? 25 : 21;

    roundRectPath(ctx, b.x - pw / 2, b.y - ph / 2, pw, ph, ph / 2);
    if (b.isExecCannon) {
      const grad = ctx.createLinearGradient(b.x - pw / 2, 0, b.x + pw / 2, 0);
      grad.addColorStop(0, '#D97706');
      grad.addColorStop(1, '#EF4444');
      ctx.fillStyle = grad;
    } else if (b.powered) {
      ctx.fillStyle = '#F59E0B';
    } else if (b.isHelper) {
      ctx.fillStyle = '#2563EB';
    } else {
      ctx.fillStyle = '#07C160';
    }
    ctx.fill();
    if (b.isCrit || b.isExecCannon) {
      ctx.lineWidth = b.isExecCannon ? 2 : 1.5;
      ctx.strokeStyle = '#FEF08A';
      ctx.stroke();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, b.x, b.y + 0.5);
    ctx.restore();
  }

  drawFlower(ctx, x, y, radius, petals, rot, fillColor, centerColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = fillColor;
    for (let i = 0; i < petals; i++) {
      ctx.save();
      ctx.rotate((Math.PI * 2 * i) / petals);
      ctx.beginPath();
      ctx.ellipse(0, -radius * 0.58, radius * 0.36, radius * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = centerColor;
    ctx.fill();
    ctx.restore();
  }

  drawToiletSanctuary(ctx, engine, W, defY, alpha) {
    const t = performance.now() / 1000;
    ctx.save();

    // 1. Soft frosted-glass spa veil (soothing, calm, frozen ambiance)
    const veil = ctx.createRadialGradient(W / 2, defY / 2, 40, W / 2, defY / 2, Math.max(W, defY) * 0.72);
    veil.addColorStop(0, `rgba(236, 254, 255, ${0.14 * alpha})`);
    veil.addColorStop(1, `rgba(165, 243, 252, ${0.36 * alpha})`);
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, W, defY);

    // 2. Gentle floating bubbles & tiny blossoms drifting slowly upward
    ctx.globalAlpha = alpha * 0.72;
    for (const tb of engine.toiletBubbles) {
      const swayX = tb.x + Math.sin(tb.phase) * 7;
      if (tb.isFlower) {
        this.drawFlower(ctx, swayX, tb.y, tb.r * 1.15, 5, tb.phase * 0.35, 'rgba(255,255,255,0.88)', '#A7F3D0');
      } else {
        ctx.beginPath();
        ctx.arc(swayX, tb.y, tb.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.32)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // 3. Unfurling Toilet Paper Ribbons extending smoothly along left & right edges!
    const ribbonLen = Math.max(0, (defY - 28) * alpha);
    const ribbonW = 24;
    ctx.globalAlpha = alpha * 0.92;
    for (const side of ['left', 'right']) {
      const isLeft = side === 'left';
      const baseX = isLeft ? 0 : W - ribbonW;
      ctx.save();
      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(0, 12);
        for (let py = 12; py <= 12 + ribbonLen; py += 16) {
          const wave = Math.sin(t * 2.1 + py * 0.04) * 3.5;
          ctx.lineTo(ribbonW + wave, py);
        }
        ctx.lineTo(0, 12 + ribbonLen);
      } else {
        ctx.moveTo(W, 12);
        for (let py = 12; py <= 12 + ribbonLen; py += 16) {
          const wave = Math.sin(t * 2.1 + py * 0.04 + 1.4) * 3.5;
          ctx.lineTo(baseX + wave, py);
        }
        ctx.lineTo(W, 12 + ribbonLen);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Toilet paper perforation dashed lines every 34px!
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      for (let py = 44; py < 12 + ribbonLen - 6; py += 34) {
        ctx.beginPath();
        ctx.moveTo(isLeft ? 2 : W - ribbonW + 2, py);
        ctx.lineTo(isLeft ? ribbonW - 2 : W - 2, py);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 4. Blooming soothing flowers unfurling softly at the 4 corners of the frozen arena!
    const corners = [
      { x: 18, y: 20, r: 22, dir: 1, col: 'rgba(255, 255, 255, 0.94)', c: '#67E8F9' },
      { x: W - 18, y: 20, r: 22, dir: -1, col: 'rgba(255, 255, 255, 0.94)', c: '#A7F3D0' },
      { x: 20, y: defY - 22, r: 19, dir: -1, col: 'rgba(240, 253, 250, 0.94)', c: '#67E8F9' },
      { x: W - 20, y: defY - 22, r: 19, dir: 1, col: 'rgba(240, 253, 250, 0.94)', c: '#FDE68A' }
    ];
    for (const fl of corners) {
      const scale = alpha * (0.94 + 0.06 * Math.sin(t * 2.0 + fl.x));
      ctx.save();
      ctx.translate(fl.x, fl.y);
      ctx.scale(scale, scale);
      this.drawFlower(ctx, 0, 0, fl.r, 6, t * 0.35 * fl.dir, fl.col, fl.c);
      ctx.restore();
    }

    ctx.restore();
  }

  drawFlyingFolder(ctx, f) {
    const p = Math.min(1, f.t / f.dur);
    const x = f.fromX + (f.toX - f.fromX) * p;
    const arcLift = Math.sin(p * Math.PI) * 76;
    const y = f.fromY + (f.toY - f.fromY) * p - arcLift;

    ctx.save();
    // Dashed "forwarded" arc trail
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(f.fromX, f.fromY);
    ctx.quadraticCurveTo((f.fromX + f.toX) / 2, Math.min(f.fromY, f.toY) - 82, x, y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Spinning blue folder projectile
    ctx.translate(x, y);
    ctx.rotate(p * Math.PI * 2.4);
    roundRectPath(ctx, -18, -13, 36, 26, 6);
    ctx.fillStyle = '#2563EB';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('📁', 0, 1);
    ctx.restore();
  }

  drawHelper(ctx, h, y, lw, remainingSec) {
    const w = Math.min(112, lw - 12);
    const ht = 44;
    const lp = h.landPop || 0;
    const rec = h.recoil || 0;
    // Squash & stretch on landing + crisp upward recoil on every shot!
    const sx = 1 + lp * 0.24;
    const sy = 1 - lp * 0.18 + rec * 0.06;
    const ry = y + rec * 4.5;

    ctx.save();
    ctx.translate(h.x, ry);
    ctx.scale(sx, sy);

    // Subtle expiring blink in final 1.2s
    if (remainingSec < 1.2 && Math.floor(performance.now() / 110) % 2 === 0) {
      ctx.globalAlpha = 0.6;
    }

    ctx.shadowColor = 'rgba(37, 99, 235, 0.22)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    roundRectPath(ctx, -w / 2, -ht / 2, w, ht, 10);
    ctx.fillStyle = rec > 0.35 ? '#DBEAFE' : '#EFF6FF';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#2563EB';
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#1E40AF';
    ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('📂 非我负责', 0, -7);
    ctx.font = '700 10.5px monospace';
    ctx.fillStyle = '#3B82F6';
    ctx.fillText(`帮顶 ${Math.ceil(remainingSec)}s`, 0, 10);
    ctx.restore();

    // Playful comic speech bubble right above helper when deployed!
    if (h.quipTimer > 0 && h.quip) {
      const qAlpha = Math.min(1, h.quipTimer * 2.2);
      ctx.save();
      ctx.globalAlpha = qAlpha;
      ctx.font = 'bold 10.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      const qw = Math.max(66, ctx.measureText(h.quip).width + 14);
      const qx = Math.max(qw / 2 + 4, Math.min(lw * 3 - qw / 2 - 4, h.x));
      const qy = y - ht / 2 - 16;
      roundRectPath(ctx, qx - qw / 2, qy - 10, qw, 20, 10);
      ctx.fillStyle = '#1D4ED8';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(h.quip, qx, qy + 0.5);
      ctx.restore();
    }
  }

  drawPlayer(ctx, engine, y, lw) {
    const w = Math.min(118, lw - 8);
    const h = 50;
    const x = engine.playerX;
    const coffeeOn = engine.skills.coffee.dur > 0;
    const rank = engine.getRank();
    const bounceScale = 1 + engine.absorbBounce * 0.095;

    ctx.save();
    if (coffeeOn) {
      const t = performance.now() / 1000;
      const jx = Math.sin(t * 76) * 5.2 + Math.cos(t * 118) * 1.8;
      const jy = Math.cos(t * 92) * 3.0;
      const rot = Math.sin(t * 68) * 0.068;
      ctx.translate(x + jx, y + jy);
      ctx.rotate(rot);

      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        const sx = side * (w / 2 + 6);
        ctx.beginPath();
        ctx.arc(sx, 0, 12, side < 0 ? Math.PI * 0.72 : -Math.PI * 0.28, side < 0 ? Math.PI * 1.28 : Math.PI * 0.28);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx + side * 4, 0, 16, side < 0 ? Math.PI * 0.78 : -Math.PI * 0.22, side < 0 ? Math.PI * 1.22 : Math.PI * 0.22);
        ctx.stroke();
      }
    } else {
      ctx.translate(x, y);
    }

    ctx.scale(bounceScale, bounceScale);

    ctx.shadowColor = coffeeOn ? 'rgba(245, 158, 11, 0.42)' : rank.shadow;
    ctx.shadowBlur = coffeeOn ? 14 : (rank.tier >= 2 ? 12 : 9);
    ctx.shadowOffsetY = 3;

    roundRectPath(ctx, -w / 2, -h / 2, w, h, 12);
    ctx.fillStyle = coffeeOn ? '#FFFBEB' : rank.bg;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = coffeeOn ? 2.8 : (rank.tier >= 1 ? 2.5 : 2.2);
    ctx.strokeStyle = coffeeOn ? '#F59E0B' : rank.border;
    ctx.stroke();

    // Rank title row
    ctx.fillStyle = coffeeOn ? '#92400E' : '#1D2129';
    ctx.font = 'bold 12.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const titleStr = coffeeOn
      ? '☕ 兴奋狂抖!!'
      : (rank.tier === 3 ? `👑 ${rank.name}` : `${rank.name}`);
    ctx.fillText(titleStr, 0, -8);

    // Sub-row: reply hint or coffee countdown
    ctx.fillStyle = coffeeOn ? '#D97706' : rank.accent;
    ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(
      coffeeOn ? `⚡ 过载 ${engine.skills.coffee.dur.toFixed(1)}s` : LANE_META[engine.activeLane].hint,
      0,
      10
    );

    ctx.restore();
  }
}
