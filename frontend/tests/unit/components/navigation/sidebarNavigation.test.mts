import test from "node:test";
import assert from "node:assert/strict";
import {
  accountRoleDetails,
  accountRoleLabel,
  activeNavigationItem,
  isNavigationItemActive,
  navigationGroups,
} from "../../../../src/components/navigation/sidebarNavigation.ts";

const member = { role: "USER" as const, organizationName: "IST-MEIC", organizationAdministrator: false };
const labels = (user: Parameters<typeof navigationGroups>[0]) =>
  navigationGroups(user).map((group) => [group.label, group.items.map((item) => item.label)]);

test("each role sees only the groups it can use, under the organization's name", () => {
  assert.deepEqual(labels(member), [
    ["IST-MEIC", ["Home", "Organization", "Campaigns", "Model library"]],
  ]);
  assert.deepEqual(labels({ ...member, role: "CURATOR" }).map(([group]) => group), ["IST-MEIC", "Reviewing"]);
  assert.deepEqual(labels({ ...member, role: "ADMIN" }).slice(1), [
    ["Reviewing", ["Evaluations"]],
    ["Platform admin", ["Users & approvals", "All assessments"]],
  ]);
  assert.equal(navigationGroups({ ...member, organizationName: "  " })[0].label, "Workspace");
  assert.equal(navigationGroups(null)[0].label, "Workspace");
});

test("the current page marks exactly one item, including merged and nested routes", () => {
  const groups = navigationGroups({ ...member, role: "ADMIN" });
  const current = (pathname: string) => activeNavigationItem(groups, pathname)?.label;
  assert.equal(current("/dashboard"), "Home");
  assert.equal(current("/organization"), "Organization");
  assert.equal(current("/organization/people"), "Organization");
  assert.equal(current("/organization/history"), "Organization");
  assert.equal(current("/domains"), "Model library");
  assert.equal(current("/maturity-models/4/versions/2"), "Model library");
  assert.equal(current("/admin/users"), "Users & approvals");
  assert.equal(current("/admin"), undefined);
  assert.equal(current("/campaignsx"), undefined);

  const campaigns = groups[0].items.find((item) => item.label === "Campaigns")!;
  assert.equal(isNavigationItemActive(campaigns, "/campaigns/new"), true);
});

test("roles read as people describe them, not as internal values", () => {
  assert.equal(accountRoleLabel(member), "Member");
  assert.equal(accountRoleLabel({ ...member, organizationAdministrator: true }), "Organization admin");
  assert.equal(accountRoleLabel({ ...member, role: "CURATOR" }), "Curator");
  assert.equal(accountRoleLabel({ ...member, role: "ADMIN" }), "Admin");
  assert.deepEqual(accountRoleDetails({ ...member, role: "ADMIN", organizationAdministrator: true }), [
    "Organization admin · IST-MEIC",
    "Platform admin",
  ]);
  assert.deepEqual(accountRoleDetails({ ...member, organizationName: null }), ["Member"]);
});
