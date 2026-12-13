import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import en from "../../../../messages/en.json" with { type: "json" };

// Real React rendering of production consumers; input API values are synthetic.
test("public, target and completion presentations retain distinct units and states", async () => {
  const root = resolve(import.meta.dirname, "../../../..");
  const cache = process.env.SCORING_COVERAGE_DIR ? resolve(process.env.SCORING_COVERAGE_DIR) : join(root, "node_modules/.cache");
  await mkdir(cache, { recursive: true });
  const temporary = await mkdtemp(join(cache, "scoring-presentation-"));
  try {
    await build({ entryPoints: [join(root, "src/components/campaigns/PublicCampaignReportView.tsx"), join(root, "src/app/assessment/TargetProfileResults.tsx"), join(root, "src/app/assessment/AssessmentCompletionResults.tsx"), join(root, "src/app/maturity-models/editor/steps/structure/QuestionTypeFields.tsx")], bundle: true, packages: "external", platform: "node", format: "esm", jsx: "automatic", outdir: temporary, outExtension: { ".js": ".mjs" }, logLevel: "silent" });
    const render = (component: any, props: any) => renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "en", messages: en, timeZone: "UTC", children: createElement(component, props) }));
    const PublicReport = (await import(pathToFileURL(join(temporary, "components/campaigns/PublicCampaignReportView.mjs")).href)).default;
    const report = { name: "Report", maturityModelName: "Model", maturityModelVersion: 1, overallAverage: 4.3, overallNormalizedScore: 0.8125, scoreScaleMaximum: 5, requestedAssignmentCount: 2, completedAssessmentCount: 2, includedResultCount: 1, withheldResultCount: 1, unavailableResultCount: 0, dimensions: [{ dimensionId: "D", dimensionName: "Zero normalized dimension", averageScore: 1, responseCount: 1 }], maturityLevels: [{ maturityLevel: "Optimised", participantCount: 1, percentage: 100 }] };
    const publicHtml = render(PublicReport, { report });
    assert.match(publicHtml, /Scores use the model’s maturity scale\./);
    assert.match(publicHtml, /4\.3 \/ 5/);
    assert.match(publicHtml, /Overall normalized score: 81\.25%/);
    assert.match(publicHtml, /1 \/ 5/);
    assert.match(publicHtml, /100%/);
    const legacyHtml = render(PublicReport, { report: { ...report, scoreScaleMaximum: undefined, overallAverage: null, overallNormalizedScore: null, dimensions: [] } });
    assert.match(legacyHtml, /Scores use the model’s maturity scale\./);
    assert.match(legacyHtml, /Unavailable/);
    assert.doesNotMatch(legacyHtml, /null|NaN/);

    const Target = (await import(pathToFileURL(join(temporary, "app/assessment/TargetProfileResults.mjs")).href)).default;
    const targetHtml = render(Target, { levels: [{ number: 5, name: "Optimised" }], comparison: { status: "NOT_EVALUATED", profileName: "Reference", requirements: [
      { name: "Overall", elementType: "overall", target: 5, actual: 5, status: "MET" },
      { name: "Dimension", elementType: "dimension", target: 0.8, actual: 0.8125, status: "MET" },
      { name: "Module", elementType: "module", target: 0.5, actual: null, status: "NOT_EVALUATED", reason: "SCORE_UNAVAILABLE" },
    ] } });
    assert.match(targetHtml, /Optimised/);
    assert.match(targetHtml, /81\.3%/);
    assert.match(targetHtml, /80%/);
    assert.match(targetHtml, /Score unavailable/);
    assert.doesNotMatch(targetHtml, /0\.8125 \/ 5/);

    const Completion = (await import(pathToFileURL(join(temporary, "app/assessment/AssessmentCompletionResults.mjs")).href)).default;
    const element = { elementType: "practice", name: "Reference", state: "withheld", normalizedScore: null, includedCount: 50, coverage: 25, dimensionId: "D", moduleCode: "M", practiceCode: "P" };
    const completionHtml = render(Completion, { elements: [element, { ...element, name: "Flagged", state: "flagForReview", normalizedScore: 0, includedCount: 100, coverage: 100 }] });
    assert.match(completionHtml, /Withheld/);
    assert.match(completionHtml, /Flag for review/);
    assert.match(completionHtml, /50\.0%/);
    assert.match(completionHtml, /25\.0%/);
    assert.match(completionHtml, /100\.0%/);

    const { ScaleConfigurationFields } = await import(pathToFileURL(join(temporary, "app/maturity-models/editor/steps/structure/QuestionTypeFields.mjs")).href);
    const scaleHtml = render(ScaleConfigurationFields, { question: { clientKey: "scale", type: "likert", scalePointCount: 100, scaleHighPointIsMaximum: false }, maxLevel: 5, onChange() {} });
    assert.match(scaleHtml, /type="number" min="2" max="100"/);
    assert.match(scaleHtml, /id="question-scale-scale-point-count" value="100"/);
  } finally { if (!process.env.SCORING_COVERAGE_DIR) await rm(temporary, { recursive: true, force: true }); }
});
