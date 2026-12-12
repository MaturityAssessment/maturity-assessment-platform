package com.master_thesis.maturity_assessment.campaigns.services;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import org.springframework.http.HttpStatus;
import java.util.UUID;

/** Shared adapter for plan 05. Caller holds identity, organization, campaign and user locks. */
@Service @RequiredArgsConstructor
@Transactional(propagation=Propagation.MANDATORY)
public class CampaignManagerTransfer {
    private final JdbcTemplate db;
    public boolean eligible(long userId) {
        return Boolean.TRUE.equals(db.queryForObject("""
            SELECT EXISTS(SELECT 1 FROM users u JOIN organizations o ON o.id=u.organization_id
            WHERE u.id=? AND u.role IN ('CURATOR','ADMIN') AND u.approval_status='APPROVED' AND u.organization_access='ACTIVE'
              AND NOT u.password_change_required AND NOT u.profile_completion_required
              AND (u.temporary_password_expires_at IS NULL OR u.temporary_password_expires_at>now()) AND o.closed_at IS NULL)
            """,Boolean.class,userId));
    }
    public void transfer(long campaignId, long previousManagerId, long managerId, long actorId, UUID operationId) {
        if (!eligible(managerId)) throw new CodedResponseStatusException(HttpStatus.CONFLICT,"DELETION_REPLACEMENT_INVALID","Select an eligible replacement for every campaign.");
        db.update("""
            INSERT INTO campaign_manager_changes(id,campaign_id_snapshot,operation_id,previous_manager_id_snapshot,
              previous_manager_name_snapshot,manager_id_snapshot,manager_name_snapshot,actor_user_id_snapshot,actor_name_snapshot)
            SELECT ?,c.id,?,c.created_by_user_id,old.name,u.id,u.name,actor.id,actor.name
            FROM campaigns c JOIN users old ON old.id=c.created_by_user_id JOIN users u ON u.id=? JOIN users actor ON actor.id=?
            WHERE c.id=? AND c.created_by_user_id=?
            """,UUID.randomUUID(),operationId,managerId,actorId,campaignId,previousManagerId);
        if(db.update("UPDATE campaigns SET created_by_user_id=?,updated_at=now() WHERE id=? AND created_by_user_id=?",managerId,campaignId,previousManagerId)!=1)
            throw new CodedResponseStatusException(HttpStatus.CONFLICT,"DELETION_PREVIEW_STALE","Review the updated deletion impact.");
    }
}
