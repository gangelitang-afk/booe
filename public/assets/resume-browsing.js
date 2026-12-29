(() => {
  const storageKey = 'booe:last-visited';
  const params = new URLSearchParams(location.search);
  if (params.has('in_desk')) {
    document.documentElement.classList.add('in-paper-desk');
  } else if (!document.getElementById('paper-world-shell')) {
    const hdr = document.querySelector('.db-header');
    if (hdr && !hdr.querySelector('.db-mode-pill') && !hdr.querySelector('.mode-switch')) {
      const wrap = document.createElement('div');
      wrap.className = 'db-mode-pill';
      wrap.setAttribute('aria-label', '站点模式切换');
      wrap.innerHTML = '<a href="index.html?mode=paper" title="切换到 3D 剪纸书桌主界面">✂️ 剪纸版</a><span>📖 刊物页</span>';
      hdr.appendChild(wrap);
    }
  }

  /* catalog:pages */
  const pages = Object.freeze({
    "pond": "一池游鱼",
    "axioms": "43 条决策公理",
    "gaofei-ai-notes": "向硅谷一线偷师 · 221 篇",
    "ink-field": "浑天 · 精密天文机芯",
    "lantern": "七盏灯",
    "office-survivor": "撑到周五 18:00",
    "agent-memory": "Agent Memory 体系与原理",
    "job-radar": "job-radar 求职雷达",
    "resume-studio": "resume-studio 简历工程工作台",
    "india": "印度社会观察",
    "gomoku": "五子棋",
    "yunque": "云阙 · 指尖金山水",
    "ai-death-stranding": "AI 使用史 · 死亡搁浅",
    "antigravity": "Antigravity 观察",
    "procurement": "采购机会看板",
    "zishen": "紫神 · 天纪命理",
    "hermes": "Hermes Agent",
    "reddit": "Reddit 每日情报",
    "twenty-four": "24 点",
    "reflex": "眼明手快",
    "ludo": "飞行棋",
    "gate": "认识止一",
    "about": "认识止一",
    "lab": "实验室",
    "play": "一起玩",
    "talk": "来信",
    "booe": "建造日志"
  });
  /* /catalog:pages */
  const currentPage = location.pathname.replace(/\/$/, '').split('/').pop().replace(/\.html$/, '');
  const isKnownPage = (page) => Object.hasOwn(pages, page);
  const resume = document.getElementById('resume-browsing');

  const recordVisit = () => {
    try { localStorage.setItem(storageKey, currentPage); } catch { /* Browsing still works without storage. */ }
  };

  const showLastPage = () => {
    resume.hidden = true;
    try {
      const page = localStorage.getItem(storageKey);
      if (!isKnownPage(page)) return;
      resume.href = page + '.html';
      resume.textContent = '接着逛 · ' + pages[page];
      resume.hidden = false;
    } catch { /* Hide the shortcut when storage is unavailable. */ }
  };

  if (resume) {
    showLastPage();
    addEventListener('pageshow', showLastPage);
  } else if (isKnownPage(currentPage)) {
    recordVisit();
    addEventListener('pageshow', recordVisit);
  }
})();
