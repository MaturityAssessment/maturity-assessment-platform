import test from "node:test";
import assert from "node:assert/strict";
import { hasOrganizationDataAccess, isAccountBrowsePath } from "../../../src/lib/accountAccess.ts";

test("organization data requires active approved setup; browsing uses an exact route boundary", () => {
  const user = { approvalStatus: "APPROVED" as const, organizationAccess: "ACTIVE" as const };
  assert.equal(hasOrganizationDataAccess(user), true);
  for (const organizationAccess of ["REQUESTED", "DENIED", "REVOKED"] as const)
    assert.equal(hasOrganizationDataAccess({ ...user, organizationAccess }), false);
  assert.equal(hasOrganizationDataAccess({ ...user, passwordChangeRequired: true }), false);
  assert.equal(hasOrganizationDataAccess({ ...user, profileCompletionRequired: true }), false);
  assert.equal(hasOrganizationDataAccess({ ...user, approvalStatus: "PENDING" }), false);
  for (const path of ["/maturity-models", "/maturity-models/12", "/maturity-models/12/versions/3", "/domains", "/domains/4", "/account/password"])
    assert.equal(isAccountBrowsePath(path), true, path);
  for (const path of ["/assessment", "/assessment?draftId=1", "/maturity-models/new", "/maturity-models/1/edit", "/curator/maturity-models/1", "/maturity-models/1/export.xlsx", "/assessments", "/organization", "/admin/users", "/campaigns"])
    assert.equal(isAccountBrowsePath(path), false, path);
});

import fixtures from "../../../../tests/fixtures/organization-access.json" with { type: "json" };
import { canEditModule } from "../../../src/app/assessment/sharedAssessments.ts";

test("shared actor/availability fixtures and module permissions preserve read versus edit authority", () => {
  for (const actor of fixtures.actors) {
    const assessment = { permissions: { canRead: actor.read, canManage: actor.manage, canSubmit: actor.manage,
      canEditResponses: actor.edit, canEditAllModules: actor.edit, canDelete: false, assignedModuleIds: [] as number[] } };
    assert.equal(canEditModule(assessment, 1), actor.edit, actor.name);
    assessment.permissions.canEditAllModules = false;
    assert.equal(canEditModule(assessment, 1), false, actor.name);
    assessment.permissions.assignedModuleIds = [1];
    assert.equal(canEditModule(assessment, 1), actor.edit, actor.name);
  }
  for (const row of fixtures.availability) {
    const assessment = { permissions: { canRead: row.read, canManage: false, canSubmit: false,
      canEditResponses: row.write, canEditAllModules: true, canDelete: false, assignedModuleIds: [] as number[] } };
    assert.equal(canEditModule(assessment, 1), row.write, row.state);
  }
});
