import type { Page } from "@playwright/test";
import { test, expect, type AssessmentApp } from "./assessment.fixture";
import en from "../../messages/en.json";
import pt from "../../messages/pt-PT.json";

const messages = { en, "pt-PT": pt };
const campaign = "draftId=41&campaignId=864&assignmentId=99";

async function auth(page: Page, app: AssessmentApp, nextCanRead = false) {
  const host = { ...app.user }, next = { ...host, id: 8, name: "Next respondent", email: "next@example.test",
    organizationId: nextCanRead ? host.organizationId : 2, organizationName: nextCanRead ? host.organizationName : "Another organization" };
  const calls: Array<{ path: string; method: string; authorization?: string }> = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.includes("/api/v1/")) calls.push({ path, method: request.method(), authorization: request.headers().authorization });
  });
  app.assessment.campaignId = 864; app.assessment.campaignParticipantId = 99; app.assessment.shared = true;
  await page.route("**/api/v1/auth/login", async route => {
    app.user = route.request().postDataJSON().email === next.email ? next : host;
    await route.fulfill({ json: { accessToken: `account-${app.user.id}`, refreshToken: `refresh-${app.user.id}` } });
  });
  await page.route("**/api/v1/assessments/41", route => app.user.id === next.id && !nextCanRead
    ? route.fulfill({ status: 403, json: { errorCode: "REQUEST_REJECTED", message: "Access denied." } }) : route.fallback());
  await page.route("**/api/v1/assessments/visible", route => app.user.id === next.id && !nextCanRead
    ? route.fulfill({ json: [] }) : route.fallback());
  return { calls, host, next };
}

async function signIn(page: Page, email: string, locale: keyof typeof messages = "en") {
  await page.locator("#email").fill(email); await page.locator("#password").fill("fixture-only-password");
  await page.getByRole("button", { name: messages[locale].auth.login.submit, exact: true }).click();
}
async function signOut(page: Page, locale: keyof typeof messages = "en", sidebarName?: string) {
  await page.getByRole("button", { name: sidebarName ? new RegExp(sidebarName) : messages[locale].navigation.openUserMenu, exact: !sidebarName }).first().click();
  await page.getByRole("button", { name: messages[locale].navigation.signOut, exact: true }).click();
}
async function becomeSignedOut(page: Page) {
  await page.goto("login");
  await page.evaluate(() => { localStorage.removeItem("assessment_test_token"); localStorage.removeItem("assessment_test_refresh_token"); });
}
const token = (page: Page) => page.evaluate(() => localStorage.getItem("assessment_test_token"));

for (const locale of ["en", "pt-PT"] as const) for (const width of [1440, 375]) {
  test(`ordinary campaign sign-out saves, releases and sends the next account to Home (${locale}, ${width})`, async ({ page, context, baseURL, assessmentApp: app }) => {
    const { calls, next } = await auth(page, app);
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`assessment/D1/M1/P1?${campaign}`);
    const radio = page.locator('[data-practice-key="practice-10"]').getByRole("radio").first();
    await expect(radio).toBeEnabled(); await radio.locator("..").click();
    await signOut(page, locale);
    await expect(page).toHaveURL(baseURL!.replace(/\/$/, ""));
    expect(await token(page)).toBeNull(); expect(app.releases).toContain(10);
    expect(app.assessment.questionEvaluations?.D1_M1_10_100.response).toBe(1);
    await page.getByRole("link", { name: messages[locale].auth.home.login, exact: true }).click();
    await expect(page).toHaveURL(baseURL + "login");
    const boundary = calls.length;
    await signIn(page, next.email, locale); await expect(page).toHaveURL(baseURL + "dashboard");
    await expect(page.getByRole("heading", { name: messages[locale].dashboard.home.nothingTitle })).toBeVisible();
    expect(calls.slice(boundary).filter(call => call.path.startsWith("/api/v1/assessments/41"))).toEqual([]);
    expect((await context.cookies()).find(cookie => cookie.name === "maturity_locale")?.value).toBe(locale);
    await page.reload(); await expect(page).toHaveURL(baseURL + "dashboard");
    if (width === 375) expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `../docs/smoke-test-2026-12-12/issue-4/fixed-home-${locale}-${width}.png`, fullPage: true });
  });
}

