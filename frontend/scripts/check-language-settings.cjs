// Run against a local app with API fixtures; no backend account or data is changed.
// LANGUAGE_CHECK_SLICE=DEFAULT_LOCALE runs the default-language and public preference checks only.
const playwrightModule = process.env.PLAYWRIGHT_MODULE || "playwright";
const assert = require('node:assert/strict');
const { chromium } = require(playwrightModule);
const { expect } = require(`${playwrightModule}/test`);
const base = process.env.LANGUAGE_SETTINGS_BASE_URL || 'http://127.0.0.1:3107/filipevm';
const user = {
    "id": 1,
    "name": "Alex Morgan",
    "email": "alex@example.test",
    "role": "ADMIN",
    "approvalStatus": "APPROVED",
    "organizationAccess": "ACTIVE",
    "organizationName": "Authored organization",
    "organizationAdministrator": true,
    "helpBalloonsEnabled": false,
    "completedHelpTours": {},
    "dismissedHelpTourPrompts": {}
};
const model = {
    "id": 7,
    "name": "Authored model",
    "description": "Original description",
    "isActive": true,
    "version": 1,
    "autoEvaluated": true,
    "domainId": 1,
    "levels": [
        {
            "number": 1,
            "name": "Initial"
        },
        {
            "number": 2,
            "name": "Managed"
        }
    ],
    "dimensions": [
        {
            "id": "D1",
            "name": "Authored dimension",
            "modules": [
                {
                    "id": 11,
                    "code": "M1",
                    "name": "Authored module",
                    "practices": [
                        {
                            "id": 21,
                            "code": "P1",
                            "name": "Authored practice",
                            "requiresEvidence": false,
                            "questions": [
                                {
                                    "id": 31,
                                    "code": "Q1",
                                    "weight": 1,
                                    "text": "Describe your process",
                                    "type": "open_answer",
                                    "help": "Original help",
                                    "required": true
                                }
                            ]
                        }
                    ]
                }
            ]
        }
    ]
};
const assessment = {
    "id": 42,
    "name": "Authored assessment",
    "maturityModelId": 7,
    "maturityModelVersion": 1,
    "overallAverage": null,
    "overallMaturityLevel": null,
    "isCompleted": false,
    "status": "DRAFT",
    "createdAt": "2026-12-01T10:00:00",
    "referenceDate": "2026-12-02",
    "userId": 1,
    "evidence": [],
    "questionEvaluations": {},
    "dimensionResults": [],
    "permissions": {
        "canManage": true,
        "canSubmit": true,
        "canEditResponses": true,
        "canDelete": true,
        "assignedModuleIds": [
            11
        ]
    }
};
(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
        const page = await ctx.newPage();
        page.setDefaultTimeout(15000);
        const errors = [];
        const calls = [];
        let sharedMode = false;
        let holdSaves = false;
        const delayedSaves = [];
        const lease = { practiceId: 21, token: "same-editing-token", revision: 0, expiresAt: new Date(Date.now() + 3600000).toISOString() };
        page.on('pageerror', e => errors.push(e.message));
        page.on('console', message => {
            if (message.type() === 'error' && /hydration|did not match|server html/i.test(message.text())) errors.push(message.text());
        });
        await page.route('**/api/v1/**', async (route) => {
            const req = route.request(), path = new URL(req.url()).pathname;
            calls.push([req.method(), path, req.postData()]);
            let data = [];
            if (path.endsWith('/user/me'))
                data = user;
            else if (path.endsWith('/domain'))
                data = [{ id: 1, name: 'Authored domain', description: 'Domain description' }];
            else if (path.endsWith('/maturity-model/7'))
                data = model;
            else if (path.endsWith('/maturity-model'))
                data = [model];
            else if (path.endsWith('/assessments/42'))
                data = { ...assessment, shared: sharedMode };
            else if (path.endsWith('/assessments/42/collaboration'))
                data = { assignments: [{ moduleId: 11, people: [user] }], eligiblePeople: [user], invitations: [], practices: [] };
            else if (path.endsWith('/practices/21/lease'))
                data = lease;
            else if (req.method() === 'PUT' && (path.endsWith('/assessments/drafts/42') || path.endsWith('/assessments/42/practices/21'))) {
                if (holdSaves)
                    await new Promise(resolve => delayedSaves.push(resolve));
                data = sharedMode ? { assessment: { ...assessment, shared: true }, lease } : assessment;
            }
            else if (path.endsWith('/assistant/chat'))
                data = { answer: 'Generated reply remains unchanged.' };
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
        });
        await page.goto(base + '/login?keep=1', { waitUntil: "networkidle" });
        await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
        assert.equal((await ctx.cookies()).some(c => c.name === 'maturity_locale'), false);
        const fresh = await ctx.request.get(base + '/login');
        assert.ok((await fresh.text()).includes('<html lang="pt-PT">'));
        await page.getByRole('button', { name: 'Definições', exact: true }).click();
        await expect(page.getByRole('dialog').getByRole('combobox')).toHaveValue('pt-PT');
        await expect(page.getByRole('dialog').getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled();
        await page.getByRole('dialog').getByRole('combobox').selectOption('en');
        await page.getByRole('dialog').getByRole('button', { name: 'Guardar', exact: true }).click();
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        console.log('PASS fresh browser/server response defaults to Portuguese; explicit English preference is respected');
        await page.locator('input[type=email]').fill('pending@example.test');
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        const dlg = page.getByRole('dialog');
        await expect(dlg.getByRole('combobox')).toHaveValue('en');
        await expect(dlg.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
        await dlg.getByRole('combobox').selectOption('pt-PT');
        await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
        assert.equal((await ctx.cookies()).find(c => c.name === 'maturity_locale').value, 'en');
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await expect(dlg.getByRole('combobox')).toHaveValue('en');
        await dlg.getByRole('combobox').selectOption('pt-PT');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeFocused();
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await dlg.getByRole('combobox').selectOption('pt-PT');
        await page.evaluate(() => window.l03Marker = 'same document');
        let failAction = true;
        let releaseAction;
        let actionRequests = 0;
        await page.route('**/*', async (route) => {
            if (!route.request().headers()['next-action'])
                return route.fallback();
            actionRequests++;
            if (failAction)
                return route.abort('failed');
            await new Promise(resolve => { releaseAction = resolve; });
            return route.continue();
        });
        await dlg.getByRole('button', { name: 'Save', exact: true }).click();
        await expect(dlg.getByRole('alert')).toHaveText('Your language could not be saved. Please try again.');
        await expect(dlg.getByRole('combobox')).toHaveValue('pt-PT');
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        assert.equal((await ctx.cookies()).find(c => c.name === 'maturity_locale').value, 'en');
        failAction = false;
        await dlg.getByRole('button', { name: 'Save', exact: true }).click();
        await expect(dlg.locator('form')).toHaveAttribute('aria-busy', 'true');
        await expect(dlg.getByRole('combobox')).toBeDisabled();
        await expect(dlg.getByRole('button', { name: 'Cancel', exact: true })).toBeDisabled();
        await expect(dlg.getByRole('button', { name: 'Saving...', exact: true })).toBeDisabled();
        await page.keyboard.press('Escape');
        await expect(dlg).toBeVisible();
        await dlg.locator('form').evaluate(form => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
        assert.equal(actionRequests, 2);
        releaseAction();
        await page.unroute('**/*');
        console.log('PASS failed write retains language/cookie/draft; retry, pending announcement and duplicate-submit/dismissal guards');
        await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
        await expect(dlg).toHaveCount(0);
        await expect(page.locator('input[type=email]')).toHaveValue('pending@example.test');
        assert.equal(await page.evaluate(() => window.l03Marker), 'same document');
        assert.equal(page.url(), base + '/login?keep=1');
        const direct = await ctx.request.get(base + '/login');
        assert.ok((await direct.text()).includes('<html lang="pt-PT">'));
        const cookie = (await ctx.cookies()).find(c => c.name === 'maturity_locale');
        assert.equal(cookie.path, '/filipevm');
        await page.reload();
        await page.getByRole('button', { name: 'Definições', exact: true }).click();
        await expect(dlg.getByRole('combobox')).toHaveValue('pt-PT');
        await dlg.getByRole('combobox').selectOption('en');
        await dlg.getByRole('button', { name: 'Guardar', exact: true }).click();
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        console.log('PASS public Save/Cancel/Escape, focus restoration, persistence/reload, both directions, entered login form and URL/document preserved');
        if (process.env.LANGUAGE_CHECK_SLICE === 'DEFAULT_LOCALE') {
            assert.deepEqual(errors, []);
            await ctx.close();
            return;
        }
        await ctx.addInitScript(() => { localStorage.setItem('auth_token', 'local-test'); localStorage.setItem('refresh_token', 'local-test'); });
        await page.goto(base + '/dashboard?keep=1', { waitUntil: "domcontentloaded" });
        await page.getByRole('button', { name: 'Alex Morgan', exact: false }).click();
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await dlg.getByRole('button', { name: 'Change password', exact: true }).click();
        await dlg.locator('#current-password').fill('current-password');
        await dlg.locator('#new-password').fill('new-password-123');
        await dlg.locator('#confirm-password').fill('mismatch-password');
        await dlg.getByRole('button', { name: 'Change password', exact: true }).click();
        await expect(dlg.getByRole('alert')).toHaveText('New passwords do not match.');
        await dlg.getByRole('combobox').selectOption('pt-PT');
        await dlg.getByRole('button', { name: 'Save', exact: true }).click();
        await expect(dlg.getByRole('heading', { name: 'Definições', exact: true })).toBeVisible();
        await expect(dlg.locator('[aria-labelledby="settings-language"]').getByRole('status')).toHaveText('Idioma guardado.');
        await expect(dlg.locator('#current-password')).toHaveValue('current-password');
        await expect(dlg.locator('#new-password')).toHaveValue('new-password-123');
        await expect(dlg.getByRole('alert')).toHaveText('As novas palavras-passe não coincidem.');
        await dlg.getByRole('combobox').selectOption('en');
        await dlg.getByRole('button', { name: 'Cancelar', exact: true }).first().click();
        await expect(dlg.getByRole('combobox')).toHaveValue('pt-PT');
        await expect(dlg.locator('#confirm-password')).toHaveValue('mismatch-password');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('button', { name: 'Alex Morgan', exact: false })).toBeFocused();
        console.log('PASS account dialog stays open; password values and validation survive Save/Cancel; stable user-menu focus restoration');
        await page.getByRole('button', { name: 'Abrir assistente de avaliação' }).click();
        await dlg.getByRole('textbox').fill('Authored question');
        await dlg.getByRole('button', { name: 'Enviar mensagem' }).click();
        await expect(dlg.getByText('Generated reply remains unchanged.')).toBeVisible();
        await dlg.getByRole('textbox').fill('Unsent assistant draft');
        await page.keyboard.press('Escape');
        const chats = calls.filter(c => c[1].endsWith('/assistant/chat'));
        assert.equal(chats.length, 2);
        await page.getByRole('button', { name: 'Alex Morgan', exact: false }).click();
        await page.getByRole('button', { name: 'Definições', exact: true }).click();
        await dlg.getByRole('combobox').selectOption('en');
        await dlg.getByRole('button', { name: 'Guardar', exact: true }).click();
        await expect(dlg.locator('[aria-labelledby="settings-language"]').getByRole('status')).toHaveText('Language saved.');
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Open assessment assistant' }).click();
        await expect(dlg.getByText('Generated reply remains unchanged.')).toBeVisible();
        await expect(dlg.getByRole('textbox')).toHaveValue('Unsent assistant draft');
        await expect(dlg.getByText('Ask me about maturity assessments, evidence, scoring, or next improvement steps.')).toBeVisible();
        await dlg.getByRole('button', { name: 'Send message' }).click();
        await expect(dlg.getByText('Generated reply remains unchanged.')).toHaveCount(2);
        const afterChats = calls.filter(c => c[1].endsWith('/assistant/chat'));
        assert.equal(afterChats.length, 3);
        assert.equal(JSON.parse(chats[0][2]).threadId, JSON.parse(afterChats[2][2]).threadId);
        assert.equal(JSON.parse(afterChats[2][2]).messages.length, 3);
        await page.keyboard.press('Escape');
        console.log('PASS assistant welcome translates; messages, draft, thread identity survive Settings; no extra initialization');
        await page.goto(base + '/maturity-models/new?keep=1', { waitUntil: "domcontentloaded" });
        await expect(page.getByRole('button', { name: 'Open user menu', exact: true })).toContainText('A');
        await page.getByRole('button', { name: 'Build manually', exact: false }).click();
        await page.locator('#model-name').fill('Unsaved authored model');
        await page.locator('#model-description').fill('Unsaved original description');
        await page.locator('#model-domain').selectOption('1');
        const before = calls.length;
        await page.getByRole('button', { name: 'Open user menu' }).click();
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await dlg.getByRole('combobox').selectOption('pt-PT');
        await dlg.getByRole('button', { name: 'Save', exact: true }).click();
        await expect(dlg.locator('[aria-labelledby="settings-language"]').getByRole('status')).toHaveText('Idioma guardado.');
        await page.keyboard.press('Escape');
        await expect(page.locator('#model-name')).toHaveValue('Unsaved authored model');
        await expect(page.locator('#model-description')).toHaveValue('Unsaved original description');
        await expect(page.locator('#model-domain')).toHaveValue('1');
        assert.equal(calls.length, before);
        assert.equal(page.url(), base + '/maturity-models/new?keep=1');
        console.log('PASS actual model editor draft survives language Save without refetch or model write');
        await page.getByRole('button', { name: 'Abrir menu do utilizador' }).click();
        const leaveConfirmation = page.waitForEvent('dialog');
        const signOutClick = page.getByRole('button', { name: 'Terminar sessão', exact: true }).click();
        const confirmation = await leaveConfirmation;
        assert.equal(confirmation.message(), require('../messages/pt-PT.json').editor.leaveConfirm);
        await confirmation.dismiss();
        await signOutClick;
        await expect(page.locator('#model-name')).toHaveValue('Unsaved authored model');
        assert.equal(await page.evaluate(() => localStorage.getItem('auth_token')), 'local-test');
        console.log('PASS editor account-menu sign-out honors the existing leave confirmation');

        await page.goto(base + '/assessment/D1/M1/P1?draftId=42&keep=1', { waitUntil: "domcontentloaded" });
        await page.getByText('Describe your process', { exact: true }).waitFor();
        const answer = page.locator('textarea').first();
        holdSaves = true;
        await answer.fill('Unsaved assessment answer');
        await page.getByRole('button', { name: 'Adicionar ficheiro', exact: true }).click();
        await page.locator('dialog input[type=file]').setInputFiles({ name: 'pending-evidence.txt', mimeType: 'text/plain', buffer: Buffer.from('Original pending file bytes') });
        await page.locator('dialog input[type=date]').fill('2026-12-01');
        await page.locator('dialog').getByRole('button', { name: 'Adicionar evidência', exact: true }).click();
        await page.waitForFunction(() => document.body.textContent.includes('A guardar'));
        await page.waitForTimeout(1100);
        const saveCount = () => calls.filter(c => c[0] === 'PUT' && c[1].endsWith('/assessments/drafts/42')).length;
        assert.equal(saveCount(), 1);
        const loadedCount = calls.filter(c => c[0] === 'GET' && /assessments\/42$|maturity-model\/7$/.test(c[1])).length;
        await page.evaluate(() => window.l03Marker = 'assessment document');
        await page.getByRole('button', { name: 'Abrir menu do utilizador' }).click();
        await page.getByRole('button', { name: 'Definições', exact: true }).click();
        await dlg.getByRole('combobox').selectOption('en');
        await dlg.getByRole('button', { name: 'Guardar', exact: true }).click();
        await expect(dlg.locator('[aria-labelledby="settings-language"]').getByRole('status')).toHaveText('Language saved.');
        await page.keyboard.press('Escape');
        await expect(answer).toHaveValue('Unsaved assessment answer');
        await expect(page.getByText('pending-evidence.txt', { exact: true })).toBeVisible();
        assert.equal(await page.evaluate(() => window.l03Marker), 'assessment document');
        assert.equal(page.url(), base + '/assessment/D1/M1/P1?draftId=42&keep=1');
        assert.equal(saveCount(), 1);
        assert.equal(calls.filter(c => c[0] === 'GET' && /assessments\/42$|maturity-model\/7$/.test(c[1])).length, loadedCount);
        const upload = calls.find(c => c[0] === 'PUT' && c[1].endsWith('/assessments/drafts/42'))[2];
        assert.match(upload, /pending-evidence.txt/);
        assert.match(upload, /Original pending file bytes/);
        assert.match(upload, /Unsaved assessment answer/);
        holdSaves = false;
        delayedSaves.splice(0).forEach(resolve => resolve());
        await page.getByText(/^(All changes saved|Todas as alterações guardadas)$/).waitFor();
        console.log('PASS actual assessment answer, queued file bytes, in-flight autosave and URL/document survive language Save without refetch or duplicate save');
        sharedMode = true;
        await page.goto(base + '/assessment/D1/M1/P1?draftId=42&keep=1', { waitUntil: "domcontentloaded" });
        await page.getByText('Describe your process', { exact: true }).waitFor();
        await expect(answer).toBeEnabled();
        holdSaves = true;
        await answer.fill('Shared unsaved answer');
        await page.waitForTimeout(1200);
        const acquired = calls.filter(c => c[0] === 'POST' && c[1].endsWith('/practices/21/lease')).length;
        assert.equal(acquired, 1);
        assert.equal(calls.filter(c => c[0] === 'PUT' && c[1].endsWith('/practices/21')).length, 1);
        await page.getByRole('button', { name: 'Open user menu' }).click();
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await dlg.getByRole('combobox').selectOption('pt-PT');
        await dlg.getByRole('button', { name: 'Save', exact: true }).click();
        await expect(dlg.locator('[aria-labelledby="settings-language"]').getByRole('status')).toHaveText('Idioma guardado.');
        await page.keyboard.press('Escape');
        await expect(answer).toHaveValue('Shared unsaved answer');
        await expect(answer).toBeEnabled();
        assert.equal(calls.filter(c => c[0] === 'POST' && c[1].endsWith('/practices/21/lease')).length, acquired);
        assert.equal(calls.filter(c => c[1].endsWith('/lease/release')).length, 0);
        const sharedSave = calls.find(c => c[0] === 'PUT' && c[1].endsWith('/practices/21'));
        assert.match(sharedSave[2], /same-editing-token/);
        assert.match(sharedSave[2], /Shared unsaved answer/);
        holdSaves = false;
        delayedSaves.splice(0).forEach(resolve => resolve());
        await page.getByText(/^(All changes saved|Todas as alterações guardadas)$/).waitFor();
        console.log('PASS actual shared assessment retains lease token, editability and in-flight save; no acquisition or release on language change');
        await page.setViewportSize({ width: 360, height: 800 });
        await page.getByRole('button', { name: 'Abrir menu do utilizador' }).click();
        await page.getByRole('button', { name: 'Definições', exact: true }).click();
        await expect(dlg.getByRole('heading', { name: 'Definições', exact: true })).toBeVisible();
        for (let i = 0; i < 8; i++) {
            await page.keyboard.press('Tab');
            assert.equal(await dlg.evaluate(el => el.contains(document.activeElement)), true);
        }
        assert.equal(await dlg.evaluate(el => el.scrollWidth <= el.clientWidth), true);
        if (process.env.LANGUAGE_SETTINGS_SCREENSHOT)
            await page.screenshot({ path: process.env.LANGUAGE_SETTINGS_SCREENSHOT, fullPage: true });
        await page.keyboard.press('Escape');
        console.log('PASS Portuguese account Settings at 360px: no horizontal overflow; keyboard focus contained');
        holdSaves = true;
        await answer.fill('Save before signing out');
        await page.waitForTimeout(1200);
        await page.getByRole('button', { name: 'Abrir menu do utilizador' }).click();
        await page.getByRole('button', { name: 'Terminar sessão', exact: true }).click();
        assert.equal(await page.evaluate(() => localStorage.getItem('auth_token')), 'local-test');
        assert.equal(calls.filter(c => c[1].endsWith('/lease/release')).length, 0);
        holdSaves = false;
        delayedSaves.splice(0).forEach(resolve => resolve());
        await expect(page).toHaveURL(url => url.pathname === '/filipevm/' || url.pathname === '/filipevm/login');
        assert.equal(await page.evaluate(() => localStorage.getItem('auth_token')), null);
        await expect(page.getByRole('button', { name: 'Definições', exact: true })).toBeVisible();
        assert.equal(calls.filter(c => c[1].endsWith('/lease/release')).length, 1);
        assert.equal((await ctx.cookies()).find(c => c.name === 'maturity_locale').value, 'pt-PT');
        console.log('PASS shared assessment sign-out waits for pending save and lease release; language cookie survives logout');

        await page.goto(base + '/dashboard', { waitUntil: "networkidle" });
        await page.getByRole('button', { name: 'Abrir menu', exact: true }).click();
        const drawer = page.getByRole('dialog', { name: 'Navegação principal', exact: true });
        await drawer.getByRole('button', { name: 'Alex Morgan', exact: false }).click();
        await drawer.getByRole('button', { name: 'Definições', exact: true }).click();
        const nestedSettings = page.getByRole('dialog', { name: 'Definições', exact: true });
        await nestedSettings.getByRole('combobox').selectOption('en');
        await nestedSettings.getByRole('button', { name: 'Guardar', exact: true }).click();
        await expect(page.getByRole('dialog', { name: 'Settings', exact: true }).locator('[aria-labelledby="settings-language"]').getByRole('status')).toHaveText('Language saved.');
        await page.keyboard.press('Escape');
        const englishDrawer = page.getByRole('dialog', { name: 'Main navigation', exact: true });
        await expect(englishDrawer.getByRole('button', { name: 'Alex Morgan', exact: false })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('button', { name: 'Open menu', exact: true })).toBeFocused();
        console.log('PASS mobile sidebar and nested Settings retain focus and restore each trigger after saving');
        assert.deepEqual(errors, []);
        console.log('PASS no page/hydration errors');
    }
    finally {
        await browser.close();
    }
})().catch(e => { console.error(e); process.exit(1); });
