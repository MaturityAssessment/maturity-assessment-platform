package com.master_thesis.maturity_assessment.auth.dto;

import jakarta.validation.constraints.NotNull;

public record UpdateHelpTourPreferencesRequest(@NotNull Boolean recommendationsEnabled) {
}
