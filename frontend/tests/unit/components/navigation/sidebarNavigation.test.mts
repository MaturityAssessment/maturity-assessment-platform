import test from "node:test";
import assert from "node:assert/strict";
import { createTranslator } from "next-intl";
import en from "../../../../messages/en.json" with { type: "json" };
import pt from "../../../../messages/pt-PT.json" with { type: "json" };
import {
  accountRoleDetails,
  accountRoleLabel,
  activeNavigationItem,
  isNavigationItemActive,
  navigationGroups,
} from "../../../../src/components/navigation/sidebarNavigation.ts";

const t = createTranslator({ locale: "en", messages: en, namespace: "navigation" });
const roles = createTranslator({ locale: "en", messages: en, namespace: "common.roles" });

const member = { role: "USER" as const, organizationName: "IST-MEIC", organizationAdministrator: false };
const labels = (user: Parameters<typeof navigationGroups>[0]) =>
  navigationGroups(user, t).map((group) => [group.label, group.items.map((item) => item.label)]);

test("each role sees only the groups it can use, under the organization's name", () => {
  assert.deepEqual(labels(member), [
    ["IST-MEIC", ["Home", "Organization", "Campaigns", "Model library"]],
  ]);
  assert.deepEqual(labels({ ...member, role: "CURATOR" }).map(([group]) => group), ["IST-MEIC", "Reviewing"]);
  assert.deepEqual(labels({ ...member, role: "ADMIN" }).slice(1), [
    ["Reviewing", ["Evaluations"]],
    ["Platform admin", ["Users & approvals", "All assessments"]],
  ]);
  assert.equal(navigationGroups({ ...member, organizationName: "  " }, t)[0].label, "Workspace");
  assert.equal(navigationGroups(null, t)[0].label, "Workspace");
});

test("the current page marks exactly one item, including merged and nested routes", () => {
  const groups = navigationGroups({ ...member, role: "ADMIN" }, t);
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
  assert.equal(accountRoleLabel(member, roles), "Member");
  assert.equal(accountRoleLabel({ ...member, organizationAdministrator: true }, roles), "Organization admin");
  assert.equal(accountRoleLabel({ ...member, role: "CURATOR" }, roles), "Curator");
  assert.equal(accountRoleLabel({ ...member, role: "ADMIN" }, roles), "Admin");
  assert.deepEqual(accountRoleDetails({ ...member, role: "ADMIN", organizationAdministrator: true }, roles), [
    "Organization admin · IST-MEIC",
    "Platform admin",
  ]);
  assert.deepEqual(accountRoleDetails({ ...member, organizationName: null }, roles), ["Member"]);
});


test("Portuguese presentation preserves routes, permissions, count keys and authored organization names", () => {
  const translate = createTranslator({ locale: "pt-PT", messages: pt, namespace: "navigation" });
  const translateRoles = createTranslator({ locale: "pt-PT", messages: pt, namespace: "common.roles" });
  const admin = { ...member, role: "ADMIN" as const, organizationAdministrator: true };
  const groups = navigationGroups(admin, translate);
  assert.equal(groups[0].label, "IST-MEIC");
  assert.equal(groups[0].items[0].label, "Início");
  assert.equal(activeNavigationItem(groups, "/domains")?.label, "Biblioteca de modelos");
  assert.equal(groups[1].items[0].countKey, "pendingEvaluations");
  assert.deepEqual(groups.map(group => group.items.map(({ label, ...item }) => item)),
    navigationGroups(admin, t).map(group => group.items.map(({ label, ...item }) => item)));
  assert.deepEqual(accountRoleDetails(admin, translateRoles), [
    "Administrador da organização · IST-MEIC", "Administrador da plataforma",
  ]);
  assert.equal(accountRoleLabel({ ...member, role: "CURATOR" }, translateRoles), "Curador");
});
