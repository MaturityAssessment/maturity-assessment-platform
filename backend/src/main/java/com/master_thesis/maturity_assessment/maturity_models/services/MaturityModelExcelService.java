package com.master_thesis.maturity_assessment.maturity_models.services;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.maturity_models.dto.WorkbookParseResult;
import com.master_thesis.maturity_assessment.maturity_models.dto.DimensionDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.MaturityLevelDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.MaturityModelDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.ModuleDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.PracticeDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.QuestionDTO;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;

@Service
@RequiredArgsConstructor
public class MaturityModelExcelService {

    /**
     * Minimal import/export layout: child sheets (Modules, Practices, Questions) join on
     * dimensionId + moduleCode + practiceCode. Legacy workbooks may include optional columns
     * (e.g. dimensionName on Modules) for name-based joins; those are listed in *_OPTIONAL_HEADERS.
     * Exported XLSX Questions sheets include {@link #QUESTION_EXPORT_HEADERS}; import still accepts
     * files that omit the newer scoring and evidence configuration columns.
     */
    public static final String SHEET_MODEL = "Model";
    public static final String SHEET_LEVELS = "Levels";
    public static final String SHEET_DIMENSIONS = "Dimensions";
    public static final String SHEET_MODULES = "Modules";
    public static final String SHEET_PRACTICES = "Practices";
    public static final String SHEET_QUESTIONS = "Questions";

    /** Written to exported workbooks and required on import (plus optional legacy columns). */
    static final List<String> MODEL_HEADERS = List.of(
            "modelName", "modelDescription", "modelAutoEvaluated"
    );
    /** Legacy exports may include modelIsActive; it is ignored on import (models from file are always inactive). */
    static final List<String> MODEL_OPTIONAL_HEADERS = List.of("modelLevels", "modelIsActive", "modelAggregationRule", "modelChangelogMarkdown");
    private static final List<String> MODEL_EXPORT_HEADERS = List.of("modelName", "modelDescription", "modelAutoEvaluated", "modelAggregationRule", "modelChangelogMarkdown");

    static final List<String> LEVELS_HEADERS = List.of("number", "name");
    static final List<String> LEVELS_OPTIONAL_HEADERS = List.of("description");

    static final List<String> DIMENSION_HEADERS = List.of("dimensionId", "dimensionName");
    static final List<String> DIMENSION_OPTIONAL_HEADERS = List.of("dimensionDescription", "dimensionWeight", "dimensionAggregationRule", "dimensionMappingRules", "dimensionMinimumCoverage", "dimensionMinimumIncludedCount", "dimensionChildStateGatingRules", "dimensionConditionalGatingRules", "dimensionCompletionGatingMetadata", "dimensionScoreLimits");
    private static final List<String> DIMENSION_EXPORT_HEADERS = Stream.concat(DIMENSION_HEADERS.stream(), DIMENSION_OPTIONAL_HEADERS.stream()).toList();

    static final List<String> MODULE_HEADERS = List.of(
            "dimensionId", "moduleCode", "moduleName", "moduleDescription"
    );
    static final List<String> MODULE_OPTIONAL_HEADERS = List.of(
            "dimensionName", "moduleWeight", "moduleAggregationRule", "moduleMinimumCoverage", "moduleMinimumIncludedCount", "moduleVisible", "modulePrerequisites", "moduleCoRequisites", "moduleMutex", "moduleMandatoryBadge", "moduleReinforces", "moduleSubstitutes", "moduleChildStateGatingRules", "moduleConditionalGatingRules", "moduleCompletionGatingMetadata", "moduleScoreLimits"
    );
    private static final List<String> MODULE_EXPORT_HEADERS = Stream.concat(MODULE_HEADERS.stream(), Stream.of("moduleWeight", "moduleAggregationRule", "moduleMinimumCoverage", "moduleMinimumIncludedCount", "moduleVisible", "modulePrerequisites", "moduleCoRequisites", "moduleMutex", "moduleMandatoryBadge", "moduleReinforces", "moduleSubstitutes", "moduleChildStateGatingRules", "moduleConditionalGatingRules", "moduleCompletionGatingMetadata", "moduleScoreLimits")).toList();

