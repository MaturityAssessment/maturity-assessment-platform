package com.master_thesis.maturity_assessment.maturity_models.services;

import com.master_thesis.maturity_assessment.config.IllegalOperationException;
import com.master_thesis.maturity_assessment.maturity_models.dto.*;
import java.util.*;
import java.util.function.Consumer;

/** Logical identity is independent of public code, row order, parent and database ID. */
public final class ElementIdentities {
    public static final class IdentityException extends IllegalOperationException {
        public final String path;
        public final String key;
        IdentityException(Element element) {
            super("INVALID_ELEMENT_IDENTITY", "Element identity '" + element.key
                    + "' is duplicated or does not belong to this source version and element type. Keep exported identities unchanged; clear the identity for a new element.");
            path = element.path; key = element.key;
        }
    }
    record Element(String kind, String key, String path, Consumer<String> assign) {}
    static List<Element> elements(MaturityModelDTO model) {
        List<Element> elements = new ArrayList<>();
        for (var d : model.getDimensions() == null ? List.<DimensionDTO>of() : model.getDimensions()) {
            String dp = "dimensions." + model.getDimensions().indexOf(d);
            elements.add(new Element("dimension", d.getElementKey(), dp, d::setElementKey));
            for (var m : d.getModules() == null ? List.<ModuleDTO>of() : d.getModules()) {
                String mp = dp + ".modules." + d.getModules().indexOf(m);
                elements.add(new Element("module", m.getElementKey(), mp, m::setElementKey));
                for (var p : m.getPractices() == null ? List.<PracticeDTO>of() : m.getPractices()) {
                    String pp = mp + ".practices." + m.getPractices().indexOf(p);
                    elements.add(new Element("practice", p.getElementKey(), pp, p::setElementKey));
                    for (var q : p.getQuestions() == null ? List.<QuestionDTO>of() : p.getQuestions())
                        elements.add(new Element("question", q.getElementKey(), pp + ".questions." + p.getQuestions().indexOf(q), q::setElementKey));
                }
            }
        }
        return elements;
    }
    static void newModel(MaturityModelDTO model) { elements(model).forEach(e -> e.assign.accept(UUID.randomUUID().toString())); }
    static void version(MaturityModelDTO model, MaturityModelDTO source, boolean assignNew) {
        Map<String, String> available = new HashMap<>();
        for (var e : elements(source)) if (e.key != null) available.put(e.key, e.kind);
        Set<String> seen = new HashSet<>();
        for (var e : elements(model)) {
            if (e.key == null || e.key.isBlank()) { if (assignNew) e.assign.accept(UUID.randomUUID().toString()); continue; }
            if (!e.kind.equals(available.get(e.key)) || !seen.add(e.key))
                throw new IdentityException(e);
        }
    }
}
