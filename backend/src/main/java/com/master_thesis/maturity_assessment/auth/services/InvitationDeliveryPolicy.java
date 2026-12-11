package com.master_thesis.maturity_assessment.auth.services;

import com.master_thesis.maturity_assessment.auth.models.UserApprovalStatus;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

/** Recheck asynchronous delivery after commit; rejection may have overtaken the event. */
@Service @RequiredArgsConstructor
public class InvitationDeliveryPolicy {
    private final AccountIdentityLock identities;
    private final UserRepository users;
    private final org.springframework.jdbc.core.JdbcTemplate db;

    /** Recheck the exact invitation and original recipient after commit, including after email reuse. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void deliverInvitation(String kind, Long invitationId, Long recipientId, String email, Runnable send) {
        identities.invitations();
        if(invitationId==null)return;
        String sql=switch(kind) {
            case "organization" -> "SELECT count(*) FROM organization_invitations i JOIN organizations o ON o.id=i.organization_id WHERE i.id=? AND i.status='PENDING' AND i.expires_at>now() AND o.closed_at IS NULL";
            case "collaboration" -> "SELECT count(*) FROM assessment_collaboration_grants i JOIN assessments a ON a.id=i.assessment_id JOIN organizations o ON o.id=a.assessed_organization_id LEFT JOIN organizations guest ON guest.id=i.organization_id WHERE i.id=? AND i.status='PENDING' AND i.expires_at>now() AND o.closed_at IS NULL AND (i.organization_id IS NULL OR guest.closed_at IS NULL)";
            case "campaign" -> "SELECT count(*) FROM campaign_participants i JOIN campaigns c ON c.id=i.campaign_id JOIN users manager ON manager.id=c.created_by_user_id JOIN organizations host ON host.id=manager.organization_id LEFT JOIN organizations o ON o.id=i.organization_id WHERE i.id=? AND c.kind='ORGANIZATION' AND c.finalized_at IS NULL AND i.included AND i.invitation_status='PENDING' AND host.closed_at IS NULL AND (i.organization_id IS NULL OR o.closed_at IS NULL)";
            default -> throw new IllegalArgumentException("Unknown invitation kind");
        };
        if(db.queryForObject(sql,Long.class,invitationId)!=1)return;
        var recipient=users.findByEmailIgnoreCase(email);
        if(recipientId!=null && (recipient.isEmpty() || !recipientId.equals(recipient.get().getId())))return;
        if(recipient.map(u->u.getApprovalStatus()==UserApprovalStatus.REJECTED || u.getOrganization().isClosed()).orElse(false))return;
        send.run();
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void deliver(String email, Runnable send) {
        identities.invitations();
        if (users.findByEmailIgnoreCase(email).map(u -> u.getApprovalStatus() == UserApprovalStatus.REJECTED).orElse(false)) return;
        send.run();
    }
}
