package com.master_thesis.maturity_assessment.maturity_models.services;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.introspect.BeanPropertyDefinition;
import com.master_thesis.maturity_assessment.maturity_models.dto.*;
import com.master_thesis.maturity_assessment.maturity_models.models.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellReference;

import java.io.InputStream;
import java.util.*;
import java.util.function.Function;

import static com.master_thesis.maturity_assessment.maturity_models.services.MaturityModelExcelService.*;

/**
 * Parses representation, not save readiness. Each nonempty row is imported once or reported as
 * an error. Range checks belong to the editor and model writes; coercion and ambiguous joins do not.
 * A parser instance is confined to one request (including its formatter and formula evaluator).
 */
final class MaturityModelWorkbookParser {
    private static final Set<String> QUESTION_TYPES = Set.of("boolean", "likert", "open_answer",
            "multiple_choice", "multiple_selection", "numeric", "percentage");
    private static final Map<String, String> ALIASES = Map.ofEntries(
            Map.entry("dimensionId", "id"), Map.entry("modulePrerequisites", "prerequisiteModuleCodes"),
            Map.entry("moduleCoRequisites", "coRequisiteModuleCodes"), Map.entry("moduleMutex", "mutexModuleCodes"),
            Map.entry("moduleReinforces", "reinforcesModuleCodes"), Map.entry("moduleSubstitutes", "substitutesModuleCodes"),
            Map.entry("questionHiddenScore", "hiddenScore"), Map.entry("dependsOnQuestionCode", "dependsOnQuestionCode"),
            Map.entry("dependencyCondition", "dependencyCondition"), Map.entry("branchingRule", "branchingRule"));
    private static final Map<String, Boolean> BOOLEAN_DEFAULTS = Map.ofEntries(
            Map.entry("autoEvaluated", true), Map.entry("visible", true), Map.entry("mandatoryBadge", false),
            Map.entry("requiresEvidence", false), Map.entry("required", false), Map.entry("allowNotApplicable", false),
            Map.entry("booleanCorrectAnswer", true), Map.entry("scaleHighPointIsMaximum", true),
            Map.entry("rangeHighValueIsMaximum", true));

    private final ObjectMapper mapper;
    private final DataFormatter formatter = new DataFormatter(Locale.ROOT);
    private final List<WorkbookImportIssue> issues = new ArrayList<>();
    private final List<String> warnings = new ArrayList<>();
    private final List<WorkbookImportIssue> warningDetails = new ArrayList<>();
    private final Map<String, WorkbookImportSource> sources = new LinkedHashMap<>();
    private FormulaEvaluator evaluator;

