import { test, expect } from "./assessment.fixture";
import type { OrganizationCampaign } from "../../src/app/organization/campaigns/campaignParticipation";

const campaign = (overrides: Partial<OrganizationCampaign> = {}): OrganizationCampaign => ({
  id: 9, assignmentId: 20, name: "Regional benchmark 2026", description: "Understand digital readiness across our region.",
  kind: "ORGANIZATION", status: "OPEN", maturityModelId: 3, maturityModelName: "Readiness model", maturityModelVersion: 1,
  organizerName: "Campaign curator", organizerOrganizationName: "Regional association", createdAt: "2026-01-01T10:00:00Z", endsAt: "2099-12-20T12:00:00Z",
  included: true, invitationStatus: "ACCEPTED", invitationRound: 1, retainedWork: true, canDecide: false,
  assessmentId: 41, assessmentStatus: "DRAFT", canOpenAssessment: true, canEditAssessment: true, answeredQuestionCount: 2, totalQuestionCount: 4, ...overrides,
});

for (const width of [1440, 375]) for (const locale of ["en", "pt-PT"]) test(`${locale}: campaign participation stays inside Organization (${width}px)`, async ({ page, context, baseURL, assessmentApp }) => {
  await page.setViewportSize({ width, height: 900 });
  assessmentApp.user.organizationAdministrator = false;
  await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
  const active = campaign();
  const complete = campaign({ id: 10, assignmentId: 21, name: "Earlier benchmark", status: "COMPLETED", assessmentStatus: "COMPLETED", canEditAssessment: false, reportPublishedAt: "2026-12-01T12:00:00Z" });
  const requests: string[] = [];
  await context.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname; requests.push(path);
    if (path === "/api/v1/organizations/me/campaigns") return route.fulfill({ json: [active, complete] });
    if (path === "/api/v1/organizations/me/campaigns/9") { expect(new URL(route.request().url()).searchParams.get("assignmentId")).toBe("20"); return route.fulfill({ json: active }); }
    if (path === "/api/v1/organizations/me/campaigns/10") return route.fulfill({ json: complete });
    return route.fallback();
  });
  await page.goto("organization/campaigns");
  await expect(page.getByRole("heading", { name: "Test organization", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: locale === "en" ? "Campaigns" : "Campanhas", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: locale === "en" ? "Ongoing" : "Em curso" })).toBeVisible();
  await expect(page.getByRole("heading", { name: locale === "en" ? "Completed" : "Concluídas" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Earlier benchmark", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Regional benchmark 2026", exact: true }).click();
  await expect(page).toHaveURL(/organization\/campaigns\?campaign=9&assignmentId=20$/);
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("heading", { name: "Regional benchmark 2026", exact: true })).toBeVisible();
  await expect(panel.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "2");
  await expect(panel.getByText(active.description!, { exact: true })).toBeVisible();
  await expect(panel.getByRole("link", { name: locale === "en" ? "Continue assessment" : "Continuar avaliação", exact: true })).toHaveAttribute("href", /draftId=41&campaignId=9&assignmentId=20/);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/organization\/campaigns$/);
  await page.getByRole("button", { name: "Earlier benchmark", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("link", { name: locale === "en" ? "View campaign report" : "Ver relatório da campanha", exact: true })).toHaveAttribute("href", /reports\/campaigns\/10$/);
  await page.goto("organization/campaigns/9?assignmentId=20");
  await expect(page).toHaveURL(/organization\/campaigns\?campaign=9&assignmentId=20$/);
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Regional benchmark 2026", exact: true })).toBeVisible();
  expect(requests.some(path => path.startsWith("/api/v1/campaigns"))).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (width === 375 && locale === "en") await page.screenshot({ path: "/tmp/campaign-participation-mobile.png", fullPage: true });
});

test("administrators review and accept a campaign invitation from the strip", async ({ page, context }) => {
  let invitation = campaign({ id: 11, assignmentId: 22, name: "Supplier readiness 2027", invitationStatus: "PENDING", canDecide: true, retainedWork: false, assessmentId: null, assessmentStatus: null, canOpenAssessment: false, canEditAssessment: false, answeredQuestionCount: null, totalQuestionCount: null });
  const accepted: unknown[] = [];
  await context.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/organizations/me/campaigns") return route.fulfill({ json: [invitation, campaign()] });
    if (path === "/api/v1/organizations/me/campaigns/11") return route.fulfill({ json: invitation });
    if (path === "/api/v1/campaign-assignments/22/accept") {
      accepted.push(route.request().postDataJSON());
      invitation = { ...invitation, invitationStatus: "ACCEPTED", canDecide: false, assessmentId: 52, assessmentStatus: "DRAFT", canOpenAssessment: true, canEditAssessment: true };
      return route.fulfill({ json: {} });
    }
    return route.fallback();
  });
  await page.goto("organization/campaigns");
  const strip = page.getByRole("region", { name: "1 campaign invitation needs your decision" });
  await expect(strip).toBeVisible();
  await strip.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(strip.getByText("Supplier readiness 2027")).toHaveCount(0);
  await page.reload();
  await expect(strip.getByRole("button", { name: "Show invitations" })).toHaveAttribute("aria-expanded", "false");
  await strip.getByRole("button", { name: "Show invitations" }).click();
  await strip.getByRole("button", { name: "Review: Supplier readiness 2027", exact: true }).click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByText("Accept on behalf of your organization to start its campaign assessment.")).toBeVisible();
  await panel.getByRole("button", { name: "Accept for organization", exact: true }).click();
  await expect.poll(() => accepted).toEqual([{ invitationRound: 1 }]);
  await expect(panel.getByRole("link", { name: "Continue assessment", exact: true })).toHaveAttribute("href", /draftId=52&campaignId=11&assignmentId=22/);
  await expect(strip).toHaveCount(0);
});

