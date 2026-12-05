// L05/L08/L09/L10A/L10B/L10C/L11 checkpoints (LANGUAGE_CHECK_SLICE selects a focused flow): intercepted API fixtures with the real locale Server Action.
// Does not create accounts or change backend data. See docs/plans/language-settings.md.
const assert = require('node:assert/strict');
const playwrightModule = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium } = require(playwrightModule);
const { expect } = require(`${playwrightModule}/test`);
const en = require('../messages/en.json'), pt = require('../messages/pt-PT.json');
const base = process.env.LANGUAGE_SETTINGS_BASE_URL || 'http://127.0.0.1:3110/filipevm';
const user = { id: 1, name: 'João Authored', email: 'joao@example.test', role: 'ADMIN', approvalStatus: 'APPROVED', organizationId: 1, organizationName: 'Authored organization', organizationAccess: 'ACTIVE', organizationAdministrator: true, helpBalloonsEnabled: false, completedHelpTours: {}, dismissedHelpTourPrompts: {} };
const domain = { id: 1, name: 'Authored domain', description: 'Authored domain description', iconKey: 'shield', colorKey: 'blue', maturityModelCount: 1, hasActiveMaturityModel: true };
const summary = { id: 8, baseModelId: 7, name: 'Authored model', description: 'Authored model description', domainId: 1, domainName: domain.name, domainIconKey: 'shield', domainColorKey: 'blue', levelCount: 2, dimensionCount: 1, moduleCount: 1, totalQuestions: 2, version: 2, isActive: true, creatorName: 'Authored creator', createdAt: '2026-07-14T00:30:00' };
const legacy = { ...summary, id: 7, version: 1, isActive: false, createdAt: '2026-06-02T00:30:00' };
const model = { ...summary, changelogMarkdown: '## Authored release notes\n\nOriginal changelog.', levels: [{ number: 1, name: 'Authored level', description: 'Authored scale description' }, { number: 2, name: 'Authored maximum' }], dimensions: [{ id: 'D1', name: 'Authored dimension', modules: [{ id: 11, code: 'M1', name: 'Authored module', weight: 1.5, practices: [{ id: 21, code: 'P1', name: 'Authored practice', requiresEvidence: true, questions: [{ id: 31, code: 'Q1', text: 'Authored question', type: 'likert', scalePointCount: 5, scaleMinLabel: 'Authored minimum', scaleMaxLabel: 'Authored maximum', required: true, weight: 1.5 }, { id: 32, code: 'Q2', text: 'Authored dependent question', type: 'numeric', rangeMin: 0.5, rangeMax: 10.5, dependsOnQuestionCode: 'Q1' }] }] }] }] };
const assessment = { id: 42, name: 'Authored assessment', maturityModelId: 8, maturityModelVersion: 2, status: 'DRAFT', isCompleted: false, createdAt: '2026-12-01T10:00:00', updatedAt: new Date(Date.now() - 2 * 3600000).toISOString(), questionEvaluations: { q1: { response: 1 } }, profiling: { complete: true, profileName: 'Authored profile' }, currentEvidenceFreshness: { outdatedIndicatorCount: 1, unknownDateIndicatorCount: 0, evaluatedOn: '2026-12-02' } };
const oldDraft = { ...assessment, id: 43, name: 'Authored earlier draft', maturityModelId: 7, maturityModelVersion: 1 };
const completed = { ...assessment, id: 44, name: 'Authored result', status: 'COMPLETED', isCompleted: true, overallMaturityLevel: 'Authored level', overallAverage: 1.5, scoreState: 'withheld' };
const campaign = { id: 12, campaignId: 3, campaignName: 'Authored campaign', displayName: 'Authored participant', mode: 'SHARED_ORGANIZATION', invitationStatus: 'PENDING', endsAt: '2026-12-06T00:30:00Z' };
const invitation = { id: 15, assessmentId: 99, organizationName: 'Authored collaborator', status: 'PENDING' };
const failure = code => ({ status: 400, json: { errorCode: code, message: 'Private English diagnostic' } });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  async function fixture(locale = 'en', overrides = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'America/New_York' });
    if (locale !== 'en') await ctx.addCookies([{ name: 'maturity_locale', value: locale, domain: new URL(base).hostname, path: new URL(base).pathname }]);
    await ctx.addInitScript(() => { localStorage.setItem('auth_token', 'fixture-access'); localStorage.setItem('refresh_token', 'fixture-refresh'); });
    const state = { user, models: [legacy, summary], domains: [domain], assessments: [assessment, oldDraft, completed], campaigns: [campaign], invitations: [invitation], calls: [], handlers: {}, ...overrides };
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', message => { if (message.type() === 'error' && /hydration|did not match|server html|MISSING_MESSAGE|INVALID_MESSAGE|ENVIRONMENT_FALLBACK/i.test(message.text())) errors.push(message.text()); });
    await page.route('**/api/v1/**', async route => {
      const req = route.request(), path = new URL(req.url()).pathname, method = req.method();
      const call = { method, path, body: req.postData() && (req.headers()['content-type']?.includes('application/json') ? req.postDataJSON() : undefined) }; state.calls.push(call);
      const handler = state.handlers[`${method} ${path}`];
      if (handler) { await route.fulfill(await handler(call)); return; }
      let data = [];
      if (path.endsWith('/user/me')) data = state.user;
      else if (path.includes('/user/me/help-tours/')) data = { ...state.user, completedHelpTours: { dashboard: 1 } };
      else if (path.endsWith('/organizations/me/members')) data = state.members || [];
      else if (path.endsWith('/organizations/me/invitations')) data = state.organizationInvitations || [];
      else if (/\/assessments\/\d+\/collaboration$/.test(path)) data = { assignments: [{ moduleId: 11, people: [state.user] }] };
      else if (path.endsWith('/domain')) data = state.domains;
      else if (path.endsWith('/maturity-model')) data = state.models;
      else if (path.endsWith('/maturity-model/8/versions')) data = state.models;
      else if (path.endsWith('/maturity-model/8')) data = model;
      else if (path.endsWith('/maturity-model/7')) data = { ...model, id: 7, version: 1, isActive: false };
      else if (path.endsWith('/assessments/43')) data = { ...oldDraft, userId: 1, evidence: [], dimensionResults: [], questionEvaluations: {}, currentEvidenceFreshness: undefined, referenceDate: '2026-12-02' };
      else if (path.endsWith('/assessments/visible')) data = state.assessments;
      else if (path.endsWith('/drafts/by-model-lineage/8')) data = state.assessments.filter(a => a.status === 'DRAFT');
      else if (path.endsWith('/campaign-assignments')) data = state.campaigns;
      else if (path.endsWith('/collaboration-invitations')) data = state.invitations;
      await route.fulfill({ status: 200, json: data });
    });
    return { ctx, page, state };
  }
  async function switchTo(page, state, locale, nested = false) {
    const old = await page.locator('html').getAttribute('lang');
    if (old === locale) return;
    const before = old === 'en' ? en : pt, after = locale === 'en' ? en : pt;
    const count = state.calls.length, url = page.url();
    await page.evaluate(() => { window.discoveryMarker = 'retained'; });
    const headerMenu = page.getByRole('button', { name: before.navigation.openUserMenu, exact: true, includeHidden: nested });
    const menu = await headerMenu.count() ? headerMenu.first() : page.getByRole('button', { name: /João Authored/, includeHidden: nested }).first();
    // Programmatic trigger also exercises retained modal state while a feature dialog
    // makes the background inert. Ordinary navigation uses the visible trigger.
    if (nested) await menu.evaluate(el => el.click()); else await menu.click();
    const trigger = page.getByRole('button', { name: before.settings.title, exact: true, includeHidden: nested }).first();
    if (nested) await trigger.evaluate(el => el.click()); else await trigger.click();
    const dialog = page.getByRole('dialog', { name: before.settings.title, exact: true });
    await dialog.getByRole('combobox').selectOption(locale);
    const save = dialog.getByRole('button', { name: before.common.actions.save, exact: true });
    if (nested) await save.evaluate(el => el.click()); else await save.click();
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    const close = page.getByRole('dialog', { name: after.settings.title, exact: true }).getByRole('button', { name: after.common.closeModal, exact: true });
    if (nested) await close.evaluate(el => el.click()); else await close.click();
    await expect(page.getByRole('dialog', { name: after.settings.title, exact: true })).toHaveCount(0);
    assert.equal(state.calls.length, count, `Locale change must not repeat API requests or mutate data: ${state.calls.slice(count).map(call => call.method + ' ' + call.path).join(', ')}`);
    assert.equal(page.url(), url); assert.equal(await page.evaluate(() => window.discoveryMarker), 'retained');
  }
  async function goto(page, path) { await page.goto(base + path, { waitUntil: 'domcontentloaded' }); }
  try {
    if (process.env.LANGUAGE_CHECK_SLICE === 'L11') {
      await require('./lib/check-language-admin.cjs')({ fixture, switchTo, goto, en, pt, expect, assert, assessment, completed, summary });
      assert.deepEqual(errors, [], 'Browser runtime, hydration and translation errors');
      return;
    }
    if (process.env.LANGUAGE_CHECK_SLICE === 'L10C') {
      await require('./lib/check-language-editor-review.cjs')({ fixture, switchTo, goto, en, pt, expect, assert });
      assert.deepEqual(errors, [], 'Browser runtime, hydration and translation errors');
      return;
    }
    if (process.env.LANGUAGE_CHECK_SLICE === 'L10B') {
      await require('./lib/check-language-editor-rules.cjs')({ fixture, switchTo, goto, en, pt, expect, assert });
      assert.deepEqual(errors, [], 'Browser runtime, hydration and translation errors');
      return;
    }
    if (process.env.LANGUAGE_CHECK_SLICE === 'L10A') {
      await require('./lib/check-language-editor-basic.cjs')({ fixture, switchTo, goto, en, pt, expect, assert });
      assert.deepEqual(errors, [], 'Browser runtime, hydration and translation errors');
      return;
    }
    if (process.env.LANGUAGE_CHECK_SLICE === 'L09B') {
      await require('./lib/check-language-campaign-results.cjs')({ fixture, switchTo, goto, en, pt, expect, assert, model });
      assert.deepEqual(errors, [], 'Browser runtime, hydration and translation errors');
      return;
    }
    if (process.env.LANGUAGE_CHECK_SLICE === 'L09A') {
      await require('./lib/check-language-campaign-management.cjs')({ fixture, switchTo, goto, en, pt, expect, assert, base, model });
      assert.deepEqual(errors, [], 'Browser runtime, hydration and translation errors');
      return;
    }
    if (process.env.LANGUAGE_CHECK_SLICE === 'L08B') {
      const members = [
        { ...user, platformApproval: 'APPROVED', administrator: true, access: 'ACTIVE', informativeRole: 'Authored role' },
        { id: 2, name: 'Authored colleague', email: 'colleague@example.test', informativeRole: null, platformApproval: 'APPROVED', administrator: false, access: 'ACTIVE' },
        { id: 3, name: 'Authored removed member', email: 'removed@example.test', informativeRole: null, platformApproval: 'APPROVED', administrator: false, access: 'REVOKED' },
        ...[4, 5].map(id => ({ id, name: `Authored applicant ${id}`, email: `applicant${id}@example.test`, informativeRole: null, platformApproval: 'APPROVED', administrator: false, access: 'REQUESTED' })),
      ];
      const pendingInvite = { id: 21, organization: { id: 1, name: user.organizationName }, email: 'invited@example.test', status: 'PENDING', expiresAt: new Date(Date.now() + 24 * 3600000).toISOString(), registrationUrl: null };
      const collaboration = { id: 15, assessmentId: 99, organizationId: 1, status: 'PENDING', expiresAt: pendingInvite.expiresAt };
      const { ctx, page, state } = await fixture('en', { members, organizationInvitations: [pendingInvite], assessments: [], campaigns: [], invitations: [collaboration, { ...collaboration, id: 16, assessmentId: 100, assessmentName: 'Authored partner assessment' }] });
      const ok = json => ({ status: 200, json });
      const settle = async () => { await expect(page.locator('main button[disabled]').filter({ hasText: /Save changes|Guardar alterações/ })).toHaveCount(0); };
      state.handlers['PATCH /api/v1/organizations/me/members/1'] = () => ({ status: 409, json: { errorCode: 'ORGANIZATION_LAST_ADMINISTRATOR', message: 'Private diagnostic' } });
      for (const id of [2, 3, 4, 5]) state.handlers[`PATCH /api/v1/organizations/me/members/${id}`] = call => {
        state.members = state.members.map(member => member.id === id ? { ...member, ...call.body } : member);
        return ok(state.members.find(member => member.id === id));
      };
      let inviteCode = 'INVITEE_EMAIL_RESERVED';
      let releaseInvite;
      const invitePending = new Promise(resolve => { releaseInvite = resolve; });
      let holdInvite = true;
      const registrationUrl = `${base}/register?invitation=${'retained-token'.repeat(8)}`;
      state.handlers['POST /api/v1/organizations/me/invitations'] = async call => {
        if (holdInvite) await invitePending;
        return inviteCode ? { status: 409, json: { errorCode: inviteCode, message: 'Private diagnostic' } }
          : ok({ ...pendingInvite, email: call.body.email, registrationUrl });
      };
      state.handlers['POST /api/v1/organizations/me/invitations/21/revoke'] = () => ok({ ...pendingInvite, status: 'REVOKED' });
      await goto(page, '/organization/people');
      await page.getByRole('button', { name: `Edit ${user.name}`, exact: true }).click();
      let panel = page.getByRole('complementary', { name: `${user.name}${en.organization.youSuffix}`, exact: true });
      await panel.getByLabel(en.organization.jobTitle, { exact: true }).fill('  Unsaved authored title  ');
      await panel.getByRole('switch', { name: en.organization.administrator, exact: true }).click();
      await panel.getByRole('button', { name: en.organization.removeAccess, exact: true }).click();
      await switchTo(page, state, 'pt-PT');
      panel = page.getByRole('complementary', { name: `${user.name}${pt.organization.youSuffix}`, exact: true });
      await expect(panel.getByLabel(pt.organization.jobTitle, { exact: true })).toHaveValue('  Unsaved authored title  ');
      await expect(panel.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
      await expect(panel.getByRole('button', { name: pt.organization.confirmRemoveAccess, exact: true })).toBeVisible();
      await panel.getByRole('button', { name: pt.organization.confirmRemoveAccess, exact: true }).click();
      await expect(page.locator('main').getByRole('alert')).toHaveText(pt.errors.organizationLastAdministrator);
      await settle();
      await switchTo(page, state, 'en');
      await expect(page.locator('main').getByRole('alert')).toHaveText(en.errors.organizationLastAdministrator);
      panel = page.getByRole('complementary', { name: `${user.name}${en.organization.youSuffix}`, exact: true });
      await expect(panel.getByLabel(en.organization.jobTitle, { exact: true })).toHaveValue('  Unsaved authored title  ');
      await panel.getByRole('button', { name: en.organization.keepAccess, exact: true }).click();
      await panel.getByRole('button', { name: en.organization.saveMember, exact: true }).click();
      await expect(page.locator('main').getByRole('alert')).toHaveText(en.errors.organizationLastAdministrator);
      await settle();
      assert.deepEqual(state.calls.filter(c => c.method === 'PATCH' && c.path.endsWith('/members/1')).map(c => c.body), [{ access: 'REVOKED' }, { informativeRole: 'Unsaved authored title', administrator: false }]);
      await panel.getByRole('button', { name: en.common.actions.cancel, exact: true }).click();
      await page.getByRole('button', { name: 'Edit Authored colleague', exact: true }).click();
      panel = page.getByRole('complementary', { name: 'Authored colleague', exact: true });
      await panel.getByLabel(en.organization.jobTitle, { exact: true }).fill(' Authored changed title ');
      await panel.getByRole('switch').click();
      await panel.getByRole('button', { name: en.organization.saveMember, exact: true }).click();
      await expect(panel.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
      await expect(panel.getByLabel(en.organization.jobTitle, { exact: true })).toHaveValue('Authored changed title');
      assert.deepEqual(state.calls.filter(c => c.method === 'PATCH' && c.path.endsWith('/members/2')).map(c => c.body), [{ informativeRole: 'Authored changed title', administrator: true }]);
      await panel.getByRole('button', { name: en.organization.closeMember, exact: true }).click();
      await page.getByRole('button', { name: 'Edit Authored removed member', exact: true }).click();
      panel = page.getByRole('complementary', { name: 'Authored removed member', exact: true });
      await expect(panel.getByText(en.organization.restoreAccessHelp, { exact: true })).toBeVisible();
      await panel.getByRole('button', { name: en.organization.restoreAccess, exact: true }).click();
      await expect(panel.getByRole('button', { name: en.organization.removeAccess, exact: true })).toBeVisible();
      assert.deepEqual(state.calls.find(c => c.method === 'PATCH' && c.path.endsWith('/members/3')).body, { access: 'ACTIVE' });
      await switchTo(page, state, 'pt-PT');
      await panel.getByRole('button', { name: pt.organization.removeAccess, exact: true }).click();
      await page.setViewportSize({ width: 360, height: 800 });
      await panel.scrollIntoViewIfNeeded();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Portuguese member panel fits narrow layout');
      await page.screenshot({ path: '/tmp/l08b-member-pt-mobile.png', fullPage: true });
      await panel.getByRole('button', { name: pt.organization.confirmRemoveAccess, exact: true }).click();
      await expect(panel.getByRole('button', { name: pt.organization.restoreAccess, exact: true })).toBeVisible();
      await panel.getByRole('button', { name: pt.organization.closeMember, exact: true }).click();
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.getByRole('button', { name: pt.organization.invitePeople, exact: true }).click();
      let dialog = page.getByRole('dialog', { name: pt.organization.invitePeople, exact: true });
      await dialog.getByLabel(pt.organization.emailAddress, { exact: true }).fill('invitee@example.test');
      await dialog.getByRole('button', { name: pt.organization.sendInvitation, exact: true }).click();
      await expect(dialog.getByRole('button', { name: pt.organization.inviting, exact: true })).toBeDisabled();
      await expect.poll(() => state.calls.filter(c => c.method === 'POST' && c.path.endsWith('/me/invitations')).length).toBe(1);
      // Nested locale changes isolate state retention through the real action; the
      // modal makes Settings inert. Reachable controls are exercised separately.
      await switchTo(page, state, 'en', true);
      dialog = page.getByRole('dialog', { name: en.organization.invitePeople, exact: true });
      await expect(dialog.getByRole('button', { name: en.organization.inviting, exact: true })).toBeDisabled();
      await expect(dialog.getByRole('button', { name: en.common.actions.cancel, exact: true })).toBeDisabled();
      holdInvite = false; releaseInvite();
      dialog = page.getByRole('dialog', { name: en.organization.invitePeople, exact: true });
      await expect(dialog.getByLabel(en.organization.emailAddress, { exact: true })).toHaveValue('invitee@example.test');
      await expect(dialog.getByRole('alert')).toHaveText(en.errors.inviteeEmailReserved);
      inviteCode = 'INVITEE_AFFILIATION_FIXED';
      await dialog.getByRole('button', { name: en.organization.sendInvitation, exact: true }).click();
      await expect(dialog.getByRole('alert')).toHaveText(en.errors.inviteeAffiliationFixed);
      await switchTo(page, state, 'pt-PT', true);
      dialog = page.getByRole('dialog', { name: pt.organization.invitePeople, exact: true });
      await expect(dialog.getByRole('alert')).toHaveText(pt.errors.inviteeAffiliationFixed);
      inviteCode = null;
      await dialog.getByRole('button', { name: pt.organization.sendInvitation, exact: true }).click();
      await expect(dialog.getByRole('textbox', { name: pt.organization.invitationLink, exact: true })).toHaveValue(registrationUrl);
      await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('fixture clipboard failure'); } } }); });
      await dialog.getByRole('button', { name: pt.organization.copyLink, exact: true }).click();
      await expect(dialog.getByRole('alert')).toHaveText(pt.errors.organizationInvitationCopy);
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Portuguese invitation result fits narrow layout');
      await page.screenshot({ path: '/tmp/l08b-invite-pt-mobile.png', fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await switchTo(page, state, 'en', true);
      dialog = page.getByRole('dialog', { name: en.organization.invitePeople, exact: true });
      await expect(dialog.getByRole('textbox', { name: en.organization.invitationLink, exact: true })).toHaveValue(registrationUrl);
      await expect(dialog.getByRole('alert')).toHaveText(en.errors.organizationInvitationCopy);
      await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.copiedInvitation = text; } } }); });
      await dialog.getByRole('button', { name: en.organization.copyLink, exact: true }).click();
      await expect(dialog.getByRole('button', { name: en.organization.linkCopied, exact: true })).toBeVisible();
      assert.equal(await page.evaluate(() => window.copiedInvitation), registrationUrl);
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Invitation result fits narrow layout');
      await page.screenshot({ path: '/tmp/l08b-invite-en-mobile.png', fullPage: true });
      await dialog.getByRole('button', { name: en.organization.inviteSomeoneElse, exact: true }).click();
      await expect(dialog.getByLabel(en.organization.emailAddress, { exact: true })).toHaveValue('');
      await dialog.getByRole('button', { name: en.common.actions.cancel, exact: true }).click();
      await page.setViewportSize({ width: 1440, height: 1000 });
      assert.deepEqual(state.calls.filter(c => c.method === 'POST' && c.path.endsWith('/me/invitations')).map(c => c.body), Array(3).fill({ email: 'invitee@example.test' }));
      const inviteRow = page.getByRole('row').filter({ hasText: pendingInvite.email });
      await inviteRow.getByRole('button', { name: en.organization.sendAgain, exact: true }).click();
      await expect(page.getByRole('textbox', { name: en.organization.newInvitationLink, exact: true })).toHaveValue(registrationUrl);
      await expect(inviteRow.getByRole('button', { name: en.organization.revoke, exact: true })).toBeEnabled();
      await inviteRow.getByRole('button', { name: en.organization.revoke, exact: true }).click();
      await expect(page.getByRole('status')).toHaveText(en.organization.invitationRevoked);
      await expect(inviteRow.getByRole('button', { name: en.organization.revoke, exact: true })).toBeEnabled();
      await goto(page, '/organization');
      await expect(page.getByRole('heading', { name: en.organization.needsDecision })).toBeVisible();
      await expect(page.getByText('Your organization is invited to help with “Assessment #99”', { exact: true })).toBeVisible();
      const expectedDate = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', timeZone: 'America/New_York' }).format(new Date(pendingInvite.expiresAt));
      await switchTo(page, state, 'pt-PT');
      await expect(page.getByText('A sua organização foi convidada a colaborar em «Avaliação n.º 99»', { exact: true })).toBeVisible();
      await expect(page.getByText(`O convite para ${pendingInvite.email} expira em ${expectedDate}`, { exact: true })).toBeVisible();
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Portuguese decisions fit narrow layout');
      await page.screenshot({ path: '/tmp/l08b-decisions-pt-mobile.png', fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
      for (const [id, grant] of [[4, true], [5, false]]) {
        const row = page.getByRole('listitem').filter({ hasText: `Authored applicant ${id}` });
        await row.getByRole('button', { name: grant ? pt.organization.giveAccess : pt.common.actions.decline, exact: true }).click();
        await expect(row).toHaveCount(0);
        assert.deepEqual(state.calls.find(c => c.method === 'PATCH' && c.path.endsWith(`/members/${id}`)).body, { access: grant ? 'ACTIVE' : 'DENIED' });
      }
      let rejectCollaboration = true;
      state.handlers['POST /api/v1/assessments/collaboration-invitations/15/accept'] = () => rejectCollaboration ? failure('REQUEST_REJECTED') : ok({});
      state.handlers['POST /api/v1/assessments/collaboration-invitations/16/decline'] = () => ok({});
      let row = page.getByRole('listitem').filter({ hasText: 'Avaliação n.º 99' });
      await row.getByRole('button', { name: pt.common.actions.accept, exact: true }).click();
      await expect(page.locator('main').getByRole('alert')).toHaveText(pt.errors.organizationCollaborationDecision);
      await expect(row.getByRole('button', { name: pt.common.actions.accept, exact: true })).toBeEnabled();
      await switchTo(page, state, 'en');
      await expect(page.locator('main').getByRole('alert')).toHaveText(en.errors.organizationCollaborationDecision);
      rejectCollaboration = false;
      row = page.getByRole('listitem').filter({ hasText: 'Assessment #99' });
      await row.getByRole('button', { name: en.common.actions.accept, exact: true }).click();
      await expect(row).toHaveCount(0);
      row = page.getByRole('listitem').filter({ hasText: 'Authored partner assessment' });
      await expect(row.getByRole('button', { name: en.common.actions.decline, exact: true })).toBeEnabled();
      await row.getByRole('button', { name: en.common.actions.decline, exact: true }).click();
      await expect(row).toHaveCount(0);
      await expect(page.locator('header').getByRole('button', { name: en.organization.startTeam, exact: true })).toBeEnabled();
      await page.locator('header').getByRole('button', { name: en.organization.startTeam, exact: true }).click();
      dialog = page.getByRole('dialog', { name: en.organization.startTeamTitle, exact: true });
      await expect(dialog.getByRole('option', { name: 'Authored model · v1', exact: true })).toHaveCount(0);
      await dialog.getByRole('combobox').selectOption('8');
      await dialog.getByRole('textbox').fill('  Unsaved authored team assessment  ');
      state.handlers['POST /api/v1/assessments/shared'] = () => ({ status: 409, json: { errorCode: 'SHARED_MODEL_INACTIVE', message: 'Private diagnostic' } });
      await dialog.getByRole('button', { name: en.organization.startAssessment, exact: true }).click();
      await expect(dialog.getByRole('alert')).toHaveText(en.errors.sharedModelInactive);
      await switchTo(page, state, 'pt-PT', true);
      dialog = page.getByRole('dialog', { name: pt.organization.startTeamTitle, exact: true });
      await expect(dialog.getByRole('combobox')).toHaveValue('8');
      await expect(dialog.getByRole('textbox')).toHaveValue('  Unsaved authored team assessment  ');
      await expect(dialog.getByRole('alert')).toHaveText(pt.errors.sharedModelInactive);
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Portuguese shared-start dialog fits narrow layout');
      await page.screenshot({ path: '/tmp/l08b-start-pt-mobile.png', fullPage: true });
      await dialog.getByRole('button', { name: pt.common.actions.cancel, exact: true }).click();
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.locator('header').getByRole('button', { name: pt.organization.startTeam, exact: true }).click();
      dialog = page.getByRole('dialog', { name: pt.organization.startTeamTitle, exact: true });
      await expect(dialog.getByRole('combobox')).toHaveValue('8');
      await expect(dialog.getByRole('textbox')).toHaveValue('  Unsaved authored team assessment  ');
      await expect(dialog.getByRole('alert')).toHaveCount(0);
      // Verify the exact successful request and route; the assessment workspace is L06.
      state.handlers['POST /api/v1/assessments/shared'] = () => ok({ id: 43 });
      await page.route('**/filipevm/assessment?draftId=43*', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<html lang="pt-PT"><body>Created assessment destination</body></html>' }));
      await dialog.getByRole('button', { name: pt.organization.startAssessment, exact: true }).click();
      await expect(page).toHaveURL(base + '/assessment?draftId=43');
      assert.deepEqual(state.calls.filter(c => c.method === 'POST' && c.path.endsWith('/assessments/shared')).map(c => c.body), Array(2).fill({ maturityModelId: 8, name: 'Unsaved authored team assessment' }));
      assert.deepEqual(errors, []);
      await ctx.close();
      console.log('PASS L08B member drafts/confirmation, last-admin and invite remedies, reissue/revoke/copy, decisions, shared-start fields/payload/route, EN/PT state retention without API repeats and 360px layouts. Nested dialog switches isolate state; normal reachable controls checked separately.');
      return;
    }
    if (process.env.LANGUAGE_CHECK_SLICE === 'L08A') {
      const shared = { ...assessment, shared: true, assessedOrganizationId: 1, permissions: { canEditResponses: true, assignedModuleIds: [11] } };
      const result = { ...completed, name: 'Authored latest result', shared: false, assessedOrganizationId: 1 };
      const previous = { ...result, id: 45, name: 'Authored previous result', updatedAt: '2026-06-02T00:30:00' };
      const individual = { ...shared, id: 46, name: 'Authored individual work', shared: false };
      const orgUser = { ...user, informativeRole: 'Authored job title' };
      const members = [
        { ...orgUser, platformApproval: 'APPROVED', administrator: true, access: 'ACTIVE' },
        { id: 2, name: 'Authored applicant', email: 'applicant@example.test', informativeRole: 'Authored applicant job', platformApproval: 'APPROVED', administrator: false, access: 'REQUESTED' },
        { id: 3, name: 'Authored removed member', email: 'removed@example.test', informativeRole: null, platformApproval: 'APPROVED', administrator: false, access: 'REVOKED' },
        { id: 4, name: 'Authored pending member', email: 'pending@example.test', informativeRole: null, platformApproval: 'PENDING', administrator: false, access: 'ACTIVE' },
      ];
      const pendingInvite = { id: 21, organization: { id: 1, name: user.organizationName }, email: 'invited@example.test', status: 'PENDING', expiresAt: '2027-07-14T00:30:00Z', registrationUrl: null };
      const organizationInvitations = [pendingInvite, { ...pendingInvite, id: 22, email: 'expired@example.test', expiresAt: '2026-07-14T00:30:00Z' }];
      const fixtures = { user: orgUser, members, organizationInvitations, assessments: [shared, result, previous, individual, { ...shared, id: 99, name: 'Other organization work', assessedOrganizationId: 2 }] };
      const { ctx, page, state } = await fixture('en', fixtures);
      await goto(page, '/organization');
      await expect(page.getByRole('heading', { name: en.organization.teamTitle })).toBeVisible();
      await expect(page.getByRole('progressbar', { name: en.organization.questionsAnswered })).toHaveAttribute('aria-valuenow', '50');
      await expect(page.getByRole('region', { name: en.organization.latestResults, exact: true }).getByText(result.name, { exact: true })).toBeVisible();
      await expect(page.getByRole('region', { name: en.organization.latestResults, exact: true }).getByText(previous.name, { exact: true })).toHaveCount(0);
      await page.locator('#own-role').fill('Unsubmitted authored role');
      await switchTo(page, state, 'pt-PT');
      await expect(page.locator('#own-role')).toHaveValue('Unsubmitted authored role');
      await expect(page.getByRole('heading', { name: pt.organization.teamTitle })).toBeVisible();
      await expect(page.getByRole('progressbar', { name: pt.organization.questionsAnswered })).toHaveAttribute('aria-valuenow', '50');
      await expect(page.getByText(pt.dashboard.withheld, { exact: true })).toBeVisible();
      await expect(page.getByLabel('Pessoas atribuídas: João Authored')).toBeVisible();
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Portuguese overview must fit narrow screens');
      await page.setViewportSize({ width: 1440, height: 1000 });
      state.handlers['PUT /api/v1/organizations/me/role'] = () => ({ status: 400, json: { errorCode: 'REQUEST_REJECTED', message: 'Private diagnostic' } });
      await page.locator('#own-role').locator('..').getByRole('button', { name: pt.common.actions.save, exact: true }).click();
      await expect(page.locator('main').getByRole('alert')).toHaveText(pt.errors.organizationRoleSave);
      await switchTo(page, state, 'en');
      await expect(page.locator('main').getByRole('alert')).toHaveText(en.errors.organizationRoleSave);
      await expect(page.locator('#own-role')).toHaveValue('Unsubmitted authored role');
      assert.deepEqual(state.calls.find(c => c.method === 'PUT').body, { informativeRole: 'Unsubmitted authored role' });
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Overview must fit narrow screens');
      await page.setViewportSize({ width: 1440, height: 1000 });

      await goto(page, '/organization/details');
      await expect(page.getByRole('heading', { name: en.organization.detailsTitle })).toBeVisible();
      await expect(page.getByLabel('1 person waiting for you', { exact: true })).toBeVisible();
      await expect(page.locator('#organization-name')).toHaveValue(state.user.organizationName);
      await page.locator('#organization-name').fill('  Unsubmitted authored organization  ');
      await switchTo(page, state, 'pt-PT');
      await expect(page.locator('#organization-name')).toHaveValue('  Unsubmitted authored organization  ');
      let rejectName = true;
      state.handlers['PUT /api/v1/organizations/me'] = call => {
        if (rejectName) return { status: 409, json: { errorCode: 'REQUEST_REJECTED', message: 'Private diagnostic' } };
        state.user = { ...state.user, organizationName: call.body.name };
        return { status: 200, json: state.user };
      };
      await page.getByRole('button', { name: pt.organization.saveName, exact: true }).click();
      await expect(page.locator('main').getByRole('alert')).toHaveText(pt.errors.organizationNameInUse);
      await switchTo(page, state, 'en');
      await expect(page.locator('main').getByRole('alert')).toHaveText(en.errors.organizationNameInUse);
      await expect(page.locator('#organization-name')).toHaveValue('  Unsubmitted authored organization  ');
      rejectName = false;
      await page.getByRole('button', { name: en.organization.saveName, exact: true }).click();
      await expect(page.getByRole('status')).toHaveText(en.organization.nameUpdated);
      await switchTo(page, state, 'pt-PT');
      await expect(page.getByRole('status')).toHaveText(pt.organization.nameUpdated);
      assert.deepEqual(state.calls.filter(c => c.path.endsWith('/organizations/me') && c.method === 'PUT').map(c => c.body), [{ name: 'Unsubmitted authored organization' }, { name: 'Unsubmitted authored organization' }]);
      await page.locator('#organization-name').fill('Another draft');
      await page.getByRole('button', { name: pt.organization.discard, exact: true }).click();
      await expect(page.locator('#organization-name')).toHaveValue('Unsubmitted authored organization');
      await expect(page.getByRole('button', { name: pt.organization.saveName, exact: true })).toBeDisabled();
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Details must fit narrow screens');
      await page.setViewportSize({ width: 1440, height: 1000 });

      await goto(page, '/organization/people?filter=waiting');
      await expect(page.getByText('Authored applicant', { exact: true })).toBeVisible();
      await page.getByRole('textbox', { name: pt.organization.searchPeople, exact: true }).fill('applicant');
      await switchTo(page, state, 'en');
      await expect(page.getByRole('textbox', { name: en.organization.searchPeople, exact: true })).toHaveValue('applicant');
      await expect(page.getByRole('button', { name: 'Waiting for you 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
      assert.ok(page.url().endsWith('?filter=waiting'));
      await page.getByRole('button', { name: 'Everyone 6', exact: true }).click();
      await page.getByRole('textbox', { name: en.organization.searchPeople, exact: true }).fill('João');
      await page.getByRole('button', { name: 'Edit João Authored', exact: true }).click();
      await page.locator('#member-role').fill('Unsubmitted member role');
      await switchTo(page, state, 'pt-PT');
      await expect(page.locator('#member-role')).toHaveValue('Unsubmitted member role');
      await expect(page.getByRole('button', { name: 'Editar João Authored', exact: true })).toHaveAttribute('aria-expanded', 'true');
      // MemberPanel action internals remain owned by L08B; only its retained state/shared status are checked here.
      await page.getByRole('button', { name: 'Editar João Authored', exact: true }).click();
      await page.getByRole('textbox', { name: pt.organization.searchPeople, exact: true }).fill('');
      await expect(page.getByText(pt.organization.statusPlatformPending, { exact: true })).toBeVisible();
      await expect(page.getByText(pt.organization.statusInvitationExpired, { exact: true })).toBeVisible();
      await expect(page.getByText('Convite enviado · expira em 13/07/2027', { exact: true })).toBeVisible();
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'People table must scroll inside its container');
      if (process.env.LANGUAGE_DISCOVERY_SCREENSHOT) await page.screenshot({ path: process.env.LANGUAGE_DISCOVERY_SCREENSHOT, fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });

      await goto(page, '/organization/history');
      const table = page.locator('#all-assessments');
      await expect(table.getByText(previous.name, { exact: true })).toBeVisible();
      await expect(table.getByText(individual.name, { exact: true })).toBeVisible();
      await expect(table.getByText('Other organization work', { exact: true })).toHaveCount(0);
      await table.getByRole('searchbox').fill('Authored previous');
      await table.getByRole('combobox', { name: pt.dashboard.filterStatus }).selectOption('completed');
      await switchTo(page, state, 'en');
      await expect(table.getByRole('searchbox')).toHaveValue('Authored previous');
      await expect(table.getByRole('combobox', { name: en.dashboard.filterStatus })).toHaveValue('completed');
      await expect(table.getByText(previous.name, { exact: true })).toBeVisible();
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'History must fit narrow screens');
      await ctx.close();

      const memberFlow = await fixture('en', { ...fixtures, user: { ...orgUser, role: 'USER', organizationAdministrator: false } });
      await goto(memberFlow.page, '/organization');
      await expect(memberFlow.page.getByText('You answer 1 module', { exact: true })).toBeVisible();
      await switchTo(memberFlow.page, memberFlow.state, 'pt-PT');
      await expect(memberFlow.page.getByText('Responde a 1 módulo', { exact: true })).toBeVisible();
      const nav = memberFlow.page.getByRole('navigation', { name: pt.organization.sections });
      assert.deepEqual(await nav.getByRole('link').allTextContents(), [pt.organization.overview, pt.organization.history]);
      assert.equal(memberFlow.state.calls.some(c => /organizations\/me\/(members|invitations)/.test(c.path)), false);
      await memberFlow.ctx.close();

      const failed = await fixture('en', fixtures);
      failed.state.handlers['GET /api/v1/organizations/me/members'] = () => ({ status: 502, body: 'Bad gateway' });
      await goto(failed.page, '/organization/people');
      await expect(failed.page.locator('main').getByRole('alert')).toHaveText(en.errors.organizationPeopleLoad);
      await switchTo(failed.page, failed.state, 'pt-PT');
      await expect(failed.page.locator('main').getByRole('alert')).toHaveText(pt.errors.organizationPeopleLoad);
      await failed.ctx.close();
      assert.deepEqual(errors, []);
      console.log('PASS L08A organization admin/member views, retained name/profile/member drafts and filters, stable errors/notices, canonical saves, local expiry dates, history scope and narrow layouts');
      return;
    }
    {
      const { ctx, page, state } = await fixture();
      await goto(page, '/dashboard?keep=1');
      await expect(page.getByRole('heading', { name: en.dashboard.welcomeName.replace('{name}', 'João') })).toBeVisible();
      const table = page.locator('#all-assessments');
      await table.getByRole('searchbox').fill('Authored');
      await table.getByRole('combobox', { name: en.dashboard.filterStatus }).selectOption('draft');
      await table.getByRole('combobox', { name: en.common.filterDomain }).selectOption('domain:Authored domain');
      await table.getByRole('button', { name: en.dashboard.assessment, exact: true }).click();
      await switchTo(page, state, 'pt-PT');
      await expect(table.getByRole('searchbox')).toHaveValue('Authored');
      await expect(table.getByRole('combobox', { name: pt.dashboard.filterStatus })).toHaveValue('draft');
      await expect(table.getByRole('combobox', { name: pt.common.filterDomain })).toHaveValue('domain:Authored domain');
      await expect(table.getByText('Authored earlier draft', { exact: true })).toBeVisible();
      await expect(table.getByText('1 requisito de evidência precisa de atualização').first()).toBeVisible();
      await expect(page.getByText('Prazo 05/12/26, 19:30:00')).toBeVisible();
      await expect(page.getByRole('button', { name: pt.dashboard.acceptOrganization })).toBeVisible();
      await table.getByRole('button', { name: pt.common.actions.clearFilters, exact: true }).click();
      await expect(table.getByText(pt.dashboard.withheld, { exact: true })).toBeVisible();
      await page.getByRole('button', { name: pt.dashboard.showTour, exact: true }).click();
      let tour = page.getByRole('dialog', { name: pt.tours.dashboardNavigationTitle });
      await expect(tour.getByRole('heading', { name: pt.tours.dashboardNavigationTitle })).toBeVisible();
      await tour.getByRole('button', { name: pt.common.actions.next, exact: true }).click();
      await switchTo(page, state, 'en', true);
      tour = page.getByRole('dialog', { name: en.tours.dashboardStartTitle });
      await expect(tour.getByRole('heading', { name: en.tours.dashboardStartTitle })).toBeVisible();
      await tour.getByRole('button', { name: en.tours.skip, exact: true }).click();
      assert.deepEqual(state.calls.find(c => /help-tours/.test(c.path))?.body, { version: 1 });
      await table.getByRole('button', { name: en.dashboard.deleteDraftLabel.replace('{name}', assessment.name), exact: true }).click();
      state.handlers['DELETE /api/v1/assessments/42'] = () => failure('REQUEST_REJECTED');
      let dialog = page.getByRole('dialog', { name: en.dashboard.deleteDraftTitle });
      await dialog.getByRole('button', { name: en.dashboard.deleteDraft, exact: true }).click();
      await switchTo(page, state, 'pt-PT', true);
      dialog = page.getByRole('dialog', { name: pt.dashboard.deleteDraftTitle });
      await expect(dialog.getByText(pt.errors.draftDeleteFailed)).toBeVisible();
      await dialog.getByRole('button', { name: pt.common.actions.cancel, exact: true }).click();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
      await expect(page.getByRole('heading', { name: pt.dashboard.continueTitle })).toBeVisible();
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const response = await ctx.request.get(base + '/dashboard');
      assert.ok((await response.text()).includes('<html lang="pt-PT">'));
      await ctx.close();
      console.log('PASS dashboard filtering/sorting, authored content, evidence dates/counts, campaign timezone, tour progress, visible errors, reload and first response');
    }
    {
      const { ctx, page, state } = await fixture();
      await goto(page, '/maturity-models?keep=1');
      const table = page.locator('#all-maturity-models');
      await table.getByRole('searchbox').fill('Authored');
      await table.getByRole('combobox', { name: en.models.filterStatus }).selectOption('active');
      await table.getByRole('combobox', { name: en.common.filterDomain }).selectOption('1');
      await switchTo(page, state, 'pt-PT');
      await expect(table.getByRole('searchbox')).toHaveValue('Authored');
      await expect(table.getByRole('combobox', { name: pt.models.filterStatus })).toHaveValue('active');
      await expect(table.getByText('Ativa v2', { exact: true })).toBeVisible();
      await table.getByRole('button', { name: pt.dashboard.startAssessment, exact: true }).click();
      let picker = page.getByRole('dialog', { name: pt.models.draftsTitle });
      await expect(picker.getByRole('heading', { name: pt.models.earlierVersions })).toBeVisible();
      await expect(picker.getByText('Versão anterior v1', { exact: true })).toBeVisible();
      state.handlers['PUT /api/v1/assessments/drafts/42/reset'] = () => failure('REQUEST_REJECTED');
      await picker.getByRole('button', { name: pt.models.clearDraft, exact: true }).click();
      await expect(picker.getByText(pt.errors.draftResetFailed)).toBeVisible();
      await switchTo(page, state, 'en', true);
      picker = page.getByRole('dialog', { name: en.models.draftsTitle });
      await expect(picker.getByText(en.errors.draftResetFailed)).toBeVisible();
      assert.equal(state.calls.filter(c => c.method === 'PUT').length, 1);
      await picker.getByRole('button', { name: en.common.actions.cancel, exact: true }).click();
      await table.getByRole('button', { name: en.models.details, exact: true }).click();
      await expect(page).toHaveURL(base + '/maturity-models/7');
      await expect(page.getByText('Jul 14, 2026', { exact: true })).toBeVisible();
      await switchTo(page, state, 'pt-PT');
      await expect(page.getByText('14/07/2026', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: pt.settings.title, exact: true }).click();
      let settings = page.getByRole('dialog', { name: pt.models.settingsTitle });
      await settings.locator('#settings-model-name').fill('Unsaved authored model name');
      state.handlers['PUT /api/v1/maturity-model/7/settings'] = () => failure('MODEL_DESCRIPTION_REQUIRED');
      state.handlers['PUT /api/v1/maturity-model/8/settings'] = () => failure('MODEL_DESCRIPTION_REQUIRED');
      await settings.getByRole('button', { name: pt.models.saveChanges, exact: true }).click();
      await switchTo(page, state, 'en', true);
      settings = page.getByRole('dialog', { name: en.models.settingsTitle });
      await expect(settings.locator('#settings-model-name')).toHaveValue('Unsaved authored model name');
      await expect(settings.getByRole('alert')).toHaveText(en.errors.modelDescriptionRequired);
      await settings.getByRole('button', { name: en.common.actions.cancel, exact: true }).click();
      await switchTo(page, state, 'pt-PT');
      await page.getByRole('link', { name: 'Abrir versão 2', exact: true }).click();
      await expect(page.getByText('Original changelog.', { exact: true })).toBeVisible();
      await page.getByRole('link', { name: pt.models.structure, exact: true }).click();
      await expect(page.getByText('Authored question', { exact: true })).toBeVisible();
      await expect(page.getByText('Peso 1,5').first()).toBeVisible();
      const practice = page.getByRole('button', { name: 'Authored practice', exact: true });
      await practice.click(); await expect(practice).toHaveAttribute('aria-expanded', 'false');
      await switchTo(page, state, 'en');
      await expect(practice).toHaveAttribute('aria-expanded', 'false');
      await expect(page).toHaveURL(base + '/maturity-models/7/versions/8?tab=structure');
      await page.getByRole('button', { name: en.models.moreVersionActions }).click();
      state.handlers['GET /api/v1/maturity-model/8/export.xlsx'] = () => ({ status: 200, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', body: 'unchanged-export-bytes' });
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: en.models.exportExcel, exact: true }).click()]);
      assert.equal(file.suggestedFilename(), 'maturity-model-8.xlsx');
      const fs = require('node:fs'); assert.equal(fs.readFileSync(await file.path(), 'utf8'), 'unchanged-export-bytes');
      state.handlers['PUT /api/v1/maturity-model/8/deactivate'] = () => failure('REQUEST_REJECTED');
      await page.getByRole('button', { name: en.models.deactivate, exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: en.models.deactivateVersion, exact: true }).click();
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(en.errors.modelDeactivationFailed);
      await switchTo(page, state, 'pt-PT');
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(pt.errors.modelDeactivationFailed);
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.LANGUAGE_DISCOVERY_SCREENSHOT) await page.screenshot({ path: process.env.LANGUAGE_DISCOVERY_SCREENSHOT, fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await goto(page, '/maturity-models');
      await page.getByRole('button', { name: pt.dashboard.startAssessment, exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: pt.models.continueLegacy, exact: true }).click();
      await expect(page).toHaveURL(base + '/assessment?draftId=43');
      await expect(page.getByText('Authored dimension', { exact: true }).first()).toBeVisible();
      await ctx.close();
      console.log('PASS model discovery, current/legacy draft choice and retained error, repository dates, version tabs, structure expansion, numeric labels, authored text and unchanged Excel download');
    }
    {
      const { ctx, page, state } = await fixture();
      await goto(page, '/domains');
      await page.getByRole('button', { name: en.domains.create, exact: true }).click();
      let dialog = page.getByRole('dialog', { name: en.domains.create, exact: true });
      await dialog.locator('#domain-name').fill('Authored new domain');
      await dialog.locator('#domain-description').fill('Unsubmitted description');
      await dialog.getByRole('button', { name: 'Use code icon', exact: true }).click();
      await dialog.getByRole('button', { name: 'Use rose color', exact: true }).click();
      state.handlers['POST /api/v1/domain'] = () => failure('DOMAIN_NAME_EXISTS');
      await dialog.getByRole('button', { name: en.domains.create, exact: true }).click();
      await expect(dialog.getByRole('alert')).toHaveText(en.errors.domainNameExists);
      await switchTo(page, state, 'pt-PT', true);
      dialog = page.getByRole('dialog', { name: pt.domains.create, exact: true });
      await expect(dialog.getByRole('alert')).toHaveText(pt.errors.domainNameExists);
      await expect(dialog.locator('#domain-name')).toHaveValue('Authored new domain');
      await expect(dialog.locator('#domain-description')).toHaveValue('Unsubmitted description');
      await expect(dialog.getByRole('button', { name: 'Usar ícone código', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(dialog.getByRole('button', { name: 'Usar cor rosa', exact: true })).toHaveAttribute('aria-pressed', 'true');
      state.handlers['POST /api/v1/domain'] = call => ({ status: 200, json: { ...domain, id: 2, ...call.body } });
      await dialog.getByRole('button', { name: pt.domains.create, exact: true }).click();
      assert.deepEqual(state.calls.filter(c => c.method === 'POST').at(-1).body, { name: 'Authored new domain', description: 'Unsubmitted description', iconKey: 'code', colorKey: 'rose' });
      await expect(page.getByText('Domínio «Authored new domain» criado com sucesso.')).toBeVisible();
      await page.getByRole('button', { name: 'Eliminar domínio Authored domain', exact: true }).click();
      state.handlers['DELETE /api/v1/domain/1'] = () => failure('DOMAIN_HAS_ASSOCIATED_MODELS');
      dialog = page.getByRole('dialog');
      await dialog.getByRole('button', { name: pt.common.actions.delete, exact: true }).click();
      await expect(dialog.getByRole('alert')).toHaveText(pt.errors.domainHasModels);
      state.handlers['DELETE /api/v1/domain/1'] = () => ({ status: 404, json: { errorCode: 'DOMAIN_NOT_FOUND', message: 'Domain not found with id: 1' } });
      await dialog.getByRole('button', { name: pt.common.actions.delete, exact: true }).click();
      await expect(dialog.getByRole('alert')).toHaveText(pt.errors.domainNotFound);
      await dialog.getByRole('button', { name: pt.common.actions.cancel, exact: true }).click();
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await ctx.close();
      console.log('PASS domain create validation/code remedies, retained inputs/icon/color, canonical payloads, authored content, deletion conflict and mobile layout');
    }
    {
      const { ctx, page, state } = await fixture('pt-PT');
      state.handlers['GET /api/v1/maturity-model'] = () => ({ status: 502, body: 'Bad gateway' });
      await goto(page, '/maturity-models');
      await expect(page.getByRole('heading', { name: pt.models.catalogLoadTitle })).toBeVisible();
      await switchTo(page, state, 'en');
      await expect(page.getByRole('heading', { name: en.models.catalogLoadTitle })).toBeVisible();
      delete state.handlers['GET /api/v1/maturity-model'];
      await page.getByRole('button', { name: en.common.actions.retry, exact: true }).click();
      await expect(page.getByText('Authored model', { exact: true })).toBeVisible();
      state.handlers['GET /api/v1/assessments/visible'] = () => failure('REQUEST_REJECTED');
      await goto(page, '/dashboard');
      await expect(page.getByText(en.errors.dashboardLoadFailed, { exact: true })).toBeVisible();
      await switchTo(page, state, 'pt-PT');
      await expect(page.getByText(pt.errors.dashboardLoadFailed, { exact: true })).toBeVisible();
      await ctx.close();
      console.log('PASS model catalog retry and retained dashboard failure translate without refetching');
    }
    {
      const { ctx, page, state } = await fixture();
      await goto(page, '/dashboard?submitted=pending&assessmentId=42&keep=1');
      await expect(page.getByRole('heading', { name: en.dashboard.resultsPending })).toBeVisible();
      await expect(page).toHaveURL(base + '/dashboard?keep=1');
      await switchTo(page, state, 'pt-PT', true);
      await expect(page.getByRole('heading', { name: pt.dashboard.resultsPending })).toBeVisible();
      await page.getByRole('button', { name: pt.dashboard.stay, exact: true }).click();
      await ctx.close();
      console.log('PASS submission notice translation and query cleanup retain deployment base path and unrelated query');
    }
    for (const locale of ['en', 'pt-PT']) {
      const messages = locale === 'en' ? en : pt;
      const { ctx, page } = await fixture(locale, { assessments: [], models: [], domains: [], campaigns: [], invitations: [], user: { ...user, role: 'USER', organizationAdministrator: false } });
      await goto(page, '/dashboard');
      await expect(page.getByRole('heading', { name: messages.dashboard.empty })).toBeVisible();
      await goto(page, '/maturity-models');
      await expect(page.getByRole('heading', { name: messages.models.noActiveModels })).toBeVisible();
      await expect(page.getByRole('button', { name: messages.models.create, exact: true })).toHaveCount(0);
      await goto(page, '/domains');
      await expect(page.getByRole('heading', { name: messages.domains.empty })).toBeVisible();
      await expect(page.getByRole('button', { name: messages.domains.create, exact: true })).toHaveCount(0);
      await ctx.close();
    }
    console.log('PASS English/Portuguese empty discovery states and member permissions');
    assert.deepEqual(errors, [], 'No page, hydration or catalog errors');
  } catch (error) { console.error("Observed browser errors:", errors); throw error; } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
