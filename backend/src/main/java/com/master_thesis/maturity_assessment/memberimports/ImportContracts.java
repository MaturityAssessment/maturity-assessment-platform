package com.master_thesis.maturity_assessment.memberimports;

import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.*;

public final class ImportContracts {
    private ImportContracts() {}
    public record Row(int rowNumber, String name, String email, boolean requestedAdmin, String action,
                      List<String> syntaxErrors, List<String> errors, Long expectedAccountId, String expectedState,
                      Long resultAccountId, String membership, String delivery) {}
    public record Batch(UUID id, UUID previousBatchId, String origin, Long organizationId, String organizationName,
                        long initiatorId, String initiatorName, long revision, String status, Long consentActorId,
                        Instant consentAt, Long decisionActorId, Instant decisionAt, String decisionReason,
                        Instant createdAt, List<String> errors, List<Row> rows) {
        public long createCount() { return rows.stream().filter(r -> r.action().equals("CREATE")).count(); }
        public boolean valid() { return errors.isEmpty() && rows.stream().allMatch(r -> r.errors().isEmpty()); }
    }
    public record Revision(@NotNull @Positive Long revision) {}
    public record BatchCount(String status, String origin, long count) {}
    public record Accept(@NotNull @Positive Long revision, @NotNull UUID operationKey) {}
    public record Reject(@NotNull @Positive Long revision, @NotBlank @Size(max=1000) String reason) {}
    public record Workbook(List<Row> rows, List<String> errors, String digest) {}
}