test("campaign detail failures expose a retry instead of using invitation actions from the list", async ({ page, context }) => {
  const invitation = campaign({ invitationStatus: "PENDING", canDecide: true, retainedWork: false, assessmentId: null, assessmentStatus: null, canOpenAssessment: false, canEditAssessment: false });
  let failDetail = true;
  await context.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/organizations/me/campaigns") return route.fulfill({ json: [invitation] });
    if (path === "/api/v1/organizations/me/campaigns/9") return failDetail
      ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: invitation });
    return route.fallback();
  });
  await page.goto("organization/campaigns");
  await page.getByRole("button", { name: `Review: ${invitation.name}`, exact: true }).click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("alert")).toHaveText("Could not load this campaign. Please try again.");
  await expect(panel.getByRole("button", { name: "Accept for organization", exact: true })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Decline invitation", exact: true })).toHaveCount(0);
  failDetail = false;
  await panel.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Accept for organization", exact: true })).toBeEnabled();
  await expect(panel.getByRole("alert")).toHaveCount(0);
});

for (const { accept, failList } of [{ accept: true, failList: false }, { accept: false, failList: true }]) test(`${accept ? "accepting" : "declining"} an invitation recovers from failed refreshes without repeating the decision`, async ({ page, context }) => {
  let invitation = campaign({ invitationStatus: "PENDING", canDecide: true, retainedWork: false, assessmentId: null, assessmentStatus: null, canOpenAssessment: false, canEditAssessment: false });
  const decisions: unknown[] = [];
  let failRefresh = false;
  let recovering = false;
  let releaseDetail!: () => void;
  const heldDetail = new Promise<void>(resolve => { releaseDetail = resolve; });
  await context.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/organizations/me/campaigns") return failRefresh && failList
      ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: [invitation] });
    if (path === "/api/v1/organizations/me/campaigns/9") {
      if (recovering) await heldDetail;
      return failRefresh ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: invitation });
    }
    if (path === `/api/v1/campaign-assignments/20/${accept ? "accept" : "decline"}`) {
      decisions.push(route.request().postDataJSON());
      invitation = { ...invitation, invitationStatus: accept ? "ACCEPTED" : "DECLINED", canDecide: false,
        ...(accept ? { assessmentId: 52, assessmentStatus: "DRAFT", canOpenAssessment: true, canEditAssessment: true } : {}) };
      failRefresh = true;
      return route.fulfill({ json: {} });
    }
    return route.fallback();
  });
  await page.goto("organization/campaigns");
  await page.getByRole("button", { name: `Review: ${invitation.name}`, exact: true }).click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("button", { name: accept ? "Accept for organization" : "Decline invitation", exact: true }).click();
  await expect(panel.getByRole("alert")).toHaveText("Could not load this campaign. Please try again.");
  await expect(panel.getByRole("button", { name: "Accept for organization", exact: true })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Decline invitation", exact: true })).toHaveCount(0);
  failRefresh = false;
  recovering = true;
  await panel.getByRole("button", { name: "Try again", exact: true }).click();
  try {
    await expect(panel.getByRole("status")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Accept for organization", exact: true })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Decline invitation", exact: true })).toHaveCount(0);
  } finally { releaseDetail(); }
  if (accept) await expect(panel.getByRole("link", { name: "Continue assessment", exact: true })).toHaveAttribute("href", /draftId=52&campaignId=9&assignmentId=20/);
  else await expect(panel.getByText("Invitation declined", { exact: true }).first()).toBeVisible();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "1 campaign invitation needs your decision" })).toHaveCount(0);
  expect(decisions).toEqual([{ invitationRound: 1 }]);
});

