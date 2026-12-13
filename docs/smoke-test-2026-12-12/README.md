# Smoke test: campaign answered by three municipalities (2026-12-12)

Goal: complete the main use case the way demo test users will, and find obvious friction
before real sessions. Not a usability study: the "user" was an AI agent with a controlled
brief (browser only, no code or docs, only the start URL typed), so its effort and confusion
are indicative, not measured.

## Status after scoring remediation — 2026-12-13

**Findings 1–5 are resolved for their agreed scopes and verified in local development.** The scoring engine now
aggregates canonical numeric scores through the authored hierarchy before assigning maturity
levels, without intermediate display rounding. The item chart shows normalized score ranges,
counts legitimate zero scores, and no longer invents question maturity levels. PDF/XLSX score
units were corrected. The original model and answers were preserved, and all three smoke-test
assessments were corrected in place.

| Original finding | Follow-up status |
| --- | --- |
| 1. Overall result contradicts dimension scores | Resolved: backend calculation corrected; stored results, API, browser and exports verified. |
| 2. Item distribution is wrong | Resolved: normalized bins and all 15 scored items verified for each assessment. |
| 3. No Review step before team submission | Resolved in a separate submission follow-up: Review restored, active-editor acknowledgement retained, and changed saved content requires another review. See [verification](issue-3/README.md). |
| 4. Next account inherits the previous assessment after logout | Resolved in a separate authentication follow-up: ordinary logout clears the return, deliberate authentication returns remain usable, and failed assessment loads have visible recovery. See [verification](issue-4/README.md). |
| 5. Automatic results imply assessor input and an improvement priority | Resolved for the agreed presentation scope: neutral results, recorded guidance only, factual score minima/ties, clearer calculation details and consistent PDF/XLSX semantics. Assessor interpretation remains manual. See [verification](issue-5/README.md). |
| 7. Tour invitations lack a global opt-out and describe outdated navigation | Resolved for the clarified scope: every signed-in tour invitation offers the saved global opt-out; workspace and campaign-return guidance matches current navigation in English and Portuguese. Prompt frequency is unchanged. See [verification](issue-7/README.md). |
| 9. Question edit attribution is missing during team review | Resolved for the clarified scope: each question shows the last saved editor's initials, with their full name on hover or keyboard focus; detailed edits remain in Activity. See [verification](issue-9/README.md). |
| 11. Progress counts disagree | Resolved for the clarified scope: the overview warning links to its affected module within two lines; Home explicitly identifies its practice count as belonging to the current module. See [verification](issue-11/README.md). |
| 12. A plain note requires an evidence date | Resolved: plain unclassified text notes save and edit without source dates; files, links and text assigned to named requirements retain date validation. See [verification](issue-12/README.md). |
| 6, 8, 10, 13–18. Remaining navigation, guidance and other usability findings | Retained for dedicated follow-up; these verifications do not close them. |

The original run below remains the baseline. Its screenshots and downloaded files show the
pre-fix behavior. The scoring follow-up did not repeat sign-up, invitations, team editing or
submission as a new usability smoke test. The separate finding 5 follow-up verifies result
presentation, without adding automatic improvement guidance. Language and export-discoverability
findings remain open.

### Verified results for the original test data

| Municipality / assessment | Exact normalized overall | UI/API overall | Displayed score | Awarded level | Scored items by normalized range |
| --- | --- | --- | --- | --- | --- |
| Norte / 560 | 13/16 = 81.25% | 81.3% | 4.3 / 5 | 5 — Optimised | 0, 0, 3, 5, 7 |
| Sul / 561 | 35/144 = 24.305555…% | 24.3% | 2.0 / 5 | 2 — Basic | 6, 5, 3, 0, 1 |
| Centro / 562 | 37/72 = 51.388888…% | 51.4% | 3.1 / 5 | 3 — Defined | 2, 3, 4, 3, 3 |

