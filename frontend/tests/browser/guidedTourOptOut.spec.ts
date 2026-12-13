import { test, expect } from "@playwright/test";
import type { UserDTO } from "../../src/api/types";

for (const width of [1440, 375]) for (const path of ["dashboard", "assessments"]) {
  test(`${path} recommendation saves the global opt-out and permits retry and manual tours (${width}px)`, async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width, height: 900 });
    const user: UserDTO = {
      id: 7, name: "Tour Tester", email: "tester@example.test", role: "USER",
      approvalStatus: "APPROVED", organizationId: 1, organizationName: "Test organization",
      organizationAccess: "ACTIVE", organizationAdministrator: false,
      helpBalloonsEnabled: true, completedHelpTours: {}, dismissedHelpTourPrompts: {},
    };
    const errors: string[] = [];
    const writes: boolean[] = [];
    let failSave = true;
    let finishSave: (() => void) | undefined;
    page.on("pageerror", error => errors.push(error.message));
    await context.addCookies([{ name: "maturity_locale", value: "en", url: baseURL! }]);
    await context.addInitScript(() => {
      localStorage.setItem("assessment_test_token", "test");
      localStorage.setItem("assessment_test_refresh_token", "test");
    });
    await context.route("**/api/**", async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, "");
      if (path === "/user/me/help-tour-preferences") {
        const enabled = request.postDataJSON().recommendationsEnabled;
        writes.push(enabled);
        if (failSave) {
          await route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
          return;
        }
        await new Promise<void>(resolve => { finishSave = resolve; });
        user.helpBalloonsEnabled = enabled;
      }
      await route.fulfill({ contentType: "application/json", body: JSON.stringify(path.startsWith("/user/me") ? user : []) });
    });

    await page.goto(path);
    const invitation = page.locator("[data-tour-recommendation]");
    const disable = invitation.getByRole("button", { name: "Turn off tour recommendations", exact: true });
    await expect(disable).toBeVisible();
    await expect(invitation).toBeInViewport({ ratio: 1 });
    await disable.click();
    await expect(invitation.getByRole("alert")).toHaveText("Your tour preference could not be saved. Please try again.");
    expect(user.helpBalloonsEnabled).toBe(true);
    await expect(disable).toBeEnabled();

    failSave = false;
    await disable.click();
    await expect(invitation).toHaveAttribute("aria-busy", "true");
    for (const button of await invitation.getByRole("button").all()) await expect(button).toBeDisabled();
    await expect.poll(() => Boolean(finishSave)).toBe(true);
    finishSave!();
    await expect(invitation).toHaveCount(0);
    expect(writes).toEqual([false, false]);
    expect(user.completedHelpTours).toEqual({});
    expect(user.dismissedHelpTourPrompts).toEqual({});

    await page.goto("assessments");
    await expect(page.getByRole("heading", { name: "My assessments", exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "My assessments", exact: true })).toBeVisible();
    await expect(invitation).toHaveCount(0);
    await page.getByRole("button", { name: "Guided tour", exact: true }).click();
    await expect(page.locator('[role="dialog"][aria-roledescription]')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
