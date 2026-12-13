import { test as base, expect, type Request } from "@playwright/test";
import type {
  AssessmentEvidenceMetadataItem, AssessmentResponse, Evidence, MaturityModel,
  Practice, QuestionResponseRequest, UserDTO,
} from "../../src/api/types";
import type { CollaborationState, PracticeLease } from "../../src/app/assessment/sharedAssessments";

const practice = (id: number, code: string): Practice => ({
  id, code, name: `Practice ${id}`, description: `About practice ${id}`,
  questions: [{ id: id * 10, text: `Question ${id}?`, type: "boolean", required: true,
    weight: 1, help: `Read the policy for practice ${id}.` }],
});

function model(): MaturityModel {
  return {
    id: 3, name: "Workspace test model", description: "Assessment workspace tests", isActive: true,
    levels: [{ number: 1, name: "Initial" }, { number: 2, name: "Managed" }],
    dimensions: [
      { id: "D1", name: "Governance", modules: [
        { id: 101, code: "M1", name: "Governance module", practices: [practice(10, "P1"), practice(11, "P2")] },
        { id: 102, code: "M2", name: "Follow-up module", practices: [practice(12, "P1")] },
      ] },
      { id: "D2", name: "Operations", modules: [
        { id: 201, code: "M1", name: "Operations module", practices: [practice(20, "P1")] },
      ] },
    ],
  };
}

type SavePayload = { questionResponses: Record<string, QuestionResponseRequest> };
type SaveAttempt = { practiceId?: number; payload: SavePayload; failed: boolean };
export type AssessmentApp = {
  model: MaturityModel;
  assessment: AssessmentResponse;
  user: UserDTO;
  practices: CollaborationState["practices"];
  lease: PracticeLease | null;
  failSaves: boolean;
  failReviews: boolean;
  submissions: number[];
  submissionAttempts: Array<{ reviewToken: string; acknowledgeActiveEditors: boolean; acknowledgeMissingProfile: boolean }>;
  saves: SaveAttempt[];
  releases: number[];
};

async function formData(request: Request) {
  return new Response(new Uint8Array(request.postDataBuffer()!), {
    headers: { "content-type": request.headers()["content-type"] },
  }).formData();
}

