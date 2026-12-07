import test from "node:test";
import assert from "node:assert/strict";
import type { AssessmentPracticeStep } from "../../../../src/app/assessment/AssessmentStep.tsx";
import { getFieldName, isPracticeRequiredComplete, pruneDisabledPracticeData, pruneDisabledQuestionData } from "../../../../src/app/assessment/assessmentFlowUtils.ts";
import { collectQuestionResponses } from "../../../../src/app/assessment/assessmentQuestionResponses.ts";
import { getPracticeEvidenceField } from "../../../../src/app/assessment/assessmentEvidence.ts";
import type { AssessmentData } from "../../../../src/api/types.ts";

function fixture() {
  const step: AssessmentPracticeStep = {
    key:"practice-1",dimension:{id:"D",name:"Dimension",modules:[]},module:{code:"M",name:"Module",practices:[]},
    practice:{id:1,code:"P",name:"Practice",questions:[
      {id:1,code:"A",type:"boolean",weight:1,text:"Root",help:"",required:true,allowNotApplicable:true,notApplicableScore:0.4},
      {id:2,code:"B",type:"boolean",weight:1,text:"Child",help:"",required:true,hiddenScore:0.5,
        branchingRule:{version:1,when:{kind:"parent",code:"A",predicate:{kind:"in",values:[true]}}}},
    ],evidenceRequirements:[{code:"report",name:"Report",instructions:"",required:true,format:"ANY",questionCodes:["B"]}]},
  };
  return {step,root:getFieldName(step,step.practice.questions[0]),child:getFieldName(step,step.practice.questions[1])};
}
test("hidden defaults do not invent submitted answers or require their indicator",()=>{
  const {step,root,child}=fixture();const data:AssessmentData={[root]:0,[child]:1,[`${child}_justification`]:"Stale"};
  const pruned=pruneDisabledQuestionData([step],data);
  assert.ok(pruned.removedFields.has(child));assert.equal(pruned.formData[child],undefined);
  assert.equal(isPracticeRequiredComplete(step,pruned.formData,new Map()),true);
  const responses=collectQuestionResponses([step],pruned.formData);
  assert.deepEqual(Object.keys(responses),[root]);assert.equal(responses[root].response,0);
});
test("visible child restores required answer and evidence checks without deleting retained evidence",()=>{
  const {step,root,child}=fixture();const data:AssessmentData={[root]:1};const evidence=new Map();
  assert.equal(isPracticeRequiredComplete(step,data,evidence),false);
  data[child]=0;assert.equal(isPracticeRequiredComplete(step,data,evidence),false);
  evidence.set(getPracticeEvidenceField(1),[{id:"report",evidenceId:3,practiceId:1,requirementCode:"report",type:"text",description:"Retained report",file:null,url:""}]);
  assert.equal(isPracticeRequiredComplete(step,data,evidence),true);
  data[root]=0;pruneDisabledQuestionData([step],data);
  assert.equal(evidence.get(getPracticeEvidenceField(1)).length,1);
});
test("permitted scored NA satisfies the required root and can explicitly reveal a child",()=>{
  const {step,root,child}=fixture();step.practice.questions[1].branchingRule!.when={kind:"parent",code:"A",predicate:{kind:"in",values:[{notApplicable:true}]}};
  const data:AssessmentData={[root]:{notApplicable:true}};
  assert.equal(isPracticeRequiredComplete(step,data,new Map()),false);
  data[child]=1;
  const responses=collectQuestionResponses([step],data);
  assert.deepEqual(responses[root].response,{notApplicable:true});assert.ok(responses[child]);
});

test("questionnaire and preview pruning clear an entire hidden chain without changing the source answers", () => {
  const { step, root, child } = fixture();
  step.practice.questions.push({
    id: 3, code: "C", type: "boolean", weight: 1, text: "Grandchild", help: "",
    branchingRule: { version: 1, when: { kind: "parent", code: "B", predicate: { kind: "answered" } } },
  });
  const grandchild = getFieldName(step, step.practice.questions[2]);
  const original = { [root]: 0, [child]: 1, [grandchild]: 1, [`${child}_justification`]: "Old answer", organization_name: "Kept" };
  const actual = pruneDisabledQuestionData([step], original);
  assert.deepEqual(actual.formData, { [root]: 0, organization_name: "Kept" });
  assert.deepEqual([...actual.removedFields], [child, grandchild]);
  assert.equal(original[child], 1);

  const preview = { "preview-1": 0, "preview-2": 1, "preview-3": 1 };
  const field = (question: { id?: number }) => `preview-${question.id}`;
  const pruned = pruneDisabledPracticeData(step.practice.questions, preview, field);
  assert.deepEqual(pruned.formData, { "preview-1": 0 });
  const shownAgain = pruneDisabledPracticeData(step.practice.questions, { ...pruned.formData, "preview-1": 1 }, field);
  assert.deepEqual(shownAgain.formData, { "preview-1": 1 });
  assert.equal(preview["preview-2"], 1);
  const cleared = pruneDisabledPracticeData(step.practice.questions, { "preview-2": 1, "preview-3": 1 }, field);
  assert.deepEqual(cleared.formData, {});
});

test("pruning keeps repeated question codes in separate practices independent", () => {
  const first = fixture();
  const second = fixture();
  second.step.dimension.id = "Other";
  const secondRoot = getFieldName(second.step, second.step.practice.questions[0]);
  const secondChild = getFieldName(second.step, second.step.practice.questions[1]);
  const answers = { [first.root]: 0, [first.child]: 1, [secondRoot]: 1, [secondChild]: 0 };
  const pruned = pruneDisabledQuestionData([first.step, second.step], answers);
  assert.deepEqual(pruned.formData, { [first.root]: 0, [secondRoot]: 1, [secondChild]: 0 });
  assert.deepEqual([...pruned.removedFields], [first.child]);
});
