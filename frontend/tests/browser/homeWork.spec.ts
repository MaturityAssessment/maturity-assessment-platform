import { test, expect } from "./assessment.fixture";

for (const width of [1440, 375]) test(`accepting a team invitation during the initial load refreshes Home (${width}px)`, async ({ page, context, assessmentApp }) => {
  await page.setViewportSize({ width, height: 900 });
  let accepted = false;
  let listRequests = 0;
  let releaseModels!: () => void;
  const modelsHeld = new Promise<void>(resolve => { releaseModels = resolve; });
  await context.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/maturity-model") {
      await modelsHeld;
      return route.fulfill({ json: [assessmentApp.model] });
    }
    if (path === "/api/v1/assessments/visible") {
      listRequests++;
      return route.fulfill({ json: accepted ? [assessmentApp.assessment] : [] });
    }
    if (path === "/api/v1/assessments/collaboration-invitations") return route.fulfill({ json: accepted ? [] : [{
      id: 12, assessmentId: 41, assessmentName: assessmentApp.assessment.name, status: "PENDING", expiresAt: "2099-01-01T12:00:00Z",
    }] });
    if (path === "/api/v1/assessments/collaboration-invitations/12/accept") {
      accepted = true;
      return route.fulfill({ json: {} });
    }
    return route.fallback();
  });
  try {
    await page.goto("dashboard");
    await expect.poll(() => listRequests).toBe(1);
    await page.getByRole("button", { name: `Accept: ${assessmentApp.assessment.name}`, exact: true }).click();
    await expect(page.getByRole("region", { name: "1 invitation needs your decision" })).toHaveCount(0);
    expect(accepted).toBe(true);
    expect(listRequests).toBe(1);
    releaseModels();
    await expect(page.getByRole("heading", { name: assessmentApp.assessment.name!, exact: true })).toBeVisible();
    expect(listRequests).toBe(2);
  } finally { releaseModels(); }
});
