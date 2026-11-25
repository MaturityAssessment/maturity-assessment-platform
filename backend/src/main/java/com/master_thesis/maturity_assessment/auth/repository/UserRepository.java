package com.master_thesis.maturity_assessment.auth.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.master_thesis.maturity_assessment.auth.models.User;

import jakarta.persistence.LockModeType;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    java.util.List<User> findByOrganizationIdOrderByNameAscIdAsc(Long organizationId);

    long countByOrganizationIdAndOrganizationAdministratorTrueAndOrganizationAccessAndApprovalStatus(
        Long id, com.master_thesis.maturity_assessment.organizations.OrganizationAccess access,
        com.master_thesis.maturity_assessment.auth.models.UserApprovalStatus approval);

    User findByEmail(String email);

    @Query("SELECT CASE WHEN count(u) > 0 THEN true ELSE false END FROM User u WHERE lower(trim(u.email)) = lower(trim(:email))")
    boolean existsByEmailIgnoreCase(@Param("email") String email);

    @Query("SELECT u FROM User u WHERE lower(trim(u.email)) = lower(trim(:email))")
    Optional<User> findByEmailIgnoreCase(@Param("email") String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM User u WHERE u.id = :id")
    Optional<User> findByIdForUpdate(@Param("id") Long id);
}
