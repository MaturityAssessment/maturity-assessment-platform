import type { Messages } from "next-intl";
import { createTranslator } from "next-intl";
import assert from "node:assert/strict";
import { readFileSync as readMessages } from "node:fs";
import test from "node:test";
import {
  buildTeamModules,
  contributorPeople,
  contributedModules,
  groupByOrganization,
  initials,
  isSharedWorkEditable,
  keepPeopleWithModules,
  moduleCounts,
  rankPeople,
  searchPeople,
  teamPeople,
  visibleModules,
  visiblePeople,
} from "../../../../src/app/assessment/assessmentTeam.ts";
const l06Messages: Messages = JSON.parse(readMessages(new URL("../../../../messages/en.json", import.meta.url), "utf8"));
const ta = createTranslator({ locale: "en", messages: l06Messages, namespace: "assessment" });

const person = (id: number, name: string, organizationName = "Example Org") => ({ id, name, email: `${name.split(" ")[0].toLowerCase()}@example.com`, organizationName });
const ana = person(1, "Ana Costa"), miguel = person(2, "Miguel Reis", "Test Org"), rita = person(3, "Rita Pereira", "Test Org"), you = person(4, "Renato Marques");
const state = {
  moduleAssignmentsEnabled: true, collaborationRevision: 0, contributors: [],
  eligiblePeople: [you, ana, miguel, rita],
  assignments: [{ moduleId: 10, people: [ana, person(9, "Former Member")] }, { moduleId: 11, people: [ana, miguel] }],
  invitations: [],
  practices: [{ practiceId: 102, editorId: 1, editorName: "Ana Costa", expiresAt: "", revision: 0 }],
};
const modules = buildTeamModules([
  { moduleId: 10, name: "Governance", dimensionName: "D1", practiceIds: [100, 101], answeredPractices: 2 },
  { moduleId: 11, name: "Risk", dimensionName: "D1", practiceIds: [102], answeredPractices: 0 },
  { moduleId: 12, name: "Incidents", dimensionName: "D2", practiceIds: [103], answeredPractices: 0 },
], state);

test("team modules separate active and inactive assignees and show who is editing", () => {
  assert.deepEqual(modules[0].assignees.map(p => p.id), [1]);
  assert.deepEqual(modules[0].inactiveAssignees.map(p => p.id), [9]);
  assert.equal(modules[1].activeEditorName, "Ana Costa");
  assert.equal(modules[2].assignees.length, 0);
  assert.deepEqual([modules[0].answeredPractices, modules[0].totalPractices], [2, 2]);
  assert.deepEqual(buildTeamModules([{ moduleId: 10, name: "G", dimensionName: "D", practiceIds: [], answeredPractices: 0 }], null)[0].assignees, []);
});

test("people without the member list see everyone with a module as active", () => {
  const limited = { ...state, eligiblePeople: [], invitations: [] };
  const rows = buildTeamModules([{ moduleId: 10, name: "G", dimensionName: "D", practiceIds: [], answeredPractices: 0 }], limited, false);
  assert.deepEqual(rows[0].assignees.map(p => p.id), [1, 9]);
  assert.deepEqual(rows[0].inactiveAssignees, []);
  assert.deepEqual(teamPeople(limited, false).map(p => p.id), [1, 9, 2]);
  assert.deepEqual(teamPeople(state, true).map(p => p.id), [4, 1, 2, 3]);
  assert.deepEqual(teamPeople(null, true), []);
});

test("module counts include only people with access", () => {
  const counts = moduleCounts(modules);
  assert.equal(counts.get(1), 2); assert.equal(counts.get(2), 1); assert.equal(counts.get(9), undefined);
});

test("an unrestricted selection shows everyone; a selection narrows people and list modules", () => {
  assert.equal(visiblePeople(state.eligiblePeople, null).length, 4);
  assert.deepEqual(visiblePeople(state.eligiblePeople, [2]).map(p => p.id), [2]);
  assert.equal(visibleModules(modules, null).length, 3);
  assert.deepEqual(visibleModules(modules, [2]).map(m => m.moduleId), [11]);
});

