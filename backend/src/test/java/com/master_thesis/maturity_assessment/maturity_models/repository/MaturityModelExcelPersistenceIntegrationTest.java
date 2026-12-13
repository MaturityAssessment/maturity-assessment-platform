package com.master_thesis.maturity_assessment.maturity_models.repository;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.maturity_models.models.*;
import com.master_thesis.maturity_assessment.maturity_models.services.MaturityModelExcelService;
import com.master_thesis.maturity_assessment.maturity_models.services.MaturityModelService;
import jakarta.persistence.EntityManager;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/** Runs only when explicitly enabled against an existing disposable PostgreSQL schema. */
@DataJpaTest(showSql = false)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.jpa.hibernate.ddl-auto=validate",
        "spring.flyway.enabled=false"
})
@EnabledIfEnvironmentVariable(named = "MODEL_EXCEL_INTEGRATION_TEST", matches = "true")
@Import({MaturityModelService.class, MaturityModelExcelService.class, com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock.class,
        MaturityModelExcelPersistenceIntegrationTest.JsonConfiguration.class})
class MaturityModelExcelPersistenceIntegrationTest {
    @TestConfiguration
    static class JsonConfiguration {
        @Bean ObjectMapper objectMapper() { return new ObjectMapper(); }
    }

    @Autowired private MaturityModelService models;
    @Autowired private MaturityModelExcelService excel;
    @Autowired private DomainRepository domains;
    @Autowired private EntityManager entityManager;

    @Test
    void workbookCodeRenamesPreserveIdentityAcrossPersistedVersionsAndCreationClonesGetNewIdentity() throws Exception {
        var imported = excel.parseExcelWorkbook(Files.newInputStream(Path.of("../frontend/public/templates/maturity-model-template.xlsx")));
        Domain domain = new Domain(); domain.setName("Identity integration " + UUID.randomUUID()); domain.setIconKey("layers"); domain.setColorKey("blue");
        domain = domains.saveAndFlush(domain); imported.getMaturityModel().setDomainId(domain.getId());
        var original = models.createFromEditor(models.prepareEditorDocument(imported.getMaturityModel()));
        byte[] edited;
        try (Workbook workbook = WorkbookFactory.create(new ByteArrayInputStream(excel.exportMaturityModelToXlsx(original)));
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            for (String name : List.of("Dimensions", "Modules", "Practices", "Questions")) {
                var sheet = workbook.getSheet(name); int column = -1;
                for (var header : sheet.getRow(0)) if (header.getStringCellValue().equals("publicCode")) column = header.getColumnIndex();
                for (var row : sheet) if (row.getRowNum() > 0) row.getCell(column).setCellValue("RENAMED_" + row.getRowNum());
            }
            workbook.write(out); edited = out.toByteArray();
        }
        var file = new org.springframework.mock.web.MockMultipartFile("file", "model.xlsx", "", edited);
        var controller = new com.master_thesis.maturity_assessment.maturity_models.controllers.MaturityModelController(models, excel);
        var response = controller.parseEditorUpload(file, domain.getId(), original.getId());
        assertEquals(200, response.getStatusCode().value(), response.getBody().getErrorDetails());
        var version = models.createVersionFromEditor(original.getId(), response.getBody().getDocument());
        entityManager.flush(); entityManager.clear();
        var saved = models.getMaturityModelById(version.getId());
        var beforeD = original.getDimensions().getFirst(); var afterD = saved.getDimensions().getFirst();
        assertEquals(beforeD.getElementKey(), afterD.getElementKey()); assertEquals("RENAMED_1", afterD.getId());
        var beforeM = beforeD.getModules().getFirst(); var afterM = afterD.getModules().getFirst();
        assertEquals(beforeM.getElementKey(), afterM.getElementKey()); assertNotEquals(beforeM.getId(), afterM.getId());
        var beforeP = beforeM.getPractices().getFirst(); var afterP = afterM.getPractices().getFirst();
        assertEquals(beforeP.getElementKey(), afterP.getElementKey()); assertNotEquals(beforeP.getId(), afterP.getId());
        var beforeQ = beforeP.getQuestions().getFirst(); var afterQ = afterP.getQuestions().getFirst();
        assertEquals(beforeQ.getElementKey(), afterQ.getElementKey()); assertNotEquals(beforeQ.getId(), afterQ.getId());
        assertEquals("RENAMED_1", afterP.getQuestions().getLast().getDependsOnQuestionCode());
        assertEquals(beforeD.getId(), models.getMaturityModelById(original.getId()).getDimensions().getFirst().getId());
        var cloned = models.createFromEditor(response.getBody().getDocument());
        assertNotEquals(afterD.getElementKey(), cloned.getDimensions().getFirst().getElementKey());
    }

