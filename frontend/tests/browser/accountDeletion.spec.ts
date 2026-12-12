import { test, expect, type Page } from "@playwright/test";
import type { DeletionPreview, DeletionRequest } from "../../src/api/accountDeletion";

async function mockDeletion(page: Page, closure = true, blockers = false) {
  const admin = { id: 7, name: "Platform administrator", email: "admin@example.test", role: "ADMIN", approvalStatus: "APPROVED", organizationId: 2, organizationName: "Platform", organizationAccess: "ACTIVE", organizationAdministrator: true, helpBalloonsEnabled: false, completedHelpTours: {}, dismissedHelpTourPrompts: {} };
  const target = { ...admin, id: 11, name: "Organization administrator", email: "owner@example.test", role: "USER", organizationId: 1, organizationName: "Retained organization" };
  let users = [admin, target, { ...target, id: 12, email: "pending@example.test", name: "Pending member", approvalStatus: "PENDING" }, { ...target, id: 13, email: "rejected@example.test", name: "Rejected member", approvalStatus: "REJECTED" }];
  const requests: DeletionRequest[] = [], previews: string[] = [], errors: string[] = [], unexpected: string[] = [];
  const state = { fail: "" as "" | "stale" | "network", targetId: 11 };
  page.on("pageerror", error => errors.push(error.message));
  await page.context().addInitScript(() => { localStorage.setItem("assessment_test_token", "test"); localStorage.setItem("assessment_test_refresh_token", "test"); });
  await page.route("**/api/v1/**", async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (path === "/api/v1/user/me") return route.fulfill({ json: admin });
    if (path === "/api/v1/admin/member-imports/counts") return route.fulfill({ json: [] });
    if (path === "/api/v1/admin/organizations/count") return route.fulfill({ json: { total: new Set(users.map(user => user.organizationId)).size } });
    if (path === "/api/v1/admin/users") return route.fulfill({ json: users });
    if (path === "/api/v1/assessments/pending") return route.fulfill({ json: [] });
    if (path.endsWith("/deletion-preview")) {
      state.targetId = Number(path.split("/").at(-2));
      const selected = users.find(u => u.id === state.targetId)!;
      const id = `00000000-0000-0000-0000-${String(previews.length + 1).padStart(12, "0")}`; previews.push(id);
      const preview: DeletionPreview = { previewId: id, expiresAt: new Date(Date.now() + 600_000).toISOString(), impactDigest: "a".repeat(64), target: { userId: selected.id, name: selected.name, email: selected.email, approval: selected.approvalStatus }, closesOrganization: closure,
        organization: { id: 1, name: "Retained organization" }, accountsToDelete: (closure ? users.filter(u => u.organizationId === 1) : [selected]).map(u => ({ userId: u.id, name: u.name, email: u.email, approval: u.approvalStatus })),
        retained: { assessments: 5, evidence: 9, campaignResults: 2 }, campaignsRequiringReplacement: [{ campaignId: 22, name: "Retained campaign", currentManagerId: selected.id }], blockers: blockers ? [{ code: "DELETION_SELF_FORBIDDEN", messageKey: "deletion.selfBlocked" }] : [] };
      return route.fulfill({ json: preview });
    }
    if (path.endsWith("/deletion-candidates")) return route.fulfill({ json: [{ userId: 30, name: "Eligible successor", email: "manager@example.test", organizationName: "Other organization" }] });
    if (path.endsWith("/delete")) {
      requests.push(request.postDataJSON());
      if (state.fail === "network") return route.abort("failed");
      if (state.fail === "stale") return route.fulfill({ status: 409, json: { errorCode: "DELETION_PREVIEW_STALE" } });
      users = users.filter(u => closure ? u.organizationId !== 1 : u.id !== state.targetId);
      return route.fulfill({ json: { operationId: previews.at(-1), deletedAccountCount: closure ? 3 : 1, organizationClosed: closure } });
    }
    unexpected.push(`${request.method()} ${path}`); return route.fulfill({ status: 500, json: {} });
  });
  return { requests, previews, state, errors, unexpected };
}

