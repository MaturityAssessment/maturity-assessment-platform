package com.master_thesis.maturity_assessment.maturity_models.dto;

import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Data
@NoArgsConstructor
public class MaturityModelEditorImportResponse {
    private boolean success;
    private String message;
    private MaturityModelEditorDTO document;
    private List<String> warnings = new ArrayList<>();
    private java.util.List<WorkbookImportIssue> warningDetails = new java.util.ArrayList<>();
    private String errorDetails;
    private List<WorkbookImportIssue> issues = new ArrayList<>();
    private java.util.Map<String, WorkbookImportSource> sources = new java.util.LinkedHashMap<>();

    public MaturityModelEditorImportResponse(boolean success, String message, MaturityModelEditorDTO document,
                                            List<String> warnings, String errorDetails) {
        this.success = success;
        this.message = message;
        this.document = document;
        this.warnings = warnings;
        this.errorDetails = errorDetails;
    }
}
