const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const sizes = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 393, height: 852, top: 59, bottom: 34 },
  { width: 430, height: 932, top: 59, bottom: 34 },
  { width: 568, height: 320 },
  { width: 812, height: 375, left: 59, right: 59, bottom: 21 },
  { width: 852, height: 393, left: 59, right: 59, bottom: 21 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 }
];

async function checkDialog(page, size) {
  const dialog = page.locator('dialog[open]');
  const box = await dialog.boundingBox();
  assert.ok(box.x >= (size.left || 0) && box.y >= (size.top || 0), 'dialog start inside safe area');
  assert.ok(box.x + box.width <= size.width - (size.right || 0) + 1, 'dialog right edge');
  assert.ok(box.y + box.height <= size.height - (size.bottom || 0) + 1, 'dialog bottom edge');
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'dialog content width');
}

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/tmp/chromium', args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const cdp = await page.context().newCDPSession(page);
    const base = process.env.RAMBLE_URL || 'http://127.0.0.1:8080/RAMBLE/';
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.locator('#tour-skip').click();
    await page.locator('#browse-uk').click();
    await page.locator('#stop-filters summary').click();
    await page.locator('.walk-card').first().waitFor();

    for (const size of sizes) {
      const { width, height, top = 0, right = 0, bottom = 0, left = 0 } = size;
      await page.setViewportSize({ width, height });
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } });
      for (const layout of ['cards', 'compact']) {
        await page.locator('[data-layout="' + layout + '"]').click();
        assert.ok(await page.evaluate(w => document.documentElement.scrollWidth <= w && window.visualViewport.scale === 1, width), 'page fit at ' + width);
        const first = page.locator('.walk-card').first();
        const bounds = await first.boundingBox();
        const action = await first.locator('.card-open').boundingBox();
        assert.ok(action.x >= bounds.x && action.x + action.width <= bounds.x + bounds.width + 1, 'walk button fits ' + layout);
      }
      assert.ok(await page.locator('#search-panel').evaluate(e => e.scrollWidth <= e.clientWidth + 1), 'search panel at ' + width);
      const clipped = await page.locator('#location, #radius, #nation, #stop-kind, #stop-position').evaluateAll(fields => {
        const context = document.createElement('canvas').getContext('2d');
        return fields.flatMap(el => {
          const css = getComputedStyle(el);
          context.font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily;
          const available = el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
          const labels = el.options ? [...el.options].map(o => o.text) : [el.placeholder];
          return labels.filter(label => context.measureText(label).width > available + 1);
        });
      });
      assert.deepEqual(clipped, [], 'form labels at ' + width);
      const settings = page.locator('#settings');
      const headerButton = await settings.boundingBox();
      assert.ok(headerButton.x + headerButton.width <= width - right && headerButton.y + await page.evaluate(() => scrollY) >= top, 'settings inside safe area');
      await settings.click();
      await checkDialog(page, size);
      assert.ok(await page.locator('#home-postcode').evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
      await page.locator('#replay-tour').click();
      for (let step = 0; step < 5; step++) {
        await checkDialog(page, size);
        assert.ok(await page.locator('#walkthrough').evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'tour fits at ' + width + ', step ' + step);
        await page.locator('#tour-next').click();
      }
      await page.locator('#today-weather').click();
      await checkDialog(page, size);
      await page.locator('#close-today-weather').click();
      await page.locator('.card-open').first().click();
      await checkDialog(page, size);
      await page.locator('#close-detail').click();
    }
    console.log('Mobile fit passed at ' + sizes.map(s => s.width + '×' + s.height).join(', '));
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
