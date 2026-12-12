import { test, expect } from "./assessment.fixture";
import type { CampaignParticipant } from "../../src/api/types";

for (const [locale, width] of [["en", 1440], ["pt-PT", 375]] as const) {
  test(`${locale}: organization campaign invites appear in decisions and accept or decline the current round`, async ({ page, context, baseURL, assessmentApp }) => {
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    assessmentApp.assessment.campaignId = 9;
    assessmentApp.assessment.campaignParticipantId = 20;
    const invitation: CampaignParticipant = {
      id: 20, campaignId: 9, campaignName: "Organization campaign", mode: "SHARED_ORGANIZATION",
      organizationId: 1, organizationName: "Test organization", included: true,
      invitationRound: 2, invitationStatus: "PENDING", retainedWork: true,
      endsAt: "2099-01-01T12:00:00Z", email: null, completed: false, createdAt: "2026-01-01T12:00:00Z",
    };
    const decisions: string[] = [];
    let fail = true;
    await context.route("**/api/v1/**", async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/v1/organizations/me/members" || path === "/api/v1/organizations/me/invitations"
        || path === "/api/v1/assessments/collaboration-invitations" || path === "/api/v1/assessments/visible") return route.fulfill({ json: [] });
      if (path === "/api/v1/maturity-model") return route.fulfill({ json: [assessmentApp.model] });
      if (path === "/api/v1/campaign-assignments") return route.fulfill({ json: [
        invitation,
        { ...invitation, id: 21, campaignName: "Another organization", organizationId: 2 },
        { ...invitation, id: 22, campaignName: "Expired campaign", invitationStatus: "EXPIRED" },
        { ...invitation, id: 23, campaignName: "Accepted campaign", invitationStatus: "ACCEPTED" },
        { ...invitation, id: 24, campaignName: "Removed campaign", included: false },
        { ...invitation, id: 25, campaignName: "Personal campaign", organizationId: null },
      ] });
      if (/\/campaign-assignments\/20\/(accept|decline)$/.test(path)) {
        expect(route.request().postDataJSON()).toEqual({ invitationRound: 2 });
        if (fail) { fail = false; return route.fulfill({ status: 409, json: { errorCode: "CAMPAIGN_INVITATION_STALE" } }); }
        decisions.push(path.split("/").at(-1)!);
        return route.fulfill({ json: { ...invitation, invitationStatus: path.endsWith("accept") ? "ACCEPTED" : "DECLINED", assessmentId: 41 } });
      }
      return route.fallback();
    });
    await page.goto("organization");
    const panel = page.getByRole("region", { name: locale === "en" ? "Needs your decision" : "A aguardar a sua decisão" });
    await expect(panel.getByRole("listitem")).toHaveCount(1);
    await expect(panel.getByRole("heading")).toContainText("1");
    await expect(panel).toContainText("Organization campaign");
    await expect(panel).toContainText(locale === "en" ? "fresh organization administrator decision" : "nova decisão");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const decline = panel.getByRole("button", { name: locale === "en" ? "Decline" : "Recusar", exact: true });
    await decline.click();
    await expect(page.getByRole("alert").filter({ hasText: locale === "en" ? "This invitation changed" : "Este convite foi alterado" })).toBeVisible();
    await expect(panel.getByRole("listitem")).toHaveCount(1);
    await decline.click();
    await expect(panel.getByRole("listitem")).toHaveCount(0);
    expect(decisions).toEqual(["decline"]);
    await page.reload();
    await panel.getByRole("button", { name: locale === "en" ? "Accept for organization" : "Aceitar em nome da organização", exact: true }).click();
    await expect(page).toHaveURL(/assessment\?draftId=41&campaignId=9&assignmentId=20/);
    expect(decisions).toEqual(["decline", "accept"]);
    await page.goto("organization");
    assessmentApp.user.organizationAdministrator = false;
    await page.reload();
    await expect(panel).toHaveCount(0);
  });
}