The five chart ranges are **[0, 0.2), [0.2, 0.4), [0.4, 0.6), [0.6, 0.8), [0.8, 1]**.
Each row totals **15 scored questions**; dimension question counts are **5, 6 and 4**.
Percentages and projected scores are presentation values; awarded levels come from canonical
scores under the model's mapping. Norte therefore legitimately retains Optimised with a
displayed score of 4.3 / 5. PDF/XLSX can show more precision than the one-decimal UI, such as
81.25%; compare their declared units and precision rather than requiring identical text.

Expected values were independently derived from the original answers and the complete hierarchy,
not from old results or a flat average of all questions. The earlier rough 81.7% estimate for
Norte used already rounded dimension snapshots; the verified canonical result is **81.25%**.

Evidence:

- [Independent calculations for model 894 and assessments 560–562](../scoring-correctness/reference-cases.md).
- [Independent code review](../scoring-correctness/independent-review.md) and [coverage and executed checks](../scoring-correctness/verification.md).
- [Applied local correction and consumer verification](../scoring-correctness/artifacts/historical-apply-2026-12-13/execution.md): 14 assessment pages, 28 controller GETs, and 30 actual PDF/XLSX files checked with 2,650 independent export assertions; this includes all three original smoke-test assessments. Reapplying changed no data and recovery was rehearsed on a disposable copy. No deployment or campaign publication occurred.
- [Corrected Norte chart](../scoring-correctness/artifacts/historical-apply-2026-12-13/assessment-560-corrected-chart.png).

For a future smoke-test rerun, check all three results against the table, verify 15 scored items
including zero answers, and compare new PDF/XLSX values and units with the canonical results.
Re-test the remaining findings separately; the original severity ratings below describe their
impact during the 12 December run.

## Setup

| Role | Who | Notes |
| --- | --- | --- |
| Platform admin / assessor | existing admin account | Approvals and campaign creation done through the API (not under test). |
| Câmara Norte (2 people) | Ana Ferreira (founder, admin), Bruno Costa (joined) | Team answering, simultaneous editing. |
| Câmara Sul | Carla Mendes (founder) | Leave and come back, change answers. |
| Câmara Centro | Diogo Santos (founder) | Look at invitation, decide later, answer in one go. |

- Model: `[TEST-01] cyberDEMO` v1 (id 894): 6 modules, 15 practices, one question each.
  No practice requires evidence and there are no evidence requirements (checked in the database);
  the UI showed no evidence-required indicator. The model is **automatically evaluated**, so
  there is no evaluator step or correction round.
- Campaign 864, deadline 2027-01-15, no target profile. Assessments 560 (Norte), 561 (Sul), 562 (Centro).
- Desktop 1440 px, default language (pt-PT). Not covered: assessor/evaluator flow, campaign
  finalization and published report, other languages, phone layout, 10-minute idle release.

## Original result — 2026-12-12

The main use case works end to end without blockers: sign-up, approval, invitation, team answering,
resuming, submission and results all completed. The problems are in **understanding the results**
(priority 2) and in **submitting as a team** (priority 1).
The numeric inconsistencies reported here were subsequently resolved as documented above;
the remaining usability observations have not been re-tested in this follow-up.

| Step | Outcome |
| --- | --- |
| Sign-up (create organization / join existing) | Passed with friction |
| Org admin approves colleague | Passed |
| Accept campaign invitation | Passed with friction (details hard to find) |
| Answer, leave, come back, change answers | Passed (resume is a strength) |
| Two people on the same practice | Passed (notice names the colleague, unlocks by itself) |
| Same person, second tab | Passed, old tab turns read-only after up to ~40 s |
| Review and submit as a team | Passed with friction (no Review step) |
| Read results, decide what to improve | Original: passed with **serious** friction. Follow-ups: numeric inconsistencies and the agreed results-presentation scope resolved. Interpretation and recommendations remain the assessor's work. |
| Find result again, member sees finished state | Passed |