    static final List<String> PRACTICE_HEADERS = List.of(
            "dimensionId", "moduleCode", "practiceName", "practiceDescription"
    );
    static final List<String> PRACTICE_OPTIONAL_HEADERS = List.of(
            "practiceCode", "practiceId", "dimensionName", "moduleName", "practiceWeight", "practiceRequiresEvidence", "practiceAggregationRule", "practiceMinimumCoverage", "practiceMinimumIncludedCount", "practiceEvidenceRequirements", "practiceChildStateGatingRules", "practiceConditionalGatingRules", "practiceCompletionGatingMetadata", "practiceScoreLimits"
    );
    private static final List<String> PRACTICE_EXPORT_HEADERS = List.of(
            "dimensionId", "moduleCode", "practiceCode", "practiceName", "practiceDescription", "practiceRequiresEvidence", "practiceWeight", "practiceAggregationRule", "practiceMinimumCoverage", "practiceMinimumIncludedCount", "practiceEvidenceRequirements", "practiceChildStateGatingRules", "practiceConditionalGatingRules", "practiceCompletionGatingMetadata", "practiceScoreLimits"
    );

    static final List<String> QUESTION_HEADERS = List.of(
            "dimensionId", "moduleCode",
            "questionWeight", "questionText", "questionType",
            "questionChoices"
    );
    static final List<String> QUESTION_OPTIONAL_HEADERS = List.of(
            "practiceCode", "practiceId", "questionCode", "dependsOnQuestionCode",
            "dimensionName", "moduleName", "practiceName",
            "questionHelp", "questionRequired", "questionRanges",
            "questionLikertScaleMax", "questionScalePointCount", "questionScaleMinLabel",
            "questionScaleMaxLabel", "questionScaleHighPointIsMaximum",
            "questionRangeMin", "questionRangeMax", "questionRangeHighValueIsMaximum", "questionBooleanCorrectAnswer", "dependencyCondition", "questionAllowNotApplicable", "questionNotApplicableScore", "branchingRule", "questionHiddenScore"
    );

    /** Questions sheet columns written by {@link #exportMaturityModelToXlsx}. */
    public static final List<String> QUESTION_EXPORT_HEADERS = Stream.concat(
            Stream.of("dimensionId", "moduleCode", "practiceCode", "questionCode",
                    "dependsOnQuestionCode"),
            Stream.concat(
                    QUESTION_HEADERS.stream().skip(2),
                    Stream.of("questionScalePointCount", "questionScaleMinLabel", "questionScaleMaxLabel",
                            "questionScaleHighPointIsMaximum", "questionHelp",
                            "questionRequired", "questionRangeMin", "questionRangeMax",
                            "questionRangeHighValueIsMaximum", "questionRanges", "questionBooleanCorrectAnswer", "dependencyCondition", "questionAllowNotApplicable", "questionNotApplicableScore", "branchingRule", "questionHiddenScore"))
    ).toList();

    private final ObjectMapper objectMapper;

    public WorkbookParseResult parseExcelWorkbook(InputStream inputStream) {
        return new MaturityModelWorkbookParser(objectMapper).parse(inputStream);
    }

