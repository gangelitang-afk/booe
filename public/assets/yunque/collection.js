import { inscription, seal } from './inscription.js';

export function collection(render, announce, listen) {
  const dialog = document.querySelector('#collect');
  const paper = document.querySelector('#paper');
  const { seal: input, cut, edition, save, signing } = paper.elements;
  const proof = document.querySelector('#preview');
  const key = 'booe:yunque:seal';
  const trim = text => [...text.replace(/\s/gu, '')].slice(0, 4).join('');
  try {
    const pref = JSON.parse(localStorage.getItem(key));
    if (typeof pref?.text === 'string') {
      input.value = trim(pref.text) || input.placeholder;
      cut.value = pref.red === true ? 'red' : 'white';
    }
  } catch { /* Storage is optional in embedded and private windows. */ }
  let revision = 0, url, expiry, session = 0;
  const dimensions = () => {
    const scale = 3840 / Math.max(innerWidth, innerHeight);
    return [innerWidth, innerHeight].map((x) => Math.max(1, Math.round(x * scale)));
  };
  function resize() {
    if (dialog.open) document.querySelector('#dimensions').textContent =
      dimensions().join(' × ') + '  ·  PNG';
  }
  function loadBrush(text) {
    return document.fonts.load('100px "Ma Shan Zheng"', '云阙' + text).catch(() => []);
  }
  async function preview() {
    const id = ++revision;
    signing.disabled = edition.value === 'clean';
    if (signing.disabled) return;
    const text = input.value || input.placeholder;
    await loadBrush(text);
    if (id === revision && dialog.open) seal(proof, text, cut.value === 'red', 240);
  }
  function normalize() {
    const text = trim(input.value);
    if (input.value !== text) input.value = text;
    try {
      if (!text) {
        cut.value = 'white';
        localStorage.removeItem(key);
      } else localStorage.setItem(key, JSON.stringify({ text, red: cut.value === 'red' }));
    } catch { /* Keep the current proof usable even if persistence fails. */ }
    preview();
  }
  listen(paper, 'input', (e) => {
    if (e.target.name === 'edition') preview();
    else if (!e.isComposing) normalize();
  });
  listen(input, 'compositionend', normalize);
  listen(input, 'blur', () => {
    if (!input.value) input.value = input.placeholder;
  });
  function open() {
    if (dialog.open) return;
    announce('');
    dialog.showModal();
    resize();
    preview();
  }
  listen(document.querySelector('#close'), 'click', () => dialog.close());
  listen(dialog, 'click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  function revoke() {
    clearTimeout(expiry);
    if (url) URL.revokeObjectURL(url);
    url = null;
  }
  listen(window, 'pagehide', () => {
    session++;
    revision++;
    revoke();
  });
  listen(window, 'resize', resize);
  listen(paper, 'submit', async (e) => {
    e.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    save.textContent = '正在研墨落印…';
    const text = input.value || input.placeholder;
    const red = cut.value === 'red';
    const clean = edition.value === 'clean';
    const id = session;
    try {
      // Let the status reach the compositor before the synchronous GPU readback.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!clean) await loadBrush(text);
      if (id !== session) return;
      const [w, h] = dimensions();
      const { blob, title } = await render(w, h, clean ? null : inscription(w, h, text, red));
      if (id !== session) return;
      if (!blob) throw Error('PNG unavailable');
      revoke();
      const link = document.createElement('a');
      link.href = url = URL.createObjectURL(blob);
      link.download = '云阙 · ' + title + (clean ? ' · 壁纸' : '') + ' · ' + Date.now() + '.png';
      link.click();
      expiry = setTimeout(revoke, 30000);
      dialog.close();
      announce('已收卷  ·  ' + w + ' × ' + h);
    } catch {
      if (id !== session) return;
      if (dialog.open) dialog.close();
      announce('收卷未完成，请重试');
    } finally {
      save.disabled = false;
      save.textContent = '导出高清 PNG';
    }
  });
  return { dialog, open };
}
