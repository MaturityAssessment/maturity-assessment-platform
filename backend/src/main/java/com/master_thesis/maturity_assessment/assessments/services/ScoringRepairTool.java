package com.master_thesis.maturity_assessment.assessments.services;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.maturity_models.models.*;
import com.master_thesis.maturity_assessment.maturity_models.repository.MaturityModelRepository;
import com.master_thesis.maturity_assessment.maturity_models.services.MaturityScoringService;
import jakarta.persistence.EntityManagerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.*;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.data.jpa.repository.support.JpaRepositoryFactory;
import org.springframework.transaction.support.TransactionTemplate;
import javax.sql.DataSource;
import java.nio.file.*;
import java.util.*;

/** Offline administration command. No application context, initializers, scheduler, web server or mail. */
public final class ScoringRepairTool implements AutoCloseable {
    private static final List<String> FIELDS = List.of("overall_average", "overall_percentage_score", "overall_maturity_level",
            "overall_maturity_level_number", "score_state", "included_count", "coverage", "element_results",
            "target_profile_comparison", "scoring_calculation_identity");
    private static final List<String> DIM_FIELDS = List.of("id", "dimension_id", "dimension_name", "dimension_description",
            "average_score", "percentage_score", "maturity_level", "maturity_level_number", "total_questions", "total_score",
            "score_state", "included_count", "coverage");
    private final ObjectMapper json = new ObjectMapper().findAndRegisterModules();
    private final JdbcTemplate db;
    private final EntityManagerFactory factory;
    private final TransactionTemplate transactions;
    private final AssessmentService scoring;
    private final MaturityModelRepository models;
    private final java.util.function.LongConsumer afterInputsLocked;

