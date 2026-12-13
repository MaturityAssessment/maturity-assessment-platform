import { test, expect } from "./assessment.fixture";
import type { CampaignParticipant } from "../../src/api/types";
import type { OrganizationCampaign } from "../../src/app/organization/campaigns/campaignParticipation";
import type { OrganizationInvitation, OrganizationMember } from "../../src/api/organizations";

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
    const preview: OrganizationCampaign = {
      id: 9, assignmentId: 20, name: invitation.campaignName!, kind: "ORGANIZATION", status: "OPEN",
      maturityModelId: 3, maturityModelName: assessmentApp.model.name, maturityModelVersion: 1,
      createdAt: invitation.createdAt, endsAt: invitation.endsAt!, included: true,
      invitationStatus: "PENDING", invitationRound: 2, retainedWork: true, canDecide: true,
      canOpenAssessment: false, canEditAssessment: false,
    };
    await context.route("**/api/v1/**", async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/v1/organizations/me/members" || path === "/api/v1/organizations/me/invitations"
        || path === "/api/v1/assessments/collaboration-invitations" || path === "/api/v1/assessments/visible") return route.fulfill({ json: [] });
      if (path === "/api/v1/maturity-model") return route.fulfill({ json: [assessmentApp.model] });
      if (path === "/api/v1/organizations/me/campaigns/9") {
        expect(new URL(route.request().url()).searchParams.get("assignmentId")).toBe("20");
        return route.fulfill({ json: preview });
      }
      if (path === "/api/v1/organizations/me/campaigns") return route.fulfill({ json: [
        preview,
        { ...preview, id: 10, assignmentId: 21, name: "Accepted campaign", invitationStatus: "ACCEPTED", canDecide: false },
        { ...preview, id: 11, assignmentId: 22, name: "Removed campaign", included: false, canDecide: false },
        { ...preview, id: 12, assignmentId: 23, name: "Finished campaign", status: "COMPLETED", canDecide: false },
      ] });
      if (/\/campaign-assignments\/20\/(accept|decline)$/.test(path)) {
        expect(route.request().postDataJSON()).toEqual({ invitationRound: 2 });
        if (fail) { fail = false; return route.fulfill({ status: 409, json: { errorCode: "CAMPAIGN_INVITATION_STALE" } }); }
        decisions.push(path.split("/").at(-1)!);
        if (path.endsWith("accept")) {
          Object.assign(preview, { invitationStatus: "ACCEPTED", canDecide: false, assessmentId: 41, assessmentStatus: "DRAFT", canOpenAssessment: true, canEditAssessment: true });
        } else Object.assign(preview, { invitationStatus: "DECLINED", canDecide: false });
        return route.fulfill({ json: { ...invitation, invitationStatus: path.endsWith("accept") ? "ACCEPTED" : "DECLINED", assessmentId: 41 } });
      }
      return route.fallback();
    });
    await page.goto("organization");
    const panel = page.locator('section[aria-labelledby="campaign-invitations"]');
    await expect(panel.getByRole("listitem")).toHaveCount(1);
    await expect(panel.getByRole("heading")).toContainText("1");
    await expect(panel).toContainText("Organization campaign");
    await expect(panel.getByRole("heading")).toHaveText(locale === "en" ? "1 campaign invitation needs your decision" : "1 convite de campanha aguarda a sua decisão");
    await expect(panel.locator('li span[aria-hidden="true"]')).toHaveCount(0);
    await expect(panel).toHaveClass(/border-amber-300 bg-amber-50/);
    // Both tabs must render identical campaign-only alerts, beyond sharing colors.
    const overviewMarkup = await panel.evaluate(element => {
      const copy = element.cloneNode(true) as HTMLElement;
      copy.removeAttribute("data-help-tour");
      return copy.outerHTML;
    });
    await page.goto("organization/campaigns");
    await expect(panel.getByRole("listitem")).toHaveCount(1);
    expect(await panel.evaluate(element => element.outerHTML)).toBe(overviewMarkup);
    await page.goto("organization");
    await panel.getByRole("button", { name: locale === "en" ? "Hide" : "Ocultar", exact: true }).click();
    await expect(panel.getByRole("listitem")).toHaveCount(0);
    await page.reload();
    const show = panel.getByRole("button", { name: locale === "en" ? "Show invitations" : "Mostrar", exact: true });
    await expect(show).toHaveAttribute("aria-expanded", "false");
    await show.click();
    const review = panel.getByRole("button", { name: `${locale === "en" ? "Review" : "Rever"}: Organization campaign`, exact: true });
    await review.click();
    const previewPanel = page.getByRole("dialog");
    await expect(previewPanel.getByRole("heading", { name: "Organization campaign", exact: true })).toBeVisible();
    await expect(previewPanel).toContainText(locale === "en" ? "fresh organization administrator decision" : "nova decisão");
    await expect(page).toHaveURL(/\/organization$/);
    await expect(page.locator('a[href="/filipevm/organization"][aria-current="page"]').filter({ hasText: locale === "en" ? "Overview" : "Visão geral" })).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(previewPanel).toHaveCount(0);
    await expect(review).toBeFocused();
    await panel.screenshot({ path: `/tmp/organization-decisions-${locale}-${width}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await review.click();
    const decline = previewPanel.getByRole("button", { name: locale === "en" ? "Decline invitation" : "Recusar convite", exact: true });
    await decline.click();
    await expect(previewPanel.getByRole("alert").filter({ hasText: locale === "en" ? "This invitation changed" : "Este convite foi alterado" })).toBeVisible();
    await expect(page.locator('section[aria-labelledby="campaign-invitations"] li')).toHaveCount(1);
    await decline.click();
    await expect(page.locator('section[aria-labelledby="campaign-invitations"]')).toHaveCount(0);
    expect(decisions).toEqual(["decline"]);
    await page.keyboard.press("Escape");
    Object.assign(preview, { invitationStatus: "PENDING", canDecide: true });
    await page.reload();
    await review.click();
    await previewPanel.getByRole("button", { name: locale === "en" ? "Accept for organization" : "Aceitar pela organização", exact: true }).click();
    const continueAssessment = previewPanel.getByRole("link", { name: locale === "en" ? "Continue assessment" : "Continuar avaliação", exact: true });
    await expect(continueAssessment).toBeVisible();
    await expect(page.locator('section[aria-labelledby="campaign-invitations"]')).toHaveCount(0);
    await expect(page).toHaveURL(/\/organization$/);
    await continueAssessment.click();
    await expect(page).toHaveURL(/assessment\?draftId=41&campaignId=9&assignmentId=20/);
    expect(decisions).toEqual(["decline", "accept"]);
    await page.goto("organization");
    assessmentApp.user.organizationAdministrator = false;
    await page.reload();
    await expect(panel).toHaveCount(0);
  });
}

for (const [locale, width] of [["en", 1440], ["pt-PT", 375]] as const) {
  test(`${locale}: overview member notices use the shared alert and retain their actions`, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    const member: OrganizationMember = { id: 8, name: "Ana Ferreira", email: "ana@example.test", access: "REQUESTED", platformApproval: "APPROVED", administrator: false, informativeRole: null };
    const invitation: OrganizationInvitation = { id: 12, organization: { id: 1, name: "Test organization" }, email: "bruno@example.test", status: "PENDING", expiresAt: new Date(Date.now() + 86400000).toISOString(), registrationUrl: null };
    const campaign: OrganizationCampaign = {
      id: 9, assignmentId: 20, name: "Organization campaign", kind: "ORGANIZATION", status: "OPEN",
      maturityModelId: 3, maturityModelName: "Readiness", maturityModelVersion: 1,
      createdAt: "2026-01-01T12:00:00Z", endsAt: "2099-01-01T12:00:00Z", included: true,
      invitationStatus: "PENDING", invitationRound: 1, retainedWork: false, canDecide: true,
      canOpenAssessment: false, canEditAssessment: false,
    };
    let collaborations = [{ id: 30, assessmentId: 42, assessmentName: "Shared readiness", organizationId: 1, status: "PENDING", expiresAt: invitation.expiresAt }];
    const actions: string[] = [];
    await context.route("**/api/v1/**", async route => {
      const request = route.request(), path = new URL(request.url()).pathname;
      if (path === "/api/v1/organizations/me/campaigns") return route.fulfill({ json: [campaign] });
      if (path === "/api/v1/organizations/me/members") return route.fulfill({ json: [member] });
      if (path === "/api/v1/organizations/me/invitations") {
        if (request.method() === "POST") {
          actions.push("resend");
          return route.fulfill({ json: { ...invitation, registrationUrl: "https://example.test/invitation/new" } });
        }
        return route.fulfill({ json: [invitation] });
      }
      if (path === "/api/v1/organizations/me/members/8") {
        expect(request.postDataJSON()).toEqual({ access: "ACTIVE" });
        member.access = "ACTIVE"; actions.push("grant"); return route.fulfill({ json: member });
      }
      if (path === "/api/v1/organizations/me/invitations/12/revoke") {
        invitation.status = "REVOKED"; actions.push("revoke"); return route.fulfill({ json: {} });
      }
      if (path === "/api/v1/assessments/collaboration-invitations") return route.fulfill({ json: collaborations });
      if (path === "/api/v1/assessments/collaboration-invitations/30/accept") {
        collaborations = []; actions.push("collaborate"); return route.fulfill({ json: {} });
      }
      if (path === "/api/v1/assessments/visible") return route.fulfill({ json: [] });
      return route.fallback();
    });
    await page.goto("organization");
    const alert = page.locator('section[aria-labelledby="needs-decision"]');
    await expect(alert).toHaveClass(/border-amber-300 bg-amber-50/);
    await expect(alert.getByRole("listitem")).toHaveCount(4);
    await expect(alert.getByRole("heading")).toHaveText(locale === "en" ? "Multiple things need your attention" : "Vários assuntos precisam da sua atenção");
    await expect(alert.locator('li span[aria-hidden="true"]')).toHaveCount(2);
    await expect(alert.getByRole("listitem").filter({ hasText: "Organization campaign" }).locator('span[aria-hidden="true"]')).toHaveCount(0);
    await expect(alert.getByRole("listitem").filter({ hasText: "Shared readiness" }).locator('span[aria-hidden="true"]')).toHaveCount(0);
    await expect(alert.getByRole("link", { name: locale === "en" ? "Open in People" : "Abrir em Pessoas", exact: true })).toHaveAttribute("href", /organization\/people\?filter=waiting/);
    await alert.screenshot({ path: `/tmp/organization-member-notices-${locale}-${width}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await alert.getByRole("button", { name: locale === "en" ? "Give access" : "Dar acesso", exact: true }).click();
    await expect(alert.getByRole("listitem")).toHaveCount(3);
    await alert.getByRole("button", { name: locale === "en" ? "Send again" : "Enviar novamente", exact: true }).click();
    await expect(page.getByRole("textbox", { name: locale === "en" ? "New invitation link" : "Nova ligação do convite", exact: true })).toHaveValue("https://example.test/invitation/new");
    await alert.getByRole("button", { name: locale === "en" ? "Revoke" : "Revogar", exact: true }).click();
    await expect(alert.getByRole("listitem")).toHaveCount(2);
    await alert.getByRole("button", { name: locale === "en" ? "Accept" : "Aceitar", exact: true }).click();
    await expect(alert).toHaveCount(0);
    const campaignAlert = page.locator('section[aria-labelledby="campaign-invitations"]');
    await expect(campaignAlert.getByRole("listitem")).toHaveCount(1);
    await expect(campaignAlert.getByRole("heading")).toHaveText(locale === "en" ? "1 campaign invitation needs your decision" : "1 convite de campanha aguarda a sua decisão");
    expect(actions).toEqual(["grant", "resend", "revoke", "collaborate"]);
  });
}