test("assessment listings show linked campaign context and support campaign search and filtering", async ({ page, context, assessmentApp }) => {
  Object.assign(assessmentApp.assessment, { campaignId: 9, campaignParticipantId: 20, campaignName: "Regional benchmark 2026", campaignEndsAt: "2099-12-20T12:00:00Z", assessedOrganizationId: 1, assessedOrganizationName: "Test organization" });
  await context.route("**/api/v1/maturity-model", route => route.fulfill({ json: [{ ...assessmentApp.model, version: 1, totalQuestions: 4, dimensionCount: 2, moduleCount: 3 }] }));
  await page.goto("assessments");
  const campaignLink = page.getByRole("link", { name: "Regional benchmark 2026", exact: true });
  await expect(campaignLink).toHaveAttribute("href", /organization\/campaigns\?campaign=9&assignmentId=20/);
  await page.getByRole("searchbox").fill("Regional benchmark");
  await expect(campaignLink).toBeVisible();
  await page.getByRole("combobox", { name: "Filter campaigns", exact: true }).selectOption("independent");
  await expect(campaignLink).toHaveCount(0);
  await page.getByRole("combobox", { name: "Filter campaigns", exact: true }).selectOption("9");
  await expect(campaignLink).toBeVisible();
});

test("public reports open without session requests even with expired credentials", async ({ page, context }) => {
  const calls: string[] = [];
  await context.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname; calls.push(path);
    if (path === "/api/v1/public/campaign-reports/9") {
      expect(route.request().headers().authorization).toBeUndefined();
      return route.fulfill({ json: { schemaVersion: 1, campaignId: 9, name: "Published regional benchmark", maturityModelName: "Readiness model", maturityModelVersion: 1, publishedAt: "2026-12-01T12:00:00Z", requestedAssignmentCount: 4, completedAssessmentCount: 3, includedResultCount: 3, withheldResultCount: 0, unavailableResultCount: 0, overallAverage: 0.8, dimensions: [], maturityLevels: [] } });
    }
    return route.fallback();
  });
  await page.goto("reports/campaigns/9");
  await expect(page.getByRole("heading", { name: "Published regional benchmark", exact: true })).toBeVisible();
  expect(calls).toEqual(["/api/v1/public/campaign-reports/9"]);
  await expect(page.getByRole("button", { name: "Print or save report", exact: true })).toBeVisible();
});

test("ordinary members cannot open the Studio campaign manager", async ({ page, context }) => {
  const calls: string[] = [];
  await context.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname; calls.push(path);
    if (path === "/api/v1/organizations/me/campaigns") return route.fulfill({ json: [] });
    if (path === "/api/v1/maturity-model" || path === "/api/v1/assessments/collaboration-invitations") return route.fulfill({ json: [] });
    return route.fallback();
  });
  await page.goto("curator/campaigns");
  await expect(page).toHaveURL(/dashboard$/);
  expect(calls.some(path => path.startsWith("/api/v1/campaigns"))).toBe(false);
});

test("curators review the exact aggregate report before explicitly publishing it", async ({ page, context, assessmentApp }) => {
  assessmentApp.user.role = "CURATOR";
  await page.setViewportSize({ width: 375, height: 900 });
  let published = 0;
  const report = { schemaVersion: 1, campaignId: 9, name: "Final regional benchmark", maturityModelName: "Readiness model", maturityModelVersion: 1, publishedAt: null as string | null, requestedAssignmentCount: 4, completedAssessmentCount: 3, includedResultCount: 3, withheldResultCount: 0, unavailableResultCount: 0, overallAverage: 0.8, dimensions: [], maturityLevels: [] };
  await context.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/assessments/pending") return route.fulfill({ json: [] });
    if (path === "/api/v1/campaigns/9") return route.fulfill({ json: { id: 9, name: "Final regional benchmark", kind: "ORGANIZATION", mode: "SHARED_ORGANIZATION", managementRevision: 7, finalizedAt: "2026-12-01T12:00:00Z", endsAt: "2026-11-20T12:00:00Z", maturityModelId: 3, maturityModelName: "Readiness model", maturityModelVersion: 1, participants: [], profileLocked: true, profileRevision: 0, targetProfile: null } });
    if (path === "/api/v1/campaigns/9/results") return route.fulfill({ json: { evaluatedParticipantCount: 0, dimensions: [], maturityLevels: [], participants: [] } });
    if (path === "/api/v1/campaigns/9/publication-preview") return route.fulfill({ json: report });
    if (path === "/api/v1/campaigns/9/publication") {
      expect(route.request().postDataJSON()).toEqual({ revision: 7 });
      published++; report.publishedAt = "2026-12-12T12:00:00Z";
      return route.fulfill({ json: report });
    }
    return route.fallback();
  });
  await page.goto("curator/campaigns/9");
  await page.getByRole("tab", { name: "Results", exact: true }).click();
  await page.getByRole("button", { name: "Review public report", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Final regional benchmark", exact: true })).toBeVisible();
  await expect(dialog).toContainText("accessible to anyone with its link");
  expect(published).toBe(0);
  await dialog.getByRole("button", { name: "Publish report publicly", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("link", { name: "View campaign report", exact: true })).toHaveAttribute("href", /reports\/campaigns\/9$/);
  expect(published).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
