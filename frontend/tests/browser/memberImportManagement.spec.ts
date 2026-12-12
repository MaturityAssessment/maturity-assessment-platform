import { test, expect } from "./assessment.fixture";
import type { Page } from "@playwright/test";
import type { UserDTO } from "../../src/api/types";
import type { ImportBatch, ImportRow } from "../../src/api/memberImports";

test.use({ timezoneId: "UTC" });

const date = "2026-12-11T12:00:00Z";
const row = (n: number): ImportRow => ({ rowNumber: n, name: `Member ${n}`, email: `member${n}@example.test`, requestedAdmin: false,
  action: "CREATE", syntaxErrors: [], errors: [], expectedAccountId: null, expectedState: null, resultAccountId: null, membership: null, delivery: null });
const batch = (id: string, origin: ImportBatch["origin"], status: ImportBatch["status"]): ImportBatch => ({
  id, origin, status, previousBatchId: null, organizationId: 1, organizationName: id === "submitted" ? "Submitted organization" : id === "draft" ? "Draft organization" : "Completed organization",
  initiatorId: 7, initiatorName: "Organization owner", revision: 2, consentActorId: origin === "ORGANIZATION_ADMIN" ? 7 : null, consentAt: date,
  decisionActorId: null, decisionAt: date, decisionReason: null, createdAt: date, errors: [], rows: [row(2), row(3)],
});
async function management(page: Page, user: UserDTO) {
  user.role = "ADMIN";
  const accounts: UserDTO[] = [user,
    { ...user, id: 8, role: "USER", name: "Registration request", email: "pending@example.test", approvalStatus: "PENDING", organizationAccess: "REQUESTED" },
    { ...user, id: 9, role: "USER", name: "Imported member", email: "imported@example.test", memberImportBatchId: "completed", organizationAccess: "REQUESTED" },
  ];
  const lists = [batch("submitted", "ORGANIZATION_ADMIN", "SUBMITTED"), batch("draft", "PLATFORM_ADMIN", "DRAFT"), batch("completed", "PLATFORM_ADMIN", "APPLIED")];
  lists[2].rows = [{ ...row(2), resultAccountId: 9, membership: "REQUESTED", delivery: "EXPIRED" }, { ...row(3), resultAccountId: 10, membership: "ACTIVE", delivery: "FAILED" }];
  const state = { failLoad: false, stale: false, calls: [] as { path: string; body: Record<string, unknown> }[] };
  await page.context().route("**/api/v1/**", async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname, method = request.method();
    if (path === "/api/v1/assessments/pending") return route.fulfill({ json: [] });
    if (path === "/api/v1/admin/users" && method === "GET") return route.fulfill({ json: accounts });
    if (path === "/api/v1/admin/users" && method === "POST") {
      const body = request.postDataJSON(); const created = { ...user, ...body, id: 30, role: "USER", organizationAccess: "REQUESTED" } as UserDTO;
      accounts.push(created); return route.fulfill({ json: created });
    }
    if (path === "/api/v1/admin/users/8/approve") { accounts[1].approvalStatus = "APPROVED"; return route.fulfill({ json: accounts[1] }); }
    if (path === "/api/v1/admin/users/8/reject") { accounts[1].approvalStatus = "REJECTED"; return route.fulfill({ json: {} }); }
    if (path === "/api/v1/admin/organizations/count") return route.fulfill({ json: { total: 4 } });
    if (path === "/api/v1/admin/member-imports/counts") {
      const counts = new Map<string, { status: ImportBatch["status"]; origin: ImportBatch["origin"]; count: number }>();
      for (const item of lists) {
        const key = `${item.status}:${item.origin}`;
        const entry = counts.get(key) ?? { status: item.status, origin: item.origin, count: 0 };
        entry.count++; counts.set(key, entry);
      }
      return route.fulfill({ json: [...counts.values()] });
    }
    if (path === "/api/v1/admin/member-imports") {
      if (state.failLoad) return route.fulfill({ status: 500, json: {} });
      return route.fulfill({ json: lists.filter(item => (!url.searchParams.get("status") || item.status === url.searchParams.get("status")) && (!url.searchParams.get("origin") || item.origin === url.searchParams.get("origin"))).slice(Number(url.searchParams.get("offset") || 0), Number(url.searchParams.get("offset") || 0) + 100) });
    }
    const item = lists.find(item => path === `/api/v1/member-imports/${item.id}`);
    if (item) return route.fulfill({ json: item });
    if (path === "/api/v1/auth/organizations") return route.fulfill({ json: [{ id: 1, name: "Test organization" }] });
    if (path === "/api/v1/maturity-model") return route.fulfill({ json: [] });
    if (path === "/api/v1/admin/users/9/reset-password") {
      state.calls.push({ path, body: {} }); return route.fulfill({ status: 204 });
    }
    const command = path.match(/^\/api\/v1\/(?:admin\/)?member-imports\/([^/]+)\/(accept|reject|refresh|retry-delivery)$/);
    if (command) {
      const target = lists.find(item => item.id === command[1])!;
      const body = request.postDataJSON(); state.calls.push({ path, body });
      expect(body.revision).toBe(target.revision);
      if (command[2] === "accept" && state.stale) return route.fulfill({ status: 409, json: { errorCode: "IMPORT_STALE", preview: { ...target, rows: [{ ...row(2), action: "SKIP_EXISTING", expectedAccountId: 11, expectedState: "APPROVED/ACTIVE/false" }, row(3)] } } });
      if (command[2] === "accept") { expect(body.operationKey).toMatch(/^[a-f0-9-]{36}$/); target.status = "APPLIED"; target.rows = target.rows.map(row => ({ ...row, delivery: "QUEUED", membership: "ACTIVE" })); target.revision++; }
      if (command[2] === "reject") { expect(body.reason).toBe("Please correct the list"); target.status = "REJECTED"; target.decisionReason = String(body.reason); target.revision++; }
      if (command[2] === "refresh") { target.status = "CANCELLED"; const refreshed = { ...target, id: "refreshed", previousBatchId: target.id, status: "DRAFT" as const, revision: target.revision + 1 }; lists.push(refreshed); return route.fulfill({ json: refreshed }); }
      if (command[2] === "retry-delivery") { expect(body).toEqual({ revision: target.revision }); target.rows = target.rows.map(row => row.delivery === "FAILED" ? { ...row, delivery: "QUEUED" } : row); }
      return route.fulfill({ json: target });
    }
    return route.fallback();
  });
  return { accounts, lists, state };
}
const text = (locale: string, en: string, pt: string) => locale === "en" ? en : pt;
async function imports(page: Page, locale: string) {
  await page.getByRole("tab", { name: text(locale, "Member imports", "Importações de membros"), exact: true }).click();
}
async function open(page: Page, id: string, locale: string) {
  await page.locator(`[data-import-batch="${id}"]`).getByRole("button", { name: text(locale, "View list", "Ver lista"), exact: true }).click();
  return page.getByRole("dialog");
}

