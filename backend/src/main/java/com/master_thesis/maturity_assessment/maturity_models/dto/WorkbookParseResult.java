package com.master_thesis.maturity_assessment.maturity_models.dto;

import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
public class WorkbookParseResult {
    private boolean success;
    private String message;
    private MaturityModelDTO maturityModel;
    private java.util.List<WorkbookImportIssue> warningDetails = new java.util.ArrayList<>();
    private String errorDetails;
    private java.util.List<WorkbookImportIssue> issues = new java.util.ArrayList<>();
    private java.util.List<String> warnings = new java.util.ArrayList<>();
    private java.util.Map<String, WorkbookImportSource> sources = new java.util.LinkedHashMap<>();

    public WorkbookParseResult(boolean success, String message, MaturityModelDTO maturityModel, String errorDetails) {
        this.success = success;
        this.message = message;
        this.maturityModel = maturityModel;
        this.errorDetails = errorDetails;
    }
}
