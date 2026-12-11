import { test, expect } from "./assessment.fixture";
import type { CollaborationState } from "../../src/app/assessment/sharedAssessments";

for (const width of [1440,375]) test(`Team changes modes, saves assignees and retains contributor history (${width}px)`,async ({page,assessmentApp: app}) => {
  await page.setViewportSize({width,height:1000});
  app.assessment.shared=true;app.assessment.moduleAssignmentsEnabled=false;app.assessment.collaborationRevision=0;
  app.assessment.permissions={...app.assessment.permissions!,canRead:true,canEditAllModules:true,assignedModuleIds:[]};
  const state:CollaborationState={moduleAssignmentsEnabled:false,collaborationRevision:0,assignments:[],eligiblePeople:[{id:7,name:app.user.name || "Workspace Tester",email:app.user.email,organizationName:"Test organization"}],invitations:[],practices:[],contributors:[{moduleId:101,historicalAttributionIncomplete:true,people:[{userId:99,name:"Former colleague",organizationName:"Guest organization",accountDeleted:true,firstContributedAt:"2020-01-01T10:00:00Z",lastContributedAt:"2020-01-02T10:00:00Z"}]}]};
  let stale=false;const assignmentBodies:unknown[]=[];
  await page.route("**/api/v1/assessments/41/**",async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith("/collaboration")) return route.fulfill({json:state});
    if(path.endsWith("/module-assignment-mode")){
      const body=route.request().postDataJSON();expect(body.revision).toBe(state.collaborationRevision);
      state.moduleAssignmentsEnabled=body.enabled;state.collaborationRevision++;state.assignments=[];state.practices=[];
      app.assessment.moduleAssignmentsEnabled=body.enabled;app.assessment.collaborationRevision=state.collaborationRevision;
      app.assessment.permissions={...app.assessment.permissions!,canEditResponses:!body.enabled,canEditAllModules:!body.enabled,assignedModuleIds:[]};
      return route.fulfill({json:{assessment:app.assessment,collaboration:state}});
    }
    if(path.endsWith("/assignees")){
      const body=route.request().postDataJSON();assignmentBodies.push(body);
      if(stale){stale=false;state.collaborationRevision++;app.assessment.collaborationRevision=state.collaborationRevision;return route.fulfill({status:409,json:{errorCode:"COLLABORATION_STALE"}});}
      expect(body.revision).toBe(state.collaborationRevision);
      state.assignments=[{moduleId:101,people:state.eligiblePeople.filter(p=>body.userIds.includes(p.id))}];state.collaborationRevision++;
      app.assessment.collaborationRevision=state.collaborationRevision;app.assessment.permissions={...app.assessment.permissions!,canEditResponses:body.userIds.length>0,assignedModuleIds:body.userIds.length?[101]:[]};
      return route.fulfill({json:state});
    }
    return route.fallback();
  });
  await page.goto("assessment?draftId=41&tab=team");
  await expect(page.getByText("Former colleague · Account deleted",{exact:true})).toBeVisible();
  await expect(page.getByText(/Some saved work has no reliable historical author/)).toBeVisible();
  await expect(page.getByText("Nobody can edit this module",{exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Enable assignments",exact:true}).click();
  await expect(page.getByRole("dialog")).toContainText("including administrators");
  await page.getByRole("dialog").getByRole("button",{name:"Save changes",exact:true}).click();
  await expect(page.getByText(/Editing is paused. Assign people/)).toBeVisible();
  await page.getByRole("button",{name:"Assign people to Governance module",exact:true}).click();
  const dialog=page.getByRole("dialog");
  await dialog.getByRole("checkbox").check();stale=true;
  await dialog.getByRole("button",{name:"Save changes",exact:true}).click();
  await expect(dialog.getByRole("checkbox")).toBeChecked();
  await expect(dialog.getByRole("button",{name:"Save changes",exact:true})).toBeDisabled();
  await dialog.getByRole("button",{name:"I have reviewed the changes",exact:true}).click();
  await dialog.getByRole("button",{name:"Save changes",exact:true}).click();
  await expect(dialog).toHaveCount(0);expect(assignmentBodies).toHaveLength(2);
  await expect(page.getByRole("button",{name:"Assign people to Governance module",exact:true})).toBeFocused();
  await expect(page.getByText("Former colleague · Account deleted",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Disable assignments",exact:true}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Save changes",exact:true}).click();
  await expect(page.getByRole("button",{name:"Enable assignments",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Assign people to Governance module",exact:true})).toHaveCount(0);
  await page.getByRole("combobox",{name:"Filter by contributor"}).selectOption("99");
  await expect(page.getByRole("heading",{name:"Operations module",exact:true})).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Governance module",exact:true})).toBeVisible();
});

test("ordinary open-mode readers see history without assignment controls",async ({page,assessmentApp:app})=>{
  app.assessment.shared=true;app.assessment.moduleAssignmentsEnabled=false;app.assessment.permissions={...app.assessment.permissions!,canManage:false,canSubmit:false,canEditAllModules:true,assignedModuleIds:[]};
  await page.goto("assessment?draftId=41&tab=team");
  await expect(page.getByText("No contributions yet").first()).toBeVisible();
  await expect(page.getByRole("button",{name:/assign|Invite people/i})).toHaveCount(0);
  await expect(page.getByText(/Your modules:|Nobody can edit/)).toHaveCount(0);
});

test("Portuguese Team explains empty strict assignments and restores focus after cancellation",async ({page,context,baseURL,assessmentApp:app})=>{
  await context.addCookies([{name:"maturity_locale",value:"pt-PT",url:baseURL!}]);
  app.assessment.shared=true;app.assessment.moduleAssignmentsEnabled=true;app.assessment.collaborationRevision=0;
  app.assessment.permissions={...app.assessment.permissions!,canEditResponses:false,canEditAllModules:false,assignedModuleIds:[]};
  await page.route("**/api/v1/assessments/41/collaboration",route=>route.fulfill({json:{moduleAssignmentsEnabled:true,collaborationRevision:0,contributors:[],assignments:[],eligiblePeople:[],invitations:[],practices:[]}}));
  await page.goto("assessment?draftId=41&tab=team");
  await expect(page.getByText(/A edição está suspensa. Atribua pessoas/)).toBeVisible();
  const disable=page.getByRole("button",{name:"Desativar atribuições",exact:true});
  await disable.click();await expect(page.getByRole("dialog")).toContainText("histórico de contributos é preservado");
  await page.getByRole("dialog").getByRole("button",{name:"Cancelar",exact:true}).click();
  await expect(disable).toBeFocused();
});