    public byte[] exportMaturityModelToXlsx(MaturityModelDTO model) throws IOException {
        try (Workbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            writeModelSheet(workbook, model);
            writeLevelsSheet(workbook, model);
            writeDimensionsSheet(workbook, model);
            writeModulesSheet(workbook, model);
            writePracticesSheet(workbook, model);
            writeQuestionsSheet(workbook, model);
            if (model.getTargetProfiles() != null) {
                Sheet profiling = workbook.createSheet("TargetProfiles");
                profiling.createRow(0).createCell(0).setCellValue("configurationJsonChunks");
                String json = objectMapper.writeValueAsString(model.getTargetProfiles());
                for (int offset = 0, row = 1; offset < json.length(); row++) {
                    int end = Math.min(offset + 30000, json.length());
                    // A cell must not end with half of a Unicode surrogate pair.
                    if (end < json.length() && Character.isHighSurrogate(json.charAt(end - 1))) end--;
                    profiling.createRow(row).createCell(0).setCellValue(json.substring(offset, end));
                    offset = end;
                }
            }
            writeInstructionsSheet(workbook);
            workbook.write(out);
            return out.toByteArray();
        }
    }

    private void writeModelSheet(Workbook workbook, MaturityModelDTO model) {
        Sheet sheet = workbook.createSheet(SHEET_MODEL);
        Row h = sheet.createRow(0);
        for (int i = 0; i < MODEL_EXPORT_HEADERS.size(); i++) {
            h.createCell(i).setCellValue(MODEL_EXPORT_HEADERS.get(i));
        }
        Row d = sheet.createRow(1);
        d.createCell(0).setCellValue(nullToEmpty(model.getName()));
        d.createCell(1).setCellValue(nullToEmpty(model.getDescription()));
        d.createCell(2).setCellValue(model.getAutoEvaluated() == null || model.getAutoEvaluated());
        d.createCell(3).setCellValue(model.getAggregationRule() == null ? "" : model.getAggregationRule().name());
        d.createCell(4).setCellValue(nullToEmpty(model.getChangelogMarkdown()));
    }

    private void writeLevelsSheet(Workbook workbook, MaturityModelDTO model) {
        Sheet sheet = workbook.createSheet(SHEET_LEVELS);
        Row h = sheet.createRow(0);
        List<String> headers = List.of("number", "name", "description");
        for (int i = 0; i < headers.size(); i++) {
            h.createCell(i).setCellValue(workbookHeader(headers.get(i)));
        }
        if (model.getLevels() == null) {
            return;
        }
        int r = 1;
        for (MaturityLevelDTO level : model.getLevels()) {
            Row row = sheet.createRow(r++);
            if (level.getNumber() != null) {
                row.createCell(0).setCellValue(level.getNumber());
            }
            row.createCell(1).setCellValue(nullToEmpty(level.getName()));
            row.createCell(2).setCellValue(nullToEmpty(level.getDescription()));
        }
    }

    private void writeDimensionsSheet(Workbook workbook, MaturityModelDTO model) {
        Sheet sheet = workbook.createSheet(SHEET_DIMENSIONS);
        writeHeaderRow(sheet, DIMENSION_EXPORT_HEADERS);
        writeIdentityHeaders(sheet, DIMENSION_EXPORT_HEADERS.size());
        if (model.getDimensions() == null) {
            return;
        }
        int r = 1;
        for (DimensionDTO dim : model.getDimensions()) {
            Row row = sheet.createRow(r++);
            row.createCell(0).setCellValue(nullToEmpty(dim.getId()));
            row.createCell(1).setCellValue(nullToEmpty(dim.getName()));
            row.createCell(2).setCellValue(nullToEmpty(dim.getDescription()));
            row.createCell(3).setCellValue(dim.getWeight() == null ? 1.0 : dim.getWeight());
            row.createCell(4).setCellValue(dim.getAggregationRule() == null ? "" : dim.getAggregationRule().name());
            row.createCell(5).setCellValue(writeJson(dim.getMappingRules()));
            row.createCell(6).setCellValue(dim.getMinimumCoverage() == null ? 0.0 : dim.getMinimumCoverage());
            row.createCell(7).setCellValue(dim.getMinimumIncludedCount() == null ? 0.0 : dim.getMinimumIncludedCount());
            row.createCell(8).setCellValue(writeJson(dim.getChildStateGatingRules()));
                row.createCell(9).setCellValue(writeJson(dim.getConditionalGatingRules()));
                row.createCell(10).setCellValue(dim.getCompletionGatingMetadata() == null ? "" : writeJson(dim.getCompletionGatingMetadata()));
                row.createCell(11).setCellValue(writeJson(dim.getScoreLimits()));
                writeIdentity(row, DIMENSION_EXPORT_HEADERS.size(), dim.getId(), dim.getElementKey());
        }
    }

