// L06/L07: real locale actions and assessment components with intercepted API fixtures.
// LANGUAGE_CHECK_SLICE=L07A, L07B or L12A runs only that focused checkpoint.
// Does not create accounts or change backend data.
const assert = require('node:assert/strict');
const playwrightModule = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium } = require(playwrightModule);
const { expect } = require(`${playwrightModule}/test`);
const en = require('../messages/en.json'), pt = require('../messages/pt-PT.json');
const XLSX = require('xlsx');
const base = process.env.LANGUAGE_SETTINGS_BASE_URL || 'http://127.0.0.1:3112/filipevm';
const user = { id: 1, name: 'Authored respondent', email: 'respondent@example.test', role: 'USER', approvalStatus: 'APPROVED', organizationId: 1, organizationName: 'Authored organization', organizationAccess: 'ACTIVE', organizationAdministrator: true, helpBalloonsEnabled: false, completedHelpTours: {}, dismissedHelpTourPrompts: {} };
const questions = [
  { id: 31, code: 'Q1', text: 'Authored boolean question', type: 'boolean', allowNotApplicable: true },
  { id: 32, code: 'Q2', text: 'Authored scale question', type: 'likert', scalePointCount: 3, scaleMinLabel: 'Authored minimum', scaleMaxLabel: 'Authored maximum', scaleHighPointIsMaximum: true },
  { id: 33, code: 'Q3', text: 'Authored choice question', type: 'multiple_choice', choices: [{ id: 'a', label: 'Authored first option', score: 0.5 }, { id: 'b', label: 'Authored second option', score: 1 }] },
  { id: 34, code: 'Q4', text: 'Authored selection question', type: 'multiple_selection', choices: [{ id: 'a', label: 'Authored selection option', score: 1 }] },
  { id: 35, code: 'Q5', text: 'Authored numeric question', type: 'numeric', rangeMin: 0, rangeMax: 10 },
  { id: 36, code: 'Q6', text: 'Authored percentage question', type: 'percentage', rangeMin: 0, rangeMax: 100 },
  { id: 37, code: 'Q7', text: 'Authored written question', type: 'open_answer' },
].map(question => ({ required: false, weight: 1, help: 'Authored guidance', ...question }));
const profileConfig = { version: 1, rootQuestionId: 'context', questions: [{ id: 'context', text: 'Authored profiling question', options: [{ id: 'yes', label: 'Authored profiling option', destination: { type: 'profile', id: 'target' } }, { id: 'none', label: 'Authored no-profile option', destination: { type: 'none' } }] }], profiles: [{ id: 'target', name: 'Authored target profile', description: 'Authored profile description', expectedLevel: 2, requirements: [] }] };
const model = { id: 7, baseModelId: 7, version: 1, name: 'Authored model', description: 'Authored model description', isActive: true, autoEvaluated: true, domainId: 1, domainName: 'Authored domain', dimensionCount: 1, moduleCount: 1, totalQuestions: questions.length, createdAt: '2026-12-01T10:00:00', levels: [{ number: 1, name: 'Authored initial' }, { number: 2, name: 'Authored final' }], targetProfiles: profileConfig, dimensions: [{ id: 'D1', name: 'Authored dimension', modules: [{ id: 11, code: 'M1', name: 'Authored module', practices: [{ id: 21, code: 'P1', name: 'Authored practice', questions, requiresEvidence: false }] }] }] };
const draft = { id: 42, maturityModelId: 7, maturityModelVersion: 1, name: 'Authored assessment', status: 'DRAFT', userId: 1, referenceDate: '2026-12-02', createdAt: '2026-12-01T10:00:00', updatedAt: '2026-12-02T10:00:00', evidence: [], questionEvaluations: {}, dimensionResults: [], profiling: { complete: false, answers: {}, profileId: null, profileName: null }, assessedOrganizationId: 1, assessedOrganizationName: 'Authored organization', metadataRevision: 4, permissions: { canManage: true, canSubmit: true, canEditResponses: true, canDelete: true, assignedModuleIds: [11] } };
const completed = { ...draft, status: 'COMPLETED', isCompleted: true, overallAverage: 1.5, overallMaturityLevel: 'Authored final', scoreState: 'computed', dimensionResults: [{ dimensionId: 'D1', dimensionName: 'Authored dimension', averageScore: 1.5, maturityLevel: 'Authored final', totalQuestions: 7 }], questionEvaluations: { D1_M1_21_31: { questionId: 31, responseKey: 'D1_M1_21_31', response: true, initialScore: 1, validationStatus: 'ACCEPTED', reviewerNote: 'Authored reviewer note' } }, targetProfileComparison: { profileName: 'Authored target profile', status: 'NOT_MET', reason: null, requirements: [{ name: 'Authored dimension', elementType: 'dimension', status: 'NOT_MET', reason: null, target: 0.875, actual: 0.635 }] } };
const log = { id: 1, assessmentId: 42, actorName: 'Authored colleague', actorRole: 'RESPONDENT', action: 'ANSWER_CHANGED', targetType: 'QUESTION', targetId: 31, targetLabel: 'Authored boolean question', beforeValue: { response: false }, afterValue: { response: true, justification: 'Authored justification' }, occurredAt: '2026-12-01T00:30:00' };

