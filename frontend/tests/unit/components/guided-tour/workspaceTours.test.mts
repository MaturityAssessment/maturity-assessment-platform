import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createTranslator, type Messages } from "next-intl";
import { workspaceTourSteps, WORKSPACE_TOURS, type WorkspaceTourPage } from "../../../../src/components/guided-tour/workspaceTours.ts";
import { shouldOfferPageTour, type PageTourEligibility } from "../../../../src/components/guided-tour/pageTourState.ts";
import { PAGE_TOUR_PATHS } from "../../../../src/components/guided-tour/platformTour.ts";

const pages = Object.keys(WORKSPACE_TOURS) as WorkspaceTourPage[];
const catalog = (locale: string) => JSON.parse(readFileSync(new URL(`../../../../messages/${locale}.json`, import.meta.url), "utf8"));
const translate = (locale: "en" | "pt-PT") => createTranslator<Messages>({ locale, messages: catalog(locale), onError: error => { throw error; } });

test("every user menu page and subtab has guidance in English and Portuguese", () => {
  const en = translate("en");
  const pt = translate("pt-PT");
  assert.deepEqual(new Set(PAGE_TOUR_PATHS), new Set(["/dashboard", ...Object.values(WORKSPACE_TOURS).map(tour => tour.path)]));
  for (const page of pages) {
    for (const empty of [true, false]) for (const administrator of [true, false]) for (const canStart of [true, false]) {
      const context = { empty, administrator, canStart };
      const english = workspaceTourSteps(en, page, context);
      const portuguese = workspaceTourSteps(pt, page, context);
      assert.ok(english.length > 0);
      assert.equal(new Set(english.map(step => step.id)).size, english.length);
      assert.deepEqual(english.map(({ title, description, ...step }) => step), portuguese.map(({ title, description, ...step }) => step));
      for (let i = 0; i < english.length; i++) {
        assert.ok(english[i].title.length && english[i].description.length);
        assert.notEqual(english[i].title, portuguese[i].title);
        assert.notEqual(english[i].description, portuguese[i].description);
        assert.notEqual(english[i].target, "dashboard-side-nav", "page guidance must not repeat the platform introduction");
      }
    }
  }
});

test("empty lists focus on getting started and avoid nonexistent rows and filters", () => {
  const t = translate("en");
  for (const page of ["assessments", "organizationHistory", "models", "domains", "campaigns"] as const) {
    const empty = workspaceTourSteps(t, page, { empty: true });
    const populated = workspaceTourSteps(t, page, { empty: false });
    assert.ok(empty.length < populated.length);
    assert.ok(!empty.some(step => ["filters", "status", "open", "progress", "details", "start"].includes(step.id) && step.target !== "assessments-start"));
    assert.notEqual(empty[0].description, populated[0].description);
  }
});

test("members do not receive administrator instructions and campaign prerequisites are explained", () => {
  const t = translate("en");
  const member = workspaceTourSteps(t, "organization");
  const administrator = workspaceTourSteps(t, "organization", { administrator: true });
  assert.ok(!member.some(step => step.id === "people" || step.id === "decisions"));
  assert.ok(administrator.some(step => step.id === "people"));
  assert.notEqual(member[0].description, administrator[0].description);
  assert.notEqual(
    workspaceTourSteps(t, "campaigns", { canStart: false }).find(step => step.id === "create")?.description,
    workspaceTourSteps(t, "campaigns", { canStart: true }).find(step => step.id === "create")?.description,
  );
});

test("all invitation gates apply independently", () => {
  const eligible: PageTourEligibility = { enabled: true, completed: false, dismissed: false, ready: true, blocked: false, alreadyOffered: false };
  assert.equal(shouldOfferPageTour(eligible), true);
  for (const patch of [{ enabled: false }, { completed: true }, { dismissed: true }, { ready: false }, { blocked: true }, { alreadyOffered: true }]) {
    assert.equal(shouldOfferPageTour({ ...eligible, ...patch }), false);
  }
});

test("the API accepts every new progress identity used by the frontend", () => {
  const service = readFileSync(new URL("../../../../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/UserHelpTourService.java", import.meta.url), "utf8");
  for (const key of ["dashboard", "dashboard-activity", ...Object.values(WORKSPACE_TOURS).map(tour => tour.key)]) {
    assert.ok(service.includes(`Map.entry("${key}", 1)`), `missing backend support for ${key}`);
  }
});