    private void writeModulesSheet(Workbook workbook, MaturityModelDTO model) {
        Sheet sheet = workbook.createSheet(SHEET_MODULES);
        writeHeaderRow(sheet, MODULE_EXPORT_HEADERS);
        writeIdentityHeaders(sheet, MODULE_EXPORT_HEADERS.size());
        if (model.getDimensions() == null) {
            return;
        }
        int r = 1;
        for (DimensionDTO dim : model.getDimensions()) {
            if (dim.getModules() == null) {
                continue;
            }
            for (ModuleDTO mod : dim.getModules()) {
                Row row = sheet.createRow(r++);
                row.createCell(0).setCellValue(nullToEmpty(dim.getId()));
                row.createCell(1).setCellValue(nullToEmpty(mod.getCode()));
                row.createCell(2).setCellValue(nullToEmpty(mod.getName()));
                row.createCell(3).setCellValue(nullToEmpty(mod.getDescription()));
                row.createCell(4).setCellValue(mod.getWeight() == null ? 1.0 : mod.getWeight());
                row.createCell(5).setCellValue(mod.getAggregationRule() == null ? "" : mod.getAggregationRule().name());
                row.createCell(6).setCellValue(mod.getMinimumCoverage() == null ? 0.0 : mod.getMinimumCoverage());
                row.createCell(7).setCellValue(mod.getMinimumIncludedCount() == null ? 0.0 : mod.getMinimumIncludedCount());
                row.createCell(8).setCellValue(!Boolean.FALSE.equals(mod.getVisible()));
                row.createCell(9).setCellValue(writeJson(mod.getPrerequisiteModuleCodes()));
                row.createCell(10).setCellValue(writeJson(mod.getCoRequisiteModuleCodes()));
                row.createCell(11).setCellValue(writeJson(mod.getMutexModuleCodes()));
                row.createCell(12).setCellValue(Boolean.TRUE.equals(mod.getMandatoryBadge()));
                row.createCell(13).setCellValue(writeJson(mod.getReinforcesModuleCodes()));
                row.createCell(14).setCellValue(writeJson(mod.getSubstitutesModuleCodes()));
                row.createCell(15).setCellValue(writeJson(mod.getChildStateGatingRules()));
                row.createCell(16).setCellValue(writeJson(mod.getConditionalGatingRules()));
                row.createCell(17).setCellValue(mod.getCompletionGatingMetadata() == null ? "" : writeJson(mod.getCompletionGatingMetadata()));
                row.createCell(18).setCellValue(writeJson(mod.getScoreLimits()));
                writeIdentity(row, MODULE_EXPORT_HEADERS.size(), mod.getCode(), mod.getElementKey());
            }
        }
    }

