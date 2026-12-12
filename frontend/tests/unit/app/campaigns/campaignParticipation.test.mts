import test from "node:test";
import assert from "node:assert/strict";
import { campaignAssessmentAction, campaignAssessmentHref, campaignFinished, campaignGroup, campaignHref, campaignMatches, campaignStatusKey, groupCampaigns, participationKey, type OrganizationCampaign } from "../../../../src/app/organization/campaigns/campaignParticipation.ts";

const campaign = { id: 9, assignmentId: 20, assessmentId: 41, status: "OPEN", invitationStatus: "ACCEPTED", included: true, canOpenAssessment: true, canEditAssessment: true, assessmentStatus: "DRAFT" } as OrganizationCampaign;

test("campaign and assessment links preserve campaign, assignment and assessment identity", () => {
  assert.equal(campaignHref(9, 20), "/organization/campaigns?campaign=9&assignmentId=20");
  assert.equal(campaignHref(9), "/organization/campaigns?campaign=9");
  const href = campaignAssessmentHref(campaign)!;
  assert.equal(href, "/assessment?draftId=41&campaignId=9&assignmentId=20");
  assert.match(campaignAssessmentHref({ ...campaign, assessmentStatus: "COMPLETED" })!, /&tab=results$/);
  assert.equal(campaignAssessmentHref({ ...campaign, canOpenAssessment: false }), null);
});
test("submission closure and a completed assessment do not finalize a campaign", () => {
  assert.equal(campaignFinished({ ...campaign, status: "REVIEW", assessmentStatus: "COMPLETED" }), false);
  assert.equal(campaignFinished({ ...campaign, status: "COMPLETED" }), true);
  assert.equal(campaignFinished({ ...campaign, status: "ARCHIVED" }), true);
});
test("read-only assessments retain viewing actions and restoration requires a fresh decision", () => {
  assert.equal(campaignAssessmentAction({ ...campaign, canEditAssessment: false }), "viewAssessment");
  assert.equal(campaignAssessmentAction({ ...campaign, assessmentStatus: "CHANGES_REQUESTED" }), "addressFeedback");
  assert.equal(participationKey({ ...campaign, invitationStatus: "PENDING", retainedWork: true }), "reacceptance");
  assert.equal(participationKey({ ...campaign, included: false }), "removed");
});
test("participations are grouped as invitations, ongoing, completed and not taking part", () => {
  assert.equal(campaignGroup({ ...campaign, invitationStatus: "PENDING" }), "invitation");
  assert.equal(campaignGroup({ ...campaign, invitationStatus: "PENDING", retainedWork: true }), "invitation");
  assert.equal(campaignGroup({ ...campaign, invitationStatus: "PENDING", status: "COMPLETED" }), "inactive");
  assert.equal(campaignGroup({ ...campaign, status: "REVIEW", assessmentStatus: "COMPLETED" }), "ongoing");
  assert.equal(campaignGroup({ ...campaign, status: "ARCHIVED" }), "completed");
  assert.equal(campaignGroup({ ...campaign, invitationStatus: "DECLINED" }), "inactive");
  assert.equal(campaignGroup({ ...campaign, included: false, status: "COMPLETED" }), "inactive");
});
test("open campaigns come nearest deadline first, then corrections, then work awaiting review", () => {
  const at = (assignmentId: number, endsAt: string, extra: Partial<OrganizationCampaign> = {}) => ({ ...campaign, assignmentId, endsAt, ...extra });
  const groups = groupCampaigns([at(1, "2026-12-20"), at(2, "2026-12-10"), at(3, "2026-01-01", { status: "COMPLETED" }), at(4, "2026-06-01", { status: "COMPLETED" }), at(5, "2026-12-01", { invitationStatus: "PENDING" }),
    at(6, "2026-11-20", { status: "REVIEW", canEditAssessment: false }), at(7, "2026-11-01", { status: "REVIEW" }), at(8, "2026-11-25", { status: "REVIEW", canEditAssessment: false })], Date.parse("2026-12-05"));
  assert.deepEqual(groups.ongoing.map(c => c.assignmentId), [2, 1, 7, 8, 6]);
  assert.deepEqual(groups.completed.map(c => c.assignmentId), [4, 3]);
  assert.deepEqual(groups.invitation.map(c => c.assignmentId), [5]);
  assert.deepEqual(groups.inactive, []);
});
test("status shows the assessment while taking part and the participation otherwise; search covers organizer and model", () => {
  assert.equal(campaignStatusKey(campaign), "assessmentStatus.DRAFT");
  assert.equal(campaignStatusKey({ ...campaign, included: false }), "removed");
  assert.equal(campaignStatusKey({ ...campaign, invitationStatus: "PENDING", assessmentStatus: null }), "invited");
  const named = { ...campaign, name: "Supplier readiness", maturityModelName: "Digital maturity", organizerOrganizationName: "Atlântico Foods" };
  assert.equal(campaignMatches(named, "  atlântico "), true);
  assert.equal(campaignMatches(named, "digital"), true);
  assert.equal(campaignMatches(named, "quality"), false);
});
