// L09B shares the discovery fixtures and real locale action. No backend data is created.
const XLSX = require('xlsx');
module.exports = async function checkCampaignResults({ fixture, switchTo, goto, en, pt, expect, assert, model }) {
  const day = 86400000, now = Date.now();
  const createdAt = new Date(now - 14 * day).toISOString();
  const endsAt = new Date(now + 14 * day).toISOString();
  const date = (value, locale) => new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }).format(new Date(value));
  const profile = { id: 'target', name: 'Authored target', description: 'Authored description', expectedLevel: 2, requirements: [{ elementType: 'dimension', dimensionCode: 'D1', moduleCode: null, minimumScore: 0.625 }] };
  const stages = ['COMPLETED', 'PENDING_REVIEW', 'CHANGES_REQUESTED', 'DRAFT', null, 'DECLINED'];
  const participants = [8, 4, 3, 4, 3, 2].flatMap((count, stage) => Array.from({ length: count }, (_, index) => {
    const id = stage * 10 + index + 1;
    return { id, organizationId: id, organizationName: `Authored team ${id}`, invitationStatus: stage === 5 ? 'DECLINED' : stage === 4 ? 'PENDING' : 'ACCEPTED',
      assessmentId: stage < 4 ? id + 100 : null, assessmentStatus: stage < 4 ? stages[stage] : null,
      createdAt, lastActivityAt: createdAt, submittedAt: stage < 3 ? new Date(now - (10 - index) * day).toISOString() : null };
  }));
  const detail = { id: 7, name: 'Authored campaign', mode: 'SHARED_ORGANIZATION', maturityModelId: 8, maturityModelName: model.name, maturityModelVersion: 2, endsAt, createdAt, updatedAt: createdAt, participants, targetProfile: profile, profileRevision: 4, profileLocked: false };
  const resultRows = participants.slice(0, 8).map((participant, index) => ({ participantId: participant.id, assessmentId: participant.assessmentId, organizationName: participant.organizationName,
    overallMaturityLevel: index < 7 ? model.levels[index % 2].name : null, overallScore: index < 5 ? 1.5 : null, scoreState: index < 5 ? 'available' : index < 7 ? 'withheld' : 'unavailable',
    evaluatedAt: '2026-12-03T00:30:00+02:00', targetStatus: index < 2 ? 'MET' : index < 5 ? 'NOT_MET' : 'UNAVAILABLE',
    dimensions: [{ dimensionId: 'D1', score: index < 5 ? 1.5 : null, targetStatus: index < 5 ? 'NOT_MET' : 'UNAVAILABLE' }] }));
  const results = { campaignId: 7, participantCount: 24, requestedAssignmentCount: 24, participatingOrganizationCount: 19, invitedPeopleCount: 24, activeCollaboratorCount: 30,
    submittedAssessmentCount: 15, returnedAssessmentCount: 3, completedAssessmentCount: 8, includedResultCount: 5, withheldResultCount: 2, unavailableResultCount: 1,
    completionRate: 8 / 24, submittedParticipantCount: 15, evaluatedParticipantCount: 8, overallAverage: 1.5, participants: resultRows,
    dimensions: [
      { dimensionId: 'D2', dimensionName: 'Authored strength', averageScore: 1.8, averageNormalizedScore: 0.8, minScore: 1.6, maxScore: 2, minNormalizedScore: 0.6, maxNormalizedScore: 1, targetNormalizedScore: 0.5, responseCount: 5 },
      { dimensionId: 'D1', dimensionName: 'Authored weakness', averageScore: 1.5, averageNormalizedScore: 0.25, minScore: 1, maxScore: 2, minNormalizedScore: 0, maxNormalizedScore: 1, targetNormalizedScore: 0.5, responseCount: 5 },
      { dimensionId: 'D3', dimensionName: 'Authored withheld dimension', averageScore: null, averageNormalizedScore: null, responseCount: 0, withheldResultCount: 2 },
      { dimensionId: 'D4', dimensionName: 'Authored unavailable dimension', averageScore: null, averageNormalizedScore: null, responseCount: 0, withheldResultCount: 0 },
    ], maturityLevels: [{ maturityLevel: model.levels[0].name, participantCount: 3, percentage: 37.5 }, { maturityLevel: model.levels[1].name, participantCount: 5, percentage: 62.5 }] };
  async function setup(overrides = {}, resultOverrides = {}) {
    const f = await fixture();
    await f.page.addInitScript(value => { Date.now = () => value; }, now);
    f.state.detail = structuredClone({ ...detail, ...overrides });
    f.state.results = structuredClone({ ...results, ...resultOverrides });
    f.state.handlers['GET /api/v1/campaigns/7'] = () => ({ status: 200, json: f.state.detail });
    f.state.handlers['GET /api/v1/campaigns/7/results'] = () => ({ status: 200, json: f.state.results });
    return f;
  }
  async function narrow(page, name) {
    await page.setViewportSize({ width: 360, height: 900 });
    await page.screenshot({ path: `/tmp/l09b-${name}.png`, fullPage: true, animations: 'disabled' });
    const layout = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth, overflow: [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).filter(el => !el.closest('table')).map(el => ({ tag: el.tagName, class: el.className, right: el.getBoundingClientRect().right, position: getComputedStyle(el).position, overflow: getComputedStyle(el.parentElement).overflow, parent: el.parentElement.className })) }));
    assert.equal(layout.scroll <= layout.width, true, `${name}: page must fit at 360px: ${JSON.stringify(layout)}`);
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  const main = await setup(), { page, state } = main;
  await goto(page, '/campaigns/7');
  await expect(page.getByRole('heading', { name: 'Where the 24 organizations are' })).toBeVisible();
  const chart = page.getByRole('group', { name: en.campaigns.stageGroupedSummary, exact: true });
  await expect(chart.getByRole('button', { name: 'Completed, 8 of 24, 33%', exact: true })).toBeVisible();
  const stageShares = await chart.getByRole('button').evaluateAll(nodes => nodes.map(node => node.style.flexGrow));
  const pace = page.locator('#campaign-pace').locator('..');
  await expect(pace.getByRole('img')).toHaveAttribute('aria-label', /15 of 24 submitted; about 24 expected/);
  const path = await pace.locator('path').getAttribute('d');
  const titles = await pace.locator('title').allTextContents();
  assert.match(titles[0], /: 1 submitted$/);
  await expect(page.locator('#campaign-early-results').locator('..').locator('..')).toContainText('1.5');
  await expect(page.getByRole('button', { name: 'See the 4', exact: true })).toBeVisible();
  await narrow(page, 'overview-en');
  await switchTo(page, state, 'pt-PT');
  await expect(page.getByRole('heading', { name: 'Em que fase estão 24 organizações' })).toBeVisible();
  const ptChart = page.getByRole('group', { name: pt.campaigns.stageGroupedSummary, exact: true });
  await expect(ptChart.getByRole('button', { name: 'Concluída, 8 de 24, 33%', exact: true })).toBeVisible();
  assert.deepEqual(await ptChart.getByRole('button').evaluateAll(nodes => nodes.map(node => node.style.flexGrow)), stageShares);
  assert.equal(await pace.locator('path').getAttribute('d'), path, 'Locale changes preserve cumulative submission geometry');
  await expect(pace.getByRole('img')).toHaveAttribute('aria-label', /15 de 24 submetidas; cerca de 24 previstas/);
  await expect(pace.locator('text').filter({ hasText: /^Prazo,/ })).toHaveText(`Prazo, ${date(endsAt, 'pt-PT')}`);
  assert.match((await pace.locator('title').allTextContents())[0], /: 1 submetida$/);
  await expect(page.locator('#campaign-early-results').locator('..').locator('..')).toContainText('1,5');
  await narrow(page, 'overview-pt');
  await ptChart.getByRole('button', { name: 'Concluída, 8 de 24, 33%', exact: true }).click();
  await expect(page.getByRole('tab', { name: /Participantes/ })).toHaveAttribute('aria-selected', 'true');
  await switchTo(page, state, 'en');
  await expect(page.getByRole('button', { name: /Completed/, exact: false }).first()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('tab', { name: en.campaigns.results, exact: false }).click();
  await expect(page.getByRole('region', { name: en.campaigns.resultsSummary })).toContainText('1.5');
  await expect(page.getByRole('note')).toContainText('7 more are waiting for review');
  const dimensions = page.locator('#campaign-dimensions').locator('..');
  const tooltip = dimensions.getByRole('img', { name: 'Authored weakness: 1.5 of 2, lowest 1.0, highest 2.0, target 50%', exact: true });
  await expect(tooltip).toHaveAttribute('title', 'Authored weakness: 1.5 of 2, lowest 1.0, highest 2.0, target 50%');
  const geometry = await dimensions.locator('[style]').evaluateAll(nodes => nodes.map(node => node.getAttribute('style')));
  const order = await dimensions.locator('li > span:first-child').allTextContents();
  assert.deepEqual(order, ['Authored weakness', 'Authored strength', 'Authored unavailable dimension', 'Authored withheld dimension']);
  await expect(page.getByRole('cell', { name: date('2026-12-03T00:30:00+02:00', 'en'), exact: true }).first()).toBeVisible();
  await narrow(page, 'results-en');
  // Fail the browser download to exercise the existing display-time export error.
  await page.evaluate(() => { window.savedObjectURL = URL.createObjectURL; URL.createObjectURL = () => { throw new Error('Fixture download failure'); }; });
  await page.getByRole('button', { name: en.campaigns.resultsExport, exact: true }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText(en.errors.campaignExport);
  await switchTo(page, state, 'pt-PT');
  await expect(page.locator('main').getByRole('alert')).toContainText(pt.errors.campaignExport);
  await expect(page.getByRole('tab', { name: pt.campaigns.results, exact: false })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('region', { name: pt.campaigns.resultsSummary })).toContainText('1,5');
  await expect(dimensions.getByRole('img', { name: 'Authored weakness: 1,5 de 2, mínima 1,0, máxima 2,0, objetivo 50%', exact: true })).toHaveAttribute('title', 'Authored weakness: 1,5 de 2, mínima 1,0, máxima 2,0, objetivo 50%');
  assert.deepEqual(await dimensions.locator('[style]').evaluateAll(nodes => nodes.map(node => node.getAttribute('style'))), geometry);
  assert.deepEqual(await dimensions.locator('li > span:first-child').allTextContents(), order);
  await expect(page.getByRole('cell', { name: pt.campaigns.resultsWithheld, exact: true }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: date('2026-12-03T00:30:00+02:00', 'pt-PT'), exact: true }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: '1,5 abaixo do objetivo', exact: true }).first()).toBeVisible();
  await narrow(page, 'results-pt');
  await page.evaluate(() => { URL.createObjectURL = window.savedObjectURL; });
  async function workbook(label) {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: label, exact: true }).click();
    const download = await pending;
    assert.equal(download.suggestedFilename(), 'authored-campaign-campaign-results.xlsx');
    return XLSX.readFile(await download.path());
  }
  const ptBook = await workbook(pt.campaigns.resultsExport);
  await switchTo(page, state, 'en');
  const enBook = await workbook(en.campaigns.resultsExport);
  assert.deepEqual(ptBook.Sheets, enBook.Sheets, 'Workbook schemas, English labels, authored text and numeric data do not change with UI locale');
  assert.deepEqual(enBook.SheetNames, ['Summary', 'Requested assignments', 'Assignments', 'Dimensions', 'Maturity levels']);
  assert.equal(enBook.Sheets.Summary.A1.v, 'Campaign aggregate results');
  assert.equal(enBook.Sheets['Maturity levels'].C2.v, 0.375);
  // Existing custom profile controls retain canonical fractions and unsaved content.
  await page.getByRole('tab', { name: en.campaigns.settings, exact: true }).click();
  await page.getByLabel(en.campaigns.profileName).fill('Unsaved authored profile');
  await page.getByRole('spinbutton', { name: 'Authored dimension minimum percentage' }).fill('62.75');
  await page.getByLabel(en.campaigns.expectedLevel).selectOption('1');
  await switchTo(page, state, 'pt-PT');
  await expect(page.getByLabel(pt.campaigns.profileName)).toHaveValue('Unsaved authored profile');
  await expect(page.getByRole('spinbutton', { name: 'Percentagem mínima de Authored dimension' })).toHaveValue('62.75');
  await expect(page.getByLabel(pt.campaigns.expectedLevel)).toHaveValue('1');
  state.handlers['PUT /api/v1/campaigns/7/profile'] = call => { state.profilePayload = call.body; return { status: 409, json: { errorCode: 'CAMPAIGN_PROFILE_STALE' } }; };
  await page.getByRole('button', { name: pt.campaigns.saveProfile, exact: true }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText(pt.errors.campaignProfileStale);
  assert.equal(state.profilePayload.selection.customProfile.requirements[0].minimumScore, 0.6275);
  assert.equal(state.profilePayload.selection.customProfile.expectedLevel, 1);
  await main.ctx.close();

  // Few requests use individual blocks and attention rows; ended work and empty results have separate copy.
  const small = await setup({ mode: 'INDIVIDUAL', targetProfile: null, participants: [participants[0], participants.find(p => p.assessmentStatus === 'DRAFT'), participants.find(p => p.invitationStatus === 'PENDING')] }, { dimensions: results.dimensions.map(dimension => ({ ...dimension, targetNormalizedScore: null })) });
  await goto(small.page, '/campaigns/7');
  await expect(small.page.getByRole('group', { name: en.campaigns.stageIndividualSummary })).toBeVisible();
  await switchTo(small.page, small.state, 'pt-PT');
  await expect(small.page.getByRole('group', { name: pt.campaigns.stageIndividualSummary })).toBeVisible();
  await expect(small.page.getByRole('button', { name: pt.campaigns.copyInvitation, exact: true })).toBeVisible();
  await narrow(small.page, 'individual-pt');
  await small.page.getByRole('tab', { name: pt.campaigns.results, exact: false }).click();
  await expect(small.page.getByRole('heading', { name: pt.campaigns.resultsDimensionsWeakest })).toBeVisible();
  await expect(small.page.getByText(pt.campaigns.resultsNoTargets, { exact: true })).toBeVisible();
  await expect(small.page.getByRole('heading', { name: pt.campaigns.resultsByPerson })).toBeVisible();
  await switchTo(small.page, small.state, 'en');
  await expect(small.page.getByRole('heading', { name: en.campaigns.resultsDimensionsWeakest })).toBeVisible();
  await expect(small.page.getByText(en.campaigns.resultsNoTargets, { exact: true })).toBeVisible();
  await small.ctx.close();
  const ended = await setup({ mode: 'INDIVIDUAL', endsAt: '2026-12-01T00:30:00+02:00' });
  await goto(ended.page, '/campaigns/7');
  await expect(ended.page.getByRole('heading', { name: `The campaign ended on ${date(ended.state.detail.endsAt, 'en')}` })).toBeVisible();
  await switchTo(ended.page, ended.state, 'pt-PT');
  await expect(ended.page.getByRole('heading', { name: `A campanha terminou em ${date(ended.state.detail.endsAt, 'pt-PT')}` })).toBeVisible();
  await expect(ended.page.getByRole('button', { name: /^Nunca iniciada/ }).first()).toBeVisible();
  await narrow(ended.page, 'ended-pt');
  await ended.ctx.close();
  const empty = await setup({ participants: [], targetProfile: null }, { evaluatedParticipantCount: 0, submittedAssessmentCount: 1, includedResultCount: 0 });
  await goto(empty.page, '/campaigns/7');
  await expect(empty.page.getByText(en.campaigns.overviewEmptyShared, { exact: true })).toBeVisible();
  await empty.page.getByRole('tab', { name: en.campaigns.results, exact: true }).click();
  await expect(empty.page.getByRole('heading', { name: en.campaigns.resultsEmpty })).toBeVisible();
  await switchTo(empty.page, empty.state, 'pt-PT');
  await expect(empty.page.getByRole('heading', { name: pt.campaigns.resultsEmpty })).toBeVisible();
  await expect(empty.page.getByText(/Há 1 avaliação a aguardar revisão/)).toBeVisible();
  await empty.ctx.close();
  console.log('PASS L09B EN/PT overview/results, chart/SVG summaries and tooltips, stable geometry/order/selection, browser-local dates, scores/fractions, retained profile drafts, export error and unchanged workbooks, 360px layouts');
};
