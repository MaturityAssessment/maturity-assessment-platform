import test from "node:test";
import assert from "node:assert/strict";
import { campaignAssessmentAction, campaignAssessmentHref, campaignFinished, campaignHref, participationKey, type OrganizationCampaign } from "../../../../src/app/organization/campaigns/campaignParticipation.ts";

const campaign = { id: 9, assignmentId: 20, assessmentId: 41, status: "OPEN", invitationStatus: "ACCEPTED", included: true, canOpenAssessment: true, canEditAssessment: true, assessmentStatus: "DRAFT" } as OrganizationCampaign;

test("campaign and assessment links preserve campaign, assignment and assessment identity", () => {
  assert.equal(campaignHref(9, 20), "/organization/campaigns/9?assignmentId=20");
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
