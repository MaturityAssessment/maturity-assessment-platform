package com.master_thesis.maturity_assessment.organizations;

import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import java.util.List;
import static com.master_thesis.maturity_assessment.organizations.OrganizationContracts.*;

@RestController @RequestMapping("/api/v1/auth") @RequiredArgsConstructor
public class OrganizationPublicController {
    private final OrganizationService service;
    @GetMapping("/organizations") public List<Summary> directory(@RequestParam(defaultValue = "") String query) { return service.directory(query); }
    @GetMapping("/organization-invitations/{token}") public ResponseEntity<Invitation> preview(@PathVariable String token) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.preview(token));
    }
    @PostMapping("/organization-invitations/{token}/decline") public Invitation decline(@PathVariable String token) { return service.decline(token); }
}
