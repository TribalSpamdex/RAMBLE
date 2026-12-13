const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/tmp/chromium',
    args: ['--no-sandbox'],
    ...(process.env.RAMBLE_PROXY ? { proxy: { server: process.env.RAMBLE_PROXY } } : {})
  });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://api.open-meteo.com/**', route => route.fulfill({ status: 503 }));
    await page.route('https://tile.openstreetmap.org/**', route => route.abort());
    await page.goto(process.env.RAMBLE_URL || 'http://127.0.0.1:8080/RAMBLE/', { waitUntil: 'domcontentloaded' });
    await page.locator('#tour-skip').click();
    await page.locator('#browse-uk').click();
    await page.locator('[data-collection="ideas"]').click();
    await page.locator('#keywords').fill('Tutshill');
    const card = page.locator('.walk-card').filter({ hasText: 'Tutshill Wood' }).first();
    await card.locator('.walk-media .outline').waitFor();
    const id = await card.getAttribute('data-id');
    await card.locator('.card-save').click();
    await card.locator('.card-open').click();
    await page.locator('#detail-top .outline').waitFor();

    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 100; canvas.height = 80;
      canvas.getContext('2d').fillRect(0, 0, 100, 80);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    const cover = page.locator('#detail-top img.detail-cover');
    async function upload(caption) {
      await page.locator('#photo-caption').fill(caption);
      await page.locator('#photo-file').setInputFiles({ name: 'walk.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
      await page.waitForFunction(name => document.querySelector('#detail-top img')?.alt === name, caption);
      assert.equal(await page.locator('#detail-top .outline').count(), 0);
    }

    await upload('First walk photo');
    await upload('Second walk photo');
    await page.locator('#close-detail').click();
    await card.locator('img[alt="Second walk photo"]').waitFor();
    assert.equal(await card.locator('.outline').count(), 0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.mobile-nav [data-view="saved"]').click();
    const saved = page.locator('.walk-card[data-id="'+id+'"]');
    await saved.locator('img[alt="Second walk photo"]').waitFor();
    await saved.locator('.card-open').click();
    await page.locator('#photo-gallery .gallery-item').first().waitFor();
    assert.equal(await cover.getAttribute('alt'), 'Second walk photo');
    page.on('dialog', dialog => dialog.accept());
    await page.locator('.gallery-item').filter({ hasText: 'Second walk photo' }).getByRole('button', { name: 'Delete photo' }).click();
    await page.locator('#detail-top img[alt="First walk photo"]').waitFor();
    await page.locator('.gallery-item').filter({ hasText: 'First walk photo' }).getByRole('button', { name: 'Delete photo' }).click();
    await page.locator('#detail-top .outline').waitFor();
    await page.locator('#close-detail').click();
    await saved.locator('.walk-media .outline').waitFor();
    assert.equal(await saved.locator('.walk-media img').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Verified immediate walk covers, latest upload, saved-card persistence and outline restoration.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
