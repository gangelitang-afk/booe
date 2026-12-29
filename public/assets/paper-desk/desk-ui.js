/* ============================================================
   数字基地 · 立体纸艺庭院 · 右侧滑出式手账折页抽屉 & 阅览控制器
   - 方向二：点击地标时镜头推近左 64% 特写，右侧滑出轻薄折页抽屉（绝不遮死 3D）
   - 底部快捷直达坞（全景 / 01-04 / 随便逛逛），支持在 3D 建筑间丝滑飞转
   - 抽屉内玩具直连 3D 机关：掷 3D 红骰、放飞纸飞机、摇动竹签筒
   - 保留实验室 3 分类 Tab、火漆暗号解锁、无重复抽签与铺纸阅览画框
   ============================================================ */
(() => {
  let audioCtx = null;
  let flapBuf = null;
  function playFlap(pitch = 1.0) {
    try {
      if (localStorage.getItem('booe:paper-sound') === 'off') return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      if (!flapBuf) {
        const dur = 0.11, sr = audioCtx.sampleRate, len = Math.floor(sr * dur);
        flapBuf = audioCtx.createBuffer(1, len, sr);
        const d = flapBuf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const t = i / len;
          d[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 1.5) * Math.exp(-t * 3.5) * 0.22;
        }
      }
      const src = audioCtx.createBufferSource();
      src.buffer = flapBuf;
      src.playbackRate.value = Math.max(0.75, Math.min(1.35, 0.94 + (pitch - 1) * 0.55));
      const lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1240 * pitch;
      src.connect(lp);
      lp.connect(audioCtx.destination);
      src.onended = () => { src.disconnect(); lp.disconnect(); };
      src.start();
    } catch { /* ignore */ }
  }

  // ---- 右侧手账折页抽屉控制 ----
  const drawerEl = document.getElementById('pdesk-drawer');
  const paneEls = Array.from(document.querySelectorAll('#pdesk-drawer [data-pane]'));
  const dockBtns = Array.from(document.querySelectorAll('[data-dock-zone]'));
  let activePaneId = 'lab';

  function activatePane(zoneId) {
    if (activePaneId === zoneId) return;
    activePaneId = zoneId;
    for (const sec of paneEls) {
      sec.hidden = sec.dataset.pane !== zoneId;
    }
  }

  function syncDockActive(zoneId) {
    const active = zoneId || 'overview';
    dockBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.dockZone === active);
    });
  }

  function showDrawerPane(zoneId) {
    if (!drawerEl) return;

    if (!zoneId) {
      drawerEl.classList.remove('is-open');
      drawerEl.inert = true;
      syncDockActive('overview');
      return;
    }

    // 「认识我」若本会话已揭封，直接铺开 about.html 履历（但镜头仍留给松林档案阁）
    if (zoneId === 'about') {
      let unlocked = false;
      try { unlocked = sessionStorage.getItem(GATE_KEY) === '1'; } catch { unlocked = false; }
      if (unlocked) {
        syncDockActive('about');
        openOnDesk('about.html', '认识止一 · 数字自白与北美衬线版履历');
        return;
      }
    }

    if (zoneId === 'random') drawFortune();

    activatePane(zoneId);
    drawerEl.classList.toggle('is-compact', zoneId === 'about' || zoneId === 'talk' || zoneId === 'random');
    drawerEl.hidden = false;
    drawerEl.inert = false;
    syncDockActive(zoneId);
    drawerEl.classList.add('is-open');
    if (zoneId === 'about') setTimeout(() => gateInput?.focus(), 140);
  }

  // 底部快捷直达坞点击（单击让小纸人轻快走过去、人到开门；再次点击/双击立刻飞速疾跑直达！）
  let lastDockTap = { id: null, time: 0 };
  dockBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const z = btn.dataset.dockZone;
      playFlap(1.02);
      if (z === 'overview') {
        window.__booeDesk?.clearFocus?.();
      } else {
        const now = performance.now();
        const isDbl = lastDockTap.id === z && (now - lastDockTap.time) < 420;
        lastDockTap = { id: z, time: now };
        if (window.__booeDesk?.walkToZone) {
          window.__booeDesk.walkToZone(z, { dash: isDbl, speedMult: isDbl ? 5.4 : 2.8 });
        } else {
          window.__booeDesk?.focusZone?.(z);
        }
      }
    });
  });

  // 抽屉关闭按钮（「返回全景 ✕」）
  document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playFlap(0.86);
      window.__booeDesk?.clearFocus?.();
    });
  });

  // 左侧 3D 舞台专属结果纸签（掷骰点数 / 纸飞机起飞 / 摇签提示）
  const stageToastEl = document.getElementById('pdesk-stage-toast');
  let stageToastTimer = null;
  let peekTimer = null;

  function showStageToast(text) {
    if (!stageToastEl || !text) return;
    stageToastEl.textContent = text;
    stageToastEl.hidden = false;
    if (stageToastEl.animate && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      stageToastEl.animate(
        [
          { opacity: 0, transform: 'translate(-50%, 10px) scale(0.9)' },
          { opacity: 1, transform: 'translate(-50%, 0) scale(1)' },
        ],
        { duration: 240, easing: 'cubic-bezier(0.22, 1.35, 0.4, 1)' }
      );
    }
    if (stageToastTimer) clearTimeout(stageToastTimer);
    stageToastTimer = setTimeout(() => { stageToastEl.hidden = true; }, 2200);
  }

  function peekDrawerOnMobile(ms = 1100) {
    if (!drawerEl || window.innerWidth > 780) return;
    drawerEl.classList.add('is-peeking');
    if (peekTimer) clearTimeout(peekTimer);
    peekTimer = setTimeout(() => drawerEl.classList.remove('is-peeking'), ms);
  }

  window.addEventListener('booe:stage-toast', (e) => {
    if (e.detail?.text) showStageToast(e.detail.text);
    if (e.detail?.die && dieResultEl) dieResultEl.textContent = `红骰落地：掷出 ${e.detail.die} 点！`;
  });

  // 抽屉内 3D 玩具交互按钮
  const dieResultEl = document.getElementById('pdesk-die-result');
  document.getElementById('pdesk-roll-die-btn')?.addEventListener('click', () => {
    playFlap(1.15);
    peekDrawerOnMobile(1150);
    const val = window.__booeDesk?.rollDie?.() ?? (1 + Math.floor(Math.random() * 6));
    if (dieResultEl) dieResultEl.textContent = `红骰落地：掷出 ${val} 点！`;
    showStageToast(`🎲 亭前红骰落地 · 掷出 ${val} 点！`);
  });

  document.getElementById('pdesk-launch-plane-btn')?.addEventListener('click', () => {
    playFlap(1.1);
    peekDrawerOnMobile(1350);
    window.__booeDesk?.launchPlane?.();
    showStageToast('✈️ 纸飞机起飞，绕庭院盘旋一周！');
  });

  // ---- 铺纸阅览画框（<dialog id="pdesk-reader">） ----
  const readerDlg = document.getElementById('pdesk-reader');
  const readerFrame = document.getElementById('pdesk-reader-frame');
  const readerTitle = document.getElementById('pdesk-reader-title');
  const readerFull = document.getElementById('pdesk-reader-full');
  let readerSuspendTimer = null;

  function closeReader() {
    if (!readerDlg || !readerDlg.open) return;
    if (readerSuspendTimer) { clearTimeout(readerSuspendTimer); readerSuspendTimer = null; }
    window.__booeDesk?.setRenderSuspended?.(false);
    playFlap(0.84);
    readerDlg.close();
  }

  if (readerDlg) {
    readerDlg.addEventListener('cancel', (ev) => {
      ev.preventDefault();
      closeReader();
    });
    readerDlg.addEventListener('close', () => {
      if (readerSuspendTimer) { clearTimeout(readerSuspendTimer); readerSuspendTimer = null; }
      window.__booeDesk?.setRenderSuspended?.(false);
      readerDlg.returnValue = '';
      if (readerFrame) readerFrame.src = 'about:blank';
    });
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = readerDlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let downOut = false;
      readerDlg.addEventListener('pointerdown', (e) => { downOut = outside(e); });
      readerDlg.addEventListener('pointerup', (e) => { if (downOut && outside(e)) closeReader(); });
    }
  }

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => closeReader());
  });

  function openOnDesk(href, title) {
    if (!readerDlg || !readerFrame) {
      window.location.href = href;
      return;
    }
    const sep = href.includes('?') ? '&' : '?';
    if (readerTitle) readerTitle.textContent = title;
    if (readerFull) readerFull.href = href;
    playFlap(1.04);
    if (!readerDlg.open) readerDlg.showModal();
    // 先让模态画框在合成器线程即刻弹出（首帧零阻塞），下一帧加载子页并休眠底层 3D 渲染让出 100% GPU/CPU！
    if (readerSuspendTimer) clearTimeout(readerSuspendTimer);
    requestAnimationFrame(() => {
      if (!readerDlg.open) return;
      readerFrame.src = `${href}${sep}in_desk=1`;
      readerSuspendTimer = setTimeout(() => {
        if (readerDlg.open) window.__booeDesk?.setRenderSuspended?.(true);
      }, 240);
    });
  }

  document.addEventListener('click', (e) => {
    const item = e.target.closest('[data-desk-open]');
    if (!item) return;
    e.preventDefault();
    openOnDesk(item.dataset.deskOpen, item.dataset.deskTitle || item.querySelector('.pdesk-item__title')?.textContent || '数字基地');
  });

  // ---- 实验室活页夹 Tablist ----
  const tablist = document.getElementById('lab-tablist');
  if (tablist) {
    const tabs = Array.from(tablist.querySelectorAll('button[data-panel]'));
    const selectTab = (selected) => {
      for (const tab of tabs) {
        const isSel = tab === selected;
        tab.ariaSelected = String(isSel);
        const panel = document.getElementById(tab.dataset.panel);
        if (panel) panel.hidden = !isSel;
      }
    };
    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
          next.focus();
          selectTab(next);
        }
      });
      const panel = document.getElementById(tab.dataset.panel);
      panel?.addEventListener('beforematch', () => selectTab(tab));
    });
  }

  // ---- 认识我：火漆折函暗号核验 ----
  const GATE_KEY = 'booe:gate-unlocked';
  const pwCode = [78, 73, 67, 65, 73, 67, 65, 73, 75, 65, 78].map((c) => String.fromCharCode(c)).join('');
  const gateInput = document.getElementById('desk-gate-pw');
  const gateBtn = document.getElementById('desk-gate-go');
  const gateMsg = document.getElementById('desk-gate-msg');

  function verifyDeskGate() {
    if (!gateInput) return;
    const val = gateInput.value.trim().toUpperCase().replace(/\s+/g, '');
    if (val === pwCode) {
      try { sessionStorage.setItem(GATE_KEY, '1'); } catch { /* ignore */ }
      if (gateMsg) gateMsg.textContent = '';
      gateInput.value = '';
      openOnDesk('about.html', '认识止一 · 数字自白与北美衬线版履历');
    } else {
      if (gateMsg) gateMsg.textContent = '暗号不对，再猜猜看（提示：你猜猜看 全拼）。';
      gateInput.value = '';
      gateInput.focus();
    }
  }
  gateBtn?.addEventListener('click', verifyDeskGate);
  gateInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') verifyDeskGate(); });

  // ---- 竹林签亭： Fisher-Yates 洗牌袋无重复抽签 ----
  const FORTUNE_ITEMS = booeTourStops;

  const F_KEY = 'booe:desk-fortune-v1';
  let lastFortuneIdx = -1;
  let currentFortune = FORTUNE_ITEMS[0];

  function drawFortune() {
    let st = null;
    try { st = JSON.parse(sessionStorage.getItem(F_KEY) || 'null'); } catch { st = null; }
    if (!st || !Array.isArray(st.deck) || st.deck.length !== FORTUNE_ITEMS.length || st.pos >= FORTUNE_ITEMS.length) {
      const deck = FORTUNE_ITEMS.map((_, i) => i);
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      if (deck.length > 1 && deck[0] === lastFortuneIdx) [deck[0], deck[1]] = [deck[1], deck[0]];
      st = { deck, pos: 0 };
    }
    const idx = st.deck[st.pos];
    const num = st.pos + 1;
    st.pos += 1;
    lastFortuneIdx = idx;
    try { sessionStorage.setItem(F_KEY, JSON.stringify(st)); } catch { /* ignore */ }
    currentFortune = FORTUNE_ITEMS[idx];

    const cnt = document.getElementById('fortune-count');
    const tag = document.getElementById('fortune-tag');
    const tit = document.getElementById('fortune-title');
    const dsc = document.getElementById('fortune-desc');
    if (cnt) cnt.textContent = `竹签 ${String(num).padStart(2, '0')} / ${FORTUNE_ITEMS.length}`;
    if (tag) tag.textContent = currentFortune.tag;
    if (tit) tit.textContent = currentFortune.title;
    if (dsc) dsc.textContent = currentFortune.desc;
  }

  document.getElementById('fortune-again')?.addEventListener('click', () => {
    playFlap(1.12);
    peekDrawerOnMobile(1050);
    const combo = window.__booeDesk?.shakeFortune?.();
    drawFortune();
    if (!combo?.toast) showStageToast('✦ 竹林签筒摇响 · 换了一支新签！');
  });

  document.getElementById('fortune-open')?.addEventListener('click', () => {
    openOnDesk(currentFortune.href, currentFortune.title);
  });

  // 顶栏「折平重翻」
  document.getElementById('pdesk-replay-btn')?.addEventListener('click', () => {
    playFlap(0.92);
    window.__booeDesk?.replayIntro?.();
  });

  // 监听 3D 庭院聚焦事件（approach 阶段先收旧抽屉让出舞台演 3D 动画，open 阶段再丝滑滑出抽屉）
  window.addEventListener('booe:desk-focus', (e) => {
    const zone = e.detail?.zone || null;
    const phase = e.detail?.phase || (zone ? 'open' : 'close');
    if (phase === 'approach') {
      syncDockActive(zone);
      if (drawerEl) {
        drawerEl.classList.remove('is-open', 'is-peeking');
        drawerEl.inert = true;
      }
      return;
    }
    playFlap(zone ? 1.0 : 0.88);
    showDrawerPane(zone);
  });
})();
