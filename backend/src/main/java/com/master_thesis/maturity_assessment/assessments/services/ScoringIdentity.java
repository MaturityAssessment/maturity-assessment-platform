package com.master_thesis.maturity_assessment.assessments.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.master_thesis.maturity_assessment.assessments.models.ScoringCalculationIdentity;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Id;
import java.beans.Introspector;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

/** Stable, personal-data-free identity. Hashes never substitute for preserving original inputs. */
public final class ScoringIdentity {
    public static final String VERSION = "exact-normalized-hierarchy-v2";
    private static final Set<String> CHILDREN = Set.of("levels", "dimensions", "modules", "practices", "questions", "mappingRules");
    private ScoringIdentity() {}

    public static ScoringCalculationIdentity identify(ObjectMapper json, MaturityModel model,
                                                      Map<String, Object> answers, Map<String, Double> scores,
                                                      Map<Long, ?> answerIdentities, Set<String> overrides) {
        var definition = definition(json, model);
        ObjectNode inputs = json.createObjectNode();
        inputs.set("definition", definition);
        inputs.set("answers", json.valueToTree(answers));
        inputs.set("scores", json.valueToTree(scores));
        inputs.set("answerIdentities", json.valueToTree(answerIdentities));
        inputs.set("overrideKeys", json.valueToTree(new TreeSet<>(overrides)));
        return new ScoringCalculationIdentity(VERSION, hash(definition), hash(inputs));
    }

    /** Column/collection whitelist excludes entity back-references and creator attribution. */
    static JsonNode definition(ObjectMapper json, Object entity) {
        if (entity == null) return json.nullNode();
        ObjectNode result = json.createObjectNode();
        try {
            Map<String, java.lang.reflect.Method> readers = new HashMap<>();
            for (var property : Introspector.getBeanInfo(entity.getClass()).getPropertyDescriptors())
                readers.put(property.getName(), property.getReadMethod());
            Class<?> type = entity.getClass();
            while (type != Object.class) {
                for (var field : type.getDeclaredFields()) {
                    String name = field.getName();
                    if (name.startsWith("creator") || name.equals("createdAt") || name.equals("updatedAt")) continue;
                    boolean children = CHILDREN.contains(name);
                    if (!children && !field.isAnnotationPresent(Column.class) && !field.isAnnotationPresent(Id.class)
                            && !field.isAnnotationPresent(ElementCollection.class)) continue;
                    var reader = readers.get(name);
                    if (reader == null) continue;
                    Object value = reader.invoke(entity);
                    if (children && value instanceof Collection<?> values) {
                        var array = json.createArrayNode();
                        for (var child : values) array.add(definition(json, child));
                        result.set(name, array);
                    } else result.set(name, json.valueToTree(value));
                }
                type = type.getSuperclass();
            }
            if (entity instanceof com.master_thesis.maturity_assessment.maturity_models.models.Question question)
                result.set("dependsOnQuestionId", json.valueToTree(question.getDependsOnQuestion() == null ? null : question.getDependsOnQuestion().getId()));
            return result;
        } catch (ReflectiveOperationException | java.beans.IntrospectionException exception) {
            throw new IllegalStateException("Cannot identify scoring definition", exception);
        }
    }

    public static String hash(JsonNode value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(canonical(value).toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (java.security.NoSuchAlgorithmException exception) { throw new IllegalStateException(exception); }
    }

    private static JsonNode canonical(JsonNode value) {
        if (value.isObject()) {
            var sorted = com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.objectNode();
            var names = new TreeSet<String>(); value.fieldNames().forEachRemaining(names::add);
            for (String name : names) sorted.set(name, canonical(value.get(name)));
            return sorted;
        }
        if (value.isArray()) {
            var array = com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.arrayNode();
            value.forEach(child -> array.add(canonical(child))); return array;
        }
        if (value.isNumber()) return com.fasterxml.jackson.databind.node.DecimalNode.valueOf(value.decimalValue().stripTrailingZeros());
        return value;
    }
}
