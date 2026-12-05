// Admin-only API fixtures; locale uses the real Settings Server Action.
module.exports = async ({ fixture, switchTo, goto, en, pt, expect, assert, assessment, completed }) => {
  const ok = json => ({ status: 200, json });
  const failure = (errorCode, status = 400) => ({ status, json: { errorCode, message: 'Private English diagnostic' } });
  const label = (message, email) => message.replace('{email}', email);
  const checkNarrow = async (page, screenshot) => {
    await page.setViewportSize({ width: 360, height: 900 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No page overflow at 360px');
    const bounds = await page.locator('[id^="headlessui-dialog-panel-"]').evaluateAll(dialogs => dialogs.map(d => { const r = d.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; }));
    assert(bounds.every(r => r.top >= 0 && r.bottom <= 901), 'Dialogs fit vertically at 360px');
    const panels = page.locator('[id^="headlessui-dialog-panel-"]');
    if (await panels.count()) {
      const action = panels.last().getByRole('button').last();
      await action.scrollIntoViewIfNeeded();
      await expect(action).toBeInViewport();
    }
    if (screenshot) await page.locator('[id^="headlessui-dialog-panel-"]').evaluateAll(panels => panels.forEach(panel => { panel.scrollTop = 0; }));
    if (screenshot) await page.screenshot({ path: screenshot, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
  };
  const users = [
    { id: 1, email: 'joao@example.test', name: 'João Authored', role: 'ADMIN', approvalStatus: 'APPROVED' },
    { id: 2, email: 'pending@example.test', name: 'Authored pending', role: 'USER', approvalStatus: 'PENDING' },
    { id: 3, email: 'approved@example.test', name: 'Authored approved', role: 'USER', approvalStatus: 'APPROVED', organizationName: 'Authored organization' },
    { id: 4, email: 'rejected@example.test', role: 'USER', approvalStatus: 'REJECTED' },
    { id: 5, email: 'reject@example.test', role: 'USER', approvalStatus: 'PENDING' },
  ];
  const { ctx, page, state } = await fixture();
  state.handlers['GET /api/v1/admin/users'] = () => ok(users);
  state.handlers['GET /api/v1/auth/organizations'] = () => ok([{ id: 1, name: 'Authored organization' }]);
  await goto(page, '/admin');
  await expect(page.getByRole('heading', { name: en.admin.title, exact: true })).toBeVisible();
  await switchTo(page, state, 'pt-PT');
  await expect(page.getByRole('heading', { name: pt.admin.title, exact: true })).toBeVisible();
  await checkNarrow(page);
  await page.getByRole('link').filter({ hasText: pt.admin.usersTitle }).click();
  await expect(page.getByRole('heading', { name: pt.admin.usersTitle, exact: true })).toBeVisible();
  await checkNarrow(page);
  await switchTo(page, state, 'en'); // reachable Settings interaction
  // Local and server errors retranslate with the unsaved create form retained.
  await page.getByRole('button', { name: en.admin.createUser, exact: true }).click();
  let dialog = page.getByRole('dialog', { name: en.admin.createUser, exact: true });
  await dialog.getByRole('button', { name: en.admin.createEmailPassword, exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(en.errors.nameRequired);
  await dialog.getByLabel(en.admin.name, { exact: true }).fill('Authored new user');
  await dialog.getByLabel(en.settings.email, { exact: true }).fill('new@example.test');
  await dialog.getByLabel(en.auth.choice.name, { exact: true }).fill('Authored new organization');
  await switchTo(page, state, 'pt-PT', true);
  dialog = page.getByRole('dialog', { name: pt.admin.createUser, exact: true });
  await expect(dialog.getByRole('alert')).toHaveText(pt.errors.nameRequired);
  await expect(dialog.getByLabel(pt.admin.name, { exact: true })).toHaveValue('Authored new user');
  await expect(dialog.getByLabel(pt.settings.email, { exact: true })).toHaveValue('new@example.test');
  await expect(dialog.getByLabel(pt.auth.choice.name, { exact: true })).toHaveValue('Authored new organization');
  await checkNarrow(page, '/tmp/l11-create-pt.png');
  let createCode = 'EMAIL_ALREADY_EXISTS', releaseCreate;
  let holdCreate = false;
  const pendingCreate = new Promise(resolve => { releaseCreate = resolve; });
  state.handlers['POST /api/v1/admin/users'] = async call => {
    if (holdCreate) await pendingCreate;
    return createCode ? failure(createCode, createCode === 'EMAIL_ALREADY_EXISTS' ? 409 : 503) : ok({ ...call.body, id: 6, role: 'USER', approvalStatus: 'APPROVED' });
  };
  await dialog.getByRole('button', { name: pt.admin.createEmailPassword, exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(pt.errors.adminEmailExists);
  await switchTo(page, state, 'en', true);
  dialog = page.getByRole('dialog', { name: en.admin.createUser, exact: true });
  await expect(dialog.getByRole('alert')).toHaveText(en.errors.adminEmailExists);
  createCode = 'TEMPORARY_PASSWORD_EMAIL_UNAVAILABLE';
  await dialog.getByRole('button', { name: en.admin.createEmailPassword, exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(en.errors.adminCreateEmailUnavailable);
  createCode = null; holdCreate = true;
  await dialog.getByRole('button', { name: en.admin.createEmailPassword, exact: true }).click();
  await expect(dialog.getByRole('button', { name: en.admin.creatingSending, exact: true })).toBeDisabled();
  await switchTo(page, state, 'pt-PT', true);
  dialog = page.getByRole('dialog', { name: pt.admin.createUser, exact: true });
  await expect(dialog.getByLabel(pt.admin.name, { exact: true })).toHaveValue('Authored new user');
  await expect(dialog.getByRole('button', { name: pt.admin.creatingSending, exact: true })).toBeDisabled();
  releaseCreate();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText(pt.admin.userCreated.replace('{email}', 'new@example.test'));
  assert.deepEqual(state.calls.filter(c => c.method === 'POST' && c.path === '/api/v1/admin/users').map(c => c.body), Array(3).fill({ name: 'Authored new user', email: 'new@example.test', organizationName: 'Authored new organization' }));
  assert.equal(await page.getByRole('button', { name: label(pt.admin.deleteUserLabel, users[0].email), exact: true }).count(), 0, 'Cannot delete own account');
  await switchTo(page, state, 'en');
  await expect(page.getByRole('status')).toHaveText(en.admin.userCreated.replace('{email}', 'new@example.test'));
  // Role draft, validation, canonical payload and filter retention.
  await page.getByRole('button', { name: label(en.admin.editUser, users[2].email), exact: true }).click();
  dialog = page.getByRole('dialog', { name: en.admin.editRole, exact: true });
  await dialog.getByRole('button', { name: en.admin.saveChanges, exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(en.errors.adminDifferentRole);
  await dialog.getByLabel(en.admin.role, { exact: true }).selectOption('CURATOR');
  await switchTo(page, state, 'pt-PT', true);
  dialog = page.getByRole('dialog', { name: pt.admin.editRole, exact: true });
  await expect(dialog.getByLabel(pt.admin.role, { exact: true })).toHaveValue('CURATOR');
  await expect(dialog.getByRole('alert')).toHaveText(pt.errors.adminDifferentRole);
  state.handlers['PUT /api/v1/admin/users/3'] = call => ok({ ...users[2], ...call.body });
  await dialog.getByRole('button', { name: pt.admin.saveChanges, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  assert.deepEqual(state.calls.find(c => c.method === 'PUT').body, { role: 'CURATOR' });
  await page.getByRole('combobox', { name: pt.admin.filterRole, exact: true }).selectOption('CURATOR');
  await page.getByRole('searchbox', { name: pt.admin.searchUsers, exact: true }).fill('Authored approved');
  await switchTo(page, state, 'en');
  await expect(page.getByRole('combobox', { name: en.admin.filterRole, exact: true })).toHaveValue('CURATOR');
  await expect(page.getByRole('searchbox', { name: en.admin.searchUsers, exact: true })).toHaveValue('Authored approved');
  // Reset failures preserve password guidance and retranslate; success targets same account.
  await page.getByRole('button', { name: label(en.admin.resetUserPassword, users[2].email), exact: true }).click();
  dialog = page.getByRole('dialog', { name: en.admin.resetPassword, exact: true });
  state.handlers['POST /api/v1/admin/users/3/reset-password'] = () => failure('TEMPORARY_PASSWORD_EMAIL_FAILED', 503);
  await dialog.getByRole('button', { name: en.admin.resetEmailPassword, exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(en.errors.adminResetEmailFailed);
  await switchTo(page, state, 'pt-PT', true);
  dialog = page.getByRole('dialog', { name: pt.admin.resetPassword, exact: true });
  await expect(dialog.getByRole('alert')).toHaveText(pt.errors.adminResetEmailFailed);
  state.handlers['POST /api/v1/admin/users/3/reset-password'] = () => ({ status: 204 });
  await dialog.getByRole('button', { name: pt.admin.resetEmailPassword, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText(pt.admin.passwordSent.replace('{email}', users[2].email));
  // Deletion retention errors remain visible inside the confirmation.
  await page.getByRole('button', { name: label(pt.admin.deleteUserLabel, users[2].email), exact: true }).click();
  dialog = page.getByRole('dialog', { name: pt.admin.deleteUser, exact: true });
  state.handlers['DELETE /api/v1/admin/users/3'] = () => failure('USER_HAS_CAMPAIGN_MEMBERSHIPS');
  await dialog.getByRole('button', { name: pt.admin.deleteUser, exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(pt.errors.adminCampaignMemberships);
  await switchTo(page, state, 'en', true);
  dialog = page.getByRole('dialog', { name: en.admin.deleteUser, exact: true });
  await expect(dialog.getByRole('alert')).toHaveText(en.errors.adminCampaignMemberships);
  state.handlers['DELETE /api/v1/admin/users/3'] = () => ({ status: 204 });
  await dialog.getByRole('button', { name: en.admin.deleteUser, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(users[2].email, { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: en.common.actions.clearFilters, exact: true }).first().click();
  await page.getByRole('tab', { name: new RegExp('^' + en.admin.pending) }).click();
  state.handlers['PATCH /api/v1/admin/users/2/approve'] = () => failure('TEMPORARY_PASSWORD_EMAIL_FAILED', 503);
  await page.getByRole('button', { name: label(en.admin.approveAccess, users[1].email), exact: true }).click();
  await expect(page.locator('main').getByRole('alert')).toHaveText(en.errors.adminApproveEmailFailed);
  await switchTo(page, state, 'pt-PT');
  await expect(page.locator('main').getByRole('alert')).toHaveText(pt.errors.adminApproveEmailFailed);
  state.handlers['PATCH /api/v1/admin/users/2/approve'] = () => ok({ ...users[1], approvalStatus: 'APPROVED' });
  await page.getByRole('button', { name: label(pt.admin.approveAccess, users[1].email), exact: true }).click();
  await expect(page.getByRole('button', { name: label(pt.admin.approveAccess, users[1].email), exact: true })).toHaveCount(0);
  state.handlers['PATCH /api/v1/admin/users/5/reject'] = () => ({ status: 200 });
  await page.getByRole('button', { name: label(pt.admin.rejectAccess, users[4].email), exact: true }).click();
  await expect(page.getByRole('status')).toHaveText(pt.admin.registrationRejected);
  await page.getByRole('tab', { name: new RegExp('^' + pt.admin.rejected) }).click();
  await expect(page.getByText(pt.admin.rejectedHelp, { exact: true })).toBeVisible();
  assert.equal(await page.getByRole('button', { name: /rejected@example.test/ }).count(), 0, 'Rejected account has no edit/delete actions');
  await checkNarrow(page);
  assert.equal(await page.getByText('Private English diagnostic', { exact: true }).count(), 0);
  await ctx.close();

  const checks = await fixture('en');
  const ap = checks.page, as = checks.state;
  const fixtures = [
    { ...assessment, userEmail: users[2].email },
    { ...completed, userEmail: users[2].email, scoreState: 'available' },
    { ...assessment, id: 45, status: 'PENDING_REVIEW' },
    { ...assessment, id: 46, status: 'CHANGES_REQUESTED' },
    { ...completed, id: 47, campaignId: 5, campaignName: 'Authored campaign', userEmail: users[2].email },
  ];
  as.handlers['GET /api/v1/assessments/all'] = () => ok(fixtures);
  await goto(ap, '/admin/assessments');
  await expect(ap.getByRole('heading', { name: en.admin.assessmentsTitle, exact: true })).toBeVisible();
  await expect(ap.getByText('1.5 / 2', { exact: true })).toBeVisible();
  await ap.getByRole('searchbox', { name: en.admin.searchAssessments, exact: true }).fill('assessment #44');
  await switchTo(ap, as, 'pt-PT');
  await expect(ap.getByRole('searchbox', { name: pt.admin.searchAssessments, exact: true })).toHaveValue('assessment #44');
  await expect(ap.getByText(pt.admin.noMatchingAssessments, { exact: true })).toBeVisible();
  await ap.getByRole('button', { name: pt.common.actions.clearSearch, exact: true }).click();
  await expect(ap.getByText('1,5 / 2', { exact: true })).toBeVisible();
  await expect(ap.getByText('Authored level', { exact: true })).toBeVisible();
  await expect(ap.locator('tbody td[title]').first()).toHaveAttribute('title', new Intl.DateTimeFormat('pt-PT', { timeZone: 'America/New_York', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(assessment.updatedAt)));
  await expect(ap.locator('tbody').getByText(pt.admin.awaitingEvaluation, { exact: true }).last()).toBeVisible();
  await ap.getByRole('combobox', { name: pt.admin.filterStatus, exact: true }).selectOption('completed');
  await ap.getByRole('tab', { name: new RegExp('^' + pt.admin.campaignAssessments) }).click();
  await ap.getByRole('searchbox', { name: pt.admin.searchAssessments, exact: true }).fill('Authored campaign');
  await switchTo(ap, as, 'en');
  await expect(ap.getByRole('combobox', { name: en.admin.filterStatus, exact: true })).toHaveValue('completed');
  await expect(ap.getByRole('tab', { name: new RegExp('^' + en.admin.campaignAssessments) })).toHaveAttribute('aria-selected', 'true');
  await expect(ap.getByRole('searchbox', { name: en.admin.searchAssessments, exact: true })).toHaveValue('Authored campaign');
  await ap.getByRole('button', { name: en.admin.deleteAssessmentLabel.replace('{id}', '47'), exact: true }).click();
  let ad = ap.getByRole('dialog', { name: en.admin.deleteAssessment, exact: true });
  await expect(ad.getByText(en.admin.campaignDeleteWarning, { exact: true })).toBeVisible();
  as.handlers['DELETE /api/v1/assessments/47'] = () => failure('BAD_REQUEST');
  await ad.getByRole('button', { name: en.admin.deleteAssessment, exact: true }).click();
  await expect(ad.getByRole('alert')).toHaveText(en.errors.adminAssessmentDeleteFailed);
  await switchTo(ap, as, 'pt-PT', true);
  ad = ap.getByRole('dialog', { name: pt.admin.deleteAssessment, exact: true });
  await expect(ad.getByRole('alert')).toHaveText(pt.errors.adminAssessmentDeleteFailed);
  await expect(ad.getByText(pt.admin.campaignDeleteWarning, { exact: true })).toBeVisible();
  await checkNarrow(ap, '/tmp/l11-delete-assessment-pt.png');
  let releaseDelete;
  const pendingDelete = new Promise(resolve => { releaseDelete = resolve; });
  as.handlers['DELETE /api/v1/assessments/47'] = async () => { await pendingDelete; return { status: 204 }; };
  await ad.getByRole('button', { name: pt.admin.deleteAssessment, exact: true }).click();
  await expect(ad.getByRole('button', { name: pt.common.actions.deleting, exact: true })).toBeDisabled();
  await switchTo(ap, as, 'en', true);
  releaseDelete();
  await expect(ap.getByRole('dialog', { name: en.admin.deleteAssessment, exact: true })).toHaveCount(0);
  await expect(ap.getByText(en.admin.noMatchingAssessments, { exact: true })).toBeVisible();
  await checkNarrow(ap);
  assert.deepEqual(as.calls.filter(c => c.method !== 'GET').map(c => [c.method, c.path, c.body]), Array(2).fill(['DELETE', '/api/v1/assessments/47', null]));
  await checks.ctx.close();
  // Permission redirects use the same canonical role decisions.
  const forbidden = await fixture('pt-PT', { user: { ...state.user, role: 'CURATOR' } });
  await goto(forbidden.page, '/admin/assessments');
  await expect(forbidden.page).toHaveURL(/\/dashboard$/);
  assert.equal(forbidden.state.calls.filter(c => c.path.endsWith('/assessments/all')).length, 0);
  forbidden.state.handlers['GET /api/v1/admin/users'] = () => failure('INSUFFICIENT_PERMISSIONS', 403);
  await goto(forbidden.page, '/admin/users');
  await expect(forbidden.page).toHaveURL(/\/dashboard$/);
  assert.equal(forbidden.state.calls.filter(c => c.method !== 'GET').length, 0);
  await forbidden.ctx.close();
  console.log('PASS L11 EN/PT admin navigation, create validation/errors/pending delivery, role drafts and payloads, reset and approval rollback guidance, rejection/retention, assessment filters/results/delete, no locale refetch, permissions and 360px layouts. Nested modal locale changes isolate state retention.');
};
