package com.master_thesis.maturity_assessment.organizations;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "organizations")
@Getter @Setter
public class Organization {
    private java.time.Instant closedAt;
    private Long closedByUserIdSnapshot;
    private java.util.UUID closureOperationId;

    public boolean isClosed() { return closedAt != null; }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 255)
    private String name;
    @Column(name = "normalized_name", nullable = false, unique = true, insertable = false, updatable = false,
        columnDefinition = "varchar(255) generated always as (lower(btrim(name))) stored")
    private String normalizedName;
}
