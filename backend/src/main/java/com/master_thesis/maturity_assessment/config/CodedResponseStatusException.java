package com.master_thesis.maturity_assessment.config;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** A stable client remedy while preserving the operation's HTTP status and diagnostics. */
public class CodedResponseStatusException extends ResponseStatusException {
    private final String errorCode;

    public CodedResponseStatusException(HttpStatus status, String errorCode, String reason) {
        super(status, reason);
        this.errorCode = errorCode;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
