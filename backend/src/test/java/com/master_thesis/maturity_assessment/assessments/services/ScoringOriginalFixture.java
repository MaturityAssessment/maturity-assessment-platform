package com.master_thesis.maturity_assessment.assessments.services;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.QuestionEvaluation;
import com.master_thesis.maturity_assessment.assessments.models.QuestionEvaluationStatus;
import com.master_thesis.maturity_assessment.maturity_models.models.Dimension;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.models.Question;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Loads original authored definitions/answers, retaining IDs. No scoring or expected-value logic. */
public final class ScoringOriginalFixture {
    private static final ObjectMapper JSON = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
    private ScoringOriginalFixture() {}

    public static Path referenceDirectory() {
        Path cwd=Path.of("").toAbsolutePath();
        while(cwd!=null) {
            Path dir=cwd.resolve("docs/scoring-correctness/reference");
            if(Files.isRegularFile(dir.resolve("model-894-assessments-560-562.json"))) return dir;
            cwd=cwd.getParent();
        }
        throw new IllegalStateException("Cannot locate committed scoring reference inputs");
    }

    public static JsonNode raw() throws IOException {
        return JSON.readTree(referenceDirectory().resolve("model-894-assessments-560-562.json").toFile());
    }
    public static JsonNode expected() throws IOException {
        return JSON.readTree(referenceDirectory().resolve("model-894-expected.json").toFile());
    }
    private static <T> T scalar(JsonNode source, Class<T> target, String... children) {
        ObjectNode node=source.deepCopy();
        for(String child:children)node.remove(child);
        return JSON.convertValue(node,target);
    }
    public static MaturityModel model() throws IOException {
        JsonNode node=raw().path("model");
        MaturityModel model=scalar(node,MaturityModel.class,"dimensions");
        model.setName("Original model 894 scoring fixture");
        model.setDescription("Sanitized original versioned scoring definition");
        model.setIsActive(true);
        for(var level:model.getLevels())level.setMaturityModel(model);
        List<Dimension> dimensions=new ArrayList<>();
        Map<Long,Question> questions=new LinkedHashMap<>();
        Map<Long,Long> dependencies=new LinkedHashMap<>();
        for(JsonNode dn:node.path("dimensions")) {
            Dimension d=scalar(dn,Dimension.class,"modules");
            d.setDimensionId(dn.path("code").asText());d.setMaturityModel(model);
            for(var rule:d.getMappingRules())rule.setDimension(d);
            List<Module> modules=new ArrayList<>();
            for(JsonNode mn:dn.path("modules")) {
                Module m=scalar(mn,Module.class,"practices");m.setDimension(d);
                List<Practice> practices=new ArrayList<>();
                for(JsonNode pn:mn.path("practices")) {
                    Practice p=scalar(pn,Practice.class,"questions");p.setModule(m);
                    List<Question> qs=new ArrayList<>();
                    for(JsonNode qn:pn.path("questions")) {
                        Question q=scalar(qn,Question.class);q.setPractice(p);qs.add(q);questions.put(q.getId(),q);
                        if(!qn.path("dependsOnQuestionId").isNull() && qn.has("dependsOnQuestionId"))
                            dependencies.put(q.getId(),qn.path("dependsOnQuestionId").asLong());
                    }
                    p.setQuestions(qs);practices.add(p);
                }
                m.setPractices(practices);modules.add(m);
            }
            d.setModules(modules);dimensions.add(d);
        }
        dependencies.forEach((id,parent)->questions.get(id).setDependsOnQuestion(questions.get(parent)));
        model.setDimensions(dimensions);return model;
    }
    public static JsonNode assessment(long id) throws IOException {
        for(JsonNode a:raw().path("assessments"))if(a.path("id").asLong()==id)return a;
        throw new IllegalArgumentException("Unknown original assessment "+id);
    }
    public static Map<String,Object> responses(long id) throws IOException {
        Map<String,Object> responses=new LinkedHashMap<>();
        for(JsonNode r:assessment(id).path("responses"))
            responses.put(r.path("responseKey").asText(),JSON.convertValue(r.path("response"),Object.class));
        return responses;
    }
    public static Map<String,Integer> choiceIndexes(long id) throws IOException {
        Map<String,Integer> choices=new LinkedHashMap<>();
        for(JsonNode r:assessment(id).path("responses"))if(!r.path("choiceIndex").isNull())
            choices.put(r.path("responseKey").asText(),r.path("choiceIndex").asInt());
        return choices;
    }
    public static List<QuestionEvaluation> evaluations(long id, Assessment assessment) throws IOException {
        List<QuestionEvaluation> evaluations=new ArrayList<>();
        for(JsonNode r:assessment(id).path("responses")) {
            QuestionEvaluation qe=JSON.convertValue(r,QuestionEvaluation.class);qe.setAssessment(assessment);
            if(r.path("validationStatus").isTextual())qe.setValidationStatus(QuestionEvaluationStatus.valueOf(r.path("validationStatus").asText()));
            evaluations.add(qe);
        }
        return evaluations;
    }
}
