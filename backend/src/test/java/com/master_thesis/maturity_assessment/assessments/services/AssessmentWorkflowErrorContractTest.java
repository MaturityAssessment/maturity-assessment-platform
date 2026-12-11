package com.master_thesis.maturity_assessment.assessments.services;

import com.master_thesis.maturity_assessment.config.GlobalExceptionHandler;
import java.sql.SQLException;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import static org.junit.jupiter.api.Assertions.*;

class AssessmentWorkflowErrorContractTest {
    @Test void onlyTheDirectNameIndexIsTranslatedIntoANameConflict() {
        var handler=new GlobalExceptionHandler();
        for(String constraint:new String[]{"assessments_direct_org_name","other_unique_index","some_foreign_key"}) {
            var cause=new ConstraintViolationException("private SQL diagnostic",new SQLException("internal detail"),constraint);
            var response=handler.handleDataIntegrityViolationException(new DataIntegrityViolationException("internal detail",cause));
            assertEquals(constraint.equals("assessments_direct_org_name")?409:500,response.getStatusCode().value());
            assertEquals(constraint.equals("assessments_direct_org_name")?"ASSESSMENT_NAME_EXISTS":"INTERNAL_SERVER_ERROR",response.getBody().getErrorCode());
        }
    }
}
