package com.master_thesis.maturity_assessment.maturity_models.services;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import com.master_thesis.maturity_assessment.maturity_models.dto.*;
import com.master_thesis.maturity_assessment.maturity_models.models.*;
import java.util.*;

/** Resolve file-local keys once, translating every relationship into the platform document. */
final class WorkbookCodeMapping {
    static String generatedCode(String path, String name) {
        String[] parts = path.split("\\.");
        String prefix = switch (parts[parts.length - 2]) {
            case "dimensions" -> "D"; case "modules" -> "M"; case "practices" -> "P"; default -> "Q";
        };
        String initials = Arrays.stream(name.split("[^A-Za-z0-9]+")) .filter(s -> !s.isBlank()).limit(5)
                .map(s -> s.substring(0, 1).toUpperCase(Locale.ROOT)).reduce("", String::concat);
        return prefix + String.format(Locale.ROOT, "%02d", Integer.parseInt(parts[parts.length - 1]) + 1) + "_" + (initials.isBlank() ? "ITEM" : initials);
    }

    static void apply(MaturityModelDTO model, Map<String, String> codes, ObjectMapper mapper) {
        Map<String, String> full = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        for (int di = 0; di < model.getDimensions().size(); di++) {
            var d = model.getDimensions().get(di); String dp = "dimensions." + di, dn = codes.get(dp);
            full.put(d.getId(), dn);
            for (int mi = 0; mi < d.getModules().size(); mi++) {
                var m = d.getModules().get(mi); String mp = dp + ".modules." + mi, mn = dn + "." + codes.get(mp);
                String mo = d.getId() + "." + m.getCode(); full.put(mo, mn);
                for (int pi = 0; pi < m.getPractices().size(); pi++) {
                    var p = m.getPractices().get(pi); String pp = mp + ".practices." + pi, pn = mn + "." + codes.get(pp);
                    String po = mo + "." + p.getCode(); full.put(po, pn);
                    for (int qi = 0; qi < p.getQuestions().size(); qi++)
                        full.put(po + "." + p.getQuestions().get(qi).getCode(), pn + "." + codes.get(pp + ".questions." + qi));
                }
            }
        }
        if (model.getTargetProfiles() != null) {
            ObjectNode configuration = mapper.valueToTree(model.getTargetProfiles());
            for (JsonNode profile : configuration.path("profiles")) for (JsonNode value : profile.path("requirements")) {
                ObjectNode target = (ObjectNode) value;
                String oldDimension = target.path("dimensionCode").asText();
                if (target.hasNonNull("moduleCode")) {
                    String next = full.get(oldDimension + "." + target.path("moduleCode").asText());
                    String newDimension = full.get(oldDimension);
                    target.put("moduleCode", next.substring(newDimension.length() + 1));
                }
                target.put("dimensionCode", full.get(oldDimension));
            }
            model.setTargetProfiles(mapper.convertValue(configuration, TargetProfileConfiguration.class));
        }
        for (int di = 0; di < model.getDimensions().size(); di++) {
            var d = model.getDimensions().get(di); String dp = "dimensions." + di;
            Map<String, String> modules = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
            for (int mi = 0; mi < d.getModules().size(); mi++) modules.put(d.getModules().get(mi).getCode(), codes.get(dp + ".modules." + mi));
            d.setId(codes.get(dp));
            d.setConditionalGatingRules(rules(d.getConditionalGatingRules(), ConditionalGatingRule.class, full, mapper));
            d.setScoreLimits(rules(d.getScoreLimits(), ScoreLimit.class, full, mapper));
            for (int mi = 0; mi < d.getModules().size(); mi++) {
                var m = d.getModules().get(mi); String mp = dp + ".modules." + mi;
                m.setCode(codes.get(mp));
                m.setPrerequisiteModuleCodes(refs(m.getPrerequisiteModuleCodes(), modules));
                m.setCoRequisiteModuleCodes(refs(m.getCoRequisiteModuleCodes(), modules));
                m.setMutexModuleCodes(refs(m.getMutexModuleCodes(), modules));
                m.setReinforcesModuleCodes(refs(m.getReinforcesModuleCodes(), modules));
                m.setSubstitutesModuleCodes(refs(m.getSubstitutesModuleCodes(), modules));
                m.setConditionalGatingRules(rules(m.getConditionalGatingRules(), ConditionalGatingRule.class, full, mapper));
                m.setScoreLimits(rules(m.getScoreLimits(), ScoreLimit.class, full, mapper));
                for (int pi = 0; pi < m.getPractices().size(); pi++) {
                    var p = m.getPractices().get(pi); String pp = mp + ".practices." + pi;
                    Map<String, String> questions = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
                    for (int qi = 0; qi < p.getQuestions().size(); qi++) questions.put(p.getQuestions().get(qi).getCode(), codes.get(pp + ".questions." + qi));
                    p.setCode(codes.get(pp));
                    p.setConditionalGatingRules(rules(p.getConditionalGatingRules(), ConditionalGatingRule.class, full, mapper));
                    p.setScoreLimits(rules(p.getScoreLimits(), ScoreLimit.class, full, mapper));
                    if (p.getEvidenceRequirements() != null) for (var evidence : p.getEvidenceRequirements()) evidence.setQuestionCodes(refs(evidence.getQuestionCodes(), questions));
                    for (int qi = 0; qi < p.getQuestions().size(); qi++) {
                        var q = p.getQuestions().get(qi); q.setCode(codes.get(pp + ".questions." + qi));
                        if (q.getDependsOnQuestionCode() != null) q.setDependsOnQuestionCode(questions.get(q.getDependsOnQuestionCode()));
                        if (q.getBranchingRule() != null) q.setBranchingRule(mapper.convertValue(rewrite(mapper.valueToTree(q.getBranchingRule()), questions), BranchingRule.class));
                    }
                }
            }
        }
    }
    private static List<String> refs(List<String> values, Map<String, String> mapping) {
        return values == null ? null : values.stream().map(value -> mapping.getOrDefault(value, value)).toList();
    }
    private static <T> List<T> rules(List<T> rules, Class<T> type, Map<String, String> mapping, ObjectMapper mapper) {
        if (rules == null) return null;
        return rules.stream().map(rule -> mapper.convertValue(rewrite(mapper.valueToTree(rule), mapping), type)).toList();
    }
    private static JsonNode rewrite(JsonNode node, Map<String, String> mapping) {
        if (node.isObject()) {
            ObjectNode object = (ObjectNode) node;
            if (object.path("code").isTextual()) object.put("code", mapping.getOrDefault(object.get("code").textValue(), object.get("code").textValue()));
            if (object.path("codes").isArray()) {
                ArrayNode codes = (ArrayNode) object.get("codes");
                for (int i = 0; i < codes.size(); i++) if (codes.get(i).isTextual()) codes.set(i, TextNode.valueOf(mapping.getOrDefault(codes.get(i).textValue(), codes.get(i).textValue())));
            }
        }
        if (node.isContainerNode()) for (JsonNode child : node) rewrite(child, mapping);
        return node;
    }
}
