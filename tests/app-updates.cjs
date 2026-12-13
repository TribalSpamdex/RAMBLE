const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { version } = require('../package.json');

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/tmp/chromium', args: ['--no-sandbox'] });
  let server;
  try {
    const context = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const fs = require('node:fs');
    const path = require('node:path');
    const http = require('node:http');
    const crypto = require('node:crypto');
    const root = path.join(__dirname, '..');
    const walkId = 'heddon';
    const old = '0.12.9';
    let published = old;
    let broken = false;
    const worker = fs.readFileSync(path.join(root,'sw.js'),'utf8');
    const manifest = JSON.parse(worker.match(/const RELEASE = (.*); \/\/ release/)[1]);
    const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
    const html = fs.readFileSync(path.join(root,'index.html'),'utf8').replace('name="ramble-version" content="'+version+'"','name="ramble-version" content="'+old+'"');
    const prior = {...manifest, version:old, build:hash(old), files:{...manifest.files,'index.html':hash(html)}};
    server = http.createServer((req,res)=>{
      const file = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html';
      const full = path.resolve(root,file);
      if(!full.startsWith(root+path.sep)||!fs.existsSync(full)||!fs.statSync(full).isFile()){res.writeHead(404).end();return;}
      res.setHeader('Content-Type',({'.js':'application/javascript','.json':'application/json','.html':'text/html','.css':'text/css'})[path.extname(file)]||'application/octet-stream');
      res.setHeader('Cache-Control','no-store');
      if(file==='release.json') return res.end(JSON.stringify(published===old?prior:manifest));
      if(file==='sw.js' && published===old)return res.end(worker.replace(JSON.stringify(manifest),()=>JSON.stringify(prior)));
      if(file==='index.html' && published===old)return res.end(html);
      if(file==='app.js' && broken)return res.end('/* incomplete deployment */');
      fs.createReadStream(full).pipe(res);
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base = 'http://127.0.0.1:'+server.address().port+'/';
    await page.route('https://fonts.googleapis.com/**', route => route.abort());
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

    await page.evaluate(()=>navigator.serviceWorker.ready);
    await check.click();
    await waitStatus('up to date');
    await context.setOffline(true);
    await check.click();
    await waitStatus('offline');
    await context.setOffline(false);
    published=version; broken=true;
    await check.click();
    await waitStatus('still publishing');
    assert.equal(await install.isVisible(),false);
    broken=false;
    await check.click();
    await waitStatus(version+' is ready');
    await Promise.all([page.waitForEvent('domcontentloaded'), install.click()]);
    await page.locator('#settings').click();
    assert.equal(await page.locator('#installed-version').innerText(), version);
    await check.click();
    await waitStatus('up to date');
    assert.equal(await page.locator('#home-postcode').inputValue(), 'EX31 1AA');
    const after = new URL(page.url());
    assert.equal(after.search, '?source=homescreen');
    assert.equal(after.hash, '#results');
    assert.ok(await page.evaluate(saved => JSON.parse(localStorage.getItem('amble-uk-saved-v1')).includes(saved), id));
    assert.ok(await page.evaluate(async () => (await AmblePhotos.library()).photos.some(p => p.caption === 'Riverside')));
    console.log('Update card passed current, offline, retry, partial deployment and in-place upgrade with saved data.');
  } finally {
    await browser.close();
    if(server)server.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