for (const locale of ["en", "pt-PT"]) for (const width of [1440, 375]) test(`${locale}: reviewed closure requires replacements, consent and fresh review (${width}px)`, async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
  await page.setViewportSize({ width, height: 900 });const app = await mockDeletion(page);
  await page.goto("admin/users");
  const trigger = page.getByRole("button", { name: /owner@example.test/ }).filter({ has: page.locator("svg.lucide-trash2") });
  await trigger.click();const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("pending@example.test", { exact: false })).toBeVisible();await expect(dialog.getByText("rejected@example.test", { exact: false })).toBeVisible();
  const execute = dialog.getByRole("button", { name: locale === "en" ? /^Close Retained/ : /^Encerrar Retained/ });await expect(execute).toBeDisabled();
  const select = dialog.getByRole("combobox");await expect(select).toHaveValue("");
  await dialog.getByRole("searchbox").fill("manager@example.test");await expect(select.locator("option")).toHaveCount(2);await select.selectOption("30");await expect(execute).toBeDisabled();
  await dialog.getByRole("checkbox").check();app.state.fail = "stale";await execute.click();await expect(dialog.getByRole("alert").first()).toBeVisible();await expect(execute).toBeDisabled();
  await dialog.getByRole("button", { name: locale === "en" ? "Review updated impact" : "Rever impacto atualizado" }).click();await expect(select).toHaveValue("30");await expect(dialog.getByRole("checkbox")).not.toBeChecked();await expect(execute).toBeDisabled();
  app.state.fail = "";await dialog.getByRole("checkbox").check();await execute.click();await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(locale === "en" ? "Organization closed" : "Organização encerrada");
  expect(app.requests).toHaveLength(2);expect(app.requests[0].previewId).not.toBe(app.requests[1].previewId);expect(app.requests[1].replacements).toEqual([{ campaignId: 22, managerUserId: 30 }]);expect(app.errors).toEqual([]);expect(app.unexpected).toEqual([]);
});

test("normal deletion retries the same operation after network failure and restores focus on cancel", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "maturity_locale", value: "en", url: baseURL! }]);const app = await mockDeletion(page, false);
  await page.goto("admin/users");
  const trigger = page.getByRole("button", { name: /owner@example.test/ }).filter({ has: page.locator("svg.lucide-trash2") });await trigger.click();
  let dialog = page.getByRole("dialog");await expect(dialog.getByRole("heading", { name: "Delete account" })).toBeVisible();await dialog.getByRole("button", { name: "Cancel", exact: true }).click();await expect(trigger).toBeFocused();
  await trigger.click();dialog = page.getByRole("dialog");await dialog.getByRole("combobox").selectOption("30");app.state.fail = "network";
  await dialog.getByRole("button", { name: "Permanently delete account" }).click();await expect(dialog.getByRole("alert")).toBeVisible();app.state.fail = "";
  await dialog.getByRole("button", { name: "Permanently delete account" }).click();await expect(dialog).toHaveCount(0);expect(app.requests[0]).toEqual(app.requests[1]);
  expect(app.requests[0].confirmOrganizationClosure).toBe(false);expect(app.errors).toEqual([]);expect(app.unexpected).toEqual([]);
});

test("pending and rejected rows keep distinct explicit deletion and self-sweep blockers", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "maturity_locale", value: "en", url: baseURL! }]);const app = await mockDeletion(page, true, true);
  await page.goto("admin/users");await expect(page.getByRole("button", { name: "Review registration", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Delete.*pending@example.test/ }).click();let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("includes your own account");await expect(dialog.getByRole("button", { name: /^Close Retained/ })).toBeDisabled();await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: /Delete.*rejected@example.test/ }).click();dialog = page.getByRole("dialog");await expect(dialog.getByText("rejected@example.test", { exact: false }).first()).toBeVisible();expect(app.requests).toHaveLength(0);expect(app.errors).toEqual([]);expect(app.unexpected).toEqual([]);
});
