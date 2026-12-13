export interface UserDTO {
  memberImportBatchId?: string | null;
  organizationId?: number;
  organizationAccess?: import("./organizations").OrganizationAccess;
  organizationAdministrator?: boolean;
  informativeRole?: string | null;
  profileCompletionRequired?: boolean;
  id: number;
  email: string;
  name?: string | null;
  organizationName?: string | null;
  role: "ADMIN" | "USER" | "CURATOR";
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED";
  rejectedAt?: string | null;
  rejectedByUserId?: number | null;
  helpBalloonsEnabled: boolean;
  completedHelpTours: Record<string, number>;
  dismissedHelpTourPrompts: Record<string, number>;
  passwordChangeRequired?: boolean;
}

export interface MaturityLevel {
  number: number;
  name: string;
  description?: string | null;
}

export type AggregationRule =
  | "AVERAGE"
  | "WEIGHTED_AVERAGE"
  | "MINIMUM"
  | "MAXIMUM"
  | "SUM"
  | "MEDIAN";

export interface MappingRule {
  levelNumber: number;
  /** Inclusive lower bound on the normalized 0-1 dimension score. */
  minimumScore: number;
}



export type DependencyCondition =
  | { type: "boolean"; answers: boolean[] }
  | { type: "multiple_choice"; optionIds: string[] }
  | { type: "likert"; points: number[] };

export type BranchingExpression =
  | { kind: "parent"; code: string; predicate: { kind: "answered" } | { kind: "in"; values: Array<string | number | boolean | { notApplicable: true }> } }
  | { kind: "and" | "or"; conditions: BranchingExpression[] }
  | { kind: "not"; condition: BranchingExpression };

export interface BranchingRule { version: 1; when: BranchingExpression }

export interface QuestionChoice {
  id?: string;
  label: string;
  score: number;
  /** Non-negative cumulative value for Multiple Selection options. */
  rawValue?: number;
}

export interface Question {
  id?: number; // Numeric database ID (unique identifier)
  practiceId?: number; // FK to parent Practice
  code?: string;
  sortOrder?: number;
  weight: number;
  text: string;
  type:
    | "boolean"
    | "likert"
    | "multiple_choice"
    | "multiple_selection"
    | "numeric"
    | "percentage"
    | "open_answer";
  help: string;
  dependsOnQuestionId?: number; // Reference to parent question ID (numeric) within same practice
  dependsOnQuestionCode?: string;
  dependencyCondition?: DependencyCondition | null;
  branchingRule?: BranchingRule | null;
  hiddenScore?: number | null;
  required?: boolean; // Whether this question must be answered
  /** Boolean answer that receives normalized score 1; the other receives 0. */
  booleanCorrectAnswer?: boolean;
  allowNotApplicable?: boolean;
  /** Normalized score (0 to 1) awarded when N/A is selected. */
  notApplicableScore?: number | null;
  /** Options use score for multiple_choice and rawValue for multiple_selection. */
  choices?: QuestionChoice[];
  /** Independent configuration for Scale (internally `likert`) questions. */
  scalePointCount?: number;
  scaleMinLabel?: string | null;
  scaleMaxLabel?: string | null;
  scaleHighPointIsMaximum?: boolean;
  /** Inclusive integer bounds and scoring direction for numeric/percentage questions. */
  rangeMin?: number;
  rangeMax?: number;
  rangeHighValueIsMaximum?: boolean;
  /** Stable key for list identity (DnD); not sent to API */
  clientKey?: string;
}

export interface EvidenceRequirement {
  /** Local question codes; omitted means whole-practice scope. */
  questionCodes?: string[] | null;
  code: string;
  name: string;
  instructions: string;
  required: boolean;
  format: "FILE" | "URL" | "FILE_OR_URL" | "ANY";
  frequency?: "adhoc" | "monthly" | "quarterly" | "yearly";
  maxAgeDays?: number | null;
}

