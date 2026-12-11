package com.master_thesis.maturity_assessment.maturity_models.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.config.IllegalOperationException;
import com.master_thesis.maturity_assessment.maturity_models.dto.*;
import com.master_thesis.maturity_assessment.maturity_models.models.*;
import org.apache.poi.ss.usermodel.*;
import org.junit.jupiter.api.Test;
import java.io.*;
import java.util.*;
import java.util.function.Consumer;
import static org.junit.jupiter.api.Assertions.*;

class WorkbookIdentityTest {
    final ObjectMapper mapper = new ObjectMapper();
    final MaturityModelExcelService excel = new MaturityModelExcelService(mapper);

    MaturityModelDTO source() throws Exception {
        var model = MaturityModelExcelServiceTest.buildOfficialTemplateModel();
        ElementIdentities.newModel(model);
        var d = model.getDimensions().getFirst(); var m = d.getModules().getFirst(); var p = m.getPractices().getFirst();
        var first = p.getQuestions().getFirst(); var second = p.getQuestions().getLast();
        second.setDependsOnQuestionCode(first.getCode());
        second.setDependencyCondition(DependencyCondition.affirmative());
        p.setRequiresEvidence(true);
        var requirement = new EvidenceRequirement("policy", "Policy", "", true, EvidenceRequirement.Format.ANY);
        requirement.setQuestionCodes(List.of(first.getCode())); p.setEvidenceRequirements(List.of(requirement));
        var rule = mapper.readValue("""
          {"version":1,"effect":"flagForReview","when":{"kind":"and","conditions":[{"kind":"children","quantifier":"any","selection":{"codes":["%s"]},"where":{"kind":"and","conditions":[{"kind":"comparison","field":"score","operator":"<","right":{"kind":"literal","value":0.5}}]}}]}}
          """.formatted(d.getId()+"."+m.getCode()+"."+p.getCode()+"."+first.getCode()), ConditionalGatingRule.class);
        p.setConditionalGatingRules(List.of(rule)); p.setScoreLimits(List.of(new ScoreLimit("ceiling", .6, null, rule)));
        var next = d.getModules().get(1); next.setPrerequisiteModuleCodes(List.of(m.getCode()));
        m.setReinforcesModuleCodes(List.of(next.getCode()));
        model.setTargetProfiles(new TargetProfileConfiguration(1, "start", List.of(
                new TargetProfileConfiguration.ProfilingQuestion("start", "Context?", List.of(
                        new TargetProfileConfiguration.Option("yes", "Yes", new TargetProfileConfiguration.Destination("profile", "small")),
                        new TargetProfileConfiguration.Option("no", "No", new TargetProfileConfiguration.Destination("none", null))))), List.of(
                new TargetProfileConfiguration.TargetProfile("small", "Small", "", List.of(new TargetProfileConfiguration.Requirement("module", d.getId(), m.getCode(), .5)), null))));
        return model;
    }
    byte[] edited(MaturityModelDTO source, Consumer<Workbook> edit) throws Exception {
        try (Workbook book = WorkbookFactory.create(new ByteArrayInputStream(excel.exportMaturityModelToXlsx(source))); var out = new ByteArrayOutputStream()) {
            edit.accept(book); book.write(out); return out.toByteArray();
        }
    }
    void clearCodes(Workbook book) {
        for (String name : List.of("Dimensions", "Modules", "Practices", "Questions")) {
            var sheet = book.getSheet(name);
            int col = column(sheet, "publicCode");
            for (Row row : sheet) if (row.getRowNum() > 0) row.getCell(col).setBlank();
        }
    }
    int column(Sheet sheet, String name) { for (Cell cell : sheet.getRow(0)) if (name.equals(cell.getStringCellValue())) return cell.getColumnIndex(); throw new AssertionError(name); }