## Findings

Severity: **High** = fix before test users; **Medium** = likely to cost test users time or trust;
**Low** = polish. "Verified" = confirmed in code or data, not only observed. Severity reflects
the original run; dated resolution notes identify the findings closed by the scoring follow-up.

### High

1. **Resolved 2026-12-13 — overall result contradicts the dimension scores** (original defect verified).
   Norte originally showed *Optimised 4,7/5* while every dimension was lower (4,4 / 4,2 / 4,3);
   Sul showed *1,7* while every dimension was higher (2,3 / 1,8 / 1,8). The backend averaged
   dimensions' *awarded levels* (Norte: 5, 4, 5 → 4,7), while displaying dimensions as continuous
   scores. The PDF repeated the inconsistency. The fix aggregates numeric direct-child scores
   throughout the hierarchy and removes intermediate display rounding. Corrected overall values
   are **4.3 / 5, 2.0 / 5 and 3.1 / 5**, independently checked and applied to the original records;
   see the follow-up table and execution evidence above. Norte's Optimised award remains valid
   under the model's mapping. Original screenshots: `p3-12`, `p3-13`, `p3-15`.
2. **Resolved 2026-12-13 — item distribution chart is wrong** (original defect verified).
   Norte answered mostly 3–4 of 4, yet the original chart put all 15 items at "Nível 1" and said
   "15 itens estão abaixo do nível final 5"; Sul showed
   "4 pontuados" of 15. The old `assessmentResults.ts` rounded the question's normalized 0–1 score
   as if it were a 1–5 level, so scores ≥ 0,5 became level 1 and < 0,5 were dropped (Norte 15, Sul 4,
   Centro 10 match exactly). The corrected chart uses normalized score bins and authoritative
   participation, retaining zero scores. All three now show **15 scored items**, distributed as
   in the follow-up table, without claiming question maturity levels or counting every item below
   the final awarded level. Original screenshots: `p3-13`, `p3-16`; corrected chart linked above.
3. **Resolved 2026-12-13 — no Review step before team submission** (original defect verified). "Submeter pela equipa" on the overview
   submits directly (`AssessmentDashboard.tsx:240`), contrary to the DESIGN.md decision that shared
   submission goes through the same Review step. Instead, two native browser `confirm()` boxes appear,
   the first with unexplained jargon: "Submeter sem perfil-alvo? …" (`assessmentProfile.ts:11`,
   `AssessmentFlow.tsx:1214–1220`). The card also says "Envie a um revisor" while the model is
   evaluated automatically. After the last practice the bottom bar only offers "Voltar à visão geral".
   Screenshots: `p2-18`, `p2-19`, `p3-09`, `p3-10`, `p3-11`.
   Follow-up: every submission entry point now opens Review; automatic/manual outcomes and
   profile comparison are explained there. Active editors require acknowledgement that unsaved
   work is excluded and editing will close. Backend freshness checks require another review
   when saved content changes. Verified with browser journeys and disposable PostgreSQL
   integration tests; see [implementation and verification](issue-3/README.md). The original
   assessments were preserved; no deployment or full application-database smoke rerun occurred.
4. **Resolved 2026-12-13 — next person to sign in lands on the previous user's assessment** (original defect verified). Signing out on an
   assessment page leaves `login?returnTo=<that assessment>` (`assessment/layout.tsx:40`); Carla
   signed in there and got "Não foi possível abrir a avaliação · Este convite para a campanha é
   inválido…". Likely in a test session on shared computers. Screenshot: `p2-11`.
   Follow-up: ordinary logout now clears the inherited destination while bookmarks, session-expiry
   returns and deliberate account switching retain safe exact links. Denied loads show account-appropriate
   recovery instead of an invalid-invitation message or empty page. Browser fixtures and disposable
   PostgreSQL authorization checks passed; see [implementation and verification](issue-4/README.md).
   No deployment or application-database smoke rerun occurred.
