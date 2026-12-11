package com.master_thesis.maturity_assessment.organizations;

import com.master_thesis.maturity_assessment.campaigns.email.CampaignMailProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.*;

@Service @RequiredArgsConstructor @Slf4j
public class OrganizationInvitationEmailService {
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.InvitationDeliveryPolicy delivery;
    private final JavaMailSender mailSender;
    private final CampaignMailProperties properties;
    @Async @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void send(OrganizationInvitationMail invitation) {
        if (!properties.isEnabled() || properties.getFrom() == null || properties.getFrom().isBlank()) return;
        SimpleMailMessage mail = new SimpleMailMessage(); mail.setFrom(properties.getFrom().trim()); mail.setTo(invitation.email());
        mail.setSubject("Organization membership invitation");
        mail.setText("You have been invited to join " + invitation.organizationName() + ".\n\n" + invitation.url()
            + "\n\nUse the invited email address. Platform account approval is also required. This invitation cannot change an existing account's organization.");
        try { delivery.deliverInvitation("organization", invitation.invitationId(), invitation.recipientUserId(), invitation.email(), () -> mailSender.send(mail)); }
        catch (MailException e) { log.warn("Organization invitation delivery failed for invitation recipient; the administrator can copy or reissue the link."); }
    }
}
