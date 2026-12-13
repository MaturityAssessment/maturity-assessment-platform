package com.master_thesis.maturity_assessment.assessments.controllers;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.assessments.dto.*;
import com.master_thesis.maturity_assessment.assessments.services.SharedAssessmentService;
import com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.*;
import com.master_thesis.maturity_assessment.auth.models.User;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.util.List;

@RestController @RequestMapping("/api/v1/assessments") @RequiredArgsConstructor @CrossOrigin(origins = "*")
public class SharedAssessmentController {
    private final SharedAssessmentService shared;
    private final ObjectMapper json;
    private static <T> ResponseEntity<T> response(T body) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body); }
    @GetMapping("/visible") public ResponseEntity<List<AssessmentResponse>> visible(@AuthenticationPrincipal User actor) { return response(shared.visible(actor)); }
    @PostMapping({"/organization", "/shared"}) public ResponseEntity<AssessmentResponse> create(@AuthenticationPrincipal User actor, @RequestBody Create request) { return response(shared.create(actor, request)); }
    @PostMapping("/{id}/convert-to-shared") public ResponseEntity<AssessmentResponse> convert(@PathVariable Long id, @AuthenticationPrincipal User actor) { return response(shared.convert(id, actor)); }
    @GetMapping("/{id}/collaboration") public ResponseEntity<State> state(@PathVariable Long id, @AuthenticationPrincipal User actor) { return response(shared.state(id, actor)); }
    @PutMapping({"/{id}/details", "/{id}/shared-details"}) public ResponseEntity<AssessmentResponse> metadata(@PathVariable Long id, @AuthenticationPrincipal User actor, @RequestBody Metadata request) { return response(shared.metadata(id, actor, request)); }
    @PutMapping("/{id}/modules/{moduleId}/assignees") public ResponseEntity<State> assign(@PathVariable Long id, @PathVariable Long moduleId, @AuthenticationPrincipal User actor, @RequestBody Assign request) { return response(shared.assign(id, moduleId, actor, request)); }
    @PutMapping("/{id}/module-assignment-mode") public ResponseEntity<ModeChanged> mode(@PathVariable Long id, @AuthenticationPrincipal User actor, @RequestBody AssignmentMode request) { return response(shared.assignmentMode(id, actor, request)); }
    @PostMapping("/{id}/collaboration-invitations") public ResponseEntity<Invitation> invite(@PathVariable Long id, @AuthenticationPrincipal User actor, @RequestBody Invite request) { return response(shared.invite(id, actor, request)); }
    @PostMapping("/{id}/collaboration-invitations/{grantId}/revoke") public ResponseEntity<Invitation> revoke(@PathVariable Long id, @PathVariable Long grantId, @AuthenticationPrincipal User actor) { return response(shared.revoke(id, grantId, actor)); }
    @GetMapping("/collaboration-invitations") public ResponseEntity<List<Invitation>> incoming(@AuthenticationPrincipal User actor) { return response(shared.incoming(actor)); }
    @PostMapping("/collaboration-invitations/{grantId}/accept") public ResponseEntity<Invitation> accept(@PathVariable Long grantId, @AuthenticationPrincipal User actor) { return response(shared.decide(grantId, actor, true)); }
    @PostMapping("/collaboration-invitations/{grantId}/decline") public ResponseEntity<Invitation> decline(@PathVariable Long grantId, @AuthenticationPrincipal User actor) { return response(shared.decide(grantId, actor, false)); }
    @PostMapping("/{id}/practices/{practiceId}/lease") public ResponseEntity<Lease> acquire(@PathVariable Long id, @PathVariable Long practiceId, @AuthenticationPrincipal User actor) { return response(shared.acquire(id, practiceId, actor)); }
    @PutMapping("/{id}/practices/{practiceId}/lease") public ResponseEntity<Lease> heartbeat(@PathVariable Long id, @PathVariable Long practiceId, @AuthenticationPrincipal User actor, @RequestBody Token token) { return response(shared.heartbeat(id, practiceId, actor, token)); }
    @PostMapping("/{id}/practices/{practiceId}/lease/release") public ResponseEntity<Void> release(@PathVariable Long id, @PathVariable Long practiceId, @AuthenticationPrincipal User actor, @RequestBody Token token) { shared.release(id, practiceId, actor, token); return response(null); }
    @PutMapping(value = "/{id}/practices/{practiceId}", consumes = "multipart/form-data")
    public ResponseEntity<PracticeSaved> save(@PathVariable Long id, @PathVariable Long practiceId, @AuthenticationPrincipal User actor,
            @RequestPart("practice") String write, @RequestParam("evidenceMetadata") String metadata,
            @RequestParam(value = "evidenceFile", required = false) List<MultipartFile> files,
            @RequestParam(value = "evidenceFileKey", required = false) List<String> keys) throws IOException {
        return response(shared.save(id, practiceId, actor, json.readValue(write, PracticeWrite.class),
            json.readValue(metadata, new TypeReference<List<EvidenceSubmissionItemRequest>>() {}), files, keys));
    }
    @GetMapping("/{id}/submission-review") public ResponseEntity<SubmissionReview> review(@PathVariable Long id, @AuthenticationPrincipal User actor) { return response(shared.submissionReview(id, actor)); }
    @PostMapping({"/{id}/submit", "/{id}/shared-submit"}) public ResponseEntity<AssessmentResponse> submit(@PathVariable Long id, @AuthenticationPrincipal User actor, @RequestBody Submit request) { return response(shared.submit(id, actor, request)); }
}
