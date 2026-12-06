import test from "node:test";
import assert from "node:assert/strict";
import { createTranslator } from "next-intl";
import en from "../../../../messages/en.json" with { type: "json" };
import pt from "../../../../messages/pt-PT.json" with { type: "json" };
import {
  accountRoleDetails,
  accountRoleLabel,
  activeNavigationItem,
  currentPortal,
  hasPortalRail,
  isNavigationItemActive,
  navigationPortals,
  portalCount,
} from "../../../../src/components/navigation/sidebarNavigation.ts";

const t = createTranslator({ locale: "en", messages: en, namespace: "navigation" });
const roles = createTranslator({ locale: "en", messages: en, namespace: "common.roles" });

const member = { role: "USER" as const, organizationName: "IST-MEIC", organizationAdministrator: false };
const labels = (user: Parameters<typeof navigationPortals>[0]) =>
  navigationPortals(user, t).map((portal) => [portal.name, portal.items.map((item) => item.label)]);

test("each role sees only the portals it can use; members get no portal rail", () => {
  assert.deepEqual(labels(member), [
    ["Workspace", ["Home", "My assessments", "Organization", "Campaigns", "Model library"]],
  ]);
  assert.deepEqual(labels({ ...member, role: "CURATOR" }).slice(1), [
    ["Curator studio", ["Evaluations", "Models", "Domains"]],
  ]);
  assert.deepEqual(labels({ ...member, role: "ADMIN" }).map(([portal]) => portal), [
    "Workspace", "Curator studio", "Admin console",
  ]);
  assert.equal(hasPortalRail(member), false);
  assert.equal(hasPortalRail({ ...member, organizationAdministrator: true }), false);
  assert.equal(hasPortalRail(null), false);
  assert.equal(hasPortalRail({ ...member, role: "CURATOR" }), true);
  assert.equal(hasPortalRail({ ...member, role: "ADMIN" }), true);
  assert.equal(navigationPortals(member, t)[0].description, "IST-MEIC");
  assert.equal(navigationPortals({ ...member, organizationName: "  " }, t)[0].description, undefined);
});

test("the current page picks its portal and marks exactly one item", () => {
  const portals = navigationPortals({ ...member, role: "ADMIN" }, t);
  const at = (pathname: string, previous?: "workspace" | "studio" | "admin") => {
    const portal = currentPortal(portals, pathname, previous);
    return [portal.id, activeNavigationItem(portal, pathname)?.label];
  };
  assert.deepEqual(at("/dashboard"), ["workspace", "Home"]);
  assert.deepEqual(at("/assessments", "studio"), ["workspace", "My assessments"]);
  assert.deepEqual(at("/assessment/D1/M1/P1"), ["workspace", undefined]);
  assert.deepEqual(at("/organization/people"), ["workspace", "Organization"]);
  assert.deepEqual(at("/organization/history", "studio"), ["workspace", "Organization"]);
  assert.deepEqual(at("/evaluate/12"), ["studio", "Evaluations"]);
  assert.deepEqual(at("/admin/users", "workspace"), ["admin", "Users & approvals"]);
  assert.deepEqual(at("/admin"), ["admin", undefined]);
  assert.deepEqual(at("/campaignsx"), ["workspace", undefined]);

  const campaigns = portals[0].items.find((item) => item.label === "Campaigns")!;
  assert.equal(isNavigationItemActive(campaigns, "/campaigns/new"), true);
});

test("models and domains stay in the portal the person came from", () => {
  const portals = navigationPortals({ ...member, role: "CURATOR" }, t);
  const at = (pathname: string, previous?: "workspace" | "studio" | "admin" | null) => {
    const portal = currentPortal(portals, pathname, previous);
    return [portal.id, activeNavigationItem(portal, pathname)?.label];
  };
  assert.deepEqual(at("/maturity-models"), ["workspace", "Model library"]);
  assert.deepEqual(at("/domains", "workspace"), ["workspace", "Model library"]);
  assert.deepEqual(at("/maturity-models/4/versions/2", "studio"), ["studio", "Models"]);
  assert.deepEqual(at("/domains", "studio"), ["studio", "Domains"]);
  // A portal the person cannot use, such as a previous account's, is ignored.
  assert.deepEqual(at("/maturity-models", "admin"), ["workspace", "Model library"]);
  assert.equal(currentPortal(navigationPortals(member, t), "/evaluate", "studio").id, "workspace");
});

test("rail counts add up the waiting work of each portal", () => {
  const [workspace, studio, admin] = navigationPortals({ ...member, role: "ADMIN" }, t);
  const counts = { pendingEvaluations: 6, pendingUsers: 2 };
  assert.equal(portalCount(workspace, counts), 0);
  assert.equal(portalCount(studio, counts), 6);
  assert.equal(portalCount(admin, counts), 2);
  assert.equal(portalCount(admin, {}), 0);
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
  const portals = navigationPortals(admin, translate);
  assert.equal(portals[0].description, "IST-MEIC");
  assert.equal(portals[0].items[0].label, "Início");
  assert.deepEqual(portals.map(portal => portal.shortName), ["Trabalho", "Estúdio", "Admin"]);
  assert.equal(activeNavigationItem(currentPortal(portals, "/domains"), "/domains")?.label, "Biblioteca de modelos");
  assert.equal(portals[1].items[0].countKey, "pendingEvaluations");
  assert.deepEqual(portals.map(({ id, href, paths, items }) => [id, href, paths, items.map(({ label, ...item }) => item)]),
    navigationPortals(admin, t).map(({ id, href, paths, items }) => [id, href, paths, items.map(({ label, ...item }) => item)]));
  assert.deepEqual(accountRoleDetails(admin, translateRoles), [
    "Administrador da organização · IST-MEIC", "Administrador da plataforma",
  ]);
  assert.equal(accountRoleLabel({ ...member, role: "CURATOR" }, translateRoles), "Curador");
});