    @Test
    void persistedModel_canBeExportedEditedAndImportedAsANewVersion() throws Exception {
        var parsed = excel.parseExcelWorkbook(Files.newInputStream(Path.of("../frontend/public/templates/maturity-model-template.xlsx")));
        assertTrue(parsed.isSuccess(), parsed.getErrorDetails());
        Domain domain = new Domain();
        domain.setName("Excel integration " + UUID.randomUUID());
        domain.setIconKey("layers");
        domain.setColorKey("blue");
        domain = domains.saveAndFlush(domain);
        parsed.getMaturityModel().setDomainId(domain.getId());
        var editor = models.prepareEditorDocument(parsed.getMaturityModel());
        var dimension = editor.getDimensions().getFirst();
        dimension.setWeight(2.5);
        dimension.setAggregationRule(AggregationRule.MINIMUM);
        dimension.setMinimumCoverage(80.0);
        dimension.setMinimumIncludedCount(65.5);
        var module = dimension.getModules().getFirst();
        module.setWeight(3.5);
        module.setMinimumCoverage(80.0);
        module.setMinimumIncludedCount(65.5);
        var practice = module.getPractices().getFirst();
        practice.setRequiresEvidence(true);
        practice.setEvidenceRequirements(List.of(new EvidenceRequirement("report", "Monthly incident report",
                "Use reporting-period end", true, EvidenceRequirement.Format.FILE_OR_URL, EvidenceRequirement.Frequency.monthly, 45)));
        practice.setWeight(4.5);
        practice.setMinimumCoverage(80.0);
        practice.setMinimumIncludedCount(65.5);
        practice.getQuestions().getFirst().setType("likert");
        practice.getQuestions().getFirst().setScalePointCount(5);
        var dependent = practice.getQuestions().get(1);
        dependent.setDependsOnQuestionCode(practice.getQuestions().getFirst().getCode());
        var condition = new com.master_thesis.maturity_assessment.maturity_models.dto.DependencyCondition();
        condition.setType("likert"); condition.setPoints(List.of(3, 4, 5));
        dependent.setDependencyCondition(condition);

        String firstQuestion = dimension.getCode() + "." + module.getCode() + "." + practice.getCode() + "." + practice.getQuestions().getFirst().getCode();
        String secondQuestion = dimension.getCode() + "." + module.getCode() + "." + practice.getCode() + "." + practice.getQuestions().getLast().getCode();
        var conditional = new ObjectMapper().readValue("""
                {"version":1,"effect":"flagForReview","when":{"kind":"and","conditions":[
                  {"kind":"children","quantifier":"any","selection":{"codes":["%s"]},"where":{"kind":"and","conditions":[
                    {"kind":"comparison","field":"score","operator":"<","right":{"kind":"field","code":"%s","field":"score"}}
                  ]}}
                ]}}
                """.formatted(firstQuestion, secondQuestion), ConditionalGatingRule.class);
        practice.setConditionalGatingRules(List.of(conditional));

        var original = models.createFromEditor(editor);
        entityManager.flush();
        entityManager.clear();
        var originalReloaded = models.getMaturityModelById(original.getId());
        assertEquals(List.of(3, 4, 5), originalReloaded.getDimensions().getFirst().getModules().getFirst()
                .getPractices().getFirst().getQuestions().get(1).getDependencyCondition().getPoints());
        byte[] exported = excel.exportMaturityModelToXlsx(models.getMaturityModelById(original.getId()));
        byte[] edited;
        try (Workbook workbook = WorkbookFactory.create(new ByteArrayInputStream(exported));
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            workbook.getSheet("Model").getRow(1).getCell(0).setCellValue("Edited workbook version");
            workbook.getSheet("Questions").getRow(1).getCell(6).setCellValue("Edited question from Excel");
            workbook.write(out);
            edited = out.toByteArray();
        }
        var imported = excel.parseExcelWorkbook(new ByteArrayInputStream(edited));
        assertTrue(imported.isSuccess(), imported.getErrorDetails());
        imported.getMaturityModel().setDomainId(domain.getId());
        var version = models.createVersionFromEditor(original.getId(), models.prepareEditorDocument(imported.getMaturityModel()));
        entityManager.flush();
        entityManager.clear();

        var reloaded = models.getMaturityModelById(version.getId());
        assertEquals(2, reloaded.getVersion());
        assertEquals(original.getId(), reloaded.getBaseModelId());
        assertFalse(reloaded.getIsActive());
        // Version edits preserve lineage settings; names change through model settings.
        assertEquals(editor.getName(), reloaded.getName());
        assertEquals(editor.getName(), models.getMaturityModelById(original.getId()).getName());
        var savedDimension = reloaded.getDimensions().getFirst();
        assertEquals(2.5, savedDimension.getWeight());
        assertEquals(AggregationRule.MINIMUM, savedDimension.getAggregationRule());
        assertEquals(dimension.getMinimumCoverage(), savedDimension.getMinimumCoverage());
        var savedModule = savedDimension.getModules().getFirst();
        assertEquals(3.5, savedModule.getWeight());
        assertEquals(module.getMinimumCoverage(), savedModule.getMinimumCoverage());
        var savedPractice = savedModule.getPractices().getFirst();
        assertEquals(4.5, savedPractice.getWeight());
        assertTrue(savedPractice.getRequiresEvidence());
        assertEquals(practice.getEvidenceRequirements(), savedPractice.getEvidenceRequirements());
        assertEquals(practice.getMinimumCoverage(), savedPractice.getMinimumCoverage());
        assertEquals(List.of(conditional), savedPractice.getConditionalGatingRules());
        assertEquals("Edited question from Excel", savedPractice.getQuestions().getFirst().getText());
        assertEquals(condition, savedPractice.getQuestions().get(1).getDependencyCondition());
        assertEquals(savedPractice.getQuestions().getFirst().getCode(), savedPractice.getQuestions().getLast().getDependsOnQuestionCode());
        var quality = reloaded.getDimensions().getLast().getModules().getLast().getPractices().getFirst().getQuestions();
        assertFalse(quality.get(1).getRangeHighValueIsMaximum());
        assertEquals(50, quality.get(1).getRangeMax());
        assertEquals(100, quality.get(2).getRangeMax());
        assertEquals(List.of(2.0, 3.0), quality.getLast().getChoices().stream().map(choice -> choice.getRawValue()).toList());
    }


}
