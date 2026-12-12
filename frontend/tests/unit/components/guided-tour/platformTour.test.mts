import assert from "node:assert/strict";
import test from "node:test";
import {
  isPlatformTourRequest,
  platformTourHref,
  platformTourPath,
  PAGE_TOUR_PATHS,
  withoutPlatformTourRequest,
} from "../../../../src/components/guided-tour/platformTour.ts";

test("the side menu uses the current menu page, with Home as the default", () => {
  assert.equal(platformTourHref(), "/dashboard?tour=start");
  for (const path of PAGE_TOUR_PATHS) {
    assert.equal(platformTourPath(path), path);
    assert.equal(platformTourHref(path), `${path}?tour=start`);
  }
});

test("detail views use their section's tour and path lookalikes do not match", () => {
  assert.equal(platformTourHref("/curator/campaigns/42"), "/curator/campaigns?tour=start");
  assert.equal(platformTourHref("/maturity-models/3"), "/maturity-models?tour=start");
  assert.equal(platformTourHref("/organization/people"), "/organization/people?tour=start");
  assert.equal(platformTourHref("/organization/assessments/17"), "/organization?tour=start");
  assert.equal(platformTourHref("/campaigns-other"), "/dashboard?tour=start");
});

test("requests are consumed once without losing other context or a deployment base path", () => {
  assert.equal(isPlatformTourRequest("?tour=start"), true);
  assert.equal(isPlatformTourRequest("?tour=other"), false);
  assert.equal(isPlatformTourRequest(""), false);
  const url = withoutPlatformTourRequest(new URL("https://app.test/filipevm/dashboard?tour=start&campaignAssignmentId=4#top"));
  assert.equal(`${url.pathname}${url.search}${url.hash}`, "/filipevm/dashboard?campaignAssignmentId=4#top");
});
