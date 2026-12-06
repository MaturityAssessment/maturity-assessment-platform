import test from "node:test";
import assert from "node:assert/strict";
import { canManageLibrary, modelLibraryPaths, portalForPath } from "../../../../src/components/navigation/portalRoutes.ts";

test("the URL selects the area for lists, detail pages, editors and evaluation sessions", () => {
  for (const path of ["/curator", "/curator/domains", "/curator/maturity-models/3/versions/4", "/curator/maturity-models/new", "/curator/assessment/D/M/P"]) assert.equal(portalForPath(path), "studio");
  for (const path of ["/domains", "/maturity-models/3", "/assessment", "/curator-other"]) assert.equal(portalForPath(path), "workspace");
  assert.equal(portalForPath("/admin/users"), "admin");
  assert.deepEqual(modelLibraryPaths("studio"), { models: "/curator/maturity-models", domains: "/curator/domains" });
  assert.deepEqual(modelLibraryPaths("workspace"), { models: "/maturity-models", domains: "/domains" });
});

test("management requires both Studio and a curator or admin account", () => {
  for (const role of [undefined, "USER", "CURATOR", "ADMIN"]) {
    assert.equal(canManageLibrary(role, "workspace"), false);
    assert.equal(canManageLibrary(role, "admin"), false);
    assert.equal(canManageLibrary(role, "studio"), role === "CURATOR" || role === "ADMIN");
  }
});