    public ScoringRepairTool(DataSource source) { this(source, id -> {}); }
    ScoringRepairTool(DataSource source, java.util.function.LongConsumer afterInputsLocked) {
        this.afterInputsLocked = afterInputsLocked;
        db = new JdbcTemplate(source);
        var bean = new LocalContainerEntityManagerFactoryBean();
        bean.setDataSource(source);
        bean.setPackagesToScan("com.master_thesis.maturity_assessment");
        bean.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
        bean.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "none", "hibernate.show_sql", "false",
                "hibernate.physical_naming_strategy", "org.hibernate.boot.model.naming.CamelCaseToUnderscoresNamingStrategy"));
        bean.afterPropertiesSet(); factory = Objects.requireNonNull(bean.getObject());
        var manager = new JpaTransactionManager(factory); manager.setDataSource(source);
        transactions = new TransactionTemplate(manager);
        models = new JpaRepositoryFactory(SharedEntityManagerCreator.createSharedEntityManager(factory))
                .getRepository(MaturityModelRepository.class);
        // replayScoring is pure; repository/model + mapper/scoring are its only dependencies.
        // Deliberately do not create the workflow graph, whose initializers can write historical data.
        scoring = new AssessmentService(null, null, models, null, null, null, new MaturityScoringService(), json, null, null, null);
    }

    public ObjectNode report(Collection<Long> ids) {
        transactions.setReadOnly(true);
        return transactions.execute(status -> {
            db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
            ObjectNode report = json.createObjectNode(); report.put("version", ScoringIdentity.VERSION);
            report.put("database", database()); report.put("codeFingerprint", codeFingerprint());
            ArrayNode records = report.putArray("records");
            var selected = ids == null || ids.isEmpty()
                    ? db.queryForList("SELECT id FROM assessments WHERE is_completed OR status='COMPLETED' ORDER BY maturity_model_id,id", Long.class)
                    : ids.stream().sorted().toList();
            for (Long id : selected) {
                ObjectNode entry = records.addObject(); entry.put("id", id);
                try {
                    var original = row("SELECT to_jsonb(a)::text FROM assessments a WHERE id=?", id);
                    entry.set("modelId", original.path("maturity_model_id"));
                    entry.set("campaignId", original.path("campaign_id"));
                    entry.set("modelVersion", json.valueToTree(db.queryForObject("SELECT version FROM maturity_models WHERE id=?", Integer.class, original.path("maturity_model_id").asLong())));
                    entry.setAll(compare(id));
                }
                catch (RuntimeException exception) { entry.put("status", "BLOCKED"); entry.put("reason", safeReason(exception)); }
            }
            summaries(report);
            report.put("reportHash", ScoringIdentity.hash(report)); return report;
        });
    }

    /** Cohort differences are reported from original/replayed values; immutable published snapshots are preserved. */
    private void summaries(ObjectNode report) {
        Map<String,List<JsonNode>> versions = new TreeMap<>(); Map<Long,List<JsonNode>> campaigns = new TreeMap<>();
        for (var entry : report.path("records")) {
            versions.computeIfAbsent(entry.path("modelId").asText() + ":v" + entry.path("modelVersion").asText(), ignored -> new ArrayList<>()).add(entry);
            if (entry.hasNonNull("campaignId")) campaigns.computeIfAbsent(entry.path("campaignId").asLong(), ignored -> new ArrayList<>()).add(entry);
        }
        var groups = report.putArray("modelGroups");
        versions.forEach((version, entries) -> {
            var group = groups.addObject(); group.put("modelVersion", version);group.put("completedCount", entries.size());
            group.put("reviewableCount", entries.stream().filter(entry -> "REVIEWABLE".equals(entry.path("status").asText())).count());
            group.put("blockedCount", entries.stream().filter(entry -> "BLOCKED".equals(entry.path("status").asText())).count());
        });
        var cohorts = report.putArray("campaignComparisons");
        campaigns.forEach((campaign, entries) -> {
            var cohort = cohorts.addObject(); cohort.put("campaignId", campaign);cohort.put("selectedCompletedCount", entries.size());
            long completed = db.queryForObject("SELECT count(*) FROM assessments WHERE campaign_id=? AND (is_completed OR status='COMPLETED')", Long.class, campaign);
            cohort.put("completeScope", completed == entries.size());
            cohort.put("storedCampaignSnapshotsPreserved", true);
            if (entries.stream().anyMatch(entry -> !"REVIEWABLE".equals(entry.path("status").asText()))) {cohort.put("status", "BLOCKED");return;}
            var before = entries.stream().filter(entry -> entry.path("before").hasNonNull("overall_average")).mapToDouble(entry -> entry.path("before").path("overall_average").asDouble()).average();
            if (before.isPresent()) cohort.put("beforeProjectedMean", before.getAsDouble());
            List<com.master_thesis.maturity_assessment.maturity_models.services.CanonicalScore> scores = new ArrayList<>();
            for (var entry : entries) for (var element : entry.path("after").path("element_results"))
                if ("global".equals(element.path("elementType").asText()) && element.hasNonNull("exactScore"))
                    scores.add(com.master_thesis.maturity_assessment.maturity_models.services.CanonicalScore.parse(element.path("exactScore").asText()));
            if (!scores.isEmpty()) {
                var mean = com.master_thesis.maturity_assessment.maturity_models.services.CanonicalScore.aggregate(scores,List.of(),AggregationRule.AVERAGE);
                cohort.put("afterNormalizedMean", mean.value());cohort.put("afterExactMean", mean.exact());
                Long model = entries.getFirst().path("modelId").asLong();
                int maximum = new MaturityScoringService().resolveMaxLevelNumber(models.findById(model).orElseThrow().getLevels());
                cohort.put("scoreScaleMaximum", maximum);
                cohort.put("afterProjectedMean",mean.multiply(com.master_thesis.maturity_assessment.maturity_models.services.CanonicalScore.of(maximum - 1)).add(com.master_thesis.maturity_assessment.maturity_models.services.CanonicalScore.ONE).value());
            }
            cohort.put("status", "REVIEWABLE");
        });
    }

    private ObjectNode compare(long id) {
        ObjectNode stored = row("SELECT to_jsonb(a)::text FROM assessments a WHERE id=?", id);
        if (!"COMPLETED".equals(stored.path("status").asText())) throw new IllegalStateException("Assessment is not completed");
        if (!stored.path("is_completed").asBoolean()) throw new IllegalStateException("Assessment completion indicators disagree");
        long modelId = stored.path("maturity_model_id").asLong();
        MaturityModel model = models.findById(modelId).orElseThrow(() -> new IllegalStateException("Original model missing"));
        Assessment original = new Assessment(); original.setId(id); original.setMaturityModelId(modelId);
        original.setProfiling(convert(stored.get("profiling"), AssessmentProfiling.class));
        original.setTargetProfile(convert(stored.get("target_profile"), TargetProfileConfiguration.TargetProfile.class));
        // A campaign profile is frozen on the assessment and must be used instead of the model profile.
        if (!stored.path("campaign_id").isNull() && stored.hasNonNull("campaign_id")) original.setCampaign(new com.master_thesis.maturity_assessment.campaigns.models.Campaign());
        List<QuestionEvaluation> rows = new ArrayList<>();
        ObjectNode originalInputs = json.createObjectNode();
        originalInputs.set("profiling", stored.path("profiling"));
        originalInputs.set("targetProfile", stored.path("target_profile"));
        originalInputs.set("campaignId", stored.path("campaign_id"));
        ArrayNode originalResponses = originalInputs.putArray("responses");
        for (String value : db.queryForList("SELECT to_jsonb(q)::text FROM question_evaluations q WHERE assessment_id=? ORDER BY id", String.class, id)) {
            JsonNode item = parse(value); QuestionEvaluation response = new QuestionEvaluation();
            ObjectNode rawResponse = originalResponses.addObject();
            for (String field : List.of("id", "question_id", "response_key", "response", "choice_index", "manual_score", "validation_status", "initial_score"))
                rawResponse.set(field, item.path(field));
            response.setResponseKey(item.path("response_key").asText()); response.setQuestionId(item.path("question_id").asLong());
            response.setResponse(item.get("response")); response.setChoiceIndex(number(item.get("choice_index")) == null ? null : item.get("choice_index").asInt());
            response.setManualScore(number(item.get("manual_score")));
            if (item.hasNonNull("validation_status")) response.setValidationStatus(QuestionEvaluationStatus.valueOf(item.get("validation_status").asText()));
            rows.add(response);
        }
        requireInputs(model, rows);
        AssessmentService.ScoringReplay replay;
        try { replay = scoring.replayScoring(original, rows); }
        catch (org.springframework.web.server.ResponseStatusException invalid) {
            throw new IllegalStateException("Persisted response/reviewer score incompatible with current authored units");
        }
        if (replay.result().getElementResults().stream().anyMatch(element -> "question".equals(element.elementType()) && "unscored".equals(element.state())))
            throw new IllegalStateException("Missing or invalid original scoring input");
        ObjectNode before = snapshot(id, stored);
        ObjectNode after = result(replay, before);
        for (var dimension : after.path("dimensions")) if (!dimension.hasNonNull("id"))
            throw new IllegalStateException("Original dimension result identity missing; manual review required");
        ObjectNode entry = json.createObjectNode(); entry.put("modelId", modelId); entry.put("modelVersion", model.getVersion());
        entry.put("inputFingerprint", replay.result().getScoringCalculationIdentity().inputFingerprint());
        originalInputs.put("modelFingerprint", replay.result().getScoringCalculationIdentity().modelFingerprint());
        entry.put("originalInputFingerprint", ScoringIdentity.hash(originalInputs));
        entry.set("before", before); entry.set("after", after); entry.put("status", "REVIEWABLE");
        ArrayNode changed = entry.putArray("changedFields");
        before.fieldNames().forEachRemaining(field -> { if (!equivalent(before.get(field), after.get(field))) changed.add(field); });
        return entry;
    }

    /** Refuse missing original required/manual inputs; never substitute saved initial/aggregate scores. */
    private void requireInputs(MaturityModel model, List<QuestionEvaluation> rows) {
        Map<Long, QuestionEvaluation> byId = new HashMap<>();
        Map<Long, Question> originalQuestions = new HashMap<>();
        for (var dimension : model.getDimensions()) for (var module : dimension.getModules())
            for (var practice : module.getPractices()) for (var question : practice.getQuestions()) originalQuestions.put(question.getId(), question);
        Map<Long, com.master_thesis.maturity_assessment.maturity_models.services.QuestionDependencies.Answer> answers = new HashMap<>();
        for (var row : rows) {
            Question question = originalQuestions.get(row.getQuestionId());
            if (question == null) throw new IllegalStateException("Original response does not belong to original model version");
            if (row.getChoiceIndex() != null && (!"multiple_choice".equals(question.getType())
                    || row.getResponse() == null || com.master_thesis.maturity_assessment.maturity_models.services.NotApplicableAnswers.isAnswer(json.convertValue(row.getResponse(), Object.class))))
                throw new IllegalStateException("Original option identity is incompatible with response type");
            if ("multiple_choice".equals(question.getType()) && row.getChoiceIndex() != null && row.getResponse() != null
                    && !com.master_thesis.maturity_assessment.maturity_models.services.NotApplicableAnswers.isAnswer(json.convertValue(row.getResponse(), Object.class))) {
                try {
                    var options = json.readValue(question.getChoiceOptions(), com.master_thesis.maturity_assessment.maturity_models.dto.QuestionChoiceDTO[].class);
                    int index = row.getChoiceIndex();
                    if (index < 0 || index >= options.length || Math.abs(options[index].getScore() - Double.parseDouble(row.getResponse().asText())) > 1e-9)
                        throw new IllegalStateException("Original choice identity disagrees with original response");
                } catch (java.io.IOException | NumberFormatException invalid) { throw new IllegalStateException("Original choice input cannot be identified"); }
            }
            if (byId.put(row.getQuestionId(), row) != null) throw new IllegalStateException("Duplicate original question input");
            answers.put(row.getQuestionId(), new com.master_thesis.maturity_assessment.maturity_models.services.QuestionDependencies.Answer(
                    row.getResponse() == null || row.getResponse().isNull() ? null : json.convertValue(row.getResponse(), Object.class), row.getChoiceIndex()));
            if (row.getValidationStatus() == QuestionEvaluationStatus.FLAGGED) throw new IllegalStateException("Unresolved reviewer decision");
        }
        for (var dimension : model.getDimensions()) for (var module : dimension.getModules()) {
            if (Boolean.FALSE.equals(module.getVisible())) continue;
            for (var practice : module.getPractices()) for (var question : practice.getQuestions()) {
                var row = byId.get(question.getId());
                boolean visible = com.master_thesis.maturity_assessment.maturity_models.services.QuestionDependencies.active(question, answers::get, json);
                boolean answered = row != null && row.getResponse() != null && !row.getResponse().isNull()
                        && (!row.getResponse().isTextual() || !row.getResponse().asText().isBlank());
                if (visible && Boolean.TRUE.equals(question.getRequired()) && !answered) throw new IllegalStateException("Missing original required response");
                if (visible && answered && "open_answer".equals(question.getType())
                        && !com.master_thesis.maturity_assessment.maturity_models.services.NotApplicableAnswers.isAnswer(json.convertValue(row.getResponse(), Object.class))
                        && (row.getManualScore() == null || row.getValidationStatus() == null)) throw new IllegalStateException("Missing original manual decision");
            }
        }
    }

    private ObjectNode snapshot(long id, JsonNode stored) {
        ObjectNode result = json.createObjectNode();
        for (String name : FIELDS) result.set(name, stored.has(name) ? stored.get(name) : NullNode.instance);
        ArrayNode dimensions = result.putArray("dimensions");
        for (String value : db.queryForList("SELECT to_jsonb(d)::text FROM dimension_results d WHERE assessment_id=? ORDER BY dimension_id,id", String.class, id)) {
            var source = parse(value); var dimension = dimensions.addObject();
            for (String name : DIM_FIELDS) dimension.set(name, source.path(name));
        }
        return result;
    }

    private ObjectNode result(AssessmentService.ScoringReplay replay, JsonNode before) {
        var a = replay.result(); ObjectNode result = json.createObjectNode();
        result.set("overall_average", json.valueToTree(a.getOverallAverage()));
        result.set("overall_percentage_score", json.valueToTree(a.getOverallPercentageScore()));
        result.set("overall_maturity_level", json.valueToTree(a.getOverallMaturityLevel()));
        result.set("overall_maturity_level_number", json.valueToTree(a.getOverallMaturityLevelNumber()));
        result.set("score_state", json.valueToTree(a.getScoreState()));
        result.set("included_count", json.valueToTree(a.getIncludedCount())); result.set("coverage", json.valueToTree(a.getCoverage()));
        result.set("element_results", json.valueToTree(a.getElementResults()));
        result.set("target_profile_comparison", json.valueToTree(a.getTargetProfileComparison()));
        result.set("scoring_calculation_identity", json.valueToTree(a.getScoringCalculationIdentity()));
        ArrayNode dimensions = result.putArray("dimensions");
        replay.dimensions().stream().sorted(Comparator.comparing(DimensionResult::getDimensionId)).forEach(d -> {
            ObjectNode value = dimensions.addObject(); JsonNode old = null;
            for (var candidate : before.path("dimensions")) if (candidate.path("dimension_id").asText().equals(d.getDimensionId())) old = candidate;
            value.set("id", old == null ? NullNode.instance : old.get("id"));
            value.put("dimension_id", d.getDimensionId()); value.put("dimension_name", d.getDimensionName()); value.put("dimension_description", d.getDimensionDescription());
            value.set("average_score", json.valueToTree(d.getAverageScore())); value.set("percentage_score", json.valueToTree(d.getPercentageScore()));
            value.set("maturity_level", json.valueToTree(d.getMaturityLevel())); value.set("maturity_level_number", json.valueToTree(d.getMaturityLevelNumber()));
            value.put("total_questions", d.getTotalQuestions()); value.set("total_score", json.valueToTree(d.getTotalScore())); value.put("score_state", d.getScoreState());
            value.put("included_count", d.getIncludedCount()); value.put("coverage", d.getCoverage());
        }); return result;
    }

    /** Explicitly scoped, atomic batch. Every record must still match reviewed code, inputs and before state. */
    public void apply(ObjectNode report, String reviewedHash, String environment, Set<Long> ids) {
        validateReport(report, reviewedHash, environment, ids);
        transactions.setReadOnly(false);
        transactions.executeWithoutResult(status -> {
            db.execute("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE");
            for (long id : ids.stream().sorted().toList()) {
                row("SELECT to_jsonb(a)::text FROM assessments a WHERE id=? FOR UPDATE", id);
                lockInputs(id);
                var entry = entry(report, id);
                var applied = db.queryForList("SELECT rolled_back_at FROM assessment_scoring_repairs WHERE assessment_id=? AND report_hash=?", id, reviewedHash);
                if (!applied.isEmpty()) {
                    if (applied.getFirst().get("rolled_back_at") != null) throw new IllegalStateException("Report already rolled back; generate a new report");
                    if (!equivalent(snapshot(id, row("SELECT to_jsonb(a)::text FROM assessments a WHERE id=?", id)), entry.get("after"))) throw new IllegalStateException("Already applied result changed");
                    if (!compare(id).path("originalInputFingerprint").equals(entry.path("originalInputFingerprint"))) throw new IllegalStateException("Already applied inputs changed");
                    continue;
                }
                var current = compare(id);
                if (!equivalent(current.get("before"), entry.get("before")) || !equivalent(current.get("after"), entry.get("after"))
                        || !current.get("inputFingerprint").equals(entry.get("inputFingerprint"))
                        || !current.get("originalInputFingerprint").equals(entry.get("originalInputFingerprint"))) throw new IllegalStateException("Stale reviewed inputs/results for " + id);
                db.update("INSERT INTO assessment_scoring_repairs(assessment_id,report_hash,calculation_version,input_fingerprint,before_result,after_result) VALUES (?,?,?,?,?::jsonb,?::jsonb)",
                        id, reviewedHash, ScoringIdentity.VERSION, entry.path("inputFingerprint").asText(), entry.get("before").toString(), entry.get("after").toString());
                write(id, entry.get("after"));
            }
        });
    }

    public void rollback(ObjectNode report, String reviewedHash, String environment, Set<Long> ids) {
        validateReport(report, reviewedHash, environment, ids);
        transactions.setReadOnly(false);
        transactions.executeWithoutResult(status -> {
            db.execute("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE");
            for (long id : ids.stream().sorted().toList()) {
                row("SELECT to_jsonb(a)::text FROM assessments a WHERE id=? FOR UPDATE", id);
                lockInputs(id);
                var audit = db.queryForList("SELECT before_result::text,after_result::text,rolled_back_at FROM assessment_scoring_repairs WHERE assessment_id=? AND report_hash=? FOR UPDATE", id, reviewedHash);
                if (audit.isEmpty()) throw new IllegalStateException("Repair audit missing");
                var a = audit.getFirst(); if (a.get("rolled_back_at") != null) continue;
                if (!equivalent(snapshot(id, row("SELECT to_jsonb(a)::text FROM assessments a WHERE id=?", id)), parse(a.get("after_result").toString()))) throw new IllegalStateException("Result changed since repair");
                if (!compare(id).path("originalInputFingerprint").equals(entry(report,id).path("originalInputFingerprint"))) throw new IllegalStateException("Inputs changed since repair");
                write(id, parse(a.get("before_result").toString()));
                db.update("UPDATE assessment_scoring_repairs SET rolled_back_at=now() WHERE assessment_id=? AND report_hash=?", id, reviewedHash);
            }
        });
    }

    private void validateReport(ObjectNode report, String hash, String environment, Set<Long> ids) {
        ObjectNode unsigned = report.deepCopy(); unsigned.remove("reportHash");
        if (ids == null || ids.isEmpty()) throw new IllegalArgumentException("Explicit nonempty assessment IDs required");
        if (!Objects.equals(hash, report.path("reportHash").asText()) || !hash.equals(ScoringIdentity.hash(unsigned))) throw new IllegalArgumentException("Reviewed report hash mismatch");
        if (!Objects.equals(environment, database()) || !environment.equals(report.path("database").asText())) throw new IllegalArgumentException("Environment mismatch");
        if (!codeFingerprint().equals(report.path("codeFingerprint").asText())) throw new IllegalArgumentException("Reviewed calculation code changed");
        for (long id : ids) if (!"REVIEWABLE".equals(entry(report,id).path("status").asText())) throw new IllegalArgumentException("Assessment is not reviewable: " + id);
    }

    /** Lock every original input and its FK parents, preventing updates and inserted descendants during replay. */
    private void lockInputs(long id) {
        db.queryForList("SELECT id FROM question_evaluations WHERE assessment_id=? ORDER BY id FOR UPDATE", id);
        Long model = db.queryForObject("SELECT maturity_model_id FROM assessments WHERE id=?", Long.class, id);
        db.queryForList("SELECT id FROM maturity_models WHERE id=? FOR UPDATE", model);
        db.queryForList("SELECT id FROM maturity_levels WHERE maturity_model_id=? ORDER BY id FOR UPDATE", model);
        db.queryForList("SELECT id FROM dimensions WHERE maturity_model_id=? ORDER BY id FOR UPDATE", model);
        db.queryForList("SELECT m.id FROM modules m JOIN dimensions d ON d.id=m.dimension_id WHERE d.maturity_model_id=? ORDER BY m.id FOR UPDATE OF m", model);
        db.queryForList("SELECT p.id FROM practices p JOIN modules m ON m.id=p.module_id JOIN dimensions d ON d.id=m.dimension_id WHERE d.maturity_model_id=? ORDER BY p.id FOR UPDATE OF p", model);
        db.queryForList("SELECT q.id FROM questions q JOIN practices p ON p.id=q.practice_id JOIN modules m ON m.id=p.module_id JOIN dimensions d ON d.id=m.dimension_id WHERE d.maturity_model_id=? ORDER BY q.id FOR UPDATE OF q", model);
        db.queryForList("SELECT r.id FROM dimension_mapping_rules r JOIN dimensions d ON d.id=r.dimension_id WHERE d.maturity_model_id=? ORDER BY r.id FOR UPDATE OF r", model);
        afterInputsLocked.accept(id);
    }

    private void write(long id, JsonNode result) {
        // JSON recordset uses the database's native types; only whitelisted score fields are updated.
        String assignments = FIELDS.stream().map(field -> field + "=v." + field).collect(java.util.stream.Collectors.joining(","));
        db.update("UPDATE assessments a SET " + assignments + " FROM jsonb_populate_record(NULL::assessments,?::jsonb) v WHERE a.id=?", result.toString(), id);
        db.update("DELETE FROM dimension_results WHERE assessment_id=?", id);
        for (var dimension : result.path("dimensions")) {
            if (!dimension.hasNonNull("id")) throw new IllegalStateException("Dimension identity missing; manual review required");
            ObjectNode value = ((ObjectNode)dimension).deepCopy(); value.put("assessment_id", id);
            String fields = String.join(",", DIM_FIELDS) + ",assessment_id";
            db.update("INSERT INTO dimension_results(" + fields + ") SELECT " + fields + " FROM jsonb_populate_record(NULL::dimension_results,?::jsonb)", value.toString());
        }
    }

    private ObjectNode entry(JsonNode report, long id) { for (var item : report.path("records")) if (item.path("id").asLong() == id) return (ObjectNode)item; throw new IllegalArgumentException("Assessment absent from reviewed report"); }
    private String database() { return db.queryForObject("SELECT current_database() || '@' || COALESCE(inet_server_addr()::text,'local') || ':' || COALESCE(inet_server_port()::text,'socket') || '/' || current_schema()", String.class); }
    private ObjectNode row(String sql, long id) { String value = db.queryForObject(sql, String.class, id); if (value == null) throw new IllegalStateException("Original record missing"); return (ObjectNode)parse(value); }
    private JsonNode parse(String text) { try { return json.readTree(text); } catch (Exception e) { throw new IllegalArgumentException("Invalid scoring JSON", e); } }
    private <T> T convert(JsonNode value, Class<T> type) { return value == null || value.isNull() ? null : json.convertValue(value, type); }
    private static Double number(JsonNode node) { return node == null || node.isNull() ? null : node.asDouble(); }
    private static boolean equivalent(JsonNode left, JsonNode right) { return ScoringIdentity.hash(left).equals(ScoringIdentity.hash(right)); }
    private String safeReason(RuntimeException error) { return error instanceof IllegalStateException ? error.getMessage() : error.getClass().getSimpleName() + ": replay requires investigation"; }
    public static String codeFingerprint() {
        try {
            Path root = Path.of(ScoringRepairTool.class.getProtectionDomain().getCodeSource().getLocation().toURI());
            if (!Files.isDirectory(root)) throw new IllegalStateException("Run offline tool from compiled class directory");
            ObjectNode hashes = new ObjectMapper().createObjectNode();
            try (var files = Files.walk(root)) { for (var file : files.filter(p -> p.toString().endsWith(".class")).sorted().toList())
                hashes.put(root.relativize(file).toString(), java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(file)))); }
            return ScoringIdentity.hash(hashes);
        } catch (Exception e) { throw new IllegalStateException("Cannot fingerprint executable code",e); }
    }
    @Override public void close() { factory.close(); }

    public static void main(String[] args) throws Exception {
        if (args.length < 2) throw new IllegalArgumentException("report OUTPUT [ids] | apply|rollback REPORT HASH DATABASE ids");
        String url = Objects.requireNonNull(System.getenv("SCORING_DB_URL"), "SCORING_DB_URL required");
        var source = new DriverManagerDataSource(url, System.getenv().getOrDefault("SCORING_DB_USER", "postgres"), System.getenv().getOrDefault("SCORING_DB_PASSWORD", ""));
        try (var tool = new ScoringRepairTool(source)) {
            if (args[0].equals("report")) {
                var result = tool.report(args.length > 2 ? ids(args[2]) : Set.of());
                Files.writeString(Path.of(args[1]), tool.json.writerWithDefaultPrettyPrinter().writeValueAsString(result) + "\n", StandardOpenOption.CREATE_NEW);
                System.out.println("Read-only comparison saved: " + args[1] + "; hash=" + result.path("reportHash").asText());
            } else {
                if (args.length != 5) throw new IllegalArgumentException("Explicit reviewed report/hash/database/IDs required");
                var report = (ObjectNode)tool.json.readTree(Files.readString(Path.of(args[1])));
                if (args[0].equals("apply")) tool.apply(report,args[2],args[3],ids(args[4]));
                else if (args[0].equals("rollback")) tool.rollback(report,args[2],args[3],ids(args[4]));
                else throw new IllegalArgumentException("Unknown operation");
            }
        }
    }
    private static Set<Long> ids(String text) { return Arrays.stream(text.split(",")).map(Long::valueOf).collect(java.util.stream.Collectors.toCollection(TreeSet::new)); }
}
