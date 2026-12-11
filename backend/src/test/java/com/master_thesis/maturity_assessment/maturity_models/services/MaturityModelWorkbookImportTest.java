package com.master_thesis.maturity_assessment.maturity_models.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.config.IllegalOperationException;
import com.master_thesis.maturity_assessment.maturity_models.controllers.MaturityModelController;
import com.master_thesis.maturity_assessment.maturity_models.dto.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellReference;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.*;
import java.util.*;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.*;

class MaturityModelWorkbookImportTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final MaturityModelExcelService excel = new MaturityModelExcelService(mapper);

    private MaturityModelDTO model() {
        var model = new MaturityModelDTO(); model.setName("Model"); model.setDescription("Description"); model.setAutoEvaluated(true);
        var first = new MaturityLevelDTO(); first.setNumber(1); first.setName("Initial");
        var second = new MaturityLevelDTO(); second.setNumber(2); second.setName("Advanced"); model.setLevels(List.of(first, second));
        var dimension = new DimensionDTO(); dimension.setId("D1_TEST"); dimension.setName("Dimension");
        var module = new ModuleDTO(); module.setCode("M1_TEST"); module.setName("Module");
        var practice = new PracticeDTO(); practice.setCode("P1_TEST"); practice.setName("Practice");
        var question = new QuestionDTO(); question.setCode("Q1_TEST"); question.setText("Question?"); question.setType("boolean");
        question.setWeight(1.0); question.setRequired(false);
        practice.setQuestions(List.of(question)); module.setPractices(List.of(practice)); dimension.setModules(List.of(module)); model.setDimensions(List.of(dimension));
        return model;
    }
    private MaturityModelService models() {
        var service = new MaturityModelService(); ReflectionTestUtils.setField(service, "objectMapper", mapper); org.springframework.test.util.ReflectionTestUtils.setField(service, "accountIdentities", org.mockito.Mockito.mock(com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock.class)); return service;
    }
    private byte[] workbook(Consumer<Workbook> edit) throws Exception {
        try (Workbook book = WorkbookFactory.create(new ByteArrayInputStream(excel.exportMaturityModelToXlsx(model())));
             var output = new ByteArrayOutputStream()) {
            edit.accept(book); book.write(output); return output.toByteArray();
        }
    }
    private WorkbookParseResult parse(Consumer<Workbook> edit) throws Exception { return excel.parseExcelWorkbook(new ByteArrayInputStream(workbook(edit))); }
    private Cell cell(Workbook book, String sheet, int row, String field) {
        Sheet target = book.getSheet(sheet);
        for (Cell header : target.getRow(0)) if (MaturityModelExcelService.workbookHeader(field).equals(header.getStringCellValue())) {
            Row data = target.getRow(row); if (data == null) data = target.createRow(row);
            return data.getCell(header.getColumnIndex(), Row.MissingCellPolicy.CREATE_NULL_AS_BLANK);
        }
        throw new AssertionError(field);
    }
    private void set(Workbook book, String sheet, String field, String value) { cell(book, sheet, 1, field).setCellValue(value); }
    private QuestionDTO question(WorkbookParseResult result) {
        assertTrue(result.isSuccess(), result.getErrorDetails());
        return result.getMaturityModel().getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions().getFirst();
    }

    @Test void validWorkbookHasPreciseSourcesAndNoGenericWarning() throws Exception {
        byte[] bytes = workbook(book -> {});
        var result = new MaturityModelController(models(), excel).parseEditorUpload(
                new MockMultipartFile("file", "model.XLSX", "application/octet-stream", bytes), 5L);
        assertEquals(200, result.getStatusCode().value());
        assertEquals(5L, result.getBody().getDocument().getDomainId());
        assertTrue(result.getBody().getWarnings().isEmpty()); assertTrue(result.getBody().getIssues().isEmpty());
        var source = result.getBody().getSources().get("dimensions.0.modules.0.practices.0.questions.0");
        assertEquals("Questions", source.sheet()); assertEquals(2, source.row()); assertEquals("G2", source.cells().get("text"));
    }

    @Test void warningCodesAndSourcesAreAdditiveAndReachTheEditorResponse() throws Exception {
        byte[] bytes = workbook(book -> book.createSheet("Authored notes"));
        var response = new MaturityModelController(models(), excel).parseEditorUpload(
                new MockMultipartFile("file", "model.xlsx", "application/octet-stream", bytes), 5L);
        assertEquals(200, response.getStatusCode().value());
        var body = response.getBody();
        assertEquals(1, body.getWarnings().size());
        assertEquals("Sheet 'Authored notes' is outside the template and was not imported.", body.getWarnings().getFirst());
        var warning = body.getWarningDetails().getFirst();
        assertEquals("IGNORED_SHEET", warning.code());
        assertEquals("Authored notes", warning.sheet());
        assertNull(warning.cell());
        assertEquals(body.getWarnings().getFirst(), warning.message());
        assertEquals("Model", body.getDocument().getName());
        assertEquals(2, body.getDocument().getLevels().size());
    }

    @Test void defaultLevelWarningKeepsAuthoredDefaultsAndStableCode() throws Exception {
        var result = parse(book -> {
            var levels = book.getSheet("Levels");
            for (int row = levels.getLastRowNum(); row > 0; row--) levels.removeRow(levels.getRow(row));
        });
        assertTrue(result.isSuccess(), result.getErrorDetails());
        assertTrue(result.getWarningDetails().stream().anyMatch(warning -> warning.code().equals("DEFAULT_LEVELS")));
        assertEquals(List.of("Not Implemented", "Initial", "Managed", "Defined", "Optimised"),
                result.getMaturityModel().getLevels().stream().map(MaturityLevelDTO::getName).toList());
    }

    @Test void missingFieldsAndOutOfRangeValuesStayEditableAndSaveStillRejectsThem() throws Exception {
        var result = parse(book -> {
            set(book, "Model", "modelName", ""); set(book, "Levels", "name", ""); set(book, "Dimensions", "dimensionName", "");
            set(book, "Modules", "moduleWeight", "-3"); set(book, "Practices", "practiceMinimumCoverage", "120");
            set(book, "Questions", "questionText", ""); set(book, "Questions", "questionWeight", "");
            set(book, "Questions", "questionType", "multiple_choice"); set(book, "Questions", "questionBooleanCorrectAnswer", "");
            set(book, "Questions", "questionChoices", "[{\"label\":\"Too high\",\"score\":2.5},{\"label\":\"\",\"score\":-1}]");
        });
        var q = question(result);
        assertNull(q.getWeight()); assertEquals("", q.getText()); assertEquals(2.5, q.getChoices().getFirst().getScore());
        var parsed = result.getMaturityModel(); assertEquals("", parsed.getName()); assertEquals("", parsed.getLevels().getFirst().getName());
        assertEquals(-3, parsed.getDimensions().getFirst().getModules().getFirst().getWeight());
        assertDoesNotThrow(() -> models().prepareImportedEditorDocument(parsed));
        assertThrows(IllegalOperationException.class, () -> models().prepareEditorDocument(parsed));
    }

    @Test void blankQuestionTypeIsEditable() throws Exception {
        var result = parse(book -> { set(book, "Questions", "questionType", ""); set(book, "Questions", "questionBooleanCorrectAnswer", ""); });
        assertEquals("", question(result).getType());
    }

    @Test void allEmptyBranchesAreRetained() throws Exception {
        var result = parse(book -> {
            book.getSheet("Questions").removeRow(book.getSheet("Questions").getRow(1));
            set(book, "Dimensions", "dimensionName", "Dimension");
            cell(book, "Dimensions", 4, "dimensionId").setCellValue("D_EMPTY");
            cell(book, "Dimensions", 4, "dimensionName").setCellValue("Empty dimension");
            cell(book, "Modules", 3, "dimensionId").setCellValue("D1_TEST");
            cell(book, "Modules", 3, "moduleCode").setCellValue("M_EMPTY");
            cell(book, "Modules", 3, "moduleName").setCellValue("Empty module");
        });
        assertTrue(result.isSuccess(), result.getErrorDetails());
        var dims = result.getMaturityModel().getDimensions(); assertEquals(2, dims.size()); assertTrue(dims.getLast().getModules().isEmpty());
        assertEquals(2, dims.getFirst().getModules().size()); assertTrue(dims.getFirst().getModules().getLast().getPractices().isEmpty());
        assertTrue(dims.getFirst().getModules().getFirst().getPractices().getFirst().getQuestions().isEmpty());
    }

    @ParameterizedTest
    @CsvSource({"Questions,questionWeight,oops,INVALID_NUMBER", "Questions,questionWeight,NaN,INVALID_NUMBER",
            "Questions,questionWeight,Infinity,INVALID_NUMBER", "Questions,questionRequired,maybe,INVALID_BOOLEAN",
            "Questions,questionType,evidence_only,UNSUPPORTED_TYPE", "Questions,practiceCode,missing,BROKEN_REFERENCE",
            "Model,modelAggregationRule,unknown,UNSUPPORTED_VALUE", "Dimensions,dimensionMappingRules,[no,INVALID_JSON",
            "Levels,number,1.4,INVALID_NUMBER"})
    void unrepresentableValuesAbortWithCellFieldAndOriginalValue(String sheet, String field, String value, String code) throws Exception {
        var result = parse(book -> set(book, sheet, field, value));
        assertFalse(result.isSuccess()); assertNull(result.getMaturityModel());
        var issue = result.getIssues().stream().filter(i -> i.code().equals(code) && MaturityModelExcelService.workbookHeader(field).equals(i.field())).findFirst().orElseThrow();
        assertEquals(sheet, issue.sheet()); assertEquals(2, issue.row()); assertNotNull(issue.column()); assertEquals(issue.column() + "2", issue.cell());
        assertEquals(value, issue.value()); assertTrue(result.getErrorDetails().contains(sheet + "!" + issue.cell()));
    }

    @Test void sparseRowsKeepActualExcelNumbersAndReportMultipleFailures() throws Exception {
        var result = parse(book -> {
            Sheet sheet = book.getSheet("Questions"); sheet.shiftRows(1, 1, 8);
            cell(book, "Questions", 9, "questionWeight").setCellValue("invalid");
            cell(book, "Questions", 9, "questionRequired").setCellValue("invalid");
        });
        assertFalse(result.isSuccess()); assertEquals(2, result.getIssues().size());
        assertTrue(result.getIssues().stream().allMatch(i -> i.row() == 10));
    }

    @Test void duplicateIdentifiersAreRejectedEvenWithoutChildren() throws Exception {
        var result = parse(book -> {
            cell(book, "Modules", 4, "dimensionId").setCellValue("D1_TEST");
            cell(book, "Modules", 4, "moduleCode").setCellValue("m1_test");
        });
        assertFalse(result.isSuccess()); assertTrue(result.getIssues().stream().anyMatch(i -> i.code().equals("DUPLICATE_IDENTIFIER") && i.row() == 5));
    }

    @Test void missingAndDuplicateHeadersReportActualHeaderLocations() throws Exception {
        var missing = parse(book -> book.getSheet("Model").getRow(0).getCell(0).setCellValue("typo"));
        assertTrue(missing.getIssues().stream().anyMatch(i -> i.code().equals("MISSING_HEADER") && i.row() == 1 && i.field().equals("modelName")));
        var duplicate = parse(book -> book.getSheet("Model").getRow(0).createCell(8).setCellValue("modelName"));
        assertTrue(duplicate.getIssues().stream().anyMatch(i -> i.code().equals("DUPLICATE_HEADER") && "I1".equals(i.cell())));
    }

    @Test void unknownPopulatedColumnsAbortAndAuxiliarySheetsAreExplicitlyReported() throws Exception {
        var result = parse(book -> {
            book.getSheet("Questions").getRow(0).createCell(35).setCellValue("unmappedScoring");
            book.getSheet("Questions").getRow(1).createCell(35).setCellValue("Important content");
        });
        assertTrue(result.getIssues().stream().anyMatch(i -> i.code().equals("UNSUPPORTED_COLUMN") && "AJ2".equals(i.cell())));
        var auxiliary = parse(book -> book.createSheet("Notes").createRow(0).createCell(0).setCellValue("Notes"));
        assertTrue(auxiliary.isSuccess(), auxiliary.getErrorDetails()); assertTrue(auxiliary.getWarnings().getFirst().contains("Notes"));
    }

    @Test void formulasAndFormattedNumericCellsUseActualValuesAndFormulaErrorsAreLocated() throws Exception {
        var result = parse(book -> {
            cell(book, "Questions", 1, "questionWeight").setCellFormula("1+2");
            Cell weight = cell(book, "Modules", 1, "moduleWeight"); weight.setCellValue(0.25);
            CellStyle style = book.createCellStyle(); style.setDataFormat(book.createDataFormat().getFormat("0%")); weight.setCellStyle(style);
        });
        assertEquals(3, question(result).getWeight());
        assertEquals(0.25, result.getMaturityModel().getDimensions().getFirst().getModules().getFirst().getWeight());
        var bad = parse(book -> cell(book, "Questions", 1, "questionWeight").setCellFormula("1/0"));
        assertTrue(bad.getIssues().stream().anyMatch(i -> i.code().equals("FORMULA_ERROR") && "F2".equals(i.cell())));
    }

    @Test void malformedAndUnsupportedJsonNeverSilentlyDropsProperties() throws Exception {
        for (String json : List.of("null", "[null]", "[{\"label\":\"A\",\"score\":1,\"typo\":true}]", "[] []", "[{\"label\":\"A\",\"score\":\"1\"}]")) {
            var result = parse(book -> {
                set(book, "Questions", "questionType", "multiple_choice"); set(book, "Questions", "questionBooleanCorrectAnswer", "");
                set(book, "Questions", "questionChoices", json);
            });
            assertFalse(result.isSuccess(), json); assertTrue(result.getIssues().stream().anyMatch(i -> i.code().equals("INVALID_JSON")), result.getErrorDetails());
        }
    }

    @Test void blankOverviewAndCompletelyEmptyStructureAreEditable() throws Exception {
        var result = parse(book -> {
            for (String sheet : List.of("Model", "Dimensions", "Modules", "Practices", "Questions")) {
                Sheet target = book.getSheet(sheet);
                for (int i = 1; i <= target.getLastRowNum(); i++) if (target.getRow(i) != null) target.removeRow(target.getRow(i));
            }
        });
        assertTrue(result.isSuccess(), result.getErrorDetails()); assertEquals("", result.getMaturityModel().getName());
        assertTrue(result.getMaturityModel().getDimensions().isEmpty());
    }

    @Test void brokenBranchingAndEvidenceReferencesAbortAtTheirOwnCells() throws Exception {
        var branch = parse(book -> set(book, "Questions", "branchingRule",
                "{\"version\":1,\"when\":{\"kind\":\"parent\",\"code\":\"MISSING\",\"predicate\":{\"kind\":\"answered\"}}}"));
        assertFalse(branch.isSuccess());
        assertTrue(branch.getIssues().stream().anyMatch(i -> "branchingRule".equals(i.field()) && i.code().equals("INVALID_REFERENCE_GRAPH")));
        var evidence = parse(book -> set(book, "Practices", "practiceEvidenceRequirements",
                "[{\"code\":\"report\",\"name\":\"Report\",\"questionCodes\":[\"MISSING\"]}]"));
        assertFalse(evidence.isSuccess()); assertTrue(evidence.getIssues().stream().anyMatch(i -> "practiceEvidenceRequirements".equals(i.field()) && i.code().equals("BROKEN_REFERENCE")));
    }

    @Test void ambiguousNamesAndConflictingRedundantNamesCannotSelectAnArbitraryItem() throws Exception {
        for (boolean ambiguous : List.of(true, false)) {
            var result = parse(book -> {
                Sheet questions = book.getSheet("Questions"); int col = questions.getRow(0).getLastCellNum();
                questions.getRow(0).createCell(col).setCellValue("dimensionName");
                questions.getRow(1).createCell(col).setCellValue(ambiguous ? "Dimension" : "Conflicting name");
                if (ambiguous) {
                    set(book, "Questions", "dimensionId", "");
                    cell(book, "Dimensions", 2, "dimensionId").setCellValue("D2_OTHER");
                    cell(book, "Dimensions", 2, "dimensionName").setCellValue("Dimension");
                }
            });
            assertFalse(result.isSuccess());
            assertTrue(result.getIssues().stream().anyMatch(i -> i.code().equals(ambiguous ? "AMBIGUOUS_REFERENCE" : "CONFLICTING_REFERENCE")), result.getErrorDetails());
        }
    }

    @Test void incompleteScaleBoundsAndScoresArePreservedWithoutClamping() throws Exception {
        var result = parse(book -> {
            set(book, "Questions", "questionType", "likert"); set(book, "Questions", "questionBooleanCorrectAnswer", "");
            set(book, "Questions", "questionScalePointCount", "101"); set(book, "Questions", "questionAllowNotApplicable", "true");
            set(book, "Questions", "questionNotApplicableScore", "-0.5"); set(book, "Questions", "questionHiddenScore", "2");
        });
        assertEquals(101, question(result).getScalePointCount()); assertEquals(-0.5, question(result).getNotApplicableScore()); assertEquals(2, question(result).getHiddenScore());
        var missing = parse(book -> {
            set(book, "Questions", "questionType", "numeric"); set(book, "Questions", "questionBooleanCorrectAnswer", "");
            set(book, "Questions", "questionRangeMin", ""); set(book, "Questions", "questionRangeMax", "");
        });
        assertNull(question(missing).getRangeMin()); assertNull(question(missing).getRangeMax());
    }

    @Test void corruptAndWrongTypeUploadsReturnNoDocument() {
        var controller = new MaturityModelController(models(), excel);
        for (var file : List.of(new MockMultipartFile("file", "bad.xlsx", "", new byte[]{1, 2}),
                new MockMultipartFile("file", "bad.csv", "", new byte[]{1}), new MockMultipartFile("file", "empty.xlsx", "", new byte[0]))) {
            var response = controller.parseEditorUpload(file, null);
            assertEquals(400, response.getStatusCode().value()); assertFalse(response.getBody().isSuccess()); assertNull(response.getBody().getDocument());
        }
    }
}
