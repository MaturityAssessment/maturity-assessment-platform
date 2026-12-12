package com.master_thesis.maturity_assessment.memberimports;

import com.master_thesis.maturity_assessment.auth.models.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.util.*;
import static com.master_thesis.maturity_assessment.memberimports.ImportContracts.*;

@RestController @RequestMapping("/api/v1") @RequiredArgsConstructor
public class MemberImportController {
    private final MemberImportService service;
    @ModelAttribute public void privateResponse(jakarta.servlet.http.HttpServletResponse response){response.setHeader("Cache-Control","no-store");}
    @GetMapping("/member-imports/template") public ResponseEntity<byte[]> template(@AuthenticationPrincipal User actor) {
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=members.xlsx").contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")).body(service.template(actor));
    }
    @PostMapping(value="/member-imports",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public Batch upload(@AuthenticationPrincipal User actor,@RequestParam MultipartFile file,@RequestParam(required=false) Long organizationId,@RequestParam(required=false) String organizationName,@RequestParam(required=false) UUID previousBatchId,@RequestParam(required=false) String origin){return service.upload(actor,file,organizationId,organizationName,previousBatchId,origin);}
    @GetMapping("/member-imports") public List<Batch> mine(@AuthenticationPrincipal User actor,@RequestParam(required=false) String status){return service.list(actor,status,false);}
    @GetMapping("/member-imports/{id}") public Batch get(@AuthenticationPrincipal User actor,@PathVariable UUID id){return service.get(actor,id);}
    @PostMapping("/member-imports/{id}/submit") public Batch submit(@AuthenticationPrincipal User actor,@PathVariable UUID id,@Valid @RequestBody Revision body){return service.submit(actor,id,body);}
    @PostMapping("/member-imports/{id}/refresh") public Batch refresh(@AuthenticationPrincipal User actor,@PathVariable UUID id,@Valid @RequestBody Revision body){return service.refresh(actor,id,body);}
    @PostMapping("/member-imports/{id}/cancel") public Batch cancel(@AuthenticationPrincipal User actor,@PathVariable UUID id,@Valid @RequestBody Revision body){return service.cancel(actor,id,body);}
    @GetMapping("/admin/member-imports") public List<Batch> queue(@AuthenticationPrincipal User actor,@RequestParam(required=false) String status,@RequestParam(defaultValue="0") int offset,@RequestParam(required=false) String origin){return service.list(actor,status,true,offset,origin);}
    @GetMapping("/admin/member-imports/counts") public List<BatchCount> counts(@AuthenticationPrincipal User actor){return service.counts(actor);}
    @PostMapping("/admin/member-imports/{id}/accept") public Batch accept(@AuthenticationPrincipal User actor,@PathVariable UUID id,@Valid @RequestBody Accept body){return service.accept(actor,id,body);}
    @PostMapping("/admin/member-imports/{id}/reject") public Batch reject(@AuthenticationPrincipal User actor,@PathVariable UUID id,@Valid @RequestBody Reject body){return service.reject(actor,id,body);}
    @PostMapping("/admin/member-imports/{id}/retry-delivery") public Batch retry(@AuthenticationPrincipal User actor,@PathVariable UUID id,@Valid @RequestBody Revision body){return service.retry(actor,id,body);}
    @ExceptionHandler(ImportProblem.class) public ResponseEntity<Map<String,Object>> problem(ImportProblem problem){return ResponseEntity.status(problem.getStatusCode()).cacheControl(CacheControl.noStore()).body(Map.of("errorCode",problem.getErrorCode(),"message","Review the complete member list again.","preview",problem.preview()));}
}
