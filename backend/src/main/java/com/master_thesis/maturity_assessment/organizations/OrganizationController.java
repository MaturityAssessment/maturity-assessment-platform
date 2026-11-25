package com.master_thesis.maturity_assessment.organizations;

import com.master_thesis.maturity_assessment.auth.models.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import static com.master_thesis.maturity_assessment.organizations.OrganizationContracts.*;

@RestController @RequestMapping("/api/v1/organizations") @RequiredArgsConstructor
public class OrganizationController {
    @org.springframework.web.bind.annotation.ModelAttribute
    public void privateResponse(jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
    }

    private final OrganizationService service;
    @GetMapping("/me") public Account account(@AuthenticationPrincipal User actor) { return service.account(actor); }
    @PutMapping("/me/role") public Account role(@AuthenticationPrincipal User actor, @Valid @RequestBody Role role) { return service.ownRole(actor, role.informativeRole()); }
    @PutMapping("/me") public Summary details(@AuthenticationPrincipal User actor, @Valid @RequestBody Details details) { return service.details(actor, details.name()); }
    @GetMapping("/me/members") public List<Member> members(@AuthenticationPrincipal User actor) { return service.members(actor); }
    @PatchMapping("/me/members/{id}") public Member change(@AuthenticationPrincipal User actor, @PathVariable Long id, @Valid @RequestBody MemberChange change) { return service.changeMember(actor, id, change); }
    @GetMapping("/me/invitations") public List<Invitation> invitations(@AuthenticationPrincipal User actor) { return service.invitations(actor); }
    @PostMapping("/me/invitations") public ResponseEntity<Invitation> invite(@AuthenticationPrincipal User actor, @Valid @RequestBody Invite invite) { return ResponseEntity.status(201).body(service.invite(actor, invite.email())); }
    @PostMapping("/me/invitations/{id}/revoke") public Invitation revoke(@AuthenticationPrincipal User actor, @PathVariable Long id) { return service.revoke(actor, id); }
    @PostMapping("/invitations/{token}/accept") public Invitation accept(@AuthenticationPrincipal User actor, @PathVariable String token) { return service.accept(actor, token); }
}
