const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { version } = require('../package.json');

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/tmp/chromium', args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const base = process.env.RAMBLE_URL || 'http://127.0.0.1:8080/RAMBLE/';
    const walkId = 'heddon';
    const old = '0.9.9';
    let published = old;
    let shellCurrent = false;
    await page.route('https://fonts.googleapis.com/**', route => route.abort());
    await page.route('**/package.json?check=*', route => route.fulfill({ json: { name: 'ramble', version: published } }));
    await page.route('**/index.html*', async route => {
      const response = await route.fetch();
      const content = await response.text();
      await route.fulfill({ response, body: shellCurrent ? content : content.replace('name="ramble-version" content="' + version + '"', 'name="ramble-version" content="' + old + '"') });
    });

    await page.goto(new URL('index.html?source=homescreen#results', base).href, { waitUntil: 'domcontentloaded' });
    await page.locator('#tour-skip').click();
    await page.locator('#browse-uk').click();
    await page.locator('.card-save').first().click();
    const id = await page.locator('.walk-card').first().getAttribute('data-id');
    await page.evaluate(async walk => {
      const canvas = document.createElement('canvas');
      const blob = await new Promise(resolve => canvas.toBlob(resolve));
      await AmblePhotos.upload(walk, new File([blob], 'walk.png', { type: 'image/png' }), { caption: 'Riverside' });
    }, walkId);
    await page.locator('#settings').click();
    assert.equal(await page.locator('#installed-version').innerText(), old);
    assert.ok(await page.locator('#check-update').evaluate(el => {
      const dialog = el.closest('dialog').getBoundingClientRect();
      const button = el.getBoundingClientRect();
      return button.y >= dialog.y && button.bottom <= dialog.bottom;
    }), 'update control immediately visible');
    await page.route('https://api.postcodes.io/postcodes/EX311AA', route => route.fulfill({
      json: { status: 200, result: { postcode: 'EX31 1AA', latitude: 51.081, longitude: -4.059 } }
    }));
    await page.locator('#home-postcode').fill('EX31 1AA');
    await page.locator('#home-save').click();
    await page.waitForFunction(() => state.location && !state.areaBusy);
    const check = page.locator('#check-update');
    const install = page.locator('#install-update');
    const status = page.locator('#update-status');
    async function waitStatus(fragment) {
      await status.filter({ hasText: fragment }).waitFor();
    }

    await check.click();
    await waitStatus('up to date');
    assert.equal(await install.isVisible(), false);
    await context.setOffline(true);
    await page.unroute('**/package.json?check=*');
    await check.click();
    await waitStatus('offline');
    await context.setOffline(false);
    await page.route('**/package.json?check=*', route => route.fulfill({ json: { name: 'ramble', version: published } }));
    published = 'invalid';
    await check.click();
    await waitStatus('try again');
    published = version;
    await check.click();
    await waitStatus(version + ' is ready');
    await install.click();
    await waitStatus('still publishing');
    assert.equal(await page.locator('#installed-version').innerText(), old);
    await check.click();
    await waitStatus(version + ' is ready');
    published = '0.8.0';
    await install.click();
    await waitStatus('ahead');
    assert.equal(await install.isVisible(), false);
    shellCurrent = true;
    published = version;
    await check.click();
    await waitStatus(version + ' is ready');
    await Promise.all([page.waitForEvent('domcontentloaded'), install.click()]);
    await page.locator('#settings').click();
    assert.equal(await page.locator('#installed-version').innerText(), version);
    await waitStatus('Updated to ' + version);
    assert.equal(await page.locator('#home-postcode').inputValue(), 'EX31 1AA');
    const after = new URL(page.url());
    assert.equal(after.search, '?source=homescreen');
    assert.equal(after.hash, '#results');
    assert.ok(await page.evaluate(saved => JSON.parse(localStorage.getItem('amble-uk-saved-v1')).includes(saved), id));
    assert.ok(await page.evaluate(async () => (await AmblePhotos.library()).photos.some(p => p.caption === 'Riverside')));
    console.log('Update card passed current, offline, retry, invalid version, partial deployment, rollback and in-place upgrade with saved data.');
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
