"use strict";

const litigationStages = [
 {id:"administrative",name:"Pre-litigation and administrative proceedings",goal:"Establish the administrative record and determine whether required procedures have been completed.",actions:["Submit or complete an administrative request","Confirm agency or opposing-party receipt","Obtain acknowledgment or tracking number","Respond to an agency request for clarification","Submit an administrative appeal","Obtain a final administrative determination","Document failure to respond","Evaluate exhaustion requirements","Preserve correspondence and delivery records"]},
 {id:"complaint",name:"Complaint preparation and filing",goal:"Prepare the initiating pleading and determine the appropriate filing route.",actions:["Confirm subject-matter jurisdiction","Evaluate personal jurisdiction and venue","Identify proper parties","Draft complaint","Review factual allegations and legal theories","Prepare civil cover sheet","Prepare summons for each defendant","Prepare IFP application if applicable","Review exhibits and attachments","File complaint","Pay filing fee","Submit filing-fee waiver application","Correct a filing deficiency","Obtain case number and filing confirmation"]},
 {id:"service",name:"Service of process",goal:"Track service, waiver, proof, and any service-related disputes.",actions:["Obtain issued summons","Determine applicable service method","Request waiver of service","Complete service","Serve additional defendants","File proof of service","Track waiver deadline","Address unsuccessful service","Request extension if appropriate","Review court order concerning service"]},
 {id:"response",name:"Defendant response",goal:"Track the defendant's response and determine the next procedural path.",actions:["Receive answer","Review admissions and denials","Receive motion to dismiss","Prepare opposition to motion","Review reply","Request or attend hearing","Address affirmative defenses","Evaluate default procedures if no response","Respond to counterclaims","Review court ruling"]},
 {id:"preliminary",name:"Preliminary proceedings and scheduling",goal:"Track case management, initial disclosures, scheduling, and preliminary motions.",actions:["Review initial court orders","Attend scheduling conference","Prepare joint discovery plan","Submit scheduling report","Review initial disclosure obligations","Address jurisdictional issues","Respond to preliminary motions","Attend status conference","Request protective order if appropriate","Track court-imposed deadlines"]},
 {id:"discovery",name:"Discovery",goal:"Gather, exchange, preserve, and challenge evidence.",actions:["Prepare document requests","Prepare interrogatories","Prepare requests for admission","Identify witnesses","Notice depositions","Respond to discovery requests","Review produced records","Preserve original evidence","Issue or respond to subpoenas","Prepare privilege log if required","Address incomplete responses","Meet and confer","File discovery motion if necessary","Complete expert disclosures if applicable","Complete discovery"]},
 {id:"motions",name:"Dispositive and evidentiary motions",goal:"Address motions that may resolve claims or determine what evidence can be considered.",actions:["Receive motion for summary judgment","Prepare opposition to summary judgment","Prepare reply","Submit statement of undisputed facts","Challenge unsupported factual assertions","File motion to compel","Address evidentiary objections","Prepare motion in limine","Respond to motion in limine","Attend motion hearing","Review court ruling","Evaluate remaining claims and issues"]},
 {id:"pretrial",name:"Final pretrial preparation",goal:"Prepare the witnesses, exhibits, stipulations, and trial materials.",actions:["Prepare final pretrial order","Exchange witness lists","Exchange exhibit lists","Prepare exhibit objections","Prepare deposition designations","Prepare proposed jury instructions","Prepare verdict form","Prepare trial brief","Prepare witness outlines","Organize exhibit binders","Attend final pretrial conference","Confirm trial date and courtroom procedures","Evaluate settlement"]},
 {id:"trial",name:"Trial",goal:"Record trial events and the presentation of evidence.",actions:["Jury selection","Opening statement","Plaintiff presentation of evidence","Defendant cross-examination","Defendant presentation of evidence","Plaintiff rebuttal","Evidentiary objections and rulings","Closing arguments","Jury instructions","Jury deliberations","Jury verdict","Bench trial findings and conclusions","Trial concluded without verdict","Case resolved during trial"]},
 {id:"judgment",name:"Judgment",goal:"Track entry of judgment and the relief ordered by the court.",actions:["Review verdict or findings","Review proposed judgment","Confirm judgment entry date","Review relief granted or denied","Review costs and allowable fees","Determine whether judgment is final","Identify unresolved claims","Track compliance with judgment","Evaluate post-judgment options"]},
 {id:"posttrial",name:"Post-trial proceedings",goal:"Track appropriate post-judgment motions and enforcement issues.",actions:["Evaluate motion for new trial","Evaluate motion to alter or amend judgment","Evaluate motion for relief from judgment","Respond to post-trial motion","Review ruling on post-trial motion","Prepare bill of costs if applicable","Seek enforcement of judgment","Document satisfaction or compliance","Evaluate appeal deadline"]},
 {id:"appeal",name:"Appeal and enforcement",goal:"Track appellate proceedings or completion of the judgment.",actions:["Evaluate appellate jurisdiction","Verify notice-of-appeal deadline","File notice of appeal if appropriate","Request transcript","Prepare appellate record","Review briefing schedule","Prepare opening brief","Respond to opposing brief","Prepare reply brief","Attend oral argument","Review appellate decision","Evaluate rehearing options","Track remand proceedings","Enforce final judgment","Record final resolution"]}
];

