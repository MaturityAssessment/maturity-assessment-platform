import { test, expect, type Browser, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";

const live = Boolean(process.env.MEMBER_IMPORT_BROWSER);
test.describe.configure({ mode: "serial" });
test.skip(!live, "Requires the opt-in disposable MemberImportBrowserServerTest HTTP harness");
const backend = "http://127.0.0.1:58086";
type Fixture = { platformToken: string; adminToken: string; adminId: number; backupToken: string; organizationId: number; organizationName: string };
async function actor(browser: Browser, baseURL: string, token: string, locale: string, width: number) {
  const context = await browser.newContext({ baseURL, viewport: { width, height: 900 } });
  await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL }]);
  await context.addInitScript(token => { localStorage.setItem("assessment_test_token", token); localStorage.setItem("assessment_test_refresh_token", "test"); }, token);
  await context.route("**/api/v1/**", async route => { const url = new URL(route.request().url()); const response = await route.fetch({ url: `${backend}${url.pathname}${url.search}`, headers: { ...route.request().headers(), origin: "http://localhost:3000" } }); await route.fulfill({ response }); });
  const page = await context.newPage();return { context, page };
}
function workbook(rows: (string | boolean)[][]) {
  const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["name", "email", "is_admin"], ...rows]), "Members");
  return { name: "members.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer };
}
const text = (locale: string, en: string, pt: string) => locale === "en" ? en : pt;
async function open(page: Page, locale: string) { await page.getByRole("button", { name: text(locale, "Import members", "Importar membros"), exact: true }).click(); return page.getByRole("dialog"); }
// The review shows a table on wider screens and one card per row on phones.
const memberRow = (panel: Locator, value: string) => panel.getByRole("row").or(panel.getByRole("listitem")).filter({ hasText: value });
const accept = (locale: string) => locale === "en" ? /^(Add \d+ members?|Create .+ and add \d+ members?)$/ : /^(Adicionar \d+ membros?|Criar .+ e adicionar \d+ membros?)$/;