for (const [locale, width] of [["en", 1440], ["pt-PT", 375]] as const) {
  test(`${locale}: tab counts and status/source filters cover the full history beyond the first page`, async ({ page, context, baseURL, assessmentApp }) => {
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    const app = await management(page, assessmentApp.user);
    for (let n = 0; n < 125; n++) app.lists.push({ ...batch(`platform-${n}`, "PLATFORM_ADMIN", "APPLIED"), organizationName: `Platform organization ${n}` });
    app.lists.push({ ...batch("older-organization", "ORGANIZATION_ADMIN", "SUBMITTED"), organizationName: "Older organization submission" });
    await page.goto("admin/users");
    const importsTab = page.getByRole("tab", { name: text(locale, "Member imports", "Importações de membros"), exact: true });
    await expect(importsTab).toHaveAccessibleDescription(text(locale, "2 member lists awaiting approval", "2 listas de membros a aguardar aprovação"));
    await expect(page.getByRole("tab", { name: text(locale, "Users", "Utilizadores"), exact: true })).toHaveAccessibleDescription(text(locale, "3 users in total", "3 utilizadores no total"));
    await expect(page.getByRole("tab", { name: text(locale, "Organizations", "Organizações"), exact: true })).toHaveAccessibleDescription(text(locale, "4 organizations in total", "4 organizações no total"));
    await importsTab.click();
    await expect(page.locator("[data-import-batch]")).toHaveCount(100);
    const source = page.getByRole("combobox", { name: text(locale, "Import source", "Origem da importação"), exact: true });
    const status = page.getByRole("combobox", { name: text(locale, "Import status", "Estado da importação"), exact: true });
    await expect(status.locator('option[value="ALL"]')).toContainText("129");
    await source.selectOption("ORGANIZATION_ADMIN");
    await expect(page.locator("[data-import-batch]")).toHaveCount(2);
    await expect(page.locator('[data-import-batch="older-organization"]')).toBeVisible();
    await expect(status.locator('option[value="SUBMITTED"]')).toContainText("(2)");
    await expect(status.locator('option[value="APPLIED"]')).toContainText("(0)");
    await status.selectOption("SUBMITTED");
    await source.selectOption("PLATFORM_ADMIN");
    await expect(page.locator("[data-import-batch]")).toHaveCount(0);
    await status.selectOption("APPLIED");
    await expect(page.locator("[data-import-batch]")).toHaveCount(100);
    await expect(status.locator('option[value="APPLIED"]')).toContainText("(126)");
    await page.getByRole("button", { name: text(locale, "Load older lists", "Carregar listas anteriores"), exact: true }).click();
    await expect(page.locator("[data-import-batch]")).toHaveCount(126);
    await expect(importsTab).toHaveAccessibleDescription(text(locale, "2 member lists awaiting approval", "2 listas de membros a aguardar aprovação"));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/import-filters-counts-${locale}.png`, fullPage: false, animations: "disabled" });
  });
  test(`${locale}: compact import history shows separate creation and processing dates with full year and minutes`, async ({ page, context, baseURL, assessmentApp }) => {
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    const app = await management(page, assessmentApp.user);
    const completed = batch("delivered", "PLATFORM_ADMIN", "APPLIED");
    completed.organizationName = "Delivered organization";
    completed.createdAt = "2026-12-10T09:08:00Z";
    completed.decisionAt = "2026-12-11T17:45:00Z";
    completed.rows = [{ ...row(2), membership: "ACTIVE", delivery: "SENT" }];
    app.lists.push(completed, batch("rejected", "ORGANIZATION_ADMIN", "REJECTED"), batch("cancelled", "PLATFORM_ADMIN", "CANCELLED"));
    await page.goto("admin/users"); await imports(page, locale);
    await expect(page.getByRole("tabpanel").getByRole("table")).toBeVisible();
    const finished = page.locator('[data-import-batch="delivered"]');
    await expect(finished.locator("time")).toHaveCount(2);
    await expect(finished.locator("time").nth(0)).toHaveAttribute("datetime", "2026-12-10T09:08:00Z");
    await expect(finished.locator("time").nth(0)).toContainText("2026");
    await expect(finished.locator("time").nth(0)).toContainText("09:08");
    await expect(finished.locator("time").nth(1)).toHaveAttribute("datetime", "2026-12-11T17:45:00Z");
    await expect(finished.locator("time").nth(1)).toContainText("17:45");
    await expect(page.locator('[data-import-batch="draft"]').locator("time")).toHaveCount(1);
    await expect(page.locator('[data-import-batch="completed"]')).toContainText(text(locale, "1 failed email", "1 email falhado"));
    await expect(page.locator('[data-import-batch="completed"]')).toContainText(text(locale, "1 expired setup", "1 configuração expirada"));
    await page.getByRole("region", { name: text(locale, "Member import lists", "Listas de importação de membros"), exact: true }).scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/compact-member-imports-${locale}.png`, fullPage: true, animations: "disabled" });
  });
  test(`${locale}: directory and onboarding separate account actions from individual decisions`, async ({ page, context, baseURL, assessmentApp }) => {
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    await management(page, assessmentApp.user); await page.goto("admin/users");
    await expect(page.getByRole("tab")).toHaveCount(4);
    await expect(page.getByRole("row").filter({ hasText: "imported@example.test" })).toBeVisible();
    await page.getByRole("button", { name: text(locale, "Platform approval explained", "Explicação da aprovação da plataforma"), exact: true }).focus();
    await expect(page.getByRole("tooltip").filter({ hasText: text(locale, "Platform approval is granted", "A aprovação da plataforma é concedida") })).toBeVisible();
    await page.getByRole("button", { name: text(locale, "Organization access explained", "Explicação do acesso à organização"), exact: true }).focus();
    await expect(page.getByRole("tooltip").filter({ hasText: text(locale, "An organization administrator grants access", "Um administrador da organização concede acesso") })).toBeVisible();
    await expect(page.getByRole("button", { name: /^(Approve access|Aprovar acesso)/ })).toHaveCount(0);
    await page.getByRole("button", { name: text(locale, "Review registration", "Rever registo"), exact: true }).click();
    await expect(page.getByRole("button", { name: text(locale, "Create user", "Criar utilizador"), exact: true })).toHaveCount(1);
    await page.getByRole("button", { name: /pending@example.test/ }).filter({ has: page.locator("svg.lucide-check") }).click();
    await expect(page.getByRole("row").filter({ hasText: "pending@example.test" })).toHaveCount(0);
    await page.getByRole("button", { name: text(locale, "Clear filters", "Limpar filtros"), exact: true }).click();
    await page.getByRole("button", { name: new RegExp(text(locale, "^Approved", "^Aprovados")) }).click();
    await expect(page.getByRole("row").filter({ hasText: "pending@example.test" })).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "imported@example.test" })).toHaveCount(0);
    await page.getByRole("row").filter({ hasText: "pending@example.test" }).getByRole("button", { name: text(locale, "View user", "Ver utilizador") }).click();
    await expect(page.getByRole("tab", { name: text(locale, "Users", "Utilizadores"), exact: true })).toHaveAttribute("aria-selected", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/user-management-directory-${locale}.png`, fullPage: false, animations: "disabled" });
  });
  test(`${locale}: import history errors can be retried and completed lists recover failed or expired emails`, async ({ page, context, baseURL, assessmentApp }) => {
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    const app = await management(page, assessmentApp.user); app.state.failLoad = true;
    await page.goto("admin/users"); await imports(page, locale);
    const alert = page.getByRole("alert").filter({ hasText: text(locale, "Member lists could not be loaded", "Não foi possível carregar as listas de membros") });
    await expect(alert).toBeVisible();
    await expect(page.getByText(text(locale, "No imports yet.", "Ainda não existem importações."), { exact: true })).toHaveCount(0);
    app.state.failLoad = false; await alert.getByRole("button", { name: text(locale, "Try again", "Tentar novamente"), exact: true }).click();
    await expect(page.locator("[data-import-batch]")).toHaveCount(3);
    await page.getByRole("combobox", { name: text(locale, "Import status", "Estado da importação") }).selectOption("APPLIED");
    await expect(page.locator("[data-import-batch]")).toHaveCount(1);
    const dialog = await open(page, "completed", locale);
    const retry = dialog.getByRole("button", { name: text(locale, "Retry failed emails", "Repetir emails falhados"), exact: true });
    await retry.focus();
    await expect(page.getByRole("tooltip")).toContainText(text(locale, "Retries failed emails using the original credentials", "Repete emails falhados com as credenciais originais"));
    await retry.click();
    await expect(dialog.getByRole("status")).toContainText(text(locale, "queued for retry", "em fila para nova tentativa"));
    expect(app.state.calls).toHaveLength(1);
    await expect(retry).toBeDisabled();
    await retry.locator("..").focus();
    await expect(page.getByRole("tooltip")).toContainText(text(locale, "Expired setup requires an explicit password reset", "A configuração expirada exige uma reposição explícita"));
    await page.keyboard.press("Tab");
    await page.screenshot({ path: `/tmp/user-management-delivery-${locale}.png`, fullPage: false, animations: "disabled" });
    await dialog.getByRole("button", { name: text(locale, "Reset expired password", "Repor palavra-passe expirada"), exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("imported@example.test");
    expect(app.state.calls).toHaveLength(1); // Opening reset never sends it without confirmation.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
  test(`${locale}: submitted lists require fresh organization review after a change and remain refreshable`, async ({ page, context, baseURL, assessmentApp }) => {
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    const app = await management(page, assessmentApp.user); app.state.stale = true;
    await page.goto("admin/users"); await imports(page, locale);
    const dialog = await open(page, "submitted", locale);
    const approve = dialog.getByRole("button", { name: new RegExp(text(locale, "^Approve list and add", "^Aprovar lista e adicionar")) });
    await approve.click();
    await expect(dialog.getByText(text(locale, "A current administrator", "Um administrador atual"), { exact: false })).toBeVisible();
    await expect(approve).toBeDisabled();
    await dialog.getByRole("button", { name: text(locale, "Refresh status", "Atualizar estado"), exact: true }).click();
    await expect(approve).toBeDisabled();
    app.lists[0].status = "CANCELLED"; app.lists[0].decisionReason = "REPLACED_OR_CANCELLED"; app.lists[0].revision++;
    await dialog.getByRole("button", { name: text(locale, "Refresh status", "Atualizar estado"), exact: true }).click();
    await expect(approve).toHaveCount(0);
    await expect(dialog.getByText(text(locale, "Cancelled", "Cancelada"), { exact: true })).toBeVisible();
  });
  test(`${locale}: platform draft history can resume approval and submitted lists can be rejected`, async ({ page, context, baseURL, assessmentApp }) => {
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    const app = await management(page, assessmentApp.user);
    await page.goto("admin/users"); await imports(page, locale);
    let dialog = await open(page, "draft", locale);
    await dialog.getByRole("button", { name: text(locale, "Add 2 members", "Adicionar 2 membros"), exact: true }).click();
    await expect(dialog.getByRole("heading", { level: 3 })).toContainText("Draft organization");
    await dialog.getByRole("button", { name: text(locale, "Done", "Concluir"), exact: true }).click();
    dialog = await open(page, "submitted", locale);
    await dialog.getByRole("button", { name: text(locale, "Reject list", "Rejeitar lista"), exact: true }).click();
    const reject = dialog.getByRole("button", { name: text(locale, "Reject list", "Rejeitar lista"), exact: true });
    await expect(reject).toBeDisabled();
    await dialog.getByRole("textbox").fill("Please correct the list"); await reject.click();
    await expect(dialog.getByText(text(locale, "Rejected", "Rejeitada"), { exact: true })).toBeVisible();
    await expect(page.getByRole("tab", { name: text(locale, "Member imports", "Importações de membros"), exact: true })).toHaveAccessibleDescription(text(locale, "0 member lists awaiting approval", "0 listas de membros a aguardar aprovação"));
    expect(app.state.calls.map(call => call.path.split("/").at(-1))).toEqual(["accept", "reject"]);
  });
}

test("older import pages remain reachable and failed reloads preserve loaded history", async ({ page, assessmentApp }) => {
  const app = await management(page, assessmentApp.user);
  for (let n = 0; n < 100; n++) app.lists.push({ ...batch(`older-${n}`, "PLATFORM_ADMIN", "APPLIED"), organizationName: `Older organization ${n}` });
  const offsets: number[] = [];
  let fail = false;
  await page.context().route("**/api/v1/admin/member-imports**", route => {
    if (new URL(route.request().url()).pathname.endsWith("/counts")) return route.fallback();
    const offset = Number(new URL(route.request().url()).searchParams.get("offset")); offsets.push(offset);
    return fail ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: app.lists.slice(offset, offset + 100) });
  });
  await page.goto("admin/users");
  const users = page.getByRole("tab", { name: "Users", exact: true });
  await users.focus(); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Member imports", exact: true })).toBeFocused();
  await expect(page.locator("[data-import-batch]")).toHaveCount(100);
  await page.getByRole("button", { name: "Load older lists", exact: true }).click();
  await expect(page.locator("[data-import-batch]")).toHaveCount(103);
  expect(offsets).toEqual([0, 100]);
  fail = true; await page.getByRole("button", { name: "Refresh lists", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Member lists could not be loaded" })).toBeVisible();
  await expect(page.locator("[data-import-batch]")).toHaveCount(103);
});

test("a changed platform draft can be rechecked and approved as a new reviewed version", async ({ page, assessmentApp }) => {
  const app = await management(page, assessmentApp.user); app.state.stale = true;
  await page.goto("admin/users"); await imports(page, "en");
  const dialog = await open(page, "draft", "en");
  await dialog.getByRole("button", { name: "Add 2 members", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Add 1 member", exact: true })).toBeDisabled();
  app.state.stale = false;
  await dialog.getByRole("button", { name: "Recheck list", exact: true }).click();
  await dialog.getByRole("button", { name: "Add 2 members", exact: true }).click();
  expect(app.state.calls.map(call => call.path.split("/").at(-1))).toEqual(["accept", "refresh", "accept"]);
  expect(app.state.calls[2].body.revision).toBe(3);
});

test("individual creation opens its onboarding flow and returns the created account to Users", async ({ page, assessmentApp }) => {
  await management(page, assessmentApp.user);
  await page.goto("admin/users");
  await page.getByRole("button", { name: "Create user", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(page.getByRole("tab", { name: /^Account onboarding/ })).toHaveAttribute("aria-selected", "true");
  await dialog.getByLabel("Name", { exact: true }).fill("Created individually");
  await dialog.getByLabel("Email", { exact: true }).fill("created@example.test");
  await dialog.getByRole("combobox").fill("Test organization");
  await page.getByRole("option", { name: "Test organization", exact: true }).click();
  await dialog.getByRole("button", { name: "Create and email password", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Users", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("row").filter({ hasText: "created@example.test" })).toBeVisible();
});