const workflowStatuses = [
 "Not started","In progress","Awaiting court action","Awaiting opposing party","Awaiting agency action","Completed","Disputed","Not applicable","Resolved","Dismissed","Settled","Remanded"
];

function ensureWorkflow(c){
 if(!c.workflow || typeof c.workflow!=="object"){
  c.workflow={currentStage:0,records:{},history:[]};
 }
 if(!c.workflow.records)c.workflow.records={};
 if(!Array.isArray(c.workflow.history))c.workflow.history=[];
 if(!Number.isInteger(c.workflow.currentStage))c.workflow.currentStage=0;
 c.workflow.currentStage=Math.max(0,Math.min(litigationStages.length-1,c.workflow.currentStage));
}

function workflowRecord(c,index){
 return c.workflow.records[litigationStages[index].id]||{
  status:"Not started",date:"",notes:"",selected:[],custom:""
 };
}

function workflowOptions(stage,record){
 const s=record.status;
 if(stage.id==="administrative"){
  if(s==="Completed")return ["Prepare complaint if judicial review or other relief is appropriate","Evaluate remaining administrative remedies","Preserve final determination and receipt records"];
  if(s==="Awaiting agency action")return ["Track response period using verified receipt date","Send appropriate status inquiry","Preserve proof of agency receipt","Evaluate available administrative or judicial remedies"];
  return ["Complete outstanding administrative steps","Verify receipt and applicable deadlines","Evaluate exhaustion and exceptions"];
 }
 if(stage.id==="complaint"){
  if(s==="Completed")return ["Record filing date and case number","Review clerk notices and deficiency notices","Obtain issued summons","Review service requirements"];
  return ["Complete and review pleading","Resolve filing deficiencies","Prepare required forms and exhibits","Confirm filing method and fees"];
 }
 if(stage.id==="service"){
  if(s==="Completed")return ["Record service date and proof","Calendar response deadline using applicable rules","Monitor defendant response"];
  if(s==="Disputed")return ["Preserve service records","Review applicable service rules","Evaluate response to service challenge","Check court deadlines"];
  return ["Determine proper service method","Complete or correct service","Track waiver or proof of service","Seek court guidance if necessary"];
 }
 if(stage.id==="response"){
  if(s==="Dismissed")return ["Review dismissal order","Determine whether dismissal is with or without prejudice","Evaluate reconsideration or appeal options","Calendar verified deadlines"];
  if(s==="Completed")return ["Review answer and defenses","Review scheduling order","Prepare discovery plan","Identify unresolved motions"];
  return ["Monitor response deadline","Review filed motion or answer","Prepare appropriate response","Check for default-related issues"];
 }
 if(stage.id==="discovery"){
  if(s==="Completed")return ["Review remaining evidentiary disputes","Prepare dispositive motions if appropriate","Prepare pretrial materials"];
  if(s==="Disputed")return ["Meet and confer","Document discovery deficiencies","Evaluate motion to compel or protective relief","Track discovery motion deadlines"];
  return ["Continue discovery requests and responses","Preserve evidence","Track production and deposition dates","Review disclosure obligations"];
 }
 if(stage.id==="motions"){
  if(s==="Resolved")return ["Review order and remaining claims","Determine whether case proceeds to trial","Prepare pretrial submissions if needed"];
  if(s==="Dismissed")return ["Review scope of dismissal","Determine whether claims remain","Evaluate post-order options"];
  return ["Review briefing schedule","Prepare opposition or reply as applicable","Prepare for hearing","Track ruling"];
 }
 if(stage.id==="trial"){
  if(s==="Settled")return ["Record settlement terms","Track required dismissal or settlement filings","Monitor performance of settlement"];
  if(s==="Dismissed")return ["Obtain dismissal order","Review prejudice and retained jurisdiction","Evaluate post-order options"];
  if(s==="Completed"||s==="Resolved")return ["Obtain verdict or findings","Review judgment entry","Evaluate post-trial motions and appeal deadlines"];
  return ["Confirm trial date","Prepare witnesses and exhibits","Review trial orders","Record trial proceedings"];
 }
 if(stage.id==="judgment"||stage.id==="posttrial"){
  if(s==="Settled")return ["Record settlement","Track performance and dismissal","Close or retain enforcement records"];
  if(s==="Completed"||s==="Resolved")return ["Verify final judgment date","Evaluate appeal options and deadlines","Track compliance and enforcement"];
  return ["Review judgment and orders","Evaluate available post-judgment motions","Verify applicable deadlines"];
 }
 if(stage.id==="appeal"){
  if(s==="Remanded")return ["Review appellate mandate","Identify issues returned to district court","Update district-court schedule"];
  if(s==="Completed"||s==="Resolved")return ["Record final appellate disposition","Track mandate and compliance","Archive final case records"];
  return ["Review appellate rules and deadlines","Track record and briefing","Monitor appellate orders"];
 }
 if(s==="Settled")return ["Document settlement terms","Complete required court filings","Track settlement performance"];
 if(s==="Dismissed")return ["Review dismissal order","Determine whether claims remain","Evaluate available post-order options"];
 if(s==="Remanded")return ["Review remand order","Identify proceedings required on remand","Update procedural schedule"];
 if(s==="Completed"||s==="Resolved")return ["Review orders and remaining issues","Update case schedule","Prepare for next procedural stage"];
 return ["Continue outstanding tasks","Review applicable court orders","Track deadlines and required submissions"];
}

