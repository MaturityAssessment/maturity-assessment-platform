import { test, expect } from "./assessment.fixture";

for (const [locale, width] of [["en", 1440], ["pt-PT", 375]] as const) {
  test(`${locale}: organization directory lists records without users, supports search and recovers load failures`, async ({ page, context, baseURL, assessmentApp }) => {
    assessmentApp.user.role = "ADMIN";
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    await context.route("**/api/v1/admin/users", route => route.fulfill({ json: [] }));
    await context.route("**/api/v1/assessments/pending", route => route.fulfill({ json: [] }));
    const organizations = Array.from({ length: 55 }, (_, i) => ({ id: i + 1, name: `Organization ${String(i + 1).padStart(2, "0")}`, closed: i === 54 }));
    await context.route("**/api/v1/admin/member-imports/counts", route => route.fulfill({ json: [] }));
    await context.route("**/api/v1/admin/organizations/count", route => route.fulfill({ json: { total: organizations.length } }));
    let fail = true;
    await context.route("**/api/v1/admin/organizations", route => fail ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: organizations }));
    await page.goto("admin/users");
    await expect(page.getByRole("tab")).toHaveCount(4);
    await page.getByRole("tab", { name: locale === "en" ? "Users" : "Utilizadores", exact: true }).focus();
    await page.keyboard.press("End");
    const tab = page.getByRole("tab", { name: locale === "en" ? "Organizations" : "Organizações", exact: true });
    await expect(tab).toBeFocused(); await expect(tab).toHaveAttribute("aria-selected", "true");
    const panel = page.getByRole("tabpanel");
    const error = panel.getByRole("alert");
    await expect(error).toBeVisible();
    fail = false;
    await error.getByRole("button", { name: locale === "en" ? "Try again" : "Tentar novamente", exact: true }).click();
    await expect(panel.getByRole("row")).toHaveCount(56);
    const search = panel.getByRole("searchbox");
    await search.fill("oRGanization 55");
    await expect(panel.getByRole("row")).toHaveCount(2);
    await expect(panel.getByRole("row").filter({ hasText: "Organization 55" })).toContainText(locale === "en" ? "Closed" : "Encerrada");
    await search.fill("does not exist");
    await expect(panel.getByText(locale === "en" ? "No organizations match your search." : "Nenhuma organização corresponde à pesquisa.", { exact: true })).toBeVisible();
    await search.fill("Organization 01");
    await expect(panel.getByRole("row").filter({ hasText: "Organization 01" })).toContainText(locale === "en" ? "Open" : "Aberta");
    fail = true;
    await panel.getByRole("button", { name: locale === "en" ? "Refresh organizations" : "Atualizar organizações", exact: true }).click();
    await expect(error).toBeVisible();
    await expect(panel.getByRole("row").filter({ hasText: "Organization 01" })).toBeVisible();
    fail = false;
    await error.getByRole("button", { name: locale === "en" ? "Try again" : "Tentar novamente", exact: true }).click();
    await expect(error).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/organization-directory-${locale}.png`, fullPage: false, animations: "disabled" });
  });
}
