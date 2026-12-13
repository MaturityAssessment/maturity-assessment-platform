package com.master_thesis.maturity_assessment.assessments.dto;

/** Identity captured when the respondent last saved a change to this question. */
public record QuestionLastEditor(Long userId, String name) {}