function workflowPanel(title,body){
 return `<section class="panel"><div class="panel-head"><h2>${title}</h2></div>${body}</section>`;
}

function workflowRender(){
 const c=current();
 ensureWorkflow(c);
 const w=c.workflow;
 const index=w.currentStage;
 const stage=litigationStages[index];
 const record=workflowRecord(c,index);
 const completed=litigationStages.filter(s=>w.records[s.id]?.status==="Completed"||w.records[s.id]?.status==="Resolved").length;
 const progress=Math.round((completed/litigationStages.length)*100);
 const next=litigationStages[index+1];
 const recommendations=next?workflowOptions(next,workflowRecord(c,index+1)):[];
 const stageButtons=litigationStages.map((s,i)=>{
  const r=workflowRecord(c,i);
  const done=r.status==="Completed"||r.status==="Resolved";
  return `<button class="button small ${i===index?"primary":""}" onclick="workflowGo(${i})">${i+1}. ${esc(s.name)} <span class="tag ${done?"good":"warn"}">${esc(r.status)}</span></button>`;
 }).join("");
 const actionChecks=stage.actions.map((a,i)=>`<label class="workflow-option"><input type="checkbox" name="workflowAction" value="${esc(a)}" ${record.selected.includes(a)?"checked":""}><span>${esc(a)}</span></label>`).join("");
 const nextHtml=next?workflowPanel("Options for the following stage",`<p><strong>${esc(next.name)}</strong></p><p class="muted">${esc(next.goal)}</p><div class="workflow-recommendations">${recommendations.map((a,i)=>`<label class="workflow-option"><input type="checkbox" class="workflowNextOption" value="${esc(a)}"><span>${esc(a)}</span></label>`).join("")}</div><p class="muted smalltext">These are suggested actions, not automatic legal requirements. Select the options you want to carry forward.</p><button class="button primary" onclick="workflowAdvance()">Open next stage with selected options</button>`) : workflowPanel("Final stage",`<p>This roadmap has reached its final stage. You can still revisit any earlier stage or record additional appellate and enforcement activity.</p>`);
 return `
 <div class="grid">
  ${stat("Stages completed",completed,`of ${litigationStages.length} stages`)}
  ${stat("Current stage",index+1,esc(stage.name))}
  ${stat("Recorded stage entries",Object.keys(w.records).length,"Stages with saved information")}
  ${stat("Progress",progress+"%","Based on completed or resolved stages")}
 </div>
 ${workflowPanel("Litigation roadmap",`<div class="workflow-progress"><div style="width:${progress}%"></div></div><div class="workflow-stage-list">${stageButtons}</div>`)}
 ${workflowPanel("Current stage: "+esc(stage.name),`
  <p class="muted">${esc(stage.goal)}</p>
  <div class="form-grid">
   <div class="field"><label for="wfStatus">Stage status / outcome</label><select id="wfStatus">${workflowStatuses.map(s=>`<option ${record.status===s?"selected":""}>${esc(s)}</option>`).join("")}</select></div>
   <div class="field"><label for="wfDate">Relevant event date</label><input id="wfDate" type="date" value="${esc(record.date)}"></div>
  </div>
  <h3>Actions and procedural options</h3>
  <div class="workflow-options">${actionChecks}</div>
  <div class="field"><label for="wfCustom">Other action or event</label><input id="wfCustom" value="${esc(record.custom)}" placeholder="Add an action not listed above"></div>
  <div class="field"><label for="wfNotes">What happened? Include details, court orders, receipt dates, results, and references to documents or evidence.</label><textarea id="wfNotes" rows="5">${esc(record.notes)}</textarea></div>
  <div class="row"><button class="button primary" onclick="workflowSave()">Save stage information</button><button class="button" onclick="workflowReset()">Clear this stage's unsaved form</button></div>
 `)}
 ${nextHtml}
 ${workflowPanel("Stage history",w.history.length?`<div class="list">${w.history.slice().reverse().map(h=>`<div class="item"><div><strong>${esc(h.stage)}</strong><p>${esc(h.time)} · ${esc(h.status)}</p><p>${esc(h.summary)}</p></div></div>`).join("")}</div>`:empty("No stage changes recorded yet."))}
 <p class="muted smalltext">The roadmap is an organizational aid. It does not determine whether a procedural step is legally required, calculate court deadlines, or replace applicable federal and local rules or court orders.</p>
 `;
}