    @Test void arbitraryWorkbookKeysGenerateCodesAndTranslateEveryRelationship() throws Exception {
        var original = source();
        byte[] bytes = edited(original, book -> {
            clearCodes(book);
            // Keys are file-local references, not valid public-code syntax.
            for (Sheet sheet : book) if (!sheet.getSheetName().equals("Instructions")) for (Row row : sheet) if (row.getRowNum() > 0)
                for (Cell cell : row) if (cell.getCellType() == CellType.STRING)
                    cell.setCellValue(cell.getStringCellValue().replace("dimension_1", "42 external dimension").replace("PM_CORE", "core module"));
        });
        var parsed = excel.parseExcelWorkbook(new ByteArrayInputStream(bytes));
        assertTrue(parsed.isSuccess(), parsed.getErrorDetails());
        var model = parsed.getMaturityModel(); assertTrue(model.getStableIdentityMatching());
        var d = model.getDimensions().getFirst(); var m = d.getModules().getFirst(); var p = m.getPractices().getFirst();
        assertTrue(d.getId().matches("D01_[A-Z0-9]+")); assertTrue(m.getCode().startsWith("M01_"));
        var first = p.getQuestions().getFirst(); var second = p.getQuestions().getLast();
        assertEquals(first.getCode(), second.getDependsOnQuestionCode());
        assertEquals(List.of(first.getCode()), p.getEvidenceRequirements().getFirst().getQuestionCodes());
        assertEquals(List.of(m.getCode()), d.getModules().get(1).getPrerequisiteModuleCodes());
        assertEquals(List.of(d.getModules().get(1).getCode()), m.getReinforcesModuleCodes());
        String path = d.getId()+"."+m.getCode()+"."+p.getCode()+"."+first.getCode();
        assertEquals(path, p.getConditionalGatingRules().getFirst().when().path("conditions").get(0).path("selection").path("codes").get(0).asText());
        assertEquals(p.getConditionalGatingRules().getFirst(), p.getScoreLimits().getFirst().conditionalRule());
        assertEquals(d.getId(), model.getTargetProfiles().profiles().getFirst().requirements().getFirst().dimensionCode());
        assertEquals(m.getCode(), model.getTargetProfiles().profiles().getFirst().requirements().getFirst().moduleCode());
        assertEquals(original.getDimensions().getFirst().getElementKey(), d.getElementKey());
        ElementIdentities.version(model, original, false);
    }

    @Test void branchingReferencesAreTranslatedUsingQuestionKeys() throws Exception {
        var original = source(); var questions = original.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions();
        var child = questions.getLast(); child.setDependsOnQuestionCode(null); child.setDependencyCondition(null);
        child.setBranchingRule(mapper.readValue("""
                {"version":1,"when":{"kind":"parent","code":"%s","predicate":{"kind":"in","values":[true]}}}
                """.formatted(questions.getFirst().getCode()), BranchingRule.class));
        var parsed = excel.parseExcelWorkbook(new ByteArrayInputStream(edited(original, this::clearCodes)));
        assertTrue(parsed.isSuccess(), parsed.getErrorDetails());
        var result = parsed.getMaturityModel().getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions();
        assertEquals(result.getFirst().getCode(), result.getLast().getBranchingRule().when().path("code").asText());
    }

    @Test void informationalBadgesTranslateKnownKeysAndPreserveHistoricalNotes() throws Exception {
        var original = source(); var modules = original.getDimensions().getFirst().getModules();
        modules.getFirst().setSubstitutesModuleCodes(List.of("HISTORICAL_NOTE", modules.getLast().getCode()));
        var parsed = excel.parseExcelWorkbook(new ByteArrayInputStream(edited(original, this::clearCodes)));
        assertTrue(parsed.isSuccess(), parsed.getErrorDetails());
        var result = parsed.getMaturityModel().getDimensions().getFirst().getModules();
        assertEquals(List.of("HISTORICAL_NOTE", result.getLast().getCode()), result.getFirst().getSubstitutesModuleCodes());
    }

    @Test void versionIdentitySurvivesCodeAndParentChangesButForeignDuplicateAndWrongTypeKeysFail() throws Exception {
        var original = source(); var version = mapper.convertValue(original, MaturityModelDTO.class);
        var moved = version.getDimensions().getFirst().getModules().remove(0);
        version.getDimensions().getLast().getModules().add(moved); moved.setCode("RENAMED");
        assertDoesNotThrow(() -> ElementIdentities.version(version, original, true));
        moved.setElementKey(UUID.randomUUID().toString());
        assertThrows(IllegalOperationException.class, () -> ElementIdentities.version(version, original, true));
        moved.setElementKey(original.getDimensions().getFirst().getElementKey());
        assertThrows(IllegalOperationException.class, () -> ElementIdentities.version(version, original, true));
        var duplicate = mapper.convertValue(original, MaturityModelDTO.class);
        duplicate.getDimensions().getLast().setElementKey(duplicate.getDimensions().getFirst().getElementKey());
        assertThrows(IllegalOperationException.class, () -> ElementIdentities.version(duplicate, original, true));
    }

    @Test void newModelAlwaysGetsNewIdentitiesAndNewVersionElementsGetFreshKeys() throws Exception {
        var original = source(); var copy = mapper.convertValue(original, MaturityModelDTO.class);
        ElementIdentities.newModel(copy);
        assertNotEquals(original.getDimensions().getFirst().getElementKey(), copy.getDimensions().getFirst().getElementKey());
        var version = mapper.convertValue(original, MaturityModelDTO.class);
        var added = new DimensionDTO(); added.setModules(List.of()); version.getDimensions().add(added);
        ElementIdentities.version(version, original, true);
        assertNotNull(added.getElementKey()); assertEquals(original.getDimensions().getFirst().getElementKey(), version.getDimensions().getFirst().getElementKey());
    }

