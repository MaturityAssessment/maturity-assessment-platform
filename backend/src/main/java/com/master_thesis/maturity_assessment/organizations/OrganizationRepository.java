package com.master_thesis.maturity_assessment.organizations;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.*;

public interface OrganizationRepository extends JpaRepository<Organization, Long> {
    @Query("SELECT o FROM Organization o WHERE lower(trim(o.name)) = lower(trim(:name))")
    Optional<Organization> findByNormalizedName(@Param("name") String name);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Organization o WHERE o.id = :id")
    Optional<Organization> lock(@Param("id") Long id);
    @Query("SELECT o FROM Organization o WHERE o.closedAt IS NULL AND lower(o.name) LIKE lower(concat('%', :query, '%')) ORDER BY o.name")
    List<Organization> findByNameContainingIgnoreCaseOrderByNameAsc(String query, org.springframework.data.domain.Pageable pageable);
}
