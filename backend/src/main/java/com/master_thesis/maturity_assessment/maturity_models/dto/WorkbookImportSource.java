package com.master_thesis.maturity_assessment.maturity_models.dto;

import java.util.Map;

/** Original worksheet location, keyed by editor property name. */
public record WorkbookImportSource(String sheet, int row, Map<String, String> cells) {}
