import type { Messages } from "next-intl";
import { createFormatter, createTranslator } from "next-intl";
import assert from "node:assert/strict";
import { readFileSync, readFileSync as readMessages } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
import { readAssessmentRouteContext, replaceAssessmentPathContext } from "../../../../src/app/assessment/assessmentRoutes.ts";
import { invitationStatusLabel } from "../../../../src/app/dashboard/dashboardAssessments.ts";
import { requestErrorKey } from "../../../../src/i18n/requestError.ts";
import { safeReturnTo } from "../../../../src/lib/authRedirect.ts";
const l06Messages: Messages = JSON.parse(readMessages(new URL("../../../../messages/en.json", import.meta.url), "utf8"));
const ta = createTranslator({ locale: "en", messages: l06Messages, namespace: "assessment" });

const require = createRequire(import.meta.url);
const settle = async () => { for (let i=0;i<24;i++) await Promise.resolve(); };
const elements = (node: any): any[] => node == null || typeof node !== "object" ? [] : Array.isArray(node) ? node.flatMap(elements) : [node, ...elements(node.props?.children)];
const text = (node: any): string => typeof node === "string" || typeof node === "number" ? String(node) : Array.isArray(node) ? node.map(text).join("") : node?.props ? text(node.props.children) : "";
function harness(file: string, props: any, responses: { get?: Function; post?: Function } = {}, search = "") {
  const slots: any[]=[]; let index=0; const effects: Function[]=[];
  const requests: any[]=[]; const routes: string[]=[];
  const react = {
    useState(initial: any) { const key=index++; if (!(key in slots)) slots[key]=typeof initial === "function" ? initial() : initial; return [slots[key], (next: any) => { slots[key]=typeof next === "function" ? next(slots[key]) : next; }]; },
    useMemo(fn: Function) { return fn(); }, useCallback(fn: Function) { return fn; },
    useEffect(fn: Function) { const key=index++; if (!(key in slots)) { slots[key]=true; effects.push(fn); } },
  };
  const api = { get: async (url: string) => { requests.push({method:"GET",url}); return {data:await responses.get?.(url) || []}; },
    post: async (url: string, data: any) => { requests.push({method:"POST",url,data}); return {data:await responses.post?.(url,data)}; } };
  const exports: any={};
  const output=ts.transpileModule(readFileSync(new URL(`../../../../src/${file}`,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const customRequire=(id: string): any => id === "react" ? react : id === "next-intl" ? { useTranslations: () => createTranslator({ locale: "en", messages: JSON.parse(readFileSync(new URL("../../../../messages/en.json", import.meta.url), "utf8")) }), useFormatter: () => createFormatter({ locale: "en", timeZone: "UTC" }) } : id === "@/i18n/requestError" ? { requestErrorKey } : id === "../dashboardAssessments" ? { invitationStatusLabel } : id === "next/navigation" ? {useRouter:()=>({push:(url:string)=>routes.push(url)})} : id === "@/api/axios" ? api : id === "@/api/organizations" ? {organizationError:(e:any)=>e.message} : id === "./CampaignProfileEditor" ? {__esModule:true,default:()=>null} : id === "@/components" ? {Modal:()=>null} : (id === "./campaignForm" || id === "../campaignForm") ? { isCampaignExpired:(end:string)=>new Date(end).getTime()<=Date.now(), parseParticipantEmails:(input:string)=>({emails:input.split("\n").filter(Boolean),invalidEmails:[],duplicateEmails:[]}),toCampaignEndIso:(input:string)=>new Date(input).toISOString(),toLocalDateTimeInput:(date:Date)=>date.toISOString().slice(0,16) } : require(id);
  new Function("require","exports","window",output)(customRequire,exports,{location:{search},addEventListener(){},removeEventListener(){}});
  let tree:any;
  const render=()=> { index=0; tree=exports.default(props); const pending=effects.splice(0); pending.forEach(fn=>fn()); return tree; };
  return {render,requests,routes,all:()=>elements(tree),find:(type:string,label?:string)=>elements(tree).find(e=>e.type===type && (label == null || text(e).includes(label)))};
}

test("campaign organization acceptance opens the exact assignment through standard flow",async()=>{
  const assignment={id:12,campaignId:7,campaignName:"Security",organizationName:"Guest",mode:"SHARED_ORGANIZATION",invitationStatus:"PENDING",endsAt:"2027-01-01T00:00:00Z"};
  let accepted=false, changed=0;
  const h=harness("app/dashboard/components/HomeInvitations.tsx",{onChanged:()=>changed++},{get:(url:string)=>url.includes("campaign-assignments")&&!accepted?[assignment]:[],post:()=>{accepted=true;return {...assignment,assessmentId:41};}});
  h.render();await settle();h.render();assert.ok(h.find("button","Accept for organization"));
  h.find("button","Accept for organization").props.onClick();await settle();h.render();
  assert.deepEqual(h.routes,["/assessment?draftId=41&campaignId=7&assignmentId=12"]);assert.equal(changed,1);
  assert.equal(h.requests.find(r=>r.method==="POST").url,"/api/v1/campaign-assignments/12/accept");
});
test("declined and expired campaign requests expose no acceptance action and only show when linked",async()=>{
  const closed=[{id:12,campaignName:"Closed",invitationStatus:"EXPIRED"},{id:13,campaignName:"Declined",invitationStatus:"DECLINED"}];
  const responses={get:(url:string)=>url.includes("campaign-assignments")?closed:[]};
  const home=harness("app/dashboard/components/HomeInvitations.tsx",{onChanged(){}},responses);
  home.render();await settle();assert.equal(home.render(),null);
  const linked=harness("app/dashboard/components/HomeInvitations.tsx",{onChanged(){}},responses,"?campaignAssignmentId=12");
  linked.render();await settle();linked.render();assert.equal(linked.all().filter(e=>e.type==="button").length,0);
  assert.match(text(linked.render()),/Closed.*Expired/);assert.doesNotMatch(text(linked.render()),/Declined/);
});
test("assignment and campaign identity survive auth and practice navigation",()=>{
  const href="/assessment?draftId=41&campaignId=7&assignmentId=12";
  assert.equal(safeReturnTo(`/filipevm${href}`),href);
  const context=readAssessmentRouteContext(href.split("?")[1]);assert.deepEqual(context,{campaignId:"7",assignmentId:12,draftId:41});
  assert.equal(replaceAssessmentPathContext("/assessment/D/M/P",context),"/assessment/D/M/P?draftId=41&campaignId=7&assignmentId=12");
  assert.equal(safeReturnTo("/dashboard?campaignAssignmentId=12"),"/dashboard?campaignAssignmentId=12");
});
test("campaign XLSX exports consume summary values and retain unavailable states",()=>{
  const sheets:any[]=[];let written:any;
  const xlsx={utils:{book_new:()=>({}),aoa_to_sheet:(rows:any)=>({rows}),json_to_sheet:(rows:any)=>({rows}),book_append_sheet:(_book:any,sheet:any,name:string)=>sheets.push({name,...sheet})},writeFile:(book:any)=>{written=book;}};
  const exports:any={};const output=ts.transpileModule(readFileSync(new URL("../../../../src/app/curator/campaigns/[id]/campaignResultsExportClient.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  new Function("require","exports",output)((id:string)=>id==="xlsx"?xlsx:require(id),exports);
  exports.exportCampaignResults({name:"Campaign",mode:"SHARED_ORGANIZATION"},{requestedAssignmentCount:2,participatingOrganizationCount:2,invitedPeopleCount:2,activeCollaboratorCount:6,returnedAssessmentCount:0,completionRate:1,includedResultCount:1,withheldResultCount:1,unavailableResultCount:0,submittedParticipantCount:2,evaluatedParticipantCount:2,overallAverage:1,participants:[{participantId:12,organizationName:"Guest",assessmentId:41,scoreState:"withheld",overallScore:null}],dimensions:[],maturityLevels:[],questionEvaluations:{secret:"Do not export"},evidence:["secret.pdf"]},5);
  assert.ok(written);const json=JSON.stringify(sheets);assert.doesNotMatch(json,/Do not export|secret.pdf|questionEvaluations/);assert.match(json,/Withheld/);assert.match(json,/Active collaborators/);assert.match(json,/Requested assignments/);assert.match(json,/Guest/);
});

test("campaign profile editor supports existing and custom profiles with normalized target scores",()=>{
  const exports:any={};const output=ts.transpileModule(readFileSync(new URL("../../../../src/app/curator/campaigns/CampaignProfileEditor.tsx",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  new Function("require","exports",output)((id: string) => id === "next-intl" ? { useTranslations: () => createTranslator({ locale: "en", messages: l06Messages, namespace: "campaigns" }) } : require(id),exports);
  const model={targetProfiles:{profiles:[{id:"existing",name:"Existing target"}]},levels:[{number:1,name:"Initial"}],dimensions:[{id:"D",name:"Dimension",modules:[]}]};let selected:any;
  let tree=exports.default({model,value:null,onChange:(v:any)=>{selected=v;}});
  elements(tree).find(e=>e.type==="select").props.onChange({target:{value:"existing"}});assert.equal(selected.existingProfileId,"existing");
  elements(tree).find(e=>e.type==="select").props.onChange({target:{value:"custom"}});assert.equal(selected.customProfile.requirements.length,0);
  tree=exports.default({model,value:selected,onChange:(v:any)=>{selected=v;}});
  elements(tree).find(e=>e.type==="input"&&e.props.type==="checkbox").props.onChange({target:{checked:true}});
  assert.equal(selected.customProfile.requirements[0].minimumScore,0.5);
  tree=exports.default({model,value:selected,onChange:(v:any)=>{selected=v;}});
  elements(tree).find(e=>e.type==="input"&&e.props.type==="number").props.onChange({target:{value:"75"}});
  assert.equal(selected.customProfile.requirements[0].minimumScore,0.75);
});
test("missing-profile submission requires confirmation and supports cancelling without submitting",()=>{
  const exports:any={};const output=ts.transpileModule(readFileSync(new URL("../../../../src/app/assessment/assessmentProfile.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  new Function("require","exports",output)((id:string)=>id==="@/lib/targetProfiles"?{profilingPath:()=>({selection:{profileId:null}})}:require(id),exports);
  let prompts=0;const confirm=(message:string)=>{prompts++;assert.match(message,/no profile evaluation/);return false;};
  assert.equal(exports.confirmMissingProfile(ta, false,confirm),false);assert.equal(prompts,1);
  assert.equal(exports.confirmMissingProfile(ta, false,()=>true),true);
  assert.equal(exports.confirmMissingProfile(ta, true,confirm),true);assert.equal(prompts,1);
  assert.equal(exports.hasTargetProfile({campaignId:7,targetProfile:{id:"inherited"}}),true);
  assert.equal(exports.hasTargetProfile({campaignId:7,profiling:{complete:true,profileId:"old-local-profile"}}),false);
});
test("assessment exports omit profiling evaluation when no profile comparison exists",async()=>{
  const sheets:string[]=[];
  const xlsx={utils:{book_new:()=>({}),aoa_to_sheet:()=>({}),json_to_sheet:()=>({}),book_append_sheet:(_b:any,_s:any,name:string)=>sheets.push(name)},writeFile(){}};
  const exports:any={};const output=ts.transpileModule(readFileSync(new URL("../../../../src/app/assessment/assessmentResultsExportClient.tsx",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  new Function("require","exports",output)((id:string)=>id==="xlsx"?xlsx:id==="@react-pdf/renderer"?{StyleSheet:{create:(styles:any)=>styles}}:id==="@/lib/targetProfiles"?{reportTargetReasonLabel:()=>"",reportTargetStatusLabel:()=>"Met"}:id==="./assessmentResultsExport"?{getAssessmentExportFileName:()=>"results.xlsx"}:require(id),exports);
  const data={modelName:"Model",dimensions:[],answers:[],elementResults:[],scoreDistribution:[],profiling:{complete:false,answers:{}},targetProfileComparison:null};
  await exports.exportAssessmentResults(data,"xlsx");assert.equal(sheets.includes("Target profile"),false);assert.equal(sheets.includes("Results"),true);
  await exports.exportAssessmentResults({...data,targetProfileComparison:{status:"MET",profileName:"Selected",requirements:[]}},"xlsx");assert.equal(sheets.includes("Target profile"),true);
});

test("rejected account requests conceal identity and disable acceptance and reissue",async()=>{
  const assignment={id:12,campaignId:7,campaignName:"Closed",displayName:"Rejected account",email:null,recipientRejected:true,invitationStatus:"ACCOUNT_REJECTED"};
  const dashboard=harness("app/dashboard/components/HomeInvitations.tsx",{onChanged(){}},{get:(url:string)=>url.includes("campaign-assignments")?[{...assignment,mode:"SHARED_ORGANIZATION"}]:[]},"?campaignAssignmentId=12");
  dashboard.render();await settle();dashboard.render();assert.equal(dashboard.all().filter(e=>e.type==="button").length,0);
  assert.match(text(dashboard.render()),/Rejected account/);assert.match(text(dashboard.render()),/invitation cannot be accepted/);
  const { canCopyInvitation, targetName } = await import("../../../../src/app/curator/campaigns/campaignStages.ts");
  assert.equal(canCopyInvitation(assignment as any,false),false);assert.equal(targetName({...assignment,email:"hidden@example.test"} as any, createTranslator({ locale: "en", messages: l06Messages, namespace: "campaigns" })),"Rejected account");
});
test("requested-assignment export keeps rejected targets anonymous with their historical IDs",()=>{
  const sheets:any[]=[];const xlsx={utils:{book_new:()=>({}),aoa_to_sheet:(rows:any)=>({rows}),json_to_sheet:(rows:any)=>({rows}),book_append_sheet:(_book:any,sheet:any,name:string)=>sheets.push({name,...sheet})},writeFile(){}};
  const exports:any={};const output=ts.transpileModule(readFileSync(new URL("../../../../src/app/curator/campaigns/[id]/campaignResultsExportClient.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  new Function("require","exports",output)((id:string)=>id==="xlsx"?xlsx:require(id),exports);
  exports.exportCampaignResults({name:"Campaign",participants:[{id:12,email:"hidden@example.test",recipientRejected:true,invitationStatus:"ACCOUNT_REJECTED"}]},{participants:[],dimensions:[],maturityLevels:[]},5);
  const requests=sheets.find(s=>s.name==="Requested assignments");assert.equal(requests.rows[0]["Assignment ID"],12);
  assert.match(JSON.stringify(requests),/Rejected account/);assert.doesNotMatch(JSON.stringify(sheets),/hidden@example.test/);
});
