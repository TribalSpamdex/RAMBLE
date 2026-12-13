'use strict';

function bindAppUpdates() {
  const versionMeta = 'meta[name="ramble-version"]';
  const installed = document.querySelector(versionMeta).content;
  const check = document.getElementById('check-update');
  const install = document.getElementById('install-update');
  const status = document.getElementById('update-status');
  const marker = 'ramble-update';
  let candidate = null;

  document.getElementById('installed-version').textContent = installed;
  const currentURL = new URL(location.href);
  const expected = currentURL.searchParams.get(marker)?.split('~')[0];
  if (expected) {
    status.textContent = expected === installed
      ? 'Updated to ' + installed + '.'
      : 'The update has not reached this page yet. Check again shortly.';
    toast(status.textContent);
    currentURL.searchParams.delete(marker);
    history.replaceState(history.state, '', currentURL);
  }

  async function run(installing) {
    if (check.disabled) return;
    check.disabled = true;
    install.disabled = true;
    const wanted = installing ? candidate : null;
    candidate = null;
    install.hidden = true;
    status.textContent = installing ? 'Preparing your update…' : 'Checking for updates…';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const request = { cache: 'no-store', signal: controller.signal, mode: 'same-origin' };
    let navigating = false;
    try {
      const manifestURL = new URL('package.json', location.href);
      manifestURL.searchParams.set('check', Date.now());
      const response = await fetch(manifestURL, request);
      if (!response.ok) throw new Error();
      const manifest = await response.json();
      const latest = manifest.version;
      if (manifest.name !== 'ramble' || typeof latest !== 'string' || !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(latest)) throw new Error();
      const difference = latest.localeCompare(installed, 'en', { numeric: true });
      if (difference <= 0) {
        status.textContent = difference === 0 ? 'You’re up to date.' : 'This device is ahead of the published version.';
      } else if (latest !== wanted) {
        candidate = latest;
        install.hidden = false;
        status.textContent = 'Version ' + latest + ' is ready to install.';
      } else {
        const next = new URL('index.html', location.href);
        next.search = location.search;
        next.hash = location.hash;
        next.searchParams.set(marker, latest + '~' + Date.now());
        const shell = await fetch(next, request);
        if (!shell.ok) throw new Error();
        const html = new DOMParser().parseFromString(await shell.text(), 'text/html');
        if (html.querySelector(versionMeta)?.content !== latest) {
          status.textContent = 'The new version is still publishing. Check again shortly.';
          return;
        }
        status.textContent = 'Opening version ' + latest + '…';
        location.replace(next);
        navigating = true;
      }
    } catch {
      status.textContent = navigator.onLine
        ? 'Couldn’t reach the update. Check your connection and try again.'
        : 'You’re offline. Reconnect and check again.';
    } finally {
      clearTimeout(timeout);
      if (!navigating) {
        check.disabled = false;
        install.disabled = false;
      }
    }
  }

  check.addEventListener('click', () => run(false));
  install.addEventListener('click', () => run(true));
}