test("only people with modules edits the name selection instead of adding a filter", () => {
  const counts = moduleCounts(modules);
  assert.deepEqual(keepPeopleWithModules(state.eligiblePeople, null, counts), [1, 2]);
  assert.deepEqual(keepPeopleWithModules(state.eligiblePeople, [2, 3], counts), [2]);
  assert.deepEqual(keepPeopleWithModules(state.eligiblePeople, [3, 4], counts), []);
});

test("quick filter ranks the viewer first, then by workload, then by name", () => {
  assert.deepEqual(rankPeople(state.eligiblePeople, moduleCounts(modules), 4).map(p => p.id), [4, 1, 2, 3]);
  assert.deepEqual(rankPeople(state.eligiblePeople, moduleCounts(modules)).map(p => p.id), [1, 2, 4, 3]);
});

test("people search matches name, email or organization and groups by organization", () => {
  assert.deepEqual(searchPeople(state.eligiblePeople, " test org ").map(p => p.id), [2, 3]);
  assert.deepEqual(searchPeople(state.eligiblePeople, "ana@").map(p => p.id), [1]);
  assert.equal(searchPeople(state.eligiblePeople, "").length, 4);
  assert.deepEqual(groupByOrganization(ta, [ana, miguel, { ...rita, organizationName: "" }]).map(g => [g.organization, g.members.length]),
    [["Example Org", 1], ["Test Org", 1], ["Invited individually", 1]]);
});

test("initials use first and last words, or the email when there is no name", () => {
  assert.equal(initials(ana), "AC");
  assert.equal(initials({ name: "", email: "joana@example.com" }), "JO");
  assert.equal(initials({ name: "", email: "joana.silva@example.com" }), "JS");
  assert.equal(initials({ name: "Prince", email: "" }), "PR");
  assert.equal(initials({ name: "Test User #2", email: "" }), "T2");
});

test("shared work is editable until the campaign deadline, and corrections stay editable", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  assert.equal(isSharedWorkEditable({ status: "DRAFT" }, now), true);
  assert.equal(isSharedWorkEditable({ status: "DRAFT", campaignEndsAt: "2026-11-30T00:00:00Z" }, now), false);
  assert.equal(isSharedWorkEditable({ status: "CHANGES_REQUESTED", campaignEndsAt: "2026-11-30T00:00:00Z" }, now), true);
  assert.equal(isSharedWorkEditable({ status: "SUBMITTED" } as any, now), false);
});


test("filtering people without assignments stays empty in both views until cleared", () => {
  const selected = keepPeopleWithModules(state.eligiblePeople, [3, 4], moduleCounts(modules));
  assert.deepEqual(visiblePeople(state.eligiblePeople, selected), []);
  assert.deepEqual(visibleModules(modules, selected), []);
  assert.deepEqual(keepPeopleWithModules(state.eligiblePeople, selected, moduleCounts(modules)), []);
  assert.equal(visiblePeople(state.eligiblePeople, null).length, 4);
  assert.equal(visibleModules(modules, null).length, 3);
});

test("only people with modules stays empty when nobody has assignments", () => {
  const selected = keepPeopleWithModules(state.eligiblePeople, null, new Map());
  assert.deepEqual(visiblePeople(state.eligiblePeople, selected), []);
  assert.deepEqual(visibleModules(modules, selected), []);
});

test("saved-contributor filters include former identities independently of assignees and current access", () => {
  const former = { userId: 99, name: "Former colleague", organizationName: "Former org", accountDeleted: true, firstContributedAt: "2020-01-01", lastContributedAt: "2020-02-01" };
  const open = { ...state, moduleAssignmentsEnabled: false, assignments: [], contributors: [{ moduleId: 10, people: [former], historicalAttributionIncomplete: true }] };
  const rows = buildTeamModules([{ moduleId: 10, name: "History", dimensionName: "D", practiceIds: [1], answeredPractices: 1 }, { moduleId: 11, name: "Empty", dimensionName: "D", practiceIds: [2], answeredPractices: 0 }], open);
  assert.deepEqual(contributorPeople(rows), [former]);
  assert.deepEqual(contributedModules(rows,99).map(m => m.moduleId), [10]);
  assert.equal(contributedModules(rows,null).length,2);
  assert.equal(rows[0].historicalAttributionIncomplete,true);
  assert.deepEqual(rows[0].assignees,[]);
});