export interface Evidence {
  id: number;
  assessmentId: number;
  practiceId: number;
  referencedQuestionIds?: number[];
  requirementCode?: string | null;
  collectedAt?: string | null;
  /** Ephemeral client identity echoed by draft saves for safe reconciliation. */
  clientKey?: string | null;
  description: string;
  evidenceType: "FILE" | "URL" | "TEXT";
  fileName?: string | null;
  fileSize?: number | null;
  fileType?: string | null;
  url?: string | null;
  createdAt: string;
  downloadUrl?: string | null;
}

export interface AssessmentEvidenceInputItem {
  id: string;
  evidenceId?: number;
  practiceId: number;
  referencedQuestionIds?: number[];
  requirementCode?: string | null;
  collectedAt?: string | null;
  type: "file" | "link" | "text";
  description: string;
  file: File | null;
  fileName?: string | null;
  fileSize?: number | null;
  fileType?: string | null;
  url: string;
  downloadUrl?: string | null;
}

export interface AssessmentEvidenceMetadataItem {
  evidenceId?: number;
  itemKey?: string;
  clientKey?: string;
  practiceId: number;
  referencedQuestionIds?: number[];
  requirementCode?: string | null;
  collectedAt?: string | null;
  type: "FILE" | "URL" | "TEXT";
  description: string;
  url?: string;
}

export interface Practice {
  requiresEvidence?: boolean;
  evidenceRequirements?: EvidenceRequirement[];
  id?: number; // Numeric database ID (unique identifier)
  moduleId?: number; // FK to parent Module
  code?: string;
  name: string;
  description?: string;
  weight?: number;
  aggregationRule?: AggregationRule;
  childStateGatingRules?: ChildStateGatingRule[];
  conditionalGatingRules?: ConditionalGatingRule[];
  scoreLimits?: ScoreLimit[];
  completionGatingMetadata?: { name?: string; description?: string };
  minimumCoverage?: number;
  minimumIncludedCount?: number;
  questions: Question[];
}

export interface Module {
  id?: number;
  /** Earlier modules in this dimension; all must be complete to unlock this module. */
  prerequisiteModuleCodes?: string[];
  /** Symmetric visibility relationships within the same dimension. */
  coRequisiteModuleCodes?: string[];
  mutexModuleCodes?: string[];
  /** Informational editor notes only; these never impose constraints. */
  mandatoryBadge?: boolean;
  reinforcesModuleCodes?: string[];
  substitutesModuleCodes?: string[];
  /** Omitted on older models means visible. Stored per model version. */
  visible?: boolean;
  dimensionId?: number; // FK to parent Dimension
  code?: string;
  name: string;
  description?: string;
  weight?: number; // For aggregation, defaults to 1.0
  aggregationRule?: AggregationRule;
  childStateGatingRules?: ChildStateGatingRule[];
  conditionalGatingRules?: ConditionalGatingRule[];
  scoreLimits?: ScoreLimit[];
  completionGatingMetadata?: { name?: string; description?: string };
  minimumCoverage?: number;
  minimumIncludedCount?: number;
  /** 0-based order within the dimension (from API / persisted). */
  sortOrder?: number;
  practices: Practice[];
}

export interface Dimension {
  id?: string;
  name: string;
  description?: string | null;
  weight?: number;
  aggregationRule?: AggregationRule;
  mappingRules?: MappingRule[];
  childStateGatingRules?: ChildStateGatingRule[];
  conditionalGatingRules?: ConditionalGatingRule[];
  scoreLimits?: ScoreLimit[];
  completionGatingMetadata?: { name?: string; description?: string };
  minimumCoverage?: number;
  minimumIncludedCount?: number;
  /** 0-based order within the model (from API / persisted). */
  sortOrder?: number;
  modules: Module[];
}

export interface NotApplicableAnswer {
  notApplicable: true;
}

export interface AssessmentData {
  organization_name?: string;
  assessor_name?: string;
  [key: string]: any;
}