/** All backend requests stay in the browser fixture; no real account or database is used. */
export const test = base.extend<{ assessmentApp: AssessmentApp }>({
  assessmentApp: [async ({ context, page, baseURL }, use) => {
    const app: AssessmentApp = {
      model: model(),
      assessment: {
        id: 41, userId: 7, maturityModelId: 3, name: "Assessment review", shared: false,
        status: "DRAFT", isCompleted: false, overallAverage: null, overallMaturityLevel: null,
        createdAt: "2026-01-01T10:00:00Z", questionEvaluations: {}, evidence: [],
        permissions: { canManage: true, canSubmit: true, canEditResponses: true,
          canDelete: false, assignedModuleIds: [101, 102, 201] },
      },
      user: {
        id: 7, name: "Workspace Tester", email: "tester@example.test", role: "USER",
        approvalStatus: "APPROVED", organizationId: 1, organizationName: "Test organization",
        organizationAccess: "ACTIVE", organizationAdministrator: true,
        helpBalloonsEnabled: false, completedHelpTours: {}, dismissedHelpTourPrompts: {},
      },
      practices: [], lease: null, failSaves: false, failReviews: false, submissions: [], submissionAttempts: [], saves: [], releases: [],
    };
    const errors: string[] = [];
    const unexpected: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await context.addCookies([{ name: "maturity_locale", value: "en", url: baseURL! }]);
    await context.addInitScript(() => {
      if (!sessionStorage.getItem("assessment-fixture-seeded")) {
        localStorage.setItem("assessment_test_token", "test");
        localStorage.setItem("assessment_test_refresh_token", "test");
        sessionStorage.setItem("assessment-fixture-seeded", "true");
      }
    });
    await context.route("**/api/**", async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, "");
      const method = request.method();
      let body: unknown;
      let status = 200;
      const practiceId = Number(path.match(/\/practices\/(\d+)/)?.[1]);

      if (path === "/user/me") body = app.user;
      else if (path === "/user/me/help-tour-preferences" && method === "PUT") {
        app.user.helpBalloonsEnabled = request.postDataJSON().recommendationsEnabled;
        body = app.user;
      }
      else if (path === "/maturity-model/3") body = app.model;
      else if (path === "/maturity-model") body = [app.model];
      else if (path === "/assessments/41") body = app.assessment;
      else if (path === "/assessments/41/submission-review") {
        if (app.failReviews) { status = 503; body = {}; }
        else if (!app.assessment.permissions?.canSubmit) { status = 403; body = { errorCode: "ACTION_NOT_ALLOWED" }; }
        else body = { assessment: app.assessment, activeEditors: app.practices, reviewToken: reviewToken(app) };
      } else if (path === "/assessments/41/submit") {
        const submit = request.postDataJSON(); app.submissionAttempts.push(submit);
        if (submit.reviewToken !== reviewToken(app)) { status = 409; body = { errorCode: "ASSESSMENT_REVIEW_STALE" }; }
        else if (app.practices.length && !submit.acknowledgeActiveEditors) { status = 409; body = { errorCode: "ACTIVE_EDITORS_ACKNOWLEDGEMENT_REQUIRED" }; }
        else {
          app.submissions.push(41); app.assessment.status = app.model.autoEvaluated !== false ? "COMPLETED" : "PENDING_REVIEW";
          app.assessment.isCompleted = app.assessment.status === "COMPLETED"; app.assessment.permissions!.canSubmit = false;
          app.assessment.permissions!.canEditResponses = false; app.practices = []; body = app.assessment;
        }
      }
      else if (path === "/assessments/41/collaboration") body = {
        assignments: app.model.dimensions.flatMap(d => d.modules.map(m => ({
          moduleId: m.id,
          people: app.assessment.permissions?.assignedModuleIds.includes(m.id!)
            ? [{ ...app.user, organizationName: "Test organization" }] : [],
        }))),
        eligiblePeople: [], invitations: [], practices: app.practices,
      };
      else if (path.endsWith("/lease/release")) {
        app.releases.push(practiceId);
        app.lease = null;
        body = {};
      } else if (path.endsWith("/lease")) {
        if (app.lease && app.lease.practiceId !== practiceId) { status = 409; body = {}; }
        else {
          app.lease ??= { practiceId, token: `lease-${practiceId}`, revision: 0,
            expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
          body = app.lease;
        }
      } else if (method === "PUT" && (path === "/assessments/drafts/41" || /\/practices\/\d+$/.test(path))) {
        const fields = await formData(request);
        const payload: SavePayload = JSON.parse(String(fields.get("practice") ?? fields.get("assessment")));
        app.saves.push({ practiceId: practiceId || undefined, payload, failed: app.failSaves });
        if (app.failSaves) { status = 500; body = { message: "Simulated save failure" }; }
        else {
          const previous = app.assessment.questionEvaluations ?? {};
          const scopedQuestionIds = new Set(app.model.dimensions.flatMap(d => d.modules.flatMap(m =>
            m.practices.filter(p => p.id === practiceId).flatMap(p => p.questions.map(q => q.id)))));
          const edits = new Set([
            ...Object.values(previous).filter(value => !practiceId || scopedQuestionIds.has(value.questionId)).map(value => value.questionId),
            ...Object.values(payload.questionResponses).map(value => value.questionId),
          ]);
          for (const questionId of edits) {
            const before = Object.values(previous).find(value => value.questionId === questionId);
            const after = Object.values(payload.questionResponses).find(value => value.questionId === questionId);
            const content = (value: { response?: unknown; choiceIndex?: number | null; respondentJustification?: string | null } | undefined) =>
              [value?.response, value?.choiceIndex, value?.respondentJustification];
            if (JSON.stringify(content(before)) !== JSON.stringify(content(after))) {
              app.assessment.questionLastEditors ??= {};
              app.assessment.questionLastEditors[questionId] = { userId: app.user.id, name: app.user.name || app.user.email };
            }
          }
          // A save replaces its response scope, including answers the user cleared.
          app.assessment.questionEvaluations = Object.fromEntries([
            ...Object.entries(previous).filter(([, value]) => practiceId && !scopedQuestionIds.has(value.questionId)),
            ...Object.entries(payload.questionResponses).map(([responseKey, value]) => [responseKey, {
              ...previous[responseKey], ...value, responseKey,
            }]),
          ]);
          const metadata: AssessmentEvidenceMetadataItem[] = JSON.parse(String(fields.get("evidenceMetadata")));
          const evidence: Evidence[] = metadata.map((item, index) => ({
            id: item.evidenceId ?? index + 1, assessmentId: 41, practiceId: item.practiceId,
            clientKey: item.clientKey, referencedQuestionIds: item.referencedQuestionIds,
            evidenceType: item.type, description: item.description, url: item.url,
            requirementCode: item.requirementCode, collectedAt: item.collectedAt, createdAt: app.assessment.createdAt,
          }));
          app.assessment.evidence = practiceId
            ? [...app.assessment.evidence!.filter(item => item.practiceId !== practiceId), ...evidence] : evidence;
          if (app.lease) app.lease = { ...app.lease, revision: app.lease.revision + 1 };
          body = practiceId ? { assessment: app.assessment, lease: app.lease } : app.assessment;
        }
      } else if (path.endsWith("/logs")) body = { entries: [] };
      else if (path === "/assessments/visible") body = [app.assessment];
      else if (path === "/campaign-assignments") body = [];
      else if (path === "/organizations/me/campaigns") body = [];
      else if (path === "/assessments/collaboration-invitations") body = [];
      else { unexpected.push(`${method} ${path}`); status = 500; body = {}; }
      await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    });
    await use(app);
    expect(errors, "uncaught browser errors").toEqual([]);
    expect(unexpected, "unmocked API requests").toEqual([]);
  }, { auto: true }],
});

export { expect };

function reviewToken(app: AssessmentApp) {
  return JSON.stringify([app.assessment.questionEvaluations, app.assessment.evidence, app.assessment.referenceDate, app.assessment.profiling, app.assessment.targetProfile]);
}
