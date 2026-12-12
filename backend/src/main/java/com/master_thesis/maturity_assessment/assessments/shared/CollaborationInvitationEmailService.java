package com.master_thesis.maturity_assessment.assessments.shared;
import com.master_thesis.maturity_assessment.campaigns.email.CampaignMailProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.*;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.*;
@Service @RequiredArgsConstructor @Slf4j
public class CollaborationInvitationEmailService {
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.InvitationDeliveryPolicy delivery;
    private final JavaMailSender sender;
    private final CampaignMailProperties properties;
    @Async @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void send(CollaborationInvitationMail invitation) {
        if (!properties.isEnabled() || properties.getFrom() == null || properties.getFrom().isBlank()) return;
        SimpleMailMessage mail = new SimpleMailMessage(); mail.setFrom(properties.getFrom()); mail.setTo(invitation.email());
        mail.setSubject("Assessment collaboration invitation");
        mail.setText(invitation.invitingOrganizationName() + " has invited you to collaborate on " + java.util.Objects.toString(invitation.assessmentName(), "an assessment")
            + ". Sign in with your own organization account and accept the invitation on your Dashboard.\n\n" + invitation.url()
            + "\n\nPlatform approval and active access in your own organization are required.");
        try { delivery.deliverInvitation("collaboration", invitation.invitationId(), invitation.recipientUserId(), invitation.email(), () -> sender.send(mail)); } catch (MailException e) { log.warn("Assessment invitation delivery failed; the invitation remains available on the recipient Dashboard."); }
    }
}
