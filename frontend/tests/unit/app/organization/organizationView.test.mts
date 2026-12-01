import test from "node:test";
import assert from "node:assert/strict";
import type { OrganizationInvitation, OrganizationMember } from "../../../../src/api/organizations.ts";
import type { AssessmentResponse } from "../../../../src/api/types.ts";
import type { CollaborationInvitation } from "../../../../src/app/assessment/sharedAssessments.ts";
import {
  buildPeopleRows,
  expiringInvitations,
  initials,
  invitationStatus,
  isOpenInvitation,
  latestResultsByModel,
  matchesSearch,
  memberStatus,
  organizationAssessmentHistory,
  peopleCounts,
  teamAssessmentsInProgress,
  visibleTabs,
  withAccess,
} from "../../../../src/app/organization/organizationView.ts";

const now = Date.parse("2026-12-01T12:00:00Z");
const day = 24 * 60 * 60 * 1000;
const member = (id: number, overrides: Partial<OrganizationMember> = {}): OrganizationMember => ({
  id, name: `Person ${id}`, email: `p${id}@example.com`, platformApproval: "APPROVED", access: "ACTIVE", administrator: false, informativeRole: null, ...overrides,
});
const invitation = (id: number, email: string, overrides: Partial<OrganizationInvitation> = {}): OrganizationInvitation => ({
  id, organization: { id: 1, name: "Org" }, email, status: "PENDING", expiresAt: new Date(now + 5 * day).toISOString(), registrationUrl: null, ...overrides,
});
const assessment = (id: number, overrides: Partial<AssessmentResponse> = {}): AssessmentResponse => ({
  id, overallAverage: null, overallMaturityLevel: null, isCompleted: false, createdAt: "2026-11-01T00:00:00Z", assessedOrganizationId: 1, ...overrides,
});

test("members and administrators see history; people and details remain administrator-only", () => {
  assert.deepEqual(visibleTabs(false).map(tab => tab.id), ["overview", "history"]);
  assert.deepEqual(visibleTabs(true).map(tab => tab.id), ["overview", "history", "people", "details"]);
});

test("organization history includes every status and previous result, excluding other organizations", () => {
  const list = [
    assessment(1, { status: "COMPLETED", maturityModelId: 7 }),
    assessment(2, { status: "COMPLETED", maturityModelId: 7, updatedAt: "2026-11-02T00:00:00Z" }),
    assessment(3, { status: "DRAFT", shared: false, updatedAt: "2026-11-03T00:00:00Z" }),
    assessment(4, { status: "PENDING_REVIEW", shared: true, updatedAt: "2026-11-04T00:00:00Z" }),
    assessment(5, { status: "CHANGES_REQUESTED", updatedAt: "2026-11-05T00:00:00Z" }),
    assessment(6, { assessedOrganizationId: 2 }),
    assessment(7, { assessedOrganizationId: undefined }),
  ];
  assert.deepEqual(organizationAssessmentHistory(list, 1).map(item => item.id), [5, 4, 3, 2, 1]);
  assert.deepEqual(organizationAssessmentHistory(list, undefined), []);
  assert.equal(list[0].id, 1);
});

test("member status uses plain words and accounts for platform approval", () => {
  assert.deepEqual(memberStatus(member(1)), { label: "Active", tone: "green" });
  assert.equal(memberStatus(member(1, { access: "REQUESTED" })).label, "Asked to join");
  assert.equal(memberStatus(member(1, { access: "REVOKED" })).label, "Access removed");
  assert.equal(memberStatus(member(1, { platformApproval: "PENDING" })).label, "Waiting for platform approval");
  assert.equal(memberStatus(member(1, { platformApproval: "REJECTED" })).tone, "red");
});

test("a pending invitation past its expiry reads as expired", () => {
  assert.equal(invitationStatus(invitation(1, "a@example.com", { expiresAt: new Date(now - 1000).toISOString() }), now).label, "Invitation expired");
  assert.match(invitationStatus(invitation(1, "a@example.com"), now).label, /^Invited · expires /);
  assert.equal(invitationStatus(invitation(1, "a@example.com", { status: "REVOKED" }), now).label, "Invitation revoked");
});