for (const [locale, width, completed] of [["en", 1440, false], ["pt-PT", 375, true]] as const) {
  test(`${locale}: members preview campaigns from overview ${completed ? "results" : "work"} without leaving the tab`, async ({ page, context, baseURL, assessmentApp: app }) => {
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    app.user.organizationAdministrator = false;
    Object.assign(app.assessment, { assessedOrganizationId: 1, campaignId: 9, campaignParticipantId: 20, campaignName: "Readiness campaign", campaignEndsAt: "2099-01-01T12:00:00Z", status: completed ? "COMPLETED" : "DRAFT", isCompleted: completed });
    const preview: OrganizationCampaign = {
      id: 9, assignmentId: 20, name: "Readiness campaign", kind: "ORGANIZATION", status: completed ? "COMPLETED" : "OPEN",
      maturityModelId: 3, maturityModelName: app.model.name, maturityModelVersion: 1,
      createdAt: app.assessment.createdAt, endsAt: "2099-01-01T12:00:00Z", included: true,
      invitationStatus: "ACCEPTED", invitationRound: 1, retainedWork: true, canDecide: false,
      assessmentId: 41, assessmentStatus: completed ? "COMPLETED" : "DRAFT", canOpenAssessment: true, canEditAssessment: !completed,
    };
    await context.route("**/api/v1/organizations/me/campaigns/9?assignmentId=20", route => route.fulfill({ json: preview }));
    await page.goto("organization");
    await page.getByRole("button", { name: "Readiness campaign", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Readiness campaign", exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: locale === "en" ? "Accept for organization" : "Aceitar pela organização", exact: true })).toHaveCount(0);
    await expect(page).toHaveURL(/\/organization$/);
    await expect(page.locator('a[href="/filipevm/organization"][aria-current="page"]').filter({ hasText: locale === "en" ? "Overview" : "Visão geral" })).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Readiness campaign", exact: true })).toBeFocused();
  });
}
