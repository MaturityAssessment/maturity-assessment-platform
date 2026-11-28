package com.master_thesis.maturity_assessment.maturity_models.dto;

/** A failure to interpret a workbook, rather than an editable model validation issue. */
public record WorkbookImportIssue(String code, String sheet, Integer row, String column,
                                  String cell, String field, String value, String message) {}
