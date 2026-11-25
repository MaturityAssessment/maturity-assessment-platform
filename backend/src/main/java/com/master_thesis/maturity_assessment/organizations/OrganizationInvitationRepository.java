package com.master_thesis.maturity_assessment.organizations;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.*;

public interface OrganizationInvitationRepository extends JpaRepository<OrganizationInvitation, Long> {
    Optional<OrganizationInvitation> findByTokenHash(String hash);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM OrganizationInvitation i WHERE i.tokenHash = :hash")
    Optional<OrganizationInvitation> lockByHash(@Param("hash") String hash);
    List<OrganizationInvitation> findByOrganizationIdOrderByCreatedAtDesc(Long id);
    List<OrganizationInvitation> findByOrganizationIdAndEmailAndStatus(Long id, String email, OrganizationInvitation.Status status);
}
