import { test, expect } from "@playwright/test";

for (const locale of ["en", "pt-PT"]) {
  test(`${locale}: pending account browses models and settings while assessment and editor bookmarks stay guarded`, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await context.addInitScript(() => {
      localStorage.setItem("assessment_test_token", "browse-token");
      localStorage.setItem("assessment_test_refresh_token", "browse-refresh");
    });
    const user = { id: 7, name: "Browsing Tester", email: "browsing@example.test", role: "ADMIN", approvalStatus: "APPROVED", organizationId: 1, organizationName: "Host", organizationAccess: "REQUESTED", helpBalloonsEnabled: false, completedHelpTours: {}, dismissedHelpTourPrompts: {} };
    const model = { id: 3, name: "Browsing model", description: "Public model description", version: 1, isActive: true, autoEvaluated: true, dimensions: [], levels: [], createdAt: "2026-01-01T00:00:00Z" };
    const unexpected: string[] = [];
    await context.route("**/api/v1/**", async route => {
      const url = new URL(route.request().url());
      let body: unknown;
      if (url.pathname === "/api/v1/user/me") body = user;
      else if (url.pathname === "/api/v1/maturity-model" || url.pathname === "/api/v1/maturity-model/3/versions") body = [model];
      else if (url.pathname === "/api/v1/maturity-model/3") body = model;
      else if (url.pathname === "/api/v1/domain") body = [];
      else { unexpected.push(`${route.request().method()} ${url.pathname}`); return route.fulfill({ status: 403, json: { errorCode: "ORGANIZATION_ACCESS_REQUIRED" } }); }
      await route.fulfill({ json: body });
    });
    await page.goto("maturity-models");
    await expect(page.getByText("Browsing model", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: locale === "en" ? "Organization approval is pending" : "A aprovação da organização está pendente" })).toBeVisible();
    await page.goto("maturity-models/3");
    await expect(page.getByRole("heading", { name: "Browsing model" })).toBeVisible();
    await page.goto("maturity-models/3/versions/3");
    await expect(page.getByText("Public model description").first()).toBeVisible();
    await page.goto("account/password");
    await expect(page.getByRole("heading", { name: locale === "en" ? "Change password" : "Alterar palavra-passe" })).toBeVisible();
    for (const path of ["assessment?draftId=41", "maturity-models/3/edit", "admin/users", "account/organization-access"]) {
      const response = await page.goto(path);
      if (path === "account/organization-access") expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: locale === "en" ? "Organization access" : "Acesso à organização" })).toBeVisible();
    }
    await page.goto("maturity-models");
    user.organizationAccess = "REVOKED";
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByRole("status").filter({ hasText: locale === "en" ? "Your organization access was removed" : "O seu acesso à organização foi removido" })).toBeVisible();
    expect(unexpected).toEqual([]);
  });
}
