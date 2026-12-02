// L06: real locale actions and assessment components with intercepted API fixtures.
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
      if (path.endsWith('/user/me')) data = user;
      else if (path.endsWith('/maturity-model/7')) data = model;
      else if (path.endsWith('/maturity-model')) data = [model];
      else if (path.endsWith('/domain')) data = [{ id: 1, name: 'Authored domain' }];
      else if (path.endsWith('/drafts')) data = [state.assessment];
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

    const result = await fixture(completed);
    await result.page.goto(base + '/assessment?draftId=42&tab=results');
    await expect(result.page.getByText(en.assessment.finalEvaluation, { exact: true })).toBeVisible();
    const downloadResults = async label => {
      const [download] = await Promise.all([result.page.waitForEvent('download'), result.page.getByRole('button', { name: label, exact: true }).click()]);
      const workbook = XLSX.readFile(await download.path());
      return workbook.SheetNames.map(name => ({ name, rows: XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, raw: true }) }));
    };
    const englishReport = await downloadResults(en.assessment.exportXlsx);
    await switchTo(result.page, 'pt-PT');
    await expect(result.page.getByText('1,5 / 2', { exact: true }).first()).toBeVisible();
    await expect(result.page.getByRole('button', { name: pt.assessment.exportPdf })).toBeVisible();
    const targets = result.page.getByRole('region', { name: pt.assessment.profileComparison });
    await targets.locator('summary').click();
    await expect(targets.getByText(/63,5/).first()).toBeVisible();
    await expect(result.page.getByText('Authored reviewer note', { exact: true })).toBeVisible();
    assert.deepEqual(await downloadResults(pt.assessment.exportXlsx), englishReport);
    await result.page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await result.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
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
    await expect(sharedSubmission.page).toHaveURL(/dashboard\?submitted=completed&assessmentId=42/);
    assert.deepEqual(confirmations, [pt.assessment.confirmWithoutProfile, pt.assessment.submitTeamConfirm]);
    const submitCall = sharedSubmission.state.calls.find(call => call.path.endsWith('/shared-submit'));
    assert.deepEqual(JSON.parse(submitCall.body), { acknowledgeActiveEditors: false, acknowledgeMissingProfile: true });
    await sharedSubmission.ctx.close();
    console.log('PASS translated respondent/team submission confirmations, cancelled submission, retained server validation and canonical shared-submit payload');
    assert.deepEqual(browserErrors, []);
    console.log('PASS no page, hydration or missing-message errors');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