function workflowSave(){
 const c=current();ensureWorkflow(c);
 const index=c.workflow.currentStage;
 const stage=litigationStages[index];
 const old=workflowRecord(c,index);
 const selected=[...document.querySelectorAll('input[name="workflowAction"]:checked')].map(x=>x.value);
 const custom=document.getElementById("wfCustom").value.trim();
 const status=document.getElementById("wfStatus").value;
 const date=document.getElementById("wfDate").value;
 const notes=document.getElementById("wfNotes").value;
 c.workflow.records[stage.id]={status,date,notes,selected,custom};
 c.workflow.history.push({time:new Date().toISOString(),stage:stage.name,status,summary:[...selected,custom,notes].filter(Boolean).join(" · ").slice(0,1200)});
 c.workflow.history=c.workflow.history.slice(-250);
 save("Updated litigation stage: "+stage.name);
 render();
}

function workflowAdvance(){
 const c=current();ensureWorkflow(c);
 const index=c.workflow.currentStage;
 if(index>=litigationStages.length-1)return;
 const chosen=[...document.querySelectorAll(".workflowNextOption:checked")].map(x=>x.value);
 const next=litigationStages[index+1];
 const r=workflowRecord(c,index+1);
 r.selected=[...new Set([...(r.selected||[]),...chosen])];
 c.workflow.records[next.id]=r;
 c.workflow.currentStage=index+1;
 c.workflow.history.push({time:new Date().toISOString(),stage:"Roadmap navigation",status:"Advanced",summary:"Opened "+next.name+". Carried forward: "+chosen.join("; ")});
 save("Opened next litigation stage: "+next.name);
 render();
}

function workflowGo(index){
 const c=current();ensureWorkflow(c);
 if(!Number.isInteger(index)||index<0||index>=litigationStages.length)return;
 c.workflow.currentStage=index;
 save("Revisited litigation stage: "+litigationStages[index].name);
 render();
}

function workflowReset(){
 render();
}

function workflowInstall(){
 const nav=document.getElementById("navigation");
 if(!nav.querySelector('[data-page="guided"]')){
  const b=document.createElement("button");
  b.className="nav-item";
  b.dataset.page="guided";
  b.innerHTML='⚖ <span>Guided litigation</span>';
  nav.insertBefore(b,nav.querySelector('[data-page="cases"]'));
 }
 const originalRender=render;
 render=function(){
  if(page==="guided"){
   renderHeader();
   document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page==="guided"));
   document.getElementById("pageTitle").textContent="Guided litigation";
   document.getElementById("pageSubtitle").textContent="Record each procedural stage and choose the next steps for this case.";
   document.getElementById("pageContent").innerHTML=workflowRender();
  }else originalRender();
 };
 workspace.cases.forEach(ensureWorkflow);
 localStorage.setItem(KEY,JSON.stringify(workspace));
 render();
}

workflowInstall();
