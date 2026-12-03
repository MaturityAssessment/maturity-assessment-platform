// L10A: UI and draft contracts against isolated APIs; real language Server Action.
module.exports = async ({ fixture, switchTo, goto, en, pt, expect, assert }) => {
  const flow = await fixture();
  const { page, state } = flow;
  const draftKey = 'maturity-model-editor:v1:1:new';
  const readDraft = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), draftKey);
  async function settledDraft() {
    await expect.poll(async () => (await readDraft())?.document?.name).toBe('Unsaved authored model');
    // Allow the existing 500ms persistence timer to finish after the latest field edit.
    await page.waitForTimeout(650);
    return (await readDraft()).document;
  }
  async function unchangedLocale(locale, nested = false) {
    const before = await settledDraft();
    await switchTo(page, state, locale, nested);
    assert.deepEqual((await settledDraft()), before, 'Locale changes retain the complete draft and client keys');
  }
  async function narrow(name) {
    await page.setViewportSize({ width: 360, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name);
    await page.screenshot({ path: `/tmp/l10a-${name}.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  const step = (messages, number, key) => page.getByRole('tab', { name: new RegExp(`^${number} ${messages.editor[key]}`) });
  await goto(page, '/maturity-models/new');
  await expect(page.getByRole('heading', { name: en.editor.manual, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: en.editor.downloadTemplate })).toHaveAttribute('href', '/filipevm/templates/maturity-model-template.xlsx');
  await expect(page.getByRole('button', { name: en.navigation.openUserMenu, exact: true })).toContainText('J');
  await page.getByRole('button', { name: new RegExp(en.editor.manual) }).click();
  await page.locator('#model-name').fill('Unsaved authored model');
  await page.locator('#model-description').fill('Authored description remains unchanged');
  await page.locator('#model-domain').selectOption('1');
  await page.locator('#model-changelog').fill('## Authored notes\n\n- Retain this draft');
  await page.locator('input[accept^=".md"]').setInputFiles({ name: 'wrong.txt', mimeType: 'text/plain', buffer: Buffer.from('not markdown') });
  await expect(page.getByText(en.editor.markdownRequired, { exact: true })).toBeVisible();
  await unchangedLocale('pt-PT');
  await expect(page.getByText(pt.editor.markdownRequired, { exact: true })).toBeVisible();
  await expect(page.locator('#model-description')).toHaveValue('Authored description remains unchanged');
  await expect(page.locator('#model-changelog')).toHaveValue('## Authored notes\n\n- Retain this draft');
  await narrow('overview-pt');
  await step(pt, 2, 'scaleStep').click();
  await page.locator('#level-0-name').fill('Authored minimum level');
  await page.getByRole('button', { name: pt.editor.addLevel, exact: true }).click();
  await page.locator('#level-5-name').fill('Authored added level');
  const levels = (await settledDraft()).levels;
  assert.equal(levels[1].name, 'Initial', 'Default maturity levels remain model data');
  await unchangedLocale('en');
  await expect(page.locator('#level-5-name')).toHaveValue('Authored added level');
  await step(en, 3, 'structureStep').click();
  await page.locator('input[id^="dimension-"][id$="-name"]').fill('Authored first dimension');
  await page.getByRole('button', { name: en.editor.dimensionAdd, exact: true }).click();
  await page.locator('input[id^="dimension-"][id$="-name"]').fill('Authored second dimension');
  const beforeMove = await settledDraft();
  const secondKey = beforeMove.dimensions[1].clientKey;
  await page.getByRole('button', { name: 'Actions for Authored second dimension', exact: true }).first().click();
  await page.getByRole('menuitem', { name: en.editor.moveUp, exact: true }).click();
  await expect.poll(async () => (await settledDraft()).dimensions[0].clientKey).toBe(secondKey);
  await unchangedLocale('pt-PT');
  await expect(page.locator('input[id^="dimension-"][id$="-name"]')).toHaveValue('Authored second dimension');
  const outline = page.getByRole('navigation', { name: pt.editor.outlineTitle, exact: true });
  await outline.getByRole('button', { name: /Dimensão: Authored first dimension/ }).click();
  await page.getByRole('tab', { name: /^Módulos/ }).click();
  await page.getByRole('button', { name: pt.editor.moduleAdd, exact: true }).click();
  await page.locator('input[id^="module-"][id$="-name"]').fill('Authored extra module');
  await page.getByRole('tab', { name: /^Práticas/ }).click();
  await page.getByRole('button', { name: pt.editor.practiceAdd, exact: true }).click();
  await page.locator('input[id^="practice-"][id$="-name"]').fill('Authored extra practice');
  await page.getByRole('tab', { name: /^Perguntas/ }).click();
  await page.getByRole('button', { name: pt.editor.addQuestion, exact: true }).click();
  let question = page.getByRole('dialog');
  await question.getByRole('textbox', { name: pt.editor.questionText, exact: true }).fill('Unsaved authored question');
  await question.getByLabel(pt.editor.answerType).selectOption('multiple_choice');
  await question.getByLabel('Opção 1', { exact: true }).fill('Authored choice label');
  await question.getByLabel('Pontuação normalizada da opção 1', { exact: true }).fill('0.75');
  await expect(question.getByRole('status')).toContainText('tem opções de resposta inválidas');
  await unchangedLocale('en', true); // State-isolation check while the question makes the header inert.
  question = page.getByRole('dialog');
  await expect(question.getByRole('status')).toContainText('has invalid answer options');
  await expect(question.getByRole('textbox', { name: en.editor.questionText, exact: true })).toHaveValue('Unsaved authored question');
  await expect(question.getByLabel('Option 1 normalized score', { exact: true })).toHaveValue('0.75');
  await question.getByRole('button', { name: en.editor.done, exact: true }).click();
  await unchangedLocale('pt-PT'); // Ordinary, reachable account menu interaction.
  await page.getByRole('button', { name: /Editar pergunta 2: Unsaved authored question/ }).click();
  question = page.getByRole('dialog');
  await expect(question.getByLabel('Opção 1', { exact: true })).toHaveValue('Authored choice label');
  await narrow('question-pt');
  await question.getByRole('button', { name: pt.editor.done, exact: true }).click();
  await page.getByRole('button', { name: 'Mover pergunta 2 para cima', exact: true }).click();
  await expect(page.getByRole('button', { name: /Editar pergunta 1: Unsaved authored question/ })).toBeVisible();
  const practiceDraft = await settledDraft();
  const firstDimension = practiceDraft.dimensions.find(d => d.name === 'Authored first dimension');
  const extraModule = firstDimension.modules.find(m => m.name === 'Authored extra module');
  const extraPractice = extraModule.practices.find(p => p.name === 'Authored extra practice');
  assert.equal(extraPractice.questions[0].text, 'Unsaved authored question');
  assert.equal(extraPractice.questions[0].choices[0].score, 0.75);
  await page.getByRole('tab', { name: pt.editor.evidenceTab, exact: true }).click();
  await page.getByRole('button', { name: pt.editor.addEvidence, exact: true }).click();
  await page.getByLabel(pt.editor.name, { exact: false }).last().fill('Authored evidence requirement');
  await page.getByLabel(new RegExp(pt.editor.customAge)).fill('60');
  await unchangedLocale('en');
  await expect(page.getByLabel(en.editor.acceptedFormats)).toHaveValue('FILE_OR_URL');
  await expect(page.getByLabel(new RegExp(en.editor.customAge))).toHaveValue('60');
  await unchangedLocale('pt-PT');
  await narrow('structure-pt');
  const savedDocument = await settledDraft();
  assert.equal(state.calls.filter(call => call.method !== 'GET').length, 0, 'No model writes while editing or changing locale');
  const confirmation = page.waitForEvent('dialog');
  const exitClick = page.getByRole('button', { name: pt.editor.exit, exact: true }).click();
  const dialog = await confirmation;
  assert.equal(dialog.message(), pt.editor.leaveConfirm);
  await dialog.dismiss();
  await exitClick;
  assert.deepEqual(await settledDraft(), savedDocument);
  await flow.ctx.close();

  const version = await fixture('en', { handlers: {
    'GET /api/v1/maturity-model/7/editor': () => ({ status: 200, json: savedDocument }),
  } });
  await goto(version.page, '/maturity-models/7/edit');
  await expect(version.page.getByText(en.editor.versionTitle, { exact: true })).toBeVisible();
  await expect(version.page.locator('#model-name')).toHaveCount(0);
  await version.page.locator('#model-changelog').fill('## Unsaved authored version notes');
  const versionKey = 'maturity-model-editor:v1:1:edit:7';
  await expect.poll(() => version.page.evaluate(key => JSON.parse(localStorage.getItem(key))?.document.changelogMarkdown, versionKey)).toBe('## Unsaved authored version notes');
  const versionBefore = await version.page.evaluate(key => JSON.parse(localStorage.getItem(key)), versionKey);
  await switchTo(version.page, version.state, 'pt-PT');
  await expect(version.page.locator('#model-changelog')).toHaveValue('## Unsaved authored version notes');
  assert.deepEqual(await version.page.evaluate(key => JSON.parse(localStorage.getItem(key)), versionKey), versionBefore, 'Version baseline and draft remain intact');
  await expect(version.page.getByText(pt.editor.versionImportWarning, { exact: true })).toBeVisible();
  await version.ctx.close();

  // Load failure uses localized operation guidance and never leaks server diagnostics.
  const failed = await fixture('en', { handlers: {
    'GET /api/v1/maturity-model/7/editor': () => ({ status: 403, json: { errorCode: 'FORBIDDEN', message: 'Private diagnostic' } }),
  } });
  await goto(failed.page, '/maturity-models/7/edit');
  await expect(failed.page.getByText(en.editor.loadFailed, { exact: true })).toBeVisible();
  await switchTo(failed.page, failed.state, 'pt-PT');
  await expect(failed.page.getByText(pt.editor.loadFailed, { exact: true })).toBeVisible();
  assert.equal(await failed.page.getByText('Private diagnostic', { exact: true }).count(), 0);
  await failed.ctx.close();
  console.log('PASS L10A EN/PT shell, metadata, Markdown error, authored scale defaults, structure selection/reorder, open question draft and option score, evidence settings, exit/load errors, unchanged full drafts/API calls and 360px layouts');
};
