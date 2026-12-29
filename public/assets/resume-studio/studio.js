(() => {
  const preview = document.querySelector('#preview img');
  const modal = document.querySelector('dialog');
  const sheet = modal.querySelector('.sheet');
  const zoom = modal.querySelector('#zoom');
  const samples = document.querySelectorAll('[data-style]');
  samples.forEach((button, index) => {
    button.onclick = () => {
      samples.forEach(b => b.setAttribute('aria-pressed', b === button));
      const style = button.dataset.style;
      preview.src = 'assets/resume-studio/' + style + '.webp';
      preview.alt = button.textContent + ' · 虚构样张';
      document.querySelector('#label').textContent = '0' + (index+1) + '　/　' + style;
    };
  });

  function setZoom(full) {
    sheet.classList.toggle('full', full);
    zoom.textContent = full ? '适应宽度' : '原始尺寸';
    sheet.scrollTo(0,0);
  }
  document.querySelector('#preview').onclick = () => {
    const image = sheet.querySelector('img');
    image.src = preview.src;
    image.alt = preview.alt;
    modal.showModal();
    setZoom(false);
  };
  zoom.onclick = sheet.onclick = () => setZoom(!sheet.classList.contains('full'));
  document.querySelector('#close').onclick = () => modal.close();
  modal.onclick = event => { if (event.target === modal) modal.close(); };

  document.querySelectorAll('[data-copy]').forEach(button => {
    const label = button.textContent;
    const block = document.getElementById(button.dataset.copy);
    let timer;
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(block.textContent);
        button.textContent = '已复制';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(block);
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = '已选中，请手动复制';
      }
      clearTimeout(timer);
      timer = setTimeout(() => button.textContent = label, 2400);
    };
  });
})();
