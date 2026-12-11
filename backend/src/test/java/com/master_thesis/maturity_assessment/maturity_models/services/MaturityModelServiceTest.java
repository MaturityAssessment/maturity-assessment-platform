package com.master_thesis.maturity_assessment.maturity_models.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.config.IllegalOperationException;
import com.master_thesis.maturity_assessment.maturity_models.dto.DimensionDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.MaturityLevelDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.MaturityModelDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.MaturityModelEditorDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.MappingRuleDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.ModuleDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.PracticeDTO;
import com.master_thesis.maturity_assessment.maturity_models.dto.QuestionDTO;
import com.master_thesis.maturity_assessment.maturity_models.models.Dimension;
import com.master_thesis.maturity_assessment.maturity_models.models.Domain;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityLevel;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.models.EvidenceRequirement;
import com.master_thesis.maturity_assessment.maturity_models.models.Question;
import com.master_thesis.maturity_assessment.maturity_models.models.AggregationRule;
import com.master_thesis.maturity_assessment.maturity_models.repository.DomainRepository;
import com.master_thesis.maturity_assessment.maturity_models.repository.MaturityModelRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import java.time.LocalDateTime;
import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class MaturityModelServiceTest {

    private MaturityModelRepository maturityModelRepository;
    private AssessmentRepository assessmentRepository;
    private DomainRepository domainRepository;
    private MaturityModelService service;

    @BeforeEach
    void setUp() {
        maturityModelRepository = mock(MaturityModelRepository.class);
        assessmentRepository = mock(AssessmentRepository.class);
        domainRepository = mock(DomainRepository.class);
        service = new MaturityModelService();
        org.springframework.test.util.ReflectionTestUtils.setField(service, "accountIdentities", org.mockito.Mockito.mock(com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock.class));
        ReflectionTestUtils.setField(service, "maturityModelRepository", maturityModelRepository);
        ReflectionTestUtils.setField(service, "assessmentRepository", assessmentRepository);
        ReflectionTestUtils.setField(service, "domainRepository", domainRepository);
        ReflectionTestUtils.setField(service, "objectMapper", new ObjectMapper());
    }

    @Test
    void notApplicableConfigurationRoundTripsThroughEditorAndNewVersions() {
        var domain = domain();
        var dto = updateDto(domain.getId(), null);
        var question = dto.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions().getFirst();
        question.setAllowNotApplicable(true);
        question.setNotApplicableScore(0.65);
        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        var saved = new ArrayList<MaturityModel>();
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0); assignGeneratedIds(model); saved.add(model); return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var original = service.createMaturityModel(dto);
        var source = saved.getFirst();
        when(maturityModelRepository.findById(source.getId())).thenReturn(Optional.of(source));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(source.getId())).thenReturn(List.of(source));
        var editor = service.prepareEditorDocument(original);
        var editorQuestion = editor.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions().getFirst();
        assertTrue(editorQuestion.getAllowNotApplicable());
        assertEquals(0.65, editorQuestion.getNotApplicableScore());
        var version = service.createVersionFromEditor(source.getId(), editor);
        var copied = version.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions().getFirst();
        assertTrue(copied.getAllowNotApplicable());
        assertEquals(0.65, copied.getNotApplicableScore());
    }

    @Test
    void enabledNotApplicableRequiresFiniteNormalizedScore() {
        var dto = updateDto(domain().getId(), null);
        var question = dto.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions().getFirst();
        question.setAllowNotApplicable(true);
        for (Double score : new Double[] {null, Double.NaN, Double.POSITIVE_INFINITY, -0.1, 1.1}) {
            question.setNotApplicableScore(score);
            var exception = assertThrows(IllegalOperationException.class, () -> service.createMaturityModel(dto));
            assertEquals("INVALID_NOT_APPLICABLE_SCORE", exception.getErrorCode());
        }
    }

    @Test
    void evidenceRequirementsAreValidatedAndCopiedIntoNewVersions() {
        var domain = domain();
        var dto = updateDto(domain.getId(), null);
        var practice = dto.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        var report = new EvidenceRequirement("report", " Monthly incident report ", " Use period end ", true, EvidenceRequirement.Format.FILE_OR_URL);
        report.setFrequency(EvidenceRequirement.Frequency.monthly);
        report.setMaxAgeDays(45);
        practice.setEvidenceRequirements(new ArrayList<>(List.of(report)));
        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        List<MaturityModel> saved = new ArrayList<>();
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0); assignGeneratedIds(model); saved.add(model); return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var original = service.createMaturityModel(dto);
        var source = saved.getFirst();
        when(maturityModelRepository.findById(source.getId())).thenReturn(Optional.of(source));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(source.getId())).thenReturn(List.of(source));
        var editor = service.prepareEditorDocument(original);
        var requirement = editor.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getEvidenceRequirements().getFirst();
        assertEquals("Monthly incident report", requirement.getName());
        assertEquals(EvidenceRequirement.Frequency.monthly, requirement.getFrequency());
        assertEquals(45, requirement.effectiveMaxAgeDays());
        requirement.setName("Revised report");
        var version = service.createVersionFromEditor(source.getId(), editor);
        assertEquals("Revised report", version.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getEvidenceRequirements().getFirst().getName());
        assertEquals("Monthly incident report", source.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getEvidenceRequirements().getFirst().getName());
        var editorPractice = editor.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        editorPractice.setEvidenceRequirements(List.of(requirement, requirement.copy()));
        assertThrows(IllegalOperationException.class, () -> service.createFromEditor(editor));
        editorPractice.setEvidenceRequirements(List.of(new EvidenceRequirement("blank", " ", "", true, EvidenceRequirement.Format.ANY)));
        assertThrows(IllegalOperationException.class, () -> service.createFromEditor(editor));
    }

    @Test
    void updateMaturityModelSettings_updatesEveryVersionFromAnyVersionId() {
        MaturityModel first = existingModel(10L, 10L, 1, domain());
        MaturityModel second = existingModel(20L, 10L, 2, domain());
        first.setIsActive(true);
        when(maturityModelRepository.findById(20L)).thenReturn(Optional.of(second));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(10L))
                .thenReturn(List.of(first, second));

        Domain newDomain = domain();
        newDomain.setId(7L);
        newDomain.setName("New category");
        when(domainRepository.findById(7L)).thenReturn(Optional.of(newDomain));
        var response = service.updateMaturityModelSettings(20L, "  Renamed model  ", "  Shared description  ", 7L);

        assertEquals(List.of("Renamed model", "Renamed model"),
                response.stream().map(item -> item.getName()).toList());
        assertEquals(List.of(10L, 20L), response.stream().map(item -> item.getId()).toList());
        assertEquals(List.of("Shared description", "Shared description"),
                response.stream().map(item -> item.getDescription()).toList());
        assertEquals(List.of(7L, 7L), response.stream().map(item -> item.getDomainId()).toList());
        assertEquals(List.of("New category", "New category"), response.stream().map(item -> item.getDomainName()).toList());
        assertEquals(1, first.getVersion());
        assertEquals(2, second.getVersion());
        assertTrue(first.getIsActive());
        assertFalse(second.getIsActive());
        verify(maturityModelRepository).saveAll(List.of(first, second));
        verify(maturityModelRepository, never()).saveAndFlush(any());
    }

    @Test
    void updateMaturityModelSettings_supportsLegacyRootWithoutBaseModelId() {
        MaturityModel root = existingModel(10L, null, 1, domain());
        when(maturityModelRepository.findById(10L)).thenReturn(Optional.of(root));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(10L)).thenReturn(List.of(root));

        when(domainRepository.findById(domain().getId())).thenReturn(Optional.of(domain()));
        assertEquals("Renamed", service.updateMaturityModelSettings(10L, "Renamed", "Description", domain().getId()).get(0).getName());
        verify(maturityModelRepository).saveAll(List.of(root));
    }

    @Test
    void updateMaturityModelSettings_rejectsMissingBlankAndOversizedNames() {
        for (String name : new String[] { null, "", "   ", "x".repeat(151) }) {
            assertThrows(IllegalOperationException.class, () -> service.updateMaturityModelSettings(10L, name, "Description", 1L));
        }
        verify(maturityModelRepository, never()).saveAll(any());
    }

    @Test
    void updateMaturityModelSettings_rejectsMissingBlankAndOversizedDescriptions() {
        for (String description : new String[] { null, "", "   ", "x".repeat(2001) }) {
            assertThrows(IllegalOperationException.class,
                    () -> service.updateMaturityModelSettings(10L, "Name", description, 1L));
        }
        verify(maturityModelRepository, never()).saveAll(any());
    }

    @Test
    void updateMaturityModelSettings_rejectsMissingAndUnknownDomainsWithoutChangingModel() {
        assertThrows(IllegalOperationException.class,
                () -> service.updateMaturityModelSettings(10L, "Name", "Description", null));
        when(domainRepository.findById(999L)).thenReturn(Optional.empty());
        assertThrows(IllegalOperationException.class,
                () -> service.updateMaturityModelSettings(10L, "Name", "Description", 999L));
        verify(maturityModelRepository, never()).saveAll(any());
    }

    @Test
    void updateMaturityModelSettings_rejectsUnknownModel() {
        when(maturityModelRepository.findById(999L)).thenReturn(Optional.empty());
        when(domainRepository.findById(1L)).thenReturn(Optional.of(domain()));
        var error = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> service.updateMaturityModelSettings(999L, "New name", "Description", 1L));
        assertEquals(404, error.getStatusCode().value());
        verify(maturityModelRepository, never()).saveAll(any());
    }

    @Test
    void getActiveMaturityModels_returnsEveryActiveModelInTheRequestedDomain() {
        Domain domain = domain();
        MaturityModel first = existingModel(10L, 10L, 1, domain);
        MaturityModel second = existingModel(20L, 20L, 1, domain);
        first.setName("First model");
        first.setIsActive(true);
        second.setName("Second model");
        second.setIsActive(true);
        when(maturityModelRepository.findByDomainIdAndIsActiveTrue(domain.getId()))
                .thenReturn(List.of(first, second));

        List<MaturityModelDTO> response = service.getActiveMaturityModels(domain.getId());

        assertEquals(2, response.size());
        assertEquals(List.of(10L, 20L), response.stream().map(MaturityModelDTO::getId).toList());
        verify(maturityModelRepository, never()).findByIsActiveTrue();
    }

    @Test
    void getActiveMaturityModels_withoutDomainReturnsEveryActiveModel() {
        Domain domain = domain();
        MaturityModel first = existingModel(10L, 10L, 1, domain);
        MaturityModel second = existingModel(20L, 20L, 1, domain);
        first.setIsActive(true);
        second.setIsActive(true);
        when(maturityModelRepository.findByIsActiveTrue()).thenReturn(List.of(first, second));

        List<MaturityModelDTO> response = service.getActiveMaturityModels(null);

        assertEquals(2, response.size());
        verify(maturityModelRepository, never()).findByDomainIdAndIsActiveTrue(any());
    }

    @Test
    void getActiveMaturityModels_returnsEmptyListWhenNoModelsAreActive() {
        when(maturityModelRepository.findByDomainIdAndIsActiveTrue(7L)).thenReturn(List.of());

        List<MaturityModelDTO> response = service.getActiveMaturityModels(7L);

        assertTrue(response.isEmpty());
    }

    @Test
    void activateMaturityModel_deactivatesOnlyTheOldVersionInTheSameLineage() {
        Domain domain = domain();
        MaturityModel firstLineageV1 = existingModel(10L, 10L, 1, domain);
        MaturityModel firstLineageV2 = existingModel(20L, 10L, 2, domain);
        MaturityModel secondLineage = existingModel(30L, 30L, 1, domain);
        firstLineageV1.setIsActive(true);
        secondLineage.setIsActive(true);

        when(maturityModelRepository.findById(firstLineageV2.getId()))
                .thenReturn(Optional.of(firstLineageV2));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(10L))
                .thenReturn(List.of(firstLineageV1, firstLineageV2));
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        MaturityModelDTO response = service.activateMaturityModel(firstLineageV2.getId());

        assertFalse(firstLineageV1.getIsActive());
        assertTrue(firstLineageV2.getIsActive());
        assertTrue(secondLineage.getIsActive());
        assertTrue(response.getIsActive());
        verify(maturityModelRepository, never()).findByDomainId(domain.getId());

        InOrder persistenceOrder = inOrder(maturityModelRepository);
        persistenceOrder.verify(maturityModelRepository).saveAllAndFlush(any());
        persistenceOrder.verify(maturityModelRepository).saveAndFlush(firstLineageV2);
    }

    @Test
    void updateMaturityModel_alwaysCreatesInactiveNextVersionForUnusedModel() {
        Domain domain = domain();
        MaturityModel existing = existingModel(10L, 10L, 1, domain);
        MaturityModelDTO update = updateDto(domain.getId(), null);

        when(maturityModelRepository.findById(10L)).thenReturn(Optional.of(existing));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(10L)).thenReturn(List.of(existing));
        when(assessmentRepository.findByMaturityModelId(10L)).thenReturn(List.of());
        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0);
            assignGeneratedIds(model);
            return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));

        existing.setName("Renamed while editor was open");
        existing.setDescription("Updated shared description");
        update.setName("Stale or edited name");
        update.setDescription("Stale description");
        update.setDomainId(999L);
        MaturityModelDTO response = service.updateMaturityModel(10L, update);

        assertEquals("Renamed while editor was open", response.getName());
        assertEquals("Renamed while editor was open", existing.getName());
        assertEquals("Updated shared description", response.getDescription());
        assertEquals(domain.getId(), response.getDomainId());
        assertEquals("VERSIONED", response.getUpdateMode());
        assertEquals(2, response.getVersion());
        assertEquals(10L, response.getBaseModelId());
        assertFalse(response.getIsActive());
        assertNotEquals(10L, response.getId());
        verify(maturityModelRepository, never()).delete(any());
    }

    @Test
    void updateMaturityModel_remapsCopiedQuestionDependenciesToNewQuestionIds() {
        Domain domain = domain();
        MaturityModel existing = existingModel(10L, 10L, 1, domain);
        MaturityModelDTO update = updateDto(domain.getId(), 101L);

        when(maturityModelRepository.findById(10L)).thenReturn(Optional.of(existing));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(10L)).thenReturn(List.of(existing));
        when(assessmentRepository.findByMaturityModelId(10L)).thenReturn(List.of(new Assessment()));
        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0);
            assignGeneratedIds(model);
            return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));

        MaturityModelDTO response = service.updateMaturityModel(10L, update);

        List<QuestionDTO> questions = response.getDimensions().get(0).getModules().get(0).getPractices().get(0).getQuestions();
        Long newParentId = questions.get(0).getId();
        Long newDependentParentId = questions.get(1).getDependsOnQuestionId();

        assertNotEquals(101L, newParentId);
        assertEquals(newParentId, newDependentParentId);
        assertEquals("VERSIONED", response.getUpdateMode());
        assertEquals(1, response.getAssessmentUsageCount());
    }

    @Test
    void createFromEditor_usesPublicCodesAndPopulatesLegacyDependencyId() {
        Domain domain = domain();
        MaturityModelEditorDTO editor = new MaturityModelEditorDTO();
        editor.setName("Editor model");
        editor.setDescription("Description");
        editor.setChangelogMarkdown("## Added\n\n- A documented change");
        editor.setAutoEvaluated(true);
        editor.setDomainId(domain.getId());
        editor.setAggregationRule(AggregationRule.SUM);

        MaturityLevelDTO level1 = new MaturityLevelDTO();
        level1.setNumber(1);
        level1.setName("Low");
        MaturityLevelDTO level2 = new MaturityLevelDTO();
        level2.setNumber(2);
        level2.setName("High");
        editor.setLevels(List.of(level1, level2));

        var parent = new MaturityModelEditorDTO.EditorQuestionDTO();
        parent.setCode("Q1_PARENT");
        parent.setText("Parent?");
        parent.setType("boolean");
        parent.setWeight(0.0);
        parent.setRequired(false);
        parent.setBooleanCorrectAnswer(false);
        var child = new MaturityModelEditorDTO.EditorQuestionDTO();
        child.setCode("Q2_CHILD");
        child.setText("Child?");
        child.setType("likert");
        child.setWeight(1.0);
        child.setDependsOnQuestionCode("Q1_PARENT");
        child.setScalePointCount(7);
        child.setScaleMinLabel("Never");
        child.setScaleMaxLabel("Always");
        child.setScaleHighPointIsMaximum(false);
        var practice = new MaturityModelEditorDTO.EditorPracticeDTO();
        practice.setRequiresEvidence(true);
        practice.setEvidenceRequirements(List.of(new EvidenceRequirement("report", "Monthly report", "Use period end", true, EvidenceRequirement.Format.FILE_OR_URL)));
        practice.setCode("P1_TEST");
        practice.setName("Practice");
        practice.setWeight(1.0);
        practice.setAggregationRule(AggregationRule.MINIMUM);
        practice.setMinimumCoverage(80.0);
        practice.setMinimumIncludedCount(65.5);
        practice.setQuestions(List.of(parent, child));
        var module = new MaturityModelEditorDTO.EditorModuleDTO();
        module.setCode("M1_TEST");
        module.setName("Module");
        module.setWeight(1.0);
        module.setAggregationRule(AggregationRule.MAXIMUM);
        module.setMinimumCoverage(80.0);
        module.setMinimumIncludedCount(65.5);
        module.setPractices(List.of(practice));
        var dimension = new MaturityModelEditorDTO.EditorDimensionDTO();
        dimension.setCode("D1_TEST");
        dimension.setName("Dimension");
        dimension.setDescription("Dimension description");
        dimension.setWeight(2.5);
        dimension.setAggregationRule(AggregationRule.MEDIAN);
        dimension.setMinimumCoverage(80.0);
        dimension.setMinimumIncludedCount(65.5);
        MappingRuleDTO mappingLevel1 = new MappingRuleDTO();
        mappingLevel1.setLevelNumber(1);
        mappingLevel1.setMinimumScore(0.0);
        MappingRuleDTO mappingLevel2 = new MappingRuleDTO();
        mappingLevel2.setLevelNumber(2);
        mappingLevel2.setMinimumScore(0.7);
        dimension.setMappingRules(List.of(mappingLevel1, mappingLevel2));
        dimension.setModules(List.of(module));
        editor.setDimensions(List.of(dimension));

        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0);
            assignGeneratedIds(model);
            return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));

        User creator = new User();
        creator.setId(42L);
        creator.setName("Model Curator");
        creator.setEmail("curator@example.com");
        creator.setRole(com.master_thesis.maturity_assessment.auth.models.UserRole.CURATOR);
        creator.setOrganizationAccess(com.master_thesis.maturity_assessment.organizations.OrganizationAccess.ACTIVE);
        var organization=new com.master_thesis.maturity_assessment.organizations.Organization();organization.setId(1L);organization.setName("Author organization");creator.setOrganization(organization);
        var currentAccounts=org.mockito.Mockito.mock(jakarta.persistence.EntityManager.class);
        org.mockito.Mockito.when(currentAccounts.find(User.class,42L,jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)).thenReturn(creator);
        ReflectionTestUtils.setField(service,"accountEntities",currentAccounts);

        MaturityModelDTO response = service.createFromEditor(editor, creator);
        assertEquals(practice.getEvidenceRequirements(), response.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getEvidenceRequirements());
        assertEquals(practice.getEvidenceRequirements(), service.prepareEditorDocument(response).getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getEvidenceRequirements());
        assertTrue(response.getDimensions().getFirst().getModules().getFirst()
                .getPractices().getFirst().getRequiresEvidence());
        assertTrue(service.prepareEditorDocument(response).getDimensions().getFirst().getModules().getFirst()
                .getPractices().getFirst().getRequiresEvidence());
        List<QuestionDTO> questions = response.getDimensions().get(0).getModules().get(0)
                .getPractices().get(0).getQuestions();

        assertEquals("Q1_PARENT", questions.get(0).getCode());
        assertEquals(0.0, questions.get(0).getWeight());
        assertFalse(questions.get(0).getBooleanCorrectAnswer());
        assertEquals("Q1_PARENT", questions.get(1).getDependsOnQuestionCode());
        assertEquals(7, questions.get(1).getScalePointCount());
        assertEquals("Never", questions.get(1).getScaleMinLabel());
        assertEquals("Always", questions.get(1).getScaleMaxLabel());
        assertFalse(questions.get(1).getScaleHighPointIsMaximum());
        assertEquals(questions.get(0).getId(), questions.get(1).getDependsOnQuestionId());
        assertEquals("## Added\n\n- A documented change", response.getChangelogMarkdown());
        assertEquals(42L, response.getCreatorId());
        assertEquals("Model Curator", response.getCreatorName());
        assertEquals(AggregationRule.SUM, response.getAggregationRule());
        DimensionDTO savedDimension = response.getDimensions().get(0);
        assertEquals(AggregationRule.MEDIAN, savedDimension.getAggregationRule());
        assertEquals(List.of(0.0, 0.7), savedDimension.getMappingRules().stream()
                .map(rule -> rule.getMinimumScore())
                .toList());
        assertEquals(AggregationRule.MAXIMUM, savedDimension.getModules().get(0).getAggregationRule());
        assertEquals(
                AggregationRule.MINIMUM,
                savedDimension.getModules().get(0).getPractices().get(0).getAggregationRule()
        );
        assertEquals(2.5, savedDimension.getWeight());
        assertEquals(80.0, savedDimension.getMinimumCoverage());
        assertEquals(80.0, savedDimension.getModules().getFirst()
                .getMinimumCoverage());
        assertEquals(80.0, savedDimension.getModules().getFirst().getPractices().getFirst()
                .getMinimumCoverage());
    }



    @Test
    void prepareEditorDocument_startsTheNewVersionWithAnEmptyChangelog() {
        MaturityModelDTO source = updateDto(domain().getId(), null);
        source.setChangelogMarkdown("## Version 1\n\nExisting release notes");

        MaturityModelEditorDTO editor = service.prepareEditorDocument(source);

        assertEquals("", editor.getChangelogMarkdown());
    }

    @Test
    void createMaturityModel_allowsSiblingCodesToRepeatInDifferentBranches() {
        Domain domain = domain();
        MaturityModelDTO dto = updateDto(domain.getId(), null);
        DimensionDTO dimension = dto.getDimensions().get(0);
        dimension.setDescription(null);

        ModuleDTO firstModule = dimension.getModules().get(0);
        firstModule.setCode("M1_FIRST");
        PracticeDTO firstPractice = firstModule.getPractices().get(0);
        firstPractice.setCode("P1_SHARED");
        firstPractice.getQuestions().get(0).setCode("Q1_SHARED");

        QuestionDTO secondQuestion = new QuestionDTO();
        secondQuestion.setCode("Q1_SHARED");
        secondQuestion.setText("Second branch question?");
        secondQuestion.setType("boolean");
        secondQuestion.setWeight(1.0);
        PracticeDTO secondPractice = new PracticeDTO();
        secondPractice.setCode("P1_SHARED");
        secondPractice.setName("Second practice");
        secondPractice.setWeight(1.0);
        secondPractice.setQuestions(List.of(secondQuestion));
        ModuleDTO secondModule = new ModuleDTO();
        secondModule.setCode("M2_SECOND");
        secondModule.setName("Second module");
        secondModule.setWeight(1.0);
        secondModule.setPractices(List.of(secondPractice));
        dimension.setModules(List.of(firstModule, secondModule));

        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0);
            assignGeneratedIds(model);
            return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));

        MaturityModelDTO response = service.createMaturityModel(dto);

        assertNull(response.getDimensions().get(0).getDescription());
        List<ModuleDTO> modules = response.getDimensions().get(0).getModules();
        assertEquals("P1_SHARED", modules.get(0).getPractices().get(0).getCode());
        assertEquals("P1_SHARED", modules.get(1).getPractices().get(0).getCode());
        assertEquals("Q1_SHARED", modules.get(0).getPractices().get(0).getQuestions().get(0).getCode());
        assertEquals("Q1_SHARED", modules.get(1).getPractices().get(0).getQuestions().get(0).getCode());
    }

    @Test
    void changingVisibilityCreatesANewVersionAndPreservesTheOriginal() {
        Domain domain = domain();
        MaturityModel original = existingModel(10L, 10L, 1, domain);
        Module originalModule = new Module();
        originalModule.setVisible(true);
        Dimension originalDimension = new Dimension();
        originalDimension.setModules(List.of(originalModule));
        original.setDimensions(List.of(originalDimension));
        when(maturityModelRepository.findById(10L)).thenReturn(Optional.of(original));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(10L)).thenReturn(List.of(original));
        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0);
            assignGeneratedIds(model);
            return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var update = updateDto(domain.getId(), null);
        update.getDimensions().getFirst().getModules().getFirst().setVisible(false);
        var response = service.updateMaturityModel(10L, update);
        assertEquals(2, response.getVersion());
        assertFalse(response.getDimensions().getFirst().getModules().getFirst().getVisible());
        assertTrue(originalModule.getVisible());
        assertEquals(1, original.getVersion());
    }

    @Test
    void prerequisitesPersistThroughEditorAndVersionConversion() {
        Domain domain = domain();
        var dto = updateDto(domain.getId(), null);
        var dimension = dto.getDimensions().getFirst();
        var first = dimension.getModules().getFirst();
        var second = new ModuleDTO();
        second.setCode("SECOND");
        second.setName("Second module");
        second.setPrerequisiteModuleCodes(List.of(first.getCode().toLowerCase()));
        second.setPractices(first.getPractices().stream().map(p -> new ObjectMapper().convertValue(p, PracticeDTO.class)).toList());
        dimension.setModules(List.of(first, second));
        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0);
            assignGeneratedIds(model);
            assertEquals(List.of(first.getCode()), model.getDimensions().getFirst().getModules().get(1).getPrerequisiteModuleCodes());
            return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var original = service.createMaturityModel(dto);
        var editor = service.prepareEditorDocument(original);
        assertEquals(List.of(first.getCode()), editor.getDimensions().getFirst().getModules().get(1).getPrerequisiteModuleCodes());
        MaturityModel source = existingModel(10L, 10L, 1, domain);
        source.setDimensions(ReflectionTestUtils.<MaturityModel>invokeMethod(service, "convertFromDTO", original).getDimensions());
        when(maturityModelRepository.findById(10L)).thenReturn(Optional.of(source));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(10L)).thenReturn(List.of(source));
        var next = service.createVersionFromEditor(10L, editor);
        assertEquals(2, next.getVersion());
        assertEquals(List.of(first.getCode()), next.getDimensions().getFirst().getModules().get(1).getPrerequisiteModuleCodes());
    }

    @Test
    void rejectsUnknownSelfForwardDuplicateAndCrossDimensionPrerequisites() {
        for (List<String> references : List.of(List.of("UNKNOWN"), List.of("MOD"), List.of("SECOND"), List.of("UNKNOWN", "unknown"))) {
            var dto = updateDto(domain().getId(), null);
            dto.getDimensions().getFirst().getModules().getFirst().setPrerequisiteModuleCodes(references);
            var error = assertThrows(IllegalOperationException.class, () -> service.createMaturityModel(dto));
            assertEquals("INVALID_MODULE_PREREQUISITES", error.getErrorCode());
        }
        var dto = updateDto(domain().getId(), null);
        var secondDimension = new DimensionDTO();
        secondDimension.setId("other");
        secondDimension.setName("Other dimension");
        var second = new ModuleDTO();
        second.setCode("OTHER");
        second.setName("Other module");
        second.setPractices(dto.getDimensions().getFirst().getModules().getFirst().getPractices());
        second.setPrerequisiteModuleCodes(List.of("MOD"));
        secondDimension.setModules(List.of(second));
        dto.setDimensions(List.of(dto.getDimensions().getFirst(), secondDimension));
        assertEquals("INVALID_MODULE_PREREQUISITES", assertThrows(IllegalOperationException.class,
                () -> service.createMaturityModel(dto)).getErrorCode());
        verify(maturityModelRepository, never()).saveAndFlush(any());
    }

    @Test
    void duplicateEarlierPrerequisitesAndInvalidReordersAreRejected() {
        var dto = updateDto(domain().getId(), null);
        var dimension = dto.getDimensions().getFirst();
        var first = dimension.getModules().getFirst();
        var second = new ModuleDTO();
        second.setCode("SECOND");
        second.setName("Second");
        second.setPractices(first.getPractices().stream().map(p -> new ObjectMapper().convertValue(p, PracticeDTO.class)).toList());
        second.setPrerequisiteModuleCodes(List.of(first.getCode(), first.getCode().toLowerCase()));
        dimension.setModules(List.of(first, second));
        assertEquals("INVALID_MODULE_PREREQUISITES", assertThrows(IllegalOperationException.class,
                () -> service.createMaturityModel(dto)).getErrorCode());
        second.setPrerequisiteModuleCodes(List.of(first.getCode()));
        dimension.setModules(List.of(second, first));
        assertEquals("INVALID_MODULE_PREREQUISITES", assertThrows(IllegalOperationException.class,
                () -> service.createMaturityModel(dto)).getErrorCode());
    }

    @Test
    void visibleDependentsRequireVisiblePrerequisites() {
        var dto = updateDto(domain().getId(), null);
        var dimension = dto.getDimensions().getFirst();
        var first = dimension.getModules().getFirst();
        first.setVisible(false);
        var second = new ModuleDTO();
        second.setCode("SECOND");
        second.setName("Second module");
        second.setPractices(first.getPractices().stream().map(p -> new ObjectMapper().convertValue(p, PracticeDTO.class)).toList());
        second.setPrerequisiteModuleCodes(List.of(first.getCode()));
        dimension.setModules(List.of(first, second));
        var error = assertThrows(IllegalOperationException.class, () -> service.createMaturityModel(dto));
        assertEquals("HIDDEN_MODULE_PREREQUISITE", error.getErrorCode());
        verify(maturityModelRepository, never()).saveAndFlush(any());
    }

    @Test
    void visibilityRelationshipsSurvivePersistenceEditorConversionAndVersionCreation() {
        Domain domain = domain();
        var dto = updateDto(domain.getId(), null);
        var dimension = dto.getDimensions().getFirst();
        var first = dimension.getModules().getFirst();
        var second = new ModuleDTO(); second.setCode("SECOND"); second.setName("Second"); second.setPractices(first.getPractices().stream().map(p -> new ObjectMapper().convertValue(p, PracticeDTO.class)).toList());
        var third = new ModuleDTO(); third.setCode("THIRD"); third.setName("Third"); third.setPractices(first.getPractices().stream().map(p -> new ObjectMapper().convertValue(p, PracticeDTO.class)).toList()); third.setVisible(false);
        first.setCoRequisiteModuleCodes(List.of("second")); second.setMutexModuleCodes(List.of("THIRD"));
        dimension.setModules(List.of(first, second, third));
        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        List<MaturityModel> saved = new ArrayList<>();
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0); assignGeneratedIds(model); saved.add(model); return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var original = service.createMaturityModel(dto);
        assertEquals(List.of("SECOND"), saved.getFirst().getDimensions().getFirst().getModules().getFirst().getCoRequisiteModuleCodes());
        assertEquals(List.of(first.getCode()), original.getDimensions().getFirst().getModules().get(1).getCoRequisiteModuleCodes());
        assertEquals(List.of("SECOND"), original.getDimensions().getFirst().getModules().get(2).getMutexModuleCodes());
        var editor = service.prepareEditorDocument(original);
        assertEquals(List.of("THIRD"), editor.getDimensions().getFirst().getModules().get(1).getMutexModuleCodes());
        MaturityModel source = saved.getFirst();
        when(maturityModelRepository.findById(source.getId())).thenReturn(Optional.of(source));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(source.getId())).thenReturn(List.of(source));
        var version = service.createVersionFromEditor(source.getId(), editor);
        assertEquals(2, version.getVersion());
        assertEquals(List.of("SECOND"), version.getDimensions().getFirst().getModules().getFirst().getCoRequisiteModuleCodes());
        assertEquals(List.of("THIRD"), version.getDimensions().getFirst().getModules().get(1).getMutexModuleCodes());
        assertTrue(original.getDimensions().getFirst().getModules().getFirst().getVisible());
    }

    @Test
    void invalidVisibilityRelationshipsAreRejectedByTheWriteContract() {
        var dto = updateDto(domain().getId(), null);
        var module = dto.getDimensions().getFirst().getModules().getFirst();
        module.setMutexModuleCodes(List.of("UNKNOWN"));
        assertEquals("INVALID_MODULE_RELATIONSHIPS", assertThrows(IllegalOperationException.class,
                () -> service.createMaturityModel(dto)).getErrorCode());
        verify(maturityModelRepository, never()).saveAndFlush(any());
    }

    @Test
    void informationalBadgesPersistAcrossEditorVersionsWithoutImposingConstraints() {
        Domain domain = domain();
        var dto = updateDto(domain.getId(), null);
        var first = dto.getDimensions().getFirst().getModules().getFirst();
        first.setVisible(false); first.setMandatoryBadge(true);
        first.setReinforcesModuleCodes(List.of("SECOND"));
        first.setSubstitutesModuleCodes(List.of("SECOND", "HISTORICAL_NOTE"));
        var second = new ModuleDTO(); second.setCode("SECOND"); second.setName("Second"); second.setPractices(first.getPractices().stream().map(p -> new ObjectMapper().convertValue(p, PracticeDTO.class)).toList());
        dto.getDimensions().getFirst().setModules(List.of(first, second));
        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        List<MaturityModel> saved = new ArrayList<>();
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0); assignGeneratedIds(model); saved.add(model); return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var original = service.createMaturityModel(dto);
        var originalModule = original.getDimensions().getFirst().getModules().getFirst();
        assertTrue(originalModule.getMandatoryBadge()); assertFalse(originalModule.getVisible());
        assertEquals(List.of("SECOND"), saved.getFirst().getDimensions().getFirst().getModules().getFirst().getReinforcesModuleCodes());
        assertTrue(originalModule.getPrerequisiteModuleCodes().isEmpty());
        assertTrue(original.getDimensions().getFirst().getModules().get(1).getReinforcesModuleCodes().isEmpty());
        var editor = service.prepareEditorDocument(original);
        assertTrue(editor.getDimensions().getFirst().getModules().getFirst().getMandatoryBadge());
        var source = saved.getFirst();
        when(maturityModelRepository.findById(source.getId())).thenReturn(Optional.of(source));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(source.getId())).thenReturn(List.of(source));
        var version = service.createVersionFromEditor(source.getId(), editor);
        var copied = version.getDimensions().getFirst().getModules().getFirst();
        assertEquals(2, version.getVersion());
        assertTrue(copied.getMandatoryBadge()); assertFalse(copied.getVisible());
        assertEquals(List.of("SECOND"), copied.getReinforcesModuleCodes());
        assertEquals(List.of("SECOND", "HISTORICAL_NOTE"), copied.getSubstitutesModuleCodes());
        assertEquals(originalModule.getWeight(), copied.getWeight());
        assertEquals(originalModule.getAggregationRule(), copied.getAggregationRule());
    }



    @Test
    void hiddenModuleVisibilitySurvivesPersistenceAndEditorConversion() {
        Domain domain = domain();
        MaturityModelDTO dto = updateDto(domain.getId(), null);
        dto.getDimensions().getFirst().getModules().getFirst().setVisible(false);
        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0);
            assertFalse(model.getDimensions().getFirst().getModules().getFirst().getVisible());
            assignGeneratedIds(model);
            return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));
        MaturityModelDTO response = service.createMaturityModel(dto);
        assertFalse(response.getDimensions().getFirst().getModules().getFirst().getVisible());
        var editor = service.prepareEditorDocument(response);
        assertFalse(editor.getDimensions().getFirst().getModules().getFirst().getVisible());
        assertFalse(service.createFromEditor(editor, null).getDimensions().getFirst().getModules().getFirst().getVisible());
    }

    @Test
    void scoreLimitsSurvivePersistenceEditorConversionAndVersionCreation() {
        var domain = domain();
        var dto = updateDto(domain.getId(), null);
        var dimension = dto.getDimensions().getFirst();
        var module = dimension.getModules().getFirst();
        var practice = module.getPractices().getFirst();
        var flag = new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("any", "computed", "flagForReview");
        var limits = List.of(new com.master_thesis.maturity_assessment.maturity_models.models.ScoreLimit("ceiling", 0.6, flag, null));
        dimension.setChildStateGatingRules(List.of(flag)); dimension.setScoreLimits(limits);
        module.setChildStateGatingRules(List.of(flag)); module.setScoreLimits(limits);
        practice.setChildStateGatingRules(List.of(flag)); practice.setScoreLimits(limits);
        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        List<MaturityModel> saved = new ArrayList<>();
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0); assignGeneratedIds(model); saved.add(model); return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var original = service.createMaturityModel(dto);
        assertEquals(limits, saved.getFirst().getDimensions().getFirst().getScoreLimits());
        assertEquals(limits, saved.getFirst().getDimensions().getFirst().getModules().getFirst().getScoreLimits());
        assertEquals(limits, saved.getFirst().getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getScoreLimits());
        var editor = service.prepareEditorDocument(original);
        assertEquals(limits, editor.getDimensions().getFirst().getScoreLimits());
        var source = saved.getFirst();
        when(maturityModelRepository.findById(source.getId())).thenReturn(Optional.of(source));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(source.getId())).thenReturn(List.of(source));
        var version = service.createVersionFromEditor(source.getId(), editor);
        assertEquals(2, version.getVersion());
        assertEquals(limits, version.getDimensions().getFirst().getScoreLimits());
        assertEquals(limits, version.getDimensions().getFirst().getModules().getFirst().getScoreLimits());
        assertEquals(limits, version.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getScoreLimits());
    }

    @Test
    void staleScoreLimitLinksAreRejectedAtEveryScopeBeforePersisting() {
        var flag = new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("any", "computed", "flagForReview");
        var limits = List.of(new com.master_thesis.maturity_assessment.maturity_models.models.ScoreLimit("floor", 0.4, flag, null));
        for (int scope = 0; scope < 3; scope++) {
            var dto = updateDto(domain().getId(), null);
            var dimension = dto.getDimensions().getFirst();
            if (scope == 0) dimension.setScoreLimits(limits);
            if (scope == 1) dimension.getModules().getFirst().setScoreLimits(limits);
            if (scope == 2) dimension.getModules().getFirst().getPractices().getFirst().setScoreLimits(limits);
            var error = assertThrows(IllegalOperationException.class, () -> service.createMaturityModel(dto));
            assertEquals("INVALID_SCORE_LIMITS", error.getErrorCode());
        }
        verify(maturityModelRepository, never()).saveAndFlush(any());
    }

    @Test
    void rejectsIncompleteAndUnsupportedChildStateRules() {
        var invalid = java.util.Arrays.asList(null,
                new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("some", "computed", "withheld"),
                new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("any", "flagForReview", "withheld"),
                new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("any", "computed", "computed"),
                new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule(null, "computed", "flagForReview"));
        for (var rule : invalid) {
            var dto = updateDto(domain().getId(), null);
            dto.getDimensions().getFirst().setChildStateGatingRules(java.util.Collections.singletonList(rule));
            assertEquals("INVALID_GATING_RULES", assertThrows(IllegalOperationException.class,
                    () -> service.createMaturityModel(dto)).getErrorCode());
        }
    }

    @Test
    void createMaturityModel_rejectsInvalidGatingPercentagesAtEveryLevel() {
        for (double value : new double[]{-0.01, 100.01, Double.NaN, Double.POSITIVE_INFINITY}) {
            for (int level = 0; level < 3; level++) {
                MaturityModelDTO dto = updateDto(domain().getId(), null);
                var dimension = dto.getDimensions().getFirst();
                var module = dimension.getModules().getFirst();
                var practice = module.getPractices().getFirst();
                if (level == 0) dimension.setMinimumCoverage(value);
                if (level == 1) module.setMinimumIncludedCount(value);
                if (level == 2) practice.setMinimumCoverage(value);
                IllegalOperationException error = assertThrows(IllegalOperationException.class,
                        () -> service.createMaturityModel(dto));
                assertEquals("INVALID_GATING_RULES", error.getErrorCode());
            }
        }
    }

    @Test
    void createMaturityModel_rejectsConflictingDependencyIdAndCode() {
        MaturityModelDTO dto = updateDto(domain().getId(), 101L);
        List<QuestionDTO> questions = dto.getDimensions().get(0).getModules().get(0)
                .getPractices().get(0).getQuestions();
        questions.get(1).setDependsOnQuestionCode("Q2_FU");

        IllegalOperationException exception = assertThrows(
                IllegalOperationException.class,
                () -> service.createMaturityModel(dto));

        assertEquals("INVALID_QUESTION_DEPENDENCY", exception.getErrorCode());
    }

    @Test
    void createMaturityModel_persistsPercentageIntegerBoundsAndDirection() {
        Domain domain = domain();
        MaturityModelDTO dto = updateDto(domain.getId(), null);
        QuestionDTO question = dto.getDimensions().get(0).getModules().get(0)
                .getPractices().get(0).getQuestions().get(0);
        question.setType("percentage");
        question.setRangeMin(10);
        question.setRangeMax(90);
        question.setRangeHighValueIsMaximum(false);

        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0);
            assignGeneratedIds(model);
            return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));

        MaturityModelDTO response = service.createMaturityModel(dto);

        QuestionDTO savedQuestion = response.getDimensions().get(0).getModules().get(0)
                .getPractices().get(0).getQuestions().get(0);
        assertEquals("percentage", savedQuestion.getType());
        assertEquals(10, savedQuestion.getRangeMin());
        assertEquals(90, savedQuestion.getRangeMax());
        assertFalse(savedQuestion.getRangeHighValueIsMaximum());
    }

    @Test
    void createMaturityModel_persistsMultipleSelectionRawValues() {
        Domain domain = domain();
        MaturityModelDTO dto = updateDto(domain.getId(), null);
        QuestionDTO question = dto.getDimensions().get(0).getModules().get(0)
                .getPractices().get(0).getQuestions().get(0);
        question.setType("multiple_selection");
        var option = new com.master_thesis.maturity_assessment.maturity_models.dto.QuestionChoiceDTO();
        option.setLabel("Policy");
        option.setRawValue(12.5);
        question.setChoices(List.of(option));

        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0);
            assignGeneratedIds(model);
            return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));

        MaturityModelDTO response = service.createMaturityModel(dto);

        QuestionDTO savedQuestion = response.getDimensions().get(0).getModules().get(0)
                .getPractices().get(0).getQuestions().get(0);
        assertEquals("multiple_selection", savedQuestion.getType());
        assertEquals("Policy", savedQuestion.getChoices().getFirst().getLabel());
        assertEquals(12.5, savedQuestion.getChoices().getFirst().getRawValue());
    }

    @Test
    void createMaturityModel_rejectsInvalidQuestionWeights() {
        for (boolean required : List.of(false, true)) {
            for (double weight : List.of(-1.0, Double.NaN, Double.POSITIVE_INFINITY, 0.0)) {
                if (!required && weight == 0.0) continue;
                MaturityModelDTO dto = updateDto(domain().getId(), null);
                QuestionDTO question = dto.getDimensions().getFirst().getModules().getFirst()
                        .getPractices().getFirst().getQuestions().getFirst();
                question.setRequired(required);
                question.setWeight(weight);
                IllegalOperationException exception = assertThrows(IllegalOperationException.class,
                        () -> service.createMaturityModel(dto));
                assertEquals("INVALID_QUESTION_WEIGHT", exception.getErrorCode());
            }
        }
    }

    @Test
    void createMaturityModel_rejectsInvalidIntegerBounds() {
        MaturityModelDTO dto = updateDto(domain().getId(), null);
        QuestionDTO question = dto.getDimensions().get(0).getModules().get(0)
                .getPractices().get(0).getQuestions().get(0);
        question.setType("percentage");
        question.setRangeMin(100);
        question.setRangeMax(10);

        IllegalOperationException exception = assertThrows(
                IllegalOperationException.class,
                () -> service.createMaturityModel(dto));

        assertEquals("INVALID_QUESTION_RANGE", exception.getErrorCode());
    }

    @Test
    void createMaturityModel_rejectsRemovedQuestionTypes() {
        MaturityModelDTO dto = updateDto(domain().getId(), null);
        dto.getDimensions().get(0).getModules().get(0)
                .getPractices().get(0).getQuestions().get(0)
                .setType("boolean_justification");

        IllegalOperationException exception = assertThrows(
                IllegalOperationException.class,
                () -> service.createMaturityModel(dto));

        assertEquals("INVALID_QUESTION_TYPE", exception.getErrorCode());
    }

    @Test
    void createMaturityModel_rejectsEvidenceOnlyQuestions() {
        MaturityModelDTO dto = updateDto(domain().getId(), null);
        dto.getDimensions().getFirst().getModules().getFirst()
                .getPractices().getFirst().getQuestions().getFirst().setType("evidence");
        IllegalOperationException error = assertThrows(IllegalOperationException.class,
                () -> service.createMaturityModel(dto));
        assertEquals("INVALID_QUESTION_TYPE", error.getErrorCode());
    }

    @Test
    void createMaturityModel_persistsQuestionListOrder() {
        Domain domain = domain();
        MaturityModelDTO dto = updateDto(domain.getId(), null);
        List<QuestionDTO> questions = dto.getDimensions().get(0).getModules().get(0)
                .getPractices().get(0).getQuestions();
        dto.getDimensions().get(0).getModules().get(0)
                .getPractices().get(0).setQuestions(List.of(questions.get(1), questions.get(0)));

        when(domainRepository.findById(domain.getId())).thenReturn(Optional.of(domain));
        when(maturityModelRepository.saveAndFlush(any(MaturityModel.class))).thenAnswer(invocation -> {
            MaturityModel model = invocation.getArgument(0);
            assignGeneratedIds(model);
            return model;
        });
        when(maturityModelRepository.save(any(MaturityModel.class))).thenAnswer(invocation -> invocation.getArgument(0));

        MaturityModelDTO response = service.createMaturityModel(dto);
        List<QuestionDTO> savedQuestions = response.getDimensions().get(0).getModules().get(0)
                .getPractices().get(0).getQuestions();

        assertEquals("Q1_FU", savedQuestions.get(0).getCode());
        assertEquals(0, savedQuestions.get(0).getSortOrder());
        assertEquals("Q2_P", savedQuestions.get(1).getCode());
        assertEquals(1, savedQuestions.get(1).getSortOrder());
    }

    @Test
    void getMaturityModelVersions_returnsLineageSummariesOrderedByVersion() {
        Domain domain = domain();
        MaturityModel v1 = existingModel(10L, 10L, 1, domain);
        MaturityModel v2 = existingModel(20L, 10L, 2, domain);
        LocalDateTime v1CreatedAt = LocalDateTime.of(2025, 1, 10, 9, 30);
        LocalDateTime v2CreatedAt = LocalDateTime.of(2025, 2, 15, 14, 0);
        v1.setCreatedAt(v1CreatedAt);
        v2.setCreatedAt(v2CreatedAt);
        v2.setIsActive(true);

        when(maturityModelRepository.findById(20L)).thenReturn(Optional.of(v2));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(10L)).thenReturn(List.of(v1, v2));

        var versions = service.getMaturityModelVersions(20L);

        assertEquals(2, versions.size());
        assertEquals(10L, versions.get(0).getBaseModelId());
        assertEquals(1, versions.get(0).getVersion());
        assertEquals(v1CreatedAt, versions.get(0).getCreatedAt());
        assertEquals(2, versions.get(1).getVersion());
        assertEquals(v2CreatedAt, versions.get(1).getCreatedAt());
        assertEquals(true, versions.get(1).getIsActive());
    }

    private static Domain domain() {
        Domain domain = new Domain();
        domain.setId(7L);
        domain.setName("Domain");
        return domain;
    }

    private static MaturityModel existingModel(Long id, Long baseModelId, int version, Domain domain) {
        MaturityModel model = new MaturityModel();
        model.setId(id);
        model.setBaseModelId(baseModelId);
        model.setVersion(version);
        model.setName("Model");
        model.setDescription("Description");
        model.setIsActive(false);
        model.setAutoEvaluated(true);
        model.setDomain(domain);
        model.setLevels(existingLevels(model));
        model.setDimensions(new ArrayList<>());
        return model;
    }

    private static List<MaturityLevel> existingLevels(MaturityModel model) {
        MaturityLevel level1 = new MaturityLevel();
        level1.setNumber(1);
        level1.setLevelNumber(1);
        level1.setName("Low");
        level1.setMaturityModel(model);
        MaturityLevel level2 = new MaturityLevel();
        level2.setNumber(2);
        level2.setLevelNumber(2);
        level2.setName("High");
        level2.setMaturityModel(model);
        return List.of(level1, level2);
    }

    private static MaturityModelDTO updateDto(Long domainId, Long dependentParentId) {
        QuestionDTO parent = new QuestionDTO();
        parent.setId(101L);
        parent.setText("Parent?");
        parent.setType("boolean");
        parent.setWeight(1.0);
        parent.setRequired(false);

        QuestionDTO dependent = new QuestionDTO();
        dependent.setId(102L);
        dependent.setText("Follow up?");
        dependent.setType("boolean");
        dependent.setWeight(1.0);
        dependent.setRequired(false);
        dependent.setDependsOnQuestionId(dependentParentId);

        PracticeDTO practice = new PracticeDTO();
        practice.setId(201L);
        practice.setName("Practice");
        practice.setWeight(1.0);
        practice.setQuestions(List.of(parent, dependent));

        ModuleDTO module = new ModuleDTO();
        module.setCode("MOD");
        module.setName("Module");
        module.setWeight(1.0);
        module.setPractices(List.of(practice));

        DimensionDTO dimension = new DimensionDTO();
        dimension.setId("dim");
        dimension.setName("Dimension");
        dimension.setDescription("Dimension description");
        dimension.setModules(List.of(module));

        MaturityLevelDTO level1 = new MaturityLevelDTO();
        level1.setNumber(1);
        level1.setName("Low");
        MaturityLevelDTO level2 = new MaturityLevelDTO();
        level2.setNumber(2);
        level2.setName("High");

        MaturityModelDTO dto = new MaturityModelDTO();
        dto.setName("Updated model");
        dto.setDescription("Updated description");
        dto.setAutoEvaluated(true);
        dto.setDomainId(domainId);
        dto.setLevels(List.of(level1, level2));
        dto.setDimensions(List.of(dimension));
        return dto;
    }

    private static void assignGeneratedIds(MaturityModel model) {
        AtomicLong ids = new AtomicLong(1000L);
        model.setId(ids.getAndIncrement());
        if (model.getDimensions() == null) {
            return;
        }
        for (Dimension dimension : model.getDimensions()) {
            dimension.setId(ids.getAndIncrement());
            for (Module module : dimension.getModules()) {
                module.setId(ids.getAndIncrement());
                for (Practice practice : module.getPractices()) {
                    practice.setId(ids.getAndIncrement());
                    for (Question question : practice.getQuestions()) {
                        question.setId(ids.getAndIncrement());
                    }
                }
            }
        }
    }

}