test("people rows put requests first, members without access last and drop invitations already used", () => {
  const rows = buildPeopleRows(
    [member(1, { name: "Zed" }), member(2, { name: "Amy", access: "REVOKED" }), member(3, { name: "Bob", access: "REQUESTED" })],
    [
      invitation(10, "P1@example.com"),
      invitation(11, "new@example.com", { expiresAt: new Date(now + day).toISOString() }),
      invitation(12, "new@example.com", { expiresAt: new Date(now + 6 * day).toISOString() }),
      invitation(13, "done@example.com", { status: "ACCEPTED" }),
    ],
    now,
  );
  assert.deepEqual(rows.map(row => row.key), ["m-3", "m-1", "i-12", "m-2"]);
  assert.deepEqual(peopleCounts(rows, now), { all: 4, waiting: 1, invited: 1, administrators: 0, "no-access": 1 });
});

test("search matches name, email and job title, ignoring case", () => {
  const [row] = buildPeopleRows([member(1, { informativeRole: "Quality lead" })], [], now);
  assert.ok(matchesSearch(row, "QUALITY"));
  assert.ok(matchesSearch(row, "p1@"));
  assert.ok(!matchesSearch(row, "finance"));
  assert.ok(matchesSearch(row, "  "));
});

test("only open invitations close to expiry need a decision", () => {
  const soon = invitation(1, "a@example.com", { expiresAt: new Date(now + 2 * day).toISOString() });
  const later = invitation(2, "b@example.com", { expiresAt: new Date(now + 6 * day).toISOString() });
  const past = invitation(3, "c@example.com", { expiresAt: new Date(now - day).toISOString() });
  assert.deepEqual(expiringInvitations([soon, later, past], 3, now).map(item => item.id), [1]);
});

test("collaboration decisions exclude expired invitations, including the exact expiry time", () => {
  const collaboration: CollaborationInvitation = {
    id: 1, assessmentId: 7, organizationId: 1, status: "PENDING", expiresAt: new Date(now + day).toISOString(),
  };
  assert.ok(isOpenInvitation(collaboration, now));
  for (const expiresAt of [new Date(now - 1).toISOString(), new Date(now).toISOString(), "invalid"]) {
    assert.equal(isOpenInvitation({ ...collaboration, expiresAt }, now), false);
  }
  for (const status of ["ACCEPTED", "DECLINED", "REVOKED", "EXPIRED"]) {
    assert.equal(isOpenInvitation({ ...collaboration, status }, now), false);
  }
});

test("access counts require platform approval and organization access", () => {
  assert.deepEqual(withAccess([member(1), member(2, { platformApproval: "PENDING" }), member(3, { access: "REQUESTED" })]).map(item => item.id), [1]);
});

test("initials come from the name, or the email when there is none", () => {
  assert.equal(initials({ name: "Renato Marques", email: "x@example.com" }), "RM");
  assert.equal(initials({ name: "", email: "maria.costa@example.com" }), "MC");
  assert.equal(initials({ name: "Test User #1", email: "x@example.com" }), "T1");
});

test("team assessments in progress are this organization's unfinished shared work, newest first", () => {
  const list = [
    assessment(1, { shared: true, status: "DRAFT", updatedAt: "2026-11-10T00:00:00Z" }),
    assessment(2, { shared: true, status: "PENDING_REVIEW", updatedAt: "2026-11-20T00:00:00Z" }),
    assessment(3, { shared: true, status: "COMPLETED", isCompleted: true }),
    assessment(4, { shared: false, status: "DRAFT" }),
    assessment(5, { shared: true, status: "DRAFT", assessedOrganizationId: 2 }),
  ];
  assert.deepEqual(teamAssessmentsInProgress(list, 1).map(item => item.id), [2, 1]);
  assert.deepEqual(teamAssessmentsInProgress(list, undefined), []);
});

test("latest results keep the most recent completed assessment per model", () => {
  const list = [
    assessment(1, { status: "COMPLETED", isCompleted: true, maturityModelId: 7, updatedAt: "2026-06-01T00:00:00Z" }),
    assessment(2, { status: "COMPLETED", isCompleted: true, maturityModelId: 8, updatedAt: "2026-11-12T00:00:00Z" }),
    assessment(3, { status: "COMPLETED", isCompleted: true, maturityModelId: 9, updatedAt: "2026-07-01T00:00:00Z" }),
    assessment(4, { status: "DRAFT", maturityModelId: 7, updatedAt: "2026-12-01T00:00:00Z" }),
  ];
  const lineage = (item: AssessmentResponse) => (item.maturityModelId === 9 ? "7" : String(item.maturityModelId));
  assert.deepEqual(latestResultsByModel(list, 1, lineage).map(item => item.id), [2, 3]);
});
