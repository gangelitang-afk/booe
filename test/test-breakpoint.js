// Cover both active home layouts on desktop, a narrow window and a phone.
const assert = require('node:assert/strict');
require('./browser.cjs')(async (open) => {
  for (const [width, height, touch] of [
    [1440, 900, false],
    [600, 900, false],
    [390, 844, true],
  ]) {
    const page = await open(width, height, touch);
    for (const mode of ['paper', 'editorial']) {
      await page.goto('/index.html?mode=' + mode);
      const shell = mode === 'paper' ? '#paper-world-shell' : '#editorial-shell';
      const state = await page.evaluate(() => ({
        coarse: matchMedia('(pointer:coarse)').matches,
        narrow: matchMedia('(max-width:640px)').matches,
        mode: document.documentElement.dataset.viewMode,
      }));
      assert.deepEqual(state, { coarse: touch, narrow: width <= 640, mode });
      const switcher = page.locator(shell + ' .mode-switch');
      const box = await switcher.boundingBox();
      assert(box && box.x >= 0 && box.x + box.width <= width + 1 && box.height > 0);
      assert(
        await page
          .locator(shell + ' [data-set-mode=' + mode + ']')
          .first()
          .isVisible(),
      );
      const nav = mode === 'paper' ? '[data-dock-zone=lab]' : '.db-nav a[href="lab.html"]';
      assert(
        await page
          .locator(shell + ' ' + nav)
          .first()
          .isVisible(),
        nav,
      );
      console.log('✓', width, mode, '导航及切换按钮');
    }
    await page.close();
  }
});