    @Test void malformedAndDuplicateWorkbookIdentitiesHaveExactLocations() throws Exception {
        var original = source();
        for (String value : List.of("not-a-uuid", original.getDimensions().getFirst().getElementKey())) {
            byte[] bytes = edited(original, book -> { Sheet questions = book.getSheet("Questions"); questions.getRow(1).getCell(column(questions, "elementKey")).setCellValue(value); });
            var parsed = excel.parseExcelWorkbook(new ByteArrayInputStream(bytes));
            assertFalse(parsed.isSuccess()); assertTrue(parsed.getIssues().stream().anyMatch(i -> i.code().equals("INVALID_ELEMENT_IDENTITY") && i.sheet().equals("Questions") && i.row() == 2));
        }
    }

    @Test void invalidAndDuplicatePublicCodeOverridesAbortBeforeReferencesBecomeAmbiguous() throws Exception {
        for (String value : List.of("not a public code", "Q1_APD")) {
            byte[] bytes = edited(source(), book -> {
                Sheet sheet = book.getSheet("Questions"); sheet.getRow(2).getCell(column(sheet, "publicCode")).setCellValue(value);
            });
            var parsed = excel.parseExcelWorkbook(new ByteArrayInputStream(bytes)); assertFalse(parsed.isSuccess());
            assertTrue(parsed.getIssues().stream().anyMatch(i -> i.field().equals("publicCode") && i.row() == 3));
        }
    }

    @Test void parseEndpointValidatesSourceOwnershipAndNewModelImportDiscardsExportedIdentities() throws Exception {
        var original = source();
        var models = org.mockito.Mockito.spy(new MaturityModelService());
        org.springframework.test.util.ReflectionTestUtils.setField(models, "accountIdentities", org.mockito.Mockito.mock(com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock.class));
        org.mockito.Mockito.doReturn(original).when(models).getMaturityModelById(9L);
        var controller = new com.master_thesis.maturity_assessment.maturity_models.controllers.MaturityModelController(models, excel);
        var file = new org.springframework.mock.web.MockMultipartFile("file", "export.xlsx", "", excel.exportMaturityModelToXlsx(original));
        var version = controller.parseEditorUpload(file, 1L, 9L);
        assertEquals(200, version.getStatusCode().value());
        assertEquals(original.getDimensions().getFirst().getElementKey(), version.getBody().getDocument().getDimensions().getFirst().getElementKey());
        var creation = controller.parseEditorUpload(file, 1L);
        assertEquals(200, creation.getStatusCode().value()); assertNull(creation.getBody().getDocument().getDimensions().getFirst().getElementKey());
        var foreign = source();
        var foreignFile = new org.springframework.mock.web.MockMultipartFile("file", "foreign.xlsx", "", excel.exportMaturityModelToXlsx(foreign));
        var failure = controller.parseEditorUpload(foreignFile, 1L, 9L);
        assertEquals(400, failure.getStatusCode().value()); assertNull(failure.getBody().getDocument());
        var issue = failure.getBody().getIssues().getFirst();
        assertEquals("Dimensions", issue.sheet()); assertEquals("elementKey", issue.field()); assertEquals(2, issue.row());
        assertEquals(foreign.getDimensions().getFirst().getElementKey(), issue.value());
    }

    @Test void oldWorkbookHeadersStillParseWithTheirOriginalCodeSemantics() throws Exception {
        var original = source(); byte[] bytes = edited(original, book -> {
            for (String name : List.of("Dimensions", "Modules", "Practices", "Questions")) {
                Sheet sheet = book.getSheet(name);
                for (Cell header : sheet.getRow(0)) {
                    String value = header.getStringCellValue();
                    if (Set.of("publicCode", "elementKey").contains(value)) { for (Row row : sheet) if (row.getCell(header.getColumnIndex()) != null) row.getCell(header.getColumnIndex()).setBlank(); }
                    else header.setCellValue(switch (value) { case "dimensionKey" -> "dimensionId"; case "moduleKey" -> "moduleCode"; case "practiceKey" -> "practiceCode"; case "questionKey" -> "questionCode"; case "dependsOnQuestionKey" -> "dependsOnQuestionCode"; default -> value; });
                }
            }
        });
        var parsed = excel.parseExcelWorkbook(new ByteArrayInputStream(bytes)); assertTrue(parsed.isSuccess(), parsed.getErrorDetails());
        assertFalse(parsed.getMaturityModel().getStableIdentityMatching());
        assertEquals(original.getDimensions().getFirst().getId(), parsed.getMaturityModel().getDimensions().getFirst().getId());
    }
}
