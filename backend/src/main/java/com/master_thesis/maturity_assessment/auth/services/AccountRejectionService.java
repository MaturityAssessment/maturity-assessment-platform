package com.master_thesis.maturity_assessment.auth.services;

import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.organizations.OrganizationService;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;

@Service @RequiredArgsConstructor
public class AccountRejectionService {
    private final AccountIdentityLock identities;
    private final UserRepository users;
    private final OrganizationService organizations;
    private final RefreshTokenService tokens;
    private final EntityManager entities;

    @Transactional
    public void reject(Long id, Long administratorId) {
        identities.rejection();
        if (id.equals(administratorId)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You cannot reject your own account.");
        organizations.guardAccountRemoval(id);
        User user = users.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        entities.refresh(user);
        if (user.getApprovalStatus() == UserApprovalStatus.REJECTED) return;
        if (user.getApprovalStatus() != UserApprovalStatus.PENDING)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only pending registrations can be rejected.");
        Instant now = Instant.now();
        user.setApprovalStatus(UserApprovalStatus.REJECTED);
        user.setRejectedAt(now); user.setRejectedByUserId(administratorId);
        user.setPasswordVersion(user.getPasswordVersion() + 1);
        tokens.revokeAllUserTokens(user);
        users.flush();
        // Keep targets, account bindings and delivery recipients. Never detach an established identity.
        entities.createNativeQuery("""
            UPDATE campaign_participants SET recipient_rejected=true,
                user_id=COALESCE(user_id,:id),
                invitation_status=CASE WHEN invitation_status='PENDING' THEN 'ACCOUNT_REJECTED' ELSE invitation_status END,
                resolved_at=CASE WHEN invitation_status='PENDING' THEN :now ELSE resolved_at END, updated_at=:now
            WHERE campaign_id IN (SELECT id FROM campaigns WHERE kind='ORGANIZATION') AND organization_id IS NULL AND (user_id=:id OR (user_id IS NULL AND lower(btrim(email))=:email))
            """).setParameter("id", id).setParameter("email", user.getEmail().trim().toLowerCase(java.util.Locale.ROOT))
            .setParameter("now", now).executeUpdate();
        entities.createNativeQuery("""
            UPDATE assessment_collaboration_grants SET status='ACCOUNT_REJECTED', recipient_user_id=COALESCE(recipient_user_id,:id)
            WHERE organization_id IS NULL AND (recipient_user_id=:id OR (recipient_user_id IS NULL AND lower(btrim(email))=:email)) AND status='PENDING'
            """).setParameter("id",id).setParameter("email", user.getEmail().trim().toLowerCase(java.util.Locale.ROOT)).executeUpdate();
        entities.createNativeQuery("""
            UPDATE organization_invitations SET status='ACCOUNT_REJECTED', resolved_at=:now, recipient_user_id=COALESCE(recipient_user_id,:id)
            WHERE (recipient_user_id=:id OR (recipient_user_id IS NULL AND lower(btrim(email))=:email)) AND status='PENDING'
            """).setParameter("id",id).setParameter("email", user.getEmail().trim().toLowerCase(java.util.Locale.ROOT)).setParameter("now", now).executeUpdate();
    }
}
