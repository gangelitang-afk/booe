// The dual-mode home replaced the old touch redirect to m.html.
const assert = require('node:assert/strict');
require('./browser.cjs')(async (open) => {
  for (const [width, height, touch] of [
    [1440, 900, false],
    [390, 844, true],
  ]) {
    const page = await open(width, height, touch);
    await page.goto('/index.html');
    assert.equal(new URL(page.url()).pathname, '/index.html');
    assert.equal(await page.locator('html').getAttribute('data-view-mode'), 'paper');
    assert(await page.locator('#paper-world-shell').isVisible());
    await page.locator('#paper-world-shell [data-set-mode=editorial]').click();
    await page.reload();
    assert(await page.locator('#editorial-shell').isVisible());
    assert(await page.locator('#editorial-shell a[href="yunque.html"]').isVisible());
    await page.goto('/index.html?mode=paper');
    assert(await page.locator('#paper-world-shell').isVisible());
    await page.goto('/play.html');
    assert.equal(new URL(page.url()).pathname, '/play.html');
    console.log('✓', width, '首页、模式记忆、显式模式、子页路由');
    await page.close();
  }
});
