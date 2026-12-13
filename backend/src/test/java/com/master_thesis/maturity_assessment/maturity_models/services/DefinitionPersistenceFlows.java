package com.master_thesis.maturity_assessment.maturity_models.services;

import com.master_thesis.maturity_assessment.assessments.dto.AssessmentRequest;
import com.master_thesis.maturity_assessment.assessments.dto.AssessmentResponse;
import com.master_thesis.maturity_assessment.assessments.services.AssessmentService;
import com.master_thesis.maturity_assessment.assessments.services.SharedAssessmentService;
import com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.*;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.maturity_models.dto.MaturityModelDTO;
import java.io.IOException;
import java.util.List;
import java.util.Set;

/** Test transport only: exercise current organization creation/details/practice routes, no scoring logic. */
final class DefinitionPersistenceFlows {
    private DefinitionPersistenceFlows() {}
    static AssessmentResponse draft(SharedAssessmentService shared, AssessmentService assessments,
                                    MaturityModelDTO model, User actor, AssessmentRequest request) throws IOException {
        var created=shared.create(actor,new Create(model.getId(),"Definition persistence fixture","Original definition integration"));
        if(request.getProfilingAnswers()!=null)
            shared.metadata(created.getId(),actor,new Metadata(created.getMetadataRevision(),created.getName(),created.getContext(),created.getReferenceDate(),request.getProfilingAnswers()));
        save(shared,model,actor,created.getId(),request);
        return assessments.getAssessmentById(created.getId(),actor);
    }
    static void save(SharedAssessmentService shared,MaturityModelDTO model,User actor,long id,AssessmentRequest request) throws IOException {
        long practice=model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getId();
        var lease=shared.acquire(id,practice,actor);
        var saved=shared.save(id,practice,actor,new PracticeWrite(lease.token(),lease.revision(),request.getQuestionResponses(),Set.of()),List.of(),List.of(),List.of());
        shared.release(id,practice,actor,new Token(saved.lease().token()));
    }
}