export type EvidenceFreshnessStatus = "MISSING" | "CURRENT" | "OUTDATED" | "UNKNOWN_DATE" | "NO_EXPIRY";
export interface EvidenceFreshnessSummary {
  evaluatedOn: string;
  calculatedAt: string;
  nextRefreshAt: string | null;
  requiredIndicatorCount: number;
  outdatedIndicatorCount: number;
  unknownDateIndicatorCount: number;
  missingIndicatorCount: number;
  indicators: Array<{
    practiceId: number; practiceName: string;
    requirementCode: string; requirementName: string;
    required: boolean; satisfied: boolean;
    status: EvidenceFreshnessStatus; maxAgeDays: number | null;
    validThrough: string | null;
    records: Array<{ evidenceId: number; collectedAt: string | null; status: EvidenceFreshnessStatus; ageDays: number | null; validThrough: string | null }>;
  }>;
}

export interface AssessmentLog {
  id: number;
  assessmentId: number;
  actorUserId: number;
  /** Optional campaign membership context; the actor is always actorUserId. */
  actorCampaignParticipantId?: number | null;
  actorOrganizationId?: number | null;
  assessedOrganizationId?: number | null;
  campaignId?: number | null;
  actorName?: string | null;
  actorEmail?: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: number;
  targetLabel: string;
  beforeValue: unknown;
  afterValue: unknown;
  occurredAt: string;
}

export interface AssessmentLogPage {
  entries: AssessmentLog[];
  hasMore: boolean;
}

export interface QuestionLastEditor {
  userId: number;
  /** Name snapshot from the saved edit; email is a fallback for older records. */
  name: string;
}

export interface AssessmentResponse {
  /** Latest saved respondent edit per question ID, including cleared answers. */
  questionLastEditors?: Record<string, QuestionLastEditor>;
  shared?: boolean;
  assessedOrganizationId?: number;
  assessedOrganizationName?: string;
  name?: string;
  context?: string;
  metadataRevision?: number;
  moduleAssignmentsEnabled?: boolean;
  collaborationRevision?: number;
  availability?: "AVAILABLE" | "CAMPAIGN_REMOVED" | "CAMPAIGN_REACCEPTANCE_REQUIRED" | "CAMPAIGN_FINALIZED" | "LEGACY_ARCHIVE" | "ORGANIZATION_CLOSED";
  creator?: { userId: number | null; name: string | null; accountDeleted: boolean };
  permissions?: {
    canRead?: boolean;
    canEditAllModules?: boolean;
    canManage: boolean;
    canSubmit: boolean;
    canEditResponses: boolean;
    canDelete: boolean;
    assignedModuleIds: number[];
  };
  profiling?: AssessmentProfiling | null;
  targetProfileComparison?: TargetProfileComparison | null;
  id: number;
  referenceDate?: string;
  referenceDateInferred?: boolean;
  historicalEvidenceValidity?: EvidenceFreshnessSummary;
  currentEvidenceFreshness?: EvidenceFreshnessSummary;
  overallAverage: number | null;
  overallNormalizedScore?: number | null;
  overallMaturityLevelNumber?: number | null;
  scoringCalculationIdentity?: { version: string; modelFingerprint: string; inputFingerprint: string } | null;
  overallPercentageScore?: number;
  overallMaturityLevel: string | null;
  isCompleted: boolean;
  status?: "DRAFT" | "PENDING_REVIEW" | "CHANGES_REQUESTED" | "COMPLETED";
  maturityModelId?: number;
  /** Version of the maturity model used for this assessment (from API). */
  maturityModelVersion?: number;
  /** Domain of the maturity model used for this assessment (from API). */
  domainName?: string | null;
  evaluatorInsight?: string | null;
  questionEvaluations?: Record<string, QuestionEvaluationResponse>;
  evidence?: Evidence[];
  dimensionResults?: DimensionResultResponse[];
  createdAt: string;
  updatedAt?: string;
  userEmail?: string; // User email (populated when fetching all assessments)
  userId?: number; // User ID (populated when fetching all assessments)
  campaignId?: number;
  campaignName?: string;
  campaignParticipantId?: number;
  campaignEndsAt?: string;
  targetProfile?: TargetProfile | null;
  includedCount?: number | null;
  coverage?: number | null;
  scoreState?: string | null;
  elementResults?: AssessmentElementResult[] | null;
}

