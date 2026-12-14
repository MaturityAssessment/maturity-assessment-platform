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
// Stand-ins for the shared organization components, found in the rendered tree by type.
function DecisionAlert() { return null; }
function CampaignPanel() { return null; }
function harness(file: string, props: any, responses: { get?: Function; post?: Function } = {}, search = "") {
  const slots: any[]=[]; let index=0; const effects: Function[]=[];
  const requests: any[]=[]; const routes: string[]=[];
  const react = {
    useState(initial: any) { const key=index++; if (!(key in slots)) slots[key]=typeof initial === "function" ? initial() : initial; return [slots[key], (next: any) => { slots[key]=typeof next === "function" ? next(slots[key]) : next; }]; },
    useMemo(fn: Function) { return fn(); }, useCallback(fn: Function) { return fn; },
    useEffect(fn: Function, deps?: unknown[]) { const key=index++; const previous=slots[key]; if (!previous || !deps || deps.some((value,i)=>!Object.is(value,previous.deps[i]))) { slots[key]={deps}; effects.push(fn); } },
  };
  const api = { get: async (url: string) => { requests.push({method:"GET",url}); return {data:await responses.get?.(url) || []}; },
    post: async (url: string, data: any) => { requests.push({method:"POST",url,data}); return {data:await responses.post?.(url,data)}; } };
  const exports: any={};
  const output=ts.transpileModule(readFileSync(new URL(`../../../../src/${file}`,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const customRequire=(id: string): any => id === "react" ? react : id === "next-intl" ? { useTranslations: (namespace?: string) => createTranslator({ locale: "en", messages: JSON.parse(readFileSync(new URL("../../../../messages/en.json", import.meta.url), "utf8")), namespace: namespace as never }), useFormatter: () => createFormatter({ locale: "en", timeZone: "UTC" }) } : id === "@/i18n/requestError" ? { requestErrorKey } : id === "../dashboardAssessments" ? { invitationStatusLabel } : id === "next/navigation" ? {useRouter:()=>({push:(url:string)=>routes.push(url)})} : id === "@/api/axios" ? api : id === "@/api/organizations" ? {organizationError:(e:any)=>e.message} : id === "./CampaignProfileEditor" ? {__esModule:true,default:()=>null} : id === "@/components" ? {Modal:()=>null} : id === "@/app/organization/components/DecisionAlert" ? {__esModule:true,default:DecisionAlert} : id === "@/app/organization/campaigns/CampaignPanel" ? {__esModule:true,default:CampaignPanel} : id === "@/app/organization/campaigns/CampaignList" ? {rowAction:""} : id === "@/app/organization/organizationView" ? {formatShortDate:(value:string)=>value.slice(0,10)} : (id === "./campaignForm" || id === "../campaignForm") ? { isCampaignExpired:(end:string)=>new Date(end).getTime()<=Date.now(), parseParticipantEmails:(input:string)=>({emails:input.split("\n").filter(Boolean),invalidEmails:[],duplicateEmails:[]}),toCampaignEndIso:(input:string)=>new Date(input).toISOString(),toLocalDateTimeInput:(date:Date)=>date.toISOString().slice(0,16) } : require(id);
  new Function("require","exports","window",output)(customRequire,exports,{location:{search},addEventListener(){},removeEventListener(){}});
  let tree:any;
  const render=()=> { index=0; tree=exports.default(props); const pending=effects.splice(0); pending.forEach(fn=>fn()); return tree; };
  return {render,requests,routes,all:()=>elements(tree),find:(type:string,label?:string)=>elements(tree).find(e=>e.type===type && (label == null || text(e).includes(label)))};
}

test("campaign requests open the exact assignment in the Campaigns panel, where the decision is made",async()=>{
  const assignment={id:12,campaignId:7,campaignName:"Security",organizationName:"Guest",mode:"SHARED_ORGANIZATION",invitationStatus:"PENDING",endsAt:"2027-01-01T00:00:00Z"};
  let changed=0;
  const h=harness("app/dashboard/components/HomeInvitations.tsx",{onChanged:()=>changed++},{get:(url:string)=>url.includes("campaign-assignments")?[assignment]:[]});
  h.render();await settle();h.render();
  const panel=()=>h.all().find(e=>e.type===CampaignPanel);
  assert.equal(panel().props.selection,null);
  assert.match(text(h.find(DecisionAlert as any).props.title),/1 invitation needs your decision/);
  h.find("button","Review").props.onClick();h.render();
  assert.deepEqual(panel().props.selection,{id:7,assignmentId:12});
  assert.equal(h.requests.some(r=>r.method==="POST"),false,"Home itself does not accept");
  await panel().props.onChanged();assert.equal(changed,1);
});
test("only pending campaign requests show, and a campaign link opens its request directly",async()=>{
  const closed=[{id:12,campaignId:7,campaignName:"Closed",invitationStatus:"EXPIRED"},{id:13,campaignId:7,campaignName:"Declined",invitationStatus:"DECLINED"}];
  const home=harness("app/dashboard/components/HomeInvitations.tsx",{onChanged(){}},{get:(url:string)=>url.includes("campaign-assignments")?closed:[]},"?campaignAssignmentId=12");
  home.render();await settle();home.render();home.render();
  assert.equal(home.all().some(e=>e.type===DecisionAlert),false);assert.equal(home.all().filter(e=>e.type==="button").length,0);
  assert.equal(home.all().find(e=>e.type===CampaignPanel).props.selection,null);
  const pending={...closed[0],invitationStatus:"PENDING"};
  const linked=harness("app/dashboard/components/HomeInvitations.tsx",{onChanged(){}},{get:(url:string)=>url.includes("campaign-assignments")?[pending]:[]},"?campaignAssignmentId=12");
  linked.render();await settle();linked.render();linked.render();
  assert.deepEqual(linked.all().find(e=>e.type===CampaignPanel).props.selection,{id:7,assignmentId:12});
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
  dashboard.render();await settle();dashboard.render();dashboard.render();assert.equal(dashboard.all().filter(e=>e.type==="button").length,0);
  assert.doesNotMatch(text(dashboard.render()),/Rejected account/);assert.equal(dashboard.all().find(e=>e.type===CampaignPanel).props.selection,null);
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