    MaturityModelWorkbookParser(ObjectMapper mapper) {
        this.mapper = mapper.copy()
                .disable(MapperFeature.ALLOW_COERCION_OF_SCALARS)
                .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .enable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES);
    }

    WorkbookParseResult parse(InputStream input) {
        try (Workbook workbook = WorkbookFactory.create(input)) {
            if (!(workbook instanceof org.apache.poi.xssf.usermodel.XSSFWorkbook)) {
                error("INVALID_WORKBOOK", null, null, null, null, "", "Upload a genuine .xlsx workbook.");
                return failure();
            }
            evaluator = workbook.getCreationHelper().createFormulaEvaluator();
            Table modelTable = table(workbook, SHEET_MODEL, MODEL_HEADERS, MODEL_OPTIONAL_HEADERS);
            Table levelsTable = table(workbook, SHEET_LEVELS, LEVELS_HEADERS, LEVELS_OPTIONAL_HEADERS);
            Table dimensionsTable = table(workbook, SHEET_DIMENSIONS, DIMENSION_HEADERS, DIMENSION_OPTIONAL_HEADERS);
            Table modulesTable = table(workbook, SHEET_MODULES, MODULE_HEADERS, MODULE_OPTIONAL_HEADERS);
            Table practicesTable = table(workbook, SHEET_PRACTICES, PRACTICE_HEADERS, PRACTICE_OPTIONAL_HEADERS);
            Table questionsTable = table(workbook, SHEET_QUESTIONS, QUESTION_HEADERS, QUESTION_OPTIONAL_HEADERS);
            boolean keyedWorkbook = dimensionsTable.keyed;
            for (Table table : List.of(modulesTable, practicesTable, questionsTable)) if (table.keyed != keyedWorkbook)
                error("MIXED_WORKBOOK_FORMAT", table.name, 1, null, null, "", "Use workbook key headers consistently on all four structure sheets.");
            for (Table table : List.of(practicesTable, questionsTable)) {
                if (!table.columns.containsKey("practiceCode") && !table.columns.containsKey("practiceId")) {
                    error("MISSING_HEADER", table.name, 1, null, "practiceCode", "",
                            "Add practiceCode (legacy practiceId is also accepted).");
                }
            }
            Set<String> known = Set.of(SHEET_MODEL, SHEET_LEVELS, SHEET_DIMENSIONS, SHEET_MODULES,
                    SHEET_PRACTICES, SHEET_QUESTIONS, "TargetProfiles", "Instructions");
            for (Sheet sheet : workbook) if (!known.contains(sheet.getSheetName())) {
                warning("IGNORED_SHEET", sheet.getSheetName(), null, null, "Sheet '" + sheet.getSheetName() + "' is outside the template and was not imported.");
            }
            if (!issues.isEmpty()) return failure();
            if (modelTable.rows.size() > 1) {
                modelTable.rows.get(1).fail("modelName", "MULTIPLE_MODELS", "Model sheet must contain exactly one data row.");
                return failure();
            }
            // A blank model row is an incomplete overview, just like starting manually.
            SourceRow overview = modelTable.rows.isEmpty() ? modelTable.row(1) : modelTable.rows.getFirst();
            MaturityModelDTO model = readBean(overview, MaturityModelDTO.class, "model");
            model.setIsActive(false);
            model.setStableIdentityMatching(keyedWorkbook);
            sources.put("model", overview.source());
            List<MaturityLevelDTO> levels = new ArrayList<>();
            Map<MaturityLevelDTO, SourceRow> levelRows = new IdentityHashMap<>();
            for (SourceRow row : levelsTable.rows) {
                var level = readBean(row, MaturityLevelDTO.class, "");
                levels.add(level);
                levelRows.put(level, row);
            }
            String legacyLevels = overview.text("modelLevels");
            if (!levels.isEmpty() && !legacyLevels.isBlank()) warning("IGNORED_LEGACY_LEVELS", "Model", overview.index + 1, overview.cell("modelLevels"), "Model!" + overview.cell("modelLevels")
                    + ": legacy modelLevels was ignored because the Levels sheet supplies the maturity scale.");
            if (!overview.text("modelIsActive").isBlank()) warning("IGNORED_ACTIVATION", "Model", overview.index + 1, overview.cell("modelIsActive"), "Model!" + overview.cell("modelIsActive")
                    + ": legacy modelIsActive is ignored; activation is a separate action after saving.");
            if (levels.isEmpty() && !legacyLevels.isBlank()) {
                List<MaturityLevelDTO> legacy = readJson(overview, "modelLevels",
                        mapper.getTypeFactory().constructCollectionType(List.class, MaturityLevelDTO.class));
                if (legacy != null) levels.addAll(legacy);
            }
            if (levels.isEmpty() && legacyLevels.isBlank()) {
                String[] names = {"Not Implemented", "Initial", "Managed", "Defined", "Optimised"};
                for (int i = 0; i < names.length; i++) {
                    var level = new MaturityLevelDTO(); level.setNumber(i + 1); level.setName(names[i]); levels.add(level);
                }
                warning("DEFAULT_LEVELS", null, null, null, "No maturity levels were supplied; the standard five levels were used.");
            }
            levels.sort(Comparator.comparing(MaturityLevelDTO::getNumber, Comparator.nullsLast(Integer::compareTo)));
            // Numbers identify outcomes; gaps/duplicates cannot be interpreted as a different scale.
            for (int i = 0; i < levels.size(); i++) {
                if (!Objects.equals(levels.get(i).getNumber(), i + 1)) {
                    SourceRow row = levelRows.getOrDefault(levels.get(i), overview);
                    row.fail(row == overview ? "modelLevels" : "number", "INVALID_LEVEL_NUMBER",
                            "Maturity level numbers must be integers contiguous from 1 to N.");
                }
                if (levelRows.containsKey(levels.get(i))) sources.put("levels." + i, levelRows.get(levels.get(i)).source());
                else if (!legacyLevels.isBlank()) sources.put("levels." + i,
                        new WorkbookImportSource(SHEET_MODEL, overview.index + 1, Map.of("name", overview.cell("modelLevels"))));
                if (levels.get(i).getName() == null) levels.get(i).setName("");
            }
            model.setLevels(levels);
            List<Item<DimensionDTO>> dimensions = new ArrayList<>();
            List<Item<ModuleDTO>> modules = new ArrayList<>();
            List<Item<PracticeDTO>> practices = new ArrayList<>();
            List<Item<QuestionDTO>> questions = new ArrayList<>();
            model.setDimensions(new ArrayList<>());
            for (SourceRow row : dimensionsTable.rows) {
                var value = readBean(row, DimensionDTO.class, "dimension");
                value.setModules(new ArrayList<>());
                value.setSortOrder(dimensions.size());
                var item = new Item<>(row, value, "dimensions." + dimensions.size(), null);
                dimensions.add(item); model.getDimensions().add(value); sources.put(item.path, row.source());
            }
            duplicate(dimensions, null, "dimensionId");
            for (SourceRow row : modulesTable.rows) {
                var value = readBean(row, ModuleDTO.class, "module");
                value.setPractices(new ArrayList<>());
                Item<DimensionDTO> parent = dimension(row, dimensions);
                if (parent == null) continue;
                value.setSortOrder(parent.value.getModules().size());
                var item = new Item<>(row, value, parent.path + ".modules." + value.getSortOrder(), parent);
                modules.add(item); parent.value.getModules().add(value); sources.put(item.path, row.source());
            }
            for (var parent : dimensions) duplicate(modules, parent, "moduleCode");
            for (SourceRow row : practicesTable.rows) {
                var value = readBean(row, PracticeDTO.class, "practice");
                value.setQuestions(new ArrayList<>());
                if ((value.getEvidenceRequirements() == null || value.getEvidenceRequirements().isEmpty()) && Boolean.TRUE.equals(value.getRequiresEvidence()))
                    value.setEvidenceRequirements(new ArrayList<>(List.of(new EvidenceRequirement("supporting-evidence", "Supporting evidence",
                            "Use the document approval date or reporting-period end.", true, EvidenceRequirement.Format.ANY))));
                var dim = dimension(row, dimensions);
                var parent = dim == null ? null : module(row, dim, modules);
                if (parent == null) continue;
                var item = new Item<>(row, value, parent.path + ".practices." + parent.value.getPractices().size(), parent);
                practices.add(item); parent.value.getPractices().add(value); sources.put(item.path, row.source());
            }
            for (var parent : modules) {
                duplicate(practices, parent, "practiceCode"); duplicate(practices, parent, "practiceId");
            }
            for (SourceRow row : questionsTable.rows) {
                var value = readBean(row, QuestionDTO.class, "question");
                String type = value.getType().toLowerCase(Locale.ROOT);
                value.setType(type);
                if (!type.isBlank() && !QUESTION_TYPES.contains(type)) row.fail("questionType", "UNSUPPORTED_TYPE",
                        "questionType must be one of " + String.join(", ", new TreeSet<>(QUESTION_TYPES)) + ".");
                readLegacyQuestionSettings(row, value);
                rejectIncompatibleQuestionSettings(row, type);
                if (!type.equals("boolean")) value.setBooleanCorrectAnswer(null);
                if (!type.equals("likert")) {
                    value.setScalePointCount(null); value.setScaleMinLabel(null); value.setScaleMaxLabel(null); value.setScaleHighPointIsMaximum(null);
                }
                if (!Set.of("numeric", "percentage").contains(type)) {
                    value.setRangeMin(null); value.setRangeMax(null); value.setRangeHighValueIsMaximum(null);
                }
                var dim = dimension(row, dimensions);
                var mod = dim == null ? null : module(row, dim, modules);
                var parent = mod == null ? null : practice(row, mod, practices);
                if (parent == null) continue;
                var item = new Item<>(row, value, parent.path + ".questions." + parent.value.getQuestions().size(), parent);
                questions.add(item); parent.value.getQuestions().add(value); sources.put(item.path, row.source());
            }
            for (var parent : practices) duplicate(questions, parent, "questionCode");
            if (!issues.isEmpty()) return failure();
            if (keyedWorkbook) for (var item : StreamItems.concat(dimensions, modules, practices, questions)) {
                String field = item.value instanceof DimensionDTO ? "dimensionId" : item.value instanceof ModuleDTO ? "moduleCode"
                        : item.value instanceof PracticeDTO ? "practiceCode" : "questionCode";
                if (item.row.text(field).contains(".")) item.row.fail(field, "INVALID_WORKBOOK_KEY", "Workbook keys cannot contain dots; dots separate elements in full reference paths.");
            }
            if (!issues.isEmpty()) return failure();
            generateCodes(dimensions, DimensionDTO::getId, DimensionDTO::setId, "D");
            for (var parent : dimensions) generateCodes(children(modules, parent), ModuleDTO::getCode, ModuleDTO::setCode, "M");
            for (var parent : modules) generateCodes(children(practices, parent), PracticeDTO::getCode, PracticeDTO::setCode, "P");
            for (var parent : practices) {
                var local = children(questions, parent);
                generateCodes(local, QuestionDTO::getCode, QuestionDTO::setCode, "Q");
                for (var item : local) {
                    QuestionDTO question = item.value;
                    if (question.getChoices() != null) {
                        for (int i = 0; i < question.getChoices().size(); i++) {
                            var choice = question.getChoices().get(i);
                            if (choice.getLabel() == null) choice.setLabel("");
                            if (choice.getId() == null || choice.getId().isBlank()) choice.setId("option-" + (i + 1));
                        }
                    }
                    String code = question.getDependsOnQuestionCode();
                    if (code != null && !code.isBlank()) {
                        var matches = local.stream().filter(q -> same(q.value.getCode(), code)).toList();
                        if (matches.size() != 1) item.row.fail("dependsOnQuestionCode", "BROKEN_REFERENCE",
                                "Dependency parent '" + code + "' must identify one question in the same practice.");
                        else {
                            question.setDependsOnQuestionCode(matches.getFirst().value.getCode());
                            if (question.getDependencyCondition() == null && "boolean".equals(matches.getFirst().value.getType()))
                                question.setDependencyCondition(DependencyCondition.affirmative());
                        }
                    } else question.setDependsOnQuestionCode(null);
                }
            }
            validateModuleReferences(modules);
            validateRuleReferences(dimensions, modules, practices, questions);
            readTargetProfiles(workbook, model);
            if (!issues.isEmpty()) return failure();
            Set<String> identities = new HashSet<>();
            for (var item : StreamItems.concat(dimensions, modules, practices, questions)) {
                String key = item.row.text("elementKey");
                if (!key.isBlank()) try {
                    if (!java.util.UUID.fromString(key).toString().equals(key) || !identities.add(key)) throw new IllegalArgumentException();
                } catch (IllegalArgumentException exception) {
                    item.row.fail("elementKey", "INVALID_ELEMENT_IDENTITY", "Use an unchanged exported UUID identity once, or leave it empty for a new element.");
                }
            }
            if (!issues.isEmpty()) return failure();
            if (keyedWorkbook) {
                Map<String, String> codes = new LinkedHashMap<>();
                Map<String, Set<String>> siblingCodes = new LinkedHashMap<>();
                for (var item : StreamItems.concat(dimensions, modules, practices, questions)) {
                    String supplied = item.row.text("publicCode");
                    String code = supplied.isBlank() ? WorkbookCodeMapping.generatedCode(item.path, item.row.text(
                            item.value instanceof DimensionDTO ? "dimensionName" : item.value instanceof ModuleDTO ? "moduleName"
                                    : item.value instanceof PracticeDTO ? "practiceName" : "questionText")) : supplied;
                    if (!code.matches("[A-Za-z][A-Za-z0-9_-]{0,63}")) item.row.fail("publicCode", "INVALID_PUBLIC_CODE",
                            "Leave publicCode blank to generate a label, or use a letter followed by up to 63 letters, numbers, underscores or hyphens.");
                    String scope = item.path.substring(0, item.path.lastIndexOf('.'));
                    if (!siblingCodes.computeIfAbsent(scope, key -> new HashSet<>()).add(code.toLowerCase(Locale.ROOT)))
                        item.row.fail("publicCode", "DUPLICATE_PUBLIC_CODE", "This public code collides with another label in the same parent. Change or clear the override.");
                    codes.put(item.path, code);
                    if (!supplied.isBlank()) item.row.fields.put("code", item.row.cell("publicCode"));
                }
                if (!issues.isEmpty()) return failure();
                WorkbookCodeMapping.apply(model, codes, mapper);
            }
            var result = new WorkbookParseResult(true, "Workbook loaded into the editor.", model, null);
            result.setSources(sources); result.setWarnings(warnings); result.setWarningDetails(warningDetails);
            return result;
        } catch (Exception exception) {
            error("UNREADABLE_WORKBOOK", null, null, null, null, "",
                    "The file could not be read as an .xlsx workbook. Open it in Excel and save it as .xlsx before retrying.");
            return failure();
        }
    }

    private Table table(Workbook workbook, String name, List<String> required, List<String> optional) {
        Table table = new Table(name, workbook.getSheet(name));
        if (table.sheet == null) {
            error("MISSING_SHEET", name, null, null, null, "", "Missing sheet: " + name); return table;
        }
        Set<String> allowed = new LinkedHashSet<>(required); allowed.addAll(optional);
        if (Set.of(SHEET_DIMENSIONS, SHEET_MODULES, SHEET_PRACTICES, SHEET_QUESTIONS).contains(name)) {
            allowed.add("publicCode"); allowed.add("elementKey");
        }
        Row header = table.sheet.getRow(0);
        if (header != null) for (Cell cell : header) {
            String value = formatter.formatCellValue(cell).trim();
            if (value.isBlank()) continue;
            String actual = value;
            for (String field : allowed) if (!field.equals(workbookHeader(field)) && workbookHeader(field).equals(value)) {
                value = field; table.keyed = true; break;
            }
            table.displayFields.put(value, actual);
            if (table.columns.putIfAbsent(value, cell.getColumnIndex()) != null)
                error("DUPLICATE_HEADER", name, 1, cell.getColumnIndex(), value, value, "Duplicate header: " + value);
        }
        for (String field : required) if (!table.columns.containsKey(field))
            error("MISSING_HEADER", name, 1, null, field, "", "Missing required header: " + field);
        for (int r = 1; r <= table.sheet.getLastRowNum(); r++) {
            Row cells = table.sheet.getRow(r);
            if (cells == null) continue;
            boolean nonempty = false;
            for (Cell cell : cells) if (!formatter.formatCellValue(cell).trim().isEmpty()) { nonempty = true; break; }
            if (!nonempty) continue;
            SourceRow row = table.row(r); table.rows.add(row);
            for (Cell cell : cells) {
                if (formatter.formatCellValue(cell).trim().isBlank()) continue;
                String field = table.columns.entrySet().stream().filter(e -> e.getValue() == cell.getColumnIndex())
                        .map(Map.Entry::getKey).findFirst().orElse(null);
                if (!allowed.contains(field)) error("UNSUPPORTED_COLUMN", name, r + 1, cell.getColumnIndex(), field,
                        formatter.formatCellValue(cell), "This populated column has no supported template field. Map or remove it before importing.");
            }
        }
        return table;
    }

    private <T> T readBean(SourceRow row, Class<T> type, String prefix) {
        Map<String, JavaType> properties = new LinkedHashMap<>();
        for (BeanPropertyDefinition property : mapper.getDeserializationConfig().introspect(mapper.constructType(type)).findProperties())
            properties.put(property.getName(), property.getPrimaryType());
        Map<String, Object> values = new LinkedHashMap<>();
        for (var entry : properties.entrySet()) {
            String property = entry.getKey(); JavaType fieldType = entry.getValue();
            String header = prefix.isEmpty() ? property : prefix + Character.toUpperCase(property.charAt(0)) + property.substring(1);
            if (property.equals("elementKey")) header = "elementKey";
            for (var alias : ALIASES.entrySet()) if (alias.getValue().equals(property)) header = alias.getKey();
            if (Set.of("id", "practiceId", "maturityModelId", "moduleId", "dimensionId", "sortOrder", "isActive", "domainId").contains(property)
                    && !(type == DimensionDTO.class && property.equals("id"))) continue;
            if (!row.table.columns.containsKey(header) && !defaultedProperty(property)) continue;
            // Legacy practiceId is an import join key, never a database ID.
            if (header.equals("practiceId") || header.equals("modelLevels")) continue;
            String raw = row.text(header);
            Object value;
            if (property.equals("elementKey")) value = raw.isBlank() ? null : raw;
            else if (fieldType.hasRawClass(String.class)) value = raw.isBlank() &&
                    (Set.of("help", "scaleMinLabel", "scaleMaxLabel").contains(property)
                            || property.equals("description") && type != MaturityModelDTO.class) ? null : raw;
            else if (fieldType.hasRawClass(Boolean.class)) {
                if (raw.isBlank()) value = BOOLEAN_DEFAULTS.getOrDefault(property, false);
                else if (Set.of("true", "1", "yes").contains(raw.toLowerCase(Locale.ROOT))) value = true;
                else if (Set.of("false", "0", "no").contains(raw.toLowerCase(Locale.ROOT))) value = false;
                else { row.fail(header, "INVALID_BOOLEAN", header + " must be true or false (yes/no and 1/0 are also accepted)."); value = null; }
            } else if (fieldType.hasRawClass(Double.class) || fieldType.hasRawClass(Integer.class)) {
                if (raw.isBlank()) {
                    value = null;
                    if (property.equals("minimumCoverage") || property.equals("minimumIncludedCount")) value = 0.0;
                    if (property.equals("weight") && !row.table.columns.containsKey(header)) value = 1.0;
                    if (property.equals("scalePointCount") && !row.table.columns.containsKey(header)) value = 5;
                    if (property.equals("rangeMin") && !row.table.columns.containsKey(header)) value = 0;
                    if (property.equals("rangeMax") && !row.table.columns.containsKey(header)) value = 100;
                } else value = number(row, header, fieldType.hasRawClass(Integer.class));
            } else if (fieldType.hasRawClass(AggregationRule.class)) {
                value = AggregationRule.WEIGHTED_AVERAGE;
                if (!raw.isBlank()) try { value = AggregationRule.valueOf(raw.toUpperCase(Locale.ROOT)); }
                catch (IllegalArgumentException e) { row.fail(header, "UNSUPPORTED_VALUE", "Use AVERAGE, WEIGHTED_AVERAGE, MINIMUM, MAXIMUM, SUM, or MEDIAN."); }
            } else if (raw.isBlank()) value = Set.of("mappingRules", "choices").contains(property) ? null : fieldType.isCollectionLikeType() ? List.of() : null;
            else value = readJson(row, header, fieldType);
            values.put(property, value);
            if (row.table.columns.containsKey(header)) row.fields.put(property, row.cell(header));
        }
        return mapper.convertValue(values, type);
    }

    private static boolean defaultedProperty(String property) {
        return BOOLEAN_DEFAULTS.containsKey(property) || Set.of("name", "description", "text", "type", "code", "id",
                "weight", "aggregationRule", "minimumCoverage", "minimumIncludedCount", "mappingRules",
                "scalePointCount", "rangeMin", "rangeMax").contains(property);
    }

    private Number number(SourceRow row, String field, boolean integer) {
        String raw = row.numericText(field);
        try {
            double value = Double.parseDouble(raw);
            if (!Double.isFinite(value)) throw new NumberFormatException();
            if (integer) {
                if (value != Math.rint(value) || value < Integer.MIN_VALUE || value > Integer.MAX_VALUE) throw new NumberFormatException();
                return (int) value;
            }
            return value;
        } catch (NumberFormatException exception) {
            row.fail(field, "INVALID_NUMBER", integer ? "Use a whole number (integer)." : "Use a finite number."); return null;
        }
    }

    private <T> T readJson(SourceRow row, String field, JavaType type) {
        try {
            JsonNode node = mapper.reader().with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).readTree(row.text(field));
            if (node == null || node.isNull() || (type.isCollectionLikeType() && !node.isArray()))
                throw new IllegalArgumentException("Expected " + (type.isCollectionLikeType() ? "a JSON array" : "a JSON object"));
            rejectNullEntries(node);
            T value = mapper.readerFor(type).readValue(node);
            row.fields.put(field.equals("modelLevels") ? "levels" : field, row.cell(field));
            return value;
        } catch (Exception exception) {
            String detail = exception instanceof com.fasterxml.jackson.core.JsonProcessingException json
                    ? json.getOriginalMessage() : exception.getMessage();
            row.fail(field, "INVALID_JSON", "Cannot interpret " + field + " JSON: " + detail); return null;
        }
    }

    private void rejectNullEntries(JsonNode node) {
        if (node.isNumber() && !Double.isFinite(node.doubleValue())) throw new IllegalArgumentException("JSON numbers must be finite.");
        if (node.isArray()) for (JsonNode child : node) {
            if (child.isNull()) throw new IllegalArgumentException("Array entries must not be null.");
            rejectNullEntries(child);
        }
        else if (node.isObject()) for (JsonNode child : node) rejectNullEntries(child);
    }

    private void readLegacyQuestionSettings(SourceRow row, QuestionDTO question) {
        if (!row.text("questionScalePointCount").isBlank() && !row.text("questionLikertScaleMax").isBlank()) {
            Number legacy = number(row, "questionLikertScaleMax", true);
            if (legacy != null && !Objects.equals(question.getScalePointCount(), legacy.intValue()))
                row.fail("questionLikertScaleMax", "CONFLICTING_CONFIGURATION", "Legacy and current scale point counts disagree. Supply one value or make them match.");
        }
        if (row.text("questionScalePointCount").isBlank() && !row.text("questionLikertScaleMax").isBlank()) {
            Number number = number(row, "questionLikertScaleMax", true);
            question.setScalePointCount(number == null ? null : number.intValue());
            row.fields.put("scalePointCount", row.cell("questionLikertScaleMax"));
        }
        if (!row.text("questionRanges").isBlank()) {
            List<QuestionRangeDTO> ranges = readJson(row, "questionRanges",
                    mapper.getTypeFactory().constructCollectionType(List.class, QuestionRangeDTO.class));
            if (!row.text("questionRangeMin").isBlank() || !row.text("questionRangeMax").isBlank()) {
                row.fail("questionRanges", "CONFLICTING_CONFIGURATION", "Use explicit bounds or legacy questionRanges, not both."); return;
            }
            if (ranges == null || ranges.isEmpty()) { row.fail("questionRanges", "UNSUPPORTED_RANGE", "Legacy ranges must define bounds."); return; }
            // Legacy per-level bins only map faithfully to the editor's linear integer bounds
            // when their edges, order, and direction are well defined.
            for (int i = 0; i < ranges.size(); i++) {
                var range = ranges.get(i);
                if (range.getMin() == null || range.getMax() == null || range.getLevel() == null
                        || !Double.isFinite(range.getMin()) || !Double.isFinite(range.getMax())
                        || range.getMin() != Math.rint(range.getMin()) || range.getMax() != Math.rint(range.getMax())
                        || range.getMin() < Integer.MIN_VALUE || range.getMax() > Integer.MAX_VALUE
                        || range.getMin() >= range.getMax() || (i > 0 && !Objects.equals(range.getMin(), ranges.get(i - 1).getMax()))) {
                    row.fail("questionRanges", "UNSUPPORTED_RANGE", "Legacy ranges need ordered, contiguous integer bounds and a level for each range."); return;
                }
            }
            question.setRangeMin(ranges.getFirst().getMin().intValue()); question.setRangeMax(ranges.getLast().getMax().intValue());
            question.setRangeHighValueIsMaximum(ranges.getLast().getLevel() >= ranges.getFirst().getLevel());
            warning("CONVERTED_LEGACY_RANGES", row.table.name, row.index + 1, row.cell("questionRanges"), row.table.name + "!" + row.cell("questionRanges") + ": legacy ranges were converted to the editor's linear bounds; review their scoring.");
            row.fields.put("rangeMin", row.cell("questionRanges")); row.fields.put("rangeMax", row.cell("questionRanges"));
        }
    }

    private void rejectIncompatibleQuestionSettings(SourceRow row, String type) {
        for (String field : List.of("questionChoices", "questionScalePointCount", "questionLikertScaleMax",
                "questionScaleMinLabel", "questionScaleMaxLabel", "questionScaleHighPointIsMaximum",
                "questionRangeMin", "questionRangeMax", "questionRangeHighValueIsMaximum", "questionRanges", "questionBooleanCorrectAnswer")) {
            boolean compatible = field.equals("questionChoices") ? Set.of("multiple_choice", "multiple_selection").contains(type)
                    : field.startsWith("questionScale") || field.equals("questionLikertScaleMax") ? type.equals("likert")
                    : field.equals("questionBooleanCorrectAnswer") ? type.equals("boolean") : Set.of("numeric", "percentage").contains(type);
            if (!compatible && !row.text(field).isBlank()) row.fail(field, "INCOMPATIBLE_FIELD",
                    field + " is incompatible with questionType '" + type + "'. Clear it or select the matching type.");
        }
    }

    private Item<DimensionDTO> dimension(SourceRow row, List<Item<DimensionDTO>> items) {
        return join(row, items, "dimension", List.of("dimensionId", "dimensionName"));
    }
    private Item<ModuleDTO> module(SourceRow row, Item<DimensionDTO> parent, List<Item<ModuleDTO>> items) {
        return join(row, children(items, parent), "module", List.of("moduleCode", "moduleName"));
    }
    private Item<PracticeDTO> practice(SourceRow row, Item<ModuleDTO> parent, List<Item<PracticeDTO>> items) {
        return join(row, children(items, parent), "practice", List.of("practiceCode", "practiceId", "practiceName"));
    }
    private <T> Item<T> join(SourceRow row, List<Item<T>> items, String label, List<String> fields) {
        String field = fields.stream().filter(f -> !row.text(f).isBlank()).findFirst().orElse(fields.getFirst());
        String value = row.text(field);
        var matches = value.isBlank() ? List.<Item<T>>of() : items.stream().filter(item -> same(item.row.text(field), value)).toList();
        if (matches.size() != 1) {
            row.fail(field, matches.isEmpty() ? "BROKEN_REFERENCE" : "AMBIGUOUS_REFERENCE",
                    matches.isEmpty() ? label + " not found. Supply an existing " + String.join(" or ", fields) + " within the stated parent."
                            : "More than one " + label + " matches this reference. Use a unique identifier."); return null;
        }
        Item<T> match = matches.getFirst();
        for (String alternate : fields) if (!row.text(alternate).isBlank() && !same(row.text(alternate), match.row.text(alternate))) {
            row.fail(alternate, "CONFLICTING_REFERENCE", "This " + alternate + " conflicts with " + field + " at " + match.row.table.name + " row " + (match.row.index + 1) + "."); return null;
        }
        return match;
    }
    private <T> List<Item<T>> children(List<Item<T>> items, Item<?> parent) {
        return items.stream().filter(item -> item.parent == parent).toList();
    }
    private <T> void duplicate(List<Item<T>> items, Item<?> parent, String field) {
        Map<String, Item<T>> seen = new LinkedHashMap<>();
        for (var item : items) if (item.parent == parent && !item.row.text(field).isBlank()) {
            Item<T> first = seen.putIfAbsent(item.row.text(field).toLowerCase(Locale.ROOT), item);
            if (first != null) item.row.fail(field, "DUPLICATE_IDENTIFIER", "Duplicate " + field + "; first defined at " + first.row.table.name + "!" + first.row.cell(field) + ".");
        }
    }
    private <T> void generateCodes(List<Item<T>> items, Function<T, String> get,
                                   java.util.function.BiConsumer<T, String> set, String prefix) {
        Set<String> used = new HashSet<>();
        for (var item : items) if (get.apply(item.value) != null) used.add(get.apply(item.value).toLowerCase(Locale.ROOT));
        for (int i = 0; i < items.size(); i++) {
            var item = items.get(i);
            if (get.apply(item.value) != null && !get.apply(item.value).isBlank()) continue;
            int ordinal = i + 1; String code;
            do { code = prefix + ordinal++ + "_ITEM"; } while (!used.add(code.toLowerCase(Locale.ROOT)));
            set.accept(item.value, code);
        }
    }
    private void validateModuleReferences(List<Item<ModuleDTO>> modules) {
        for (var item : modules) for (String field : List.of("modulePrerequisites", "moduleCoRequisites", "moduleMutex")) {
            List<String> refs = switch (field) {
                case "modulePrerequisites" -> item.value.getPrerequisiteModuleCodes();
                case "moduleCoRequisites" -> item.value.getCoRequisiteModuleCodes();
                case "moduleMutex" -> item.value.getMutexModuleCodes();
                case "moduleReinforces" -> item.value.getReinforcesModuleCodes();
                default -> item.value.getSubstitutesModuleCodes();
            };
            if (refs != null) for (String ref : refs) if (children(modules, item.parent).stream().noneMatch(candidate -> same(candidate.value.getCode(), ref)))
                item.row.fail(field, "BROKEN_REFERENCE", "Module reference '" + ref + "' does not exist in this dimension.");
        }
    }

    private void validateRuleReferences(List<Item<DimensionDTO>> dimensions, List<Item<ModuleDTO>> modules,
                                        List<Item<PracticeDTO>> practices, List<Item<QuestionDTO>> questions) {
        for (var dimension : dimensions) {
            String path = dimension.value.getId();
            Map<String, ConditionalGating.Definition> children = new LinkedHashMap<>();
            for (var module : children(modules, dimension)) children.put(path + "." + module.value.getCode(), new ConditionalGating.Definition(null));
            validateConditionalRules(dimension.row, "dimensionConditionalGatingRules", dimension.value.getConditionalGatingRules(), children);
            for (var module : children(modules, dimension)) {
                String modulePath = path + "." + module.value.getCode(); children = new LinkedHashMap<>();
                for (var practice : children(practices, module)) children.put(modulePath + "." + practice.value.getCode(), new ConditionalGating.Definition(null));
                validateConditionalRules(module.row, "moduleConditionalGatingRules", module.value.getConditionalGatingRules(), children);
                for (var practice : children(practices, module)) {
                    String practicePath = modulePath + "." + practice.value.getCode(); children = new LinkedHashMap<>();
                    var local = children(questions, practice);
                    for (var question : local) children.put(practicePath + "." + question.value.getCode(), new ConditionalGating.Definition(question.value));
                    validateConditionalRules(practice.row, "practiceConditionalGatingRules", practice.value.getConditionalGatingRules(), children);
                    // Validate the branching graph/schema without rejecting editable hidden scores.
                    var graph = new PracticeDTO(); graph.setEvidenceRequirements(List.of());
                    var copies = new ArrayList<QuestionDTO>();
                    for (var item : local) {
                        var source = item.value; var q = new QuestionDTO();
                        q.setCode(source.getCode()); q.setType(source.getType()); q.setChoices(source.getChoices());
                        q.setRangeMin(source.getRangeMin()); q.setRangeMax(source.getRangeMax()); q.setScalePointCount(source.getScalePointCount());
                        q.setAllowNotApplicable(source.getAllowNotApplicable()); q.setDependsOnQuestionCode(source.getDependsOnQuestionCode());
                        q.setDependencyCondition(source.getDependencyCondition()); q.setBranchingRule(source.getBranchingRule()); copies.add(q);
                    }
                    graph.setQuestions(copies);
                    try { QuestionBranching.validate(graph); }
                    catch (com.master_thesis.maturity_assessment.config.IllegalOperationException exception) {
                        var owner = local.stream().filter(q -> exception.getMessage().startsWith(q.value.getCode() + ":")).findFirst()
                                .orElseGet(() -> local.stream().filter(q -> q.value.getBranchingRule() != null || q.value.getDependsOnQuestionCode() != null).findFirst().orElse(null));
                        if (owner != null) owner.row.fail(owner.value.getBranchingRule() == null ? "dependsOnQuestionCode" : "branchingRule",
                                "INVALID_REFERENCE_GRAPH", exception.getMessage());
                    }
                    if (practice.value.getEvidenceRequirements() != null) for (var requirement : practice.value.getEvidenceRequirements()) {
                        if (requirement.getCode() == null) requirement.setCode("");
                        if (requirement.getName() == null) requirement.setName("");
                        if (requirement.getInstructions() == null) requirement.setInstructions("");
                        if (requirement.getQuestionCodes() != null) for (String code : requirement.getQuestionCodes())
                            if (local.stream().noneMatch(q -> same(q.value.getCode(), code))) practice.row.fail("practiceEvidenceRequirements", "BROKEN_REFERENCE",
                                    "Evidence requirement '" + requirement.getCode() + "' references missing question '" + code + "'.");
                    }
                }
            }
        }
    }

    private void validateConditionalRules(SourceRow row, String field, List<ConditionalGatingRule> rules,
                                           Map<String, ConditionalGating.Definition> children) {
        if (rules == null || rules.isEmpty()) return;
        // Names/descriptions remain editable; expression schemas and references must be interpretable.
        var expressions = rules.stream().map(rule -> new ConditionalGatingRule(rule.version(), rule.when(), rule.effect())).toList();
        try { ConditionalGating.validate(expressions, children, row.table.name + " row " + (row.index + 1)); }
        catch (com.master_thesis.maturity_assessment.config.IllegalOperationException exception) {
            if (children.isEmpty() && exception.getMessage().contains("requires defined child elements")) return;
            row.fail(field, "INVALID_REFERENCE_GRAPH", exception.getMessage());
        }
    }
    private void readTargetProfiles(Workbook workbook, MaturityModelDTO model) {
        Sheet sheet = workbook.getSheet("TargetProfiles");
        if (sheet == null) return;
        if (sheet.getRow(0) == null || sheet.getRow(0).getCell(0) == null
                || !"configurationJsonChunks".equals(formatter.formatCellValue(sheet.getRow(0).getCell(0)).trim())) {
            error("MISSING_HEADER", "TargetProfiles", 1, 0, "configurationJsonChunks", "", "Expected configurationJsonChunks in TargetProfiles!A1."); return;
        }
        if (sheet.getLastRowNum() > 4096) {
            error("INVALID_JSON", "TargetProfiles", 1, 0, "configurationJsonChunks", "", "TargetProfiles sheet is too large."); return;
        }
        StringBuilder json = new StringBuilder();
        List<Integer> chunkEnds = new ArrayList<>();
        for (int i = 1; i <= sheet.getLastRowNum(); i++) {
            Row row = sheet.getRow(i);
            if (row == null || row.getCell(0) == null || row.getCell(0).getCellType() != CellType.STRING) {
                error("INVALID_JSON", "TargetProfiles", i + 1, 0, "configurationJsonChunks", "", "Missing or non-text TargetProfiles JSON chunk."); return;
            }
            json.append(row.getCell(0).getStringCellValue());
            chunkEnds.add(json.length());
            for (Cell cell : row) if (cell.getColumnIndex() > 0 && !formatter.formatCellValue(cell).trim().isBlank())
                error("UNSUPPORTED_COLUMN", "TargetProfiles", i + 1, cell.getColumnIndex(), null,
                        formatter.formatCellValue(cell), "TargetProfiles only supports JSON chunks in column A.");
        }
        try {
            JsonNode tree = mapper.reader().with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).readTree(json.toString()); rejectNullEntries(tree);
            for (JsonNode profile : tree.path("profiles")) blankText(profile, "name");
            for (JsonNode question : tree.path("questions")) {
                blankText(question, "text");
                for (JsonNode option : question.path("options")) blankText(option, "label");
            }
            model.setTargetProfiles(mapper.treeToValue(tree, TargetProfileConfiguration.class));
            // This optional configuration has an independent graph/schema; reject unsupported
            // graphs before handing them to components which require a well-formed tree.
            TargetProfiles.validateForImport(model);
            sources.put("targetProfiles", new WorkbookImportSource("TargetProfiles", 2, Map.of("targetProfiles", "A2")));
        } catch (Exception exception) {
            int row = 2;
            if (exception instanceof com.fasterxml.jackson.core.JsonProcessingException parsing && parsing.getLocation() != null) {
                long offset = parsing.getLocation().getCharOffset();
                for (int end : chunkEnds) { if (offset < end) break; row++; }
                row = Math.min(row, Math.max(2, sheet.getLastRowNum() + 1));
            }
            String value = sheet.getRow(row - 1) == null ? "" : formatter.formatCellValue(sheet.getRow(row - 1).getCell(0));
            error("INVALID_TARGET_PROFILES", "TargetProfiles", row, 0, "configurationJsonChunks", value,
                    "Cannot interpret TargetProfiles: " + exception.getMessage());
        }
    }
    private void blankText(JsonNode node, String property) {
        if (node instanceof com.fasterxml.jackson.databind.node.ObjectNode object && !node.hasNonNull(property)) object.put(property, "");
    }
    private static boolean same(String a, String b) { return a != null && b != null && a.equalsIgnoreCase(b); }

    private void warning(String code, String sheet, Integer row, String cell, String message) {
        warnings.add(message);
        warningDetails.add(new WorkbookImportIssue(code, sheet, row, null, cell, null, null, message));
    }

    private void error(String code, String sheet, Integer row, Integer column, String field, String value, String message) {
        String letter = column == null ? null : CellReference.convertNumToColString(column);
        var issue = new WorkbookImportIssue(code, sheet, row, letter, letter == null || row == null ? null : letter + row, field, value, message);
        if (!issues.contains(issue)) issues.add(issue);
    }
    private WorkbookParseResult failure() {
        String details = String.join("\n", issues.stream().map(issue ->
                (issue.sheet() == null ? "Workbook" : issue.sheet()) + (issue.cell() != null ? "!" + issue.cell() : issue.row() != null ? " row " + issue.row() : "")
                        + (issue.field() == null ? "" : " (" + issue.field() + ")") + ": " + issue.message()).toList());
        var result = new WorkbookParseResult(false, "Workbook could not be imported.", null, details);
        result.setIssues(issues); result.setWarnings(warnings); result.setWarningDetails(warningDetails); return result;
    }

    private record Item<T>(SourceRow row, T value, String path, Item<?> parent) {}
    private static final class StreamItems {
        @SafeVarargs static List<Item<?>> concat(List<? extends Item<?>>... lists) {
            List<Item<?>> result = new ArrayList<>(); for (var list : lists) result.addAll(list); return result;
        }
    }
    private final class Table {
        final String name; final Sheet sheet;
        boolean keyed;
        final Map<String, String> displayFields = new LinkedHashMap<>();
        final Map<String, Integer> columns = new LinkedHashMap<>();
        final List<SourceRow> rows = new ArrayList<>();
        Table(String name, Sheet sheet) { this.name = name; this.sheet = sheet; }
        SourceRow row(int index) { return new SourceRow(this, index); }
    }
    private final class SourceRow {
        final Table table; final int index;
        final Map<String, String> fields = new LinkedHashMap<>();
        final Map<String, CellValue> evaluated = new HashMap<>();
        SourceRow(Table table, int index) { this.table = table; this.index = index; }
        Cell get(String field) {
            Integer col = table.columns.get(field); Row row = table.sheet.getRow(index);
            return col == null || row == null ? null : row.getCell(col);
        }
        String text(String field) {
            Cell cell = get(field);
            if (cell == null) return "";
            if (cell.getCellType() == CellType.ERROR) { fail(field, "CELL_ERROR", "Resolve this Excel error before importing."); return ""; }
            if (cell.getCellType() == CellType.FORMULA) {
                try {
                    CellValue result = evaluated.computeIfAbsent(field, key -> evaluator.evaluate(cell));
                    if (result == null || result.getCellType() == CellType.ERROR) throw new IllegalArgumentException();
                    return switch (result.getCellType()) {
                        case NUMERIC -> Double.toString(result.getNumberValue());
                        case BOOLEAN -> Boolean.toString(result.getBooleanValue());
                        case STRING -> result.getStringValue().trim();
                        default -> "";
                    };
                } catch (Exception e) { fail(field, "FORMULA_ERROR", "This formula cannot be evaluated. Replace it with a value or a supported formula."); return ""; }
            }
            return formatter.formatCellValue(cell).trim();
        }
        String numericText(String field) {
            Cell cell = get(field);
            return cell != null && cell.getCellType() == CellType.NUMERIC ? Double.toString(cell.getNumericCellValue()) : text(field);
        }
        String cell(String field) {
            Integer col = table.columns.get(field); return col == null ? null : CellReference.convertNumToColString(col) + (index + 1);
        }
        void fail(String field, String code, String message) {
            Cell cell = get(field);
            error(code, table.name, index + 1, table.columns.get(field), table.displayFields.getOrDefault(field, field),
                    cell == null ? "" : formatter.formatCellValue(cell), message);
        }
        WorkbookImportSource source() { return new WorkbookImportSource(table.name, index + 1, fields); }
    }
}