for (const [locale, width] of [["en", 1440], ["pt-PT", 375]] as const) {
  test(`${locale}: real organization upload, platform whole-list review and retained membership status (${width}px)`, async ({ browser, baseURL }) => {
    const fixture: Fixture = JSON.parse(readFileSync("/tmp/member-import-browser.json", "utf8"));
    const owner = await actor(browser, baseURL!, fixture.adminToken, locale, width), platform = await actor(browser, baseURL!, fixture.platformToken, locale, width);
    const email = `org-${crypto.randomUUID()}@example.test`;
    try {
      await owner.page.goto("organization/people"); const panel = await open(owner.page, locale);
      await panel.getByLabel(text(locale, "Members file", "Ficheiro de membros")).setInputFiles(workbook([["Reviewed organization member", email, false]]));
      await panel.getByRole("button", { name: text(locale, "Review list", "Rever lista"), exact: true }).click();
      await expect(panel.getByText(email, { exact: true })).toBeVisible();await expect(panel.getByRole("button", { name: text(locale, "Submit for approval", "Submeter para aprovação") })).toBeEnabled();
      const submit = owner.page.waitForResponse(r => r.url().endsWith("/submit"));await panel.getByRole("button", { name: text(locale, "Submit for approval", "Submeter para aprovação") }).click();const submitted = await (await submit).json();
      await expect(panel.getByText(text(locale, "Awaiting approval", "A aguardar aprovação"), { exact: true })).toBeVisible();
      // Each submitted batch is reviewed through Member imports, separate from individual registrations.
      await platform.page.goto("admin/users");await platform.page.getByRole("tab", { name: text(locale, "Member imports", "Importações de membros"), exact: true }).click();
      const pending = platform.page.locator(`[data-import-batch="${submitted.id}"]`);await expect(pending).toContainText(fixture.organizationName);
      await pending.getByRole("button", { name: text(locale, "View list", "Ver lista") }).click();
      await expect(platform.page.getByText(email, { exact: true })).toBeVisible();
      await platform.page.getByRole("dialog").getByRole("button", { name: new RegExp(text(locale, "^Approve list and add", "^Aprovar lista e adicionar")) }).click();
      await expect(platform.page.getByRole("status")).toContainText(text(locale, "added to", "adicionado a"));await platform.page.getByRole("dialog").getByRole("button", { name: text(locale, "Done", "Concluir"), exact: true }).click();
      await panel.getByRole("button", { name: text(locale, "Refresh status", "Atualizar estado"), exact: true }).click();
      await expect(panel.getByRole("heading", { level: 3 })).toContainText(text(locale, "added to", "adicionado a"));
      const row = memberRow(panel, email);await expect(row).toContainText(text(locale, "Active", "Ativo"));await expect(row).toContainText(text(locale, "Queued", "Em fila"));
    } finally { await owner.context.close(); await platform.context.close(); }
  });
  test(`${locale}: real platform import requests explicit receiving-admin consent and new organization admin validation (${width}px)`, async ({ browser, baseURL }) => {
    const fixture: Fixture = JSON.parse(readFileSync("/tmp/member-import-browser.json", "utf8"));const platform = await actor(browser, baseURL!, fixture.platformToken, locale, width), owner = await actor(browser, baseURL!, fixture.adminToken, locale, width);
    const email = `platform-${crypto.randomUUID()}@example.test`;
    try {
      await platform.page.goto("admin/users");const panel = await open(platform.page, locale);
      await panel.getByRole("combobox").fill(fixture.organizationName);await platform.page.getByRole("option", { name: fixture.organizationName, exact: true }).click();
      await panel.getByRole("button", { name: text(locale, "Next", "Seguinte"), exact: true }).click();
      await panel.getByLabel(text(locale, "Members file", "Ficheiro de membros")).setInputFiles(workbook([["Requested administrator", email, true]]));
      await panel.getByRole("button", { name: text(locale, "Review list", "Rever lista"), exact: true }).click();await panel.getByRole("button", { name: accept(locale) }).click();
      await expect(panel).toBeHidden();await expect(platform.page.getByRole("status")).toContainText(text(locale, "added to", "adicionado a"));
      await platform.page.getByRole("tab", { name: text(locale, "Users", "Utilizadores"), exact: true }).click();await expect(platform.page.getByRole("row").filter({ hasText: email })).toBeVisible();
      await owner.page.goto("organization/people");const person = owner.page.getByRole("row").filter({ hasText: email });await expect(person).toContainText(text(locale, "administrator approval requested", "aprovação de administrador pedida"));
      await person.getByRole("button", { name: text(locale, "Give access and administrator role", "Dar acesso e função de administrador") }).click();await expect(person).toContainText(text(locale, "Administrator", "Administrador"));
      await open(platform.page, locale);await panel.getByRole("radio", { name: text(locale, "New", "Nova"), exact: true }).check({ force: true });
      await panel.getByRole("textbox").fill(`Browser new organization ${crypto.randomUUID()}`);await panel.getByRole("button", { name: text(locale, "Next", "Seguinte"), exact: true }).click();
      await panel.getByLabel(text(locale, "Members file", "Ficheiro de membros")).setInputFiles(workbook([["Missing admin", `new-${crypto.randomUUID()}@example.test`, false]]));
      await panel.getByRole("button", { name: text(locale, "Review list", "Rever lista"), exact: true }).click();await expect(panel.getByRole("alert")).toContainText(text(locale, "requires at least one valid new administrator", "exige pelo menos um novo administrador válido"));await expect(panel.getByRole("button", { name: accept(locale) })).toBeDisabled();
      await panel.getByRole("button", { name: text(locale, "Upload corrected file", "Carregar ficheiro corrigido") }).click();
      const initialEmail = `initial-${crypto.randomUUID()}@example.test`;
      await panel.getByLabel(text(locale, "Members file", "Ficheiro de membros")).setInputFiles(workbook([["Initial administrator", initialEmail, true]]));
      await panel.getByRole("button", { name: text(locale, "Review list", "Rever lista"), exact: true }).click();
      await panel.getByRole("button", { name: accept(locale) }).click();
      await expect(panel).toBeHidden();await platform.page.getByRole("tab", { name: text(locale, "Users", "Utilizadores"), exact: true }).click();await expect(platform.page.getByRole("row").filter({ hasText: initialEmail })).toBeVisible();
      expect(await platform.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      if (width === 375) await platform.page.screenshot({ path: "/tmp/member-import-mobile.png", fullPage: true });
    } finally { await owner.context.close(); await platform.context.close(); }
  });
  test(`${locale}: real row errors keep source numbers and corrected drafts can be submitted and cancelled`, async ({ browser, baseURL }) => {
    const fixture: Fixture = JSON.parse(readFileSync("/tmp/member-import-browser.json", "utf8"));const owner = await actor(browser, baseURL!, fixture.adminToken, locale, width);
    const email = `correction-${crypto.randomUUID()}@example.test`;
    try {
      await owner.page.goto("organization/people");const panel = await open(owner.page, locale);
      await panel.getByLabel(text(locale, "Members file", "Ficheiro de membros")).setInputFiles(workbook([["Nomination", email, true], ["Duplicate", email.toUpperCase(), false]]));
      await panel.getByRole("button", { name: text(locale, "Review list", "Rever lista"), exact: true }).click();
      const summary = panel.getByRole("alert");await expect(summary).toBeFocused();
      await expect(memberRow(panel, "Nomination")).toContainText(text(locale, "cannot nominate administrators", "não podem nomear administradores"));
      await expect(memberRow(panel, "Duplicate")).toContainText(text(locale, "multiple rows", "várias linhas"));
      await expect(panel.getByRole("button", { name: text(locale, "Submit for approval", "Submeter para aprovação") })).toBeDisabled();
      await panel.getByRole("button", { name: text(locale, "Upload corrected file", "Carregar ficheiro corrigido") }).click();
      await panel.getByLabel(text(locale, "Members file", "Ficheiro de membros")).setInputFiles(workbook([["Corrected", email, false]]));
      await panel.getByRole("button", { name: text(locale, "Review list", "Rever lista"), exact: true }).click();
      await panel.getByRole("button", { name: text(locale, "Submit for approval", "Submeter para aprovação") }).click();
      await panel.getByRole("button", { name: text(locale, "Withdraw", "Retirar"), exact: true }).click();
      await expect(panel.getByText(text(locale, "Cancelled", "Cancelada"), { exact: true })).toBeVisible();
    } finally { await owner.context.close(); }
  });

  test(`${locale}: demotion and restoration leave old consent cancelled until a fresh submission`, async ({ browser, baseURL }) => {
    const fixture: Fixture = JSON.parse(readFileSync("/tmp/member-import-browser.json", "utf8"));const owner = await actor(browser, baseURL!, fixture.adminToken, locale, width);
    try {
      await owner.page.goto("organization/people");const panel = await open(owner.page, locale);
      await panel.getByLabel(text(locale, "Members file", "Ficheiro de membros")).setInputFiles(workbook([["Consent review", `consent-${crypto.randomUUID()}@example.test`, false]]));
      await panel.getByRole("button", { name: text(locale, "Review list", "Rever lista"), exact: true }).click();
      const response = owner.page.waitForResponse(r => r.url().endsWith("/submit"));
      await panel.getByRole("button", { name: text(locale, "Submit for approval", "Submeter para aprovação") }).click();const submitted = await (await response).json();
      for (const administrator of [false, true]) {
        const changed = await owner.context.request.patch(`${backend}/api/v1/organizations/me/members/${fixture.adminId}`, { headers: { Authorization: `Bearer ${fixture.backupToken}` }, data: { administrator } });expect(changed.ok()).toBe(true);
      }
      const denied = await owner.context.request.post(`${backend}/api/v1/admin/member-imports/${submitted.id}/accept`, { headers: { Authorization: `Bearer ${fixture.platformToken}` }, data: { revision: submitted.revision, operationKey: crypto.randomUUID() } });
      expect(denied.status()).toBe(409);expect((await denied.json()).errorCode).toBe("IMPORT_CONSENT_REQUIRED");
      await panel.getByRole("button", { name: text(locale, "Refresh status", "Atualizar estado"), exact: true }).click();
      await expect(panel.getByText(text(locale, "Cancelled", "Cancelada"), { exact: true })).toBeVisible();
      await expect(panel.getByText(text(locale, "Organization administrator consent was revoked.", "O consentimento do administrador foi revogado."), { exact: false })).toBeVisible();
      await panel.getByRole("button", { name: text(locale, "Recheck list", "Rever lista atualizada"), exact: true }).click();
      await expect(panel.getByRole("list", { name: text(locale, "Import steps", "Passos da importação") })).toBeVisible();
      await panel.getByRole("button", { name: text(locale, "Submit for approval", "Submeter para aprovação") }).click();
      await expect(panel.getByText(text(locale, "Awaiting approval", "A aguardar aprovação"), { exact: true })).toBeVisible();
    } finally { await owner.context.close(); }
  });

}
