// Run against a local app; uses the real locale action without backend data.
// LANGUAGE_SETTINGS_BASE_URL=http://127.0.0.1:3107/filipevm node scripts/check-language-proxy.cjs
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.LANGUAGE_SETTINGS_BASE_URL || 'http://127.0.0.1:3107/filipevm';

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    await context.addCookies([{ name: 'maturity_locale', value: 'en', domain: new URL(base).hostname, path: new URL(base).pathname }]);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').selectOption('pt-PT');

    // Capture the current build's action ID without persisting a preference.
    const actionRequest = new Promise(resolve => {
      page.route('**/*', async route => {
        if (!route.request().headers()['next-action']) return route.fallback();
        resolve(route.request());
        await route.abort('failed');
      });
    });
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    const request = await actionRequest;
    const post = (origin, data = request.postData(), forwardedHost = '10.10.10.97:3000') =>
      context.request.post(request.url(), {
        headers: {
          'content-type': request.headers()['content-type'],
          'next-action': request.headers()['next-action'],
          origin,
          'x-forwarded-host': forwardedHost,
          'x-forwarded-proto': 'https',
        },
        data,
      });

    for (const origin of [
      'https://untrusted.example',
      'https://iris.sysresearch.org.untrusted.example',
      'https://untrusted.iris.sysresearch.org',
    ]) {
      const response = await post(origin);
      assert.equal(response.status(), 500, `${origin} must be rejected`);
      assert.equal(response.headers()['set-cookie'], undefined);
    }

    const invalid = await post('https://iris.sysresearch.org', JSON.stringify(['fr']));
    assert.equal(invalid.status(), 200);
    assert.match(await invalid.text(), /invalidLocale/);
    assert.equal(invalid.headers()['set-cookie'], undefined);

    for (const locale of ['pt-PT', 'en']) {
      const response = await post('https://iris.sysresearch.org', JSON.stringify([locale]));
      assert.equal(response.status(), 200, 'production origin must work behind the proxy');
      const cookie = response.headers()['set-cookie'];
      assert.match(cookie, new RegExp(`maturity_locale=${locale};`));
      assert.match(cookie, /Path=\/filipevm/);
      assert.match(cookie, /Secure/i);
      assert.match(cookie, /SameSite=lax/i);
      assert.match(await response.text(), /"success":true/);
    }

    const localOrigin = new URL(base).origin;
    const local = await post(localOrigin, request.postData(), new URL(base).host);
    assert.equal(local.status(), 200, 'same-origin saves must still work');
    assert.match(await local.text(), /"success":true/);
    console.log('Language proxy checks passed: production and same-origin saves, locale validation, cookie attributes, and untrusted-origin rejection.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
