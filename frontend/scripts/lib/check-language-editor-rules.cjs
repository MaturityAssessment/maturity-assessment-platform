// L10B: extends the existing discovery harness with rule data/state boundaries.
const { createEmptyDocument, emptyModule, emptyQuestion } = require('../../src/app/maturity-models/editor/model/editorDocument.ts');
const { conditionalGatingIssues } = require('../../src/app/maturity-models/editor/model/conditionalGating.ts');
const { scoreLimitIssues } = require('../../src/app/maturity-models/editor/model/scoreLimits.ts');
const { evaluateBranching } = require('../../src/lib/questionBranching.ts');
const { createTranslator } = require('next-intl');
module.exports = async ({ fixture, switchTo, goto, en, pt, expect, assert }) => {
  const te = createTranslator({ locale: 'en', messages: en, namespace: 'editor' });
  const tp = createTranslator({ locale: 'pt-PT', messages: pt, namespace: 'editor' });
  const document = createEmptyDocument();
  Object.assign(document, { name: 'Authored rule model', description: 'Authored description', domainId: 1 });
  const dimension = document.dimensions[0]; Object.assign(dimension, { code: 'D1', name: 'Authored dimension' });
  const firstModule = dimension.modules[0]; Object.assign(firstModule, { code: 'M1', name: 'Authored first module', mandatoryBadge: true, reinforcesModuleCodes: ['M2'] });
  const secondModule = { ...emptyModule(2, 2, 5), code: 'M2', name: 'Authored second module', visible: false, prerequisiteModuleCodes: ['M1'] };
  secondModule.practices[0].name = 'Authored second practice'; secondModule.practices[0].questions[0].text = 'Authored other question';
  dimension.modules.push(secondModule);
  const practice = firstModule.practices[0]; Object.assign(practice, { code: 'P1', name: 'Authored practice' });
  const questions = Array.from({ length: 4 }, (_, i) => ({ ...emptyQuestion(i + 1), code: `Q${i + 1}`, text: `Authored question ${i + 1}` }));
  questions[1].type = 'numeric'; questions[1].rangeMax = 100;
  questions[2].type = 'multiple_selection'; questions[2].choices = [{ id: 'authored-option', label: 'Authored option', score: 0.75 }, { id: 'authored-other-option', label: 'Authored other option', score: 0.25 }];
  questions[3].branchingRule = { version: 1, when: { kind: 'and', conditions: [
    { kind: 'parent', code: 'Q1', predicate: { kind: 'in', values: [true] } },
    { kind: 'not', condition: { kind: 'parent', code: 'Q2', predicate: { kind: 'in', values: [2] } } },
  ] } };
  questions[3].hiddenScore = 0.375; practice.questions = questions;
  const comparison = { kind: 'comparison', field: 'score', operator: '<', right: { kind: 'literal', value: 0.725 } };
  const gate = { version: 1, name: 'Authored review gate', description: 'Authored gate description', effect: 'flagForReview', when: { kind: 'and', conditions: [
    { kind: 'children', selection: {}, quantifier: 'any', where: { kind: 'and', conditions: [comparison] } },
    { kind: 'children', selection: { codes: ['D1.M1.P1.Q2'] }, quantifier: 'every', where: { kind: 'and', conditions: [structuredClone(comparison)] } },
  ] } };
  practice.conditionalGatingRules = [gate]; practice.scoreLimits = [{ kind: 'both', value: 0.25, upperValue: 0.75, conditionalRule: structuredClone(gate) }];
  firstModule.childStateGatingRules = [{ quantifier: 'any', state: 'withheld', effect: 'flagForReview' }];
  const { ctx, page, state } = await fixture('en', { handlers: { 'GET /api/v1/maturity-model/7/editor': () => ({ status: 200, json: document }) } });
  const draftKey = 'maturity-model-editor:v1:1:edit:7';
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), draftKey);
  async function settled() { await page.waitForTimeout(650); return read(); }
  async function changeLocale(locale, nested = false) {
    const before = await settled(); await switchTo(page, state, locale, nested);
    assert.deepEqual(await settled(), before, 'Locale retains full draft, baseline, client identities and canonical rule data');
  }
  const tab = name => page.getByRole('tab', { name: new RegExp(`^${name}(?: |$)`) });
  async function narrow(name) {
    await page.setViewportSize({ width: 360, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name);
    await page.screenshot({ path: `/tmp/l10b-${name}.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  try {
  await goto(page, '/maturity-models/7/edit');
  await expect(page.getByText(en.editor.versionTitle, { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: new RegExp(`^2 ${en.editor.scaleStep}`) }).click();
  await page.locator('#overall-aggregation-rule').selectOption('WEIGHTED_AVERAGE');
  await page.getByRole('spinbutton', { name: 'Weight for Authored dimension', exact: true }).fill('1.5');
  await changeLocale('pt-PT');
  await expect(page.getByRole('spinbutton', { name: 'Peso de Authored dimension', exact: true })).toHaveValue('1.5');
  await narrow('weights-pt');
  await page.getByRole('tab', { name: new RegExp(`^3 ${pt.editor.structureStep}`) }).click();
  let outline = page.getByRole('navigation', { name: pt.editor.outlineTitle, exact: true });
  await outline.getByRole('button', { name: /^Prática: Authored practice/ }).click();
  await tab(pt.editor.gatingTab).click();
  await expect(page.getByText('72,5%', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Editar Authored review gate', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: pt.editor.editGatingRule, exact: true });
  await dialog.getByLabel(pt.editor.ruleName, { exact: true }).fill('Unsaved authored gate');
  await dialog.getByRole('button', { name: 'Editar condição 2: O que tem de ser verdadeiro', exact: true }).click();
  await page.getByLabel(pt.editor.numericValue, { exact: true }).fill('82.5');
  await page.getByRole('button', { name: pt.editor.done, exact: true }).click();
  await dialog.getByRole('button', { name: 'Editar condição 2: Que perguntas', exact: true }).click();
  await page.getByLabel('Seleção da condição 2', { exact: true }).selectOption('all');
  await page.getByLabel('Seleção da condição 2', { exact: true }).selectOption('specific');
  await page.getByRole('button', { name: pt.editor.done, exact: true }).click();
  await expect(dialog.getByText(tp('conditionalIssue', { number: 1, message: pt.editor.conditionalChildren }), { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: pt.editor.saveRule, exact: true })).toBeDisabled();
  await narrow('invalid-gate-pt');
  await changeLocale('en', true); // Isolates an open feature modal made inert by Settings.
  dialog = page.getByRole('dialog', { name: en.editor.editGatingRule, exact: true });
  await expect(dialog.getByLabel(en.editor.ruleName, { exact: true })).toHaveValue('Unsaved authored gate');
  await expect(dialog.getByText(te('conditionalIssue', { number: 1, message: en.editor.conditionalChildren }), { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Edit condition 2: Which questions', exact: true }).click();
  await page.getByRole('checkbox', { name: /Authored question 2/ }).check();
  await page.getByRole('button', { name: en.editor.done, exact: true }).click();
  await dialog.getByRole('button', { name: 'Edit condition 2: What must be true', exact: true }).click();
  await expect(page.getByLabel(en.editor.numericValue, { exact: true })).toHaveValue('82.5');
  await page.getByRole('button', { name: en.editor.done, exact: true }).click();
  await dialog.getByRole('button', { name: en.editor.saveRule, exact: true }).click();
  await tab(en.editor.scoringTab).click();
  await expect(page.getByRole('heading', { name: en.editor.scoreCalculation, exact: true })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: en.editor.limitRelink.split('{number}')[0] }).first()).toBeVisible();
  await page.getByLabel('Score limit 1 rule', { exact: true }).selectOption('0');
  await page.getByLabel('Score limit 1 ceiling value', { exact: true }).fill('0.2');
  await expect(page.getByRole('alert').filter({ hasText: 'the ceiling must be between the floor and 1' }).first()).toBeVisible();
  await changeLocale('pt-PT'); // Ordinary, reachable Settings interaction with an invalid persisted rule.
  await expect(page.getByRole('heading', { name: pt.editor.scoreCalculation, exact: true })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'o máximo deve situar-se entre o mínimo e 1' }).first()).toBeVisible();
  await expect(page.getByLabel('Valor máximo do limite de pontuação 1', { exact: true })).toHaveValue('0.2');
  await narrow('invalid-limit-pt');
  await page.getByLabel('Valor máximo do limite de pontuação 1', { exact: true }).fill('0.75');
  await expect(page.getByText('A pontuação sobe para 0,25 se for inferior e é limitada a 0,75 se for superior.', { exact: true })).toBeVisible();
  await tab(pt.editor.dependenciesTab).click();
  await expect(page.getByText('Enquanto oculta: pontuação 0,375, incluída na cobertura e nas regras de condicionamento por pontuação ou estado.', { exact: true })).toBeVisible();
  await narrow('dependency-map-pt');
  await page.getByRole('button', { name: /^Editar Q4: Authored question 4/ }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Número inteiro (0–100)', { exact: true }).fill('42');
  await changeLocale('en', true);
  dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Whole number (0–100)', { exact: true })).toHaveValue('42');
  await expect(dialog.getByLabel(en.editor.hiddenQuestionScore, { exact: true })).toHaveValue('0.375');
  await dialog.getByRole('button', { name: en.editor.addAnswer, exact: true }).click();
  await narrow('nested-dependency-en');
  await dialog.getByRole('button', { name: en.editor.done, exact: true }).click();
  await changeLocale('pt-PT');
  outline = page.getByRole('navigation', { name: pt.editor.outlineTitle, exact: true });
  await outline.getByRole('button', { name: /^Módulo: Authored first module/ }).click();
  await expect(page.getByText('Reforça Authored second module', { exact: true })).toBeVisible();
  await tab(pt.editor.relationshipsTab).click();
  await expect(page.getByRole('group', { name: /^Pré-requisitos/ })).toBeVisible();
  await page.getByLabel(pt.editor.mandatoryHelp, { exact: false }).uncheck();
  await changeLocale('en');
  await expect(page.getByRole('checkbox', { name: /Mandatory An editorial label/ })).not.toBeChecked();
  await narrow('relationships-en');
  await tab(en.editor.gatingTab).click();
  await expect(page.getByText('At least one practice must match: state is Withheld.', { exact: true })).toBeVisible();
  // Prerequisite errors are durable keyed notices, including identity parameters.
  outline = page.getByRole('navigation', { name: en.editor.outlineTitle, exact: true });
  await outline.getByRole('button', { name: 'Actions for Authored second module', exact: true }).click();
  await page.getByRole('menuitem', { name: en.editor.moveUp, exact: true }).click();
  await expect(page.getByText(en.editor.moduleOrderBlocked, { exact: true })).toBeVisible();
  await changeLocale('pt-PT');
  await expect(page.getByText(pt.editor.moduleOrderBlocked, { exact: true })).toBeVisible();
  outline = page.getByRole('navigation', { name: pt.editor.outlineTitle, exact: true });
  await outline.getByRole('button', { name: 'Ações de Authored second module', exact: true }).click();
  await page.getByRole('menuitem', { name: pt.editor.showAssessments, exact: true }).click();
  const visibleDraft = await settled();
  await outline.getByRole('button', { name: 'Ações de Authored first module', exact: true }).click();
  await page.getByRole('menuitem', { name: pt.editor.hideAssessments, exact: true }).click();
  const values = { required: 'm1', name: 'Authored second module', path: 'M2 → M1' };
  await expect(page.getByText(tp('cannotHideRequired', values), { exact: true })).toBeVisible();
  assert.deepEqual(await settled(), visibleDraft, 'Blocked visibility is atomic and keeps the model');
  await changeLocale('en');
  await expect(page.getByText(te('cannotHideRequired', values), { exact: true })).toBeVisible();
  const saved = (await settled()).document;
  const savedPractice = saved.dimensions[0].modules[0].practices[0];
  assert.equal(savedPractice.conditionalGatingRules[0].when.conditions[1].where.conditions[0].right.value, 0.825);
  const childOptions = savedPractice.questions.map(q => ({ code: `D1.M1.P1.${q.code}`, name: q.text, question: q }));
  assert.deepEqual(conditionalGatingIssues(savedPractice.conditionalGatingRules, childOptions, te), []);
  assert.deepEqual(conditionalGatingIssues(savedPractice.conditionalGatingRules, childOptions, tp), []);
  assert.deepEqual(scoreLimitIssues(savedPractice, te), []); assert.deepEqual(scoreLimitIssues(savedPractice, tp), []);
  const branch = savedPractice.questions[3].branchingRule.when;
  assert.equal(evaluateBranching(branch, code => code === 'Q1' ? true : 42), false);
  assert.equal(evaluateBranching(branch, code => code === 'Q1' ? true : 3), true);
  assert.equal(state.calls.filter(call => call.method !== 'GET').length, 0, 'No model writes or extra fetches while editing/changing locale');
  console.log('PASS L10B EN/PT weights, aggregation, nested gating draft/error, canonical comparisons, stale/invalid limits, nested dependency free-entry state and outcomes, badges/relationships, atomic keyed prerequisite notices, full draft/baseline/API isolation and 360px layouts');
  } catch (error) {
    require('node:fs').writeFileSync('/tmp/l10b-browser-page.txt', await page.locator('body').innerText());
    await page.screenshot({ path: '/tmp/l10b-browser-failure.png', fullPage: true });
    throw error;
  } finally { await ctx.close(); }
};
