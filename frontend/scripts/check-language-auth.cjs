// Run against a local app with API fixtures and the real locale Server Action.
// No backend accounts or data are changed. See docs/plans/language-settings.md.
const playwrightModule = process.env.PLAYWRIGHT_MODULE || 'playwright';
const assert = require('node:assert/strict');
const { chromium } = require(playwrightModule);
const { expect } = require(`${playwrightModule}/test`);
const en = require('../messages/en.json');
const pt = require('../messages/pt-PT.json');
const base = process.env.LANGUAGE_SETTINGS_BASE_URL || 'http://127.0.0.1:3107/filipevm';
const activeUser = { id: 1, name: 'Authored name', email: 'invited@example.test', role: 'USER', approvalStatus: 'APPROVED', organizationId: 7, organizationName: 'Authored organization', organizationAccess: 'ACTIVE', organizationAdministrator: false, helpBalloonsEnabled: false, completedHelpTours: {}, dismissedHelpTourPrompts: {} };
const invitation = { id: 9, organization: { id: 7, name: 'Authored organization' }, email: activeUser.email, status: 'PENDING', expiresAt: '2026-12-06T00:30:00Z' };

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
  const errors = [];
  async function fixture({ locale = 'en', user = null } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'America/New_York' });
    await ctx.addCookies([{ name: 'maturity_locale', value: locale, domain: new URL(base).hostname, path: new URL(base).pathname }]);
    if (user) await ctx.addInitScript(() => {
      if (!sessionStorage.getItem('auth-fixture-seeded')) {
        localStorage.setItem('auth_token', 'fixture-access'); localStorage.setItem('refresh_token', 'fixture-refresh');
        sessionStorage.setItem('auth-fixture-seeded', 'true');
      }
    });
    const state = { user, calls: [], handlers: {} };
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', message => { if (message.type() === 'error' && /hydration|did not match|server html|MISSING_MESSAGE|INVALID_MESSAGE|ENVIRONMENT_FALLBACK/i.test(message.text())) errors.push(message.text()); });
    await page.route('**/api/v1/**', async route => {
      const req = route.request(), path = new URL(req.url()).pathname, method = req.method();
      state.calls.push({ method, path, body: req.postDataJSON() });
      const custom = state.handlers[`${method} ${path}`];
      let reply = custom ? await custom(req) : null;
      if (!reply) {
        let data = [];
        if (path.endsWith('/user/me')) data = state.user;
        else if (path.endsWith('/organizations/me')) data = { organization: invitation.organization, access: 'ACTIVE', administrator: false };
        else if (path.endsWith('/auth/login')) data = { accessToken: 'fixture-access', refreshToken: 'fixture-refresh' };
        else if (path.endsWith('/auth/organizations')) data = [{ id: 7, name: 'Authored organization' }];
        else if (method === 'GET' && path.includes('/auth/organization-invitations/')) data = invitation;
        else if (path.endsWith('/decline')) data = { ...invitation, status: 'DECLINED' };
        else if (path.endsWith('/accept')) data = { ...invitation, status: 'ACCEPTED' };
        reply = { status: 200, json: data };
      }
      await route.fulfill(reply);
    });
    return { ctx, page, state };
  }
  const fail = code => ({ status: 400, json: { errorCode: code, message: 'Untranslated private server diagnostic' } });
  async function switchTo(page, locale) {
    const current = await page.locator('html').getAttribute('lang');
    if (current === locale) return;
    await page.getByRole('button', { name: current === 'en' ? 'Settings' : 'Definições', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').selectOption(locale);
    await dialog.getByRole('button', { name: current === 'en' ? 'Save' : 'Guardar', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
  }
  async function stableSwitch(page, state, locale) {
    const calls = state.calls.length;
    const url = page.url();
    await page.evaluate(() => { window.authDocumentMarker = 'retained'; });
    await switchTo(page, locale);
    assert.equal(state.calls.length, calls, 'Locale change must not repeat API calls');
    assert.equal(page.url(), url);
    assert.equal(await page.evaluate(() => window.authDocumentMarker), 'retained');
  }
  try {
    {
      const { ctx, page, state } = await fixture();
      await page.goto(base);
      await expect(page.getByRole('heading', { name: en.auth.home.title })).toBeVisible();
      await stableSwitch(page, state, 'pt-PT');
      await expect(page.getByRole('heading', { name: pt.auth.home.title })).toBeVisible();
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
      await ctx.close();
      console.log('PASS home translation and saved preference after reload');
    }
    {
      const { ctx, page, state } = await fixture();
      await page.goto(base + '/login?returnTo=%2Faccount%2Fpassword');
      await page.locator('#email').fill(activeUser.email);
      await page.locator('#password').fill('typed-password');
      state.handlers['POST /api/v1/auth/login'] = () => fail('ACCOUNT_PENDING_APPROVAL');
      await page.getByRole('button', { name: en.auth.login.submit, exact: true }).click();
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(en.errors.accountPendingApproval);
      await stableSwitch(page, state, 'pt-PT');
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.accountPendingApproval);
      await expect(page.locator('#email')).toHaveValue(activeUser.email);
      await expect(page.locator('#password')).toHaveValue('typed-password');
      for (const [code, key] of [['INVALID_CREDENTIALS', 'invalidCredentials'], ['TEMPORARY_PASSWORD_EXPIRED', 'temporaryPasswordExpired']]) {
        state.handlers['POST /api/v1/auth/login'] = () => fail(code);
        await page.getByRole('button', { name: pt.auth.login.submit, exact: true }).click();
        await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors[key]);
      }
      state.handlers['POST /api/v1/auth/login'] = () => ({ status: 502, body: 'Bad gateway' });
      await page.getByRole('button', { name: pt.auth.login.submit, exact: true }).click();
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.loginFailed);
      state.user = activeUser;
      delete state.handlers['POST /api/v1/auth/login'];
      await page.getByRole('button', { name: pt.auth.login.submit, exact: true }).click();
      await expect(page).toHaveURL(base + '/account/password');
      await expect(page.getByRole('heading', { name: pt.auth.password.title })).toBeVisible();
      await page.locator('#current-password').fill('typed-current');
      await page.locator('#new-password').fill('different-new-password');
      await page.locator('#confirm-password').fill('different-confirmation');
      await page.getByRole('button', { name: pt.auth.password.title, exact: true }).click();
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.passwordConfirmationMismatch);
      await stableSwitch(page, state, 'en');
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(en.errors.passwordConfirmationMismatch);
      await expect(page.locator('#current-password')).toHaveValue('typed-current');
      await expect(page.locator('#new-password')).toHaveValue('different-new-password');
      await expect(page.locator('#confirm-password')).toHaveValue('different-confirmation');
      await page.locator('#confirm-password').fill('different-new-password');
      state.handlers['PUT /api/v1/user/me/password'] = () => fail('INCORRECT_CURRENT_PASSWORD');
      await page.getByRole('button', { name: en.auth.password.title, exact: true }).click();
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(en.errors.incorrectCurrentPassword);
      await stableSwitch(page, state, 'pt-PT');
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.incorrectCurrentPassword);
      delete state.handlers['PUT /api/v1/user/me/password'];
      await page.getByRole('button', { name: pt.auth.password.title, exact: true }).click();
      await expect(page).toHaveURL(base + '/login?status=password-changed');
      await expect(page.getByRole('status')).toHaveText(pt.auth.login.passwordChanged);
      assert.equal(await page.evaluate(() => localStorage.getItem('auth_token')), null);
      assert.equal((await ctx.cookies()).find(c => c.name === 'maturity_locale').value, 'pt-PT');
      await page.locator('#email').fill(activeUser.email);
      await page.locator('#password').fill('different-new-password');
      await page.getByRole('button', { name: pt.auth.login.submit, exact: true }).click();
      await expect(page).toHaveURL(base + '/dashboard');
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
      await ctx.close();
      console.log('PASS login errors, password page trigger, live validation, state preservation, password success/logout/login and locale persistence');
    }
    {
      const { ctx, page, state } = await fixture();
      await page.goto(base + '/register?returnTo=%2Faccount%2Fpassword');
      await page.locator('#name').fill('João Authored');
      await page.locator('#email').fill('new@example.test');
      await page.locator('#password').fill('á'.repeat(37));
      await page.getByLabel(en.auth.choice.name, { exact: true }).fill('Unsubmitted organization');
      await page.getByRole('button', { name: en.auth.register.submit, exact: true }).click();
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(en.errors.invalidNewPassword);
      assert.equal(state.calls.filter(c => c.method === 'POST').length, 0);
      await stableSwitch(page, state, 'pt-PT');
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.invalidNewPassword);
      await expect(page.locator('#password')).toHaveValue('á'.repeat(37));
      await expect(page.locator('#name')).toHaveValue('João Authored');
      await expect(page.getByLabel(pt.auth.choice.name, { exact: true })).toHaveValue('Unsubmitted organization');
      await page.locator('#password').fill('á'.repeat(36));
      state.handlers['POST /api/v1/auth/register'] = () => fail('ORGANIZATION_ALREADY_EXISTS');
      await page.getByRole('button', { name: pt.auth.register.submit, exact: true }).click();
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.organizationAlreadyExists);
      await page.getByLabel(pt.auth.choice.join, { exact: true }).locator('..').click();
      await page.getByRole('combobox', { name: pt.auth.choice.search, exact: true }).fill('Authored');
      await expect(page.getByRole('option', { name: 'Authored organization', exact: true })).toHaveCount(1);
      const selectedOrganizationRefresh = page.waitForResponse(response => response.url().includes('/auth/organizations') && new URL(response.url()).searchParams.get('query') === '');
      await page.getByRole('option', { name: 'Authored organization', exact: true }).click();
      await selectedOrganizationRefresh;
      await stableSwitch(page, state, 'en');
      await expect(page.getByRole('combobox', { name: en.auth.choice.search, exact: true })).toHaveValue('Authored organization');
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(en.errors.organizationAlreadyExists);
      delete state.handlers['POST /api/v1/auth/register'];
      await page.getByRole('button', { name: en.auth.register.submit, exact: true }).click();
      await expect(page).toHaveURL(base + '/login?status=registration-submitted&returnTo=%2Faccount%2Fpassword');
      await expect(page.getByRole('status')).toHaveText(en.auth.login.registrationSubmitted);
      const payload = state.calls.filter(c => c.path.endsWith('/auth/register')).at(-1).body;
      assert.equal(payload.organizationId, 7); assert.equal(payload.name, 'João Authored'); assert.equal(payload.password, 'á'.repeat(36));
      await ctx.close();
      console.log('PASS registration UTF-8 byte validation, duplicate organization remedy, authored fields and organization query/selection retained, registration notice/returnTo');
    }
    {
      const { ctx, page, state } = await fixture();
      await page.goto(base + '/register?invitation=fixture-token&keep=1');
      await expect(page.locator('#email')).toHaveValue(invitation.email);
      await page.locator('#name').fill('Invited authored name');
      await page.locator('#password').fill('chosen-password');
      await stableSwitch(page, state, 'pt-PT');
      await expect(page.getByText('Authored organization · ID 7', { exact: true })).toBeVisible();
      await expect(page.locator('#email')).toBeEditable({ editable: false });
      await expect(page.locator('#name')).toHaveValue('Invited authored name');
      const date = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' }).format(new Date(invitation.expiresAt));
      await expect(page.getByText(pt.auth.invitation.expires.replace('{date}', date), { exact: true })).toBeVisible();
      await page.getByRole('button', { name: pt.auth.invitation.declineInvitation, exact: true }).click();
      await expect(page.getByRole('status')).toHaveText(pt.auth.invitation.declined);
      await expect(page.getByRole('button', { name: pt.auth.register.submit, exact: true })).toBeDisabled();
      await stableSwitch(page, state, 'en');
      await expect(page.getByRole('status')).toHaveText(en.auth.invitation.declined);
      await ctx.close();
      console.log('PASS invitation data/date/status, decline notice and entered forms translate without refetch');
    }
    {
      const { ctx, page, state } = await fixture({ locale: 'pt-PT' });
      await page.goto(base + '/register?invitation=accepted-registration');
      await expect(page.locator('#email')).toHaveValue(invitation.email);
      await page.locator('#name').fill('Invited authored name');
      await page.locator('#password').fill('chosen-password');
      await page.getByRole('button', { name: pt.auth.register.submit, exact: true }).click();
      await expect(page.getByRole('status')).toHaveText(pt.auth.login.registrationSubmitted);
      const payload = state.calls.find(c => c.path.endsWith('/auth/register')).body;
      assert.equal(payload.invitationToken, 'accepted-registration');
      assert.equal(payload.organizationId, undefined);
      assert.equal(payload.organizationName, undefined);
      await ctx.close();
      console.log('PASS invited registration preserves invitation payload and Portuguese approval notice');
    }
    {
      const { ctx, page, state } = await fixture({ user: activeUser });
      await page.goto(base + '/register?invitation=signed-in-token');
      await expect(page.getByRole('button', { name: en.auth.invitation.accept, exact: true })).toBeEnabled();
      state.handlers['POST /api/v1/organizations/invitations/signed-in-token/accept'] = () => fail('ACCOUNT_AFFILIATION_FIXED');
      await page.getByRole('button', { name: en.auth.invitation.accept, exact: true }).click();
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(en.errors.affiliationFixed);
      await stableSwitch(page, state, 'pt-PT');
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.affiliationFixed);
      delete state.handlers['POST /api/v1/organizations/invitations/signed-in-token/accept'];
      await page.getByRole('button', { name: pt.auth.invitation.accept, exact: true }).click();
      await expect(page).toHaveURL(base + '/organization');
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
      await ctx.close();
      console.log('PASS signed-in invitation conflict remedy and successful acceptance');
    }
    for (const status of ['PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED', 'EXPIRED', 'ACCOUNT_REJECTED']) {
      const { ctx, page, state } = await fixture({ locale: 'pt-PT' });
      state.handlers['GET /api/v1/auth/organization-invitations/fixture-token'] = () => ({ status: 200, json: { ...invitation, status } });
      await page.goto(base + '/register?invitation=fixture-token');
      const statusKeys = { PENDING: 'pending', ACCEPTED: 'accepted', DECLINED: 'declined', REVOKED: 'revoked', EXPIRED: 'expired', ACCOUNT_REJECTED: 'accountRejected' };
      await expect(page.getByText(pt.auth.invitation.status.replace('{status}', pt.auth.invitation.statuses[statusKeys[status]]), { exact: true })).toBeVisible();
      if (status !== 'PENDING') await expect(page.getByRole('button', { name: pt.auth.register.submit, exact: true })).toBeDisabled();
      await ctx.close();
    }
    {
      const { ctx, page, state } = await fixture();
      state.handlers['GET /api/v1/auth/organization-invitations/missing'] = () => ({ status: 404, json: { errorCode: 'INVITATION_NOT_FOUND', message: 'Private diagnostic' } });
      await page.goto(base + '/register?invitation=missing');
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(en.errors.invitationNotFound);
      await expect(page.getByText(en.auth.invitation.unavailable, { exact: true })).toBeVisible();
      await stableSwitch(page, state, 'pt-PT');
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.invitationNotFound);
      await ctx.close();
      console.log('PASS all invitation states and missing-invitation recovery');
    }
    for (const gate of ['password', 'profile', 'REQUESTED', 'DENIED', 'REVOKED']) {
      const user = { ...activeUser, passwordChangeRequired: gate === 'password', profileCompletionRequired: gate === 'profile', organizationAccess: ['password', 'profile'].includes(gate) ? 'ACTIVE' : gate };
      const { ctx, page, state } = await fixture({ user });
      await page.goto(base + '/register?invitation=gate-token&keep=1');
      if (gate === 'password') {
        await page.locator('#current-password').fill('temporary-typed');
        await page.locator('#new-password').fill('chosen-password');
        await page.locator('#confirm-password').fill('mismatch-password');
        await page.getByRole('button', { name: en.auth.password.title, exact: true }).click();
        await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(en.errors.passwordConfirmationMismatch);
      } else if (gate === 'profile') {
        await page.getByLabel(en.auth.profile.name, { exact: true }).fill('Unsubmitted profile name');
        state.handlers['PUT /api/v1/user/me/profile'] = () => fail('BAD_REQUEST');
        await page.getByRole('button', { name: en.auth.profile.continue, exact: true }).click();
        await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(en.errors.profileSaveFailed);
      } else {
        await expect(page.getByLabel(en.auth.organization.token, { exact: true })).toHaveValue('gate-token');
        await page.getByLabel(en.auth.organization.token, { exact: true }).fill('typed-invitation-token');
        state.handlers['POST /api/v1/organizations/invitations/typed-invitation-token/accept'] = () => fail('INVITATION_WRONG_RECIPIENT');
        await page.getByRole('button', { name: en.auth.invitation.accept, exact: true }).click();
        await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(en.errors.invitationWrongRecipient);
      }
      const callsBefore = state.calls.length;
      await stableSwitch(page, state, 'pt-PT');
      if (gate === 'password') {
        await expect(page.getByRole('heading', { name: pt.auth.password.title })).toBeVisible();
        await expect(page.locator('#current-password')).toHaveValue('temporary-typed');
        await expect(page.locator('#new-password')).toHaveValue('chosen-password');
        await expect(page.locator('#confirm-password')).toHaveValue('mismatch-password');
        await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.passwordConfirmationMismatch);
      } else if (gate === 'profile') {
        await expect(page.getByRole('heading', { name: pt.auth.profile.title })).toBeVisible();
        await expect(page.getByLabel(pt.auth.profile.name, { exact: true })).toHaveValue('Unsubmitted profile name');
        await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.profileSaveFailed);
      } else {
        await expect(page.getByRole('heading', { name: pt.auth.organization.title })).toBeVisible();
        await expect(page.getByLabel(pt.auth.organization.token, { exact: true })).toHaveValue('typed-invitation-token');
        await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.invitationWrongRecipient);
        await expect(page.getByText(pt.auth.organization.access.replace('{status}', pt.auth.organization.statuses[gate.toLowerCase()]), { exact: true })).toBeVisible();
      }
      assert.equal(state.calls.length, callsBefore);
      assert.equal(state.calls.filter(c => !c.path.endsWith('/user/me') && !c.path.endsWith('/password') && !c.path.endsWith('/profile') && !c.path.endsWith('/accept') && !c.path.startsWith('/api/v1/auth/organization-invitations/')).length, 0, 'Account gates must not request application data');
      if (gate === 'DENIED') {
        state.handlers['GET /api/v1/user/me'] = () => ({ status: 503, json: { errorCode: 'REQUEST_REJECTED' } });
        await page.getByRole('button', { name: pt.auth.organization.check, exact: true }).click();
        await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveText(pt.errors.accessCheckFailed);
        delete state.handlers['GET /api/v1/user/me'];
      }
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, gate + ' fits narrow viewport');
      if (process.env.LANGUAGE_AUTH_SCREENSHOT && gate === 'password') await page.screenshot({ path: process.env.LANGUAGE_AUTH_SCREENSHOT, fullPage: true });
      await switchTo(page, 'en');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await expect(page).toHaveURL(base);
      assert.equal((await ctx.cookies()).find(c => c.name === 'maturity_locale').value, 'en');
      await ctx.close();
      console.log(`PASS ${gate} gate: no data access, bidirectional locale changes, fields/errors/URL retained, narrow viewport and sign-out`);
    }
    {
      const { ctx, page } = await fixture({ user: { ...activeUser, passwordChangeRequired: true } });
      await page.goto(base + '/account/password?keep=1');
      await page.locator('#current-password').fill('temporary-typed');
      await page.locator('#new-password').fill('chosen-password');
      await page.locator('#confirm-password').fill('chosen-password');
      await switchTo(page, 'pt-PT');
      await page.getByRole('button', { name: pt.auth.password.title, exact: true }).click();
      await expect(page).toHaveURL(base + '/login?status=password-changed&returnTo=%2Faccount%2Fpassword%3Fkeep%3D1');
      await expect(page.getByRole('status')).toHaveText(pt.auth.login.passwordChanged);
      await page.goto(base + '/account/password');
      await expect(page).toHaveURL(base + '/login');
      await ctx.close();
      console.log('PASS required password success retains the confirmation and returnTo on a direct account URL');
    }
    assert.deepEqual(errors, []);
    console.log('PASS no page/hydration/catalog errors');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
