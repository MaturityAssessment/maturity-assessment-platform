import { test, expect } from "./assessment.fixture";
import type { CampaignDetail, CampaignParticipant, CampaignResults } from "../../src/api/types";
import type { OrganizationCampaign } from "../../src/app/organization/campaigns/campaignParticipation";

for (const width of [1440, 375]) test(`remove, reinvite, accept the current round and finalize retained work (${width}px)`, async ({ page, context, assessmentApp }) => {
  assessmentApp.user.role = "CURATOR";
  await page.setViewportSize({ width, height: 900 });
  const p: CampaignParticipant = { id: 20, campaignId: 9, campaignName: "Retained campaign", mode: "SHARED_ORGANIZATION", endsAt: "2099-01-01T12:00:00Z", organizationId: 1, organizationName: "Test organization", displayName: "Test organization", included: true, invitationRound: 1, acceptedRound: 1, invitationStatus: "ACCEPTED", retainedWork: true, assessmentId: 41, assessmentStatus: "DRAFT", email: null, completed: false, createdAt: "2026-01-01T12:00:00Z" };
  const campaign: CampaignDetail = { id: 9, kind: "ORGANIZATION", managementRevision: 3, name: "Retained campaign", mode: "SHARED_ORGANIZATION", maturityModelId: 3, maturityModelName: assessmentApp.model.name, maturityModelVersion: 1, endsAt: p.endsAt!, createdAt: p.createdAt, updatedAt: p.createdAt, targetProfile: null, profileRevision: 0, profileLocked: false, participants: [p] };
  const results: CampaignResults = { campaignId: 9, requestedAssignmentCount: 1, participatingOrganizationCount: 1, invitedPeopleCount: 1, activeCollaboratorCount: 0, historicalContributorCount: 1, submittedAssessmentCount: 0, returnedAssessmentCount: 0, completedAssessmentCount: 0, includedResultCount: 0, withheldResultCount: 0, unavailableResultCount: 0, completionRate: 0, participantCount: 1, submittedParticipantCount: 0, evaluatedParticipantCount: 0, overallAverage: null, maturityLevels: [], dimensions: [], participants: [] };
  const decisions: number[] = [];
  await context.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname, body = route.request().postDataJSON();
    if (path === "/api/v1/assessments/pending") return route.fulfill({ json: [] });
    if (path === "/api/v1/campaigns/9") return route.fulfill({ json: campaign });
    if (path === "/api/v1/campaigns/9/results") return route.fulfill({ json: results });
    if (path.endsWith("/assignments/20/remove")) { expect(body.revision).toBe(campaign.managementRevision); p.included = false; campaign.managementRevision!++; results.requestedAssignmentCount = 0; return route.fulfill({ json: campaign }); }
    if (path === "/api/v1/campaigns/9/assignments") { expect(body).toEqual({ organizationIds: [1], revision: campaign.managementRevision }); p.included = true; p.invitationRound = 2; p.invitationStatus = "PENDING"; campaign.managementRevision!++; results.requestedAssignmentCount = 1; return route.fulfill({ json: campaign }); }
    if (path === "/api/v1/campaign-assignments") return route.fulfill({ json: p.invitationStatus === "PENDING" ? [p] : [] });
    if (path === "/api/v1/organizations/me/campaigns/9") {
      expect(new URL(route.request().url()).searchParams.get("assignmentId")).toBe("20");
      const participation: OrganizationCampaign = {
        id: campaign.id, assignmentId: p.id, name: campaign.name, kind: "ORGANIZATION", status: "OPEN",
        maturityModelId: campaign.maturityModelId, maturityModelName: campaign.maturityModelName, maturityModelVersion: campaign.maturityModelVersion,
        createdAt: campaign.createdAt, endsAt: campaign.endsAt, included: p.included!, invitationRound: p.invitationRound!,
        invitationStatus: p.invitationStatus as OrganizationCampaign["invitationStatus"], retainedWork: true,
        canDecide: p.invitationStatus === "PENDING", assessmentId: p.invitationStatus === "ACCEPTED" ? p.assessmentId : null,
        assessmentStatus: p.invitationStatus === "ACCEPTED" ? p.assessmentStatus : null,
        canOpenAssessment: p.invitationStatus === "ACCEPTED", canEditAssessment: p.invitationStatus === "ACCEPTED",
      };
      return route.fulfill({ json: participation });
    }
    if (path === "/api/v1/campaign-assignments/20/accept") { decisions.push(body.invitationRound); expect(body.invitationRound).toBe(2); p.acceptedRound = 2; p.invitationStatus = "ACCEPTED"; return route.fulfill({ json: p }); }
    if (path === "/api/v1/maturity-model") return route.fulfill({ json: [{ ...assessmentApp.model, version: 1, dimensionCount: 2, moduleCount: 3, totalQuestions: 4 }] });
    if (path === "/api/v1/assessments/visible" || path === "/api/v1/assessments/collaboration-invitations") return route.fulfill({ json: [] });
    if (path.endsWith("/finalization-preview")) return route.fulfill({ json: { previewId: "review", revision: campaign.managementRevision, impactDigest: "reviewed", targets: [{ assignmentId: 20, organizationName: "Test organization", assessmentId: 41, assessmentStatus: "DRAFT", unresolved: true, fileCount: 0, blockers: [] }] } });
    if (path.endsWith("/finalize")) { expect(body.incompleteDispositions).toEqual({ 20: "INCOMPLETE" }); expect(body.impactDigest).toBe("reviewed"); expect(body.operationKey).toMatch(/^[a-f0-9-]{36}$/); campaign.finalizedAt = new Date().toISOString(); results.frozenMetrics = true; return route.fulfill({ json: {} }); }
    return route.fallback();
  });
  await page.goto("curator/campaigns/9");
  await page.getByRole("tab", { name: /Participants/ }).click();
  await page.getByRole("button", { name: "Remove organization", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove organization", exact: true }).click();
  await page.getByRole("button", { name: "Removed organizations", exact: true }).click();
  await page.getByRole("button", { name: "Reinvite organization", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("same saved assessment");
  await page.getByRole("dialog").getByRole("button", { name: "Reinvite organization", exact: true }).click();
  await page.goto("dashboard?campaignAssignmentId=20");
  await expect(page.getByText(/A fresh organization administrator decision/)).toBeVisible();
  await page.getByRole("button", { name: "Accept for organization", exact: true }).click();
  const resume = page.getByRole("dialog").getByRole("link", { name: "Continue assessment", exact: true });
  await expect(resume).toHaveAttribute("href", /draftId=41&campaignId=9&assignmentId=20/);
  await expect(page).toHaveURL(/dashboard\?campaignAssignmentId=20$/);
  await resume.click();
  await expect(page).toHaveURL(/draftId=41/); expect(decisions).toEqual([2]);
  await page.goto("curator/campaigns/9"); await page.getByRole("tab", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Review finalization", exact: true }).click();
  const dialog = page.getByRole("dialog"); await expect(dialog.getByRole("button", { name: "Confirm finalization" })).toBeDisabled();
  await dialog.getByLabel("Final disposition").selectOption("INCOMPLETE"); await dialog.getByRole("button", { name: "Confirm finalization" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Finalized" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Review excluded work", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Invite organizations", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (width === 375) await page.screenshot({ path: "/tmp/organization-campaign-finalized-mobile.png", fullPage: true });
});

for (const locale of ["en", "pt-PT"]) test(`${locale}: archives retain separate historical entries with no participation actions`, async ({ page, context, baseURL, assessmentApp }) => {
  assessmentApp.user.role = "CURATOR";
  await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
  await context.route("**/api/v1/assessments/pending", route => route.fulfill({ json: [] }));
  const participants = [20, 21, 22].map((id, i) => ({ id, included: true, campaignId: 9, invitationRound: 1, invitationStatus: "PENDING", organizationId: i < 2 ? 1 : null, organizationName: i < 2 ? "Historical host" : null, displayName: i < 2 ? "Historical host" : null, historicalTargetUnresolved: i === 2, assessmentId: i < 2 ? 41 + i : null }));
  await context.route("**/api/v1/campaigns/9**", route => route.fulfill({ json: route.request().url().endsWith("/results")
    ? { campaignId: 9, requestedAssignmentCount: 3, participantCount: 3, evaluatedParticipantCount: 0, completedAssessmentCount: 0, submittedParticipantCount: 0, includedResultCount: 0, withheldResultCount: 0, unavailableResultCount: 0, dimensions: [], participants: [], maturityLevels: [], frozenMetrics: true }
    : { id: 9, kind: "LEGACY_ARCHIVE", mode: "INDIVIDUAL", name: "Legacy archive", maturityModelId: 3, maturityModelName: assessmentApp.model.name, maturityModelVersion: 1, endsAt: "2026-01-01T12:00:00Z", createdAt: "2025-01-01T12:00:00Z", targetProfile: null, profileLocked: true, frozenMetrics: true, participants } }));
  await page.goto("curator/campaigns/9");
  await expect(page.getByRole("status").filter({ hasText: locale === "en" ? "Legacy archive" : "Arquivo histórico" })).toBeVisible();
  await page.getByRole("tab", { name: locale === "en" ? /Participants/ : /Participantes/ }).click();
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByText(locale === "en" ? "organization unresolved" : "organização por identificar", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: locale === "en" ? "Remove organization" : "Remover organização", exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: locale === "en" ? "Settings" : "Definições", exact: true }).click();
  await expect(page.getByRole("button", { name: locale === "en" ? "Review finalization" : "Rever finalização", exact: true })).toHaveCount(0);
});
