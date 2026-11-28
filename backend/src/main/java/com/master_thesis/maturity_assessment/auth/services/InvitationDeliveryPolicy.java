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

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void deliver(String email, Runnable send) {
        identities.invitations();
        if (users.findByEmailIgnoreCase(email).map(u -> u.getApprovalStatus() == UserApprovalStatus.REJECTED).orElse(false)) return;
        send.run();
    }
}
