package com.master_thesis.maturity_assessment.memberimports;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import org.springframework.http.HttpStatus;
public class ImportProblem extends CodedResponseStatusException {
    private final ImportContracts.Batch preview;
    public ImportProblem(HttpStatus status,String code,ImportContracts.Batch preview) {
        super(status,code,"Review the complete member list again.");this.preview=preview;
    }
    public ImportContracts.Batch preview(){return preview;}
}