test("ordinary logout clears the return even for a colleague; a deliberate exact link still opens", async ({ page, baseURL, assessmentApp: app }) => {
  const { next } = await auth(page, app, true);
  await page.goto(`assessment?${campaign}`);
  await expect(page.getByRole("heading", { name: "Assessment review", exact: true })).toBeVisible();
  await signOut(page); await expect(page).toHaveURL(baseURL!.replace(/\/$/, ""));
  await page.getByRole("link", { name: "Login", exact: true }).click(); await signIn(page, next.email);
  await expect(page).toHaveURL(baseURL + "dashboard");
  await page.goto(`assessment?${campaign}`);
  await expect(page.getByRole("heading", { name: "Assessment review", exact: true })).toBeVisible();
});

test("signed-out practice bookmarks preserve the exact campaign destination through login", async ({ page, assessmentApp: app }) => {
  const { host } = await auth(page, app);
  await becomeSignedOut(page);
  await page.goto(`assessment/D1/M1/P1?${campaign}`);
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toContain(`/assessment/D1/M1/P1?${campaign}`);
  await signIn(page, host.email);
  await expect(page).toHaveURL(new RegExp(`/assessment/D1/M1/P1\\?${campaign}$`));
  await expect(page.locator('[data-practice-key="practice-10"]').getByRole("radio").first()).toBeEnabled();
});

test("expired sessions preserve the link; a different account gets recovery and can deliberately switch back", async ({ page, assessmentApp: app }) => {
  const { host, next } = await auth(page, app);
  let expired = true;
  await page.route("**/api/v1/assessments/41", route => expired ? route.fulfill({ status: 401, json: {} }) : route.fallback());
  await page.route("**/api/v1/auth/refresh", route => route.fulfill({ status: 401, json: {} }));
  await page.goto(`assessment/D1/M1/P1?${campaign}`);
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(`/assessment/D1/M1/P1?${campaign}`);
  expired = false;
  await signIn(page, next.email);
  const recovery = page.getByRole("alert").filter({ hasText: en.errors.assessmentAccountUnavailable });
  await expect(recovery).toBeVisible(); expect(app.lease).toBeNull();
  await page.getByRole("button", { name: en.assessment.anotherAccount, exact: true }).click();
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(`/assessment/D1/M1/P1?${campaign}`);
  await signIn(page, host.email);
  await expect(page.locator('[data-practice-key="practice-10"]').getByRole("radio").first()).toBeEnabled();
});

for (const locale of ["en", "pt-PT"] as const) for (const route of [
  "assessment?draftId=41", `assessment?${campaign}`, `assessment/D1/M1?${campaign}`,
  `assessment/D1/M1/P1?${campaign}`, `assessment?${campaign}&step=submission-review`,
]) {
  test(`denied link always shows recovery without loading model or editing (${locale}, ${route})`, async ({ page, context, baseURL, assessmentApp: app }) => {
    const { calls } = await auth(page, app);
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width: locale === "pt-PT" ? 375 : 1440, height: 900 });
    await page.route("**/api/v1/assessments/41", route => route.fulfill({ status: 403, json: { errorCode: "REQUEST_REJECTED" } }));
    await page.goto(route);
    const recovery = page.getByRole("alert").filter({ hasText: messages[locale].errors.assessmentAccountUnavailable });
    await expect(recovery).toBeVisible();
    await expect(page.getByRole("button", { name: messages[locale].assessment.anotherAccount, exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: messages[locale].assessment.tryAgain, exact: true })).toHaveCount(0);
    expect(calls.filter(call => call.path === "/api/v1/maturity-model/3" || call.path.includes("/lease") || call.path.endsWith("/submission-review"))).toEqual([]);
    await page.reload(); await expect(recovery).toBeVisible();
    if (route === `assessment/D1/M1/P1?${campaign}`) await page.screenshot({ path: `../docs/smoke-test-2026-12-12/issue-4/fixed-access-${locale}.png`, fullPage: true });
    await page.getByRole("button", { name: messages[locale].assessment.backHome, exact: true }).click();
    await expect(page).toHaveURL(baseURL + "dashboard");
  });
}

