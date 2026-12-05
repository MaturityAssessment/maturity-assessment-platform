// L10C: use the existing isolated API harness and real locale Server Action.
module.exports = async ({ fixture, switchTo, goto, en, pt, expect, assert }) => {
  const flow = await fixture();
  const { page, state } = flow;
  const key = 'maturity-model-editor:v1:1:new';
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  async function draft() { await page.waitForTimeout(650); return (await read()).document; }
  const step = (messages, number, name) => page.getByRole('tab', { name: new RegExp(`^${number} ${messages.editor[name]}`) });
  async function unchanged(locale) {
    const before = await draft();
    await switchTo(page, state, locale);
    assert.deepEqual(await draft(), before, 'Locale changes retain the entire draft, identities and workbook source metadata');
  }
  async function narrow(name) {
    await page.setViewportSize({ width: 360, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name);
    await page.screenshot({ path: `/tmp/l10c-${name}.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  await goto(page, '/maturity-models/new');
  await expect(page.getByRole('button', { name: en.navigation.openUserMenu, exact: true })).toContainText('J');
  await page.getByRole('button', { name: new RegExp(en.editor.manual) }).click();
  await page.locator('#model-name').fill('Authored review model');
  await page.locator('#model-description').fill('Authored description');
  await page.locator('#model-domain').selectOption('1');
  await step(en, 5, 'reviewStep').click();
  const unnamedQuestionIssue = messages => messages.editor.questionTextRequiredUnnamed.replace('{number}', '1');
  await expect(page.getByRole('button', { name: unnamedQuestionIssue(en), exact: true })).toBeVisible();
  await unchanged('pt-PT');
  await page.getByRole('button', { name: unnamedQuestionIssue(pt), exact: true }).click();
  await page.locator('input[id^="practice-"][id$="-name"]').fill('Authored validation practice');
  await step(pt, 5, 'reviewStep').click();
  const namedQuestionIssue = messages => messages.editor.questionTextRequired.replace('{number}', '1').replace('{practice}', 'Authored validation practice');
  await expect(page.getByRole('button', { name: namedQuestionIssue(pt), exact: true })).toBeVisible();
  await unchanged('en');
  await expect(page.getByRole('button', { name: namedQuestionIssue(en), exact: true })).toBeVisible();
  await step(en, 4, 'profilesStep').click();
  await page.getByRole('button', { name: en.editor.addTargetProfiles, exact: true }).click();
  await expect(page.getByLabel(en.editor.profileName, { exact: true })).toHaveValue('New profile');
  await expect(page.getByLabel(en.editor.questionText, { exact: true })).toHaveValue('Does this profile describe your organization?');
  await page.getByLabel(en.editor.profileName, { exact: true }).fill('Authored first profile');
  await page.getByRole('button', { name: en.editor.addMinimum, exact: true }).click();
  await page.getByLabel(en.editor.minimumPercent, { exact: true }).fill('37.5');
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await page.getByRole('button', { name: en.editor.addProfile, exact: true }).click();
  await expect(page.getByText(en.editor.profileNameInvalid, { exact: true })).toBeVisible();
  await unchanged('pt-PT');
  await expect(page.getByText(pt.editor.profileNameInvalid, { exact: true })).toBeVisible();
  await expect(page.getByLabel(pt.editor.profileName, { exact: true })).toHaveValue('');
  await expect(page.getByRole('radio', { name: 'Yes', exact: true })).toBeChecked();
  await page.getByLabel(pt.editor.profileName, { exact: true }).fill('Authored second profile');
  await unchanged('en');
  await expect(page.getByLabel(en.editor.profileName, { exact: true })).toHaveValue('Authored second profile');
  await page.getByRole('button', { name: 'Authored first profile', exact: true }).click();
  await expect(page.getByLabel(en.editor.minimumPercent, { exact: true })).toHaveValue('37.5');
  await unchanged('pt-PT');
  await narrow('profiles-pt');
  const beforeImport = await draft();
  assert.equal(beforeImport.targetProfiles.profiles[0].requirements[0].minimumScore, 0.375);
  assert.equal(beforeImport.targetProfiles.questions[0].options[0].label, 'Yes', 'Authored seed answers remain model data');

  // Failed import retains the draft and keeps cell details available in the new locale.
  state.handlers['POST /api/v1/maturity-model/editor/parse-upload'] = () => ({ status: 400, json: { success: false, errorDetails: 'Private diagnostic', issues: [
    { code: 'INVALID_NUMBER', sheet: 'Questions', cell: 'F10', row: 10, field: 'questionWeight', value: 'authored invalid value', message: 'Private diagnostic' },
    { code: 'UNKNOWN_NEW_CODE', sheet: 'Authored extra sheet', row: 4, field: 'authoredField', value: '', message: 'Private diagnostic' },
  ] } });
  page.once('dialog', async dialog => { assert.equal(dialog.message(), pt.editor.importDraftConfirm); await dialog.accept(); });
  await page.locator('input[accept=".xlsx"]').setInputFiles({ name: 'invalid.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from('fixture') });
  await expect(page.getByText(pt.editor.workbookFailedCells, { exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: pt.editor.workbookIssue_INVALID_NUMBER, exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Authored extra sheet, linha 4', exact: true })).toBeVisible();
  assert.deepEqual(await draft(), beforeImport);
  await unchanged('en');
  await expect(page.getByText(en.editor.workbookFailedCells, { exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: en.editor.workbookIssue_INVALID_NUMBER, exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'authored invalid value', exact: false })).toBeVisible();
  assert.equal(await page.getByText('Private diagnostic', { exact: true }).count(), 0);
  await narrow('import-error-en');
  await step(en, 5, 'reviewStep').click();
  await page.getByRole('button', { name: en.editor.expandAllChanges, exact: true }).click();
  await unchanged('pt-PT');
  await expect(page.getByRole('heading', { name: pt.editor.changesPreview, exact: true })).toBeVisible();
  await expect(page.getByText('mínimo 37,5%', { exact: false })).toBeVisible();
  await narrow('review-pt');
  const savedDocument = await draft();
  assert.equal(state.calls.filter(call => call.method !== 'GET').length, 1, 'Only the requested import writes to the fixture API');
  await flow.ctx.close();

  // Version review: disclosure, revert/undo and pending file survive normal locale actions.
  const version = await fixture('en', { handlers: {
    'GET /api/v1/maturity-model/7/editor': () => ({ status: 200, json: savedDocument }),
  } });
  const vp = version.page, vk = 'maturity-model-editor:v1:1:edit:7';
  await goto(vp, '/maturity-models/7/edit');
  await vp.locator('#model-changelog').fill('## Authored unsaved release notes');
  await vp.getByRole('tab', { name: new RegExp(`^4 ${en.editor.profilesStep}`) }).click();
  await vp.getByLabel(en.editor.profileName, { exact: true }).fill('Authored edited profile');
  await vp.getByRole('tab', { name: new RegExp(`^5 ${en.editor.reviewStep}`) }).click();
  await vp.getByRole('button', { name: en.editor.expandAllChanges, exact: true }).click();
  const openCount = await vp.locator('details[open]').count();
  await switchTo(vp, version.state, 'pt-PT');
  assert.equal(await vp.locator('details[open]').count(), openCount, 'Review disclosure IDs remain stable');
  const profileRevert = vp.getByRole('button', { name: 'Reverter Perfis-alvo e árvore de perfis', exact: true });
  await profileRevert.click();
  await expect(vp.getByText(pt.editor.changeReverted, { exact: true })).toBeVisible();
  await switchTo(vp, version.state, 'en');
  await expect(vp.getByText(en.editor.changeReverted, { exact: true })).toBeVisible();
  await vp.getByRole('button', { name: en.editor.undoRevert, exact: true }).click();
  await vp.getByRole('tab', { name: new RegExp(`^4 ${en.editor.profilesStep}`) }).click();
  await expect(vp.getByLabel(en.editor.profileName, { exact: true })).toHaveValue('Authored edited profile');
  await expect.poll(() => vp.evaluate(key => JSON.parse(localStorage.getItem(key))?.document.targetProfiles.profiles[0].name, vk)).toBe('Authored edited profile');
  assert.equal(version.state.calls.filter(call => call.method !== 'GET').length, 0);
  let finishImport;
  const pendingImport = new Promise(resolve => { finishImport = resolve; });
  version.state.handlers['POST /api/v1/maturity-model/editor/parse-upload'] = async () => {
    await pendingImport;
    return { status: 200, json: { success: true, document: savedDocument, warnings: ['Private warning'], warningDetails: [
      { code: 'IGNORED_SHEET', sheet: 'Authored notes sheet', message: 'Private warning' },
    ] } };
  };
  vp.once('dialog', async dialog => { assert.equal(dialog.message(), en.editor.versionImportWarning + '\n\nContinue importing?'); await dialog.accept(); });
  await vp.locator('input[accept=".xlsx"]').setInputFiles({ name: 'pending.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from('fixture') });
  await expect(vp.getByRole('button', { name: en.editor.importing, exact: true })).toBeVisible();
  const whilePending = await vp.evaluate(key => JSON.parse(localStorage.getItem(key)), vk);
  await switchTo(vp, version.state, 'pt-PT');
  await expect(vp.getByRole('button', { name: pt.editor.importing, exact: true })).toBeVisible();
  assert.deepEqual(await vp.evaluate(key => JSON.parse(localStorage.getItem(key)), vk), whilePending);
  finishImport();
  await expect(vp.getByText(pt.editor.workbookLoaded, { exact: false })).toBeVisible();
  await expect(vp.getByText('A folha «Authored notes sheet»', { exact: false })).toBeVisible();
  await switchTo(vp, version.state, 'en');
  await expect(vp.getByText('Sheet “Authored notes sheet”', { exact: false })).toBeVisible();
  assert.equal(await vp.getByText('Private warning', { exact: true }).count(), 0);
  assert.equal(version.state.calls.filter(call => call.method !== 'GET').length, 1);
  await version.ctx.close();
  console.log('PASS L10C EN/PT profile validation, selected profile and preview answers, retained import errors/source values, whole drafts, review disclosures, localized numeric summaries, revert/undo, pending import and coded warnings, no locale refetch and 360px layouts');
};