(async () => {
  const browser = await chromium.launch({ headless: true });
  const browserErrors = [];
  async function fixture(assessment = draft, overrides = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'America/New_York' });
    await ctx.addCookies([{ name: 'maturity_locale', value: 'en', domain: new URL(base).hostname, path: new URL(base).pathname }]);
    await ctx.addInitScript(() => { localStorage.setItem('auth_token', 'fixture-access'); localStorage.setItem('refresh_token', 'fixture-refresh'); });
    const page = await ctx.newPage(); page.setDefaultTimeout(15000);
    page.on('pageerror', e => browserErrors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && /hydration|MISSING_MESSAGE|INVALID_MESSAGE|ENVIRONMENT_FALLBACK|did not match/i.test(m.text())) browserErrors.push(m.text()); });
    const state = { assessment, calls: [], handlers: {}, ...overrides };
    await page.route('**/api/v1/**', async route => {
      const req = route.request(), path = new URL(req.url()).pathname, method = req.method();
      const call = { method, path, body: req.postData() }; state.calls.push(call);
      if (state.handlers[`${method} ${path}`]) return route.fulfill(await state.handlers[`${method} ${path}`](call));
      let data = [];
      if (path.endsWith('/user/me')) data = state.user || user;
      else if (path.endsWith('/maturity-model/7')) data = state.model || model;
      else if (path.endsWith('/maturity-model')) data = [model];
      else if (path.endsWith('/domain')) data = [{ id: 1, name: 'Authored domain' }];
      else if (path.endsWith('/drafts')) data = [state.assessment];
      else if (path.endsWith('/assessments/pending')) data = state.pending || [];
      else if (path.endsWith('/assessments/42')) data = state.assessment;
      else if (path.endsWith('/assessments/drafts/42')) data = state.assessment;
      else if (path.endsWith('/logs')) data = { entries: [log], hasMore: false };
      else if (path.endsWith('/collaboration')) data = { assignments: [{ moduleId: 11, people: [user] }], eligiblePeople: [user], invitations: [], practices: [] };
      else if (path.endsWith('/auth/organizations')) data = [{ id: 2, name: 'Authored partner' }];
      else if (path.endsWith('/shared-details')) data = state.assessment;
      else if (path.endsWith('/practices/21/lease')) data = { practiceId: 21, token: 'retained-token', revision: 3, expiresAt: new Date(Date.now() + 3600000).toISOString() };
      else if (path.endsWith('/practices/21')) data = { assessment: state.assessment, lease: { practiceId: 21, token: 'retained-token', revision: 4, expiresAt: new Date(Date.now() + 3600000).toISOString() } };
      else if (path.includes('/campaign-response/3')) data = { assessment: state.assessment };
      await route.fulfill({ status: 200, json: data });
    });
    return { ctx, page, state };
  }
  async function switchTo(page, locale, nested = false) {
    const current = await page.locator('html').getAttribute('lang'); if (current === locale) return;
    const before = current === 'pt-PT' ? pt : en;
    const url = page.url(); await page.evaluate(() => { window.l06Marker = 'retained'; });
    const topTrigger = page.getByRole('button', { name: before.navigation.openUserMenu, exact: true, includeHidden: nested });
    const trigger = await topTrigger.count() ? topTrigger : page.getByRole('button', { name: /Authored respondent/, includeHidden: nested }).first();
    if (nested) await trigger.evaluate(el => el.click()); else await trigger.click();
    const settings = page.getByRole('button', { name: before.settings.title, exact: true, includeHidden: nested });
    if (nested) await settings.evaluate(el => el.click()); else await settings.click();
    const dialog = page.getByRole('dialog', { name: before.settings.title, exact: true, includeHidden: nested });
    await dialog.getByRole('combobox').selectOption(locale);
    const save = dialog.getByRole('button', { name: before.common.actions.save, exact: true, includeHidden: nested });
    if (nested) await save.evaluate(el => el.click()); else await save.click();
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    const after = locale === 'pt-PT' ? pt : en;
    if (nested) await page.getByRole('dialog', { name: after.settings.title, exact: true, includeHidden: true }).getByRole('button', { name: after.common.closeModal, includeHidden: true }).evaluate(el => el.click());
    else await page.keyboard.press('Escape');
    assert.equal(page.url(), url); assert.equal(await page.evaluate(() => window.l06Marker), 'retained');
  }
  try {
    if (process.env.LANGUAGE_CHECK_SLICE === 'L12A') {
      const workspace = await fixture(draft, { model: { ...model, name: 'Authored model with a long title and an unbroken identifier ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' } });
      const { page, state } = workspace;
      state.handlers['PUT /api/v1/assessments/drafts/42'] = () => ({ status: 400, json: { errorCode: 'REQUEST_REJECTED', message: 'Private diagnostic' } });
      await page.goto(base + '/assessment/D1/M1/P1?draftId=42');
      await page.getByPlaceholder(en.assessment.textPlaceholder, { exact: true }).fill('Unsaved authored answer');
      const header = page.locator('header').first();
      await expect(header.getByRole('alert')).toContainText(en.assessment.changesUnsaved);
      for (const locale of ['en', 'pt-PT', 'en']) {
        const messages = locale === 'en' ? en : pt;
        const calls = state.calls.length;
        await switchTo(page, locale);
        assert.equal(state.calls.length, calls, 'Changing language retains the failed save without API repeats');
        await expect(page.getByPlaceholder(messages.assessment.textPlaceholder, { exact: true })).toHaveValue('Unsaved authored answer');
        await expect(header.getByRole('heading', { level: 1 })).toHaveText(state.model.name);
        await expect(header.getByRole('alert')).toContainText(messages.assessment.changesUnsaved);
        const retry = header.getByRole('button', { name: messages.assessment.retry, exact: true });
        for (const width of [360, 390, 768, 1024, 1280]) {
          await page.setViewportSize({ width, height: 900 });
          const layout = await header.evaluate((el, menuLabel) => {
            const rect = node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
            const menu = [...el.querySelectorAll('button')].find(button => button.getAttribute('aria-label') === menuLabel);
            return { title: rect(el.querySelector('h1')), subtitle: rect(el.querySelector('h1 + p')), alert: rect(el.querySelector('[role=alert]')), menu: rect(menu), height: el.getBoundingClientRect().height, overflow: document.documentElement.scrollWidth > innerWidth };
          }, messages.navigation.openUserMenu);
          assert.equal(layout.overflow, false, `${locale} workspace fits ${width}px`);
          for (const box of [layout.title, layout.subtitle, layout.alert, layout.menu]) {
            assert.ok(box.width > 0 && box.x >= 0 && box.right <= width, `${locale} header content stays visible at ${width}px`);
          }
          const overlaps = (a, b) => a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y;
          for (const text of [layout.title, layout.subtitle]) {
            assert.equal(overlaps(text, layout.alert) || overlaps(text, layout.menu), false, `${locale} header text and controls do not overlap at ${width}px`);
          }
          assert.ok(layout.height < 500, `${locale} practice keeps usable vertical space at ${width}px: ${JSON.stringify(layout)}`);
          await expect(retry).toBeInViewport();
          await expect(header.getByRole('button', { name: messages.navigation.openUserMenu, exact: true })).toBeInViewport();
          if (width === 390) await page.screenshot({ path: `/tmp/l12a-workspace-${locale}.png`, fullPage: true });
        }
        await page.setViewportSize({ width: 390, height: 900 });
        const writes = state.calls.filter(call => call.method === 'PUT').length;
        await retry.click();
        await expect.poll(() => state.calls.filter(call => call.method === 'PUT').length).toBe(writes + 1);
        await expect(header.getByRole('alert')).toContainText(messages.assessment.changesUnsaved);
        await expect(page.getByPlaceholder(messages.assessment.textPlaceholder, { exact: true })).toHaveValue('Unsaved authored answer');
      }
      await workspace.ctx.close();
      assert.deepEqual(browserErrors, []);
      console.log('PASS L12A EN/PT workspace title/subtitle, save error/retry and account controls at 360/390/768/1024/1280px; retained answers and failed save without locale API repeats; normal retry interaction');
      return;
    }
    if (process.env.LANGUAGE_CHECK_SLICE === 'L07B') {
      const evaluator = { ...user, role: 'CURATOR' };
      const pending = { ...completed, isCompleted: false, status: 'PENDING_REVIEW', evaluatorInsight: '',
        questionEvaluations: Object.fromEntries(questions.map((q, i) => [`D1_M1_21_${q.id}`, { questionId: q.id, response: [true, 2, 'choice:0', [], 3, 50, 'Authored written response'][i], initialScore: 0.5,
          validationStatus: 'ACCEPTED', manualScore: i === 6 ? 2 : undefined, reviewerNote: '' }])) };
      const review = await fixture(pending, { user: evaluator });
      const { page, state } = review;
      let rejectSave = true;
      state.handlers['PUT /api/v1/assessments/42/evaluation/reviews'] = () => rejectSave
        ? { status: 400, json: { errorCode: 'REQUEST_REJECTED', message: 'Private diagnostic' } } : { status: 200, json: {} };
      await page.goto(base + '/assessment?draftId=42&mode=evaluation&tab=evaluation');
      await expect(page.getByRole('heading', { name: en.evaluation.panelTitle, exact: true })).toBeVisible();
      await expect(page.getByText('1.5 / 2', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: /All questions/ }).click();
      await page.getByRole('searchbox', { name: en.evaluation.searchQuestions, exact: true }).fill('Authored boolean');
      await page.getByLabel(en.evaluation.finalRemarks, { exact: true }).fill('Unsaved authored final remarks');
      await expect(page.getByRole('alert').filter({ hasText: en.errors.evaluationSave }).first()).toBeVisible();
      const callsBeforeLocale = state.calls.length;
      await switchTo(page, 'pt-PT');
      await expect(page.getByLabel(pt.evaluation.finalRemarks, { exact: true })).toHaveValue('Unsaved authored final remarks');
      await expect(page.getByRole('searchbox', { name: pt.evaluation.searchQuestions, exact: true })).toHaveValue('Authored boolean');
      await expect(page.getByRole('button', { name: /Todas as perguntas/ })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('alert').filter({ hasText: pt.errors.evaluationSave }).first()).toBeVisible();
      await expect(page.getByText('1,5 / 2', { exact: true })).toBeVisible();
      assert.equal(state.calls.length, callsBeforeLocale);
      await page.getByRole('button').filter({ hasText: 'Authored boolean question' }).click();
      const boolean = page.locator('#evaluation-question-D1_M1_21_31');
      await boolean.getByRole('button', { name: pt.evaluation.adjust, exact: true }).click();
      await boolean.getByLabel(pt.evaluation.manualResult, { exact: true }).selectOption('0');
      await boolean.getByLabel(pt.evaluation.reviewerNote, { exact: true }).fill('Unsaved authored reviewer note');
      await expect(page.getByRole('alert').filter({ hasText: pt.errors.evaluationSave }).first()).toBeVisible();
      await expect.poll(() => state.calls.filter(c => c.method === 'PUT').length).toBeGreaterThan(1);
      await page.setViewportSize({ width: 390, height: 900 });
      await boolean.getByLabel(pt.evaluation.reviewerNote, { exact: true }).scrollIntoViewIfNeeded();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Portuguese question layout');
      await page.screenshot({ path: '/tmp/l07b-question-pt-mobile.png', fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
      const beforeQuestionLocale = state.calls.length;
      await switchTo(page, 'en');
      await expect(boolean.getByLabel(en.evaluation.manualResult, { exact: true })).toHaveValue('0');
      await expect(boolean.getByLabel(en.evaluation.reviewerNote, { exact: true })).toHaveValue('Unsaved authored reviewer note');
      await expect(boolean.getByRole('button', { name: en.evaluation.adjust, exact: true })).toHaveAttribute('aria-pressed', 'true');
      assert.equal(state.calls.length, beforeQuestionLocale);
      for (const width of [1440, 1280, 390]) {
        await page.setViewportSize({ width, height: 900 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `question layout ${width}`);
      }
      await page.screenshot({ path: '/tmp/l07b-question-mobile.png', fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.getByRole('button', { name: en.evaluation.summary, exact: true }).click();
      await page.getByLabel(en.evaluation.importReport, { exact: true }).setInputFiles({ name: 'wrong.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ assessmentId: 99, summary: 'Wrong assessment' })) });
      await expect(page.getByRole('alert').filter({ hasText: 'assessmentId 99' }).first()).toBeVisible();
      const beforeImportLocale = state.calls.length;
      await switchTo(page, 'pt-PT');
      await expect(page.getByRole('alert').filter({ hasText: 'não corresponde a esta avaliação (42)' }).first()).toBeVisible();
      assert.equal(state.calls.length, beforeImportLocale);
      const report = { assessmentId: 42, summary: 'Authored imported summary', warnings: [{ severity: 'high', message: 'Authored imported warning' }], nextSteps: ['Authored imported next step'] };
      await page.getByLabel(pt.evaluation.importReport, { exact: true }).setInputFiles({ name: 'report.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(report)) });
      await expect(page.getByRole('heading', { name: pt.evaluation.agentSummary, exact: true })).toBeVisible();
      await expect(page.getByText('Authored imported summary', { exact: true })).toBeVisible();
      await expect(page.getByText(pt.evaluation.severityHigh, { exact: true })).toBeVisible();
      await expect(page.getByLabel(pt.evaluation.finalRemarks, { exact: true })).toHaveValue('Unsaved authored final remarks');
      async function exportedContext(label) {
        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: label, exact: true }).click();
        const download = await downloadPromise;
        return JSON.parse(require('node:fs').readFileSync(await download.path(), 'utf8'));
      }
      const ptExport = await exportedContext(pt.evaluation.exportJson);
      await switchTo(page, 'en');
      const enExport = await exportedContext(en.evaluation.exportJson);
      delete ptExport.exportedAt; delete enExport.exportedAt;
      assert.deepEqual(ptExport, enExport);
      assert.equal(enExport.evaluatorTask.expectedImportSchema.summary, 'Short assessment summary.');
      assert.equal(enExport.assessment.status, 'PENDING_REVIEW');
      let releaseAgent;
      const agentGate = new Promise(resolve => { releaseAgent = resolve; });
      state.handlers['POST /api/v1/assessments/42/agent-evaluation/draft'] = async () => { await agentGate; return { status: 200, json: { assessmentId: 42, summary: 'Generated summary unchanged', warnings: [], questionEvaluations: {}, nextSteps: [] } }; };
      await page.getByRole('button', { name: en.evaluation.agentRun, exact: true }).click();
      await expect(page.getByRole('button', { name: en.evaluation.agentRunning, exact: true })).toBeDisabled();
      const beforeAgentLocale = state.calls.length;
      await switchTo(page, 'pt-PT');
      await expect(page.getByRole('button', { name: pt.evaluation.agentRunning, exact: true })).toBeDisabled();
      assert.equal(state.calls.length, beforeAgentLocale);
      releaseAgent();
      await expect(page.getByText(pt.evaluation.agentApplied, { exact: true })).toBeVisible();
      await expect(page.getByText('Generated summary unchanged', { exact: true })).toBeVisible();
      await expect(page.getByLabel(pt.evaluation.finalRemarks, { exact: true })).toHaveValue('Unsaved authored final remarks');
      for (const width of [1440, 1280, 390]) {
        await page.setViewportSize({ width, height: 900 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `summary layout ${width}`);
      }
      await page.screenshot({ path: '/tmp/l07b-summary-mobile.png', fullPage: true });
      rejectSave = false;
      await page.getByRole('button', { name: pt.evaluation.finish, exact: true }).click();
      await expect(page).toHaveURL(/\/evaluate$/);
      const saves = state.calls.filter(c => /evaluation\/reviews$/.test(c.path));
      const lastSave = JSON.parse(saves.at(-1).body);
      assert.deepEqual(lastSave.questionEvaluations.D1_M1_21_31, { questionId: 31, validationStatus: 'ADJUSTED', manualScore: 0, reviewerNote: 'Unsaved authored reviewer note' });
      assert.equal(lastSave.evaluatorInsight, 'Unsaved authored final remarks');
      assert.deepEqual(JSON.parse(state.calls.find(c => /evaluation\/finish$/.test(c.path)).body), { evaluatorInsight: 'Unsaved authored final remarks' });
      await review.ctx.close();
      console.log('PASS L07B bilingual review filters, unsaved notes/scores/status, retained errors and in-flight agent state; canonical completion; locale-independent JSON export; 1440/1280/390 layouts');

      const returned = await fixture({ ...pending, questionEvaluations: { ...pending.questionEvaluations, D1_M1_21_31: { ...pending.questionEvaluations.D1_M1_21_31, validationStatus: 'FLAGGED', reviewerNote: 'Authored correction request' } } }, { user: evaluator });
      await returned.page.goto(base + '/assessment?draftId=42&mode=evaluation&tab=evaluation');
      for (const locale of ['en', 'pt-PT']) {
        await switchTo(returned.page, locale);
        const messages = locale === 'en' ? en : pt;
        let confirmationMessage;
        returned.page.once('dialog', async dialog => { confirmationMessage = dialog.message(); await dialog.dismiss(); });
        await returned.page.getByRole('button', { name: messages.evaluation.requestChanges, exact: true }).click();
        assert.equal(confirmationMessage, messages.evaluation.sendBackConfirmation.match(/one \{([^}]+)\}/)[1].replace('#', '1'));
        assert.equal(returned.state.calls.filter(c => /evaluation\/send-back$/.test(c.path)).length, 0);
      }
      returned.page.once('dialog', dialog => dialog.accept());
      await returned.page.getByRole('button', { name: pt.evaluation.requestChanges, exact: true }).click();
      await expect(returned.page).toHaveURL(/\/evaluate$/);
      assert.deepEqual(JSON.parse(returned.state.calls.find(c => /evaluation\/send-back$/.test(c.path)).body), { evaluatorInsight: '' });
      await returned.ctx.close();
      const readOnly = await fixture(completed, { user: evaluator });
      await readOnly.page.goto(base + '/assessment?draftId=42&mode=evaluation&tab=evaluation');
      await switchTo(readOnly.page, 'pt-PT');
      await expect(readOnly.page.getByText(pt.evaluation.readOnlyStatus.replace('{status}', pt.common.status.completed), { exact: true })).toBeVisible();
      await expect(readOnly.page.getByRole('button', { name: pt.evaluation.finish, exact: true })).toHaveCount(0);
      await expect(readOnly.page.getByRole('button', { name: pt.evaluation.agentRun, exact: true })).toHaveCount(0);
      assert.equal(readOnly.state.calls.filter(c => c.method !== 'GET').length, 0);
      await readOnly.ctx.close();

      // The evaluator's responses are read-only; the existing respondent assistant
      // remains the reachable place to verify the shared workspace thread boundary.
      const chat = await fixture();
      chat.state.handlers['POST /api/v1/assistant/chat'] = () => ({ status: 200, json: { answer: 'Generated assistant reply unchanged' } });
      await chat.page.goto(base + '/assessment/D1/M1/P1?draftId=42');
      await chat.page.getByRole('button', { name: en.assistant.askAboutItem }).first().click();
      let assistant = chat.page.getByRole('dialog', { name: en.assistant.itemHelp, exact: true });
      await assistant.getByRole('textbox', { name: en.assistant.message, exact: true }).fill('Authored conversation');
      await assistant.getByRole('button', { name: en.assistant.send, exact: true }).click();
      await expect(assistant.getByText('Generated assistant reply unchanged', { exact: true })).toBeVisible();
      await assistant.getByRole('textbox', { name: en.assistant.message, exact: true }).fill('Unsent assistant draft');
      const beforeThreadLocale = chat.state.calls.length;
      await switchTo(chat.page, 'pt-PT', true);
      assistant = chat.page.getByRole('dialog', { name: pt.assistant.itemHelp, exact: true });
      await expect(assistant.getByRole('textbox', { name: pt.assistant.message, exact: true })).toHaveValue('Unsent assistant draft');
      await expect(assistant.getByText('Generated assistant reply unchanged', { exact: true })).toBeVisible();
      assert.equal(chat.state.calls.length, beforeThreadLocale);
      await assistant.getByRole('button', { name: pt.assistant.send, exact: true }).click();
      await expect(assistant.getByText('Generated assistant reply unchanged', { exact: true })).toHaveCount(2);
      const threads = chat.state.calls.filter(c => c.path.endsWith('/assistant/chat')).map(c => JSON.parse(c.body).threadId);
      assert.equal(new Set(threads).size, 1);
      await chat.ctx.close();
      assert.deepEqual(browserErrors, []);
      console.log('PASS L07B translated send-back confirmation/cancellation and canonical payload, read-only permissions, retained assistant thread/replies/draft; no page/hydration/message errors');
      return;
    }
    if (process.env.LANGUAGE_CHECK_SLICE === 'L07A') {
      const pending = { ...draft, status: 'PENDING_REVIEW', userEmail: user.email, overallAverage: 1.5, overallMaturityLevel: 'Authored final', updatedAt: '2026-12-02T00:30:00Z',
        questionEvaluations: Object.fromEntries(questions.map((q, i) => [`D1_M1_21_${q.id}`, { questionId: q.id, response: [true, 2, 'a', [], 3, 50, 'Authored written response'][i], initialScore: 0.5,
          validationStatus: i === 0 ? 'ACCEPTED' : i === 1 ? 'FLAGGED' : null, reviewerNote: i === 1 ? 'Authored reviewer note' : '' }])) };
      const fallback = { ...pending, id: 44, name: 'Fallback assessment', maturityModelId: null, maturityModelVersion: null, userEmail: null, overallAverage: null, overallMaturityLevel: null, scoreState: 'withheld' };
      const evaluator = { ...user, role: 'CURATOR' };
      const queue = await fixture(pending, { user: evaluator, pending: [pending, { ...pending, id: 43, name: 'Other assessment', domainName: 'Other domain' }, fallback] });
      await queue.page.goto(base + '/evaluate?keep=queue');
      await expect(queue.page.getByRole('heading', { name: en.evaluation.queueTitle, exact: true })).toBeVisible();
      await expect(queue.page.getByText('1.5 / 5', { exact: true }).first()).toBeVisible();
      await queue.page.getByRole('searchbox', { name: en.evaluation.searchLabel }).fill('Fallback');
      await queue.page.getByRole('combobox', { name: en.common.filterDomain }).selectOption({ label: en.dashboard.generalDomain });
      await queue.page.getByRole('button', { name: en.dashboard.assessment, exact: true }).click();
      await expect(queue.page.getByRole('row')).toHaveCount(2);
      const filterValue = await queue.page.getByRole('combobox', { name: en.common.filterDomain }).inputValue();
      const queueCalls = queue.state.calls.length;
      await switchTo(queue.page, 'pt-PT');
      await expect(queue.page.getByRole('searchbox', { name: pt.evaluation.searchLabel })).toHaveValue('Fallback');
      await expect(queue.page.getByRole('combobox', { name: pt.common.filterDomain })).toHaveValue(filterValue);
      await expect(queue.page.getByRole('columnheader', { name: pt.dashboard.assessment, exact: true })).toHaveAttribute('aria-sort', 'ascending');
      await expect(queue.page.getByRole('row')).toHaveCount(2);
      await expect(queue.page.getByText(pt.evaluation.unknownSubmitter, { exact: true })).toBeVisible();
      await expect(queue.page.getByText(pt.assessment.withheld, { exact: true })).toBeVisible();
      assert.equal(queue.state.calls.length, queueCalls);
      await queue.page.getByRole('searchbox', { name: pt.evaluation.searchLabel }).fill('No matches');
      await expect(queue.page.getByRole('heading', { name: pt.dashboard.noMatches })).toBeVisible();
      await switchTo(queue.page, 'en');
      await expect(queue.page.getByRole('heading', { name: en.dashboard.noMatches })).toBeVisible();
      await queue.page.getByRole('searchbox', { name: en.evaluation.searchLabel }).fill('Fallback');
      queue.state.handlers['DELETE /api/v1/assessments/44'] = () => ({ status: 400, json: { errorCode: 'REQUEST_REJECTED', message: 'Private diagnostic' } });
      await queue.page.getByRole('button', { name: 'Delete assessment 44', exact: true }).click();
      let deletion = queue.page.getByRole('dialog', { name: en.evaluation.deleteTitle, exact: true });
      await deletion.getByRole('button', { name: en.common.actions.delete, exact: true }).click();
      await expect(deletion.getByRole('alert')).toHaveText(en.errors.evaluationQueueDelete);
      const deleteCalls = queue.state.calls.length;
      await switchTo(queue.page, 'pt-PT', true);
      deletion = queue.page.getByRole('dialog', { name: pt.evaluation.deleteTitle, exact: true });
      await expect(deletion.getByRole('alert')).toHaveText(pt.errors.evaluationQueueDelete);
      assert.equal(queue.state.calls.length, deleteCalls);
      await deletion.getByRole('button', { name: pt.common.actions.cancel, exact: true }).click();
      await expect(queue.page.getByRole('searchbox', { name: pt.evaluation.searchLabel })).toHaveValue('Fallback');
      await queue.page.getByRole('button', { name: pt.common.actions.clearFilters, exact: true }).click();
      await expect(queue.page.getByText('1,5 / 5', { exact: true }).first()).toBeVisible();
      await expect(queue.page.getByText(pt.common.status.pendingReview, { exact: true })).toHaveCount(3);
      const dateTitle = new Intl.DateTimeFormat('pt-PT', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(pending.updatedAt));
      await expect(queue.page.locator('td[title]').first()).toHaveAttribute('title', dateTitle);
      await queue.page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await queue.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await queue.page.screenshot({ path: '/tmp/l07a-queue-mobile.png', fullPage: true });
      await queue.page.setViewportSize({ width: 1440, height: 1000 });
      await queue.page.getByRole('row').filter({ hasText: 'Authored assessment' }).getByRole('button', { name: pt.assessment.review, exact: true }).click();
      await expect(queue.page).toHaveURL(/assessment\?draftId=42&mode=evaluation&tab=evaluation/);
      await queue.page.getByRole('tab', { name: pt.assessment.overview, exact: true }).click();
      await expect(queue.page).toHaveURL(/assessment\?draftId=42&mode=evaluation&tab=overview/);
      await expect(queue.page.getByRole('heading', { name: pt.assessment.dimensions, exact: true })).toBeVisible();
      await expect(queue.page.getByRole('progressbar', { name: pt.evaluation.overallProgress, exact: true })).toHaveAttribute('aria-valuenow', '2');
      const overviewCalls = queue.state.calls.length;
      await switchTo(queue.page, 'en');
      await expect(queue.page.getByRole('heading', { name: en.assessment.dimensions, exact: true })).toBeVisible();
      await expect(queue.page.getByRole('button', { name: 'Review Authored dimension', exact: true })).toBeVisible();
      assert.equal(queue.state.calls.length, overviewCalls);
      await queue.page.getByRole('button', { name: 'Review Authored dimension', exact: true }).click();
      await expect(queue.page).toHaveURL(/assessment\/D1\/M1\/P1\?.*draftId=42.*mode=evaluation.*#evaluation-question-D1_M1_21_32/);
      const questionCalls = queue.state.calls.length;
      await switchTo(queue.page, 'pt-PT');
      await expect(queue.page.getByRole('navigation', { name: pt.evaluation.navigation })).toBeVisible();
      await expect(queue.page.getByRole('progressbar', { name: pt.evaluation.navigationProgress, exact: true })).toHaveAttribute('aria-valuetext', '2 de 7 revistas, 1 sinalizada');
      assert.equal(queue.state.calls.length, questionCalls);
      await queue.page.getByRole('button', { name: pt.evaluation.nextReview, exact: true }).click();
      await expect(queue.page).toHaveURL(/#evaluation-question-D1_M1_21_33$/);
      await queue.page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await queue.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await queue.page.getByRole('navigation', { name: pt.evaluation.navigation }).screenshot({ path: '/tmp/l07a-navigation-mobile.png' });
      await queue.page.setViewportSize({ width: 1440, height: 1000 });
      await queue.page.getByRole('button', { name: pt.evaluation.summary, exact: true }).click();
      await expect(queue.page).toHaveURL(/assessment\?draftId=42&mode=evaluation&tab=evaluation/);
      await queue.page.getByRole('tab', { name: pt.assessment.overview, exact: true }).click();
      await expect(queue.page).toHaveURL(/assessment\?draftId=42&mode=evaluation&tab=overview/);
      await queue.page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await queue.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await queue.page.screenshot({ path: '/tmp/l07a-overview-mobile.png', fullPage: true });
      assert.equal(queue.state.calls.filter(call => call.method !== 'GET').length, 1);
      await queue.ctx.close();
      console.log('PASS L07A both-language queue/open/overview/question/next/summary journey; stable filters/sort/fallback identity, localized score/date/status/a11y and delete error; no locale refetch or writes; narrow layouts');

      const failure = await fixture(pending, { user: evaluator, pending: [] });
      let rejectQueue = true;
      failure.state.handlers['GET /api/v1/assessments/pending'] = async () => { await new Promise(resolve => setTimeout(resolve, 750)); return rejectQueue ? { status: 403, json: { errorCode: 'INSUFFICIENT_PERMISSIONS', message: 'Private diagnostic' } } : { status: 200, json: [] }; };
      await failure.page.goto(base + '/evaluate');
      await expect(failure.page.getByLabel(en.evaluation.loading, { exact: true })).toBeVisible();
      await expect(failure.page.getByText(en.errors.insufficientPermissions, { exact: true })).toBeVisible();
      const failureCalls = failure.state.calls.length;
      await switchTo(failure.page, 'pt-PT');
      await expect(failure.page.getByText(pt.errors.insufficientPermissions, { exact: true })).toBeVisible();
      assert.equal(failure.state.calls.length, failureCalls);
      rejectQueue = false;
      await failure.page.getByRole('button', { name: pt.common.actions.retry, exact: true }).click();
      await expect(failure.page.getByLabel(pt.evaluation.loading, { exact: true })).toBeVisible();
      await expect(failure.page.getByRole('heading', { name: pt.evaluation.emptyTitle, exact: true })).toBeVisible();
      await switchTo(failure.page, 'en');
      await expect(failure.page.getByRole('heading', { name: en.evaluation.emptyTitle, exact: true })).toBeVisible();
      await failure.ctx.close();

      const legacy = await fixture(pending, { user: evaluator });
      await legacy.page.goto(base + '/evaluate/42');
      await expect(legacy.page).toHaveURL(/assessment\?draftId=42&mode=evaluation&tab=evaluation/);
      await expect(legacy.page.getByRole('tab', { name: en.assessment.evaluation, exact: true })).toBeVisible();
      await legacy.ctx.close();
      const respondent = await fixture(pending);
      await respondent.page.goto(base + '/assessment?draftId=42&mode=evaluation&tab=evaluation');
      await expect(respondent.page.getByRole('tab', { name: en.assessment.overview, exact: true })).toBeVisible();
      await respondent.page.goto(base + '/assessment/D1/M1/P1?draftId=42&mode=evaluation&tab=evaluation');
      await expect(respondent.page.getByText('Authored boolean question', { exact: true })).toBeVisible();
      await expect(respondent.page.getByRole('navigation', { name: en.evaluation.navigation })).toHaveCount(0);
      await switchTo(respondent.page, 'pt-PT');
      await expect(respondent.page.getByRole('navigation', { name: pt.evaluation.navigation })).toHaveCount(0);
      assert.equal(respondent.state.calls.filter(call => call.method !== 'GET').length, 0);
      await respondent.ctx.close();
      assert.deepEqual(browserErrors, []);
      console.log('PASS L07A loading/permission error/retry/empty states, legacy redirect and respondent permissions; no page/hydration/message errors');
      return;
    }
    const { ctx, page, state } = await fixture();
    await page.goto(base + '/assessment/setup?keep=setup');
    const search = page.getByRole('searchbox', { name: en.assessment.searchLabel });
    await search.fill('Authored');
    await switchTo(page, 'pt-PT');
    await expect(page.getByRole('searchbox', { name: pt.assessment.searchLabel })).toHaveValue('Authored');
    await expect(page.getByRole('heading', { name: pt.assessment.chooseModel })).toBeVisible();
    await page.goto(base + '/assessment/D1/M1/P1?draftId=42&keep=questions');
    await expect(page.getByText('Authored boolean question', { exact: true })).toBeVisible();
    await expect(page.getByText(pt.assessment.instructionBoolean, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: pt.evidence.addFile, exact: true }).click();
    const evidence = page.locator('dialog');
    await evidence.locator('input[type=file]').setInputFiles({ name: 'Authored.exe', mimeType: 'application/x-msdownload', buffer: Buffer.from('Selected file identity') });
    await evidence.locator('input[type=date]').fill('2020-08-15');
    await evidence.getByRole('button', { name: pt.evidence.add, exact: true }).click();
    await expect(evidence.getByRole('alert')).toHaveText('Tipo de ficheiro não permitido: Authored.exe');
    const before = state.calls.filter(c => c.method !== 'GET').length;
    await switchTo(page, 'en', true);
    await expect(evidence.getByRole('alert')).toHaveText('File type not allowed: Authored.exe');
    assert.equal(await evidence.locator('input[type=file]').evaluate(el => el.files[0].name), 'Authored.exe');
    assert.equal(state.calls.filter(c => c.method !== 'GET').length, before);
    await evidence.getByRole('button', { name: en.evidence.cancel, exact: true }).click();
    await page.goto(base + '/assessment?draftId=42&keep=profile');
    await page.getByRole('button', { name: en.assessment.setupProfile, exact: true }).click();
    await page.getByLabel('Authored profiling option', { exact: true }).check();
    await switchTo(page, 'pt-PT', true);
    await expect(page.getByRole('dialog', { name: pt.assessment.findProfile }).getByRole('heading', { name: pt.assessment.findProfile })).toBeVisible();
    await expect(page.getByLabel('Authored profiling option', { exact: true })).toBeChecked();
    await expect(page.getByText('Authored target profile', { exact: true }).last()).toBeVisible();
    await page.getByRole('button', { name: pt.assessment.skipNow, exact: true }).click();
    await page.getByRole('tab', { name: pt.assessment.logs, exact: true }).click();
    await page.locator('details > summary').first().click();
    await expect(page.getByText('Authored colleague alterou a resposta a “Authored boolean question”.')).toBeVisible();
    await expect(page.getByText(/Sim\s+Justificação: Authored justification/)).toBeVisible();
    const logCalls = state.calls.filter(c => c.path.endsWith('/logs')).length;
    await switchTo(page, 'en');
    await expect(page.getByText('Authored colleague changed the answer to “Authored boolean question”.')).toBeVisible();
    assert.equal(state.calls.filter(c => c.path.endsWith('/logs')).length, logCalls);
    assert.equal(await page.locator('details').first().evaluate(el => el.open), true);
    await page.getByRole('tab', { name: en.assessment.overview, exact: true }).click();
    await page.getByRole('button', { name: en.assessment.dashboardTour, exact: true }).click();
    const tour = page.locator('[role=dialog][aria-roledescription]');
    await tour.getByRole('button', { name: en.common.actions.next, exact: true }).click();
    await expect(tour.getByRole('heading', { name: en.assessment.tourProgressTitle })).toBeVisible();
    await switchTo(page, 'pt-PT', true);
    await expect(page.getByRole('dialog', { name: pt.assessment.tourProgressTitle }).getByRole('heading', { name: pt.assessment.tourProgressTitle })).toBeVisible();
    await ctx.close();
    console.log('PASS active assessment tour retains its step and translates its copy');
    console.log('PASS setup filters, question instructions, selected evidence file/error, profiling answers and expanded activity survive both language directions without writes or log refetch');

    const result = await fixture({ ...completed, targetProfileComparison: {
      ...completed.targetProfileComparison, requirements: [...completed.targetProfileComparison.requirements,
        { name: 'Authored module', elementType: 'module', status: 'MET', reason: null, target: 0.6, actual: 0.7 },
      ],
    }, questionEvaluations: {
      ...completed.questionEvaluations,
      D1_M1_21_32: { questionId: 32, responseKey: 'D1_M1_21_32', response: 2, initialScore: 0.5, manualScore: 1, validationStatus: 'ADJUSTED', reviewerNote: 'Authored adjusted note' },
      D1_M1_21_33: { questionId: 33, responseKey: 'D1_M1_21_33', response: 'choice:0', initialScore: 0.5, validationStatus: 'FLAGGED', reviewerNote: 'Authored flagged note' },
      D1_M1_21_34: { questionId: 34, responseKey: 'D1_M1_21_34', response: [], initialScore: 0, validationStatus: null, reviewerNote: 'Authored unclassified note' },
    } });
    const checkNoteStatuses = async messages => {
      for (const [note, key] of [['Authored reviewer note', 'accepted'], ['Authored adjusted note', 'adjusted'], ['Authored flagged note', 'changesRequested'], ['Authored unclassified note', 'reviewed']]) {
        const article = result.page.locator('article').filter({ hasText: note });
        await expect(article.getByText(messages.assessment[key], { exact: true })).toBeVisible();
      }
    };
    await result.page.goto(base + '/assessment?draftId=42&tab=results');
    await expect(result.page.getByText(en.assessment.finalEvaluation, { exact: true })).toBeVisible();
    await checkNoteStatuses(en);
    const downloadResults = async label => {
      const [download] = await Promise.all([result.page.waitForEvent('download'), result.page.getByRole('button', { name: label, exact: true }).click()]);
      const workbook = XLSX.readFile(await download.path());
      return workbook.SheetNames.map(name => ({ name, rows: XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, raw: true }) }));
    };
    const englishReport = await downloadResults(en.assessment.exportXlsx);
    const englishTargets = result.page.getByRole('region', { name: en.assessment.profileComparison });
    await englishTargets.locator('summary').click();
    await expect(englishTargets.getByText(en.assessment.dimension, { exact: true })).toBeVisible();
    await expect(englishTargets.getByText(en.assessment.module, { exact: true })).toBeVisible();
    await switchTo(result.page, 'pt-PT');
    await expect(result.page.getByText('1,5 / 2', { exact: true }).first()).toBeVisible();
    await expect(result.page.getByRole('button', { name: pt.assessment.exportPdf })).toBeVisible();
    const targets = result.page.getByRole('region', { name: pt.assessment.profileComparison });
    await expect(targets.getByText(pt.assessment.dimension, { exact: true })).toBeVisible();
    await expect(targets.getByText(pt.assessment.module, { exact: true })).toBeVisible();
    await expect(targets.getByText(/63,5/).first()).toBeVisible();
    await expect(result.page.getByText('Authored reviewer note', { exact: true })).toBeVisible();
    await checkNoteStatuses(pt);
    assert.deepEqual(await downloadResults(pt.assessment.exportXlsx), englishReport);
    await result.page.setViewportSize({ width: 390, height: 844 });
    // Responsive charts finish their ResizeObserver update after the viewport changes.
    await expect.poll(() => result.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await result.page.screenshot({ path: '/tmp/l12a-results-pt-mobile.png', fullPage: true });
    await result.ctx.close();
    console.log('PASS result scores, profile percentages, chart controls and authored notes in Portuguese; XLSX sheets unchanged; mobile results fit the viewport');

    const team = await fixture({ ...draft, shared: true });
    await team.page.goto(base + '/assessment?draftId=42&tab=team');
    await team.page.getByRole('button', { name: en.assessment.editDetails, exact: true }).click();
    const details = team.page.getByRole('dialog', { name: en.assessment.assessmentDetails });
    await details.getByLabel(en.assessment.name, { exact: true }).fill('Unsaved authored name');
    team.state.handlers['PUT /api/v1/assessments/42/shared-details'] = () => ({ status: 409, json: { errorCode: 'ASSESSMENT_DETAILS_STALE', message: 'Private diagnostic' } });
    await details.getByRole('button', { name: en.assessment.saveDetails, exact: true }).click();
    await expect(details.getByRole('alert')).toHaveText(en.errors.sharedDetailsStale);
    const detailWrites = team.state.calls.filter(c => c.method === 'PUT').length;
    await switchTo(team.page, 'pt-PT', true);
    const translatedDetails = team.page.getByRole('dialog', { name: pt.assessment.assessmentDetails });
    await expect(translatedDetails.getByLabel(pt.assessment.name, { exact: true })).toHaveValue('Unsaved authored name');
    await expect(translatedDetails.getByRole('alert')).toHaveText(pt.errors.sharedDetailsStale);
    assert.equal(team.state.calls.filter(c => c.method === 'PUT').length, detailWrites);
    await translatedDetails.getByRole('button', { name: pt.assessment.cancel, exact: true }).click();
    await team.ctx.close();
    console.log('PASS shared team details retain unsaved input and stale-revision remedy across a language switch without another write');
    const campaign = await fixture({ ...draft, campaignId: 3, campaignParticipantId: 12, campaignName: 'Authored campaign', campaignEndsAt: '2026-12-06T00:30:00Z' });
    await campaign.page.goto(base + '/assessment/D1/M1/P1?draftId=42&campaignId=3&assignmentId=12');
    await expect(campaign.page.getByText('Authored boolean question', { exact: true })).toBeVisible();
    await switchTo(campaign.page, 'pt-PT');
    await expect(campaign.page.getByText(/Prazo/)).toBeVisible();
    await expect(campaign.page.getByText(pt.assessment.instructionBoolean, { exact: true })).toBeVisible();
    assert.match(campaign.page.url(), /draftId=42&campaignId=3&assignmentId=12/);
    await campaign.ctx.close();
    console.log('PASS campaign deadline and question controls translate while campaign and assignment identity remain in the URL');
    const submission = await fixture();
    await submission.page.goto(base + '/assessment?draftId=42');
    await switchTo(submission.page, 'pt-PT');
    await submission.page.getByRole('button', { name: pt.assessment.reviewAssessment, exact: true }).click();
    await expect(submission.page.getByRole('heading', { name: pt.assessment.reviewYourAssessment })).toBeVisible();
    let confirmations = [];
    submission.page.on('dialog', async dialog => { confirmations.push(dialog.message()); await dialog.dismiss(); });
    await submission.page.getByRole('button', { name: pt.assessment.submitAssessment, exact: true }).click();
    assert.deepEqual(confirmations, [pt.assessment.confirmWithoutProfile]);
    assert.equal(submission.state.calls.filter(call => call.path.endsWith('/submit')).length, 0);
    submission.page.removeAllListeners('dialog');
    submission.page.on('dialog', dialog => dialog.accept());
    submission.state.handlers['POST /api/v1/assessments/drafts/42/submit'] = () => ({ status: 400, json: { errorCode: 'REQUIRED_QUESTIONS_UNANSWERED', message: 'Private diagnostic' } });
    await submission.page.getByRole('button', { name: pt.assessment.submitAssessment, exact: true }).click();
    await expect(submission.page.getByText(pt.errors.assessmentRequiredAnswers, { exact: true })).toBeVisible();
    const submissionCount = submission.state.calls.filter(call => call.path.endsWith('/submit')).length;
    await switchTo(submission.page, 'en');
    await expect(submission.page.getByText(en.errors.assessmentRequiredAnswers, { exact: true })).toBeVisible();
    assert.equal(submission.state.calls.filter(call => call.path.endsWith('/submit')).length, submissionCount);
    await submission.ctx.close();
    const sharedSubmission = await fixture({ ...draft, shared: true });
    await sharedSubmission.page.goto(base + '/assessment?draftId=42&tab=team');
    await switchTo(sharedSubmission.page, 'pt-PT');
    confirmations = [];
    sharedSubmission.page.on('dialog', async dialog => { confirmations.push(dialog.message()); await dialog.accept(); });
    sharedSubmission.state.handlers['POST /api/v1/assessments/42/shared-submit'] = () => ({ status: 200, json: { ...completed, shared: true } });
    await sharedSubmission.page.getByRole('button', { name: pt.assessment.submitTeam, exact: true }).click();
    await expect(sharedSubmission.page.getByRole('dialog', { name: pt.dashboard.resultsReady, exact: true })).toBeVisible();
    await expect(sharedSubmission.page).toHaveURL(base + '/dashboard');
    assert.deepEqual(confirmations, [pt.assessment.confirmWithoutProfile, pt.assessment.submitTeamConfirm]);
    const submitCall = sharedSubmission.state.calls.find(call => call.path.endsWith('/shared-submit'));
    assert.deepEqual(JSON.parse(submitCall.body), { acknowledgeActiveEditors: false, acknowledgeMissingProfile: true });
    await sharedSubmission.ctx.close();
    console.log('PASS translated respondent/team submission confirmations, cancelled submission, retained server validation and canonical shared-submit payload');
    assert.deepEqual(browserErrors, []);
    console.log('PASS no page, hydration or missing-message errors');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