5. **Results don't say what to improve.** Only the weakest *dimension* is named; no practice-level
   list of weak answers, no recommendations ("O revisor não acrescentou recomendações finais" on an
   automatic model), and the "Conclusão e condições de cálculo" table lists every practice as
   "Calculado 100% / 100%" under technical text. Ties (1,8 = 1,8) aren't explained. Answer scale
   0–4 vs result scale 1–5 is never explained, and answer option "1 – Initial" shares its name with
   the maturity level "Initial". Screenshots: `p3-12` to `p3-18`.
   Resolved for the agreed presentation scope on 2026-12-13: neutral result labels,
   recorded assessor guidance only, correct lowest-score comparisons and ties,
   expandable calculation details, scale explanations and consistent PDF/XLSX
   semantics. Automatic feedback and roadmap generation are outside the scope;
   interpretation and recommendations remain the assessor's work. See the
   [investigation](../plans/smoke-test-2026-12-12-issue-5-result-interpretation.md) and
   [implementation and verification](issue-5/README.md). No application-database
   smoke rerun or deployment occurred.

### Medium

6. **Model content and outputs in English inside the Portuguese UI**: questions, options, level
   names, and the PDF export (headings like "FINAL ASSESSMENT RESULT"). For Portuguese test users,
   use a Portuguese model or decide the UI language deliberately.
7. **Guided-tour prompts are too frequent**: 5 prompts in about 10 minutes, covering answers and
   charts; "Agora não" vs the X is unclear. Tour copy mentions a "Campanhas" menu item that does not
   exist (it is a tab under Organização) and "a ligação do convite da campanha", which users never get.
   Screenshots: `p2-02`, `p2-08`, `p2-24`.
   Resolved on 2026-12-13 for the clarified scope: frequency itself is acceptable; the missing
   global opt-out on invitations beyond Home was the problem. All signed-in page, assessment
   overview, module and practice invitations now offer the same saved opt-out with retry feedback.
   Manual tours remain available. Home describes the current workspace menu, and all assessment
   tours explain the existing **As minhas avaliações / My assessments** return control rather than
   an invitation link. The old organization Campaigns tab is also historical: the current
   Organization page contains shared work, results and pending decisions. See
   [implementation and verification](issue-7/README.md).
8. **Invitation details are hard to reach**: the Home invitation card only has Accept/Decline and
   its title isn't clickable; details are only under Organização → Campanhas → "Rever". Accepting
   gives no confirmation. Screenshots: `p2-21`, `p2-22`.
9. **Resolved 2026-12-13 for the clarified question-attribution scope — team review is hard for the coordinator**: no view of answers by person; the practice page
   doesn't show who answered; only the Atividade log does, with code labels
   ("DEMO-D2 / DEMO-D2-M1 / DEMO-D2-M1-P3") and rows to expand. Changing a colleague's answer gives
   no notice to either person. A teammate's note sits below the fold without its author.
   Screenshots: `p3-02` to `p3-07`, `p3-23`.
   Follow-up: questions now show the last saved respondent editor's initials with
   their full name in a hover/focus tooltip, derived from the existing audit history.
   Attribution updates after saves and team refreshes, survives clearing an answer,
   and is unaffected by unchanged saves or evaluator reviews. Detailed edits remain
   retrievable in Activity. A separate by-person view, notifications and note-specific
   authorship are outside this clarified scope. See [implementation and verification](issue-9/README.md).
10. **Navigation dead ends**: at the end of a dimension the main button is "Voltar à visão geral"
    instead of the next open module; "Módulo seguinte" opens a cover page needing another click;
    module rows on Home aren't clickable. Screenshots: `p2-08`, `p2-15`, `p3-08`.