    private void writePracticesSheet(Workbook workbook, MaturityModelDTO model) {
        Sheet sheet = workbook.createSheet(SHEET_PRACTICES);
        writeHeaderRow(sheet, PRACTICE_EXPORT_HEADERS);
        writeIdentityHeaders(sheet, PRACTICE_EXPORT_HEADERS.size());
        if (model.getDimensions() == null) {
            return;
        }
        int r = 1;
        for (DimensionDTO dim : model.getDimensions()) {
            if (dim.getModules() == null) {
                continue;
            }
            for (ModuleDTO mod : dim.getModules()) {
                if (mod.getPractices() == null) {
                    continue;
                }
                for (PracticeDTO pr : mod.getPractices()) {
                    Row row = sheet.createRow(r++);
                    row.createCell(0).setCellValue(nullToEmpty(dim.getId()));
                    row.createCell(1).setCellValue(nullToEmpty(mod.getCode()));
                    row.createCell(2).setCellValue(resolvePracticeCode(pr));
                    row.createCell(3).setCellValue(nullToEmpty(pr.getName()));
                    row.createCell(4).setCellValue(nullToEmpty(pr.getDescription()));
                    row.createCell(5).setCellValue(Boolean.TRUE.equals(pr.getRequiresEvidence()));
                    row.createCell(6).setCellValue(pr.getWeight() == null ? 1.0 : pr.getWeight());
                    row.createCell(7).setCellValue(pr.getAggregationRule() == null ? "" : pr.getAggregationRule().name());
                    row.createCell(8).setCellValue(pr.getMinimumCoverage() == null ? 0.0 : pr.getMinimumCoverage());
                    row.createCell(9).setCellValue(pr.getMinimumIncludedCount() == null ? 0.0 : pr.getMinimumIncludedCount());
                    row.createCell(10).setCellValue(writeJson(pr.getEvidenceRequirements()));
                    row.createCell(11).setCellValue(writeJson(pr.getChildStateGatingRules()));
                row.createCell(12).setCellValue(writeJson(pr.getConditionalGatingRules()));
                row.createCell(13).setCellValue(pr.getCompletionGatingMetadata() == null ? "" : writeJson(pr.getCompletionGatingMetadata()));
                row.createCell(14).setCellValue(writeJson(pr.getScoreLimits()));
                    writeIdentity(row, PRACTICE_EXPORT_HEADERS.size(), pr.getCode(), pr.getElementKey());
                }
            }
        }
    }

