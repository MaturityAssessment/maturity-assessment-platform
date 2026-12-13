import { test, expect } from "./assessment.fixture";

const views = [
  { path: "assessment", label: "Show assessment dashboard tour" },
  { path: "assessment/D1/M1", label: "Show assessment module tour" },
  { path: "assessment/D1/M1/P1", label: "Show assessment questions tour" },
];

for (const width of [1440, 375]) for (const campaign of [false, true]) for (const view of views) {
  test(`${view.path} invitation saves the global opt-out and retains manual replay (${campaign ? "campaign" : "standalone"}, ${width}px)`, async ({ page, assessmentApp }) => {
    await page.setViewportSize({ width, height: 900 });
    assessmentApp.user.helpBalloonsEnabled = true;
    if (campaign) assessmentApp.assessment.campaignId = 9;
    const url = `${view.path}?draftId=41${campaign ? "&campaignId=9" : ""}`;
    await page.goto(url);
    const invitation = page.locator("[data-tour-recommendation]");
    await expect(invitation).toBeInViewport({ ratio: 1 });
    await expect(invitation).toContainText("Re-enable recommendations in Settings.");
    await invitation.getByRole("button", { name: "Turn off tour recommendations", exact: true }).click();
    await expect(invitation).toHaveCount(0);
    expect(assessmentApp.user.helpBalloonsEnabled).toBe(false);
    expect(assessmentApp.user.completedHelpTours).toEqual({});
    expect(assessmentApp.user.dismissedHelpTourPrompts).toEqual({});

    await page.reload();
    const launcher = page.getByRole("button", { name: view.label, exact: true });
    await expect(launcher).toBeVisible();
    await expect(invitation).toHaveCount(0);
    await launcher.click();
    await expect(page.locator('[role="dialog"][aria-roledescription]')).toBeVisible();
  });
}

for (const width of [1440, 375]) for (const completed of [false, true]) {
  test(`campaign tour explains the current return link and assessment can be reopened (${completed ? "completed" : "draft"}, ${width}px)`, async ({ page, assessmentApp }) => {
    await page.setViewportSize({ width, height: 900 });
    assessmentApp.assessment.campaignId = 9;
    if (completed) {
      assessmentApp.assessment.status = "COMPLETED";
      assessmentApp.assessment.isCompleted = true;
      assessmentApp.assessment.permissions!.canEditResponses = false;
      assessmentApp.assessment.permissions!.canSubmit = false;
    }
    await page.goto("assessment?draftId=41&campaignId=9");
    await page.getByRole("button", { name: views[0].label, exact: true }).click();
    const tour = page.locator('[role="dialog"][aria-roledescription]');
    await expect(tour).toBeVisible();
    const leaveTitle = tour.getByRole("heading", { name: completed ? "Return to your assessments" : "Leave any time", exact: true });
    for (let step = 0; step < 4 && !await leaveTitle.count(); step++) {
      await tour.getByRole("button", { name: "Next", exact: true }).click();
    }
    await expect(leaveTitle).toBeVisible();
    await expect(tour).toContainText("Choose My assessments at the top");
    await expect(tour).not.toContainText("invitation link");
    await tour.getByRole("button", { name: "Done", exact: true }).click();
    const back = page.locator('a[data-help-tour="assessment-dashboard-leave"]:visible');
    await expect(back).toHaveAttribute("href", "/filipevm/assessments");
    await back.click();
    await expect(page.getByRole("heading", { name: "My assessments", exact: true })).toBeVisible();
    await page.getByRole("button", { name: completed ? "View results" : "Continue", exact: true }).click();
    await expect(page).toHaveURL(/\/assessment\?.*draftId=41/);
    await expect(page.getByRole("button", { name: views[0].label, exact: true })).toBeVisible();
  });
}