11. **Resolved 2026-12-13 for the clarified scope — progress counts disagree**: Home "Faltam 2 de 3 práticas" counts only the current module;
    the overview said "1 resposta obrigatória em falta" while 6 practices were empty.
    Screenshots: `p3-01`, `p3-05`.
    Follow-up: Home now says the practice count is for this module. The overview keeps
    warnings scoped to practices already visited and adds a clickable affected module
    on the second line. Additional affected modules have a compact count; long text
    truncates within the two-line limit. Returned assessments still show all blockers.
    See [implementation and verification](issue-11/README.md).
12. **Resolved 2026-12-13 — a plain note requires "Data da evidência (obrigatório)"**. Original screenshot: `p2-07`.
    Follow-up: plain text notes without a named requirement can be created and edited
    without a source date, with no date field or unknown-date label. Named text evidence,
    files and links retain their source-date rules; existing dates are preserved.
    Frontend/backend validation and English/Portuguese browser journeys are verified;
    see [implementation and verification](issue-12/README.md).

### Low

13. **Public organization list shows every organization** (verified), including unapproved and test
    ones, to anyone on the sign-up page; anyone can ask to join an unapproved organization
    (`OrganizationService.directory` has no status filter). Backend. Screenshot: `p1-13`.
14. **Sign-up copy**: no job-role field (set later under Organização); "A sua organização fixa";
    small "Nova/Existente" toggle; "approval by an organization administrator" shown for a new
    organization; technical password hint ("72 bytes UTF-8"); amber, vague confirmation. The
    pending sign-in error contradicts the form and gives no contact. No "forgot password" link.
    Screenshots: `p1-02`, `p1-04`, `p1-12`.
15. **Exports**: two separate export entry points (results PDF/XLSX vs "Exportar respostas"),
    no download confirmation, file names without the organization. Screenshot: `p3-19`.
    Follow-up: numeric contents and score units were corrected and verified; the discovery,
    confirmation and file-naming observations in this finding remain pending re-test.
16. **Codes shown to users**: "DEMO-D2-M2-P2 ·" on Home, a note checkbox labelled
    "DEMO-Q-D1-M1-P3", code paths in Atividade.
17. **Shared editing timing**: after a second tab takes over, the old tab still looks editable for
    up to ~40 s; when a colleague leaves, the practice unlocks after ~10 s without saying so.
    Screenshots: `c-01` to `c-05`.
18. Sign-out shows no confirmation; the role label "Interlocutor" is unexplained.

### Discounted

- Date field "mm/dd/yyyy" and "Please fill out this field." in English come from the test browser's
  en-US locale; Portuguese browsers localize them.
- Home activity omits your own actions by design.
- Console: only expected 401/403/409 responses during this run; older dev-server errors in the log
  (missing chunks, `MemberImportManagement` module) predate it.

## What worked well

- Autosave feedback ("A guardar…" → "Todas as alterações guardadas") is clear and reassuring.
- Home "A seguir para si" plus the module table with authors made resuming and seeing teammates'
  progress immediate, for both Carla and Bruno.
- Simultaneous editing: "Bruno Costa está a editar esta prática. Pode lê-la agora…" with a
  read-only badge and presence avatar; it unlocks by itself.
- Results are one or two clicks from Home, and members clearly see the assessment is finished.

## Test data left in the local database

- Accounts `demo.ana`, `demo.bruno`, `demo.carla`, `demo.diogo` `@example.com` (password given in the
  session, not stored here), organizations 31–33, campaign 864 (open), assessments 560–562 (completed).
- On 2026-12-13, results for 560–562 were corrected in place with prior results preserved in the
  repair audit. Original model definitions, respondent answers and reviewer decisions were unchanged.
- Screenshots: `.playwright-mcp/smoke/` (p1 sign-up, p2 answering, p3 submission and results,
  c concurrency). Exports: `.playwright-mcp/verificacao-rapida-*.pdf|xlsx`. These are **pre-fix**
  artifacts, retained as historical evidence; use the linked follow-up evidence for corrected results.