test("transient loads offer Retry and recover; missing and removed links have distinct explanations", async ({ page, assessmentApp: app }) => {
  await auth(page, app);
  let failure: { status: number; code?: string } | null = { status: 503, code: "REQUEST_REJECTED" };
  await page.route("**/api/v1/assessments/41", route => failure ? route.fulfill({ status: failure.status, json: { errorCode: failure.code } }) : route.fallback());
  await page.goto(`assessment?${campaign}`);
  await expect(page.getByRole("alert").filter({ hasText: en.errors.assessmentLoad })).toBeVisible();
  failure = null; await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Assessment review", exact: true })).toBeVisible();
  for (const [status, code, message] of [[404, "REQUEST_REJECTED", en.errors.assessmentNotAvailable],
    [403, undefined, en.errors.assessmentAccountUnavailable], [403, "CAMPAIGN_PARTICIPATION_INACTIVE", en.errors.campaignParticipationInactive]] as const) {
    failure = { status, code }; await page.reload();
    await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again", exact: true })).toHaveCount(0);
  }
});

test("failed practice saves keep the session and answer until sign-out can succeed", async ({ page, baseURL, assessmentApp: app }) => {
  await auth(page, app); app.failSaves = true;
  await page.goto(`assessment/D1/M1/P1?${campaign}`);
  const answer = page.locator('[data-practice-key="practice-10"]').getByRole("radio").first();
  await expect(answer).toBeEnabled(); await answer.locator("..").click(); await signOut(page);
  await expect(page.getByText("Changes not saved", { exact: true })).toBeVisible();
  expect(await token(page)).toBe("test"); expect(app.releases).toEqual([]); await expect(answer).toBeChecked();
  app.failSaves = false; await signOut(page); await expect(page).toHaveURL(baseURL!.replace(/\/$/, ""));
  expect(await token(page)).toBeNull(); expect(app.releases).toContain(10);
});

test("logout waits for an in-flight save and practice release", async ({ page, baseURL, assessmentApp: app }) => {
  await auth(page, app);
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/assessments/41/practices/10", async route => { await held; await route.fallback(); });
  await page.goto(`assessment/D1/M1/P1?${campaign}`);
  const answer = page.locator('[data-practice-key="practice-10"]').getByRole("radio").first();
  await expect(answer).toBeEnabled();
  const save = page.waitForRequest(request => request.method() === "PUT" && request.url().endsWith("/practices/10"));
  await answer.locator("..").click(); await save; await signOut(page);
  expect(await token(page)).toBe("test"); expect(app.releases).toEqual([]);
  release(); await expect(page).toHaveURL(baseURL!.replace(/\/$/, "")); expect(app.releases).toEqual([10]);
});

for (const path of ["organization", "curator/campaigns", "curator/assessment?draftId=41"]) {
  test(`protected and nested guards respect ordinary logout (${path})`, async ({ page, baseURL, assessmentApp: app }) => {
    await auth(page, app); app.user.role = "CURATOR";
    await page.route("**/api/v1/campaigns", route => route.fulfill({ json: [] }));
    await page.route("**/api/v1/assessments/pending", route => route.fulfill({ json: [] }));
    await page.route("**/api/v1/organizations/me/**", route => route.fulfill({ json: [] }));
    await page.goto(path);
    const sidebar = !path.startsWith("curator/assessment");
    if (sidebar) await expect(page.getByRole("button", { name: /Workspace Tester/ }).first()).toBeVisible();
    else await expect(page.getByRole("button", { name: "Open user menu", exact: true })).toBeVisible();
    await signOut(page, "en", sidebar ? "Workspace Tester" : undefined);
    await expect(page).toHaveURL(baseURL!.replace(/\/$/, "")); expect(await token(page)).toBeNull();
  });
}

for (const gate of ["password", "profile", "organization"] as const) {
  test(`generic Sign out clears an assessment destination from the ${gate} gate`, async ({ page, baseURL, assessmentApp: app }) => {
    await auth(page, app);
    if (gate === "password") app.user.passwordChangeRequired = true;
    else if (gate === "profile") app.user.profileCompletionRequired = true;
    else app.user.organizationAccess = "REQUESTED";
    await page.goto(`assessment?${campaign}`);
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(baseURL!.replace(/\/$/, "")); expect(await token(page)).toBeNull();
  });
}

test("unsafe return destinations fall back to Home", async ({ page, baseURL, assessmentApp: app }) => {
  const { host } = await auth(page, app);
  await becomeSignedOut(page);
  await page.goto("login?returnTo=https%3A%2F%2Foutside.example%2Fassessment");
  await signIn(page, host.email); await expect(page).toHaveURL(baseURL + "dashboard");
});