export interface DimensionResultResponse {
  dimensionId: string;
  dimensionName: string;
  dimensionDescription?: string | null;
  averageScore: number | null;
  normalizedScore?: number | null;
  percentageScore?: number | null;
  maturityLevel: string | null;
  maturityLevelNumber?: number | null;
  totalQuestions: number;
  totalScore: number;
  includedCount?: number | null;
  coverage?: number | null;
  scoreState?: string | null;
}

export type QuestionEvaluationStatus = "ACCEPTED" | "ADJUSTED" | "FLAGGED";

export interface QuestionResponseRequest {
  questionId: number;
  response: unknown;
  choiceIndex?: number;
  respondentJustification?: string;
}

export interface QuestionEvaluationRequest {
  questionId?: number;
  validationStatus?: QuestionEvaluationStatus;
  manualScore?: number;
  reviewerNote?: string;
}

export interface QuestionEvaluationResponse {
  id?: number;
  responseKey: string;
  questionId: number;
  response?: unknown;
  choiceIndex?: number | null;
  initialScore?: number | null;
  respondentJustification?: string | null;
  validationStatus?: QuestionEvaluationStatus | null;
  manualScore?: number | null;
  reviewerNote?: string | null;
  respondentUpdated?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ManualEvaluationRequest {
  manualScores: Record<string, number>;
  questionEvaluations?: Record<string, QuestionEvaluationRequest>;
  evaluatorInsight?: string;
}

export interface AgentDocumentSummary {
  evidenceId?: number | null;
  practiceId?: number | null;
  referencedQuestionIds?: number[];
  evidenceType?: string | null;
  fileName?: string | null;
  urlHost?: string | null;
  urlPath?: string | null;
  summary?: string | null;
  extractedCharacters?: number | null;
  truncated?: boolean | null;
  warning?: string | null;
}

export interface AgentEvaluationWarning {
  severity: "low" | "medium" | "high" | string;
  questionId?: number | null;
  responseKey?: string | null;
  message: string;
  recommendation?: string | null;
}

export interface AgentQuestionEvaluationDraft extends QuestionEvaluationRequest {
  confidence?: number | null;
  rationale?: string | null;
}

export interface AgentEvaluationDraftResponse {
  assessmentId: number;
  generatedAt?: string;
  model?: string | null;
  confidence?: number | null;
  summary: string;
  finalRemarks?: string | null;
  questionEvaluations: Record<string, AgentQuestionEvaluationDraft>;
  warnings: AgentEvaluationWarning[];
  nextSteps: string[];
  documentSummaries: AgentDocumentSummary[];
  processingNotes: string[];
}

export interface Domain {
  id: number;
  name: string;
  description?: string;
  iconKey?: string;
  colorKey?: string;
  maturityModelCount?: number;
  hasActiveMaturityModel?: boolean;
}

export interface CreateDomainRequest {
  name: string;
  description?: string;
  iconKey?: string;
  colorKey?: string;
}

export interface UpdateDomainAppearanceRequest {
  iconKey: string;
  colorKey: string;
}

export interface MaturityModel {
  targetProfiles?: TargetProfileConfiguration | null;
  id: number;
  name: string;
  description: string;
  changelogMarkdown?: string | null;
  isActive: boolean;
  autoEvaluated?: boolean;
  version?: number;
  baseModelId?: number;
  creatorId?: number;
  creatorName?: string | null;
  createdAt?: string;
  updateMode?: "REPLACED" | "VERSIONED";
  assessmentUsageCount?: number;
  aggregationRule?: AggregationRule;
  domainId?: number;
  domain?: Domain;
  /** Maturity scale 1..N (at least 2); used only for dimension and overall results. */
  levels?: MaturityLevel[];
  dimensions: Dimension[];
}

export interface MaturityModelSummary {
  id: number;
  name: string;
  description: string;
  domainIconKey?: string;
  domainColorKey?: string;
  dimensionCount: number;
  moduleCount: number;
  totalQuestions: number;
  levelCount: number;
  isActive: boolean;
  autoEvaluated?: boolean;
  version?: number;
  baseModelId?: number;
  domainId?: number;
  domainName?: string;
  creatorName?: string | null;
  createdAt: string;
}

export type CampaignAssessmentStatus =
  | "DRAFT"
  | "PENDING_REVIEW"
  | "CHANGES_REQUESTED"
  | "COMPLETED";

/** Campaign membership/progress view for a regular platform user; not a separate user type. */
export type CampaignMode = "INDIVIDUAL" | "SHARED_ORGANIZATION";
export interface CampaignParticipant {
  included?: boolean;
  invitationRound?: number;
  acceptedRound?: number | null;
  retainedWork?: boolean;
  removedAt?: string | null;
  cleanedAt?: string | null;
  organizationClosed?: boolean;
  historicalTargetUnresolved?: boolean;
  campaignId?: number;
  campaignName?: string;
  mode?: CampaignMode;
  endsAt?: string;
  organizationId?: number | null;
  organizationName?: string | null;
  invitationStatus?: "PENDING" | "ACCEPTED" | "DECLINED" | "REVOKED" | "EXPIRED" | "ACCOUNT_REJECTED";
  recipientRejected?: boolean;
  displayName?: string;
  resolvedAt?: string | null;
  id: number;
  email: string | null;
  completed: boolean;
  assessmentId?: number | null;
  assessmentStatus?: CampaignAssessmentStatus | null;
  revokedAt?: string | null;
  createdAt: string;
  /** Campaign creator view only: progress facts, never answers. */
  answeredQuestionCount?: number | null;
  totalQuestionCount?: number | null;
  submittedAt?: string | null;
  lastActivityAt?: string | null;
}

export interface CampaignSummary {
  kind?: "ORGANIZATION" | "LEGACY_ARCHIVE";
  managementRevision?: number;
  finalizedAt?: string | null;
  frozenMetrics?: boolean;
  mode: CampaignMode;
  id: number;
  name: string;
  endsAt: string;
  maturityModelId: number;
  maturityModelName: string;
  maturityModelVersion: number;
  participantCount: number;
  completedParticipantCount: number;
  createdAt: string;
  /** Requested assessments per stage: completed, review, returned, answering, waiting, closed. */
  stageCounts?: Record<string, number>;
}

export interface CampaignDetail {
  description?: string | null;
  kind?: "ORGANIZATION" | "LEGACY_ARCHIVE";
  managementRevision?: number;
  finalizedAt?: string | null;
  frozenMetrics?: boolean;
  targetProfile: TargetProfile | null;
  profileRevision: number;
  profileLocked: boolean;
  mode: CampaignMode;
  id: number;
  name: string;
  endsAt: string;
  maturityModelId: number;
  maturityModelName: string;
  maturityModelVersion: number;
  createdAt: string;
  updatedAt: string;
  participants: CampaignParticipant[];
}

export interface CampaignMaturityLevelResult {
  maturityLevel: string;
  participantCount: number;
  percentage: number;
}

export interface CampaignDimensionResult {
  withheldResultCount: number;
  unavailableResultCount: number;
  dimensionId: string;
  dimensionName: string;
  averageScore: number | null;
  responseCount: number;
  minScore?: number | null;
  maxScore?: number | null;
  /** Normalized 0..1, comparable with target profile minimums. */
  averageNormalizedScore?: number | null;
  minNormalizedScore?: number | null;
  maxNormalizedScore?: number | null;
  targetNormalizedScore?: number | null;
}

export interface CampaignParticipantDimensionScore {
  dimensionId: string;
  score: number | null;
  normalizedScore: number | null;
  targetStatus: TargetProfileStatus | null;
}

export interface CampaignParticipantResult {
  organizationClosed?: boolean;
  displayName?: string;
  organizationId?: number | null;
  organizationName?: string | null;
  scoreState: "computed" | "flagForReview" | "withheld" | "unavailable";
  participantId?: number | null;
  email: string | null;
  assessmentId: number;
  overallScore: number | null;
  overallMaturityLevel?: string | null;
  evaluatedAt?: string | null;
  targetStatus?: TargetProfileStatus | null;
  dimensions?: CampaignParticipantDimensionScore[];
}

export interface CampaignResults {
  overallNormalizedScore?: number | null;
  scoreScaleMaximum?: number | null;
  frozenMetrics?: boolean;
  historicalContributorCount?: number;
  requestedAssignmentCount: number;
  participatingOrganizationCount: number;
  invitedPeopleCount: number;
  activeCollaboratorCount: number;
  submittedAssessmentCount: number;
  returnedAssessmentCount: number;
  completedAssessmentCount: number;
  includedResultCount: number;
  withheldResultCount: number;
  unavailableResultCount: number;
  completionRate: number;
  campaignId: number;
  participantCount: number;
  submittedParticipantCount: number;
  evaluatedParticipantCount: number;
  overallAverage?: number | null;
  maturityLevels: CampaignMaturityLevelResult[];
  dimensions: CampaignDimensionResult[];
  participants: CampaignParticipantResult[];
}

export interface CreateCampaignRequest {
  description?: string;
  profile?: { existingProfileId?: string; customProfile?: TargetProfile } | null;
  mode?: CampaignMode;
  organizationIds?: number[];
  name: string;
  endsAt: string;
  maturityModelId: number;
  participantEmails?: string[];
}

export interface CampaignInvitationResponse {
  participantId: number;
  campaignId: number;
}

export interface CampaignAssessmentSession {
  campaignName: string;
  participantEmail: string;
  endsAt: string;
  assessment: AssessmentResponse;
}

export interface PracticeForm {
  requiresEvidence?: boolean;
  evidenceRequirements?: EvidenceRequirement[];
  id?: number; // Numeric database ID (unique identifier)
  moduleId?: number; // FK to parent Module
  code?: string;
  name: string;
  description?: string;
  weight?: number;
  questions: Question[];
}

export interface ModuleForm {
  /** Earlier modules in this dimension; all must be complete to unlock this module. */
  prerequisiteModuleCodes?: string[];
  /** Symmetric visibility relationships within the same dimension. */
  coRequisiteModuleCodes?: string[];
  mutexModuleCodes?: string[];
  /** Informational editor notes only; these never impose constraints. */
  mandatoryBadge?: boolean;
  reinforcesModuleCodes?: string[];
  substitutesModuleCodes?: string[];
  /** Omitted on older models means visible. Stored per model version. */
  visible?: boolean;
  code?: string;
  name: string;
  description?: string;
  weight?: number;
  sortOrder?: number;
  practices: PracticeForm[];
}

export interface DimensionForm {
  id?: string;
  name: string;
  description?: string | null;
  sortOrder?: number;
  modules: ModuleForm[];
}

export interface MaturityModelForm {
  name: string;
  description: string;
  changelogMarkdown?: string;
  autoEvaluated?: boolean;
  domainId?: number;
  aggregationRule?: AggregationRule;
  levels: MaturityLevel[];
  dimensions: DimensionForm[];
}

export type ModelEditorQuestionType = Question["type"];

export interface ModelEditorQuestion {
  elementKey?: string | null;
  clientKey: string;
  code: string;
  codeLocked?: boolean;
  weight: number;
  text: string;
  type: ModelEditorQuestionType;
  help: string;
  dependsOnQuestionCode?: string;
  dependencyCondition?: DependencyCondition | null;
  branchingRule?: BranchingRule | null;
  hiddenScore?: number | null;
  required: boolean;
  booleanCorrectAnswer: boolean;
  allowNotApplicable?: boolean;
  notApplicableScore?: number | null;
  choices?: QuestionChoice[];
  scalePointCount: number;
  scaleMinLabel: string;
  scaleMaxLabel: string;
  scaleHighPointIsMaximum: boolean;
  rangeMin: number;
  rangeMax: number;
  rangeHighValueIsMaximum: boolean;
}

export interface ModelEditorPractice {
  elementKey?: string | null;
  requiresEvidence?: boolean;
  evidenceRequirements?: EvidenceRequirement[];
  clientKey: string;
  code: string;
  codeLocked?: boolean;
  name: string;
  description: string;
  weight: number;
  aggregationRule: AggregationRule;
  childStateGatingRules?: ChildStateGatingRule[];
  conditionalGatingRules?: ConditionalGatingRule[];
  scoreLimits?: ScoreLimit[];
  completionGatingMetadata?: { name?: string; description?: string };
  minimumCoverage: number;
  minimumIncludedCount: number;
  questions: ModelEditorQuestion[];
}

export interface ModelEditorModule {
  elementKey?: string | null;
  /** Earlier modules in this dimension; all must be complete to unlock this module. */
  prerequisiteModuleCodes?: string[];
  /** Symmetric visibility relationships within the same dimension. */
  coRequisiteModuleCodes?: string[];
  mutexModuleCodes?: string[];
  /** Informational editor notes only; these never impose constraints. */
  mandatoryBadge?: boolean;
  reinforcesModuleCodes?: string[];
  substitutesModuleCodes?: string[];
  /** Omitted on older models means visible. Stored per model version. */
  visible?: boolean;
  clientKey: string;
  code: string;
  codeLocked?: boolean;
  name: string;
  description: string;
  weight: number;
  aggregationRule: AggregationRule;
  childStateGatingRules?: ChildStateGatingRule[];
  conditionalGatingRules?: ConditionalGatingRule[];
  scoreLimits?: ScoreLimit[];
  completionGatingMetadata?: { name?: string; description?: string };
  minimumCoverage: number;
  minimumIncludedCount: number;
  practices: ModelEditorPractice[];
}

export interface ModelEditorDimension {
  elementKey?: string | null;
  clientKey: string;
  code: string;
  codeLocked?: boolean;
  name: string;
  description: string;
  weight: number;
  aggregationRule: AggregationRule;
  mappingRules: MappingRule[];
  childStateGatingRules?: ChildStateGatingRule[];
  conditionalGatingRules?: ConditionalGatingRule[];
  scoreLimits?: ScoreLimit[];
  completionGatingMetadata?: { name?: string; description?: string };
  minimumCoverage: number;
  minimumIncludedCount: number;
  modules: ModelEditorModule[];
}

export interface MaturityModelEditorDocument {
  stableIdentityMatching?: boolean | null;
  /** Browser draft metadata; excluded from model writes. */
  workbookSources?: Record<string, WorkbookImportSource>;
  targetProfiles?: TargetProfileConfiguration | null;
  name: string;
  description: string;
  changelogMarkdown: string;
  autoEvaluated: boolean;
  domainId?: number;
  aggregationRule: AggregationRule;
  levels: MaturityLevel[];
  dimensions: ModelEditorDimension[];
}

export interface MaturityModelEditorImportResponse {
  success: boolean;
  message: string;
  document?: Omit<MaturityModelEditorDocument, "dimensions"> & {
    dimensions: Array<
      Omit<ModelEditorDimension, "clientKey" | "modules"> & {
        modules: Array<
          Omit<ModelEditorModule, "clientKey" | "practices"> & {
            practices: Array<
              Omit<ModelEditorPractice, "clientKey" | "questions"> & {
                questions: Array<Omit<ModelEditorQuestion, "clientKey">>;
              }
            >;
          }
        >;
      }
    >;
  };
  warnings?: string[];
  warningDetails?: WorkbookImportIssue[];
  errorDetails?: string;
  issues?: WorkbookImportIssue[];
  sources?: Record<string, WorkbookImportSource>;
}

export interface WorkbookImportSource {
  sheet: string;
  row: number;
  cells: Record<string, string>;
}

export interface WorkbookImportIssue {
  code: string;
  sheet?: string;
  row?: number;
  column?: string;
  cell?: string;
  field?: string;
  value?: string;
  message: string;
}

export interface CreateUserRequest {
  name: string;
  email: string;
  organizationName?: string;
  organizationId?: number;
  role?: "ADMIN" | "USER" | "CURATOR";
}

export interface UpdateUserRequest {
  email?: string;
  role?: "ADMIN" | "USER" | "CURATOR";
}

export interface AuthenticationResponse {
  accessToken: string;
  refreshToken: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

/** Stored evaluation snapshot; completion metrics are percentages and scores use 0..1. */
export interface AssessmentElementResult {
  visible?: boolean | null;
  scoreSource?: "respondent" | "default" | null;
  elementType: "question" | "practice" | "module" | "dimension" | "global";
  dimensionId: string | null;
  moduleCode: string | null;
  practiceCode: string | null;
  questionCode: string | null;
  responseKey: string | null;
  name: string;
  state: "computed" | "withheld" | "flagForReview" | "unanswered" | "unscored";
  normalizedScore: number | null;
  /** Optional exact canonical numerator/denominator for precision-sensitive consumers. */
  exactScore?: string | null;
  includedCount: number;
  coverage: number;
}

export interface ChildStateGatingRule {
  name?: string;
  description?: string;
  quantifier: "any" | "every" | "no";
  state: "computed" | "withheld";
  effect: "withheld" | "flagForReview";
}

export type GatingNumericField = "score" | "coverage" | "includedCount";
export type GatingField = GatingNumericField | "state" | "answer" | "answered";
export type GatingOperator = "<" | "<=" | "==" | "!=" | ">=" | ">" | "is" | "isNot" | "contains" | "containsAny" | "containsAll";
export type GatingOperand = { kind: "literal"; value: number | string | boolean | string[] | { notApplicable: true } }
  | { kind: "field"; code: string; field: GatingNumericField };
export interface GatingComparison { kind: "comparison"; field: GatingField; operator: GatingOperator; right: GatingOperand }
export interface GatingChildCondition {
  kind: "children";
  quantifier: "any" | "every" | "no";
  selection: { codes?: string[] };
  where: { kind: "and"; conditions: GatingComparison[] };
}
export interface ConditionalGatingRule {
  name?: string;
  description?: string;
  version: 1;
  when: { kind: "and"; conditions: GatingChildCondition[] };
  effect: "withheld" | "flagForReview";
}

/** Snapshot link: exactly one rule must match a current Flag for Review rule. */
export interface ScoreLimit {
  kind: "floor" | "ceiling" | "both";
  value: number;
  /** Upper bound when kind is both; value is the lower bound. Both use 0–1. */
  upperValue?: number | null;
  childStateRule?: ChildStateGatingRule | null;
  conditionalRule?: ConditionalGatingRule | null;
}

export type ProfilingDestination = { type: "question" | "profile" | "none"; id: string | null };
export interface ProfilingQuestion {
  id: string;
  text: string;
  options: Array<{ id: string; label: string; destination: ProfilingDestination }>;
}
export interface TargetProfileRequirement {
  elementType: "dimension" | "module";
  dimensionCode: string;
  moduleCode: string | null;
  /** Normalized score; inputs and charts display percentages. */
  minimumScore: number;
}
export interface TargetProfile {
  id: string;
  name: string;
  description: string | null;
  requirements: TargetProfileRequirement[];
  expectedLevel: number | null;
}
export interface TargetProfileConfiguration {
  version: 1;
  rootQuestionId: string;
  questions: ProfilingQuestion[];
  profiles: TargetProfile[];
}
export interface AssessmentProfiling {
  complete: boolean;
  answers: Record<string, string>;
  profileId: string | null;
  profileName: string | null;
}
export type TargetProfileStatus = "MET" | "NOT_MET" | "NOT_EVALUATED";
export interface TargetProfileComparison {
  status: TargetProfileStatus;
  reason: string | null;
  profileId: string | null;
  profileName: string | null;
  requirements: Array<{
    elementType: "dimension" | "module" | "overall";
    dimensionCode: string | null;
    moduleCode: string | null;
    name: string;
    target: number;
    actual: number | null;
    status: TargetProfileStatus;
    reason: string | null;
  }>;
}
