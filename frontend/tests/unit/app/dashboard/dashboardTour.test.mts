import test from "node:test";
import { createTranslator } from "next-intl";
import type { Messages } from "next-intl";
import { readFileSync } from "node:fs";
const catalogs = Object.fromEntries(["en", "pt-PT"].map(locale => [locale, JSON.parse(readFileSync(new URL(`../../../../messages/${locale}.json`, import.meta.url), "utf8"))]));
const DASHBOARD_TOUR_STEPS = dashboardTourSteps(createTranslator<Messages>({ locale: "en", messages: catalogs.en }));
import assert from "node:assert/strict";
import {
  DASHBOARD_TOUR_KEY,
  dashboardTourSteps,
  DASHBOARD_TOUR_VERSION,
} from "../../../../src/app/dashboard/dashboardTour.ts";
import {
  computeTourPosition,
  TOUR_TARGET_GAP,
  TOUR_VIEWPORT_PADDING,
  type TourPlacement,
} from "../../../../src/components/guided-tour/guidedTourGeometry.ts";

test("an empty Home explains where work appears, without describing imaginary ongoing work", () => {
  assert.equal(DASHBOARD_TOUR_KEY, "dashboard");
  assert.equal(DASHBOARD_TOUR_VERSION, 1);
  assert.deepEqual(DASHBOARD_TOUR_STEPS.map(step => step.id), ["side-navigation", "invitations", "assistant", "more-tours"]);
  assert.match(DASHBOARD_TOUR_STEPS[0].description, /where you start a new assessment/);
});

test("Home explains the actual next action for one assessment and cards for several", () => {
  const t = createTranslator<Messages>({ locale: "en", messages: catalogs.en });
  const single = dashboardTourSteps(t, { ongoingCount: 1, includeNavigation: false });
  const multiple = dashboardTourSteps(t, { ongoingCount: 3, includeNavigation: false });
  assert.equal(single[0].target, "dashboard-ongoing-work");
  assert.notEqual(single[0].description, multiple[0].description);
  for (const steps of [single, multiple]) {
    assert.ok(!steps.some(step => step.id === "side-navigation"));
    assert.ok(steps.some(step => step.id === "activity"));
    assert.ok(steps.some(step => step.id === "invitations"));
  }
});

test("Home no longer points to a New assessment button or a latest-results shortcut", () => {
  const t = createTranslator<Messages>({ locale: "en", messages: catalogs.en });
  for (const context of [{}, { ongoingCount: 1 }, { ongoingCount: 3 }]) {
    const targets = dashboardTourSteps(t, context).map(step => step.target);
    assert.ok(!targets.includes("dashboard-start-assessment"));
    assert.ok(!targets.includes("dashboard-latest-results"));
  }
});

test("Home finishes by pointing to the control that launches page tours", () => {
  const t = createTranslator<Messages>({ locale: "en", messages: catalogs.en });
  for (const context of [{}, { ongoingCount: 1 }, { ongoingCount: 3, includeNavigation: false }]) {
    const last = dashboardTourSteps(t, context).at(-1)!;
    assert.equal(last.target, "guided-tour-launcher");
    assert.match(last.description, /Open another page/);
    assert.match(last.description, /Settings/);
  }
});

test("Home describes the workspace menu and campaign work without inventing a Campaigns menu item", () => {
  for (const locale of ["en", "pt-PT"] as const) {
    const messages = catalogs[locale];
    const step = dashboardTourSteps(createTranslator<Messages>({ locale, messages }))[0];
    for (const key of ["home", "myAssessments", "organization", "modelLibrary"]) {
      assert.ok(step.description.includes(messages.navigation[key]));
    }
    assert.ok(!step.description.includes(messages.navigation.campaigns));
    assert.match(step.description, /campaign assessments|avaliações de campanhas/);
  }
});

test("uses each preferred placement when its main axis has room", () => {
  const targetRect = { top: 300, left: 400, width: 100, height: 80 };
  const cardSize = { width: 200, height: 100 };
  const viewportSize = { width: 1000, height: 800 };
  const expected: Record<TourPlacement, ReturnType<typeof computeTourPosition>> = {
    top: { top: 188, left: 350, placement: "top" },
    right: { top: 290, left: 512, placement: "right" },
    bottom: { top: 392, left: 350, placement: "bottom" },
    left: { top: 290, left: 188, placement: "left" },
  };

  for (const placement of Object.keys(expected) as TourPlacement[]) {
    assert.deepEqual(
      computeTourPosition(targetRect, cardSize, viewportSize, placement),
      expected[placement]
    );
  }
  assert.equal(TOUR_TARGET_GAP, 12);
});

test("falls back to the opposite side when the preferred side does not fit", () => {
  assert.deepEqual(
    computeTourPosition(
      { top: 20, left: 400, width: 100, height: 80 },
      { width: 200, height: 100 },
      { width: 1000, height: 800 },
      "top"
    ),
    { top: 112, left: 350, placement: "bottom" }
  );
  assert.deepEqual(
    computeTourPosition(
      { top: 300, left: 900, width: 80, height: 80 },
      { width: 200, height: 100 },
      { width: 1000, height: 800 },
      "right"
    ),
    { top: 290, left: 688, placement: "left" }
  );
});

test("clamps cross-axis coordinates inside the viewport padding", () => {
  assert.deepEqual(
    computeTourPosition(
      { top: 250, left: 0, width: 20, height: 50 },
      { width: 200, height: 100 },
      { width: 500, height: 500 },
      "bottom"
    ),
    { top: 312, left: 16, placement: "bottom" }
  );
  assert.deepEqual(
    computeTourPosition(
      { top: 430, left: 100, width: 20, height: 20 },
      { width: 100, height: 100 },
      { width: 500, height: 500 },
      "right"
    ),
    { top: 384, left: 132, placement: "right" }
  );
  assert.equal(TOUR_VIEWPORT_PADDING, 16);
});


test("tour translation changes copy without changing targets, version or progress identity", () => {
  const portuguese = dashboardTourSteps(createTranslator<Messages>({ locale: "pt-PT", messages: catalogs["pt-PT"] }));
  assert.deepEqual(portuguese.map(({ title, description, ...identity }) => identity), DASHBOARD_TOUR_STEPS.map(({ title, description, ...identity }) => identity));
  portuguese.forEach((step, index) => {
    assert.notEqual(step.title, DASHBOARD_TOUR_STEPS[index].title);
    assert.notEqual(step.description, DASHBOARD_TOUR_STEPS[index].description);
  });
});