    private void writeQuestionsSheet(Workbook workbook, MaturityModelDTO model) {
        Sheet sheet = workbook.createSheet(SHEET_QUESTIONS);
        writeHeaderRow(sheet, QUESTION_EXPORT_HEADERS);
        writeIdentityHeaders(sheet, QUESTION_EXPORT_HEADERS.size());
        if (model.getDimensions() == null) {
            return;
        }
        int r = 1;
        for (DimensionDTO dim : model.getDimensions()) {
            if (dim.getModules() == null) {
                continue;
            }
            for (ModuleDTO mod : dim.getModules()) {
                if (mod.getPractices() == null) {
                    continue;
                }
                for (PracticeDTO pr : mod.getPractices()) {
                    if (pr.getQuestions() == null) {
                        continue;
                    }
                    for (QuestionDTO q : pr.getQuestions()) {
                        QuestionDependencies.normalizeChoices(q);
                        Row row = sheet.createRow(r++);
                        row.createCell(0).setCellValue(nullToEmpty(dim.getId()));
                        row.createCell(1).setCellValue(nullToEmpty(mod.getCode()));
                        row.createCell(2).setCellValue(resolvePracticeCode(pr));
                        row.createCell(3).setCellValue(resolveQuestionCode(q));
                        row.createCell(4).setCellValue(resolveDependencyCode(pr, q));
                        double weight = q.getWeight() != null ? q.getWeight() : 1.0;
                        row.createCell(5).setCellValue(weight);
                        row.createCell(6).setCellValue(nullToEmpty(q.getText()));
                        row.createCell(7).setCellValue(q.getType() == null ? "" : q.getType().toLowerCase(Locale.ROOT));
                        String choices = "";
                        if (q.getType() != null && ("multiple_choice".equalsIgnoreCase(q.getType()) || "multiple_selection".equalsIgnoreCase(q.getType()))
                                && q.getChoices() != null && !q.getChoices().isEmpty()) {
                            choices = writeJson(q.getChoices());
                        }
                        row.createCell(8).setCellValue(choices);
                        if (q.getType() != null && "likert".equalsIgnoreCase(q.getType())) {
                            row.createCell(9).setCellValue(q.getScalePointCount() != null
                                    ? q.getScalePointCount() : 5);
                            row.createCell(10).setCellValue(nullToEmpty(q.getScaleMinLabel()));
                            row.createCell(11).setCellValue(nullToEmpty(q.getScaleMaxLabel()));
                            row.createCell(12).setCellValue(
                                    q.getScaleHighPointIsMaximum() == null
                                            || q.getScaleHighPointIsMaximum());
                        } else {
                            row.createCell(9).setCellValue("");
                            row.createCell(10).setCellValue("");
                            row.createCell(11).setCellValue("");
                            row.createCell(12).setCellValue("");
                        }
                        row.createCell(13).setCellValue(nullToEmpty(q.getHelp()));
                        row.createCell(14).setCellValue(Boolean.TRUE.equals(q.getRequired()));
                        boolean rangeQuestion = q.getType() != null
                                && ("numeric".equalsIgnoreCase(q.getType())
                                || "percentage".equalsIgnoreCase(q.getType()));
                        if (rangeQuestion) {
                            row.createCell(15).setCellValue(q.getRangeMin() != null ? q.getRangeMin() : 0);
                            row.createCell(16).setCellValue(q.getRangeMax() != null ? q.getRangeMax() : 100);
                            row.createCell(17).setCellValue(q.getRangeHighValueIsMaximum() == null
                                    || q.getRangeHighValueIsMaximum());
                        } else {
                            row.createCell(15).setCellValue("");
                            row.createCell(16).setCellValue("");
                            row.createCell(17).setCellValue("");
                        }
                        row.createCell(18).setCellValue("");
                        row.createCell(19).setCellValue("boolean".equalsIgnoreCase(q.getType())
                                ? String.valueOf(q.getBooleanCorrectAnswer() == null || q.getBooleanCorrectAnswer()) : "");
                        var condition = q.getDependencyCondition();
                        if (condition == null && pr.getQuestions().stream().anyMatch(parent ->
                                resolveDependencyCode(pr, q).equalsIgnoreCase(parent.getCode()) && "boolean".equalsIgnoreCase(parent.getType()))) {
                            condition = com.master_thesis.maturity_assessment.maturity_models.dto.DependencyCondition.affirmative();
                        }
                        row.createCell(20).setCellValue(writeJson(condition));
                        row.createCell(23).setCellValue(writeJson(q.getBranchingRule()));
                        writeIdentity(row, QUESTION_EXPORT_HEADERS.size(), resolveQuestionCode(q), q.getElementKey());
                        if (q.getHiddenScore() != null) row.createCell(24).setCellValue(q.getHiddenScore());
                        row.createCell(21).setCellValue(Boolean.TRUE.equals(q.getAllowNotApplicable()));
                        if (Boolean.TRUE.equals(q.getAllowNotApplicable()) && q.getNotApplicableScore() != null) {
                            row.createCell(22).setCellValue(q.getNotApplicableScore());
                        }
                        for (int column = 0; column < QUESTION_EXPORT_HEADERS.size(); column++)
                            if (row.getCell(column) == null) row.createCell(column).setCellValue("");
                    }
                }
            }
        }
    }

