import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createFormatter, createTranslator } from "next-intl";
import ts from "typescript";
import en from "../../../../messages/en.json" with { type: "json" };
import type { AssessmentLogPage, MaturityModel } from "../../../../src/api/types.ts";
import { summarizeTeamActivity } from "../../../../src/app/assessment/assessmentLogs.ts";
import { formatCalendarDate } from "../../../../src/app/assessment/assessmentDates.ts";
import { initials } from "../../../../src/app/assessment/assessmentTeam.ts";
import { cn } from "../../../../src/lib/utils.ts";

const require = createRequire(import.meta.url);
const ta = createTranslator({ locale: "en", messages: en, namespace: "assessment" });
const model: MaturityModel = { id: 1, name: "Security", description: "", isActive: true, dimensions: [] };
const page: AssessmentLogPage = { hasMore: false, entries: [{
  id: 1, assessmentId: 41, actorUserId: 7, actorName: "Maria", actorRole: "RESPONDENT",
  action: "ASSESSMENT_SUBMITTED", targetType: "ASSESSMENT", targetId: 41, targetLabel: "Team",
  beforeValue: "DRAFT", afterValue: "PENDING_REVIEW", occurredAt: "2026-12-06T16:00:00Z",
}] };

function descendants(node: React.ReactNode): React.ReactElement<any>[] {
  return React.Children.toArray(node).flatMap(child => React.isValidElement<{ children?: React.ReactNode }>(child)
    ? [child, ...descendants(child.props.children)] : []);
}

// Run the production activity component's effects with controlled requests and hook state.
function activityHarness(campaignId?: string) {
  const slots: any[] = [];
  const effects: { deps: unknown[]; cleanup?: () => void }[] = [];
  let stateIndex = 0, effectIndex = 0, dirty = false, stateUpdates = 0;
  let pending: (() => void)[] = [];
  const requests: { url: string; params: unknown; signal: AbortSignal;
    resolve: (data: AssessmentLogPage) => void; reject: (error: Error) => void }[] = [];
  const api = { get: (url: string, { params, signal }: { params: unknown; signal: AbortSignal }) =>
    new Promise((resolve, reject) => requests.push({ url, params, signal, resolve: data => resolve({ data }), reject })) };
  const react = {
    ...React,
    useState(initial: unknown) {
      const index = stateIndex++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], (next: unknown) => {
        const value = typeof next === "function" ? next(slots[index]) : next;
        if (!Object.is(value, slots[index])) { slots[index] = value; dirty = true; stateUpdates++; }
      }];
    },
    useEffect(effect: () => (() => void) | undefined, deps: unknown[]) {
      const index = effectIndex++;
      if (effects[index]?.deps.length === deps.length && deps.every((value, i) => Object.is(value, effects[index].deps[i]))) return;
      pending.push(() => { effects[index]?.cleanup?.(); effects[index] = { deps, cleanup: effect() }; });
    },
  };
  const exports: any = {};
  const output = ts.transpileModule(readFileSync(new URL("../../../../src/app/assessment/AssessmentOverviewTab.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const scopedRequire = (id: string) => {
    if (id === "react") return react;
    if (id === "next-intl") return { useTranslations: () => ta, useFormatter: () => createFormatter({ locale: "en", timeZone: "UTC" }) };
    if (id === "@/components/assessment/AssessmentCampaignContext") return () => null;
    if (id === "@/api/axios") return api;
    if (id === "@/lib/utils") return { cn };
    if (id === "./assessmentLogs") return { summarizeTeamActivity };
    if (id === "./assessmentDates") return { formatCalendarDate };
    if (id === "./assessmentTeam") return { initials };
    if (id === "./AssessmentCompletionNotice") return () => null;
    return require(id);
  };
  new Function("require", "exports", output)(scopedRequire, exports);
  const overview = exports.default({ title: "Team assessment", dimensions: [], stage: "answering", actions: [],
    activity: { assessmentId: 41, campaignId, model, refreshKey: "41" }, about: { rows: [] } });
  const activity = descendants(overview).find(element => typeof element.type === "function" && element.type.name === "TeamActivityCard");
  assert.ok(activity);
  const Component = activity.type as (props: any) => React.ReactNode;
  const render = () => {
    let node: React.ReactNode;
    let renders = 0;
    do {
      dirty = false; stateIndex = 0; effectIndex = 0;
      node = Component(activity.props);
      const queued = pending; pending = []; queued.forEach(effect => effect());
      assert.ok(++renders < 20, "effects settle without a render loop");
    } while (dirty);
    return node;
  };
  return { requests, render, html: () => renderToStaticMarkup(render()),
    unmount: () => effects.forEach(effect => effect.cleanup?.()),
    get stateUpdates() { return stateUpdates; },
  };
}

const settle = async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); };

test("team activity loads from the assessment or campaign endpoint and renders the returned entries", async () => {
  for (const campaignId of [undefined, "12"]) {
    const h = activityHarness(campaignId);
    assert.match(h.html(), /aria-busy="true"/);
    assert.match(h.html(), /Loading activity/);
    assert.equal(h.requests.length, 1);
    assert.equal(h.requests[0].url, campaignId ? "/api/v1/campaign-response/12/logs" : "/api/v1/assessments/41/logs");
    assert.deepEqual(h.requests[0].params, { page: 0, category: "ALL" });
    h.requests[0].resolve(page);
    await settle();
    const html = h.html();
    assert.match(html, /aria-busy="false"/);
    assert.match(html, /Maria submitted the assessment/);
    assert.match(html, /dateTime="2026-12-06T16:00:00Z"/);
    assert.doesNotMatch(html, /Loading activity/);
    h.unmount();
  }
});

test("failed activity requests expose a retry that can recover to an empty activity list", async () => {
  const h = activityHarness();
  h.render();
  h.requests[0].reject(new Error("Offline"));
  await settle();
  assert.match(h.html(), /Activity could not be loaded/);
  const retry = descendants(h.render()).find(element => element.type === "button");
  assert.ok(retry);
  retry.props.onClick();
  assert.match(h.html(), /Loading activity/);
  assert.equal(h.requests.length, 2);
  assert.equal(h.requests[0].signal.aborted, true);
  h.requests[1].resolve({ entries: [], hasMore: false });
  await settle();
  assert.equal(h.html(), "");
  h.unmount();
});

test("leaving the overview aborts activity requests and ignores late success or failure", async () => {
  for (const fail of [false, true]) {
    const h = activityHarness();
    h.render();
    h.unmount();
    assert.equal(h.requests[0].signal.aborted, true);
    const before = h.stateUpdates;
    if (fail) h.requests[0].reject(new Error("Aborted")); else h.requests[0].resolve(page);
    await settle();
    assert.equal(h.stateUpdates, before);
  }
});
