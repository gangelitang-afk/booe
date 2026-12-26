import { inscription, seal } from './inscription.js';

export function collection(render, announce) {
  const dialog = document.querySelector('#collect');
  const paper = document.querySelector('#paper');
  const { seal: input, cut, edition, save, signing } = paper.elements;
  const proof = document.querySelector('#preview');
  let revision = 0, url, expiry;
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
    signing.hidden = signing.disabled = edition.value === 'clean';
    if (signing.hidden) return;
    const text = input.value || input.placeholder;
    await loadBrush(text);
    if (id === revision && dialog.open) seal(proof, text, cut.value === 'red', 240);
  }
  function normalize() {
    const text = [...input.value.replace(/\s/gu, '')].slice(0, 4).join('');
    if (input.value !== text) input.value = text;
    preview();
  }
  paper.oninput = (e) => {
    if (!e.isComposing) normalize();
  };
  input.oncompositionend = normalize;
  input.onblur = () => {
    if (!input.value) input.value = input.placeholder;
  };
  function open() {
    if (dialog.open) return;
    dialog.showModal();
    resize();
    preview();
  }
  document.querySelector('#close').onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  function revoke() {
    clearTimeout(expiry);
    if (url) URL.revokeObjectURL(url);
    url = null;
  }
  addEventListener('pagehide', revoke);
  addEventListener('resize', resize);
  paper.onsubmit = async (e) => {
    e.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    save.textContent = '正在研墨落印…';
    const text = input.value || input.placeholder;
    const red = cut.value === 'red';
    const clean = edition.value === 'clean';
    try {
      // Let the status reach the compositor before the synchronous GPU readback.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!clean) await loadBrush(text);
      const [w, h] = dimensions();
      const { blob, title } = await render(w, h, clean ? null : inscription(w, h, text, red));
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
      if (dialog.open) dialog.close();
      announce('收卷未完成，请重试');
    } finally {
      save.disabled = false;
      save.textContent = '导出高清 PNG';
    }
  };
  return { dialog, open };
}
