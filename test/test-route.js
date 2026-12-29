// V2 opens the gallery by default and forwards legacy mode links to the courtyard.
const assert = require('node:assert/strict');
require('./browser.cjs')(async (open) => {
  for (const [width, height, touch] of [
    [1440, 900, false],
    [390, 844, true],
  ]) {
    const page = await open(width, height, touch);
    await page.goto('/index.html');
    assert.equal(new URL(page.url()).pathname, '/index.html');
    assert(await page.locator('.hero').isVisible());
    await page.goto('/courtyard.html');
    assert.equal(await page.locator('html').getAttribute('data-view-mode'), 'paper');
    assert(await page.locator('#paper-world-shell').isVisible());
    await page.locator('#paper-world-shell [data-set-mode=editorial]').click();
    await page.waitForSelector('#editorial-shell');
    await page.goto('/courtyard.html');
    assert(await page.locator('#editorial-shell').isVisible());
    assert(await page.locator('#editorial-shell a[href="yunque.html"]').isVisible());
    await page.goto('/index.html?mode=paper');
    await page.waitForURL('**/courtyard.html?mode=paper');
    assert(await page.locator('#paper-world-shell').isVisible());
    await page.goto('/play.html');
    assert.equal(new URL(page.url()).pathname, '/play.html');
    console.log('✓', width, '首页、模式记忆、显式模式、子页路由');
    await page.close();
  }
});
