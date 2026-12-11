package com.master_thesis.maturity_assessment.operations;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import lombok.Getter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Durable outcome identity only; never cache credentials, tokens or viewer permissions. */
@Entity @Getter
@Table(name="platform_operation_records", uniqueConstraints=@UniqueConstraint(columnNames={
    "actor_user_id_snapshot", "route", "target_type", "target_id_snapshot", "operation_key"}))
public class PlatformOperationRecord {
    @Id private UUID id;
    @Column(nullable=false) private Long actorUserIdSnapshot;
    @Column(nullable=false) private String route;
    @Column(nullable=false, length=64) private String targetType;
    @Column(nullable=false) private Long targetIdSnapshot;
    @Column(nullable=false) private UUID operationKey;
    @Column(nullable=false, length=64) private String requestDigest;
    @JdbcTypeCode(SqlTypes.JSON) @Column(nullable=false, columnDefinition="jsonb") private Map<String,Long> resultIds;
    @org.hibernate.annotations.ColumnDefault("now()") @Column(nullable=false) private Instant createdAt;
}