    private String writeJson(Object value) {
        if (value == null) return "";
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Cannot export model configuration as JSON", e);
        }
    }

    private void writeInstructionsSheet(Workbook workbook) {
        Sheet sheet = workbook.createSheet("Instructions");
        List<String> lines = List.of(
                "publicCode is optional: leave it blank to generate the platform label. elementKey is a hidden platform identity on exports; preserve it when editing that source version, and leave it blank on new elements. Never copy an identity onto another element.",
                "References inside conditional gating and score-limit snapshots use full workbook-key paths (dimensionKey.moduleKey.practiceKey.questionKey). Other module/question references remain local to their dimension/practice. Public-code changes do not require changing these workbook references.",
                "Edit data on the six model sheets; keep their names and column headers. Optional newer columns may be omitted in older workbooks.",
                "Use one row on Model. Import opens an unsaved editor draft; choose a domain, correct the editor issues, then save an inactive model or version.",
                "Levels: define 2 to 12 levels numbered 1..N. Description is optional.",
                "Join rows with dimensionKey, moduleKey, practiceKey and questionKey. These are workbook reference keys, not public codes; choose simple keys without dots, unique among siblings. Parent/dependency columns and JSON references use these keys.",
                "moduleCoRequisites and moduleMutex are optional JSON arrays of other module codes in the same dimension. Co-requisites share visibility; mutex modules cannot both be visible. Define a pair once or on both modules.",
                "Informational editor badges: moduleMandatoryBadge is true/false; moduleReinforces and moduleSubstitutes are JSON arrays of sibling module codes. These notes add no visibility, completion, or scoring constraints.",
                "modulePrerequisites is an optional JSON array of earlier module codes in the same dimension. Visible modules require visible prerequisites.",
                "Sheet row order determines dimension, module, practice and question order. Empty branches are imported and must be completed or removed in the editor before saving. Remove child rows when deleting their parent.",
                "Blank required text, missing numeric settings and out-of-range values remain editable and are reported by normal editor validation. Invalid numbers/booleans, malformed or unsupported JSON, unknown question types, duplicate identifiers and broken/ambiguous references abort the whole import with cell locations.",
                "When importing into an existing model, the workbook replaces draft structure, scoring and release notes. Omitted items become removals. Name, description and domain stay unchanged. Review all differences before saving a new inactive version; saved versions and assessments are unchanged.",
                "Populated columns outside the template abort import. Instructions and other auxiliary sheets are not model data; extra sheet names are reported as warnings. Supported formulas are evaluated locally; replace failing formulas with values.",
                "Aggregation rules: AVERAGE, WEIGHTED_AVERAGE, MINIMUM, MAXIMUM, SUM, MEDIAN. Empty values use the application defaults. Weights must be positive; optional questions may have zero weight.",
                "dimensionMappingRules: JSON array, one threshold per level, starting at zero, strictly increasing within 0..1. Example: [{\"levelNumber\":1,\"minimumScore\":0},{\"levelNumber\":2,\"minimumScore\":0.5}].",
                "Gating thresholds: minimumCoverage and minimumIncludedCount are percentages from 0 to 100 (default 0, disabled). Coverage gates only weighted mean. A failed minimum withholds the element from parent aggregation.",
                "Child-state rules: JSON array in dimensionChildStateGatingRules, moduleChildStateGatingRules or practiceChildStateGatingRules. Objects have quantifier (any/every/no), state (computed/withheld), effect (withheld/flagForReview). Withhold wins; flags retain their score unless linked score limits apply.",
                "Score limits: optional JSON arrays in dimensionScoreLimits, moduleScoreLimits and practiceScoreLimits. Each entry has kind (floor/ceiling/both), value (0..1), upperValue (ceiling when kind is both, at or above value), and exactly one childStateRule or conditionalRule containing a complete snapshot of an existing flagForReview rule on that element. Each flagForReview rule can have at most one limit. Editing that rule requires relinking the limit. Matching limits use the highest floor and lowest ceiling; a ceiling below the floor withholds the score.",
                "Question types: boolean, likert, open_answer, multiple_choice, multiple_selection, numeric, percentage. Leave type-specific columns empty for other types.",
                "All question types: questionAllowNotApplicable enables N/A; questionNotApplicableScore is required when enabled and must be between 0 and 1.",
                "boolean: questionBooleanCorrectAnswer is true or false (default true). practiceRequiresEvidence and questionRequired also use true/false.",
                "multiple_choice questionChoices: [{\"label\":\"No\",\"score\":0},{\"label\":\"Yes\",\"score\":1}]. Scores are between 0 and 1.",
                "multiple_selection questionChoices: [{\"label\":\"Control A\",\"rawValue\":2},{\"label\":\"Control B\",\"rawValue\":3}]. Raw values are nonnegative and their total must be positive.",
                "likert: questionScalePointCount is 2..100; optional endpoint labels are at most 50 characters; questionScaleHighPointIsMaximum controls direction.",
                "numeric/percentage: integer questionRangeMin < questionRangeMax; questionRangeHighValueIsMaximum controls direction. questionRanges is a legacy JSON format; keep it blank when using bounds.",
                "dependencyCondition JSON examples: {\"type\":\"boolean\",\"answers\":[false]}, {\"type\":\"multiple_choice\",\"optionIds\":[\"option-a\"]}, {\"type\":\"likert\",\"points\":[3,4,5]}. Select one or more answers; any selected answer activates the question. Preserve choice id values when editing options.",
                "dependsOnQuestionCode must refer to a Yes / No, Multiple choice, or Scale question in the same practice. dependencyCondition specifies matching answers; a legacy boolean dependency defaults to Yes."
        );
        for (int i = 0; i < lines.size(); i++) sheet.createRow(i).createCell(0).setCellValue(lines.get(i));
        sheet.setColumnWidth(0, 120 * 256);
    }

    private static void writeHeaderRow(Sheet sheet, List<String> headers) {
        Row h = sheet.createRow(0);
        for (int i = 0; i < headers.size(); i++) {
            h.createCell(i).setCellValue(workbookHeader(headers.get(i)));
        }
    }

    static String workbookHeader(String legacy) {
        return switch (legacy) {
            case "dimensionId" -> "dimensionKey";
            case "moduleCode" -> "moduleKey";
            case "practiceCode" -> "practiceKey";
            case "questionCode" -> "questionKey";
            case "dependsOnQuestionCode" -> "dependsOnQuestionKey";
            default -> legacy;
        };
    }

    private static void writeIdentityHeaders(Sheet sheet, int column) {
        sheet.getRow(0).createCell(column).setCellValue("publicCode");
        sheet.getRow(0).createCell(column + 1).setCellValue("elementKey");
        sheet.setColumnHidden(column + 1, true);
    }

    private static void writeIdentity(Row row, int column, String code, String identity) {
        row.createCell(column).setCellValue(nullToEmpty(code));
        row.createCell(column + 1).setCellValue(nullToEmpty(identity));
    }

    private static String nullToEmpty(String s) {
        return s == null ? "" : s;
    }

    private static String resolvePracticeCode(PracticeDTO practice) {
        if (practice.getCode() != null && !practice.getCode().isBlank()) {
            return practice.getCode();
        }
        if (practice.getId() != null) {
            return "P" + practice.getId();
        }
        return "P_" + Math.abs((practice.getName() == null ? "practice" : practice.getName()).hashCode());
    }

    private static String resolveQuestionCode(QuestionDTO question) {
        if (question.getCode() != null && !question.getCode().isBlank()) {
            return question.getCode();
        }
        if (question.getId() != null) {
            return "Q" + question.getId();
        }
        return "Q_" + Math.abs((question.getText() == null ? "question" : question.getText()).hashCode());
    }

    private static String resolveDependencyCode(PracticeDTO practice, QuestionDTO question) {
        if (question.getDependsOnQuestionCode() != null
                && !question.getDependsOnQuestionCode().isBlank()) {
            return question.getDependsOnQuestionCode();
        }
        if (question.getDependsOnQuestionId() == null || practice.getQuestions() == null) {
            return "";
        }
        return practice.getQuestions().stream()
                .filter(candidate -> question.getDependsOnQuestionId().equals(candidate.getId()))
                .findFirst()
                .map(MaturityModelExcelService::resolveQuestionCode)
                .orElse("");
    }
}
