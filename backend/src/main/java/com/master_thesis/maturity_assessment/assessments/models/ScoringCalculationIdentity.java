package com.master_thesis.maturity_assessment.assessments.models;

/** Identity of the definition and adopted inputs used for a persisted calculation. */
public record ScoringCalculationIdentity(String version, String modelFingerprint, String inputFingerprint) {}
