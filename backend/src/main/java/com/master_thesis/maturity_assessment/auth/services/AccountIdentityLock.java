package com.master_thesis.maturity_assessment.auth.services;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Acquire before organization/campaign/assessment/user locks, for the entire transaction.
 * Invitation writers may run concurrently. Rejection waits for those writers and
 * excludes new ones until every personal request has been closed. Registration
 * also takes the exclusive barrier to bind outstanding email-only invitations.
 */
@Component @RequiredArgsConstructor
@Transactional(propagation = Propagation.MANDATORY)
public class AccountIdentityLock {
    private static final long KEY = 7263491281L;
    private final EntityManager entities;

    public void invitations() {
        entities.createNativeQuery("SELECT pg_advisory_xact_lock_shared(" + KEY + ")").getSingleResult();
    }

    public void rejection() {
        entities.createNativeQuery("SELECT pg_advisory_xact_lock(" + KEY + ")").getSingleResult();
    }

    public void registration() { rejection(); }

    public void existingAccount(Long id) {
        invitations();
        java.util.List<?> organizationIds = entities.createNativeQuery("SELECT organization_id FROM users WHERE id=:id")
            .setParameter("id",id).getResultList();
        if (organizationIds.isEmpty()) throw new org.springframework.web.server.ResponseStatusException(
            org.springframework.http.HttpStatus.UNAUTHORIZED,"Account unavailable.");
        if (entities.createNativeQuery("SELECT id FROM organizations WHERE id=:id AND closed_at IS NULL FOR SHARE")
                .setParameter("id",organizationIds.getFirst()).getResultList().isEmpty())
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED,"Account unavailable.");
    }

    public void bindRegistration(com.master_thesis.maturity_assessment.auth.models.User user, String invitationHash) {
        String email=user.getEmail().trim().toLowerCase(java.util.Locale.ROOT);
        entities.createNativeQuery("UPDATE campaign_participants SET user_id=:id WHERE organization_id IS NULL AND user_id IS NULL AND acceptor_user_id_snapshot IS NULL AND invitation_status='PENDING' AND lower(btrim(email))=:email")
            .setParameter("id",user.getId()).setParameter("email",email).executeUpdate();
        entities.createNativeQuery("UPDATE assessment_collaboration_grants SET recipient_user_id=:id WHERE organization_id IS NULL AND recipient_user_id IS NULL AND status='PENDING' AND lower(btrim(email))=:email")
            .setParameter("id",user.getId()).setParameter("email",email).executeUpdate();
        entities.createNativeQuery("UPDATE organization_invitations SET recipient_user_id=:id WHERE recipient_user_id IS NULL AND lower(btrim(email))=:email AND (status='PENDING' OR (status='ACCEPTED' AND token_hash=:hash))")
            .setParameter("id",user.getId()).setParameter("email",email).setParameter("hash",invitationHash==null ? "" : invitationHash).executeUpdate();
    }

    /** Legacy invitations without a known identity cannot follow an address to another person. */
    public void closeUnboundInvitations(String address) {
        String email=address.trim().toLowerCase(java.util.Locale.ROOT);
        entities.createNativeQuery("UPDATE campaign_participants SET invitation_status='REVOKED', resolved_at=now() WHERE user_id IS NULL AND lower(btrim(email))=:email AND invitation_status='PENDING'")
            .setParameter("email",email).executeUpdate();
        entities.createNativeQuery("UPDATE assessment_collaboration_grants SET status='REVOKED' WHERE recipient_user_id IS NULL AND organization_id IS NULL AND lower(btrim(email))=:email AND status='PENDING'")
            .setParameter("email",email).executeUpdate();
        entities.createNativeQuery("UPDATE organization_invitations SET status='REVOKED', resolved_at=now() WHERE recipient_user_id IS NULL AND lower(btrim(email))=:email AND status='PENDING'")
            .setParameter("email",email).executeUpdate();
    }
}
