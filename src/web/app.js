"use strict";

const KEY = "zig-litigation-suite.workspace.v2";
const OLD_KEY = "zig-litigation-suite.case.v1";

function id(){
  if(globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return "case-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
}
function clone(v){return JSON.parse(JSON.stringify(v));}

function defaultChecklist(){
  return [
    ["Confirm each relevant agency or party received the request or filing",false],
    ["Record acknowledgment and tracking numbers",false],
    ["Calculate applicable statutory or court deadlines",false],
    ["Preserve original correspondence and source files",false],
    ["Identify proper parties, custodians, and addresses",false],
    ["Review jurisdiction, venue, and exhaustion",false],
    ["Confirm current court filing and service rules",false],
    ["Verify all factual allegations and supporting exhibits",false]
  ];
}
function blankCase(data={}){
  return {
    id:id(),
    title:data.title||"New matter",
    plaintiff:data.plaintiff||"",
    defendant:data.defendant||"",
    court:data.court||"",
    division:data.division||"",
    county:data.county||"",
    status:data.status||"Planning",
    caseNumber:data.caseNumber||"",
    servicePeriod:data.servicePeriod||"",
    address:data.address||"",
    archived:!!data.archived,
    claims:data.claims||[],
    evidence:data.evidence||[],
    deadlines:data.deadlines||[],
    documents:data.documents||[],
    checklist:data.checklist||defaultChecklist(),
    activity:data.activity||[]
  };
}
const originalCase = blankCase({
  title:"Hadley v. United States Department of the Army",
  plaintiff:"Eric Lloyd Hadley",
  defendant:"United States Department of the Army",
  court:"U.S. District Court, District of Nevada",
  division:"Las Vegas Division",
  county:"Clark County, Nevada",
  status:"Proposed — not filed",
  servicePeriod:"February 14, 2008 – October 9, 2009",
  address:"1455 N Main St, Apt C124 B13, Las Vegas, NV 89101",
  claims:[
    {name:"FOIA — unlawful withholding",authority:"5 U.S.C. § 552(a)(4)(B)",status:"Under evaluation",note:"Requires proof of a properly submitted request, agency receipt, applicable deadline, and improper withholding."},
    {name:"Privacy Act — access",authority:"5 U.S.C. § 552a(g)(1)(B)",status:"Under evaluation",note:"Confirm records coverage, exhaustion, and system-of-records requirements."},
    {name:"APA — failure to act",authority:"5 U.S.C. §§ 702, 706(1)",status:"Alternative theory",note:"Identify a discrete action legally required and assess alternative remedies."},
    {name:"Mandamus",authority:"28 U.S.C. § 1361",status:"Alternative theory",note:"Requires a clear nondiscretionary duty, a clear right, and no adequate alternative remedy."}
  ],
  documents:[
    {name:"Proposed FOIA complaint",type:"Pleading",status:"Draft",note:"Needs verified receipt dates, exhaustion analysis, and final review."},
    {name:"IFP application — AO 239",type:"Court form",status:"Not completed",note:"Financial affidavit must be completed truthfully and separately."},
    {name:"Army FOIA request — December 9, 2026",type:"Correspondence",status:"Sent copy",note:"Outgoing email is not proof of formal agency acceptance."},
    {name:"Trial Defense Services request — December 9, 2026",type:"Correspondence",status:"Sent copy",note:"Track separately from the general FOIA request."}
  ]
});

function normalizeCase(c){
  const base=blankCase(c||{});
  return {...base,...c,id:c?.id||base.id,
    claims:Array.isArray(c?.claims)?c.claims:[],
    evidence:Array.isArray(c?.evidence)?c.evidence.map(x=>({...x,id:x.id||id(),attachments:Array.isArray(x.attachments)?x.attachments:[]})):[],
    deadlines:Array.isArray(c?.deadlines)?c.deadlines:[],
    documents:Array.isArray(c?.documents)?c.documents:[],
    checklist:Array.isArray(c?.checklist)?c.checklist:defaultChecklist(),
    activity:Array.isArray(c?.activity)?c.activity:[],
    archived:!!c?.archived
  };
}
function load(){
  try{
    const saved=localStorage.getItem(KEY);
    if(saved){
      const parsed=JSON.parse(saved);
      if(Array.isArray(parsed.cases)&&parsed.cases.length){
        const cases=parsed.cases.map(normalizeCase);
        return {cases,activeCaseId:cases.some(c=>c.id===parsed.activeCaseId)?parsed.activeCaseId:cases[0].id};
      }
    }
  }catch(e){console.warn("Workspace data could not be read.",e);}
  try{
    const old=localStorage.getItem(OLD_KEY);
    if(old){
      const parsed=JSON.parse(old);
      const migrated=normalizeCase({...parsed.case,...parsed});
      delete migrated.case;
      return {cases:[migrated],activeCaseId:migrated.id};
    }
  }catch(e){console.warn("Legacy workspace migration failed.",e);}
  const first=normalizeCase(originalCase);
  return {cases:[first],activeCaseId:first.id};
}

let workspace=load();
let page="overview";
let searchTerm="";

// EVIDENCE VAULT PATCH — file bytes live in IndexedDB, not localStorage.
const EVIDENCE_DB_NAME = "zig-litigation-evidence-v1";
const EVIDENCE_DB_VERSION = 1;
const EVIDENCE_MAX_FILE_BYTES = 25 * 1024 * 1024;
const EVIDENCE_MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const EVIDENCE_MAX_BACKUP_BYTES = 40 * 1024 * 1024;

function openEvidenceDB(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){
   reject(new Error("This browser does not support local IndexedDB file storage."));
   return;
  }
  const request=indexedDB.open(EVIDENCE_DB_NAME,EVIDENCE_DB_VERSION);
  request.onupgradeneeded=()=>{
   const db=request.result;
   if(!db.objectStoreNames.contains("files")){
    const store=db.createObjectStore("files",{keyPath:"id"});
    store.createIndex("caseId","caseId",{unique:false});
    store.createIndex("evidenceId","evidenceId",{unique:false});
   }
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||new Error("Could not open Evidence Vault storage."));
  request.onblocked=()=>reject(new Error("Evidence Vault storage upgrade is blocked by another open tab."));
 });
}

async function putEvidenceBlob(record){
 const db=await openEvidenceDB();
 try{
  await new Promise((resolve,reject)=>{
   const tx=db.transaction("files","readwrite");
   tx.objectStore("files").put(record);
   tx.oncomplete=resolve;
   tx.onerror=()=>reject(tx.error||new Error("Could not save uploaded file."));
   tx.onabort=()=>reject(tx.error||new Error("File storage was cancelled."));
  });
 }finally{db.close();}
}

async function getEvidenceBlob(fileId){
 const db=await openEvidenceDB();
 try{
  return await new Promise((resolve,reject)=>{
   const request=db.transaction("files","readonly").objectStore("files").get(fileId);
   request.onsuccess=()=>resolve(request.result||null);
   request.onerror=()=>reject(request.error||new Error("Could not retrieve the stored file."));
  });
 }finally{db.close();}
}

async function getEvidenceFilesByIndex(indexName,indexValue){
 const db=await openEvidenceDB();
 try{
  return await new Promise((resolve,reject)=>{
   const request=db.transaction("files","readonly").objectStore("files").index(indexName).getAll(indexValue);
   request.onsuccess=()=>resolve(request.result||[]);
   request.onerror=()=>reject(request.error||new Error("Could not list stored files."));
  });
 }finally{db.close();}
}

async function deleteEvidenceBlob(fileId){
 const db=await openEvidenceDB();
 try{
  await new Promise((resolve,reject)=>{
   const tx=db.transaction("files","readwrite");
   tx.objectStore("files").delete(fileId);
   tx.oncomplete=resolve;
   tx.onerror=()=>reject(tx.error||new Error("Could not delete stored file."));
   tx.onabort=()=>reject(tx.error||new Error("File deletion was cancelled."));
  });
 }finally{db.close();}
}

async function deleteEvidenceFilesForEntry(evidenceId){
 const records=await getEvidenceFilesByIndex("evidenceId",evidenceId);
 if(!records.length)return;
 const db=await openEvidenceDB();
 try{
  await new Promise((resolve,reject)=>{
   const tx=db.transaction("files","readwrite");
   const store=tx.objectStore("files");
   records.forEach(record=>store.delete(record.id));
   tx.oncomplete=resolve;
   tx.onerror=()=>reject(tx.error||new Error("Could not remove the entry's files."));
   tx.onabort=()=>reject(tx.error||new Error("File removal was cancelled."));
  });
 }finally{db.close();}
}

function downloadBlob(blob,name){
 const url=URL.createObjectURL(blob);
 const link=document.createElement("a");
 link.href=url;
 link.download=name||"evidence-file";
 document.body.appendChild(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}

async function downloadEvidenceFile(fileId){
 try{
  const record=await getEvidenceBlob(fileId);
  if(!record)throw new Error("The original file is not present in this browser's Evidence Vault.");
  downloadBlob(record.blob,record.name);
 }catch(error){alert(error.message||String(error));}
}

async function uploadEvidenceFiles(evidenceIndex=-1){
 const picker=document.createElement("input");
 picker.type="file";
 picker.multiple=true;
 picker.accept="*/*";
 picker.onchange=async()=>{
  const files=Array.from(picker.files||[]);
  if(!files.length)return;
  const total=files.reduce((sum,file)=>sum+file.size,0);
  const tooLarge=files.find(file=>file.size>EVIDENCE_MAX_FILE_BYTES);
  if(tooLarge){
   alert("File too large: "+tooLarge.name+"\nMaximum per file: 25 MB.");
   return;
  }
  if(total>EVIDENCE_MAX_UPLOAD_BYTES){
   alert("This upload selection exceeds 50 MB. Upload a smaller group of files.");
   return;
  }
  const c=current();
  const existing=evidenceIndex>=0?c.evidence[evidenceIndex]:null;
  if(evidenceIndex>=0&&!existing){
   alert("The selected evidence entry no longer exists.");
   return;
  }
  let saved=0;
  try{
   for(const file of files){
    const evidence=existing||{
     id:id(),
     title:file.name,
     date:"",
     kind:"Uploaded document",
     description:"Original file uploaded to the local Evidence Vault.",
     verified:false,
     attachments:[]
    };
    evidence.id=evidence.id||id();
    evidence.attachments=Array.isArray(evidence.attachments)?evidence.attachments:[];
    const fileId=id();
    const metadata={
     id:fileId,
     name:file.name,
     type:file.type||"application/octet-stream",
     size:file.size,
     addedAt:new Date().toISOString()
    };
    await putEvidenceBlob({
     ...metadata,
     caseId:c.id,
     evidenceId:evidence.id,
     blob:file
    });
    evidence.attachments.push(metadata);
    if(!existing)c.evidence.push(evidence);
    saved++;
   }
   save(saved+" evidence file"+(saved===1?"":"s")+" uploaded");
   render();
   alert(saved+" file"+(saved===1?"":"s")+" saved to this case's Evidence Vault.");
  }catch(error){
   alert("Upload stopped after "+saved+" file(s).\n"+(error.message||String(error))+"\nCheck the Evidence Register for files already saved.");
   if(saved){save("Partially completed evidence upload");render();}
  }
 };
 picker.click();
}

async function deleteEvidenceAttachment(evidenceIndex,fileIndex){
 const c=current();
 const entry=c.evidence[evidenceIndex];
 const attachment=entry?.attachments?.[fileIndex];
 if(!attachment)return;
 if(!confirm("Permanently remove this stored file from the Evidence Vault?"))return;
 try{
  await deleteEvidenceBlob(attachment.id);
  entry.attachments.splice(fileIndex,1);
  save("Removed evidence attachment: "+attachment.name);
  render();
 }catch(error){alert(error.message||String(error));}
}

function blobAsDataURL(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(reader.error||new Error("Could not read a file for backup."));
  reader.readAsDataURL(blob);
 });
}

async function evidenceFilesForBackup(cases){
 const caseIds=new Set(cases.map(c=>c.id));
 let records=[];
 for(const caseId of caseIds){
  records=records.concat(await getEvidenceFilesByIndex("caseId",caseId));
 }
 const total=records.reduce((sum,r)=>sum+(r.size||0),0);
 if(total>EVIDENCE_MAX_BACKUP_BYTES){
  throw new Error("Attached files total more than 40 MB. Use the individual Download buttons in the Evidence Register to back up the files separately.");
 }
 const output=[];
 for(const record of records){
  output.push({
   id:record.id,
   caseId:record.caseId,
   evidenceId:record.evidenceId,
   name:record.name,
   type:record.type,
   size:record.size,
   addedAt:record.addedAt,
   dataUrl:await blobAsDataURL(record.blob)
  });
 }
 return output;
}


function activeCase(){
  return workspace.cases.find(c=>c.id===workspace.activeCaseId)||workspace.cases[0];
}
function save(message="Workspace updated"){
  const c=activeCase();
  if(c){
    c.activity.unshift({time:new Date().toISOString(),text:message});
    c.activity=c.activity.slice(0,50);
  }
  localStorage.setItem(KEY,JSON.stringify(workspace));
}
function esc(v){
  return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function empty(text){return `<div class="empty">${esc(text)}</div>`;}
function stat(label,value,sub){return `<div class="stat"><div class="label">${label}</div><strong>${value}</strong><small>${sub}</small></div>`;}
function panel(title,body,action=""){
  return `<section class="panel"><div class="panel-head"><h2>${title}</h2>${action}</div>${body}</section>`;
}
function renderHeader(){
  const c=activeCase();
  document.getElementById("caseName").textContent=c.title;
  document.getElementById("caseSelect").innerHTML=workspace.cases.filter(x=>!x.archived).map(x=>`<option value="${esc(x.id)}" ${x.id===c.id?"selected":""}>${esc(x.title)}</option>`).join("")||`<option value="${esc(c.id)}">${esc(c.title)}</option>`;
}
function render(){
  renderHeader();
  document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
  const titles={
    overview:["Case overview","Organize this matter's record, deadlines, and documents."],
    claims:["Claims & legal theories","Track authority, elements, status, and supporting facts."],
    evidence:["Evidence register","Catalog this case's source documents and preserve provenance."],
    deadlines:["Deadlines","Record triggering events and manually verified deadlines."],
    documents:["Documents","Track pleadings, applications, correspondence, and drafts."],
    filing:["Filing readiness","Complete this case's procedural checklist."],
    cases:["All cases and search","Manage independent matters and search across their records."],
    settlement:["Settlement funds & escrow","Track publicly documented settlement funds, escrow references, sources, and research for this case."]
  };
  document.getElementById("pageTitle").textContent=titles[page][0];
  document.getElementById("pageSubtitle").textContent=titles[page][1];
  document.getElementById("pageContent").innerHTML=pages[page]();
  if(page==="settlement") loadSettlementPage();
  if(page==="cases"){
    const input=document.getElementById("globalSearch");
    if(input){input.value=searchTerm;input.addEventListener("input",()=>{searchTerm=input.value;renderSearchResults();});}
  }
}
function current(){
  return activeCase();
}

const pages={
overview(){
  const c=current();
  const pending=c.checklist.filter(x=>!x[1]).length;
  const verified=c.evidence.filter(x=>x.verified).length;
  const active=workspace.cases.filter(x=>!x.archived).length;
  return `<div class="grid">
    ${stat("Evidence entries",c.evidence.length,`${verified} marked verified`)}
    ${stat("Legal theories",c.claims.length,"Requires legal review")}
    ${stat("Tracked deadlines",c.deadlines.length,"Verify triggering dates")}
    ${stat("Open checklist items",pending,"Before filing")}
  </div>
  ${panel("Case information",`<table class="case-table">
    <tr><td>Caption</td><td><strong>${esc(c.title)}</strong></td></tr>
    <tr><td>Plaintiff</td><td>${esc(c.plaintiff)}</td></tr>
    <tr><td>Defendant</td><td>${esc(c.defendant)}</td></tr>
    <tr><td>Court</td><td>${esc(c.court)}</td></tr>
    <tr><td>Division / venue</td><td>${esc(c.division)} · ${esc(c.county)}</td></tr>
    <tr><td>Case number</td><td>${esc(c.caseNumber||"Not assigned")}</td></tr>
    <tr><td>Status</td><td><span class="tag warn">${esc(c.status)}</span></td></tr>
    <tr><td>Service period</td><td>${esc(c.servicePeriod)}</td></tr>
  </table>`,`<button class="button small" onclick="editCase()">Edit case</button>`)}
  ${panel("Workspace",`<p class="muted">${workspace.cases.length} total cases · ${active} active cases · ${workspace.cases.filter(x=>x.archived).length} archived cases.</p><p class="muted">Each case has separate records. Switching cases does not merge or overwrite their evidence, claims, deadlines, documents, or checklists.</p>`)}
  ${panel("Important case cautions",`<p class="muted">Outgoing emails are evidence of what was sent. They do not alone establish formal receipt, a tracking number, an agency determination, or deliberate avoidance.</p><p class="muted">Keep distinct statutes and potential causes of action analytically separate. A damages claim requires an independent statutory basis and supporting facts.</p>`)}
  ${panel("Recent activity",c.activity.length?`<div class="list">${c.activity.slice(0,6).map(a=>`<div class="item"><div>${esc(a.text)}<p>${esc(a.time)}</p></div></div>`).join("")}</div>`:empty("No activity recorded yet."))}
  `;
},
claims(){
 const c=current();
 return panel("Legal theories",`<div class="list">${c.claims.map((x,i)=>`<div class="item"><div><strong>${esc(x.name)}</strong><p>${esc(x.authority)}</p><p>${esc(x.note)}</p><span class="tag">${esc(x.status)}</span></div><div class="item-actions"><button class="button small" onclick="editClaim(${i})">Edit</button><button class="button small danger" onclick="removeItem('claims',${i})">Delete</button></div></div>`).join("")||empty("No claims added to this case.")}</div>`,`<button class="button small" onclick="addClaim()">Add theory</button>`) + panel("Legal analysis reminder",`<p class="muted">Jurisdictional statutes, remedial statutes, and causes of action are not interchangeable. Do not plead a theory solely because its name sounds applicable.</p>`);
},
evidence(){
 const c=current();
 const entries=c.evidence.map((x,i)=>{
  const attachments=Array.isArray(x.attachments)?x.attachments:[];
  return `<div class="item evidence-entry"><div class="evidence-main">
   <strong>${esc(x.title)}</strong>
   <p>${esc(x.date)} · ${esc(x.kind)}</p>
   <p>${esc(x.description)}</p>
   <span class="tag ${x.verified?"good":"warn"}">${x.verified?"Verified against source":"Not yet verified"}</span>
   <div class="evidence-files">
    <strong>Attached files (${attachments.length})</strong>
    ${attachments.length?attachments.map((a,j)=>`<div class="evidence-file">
     <span>${esc(a.name)} <small>${(Number(a.size||0)/1024/1024).toFixed(2)} MB</small></span>
     <div class="item-actions">
      <button class="button small" onclick="downloadEvidenceFile('${esc(a.id)}')">Download</button>
      <button class="button small danger" onclick="deleteEvidenceAttachment(${i},${j})">Remove file</button>
     </div>
    </div>`).join(""):`<p class="muted">No original files attached.</p>`}
   </div>
  </div><div class="item-actions evidence-actions">
   <button class="button small" onclick="uploadEvidenceFiles(${i})">Attach files</button>
   <button class="button small" onclick="editEvidence(${i})">Edit</button>
   <button class="button small danger" onclick="removeItem('evidence',${i})">Delete</button>
  </div></div>`;
 }).join("");
 return panel("Evidence register",`<div class="evidence-upload-note">
  <strong>Local Evidence Vault</strong>
  <p class="muted">Upload original documents and files into this case. Files stay in this browser's local storage and are not sent to a server.</p>
  <p class="muted">Maximum 25 MB per file; 50 MB per upload selection.</p>
  <button class="button primary" onclick="uploadEvidenceFiles()">Upload files as new evidence entries</button>
 </div><div class="list">${entries||empty("No evidence cataloged for this case. Upload files or add a manual evidence entry.")}</div>`,
 `<button class="button small" onclick="addEvidence()">Add evidence entry</button>`) +
 panel("Evidence preservation",`<p class="muted">Keep original files unchanged. Record where each item came from, when it was obtained, and whether it has been checked against the original source. Download important originals separately as an additional backup.</p>`);
},
deadlines(){
 const c=current();
 return panel("Deadlines",`<div class="list">${c.deadlines.map((x,i)=>`<div class="item"><div><strong>${esc(x.title)}</strong><p>Trigger: ${esc(x.trigger)} · Date: ${esc(x.date||"Not calculated")}</p><p>${esc(x.note)}</p><span class="tag ${x.verified?"good":"warn"}">${x.verified?"Deadline verified":"Unverified — do not rely"}</span></div><div class="item-actions"><button class="button small" onclick="editDeadline(${i})">Edit</button><button class="button small danger" onclick="removeItem('deadlines',${i})">Delete</button></div></div>`).join("")||empty("No deadlines entered for this case.")}</div>`,`<button class="button small" onclick="addDeadline()">Add deadline</button>`) + panel("Deadline warning",`<p class="muted">The system does not infer agency receipt from a sent timestamp. Manually verify the triggering event, applicable rule, extensions, holidays, and any appeal history.</p>`);
},
documents(){
 const c=current();
 return panel("Documents",`<div class="list">${c.documents.map((x,i)=>`<div class="item"><div><strong>${esc(x.name)}</strong><p>${esc(x.type)} · ${esc(x.status)}</p><p>${esc(x.note)}</p></div><div class="item-actions"><button class="button small" onclick="editDocument(${i})">Edit</button><button class="button small danger" onclick="removeItem('documents',${i})">Delete</button></div></div>`).join("")||empty("No documents for this case.")}</div>`,`<button class="button small" onclick="addDocument()">Add document</button>`) + panel("Document output",`<p class="muted">Print / PDF creates a printable snapshot of the current screen. Export active case creates a JSON backup. Court-ready PDF pleading generation is not included in this release.</p>`);
},
filing(){
 const c=current();
 return panel("Filing readiness checklist",`<div class="list">${c.checklist.map((x,i)=>`<label class="item"><span><input type="checkbox" ${x[1]?"checked":""} onchange="toggleCheck(${i},this.checked)"> ${esc(x[0])}</span><span class="tag ${x[1]?"good":"warn"}">${x[1]?"Complete":"Open"}</span></label>`).join("")}</div>`) + panel("Filing status",`<p><strong>${esc(c.status)}</strong></p><p class="muted">This application does not file documents, contact the court, serve defendants, or provide legal advice.</p>`);
},

settlement(){
 return `
 <section class="panel">
   <div class="panel-head">
     <h2>Settlement funds & escrow records</h2>
     <button class="button primary small" onclick="createSettlementFund()">+ Add record</button>
   </div>
   <p class="muted">Records are stored by the local server and linked to this case and its defendant. Use public court filings, government disclosures, published agreements, SEC disclosures, or documents you are authorized to provide.</p>
   <p class="muted">This feature does not access private bank accounts or nonpublic financial records. A lead is not proof that an account or fund exists.</p>
   <div id="settlementFundList">${empty("Loading settlement records…")}</div>
 </section>
 <section class="panel">
   <div class="panel-head">
     <h2>Settlement research</h2>
     <button class="button small primary" onclick="createSettlementResearch()">+ New research</button>
   </div>
   <p class="muted">Record research questions and preserve their status and notes. This workspace does not automatically search the internet or government databases.</p>
   <div id="settlementResearchList">${empty("Loading research records…")}</div>
 </section>
 <section class="panel">
   <h2>Cross-case defendant lookup</h2>
   <p class="muted">Search records using this case's defendant key. Identical names can refer to different legal entities; verify identity before treating records as belonging to the same defendant.</p>
   <button class="button small" onclick="searchSettlementAcrossCases()">Search this defendant across cases</button>
   <div id="settlementCrossCaseResults"></div>
 </section>`;
},

cases(){
 return `<section class="panel"><div class="panel-head"><h2>Case manager</h2><button class="button primary small" onclick="createCase()">+ Create case</button></div><input id="globalSearch" class="search-input" placeholder="Search cases, parties, claims, evidence, deadlines, documents..."><div id="searchResults"></div></section><section class="panel"><div class="panel-head"><h2>All matters</h2><span class="tag">${workspace.cases.length} total</span></div><div class="list">${workspace.cases.map(x=>`<div class="case-card ${x.archived?"archived":""}"><div class="row"><h3>${esc(x.title)}</h3><span class="tag ${x.archived?"":"good"}">${x.archived?"Archived":"Active"}</span></div><p>${esc(x.defendant||"Defendant not specified")} · ${esc(x.court||"Court not specified")}</p><p>${esc(x.status)} ${x.caseNumber?"· "+esc(x.caseNumber):""}</p><div class="row"><button class="button small primary" onclick="switchCase('${esc(x.id)}')">Open case</button><button class="button small" onclick="editCase('${esc(x.id)}')">Edit</button><button class="button small" onclick="exportCase('${esc(x.id)}')">Export</button>${x.archived?`<button class="button small" onclick="archiveCase('${esc(x.id)}',false)">Restore</button>`:`<button class="button small" onclick="archiveCase('${esc(x.id)}',true)">Archive</button>`}</div></div>`).join("")}</div></section>`;
}
};

function renderSearchResults(){
 const target=document.getElementById("searchResults");
 if(!target)return;
 const q=searchTerm.trim().toLowerCase();
 if(!q){target.innerHTML=empty("Enter a search term to search across all cases and records.");return;}
 const results=[];
 for(const c of workspace.cases){
   const add=(type,title,detail)=>results.push({caseId:c.id,caseTitle:c.title,type,title,detail});
   if([c.title,c.plaintiff,c.defendant,c.court,c.caseNumber].join(" ").toLowerCase().includes(q))add("Case","Case details",c.defendant+" · "+c.court);
   for(const key of ["claims","evidence","deadlines","documents"]){
     for(const item of c[key]){
       const text=Object.values(item).join(" ").toLowerCase();
       if(text.includes(q))add(key.slice(0,-1),item.title||item.name||item.kind||"Record",item.authority||item.description||item.note||item.status||"");
     }
   }
 }
 target.innerHTML=results.length?`<div class="list">${results.map(x=>`<div class="item"><div><strong>${esc(x.title)}</strong><p>${esc(x.caseTitle)} · ${esc(x.type)}</p><p>${esc(x.detail)}</p></div><button class="button small" onclick="switchCase('${esc(x.caseId)}')">Open case</button></div>`).join("")}</div>`:empty("No matching records.");
}

function showModal(title,html,onSave){
 document.getElementById("modalTitle").textContent=title;
 document.getElementById("modalBody").innerHTML=html;
 document.getElementById("modal").classList.remove("hidden");
 document.getElementById("modalSave")?.remove();
 const btn=document.createElement("button");
 btn.id="modalSave";btn.className="button primary";btn.textContent="Save";
 btn.onclick=()=>{
   const data={};
   document.querySelectorAll("#modalBody [name]").forEach(el=>data[el.name]=el.type==="checkbox"?el.checked:el.value);
   onSave(data);
   document.getElementById("modal").classList.add("hidden");
   save(title+" saved");
   render();
 };
 document.getElementById("modalBody").appendChild(btn);
}
function field(label,name,value="",type="text",full=false){
 return `<div class="field ${full?"full":""}"><label>${label}</label>${type==="textarea"?`<textarea name="${name}">${esc(value)}</textarea>`:`<input name="${name}" type="${type}" value="${esc(value)}">`}</div>`;
}
function editCase(caseId=current().id){
 const c=workspace.cases.find(x=>x.id===caseId);
 if(!c)return;
 showModal("Edit case",`<div class="form-grid">${field("Caption","title",c.title,"text",true)}${field("Plaintiff","plaintiff",c.plaintiff)}${field("Defendant","defendant",c.defendant)}${field("Court","court",c.court)}${field("Division","division",c.division)}${field("County","county",c.county)}${field("Status","status",c.status)}${field("Case number","caseNumber",c.caseNumber)}${field("Service period","servicePeriod",c.servicePeriod)}${field("Mailing address","address",c.address,"textarea",true)}</div>`,d=>Object.assign(c,d));
}
function createCase(){
 showModal("Create independent case",`<div class="form-grid">${field("Case caption / name","title","New matter","text",true)}${field("Plaintiff","plaintiff")}${field("Defendant","defendant")}${field("Court","court")}${field("Division","division")}${field("County","county")}${field("Status","status","Planning")}${field("Case number","caseNumber")}</div>`,d=>{
   const c=blankCase(d);
   workspace.cases.push(c);
   workspace.activeCaseId=c.id;
   page="overview";
 });
}
function switchCase(caseId){
 const c=workspace.cases.find(x=>x.id===caseId&&!x.archived);
 if(!c)return;
 workspace.activeCaseId=c.id;
 page="overview";
 save("Switched active case");
 render();
}
function archiveCase(caseId,archived){
 const c=workspace.cases.find(x=>x.id===caseId);
 if(!c)return;
 if(archived&&workspace.cases.filter(x=>!x.archived).length<=1){alert("Keep at least one active case.");return;}
 c.archived=archived;
 if(archived&&workspace.activeCaseId===c.id){
   workspace.activeCaseId=workspace.cases.find(x=>!x.archived)?.id;
   page="overview";
 }
 save(archived?"Case archived":"Case restored");
 render();
}
function addEvidence(i=-1){
 const c=current(),x=i>=0?c.evidence[i]:{title:"",date:"",kind:"Email",description:"",verified:false};
 showModal("Evidence entry",`<div class="form-grid">${field("Title","title",x.title)}${field("Date","date",x.date,"date")}${field("Type / source","kind",x.kind)}${field("Description and provenance","description",x.description,"textarea",true)}<div class="field full"><label><input name="verified" type="checkbox" ${x.verified?"checked":""}> Verified against original source</label></div></div>`,d=>{if(i<0)c.evidence.push(d);else c.evidence[i]={...c.evidence[i],...d,id:c.evidence[i].id||id(),attachments:Array.isArray(c.evidence[i].attachments)?c.evidence[i].attachments:[]};});
}
function addDeadline(i=-1){
 const c=current(),x=i>=0?c.deadlines[i]:{title:"",trigger:"",date:"",note:"",verified:false};
 showModal("Deadline entry",`<div class="form-grid">${field("Deadline","title",x.title)}${field("Triggering event","trigger",x.trigger)}${field("Date (manual)","date",x.date,"date")}${field("Notes / rule","note",x.note,"textarea",true)}<div class="field full"><label><input name="verified" type="checkbox" ${x.verified?"checked":""}> Date independently verified</label></div></div>`,d=>{if(i<0)c.deadlines.push(d);else c.deadlines[i]=d;});
}
function addClaim(i=-1){
 const c=current(),x=i>=0?c.claims[i]:{name:"",authority:"",status:"Under evaluation",note:""};
 showModal("Legal theory",`<div class="form-grid">${field("Claim name","name",x.name)}${field("Authority","authority",x.authority)}${field("Status","status",x.status)}${field("Elements / factual support / limitations","note",x.note,"textarea",true)}</div>`,d=>{if(i<0)c.claims.push(d);else c.claims[i]=d;});
}
function addDocument(i=-1){
 const c=current(),x=i>=0?c.documents[i]:{name:"",type:"",status:"Draft",note:""};
 showModal("Document record",`<div class="form-grid">${field("Document name","name",x.name)}${field("Type","type",x.type)}${field("Status","status",x.status)}${field("Notes","note",x.note,"textarea",true)}</div>`,d=>{if(i<0)c.documents.push(d);else c.documents[i]=d;});
}
function editEvidence(i){addEvidence(i)}
function editDeadline(i){addDeadline(i)}
function editClaim(i){addClaim(i)}
function editDocument(i){addDocument(i)}
async function removeItem(key,i){
 if(!confirm("Delete this entry from the active case?"))return;
 const c=current();
 const item=c[key][i];
 if(key==="evidence"&&item?.id){
  try{await deleteEvidenceFilesForEntry(item.id);}
  catch(error){
   alert("The evidence entry was not deleted because its stored files could not be removed. "+(error.message||String(error)));
   return;
  }
 }
 c[key].splice(i,1);
 save("Deleted "+key+" entry");
 render();
}
function toggleCheck(i,v){
 current().checklist[i][1]=v;
 save("Updated filing checklist");
 render();
}
function safeName(s){return String(s||"case").replace(/[^a-z0-9_-]+/gi,"_").slice(0,70);}
function downloadJSON(data,name){
 const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

async function restoreBackupFile(file){
 if(!file) return;
 const MAX_BACKUP_JSON_BYTES=70*1024*1024;
 if(file.size>MAX_BACKUP_JSON_BYTES){
  throw new Error("Backup JSON exceeds the 70 MB import limit.");
 }

 const parsed=JSON.parse(await file.text());
 let sourceCases=[];
 let sourceActiveId=null;

 if(parsed?.format==="zig-litigation-case"&&parsed.version===3){
  if(!parsed.case||typeof parsed.case!=="object")throw new Error("The case backup has no valid case record.");
  sourceCases=[parsed.case];
  sourceActiveId=parsed.case.id;
 }else if(parsed?.format==="zig-litigation-workspace"&&parsed.version===3){
  if(!parsed.workspace||!Array.isArray(parsed.workspace.cases)||!parsed.workspace.cases.length){
   throw new Error("The workspace backup contains no cases.");
  }
  sourceCases=parsed.workspace.cases;
  sourceActiveId=parsed.workspace.activeCaseId;
 }else{
  throw new Error("Unsupported backup format. Select a version 3 case or workspace backup.");
 }

 if(sourceCases.length>500)throw new Error("The backup contains more than 500 cases.");

 const importedCases=[];
 const caseIdMap=new Map();
 const evidenceIdMap=new Map();
 const fileIdMap=new Map();
 const metadataMap=new Map();

 const mapKey=(caseId,itemId)=>String(caseId)+"::"+String(itemId);

 for(const raw of sourceCases){
  if(!raw||typeof raw!=="object"||!raw.id){
   throw new Error("A case in this backup is missing its original ID.");
  }
  const oldCaseId=String(raw.id);
  if(caseIdMap.has(oldCaseId))throw new Error("The backup contains duplicate case IDs.");

  const c=normalizeCase(raw);
  const newCaseId=id();
  caseIdMap.set(oldCaseId,newCaseId);
  c.id=newCaseId;

  const originalTitle=String(c.title||"Imported matter");
  c.title=originalTitle+" (Imported)";
  c.activity=Array.isArray(c.activity)?c.activity.slice():[];
  c.activity.unshift({
   time:new Date().toISOString(),
   text:"Imported from a version 3 backup; original case retained separately."
  });
  c.activity=c.activity.slice(0,50);

  for(const evidence of c.evidence){
   const oldEvidenceId=String(evidence.id);
   const newEvidenceId=id();
   evidenceIdMap.set(mapKey(oldCaseId,oldEvidenceId),newEvidenceId);
   evidence.id=newEvidenceId;

   evidence.attachments=Array.isArray(evidence.attachments)?evidence.attachments:[];
   for(const attachment of evidence.attachments){
    if(!attachment||!attachment.id)throw new Error("An attachment is missing its file ID.");
    const oldFileId=String(attachment.id);
    const key=mapKey(oldCaseId,oldFileId);
    if(fileIdMap.has(key))throw new Error("Duplicate attachment ID found in the backup.");

    const newFileId=id();
    fileIdMap.set(key,newFileId);

    const metadata={
     id:newFileId,
     name:String(attachment.name||"Untitled attachment"),
     type:String(attachment.type||"application/octet-stream"),
     size:Number(attachment.size||0),
     addedAt:String(attachment.addedAt||new Date().toISOString())
    };
    if(!Number.isFinite(metadata.size)||metadata.size<0||metadata.size>EVIDENCE_MAX_FILE_BYTES){
     throw new Error("An attachment has an invalid size or exceeds the 25 MB file limit.");
    }
    Object.assign(attachment,metadata);
    metadataMap.set(key,{
     caseId:newCaseId,
     evidenceId:newEvidenceId,
     metadata
    });
   }
  }
  importedCases.push(c);
 }

 const sourceFiles=Array.isArray(parsed.evidenceFiles)?parsed.evidenceFiles:[];
 const preparedRecords=[];
 const seenBackupFiles=new Set();
 let totalBytes=0;

 for(const source of sourceFiles){
  if(!source||typeof source!=="object"||!source.id||!source.caseId||!source.evidenceId){
   throw new Error("An attached-file backup record is missing required identifiers.");
  }

  const oldCaseId=String(source.caseId);
  const oldFileId=String(source.id);
  const oldEvidenceId=String(source.evidenceId);
  const key=mapKey(oldCaseId,oldFileId);

  if(seenBackupFiles.has(key))throw new Error("The backup contains a duplicate stored-file record.");
  seenBackupFiles.add(key);

  const mappedCaseId=caseIdMap.get(oldCaseId);
  const mappedEvidenceId=evidenceIdMap.get(mapKey(oldCaseId,oldEvidenceId));
  const mappedFile=metadataMap.get(key);

  if(!mappedCaseId||!mappedEvidenceId||!mappedFile){
   throw new Error("A stored file does not match an attachment in its case.");
  }
  if(mappedFile.evidenceId!==mappedEvidenceId){
   throw new Error("A stored file is linked to a different evidence entry.");
  }
  if(typeof source.dataUrl!=="string"||!source.dataUrl.startsWith("data:")){
   throw new Error("An attached file is missing its embedded data.");
  }

  const response=await fetch(source.dataUrl);
  if(!response.ok)throw new Error("Could not decode an attached file.");
  const blob=await response.blob();

  if(blob.size>EVIDENCE_MAX_FILE_BYTES){
   throw new Error("An attached file exceeds the 25 MB limit.");
  }

  const expectedSize=Number(mappedFile.metadata.size);
  if(!Number.isFinite(expectedSize)||expectedSize!==blob.size){
   throw new Error("An attached file's size does not match its evidence attachment metadata.");
  }
  if(Number(source.size)!==blob.size){
   throw new Error("An attached file's stored size does not match its backup data.");
  }

  const expectedType=String(mappedFile.metadata.type||"application/octet-stream").trim().toLowerCase();
  const storedType=String(source.type||"application/octet-stream").trim().toLowerCase();
  const dataUrlHeader=source.dataUrl.slice(5,source.dataUrl.indexOf(","));
  const dataUrlType=(dataUrlHeader.split(";")[0]||"text/plain").trim().toLowerCase();
  const decodedType=String(blob.type||"application/octet-stream").trim().toLowerCase();

  if(storedType!==expectedType){
   throw new Error("An attached file's stored MIME type does not match its evidence attachment metadata.");
  }
  if(dataUrlType!==expectedType||decodedType!==expectedType){
   throw new Error("An attached file's embedded data MIME type does not match its evidence attachment metadata.");
  }

  totalBytes+=blob.size;
  if(totalBytes>EVIDENCE_MAX_BACKUP_BYTES){
   throw new Error("The backup contains more than the 40 MB attachment restore limit.");
  }

  const metadata=mappedFile.metadata;
  preparedRecords.push({
   ...metadata,
   caseId:mappedCaseId,
   evidenceId:mappedEvidenceId,
   blob
  });
 }

 if(seenBackupFiles.size!==metadataMap.size){
  const missing=[];
  for(const [key,mapped] of metadataMap){
   if(!seenBackupFiles.has(key))missing.push(mapped.metadata.name);
  }
  throw new Error("The backup is missing embedded data for these attachments: "+missing.join(", "));
 }

 const candidate={
  cases:workspace.cases.concat(importedCases),
  activeCaseId:caseIdMap.get(String(sourceActiveId))||importedCases[0].id
 };

 const storedIds=[];
 const previousSaved=localStorage.getItem(KEY);
 const previousWorkspace=workspace;
 const previousPage=page;
 const previousSearchTerm=searchTerm;

 try{
  for(const record of preparedRecords){
   await putEvidenceBlob(record);
   storedIds.push(record.id);
  }

  localStorage.setItem(KEY,JSON.stringify(candidate));

  workspace=candidate;
  page="overview";
  searchTerm="";
  render();
 }catch(error){
  const rollbackErrors=[];

  workspace=previousWorkspace;
  page=previousPage;
  searchTerm=previousSearchTerm;

  try{
   if(previousSaved===null)localStorage.removeItem(KEY);
   else localStorage.setItem(KEY,previousSaved);
  }catch(storageError){
   rollbackErrors.push("Workspace rollback failed: "+(storageError.message||String(storageError)));
  }

  try{
   render();
  }catch(renderError){
   rollbackErrors.push("Previous screen could not be redrawn: "+(renderError.message||String(renderError)));
  }

  for(const storedId of storedIds){
   try{
    await deleteEvidenceBlob(storedId);
   }catch(rollbackError){
    rollbackErrors.push("File rollback failed: "+(rollbackError.message||String(rollbackError)));
   }
  }

  if(rollbackErrors.length){
   throw new Error(
    "Restore failed: "+(error.message||String(error))+
    "\nRollback warnings: "+rollbackErrors.join("; ")
   );
  }
  throw error;
 }

 alert(
  importedCases.length+" case(s) imported successfully.\n"+
  preparedRecords.length+" original file(s) restored.\n"+
  "Existing cases were preserved."
 );
}

async function handleBackupRestore(file){
 try{
  await restoreBackupFile(file);
 }catch(error){
  alert("Backup restore failed. The existing workspace was not intentionally replaced.\n"+(error.message||String(error)));
 }
}

async function exportCase(caseId=current().id){
 const c=workspace.cases.find(x=>x.id===caseId);
 if(!c)return;
 try{
  const evidenceFiles=await evidenceFilesForBackup([c]);
  downloadJSON({
   format:"zig-litigation-case",
   version:3,
   exportedAt:new Date().toISOString(),
   case:c,
   evidenceFiles
  },safeName(c.title)+"-backup.json");
 }catch(error){alert("Case backup could not be created. "+(error.message||String(error)));}
}
async function exportWorkspace(){
 try{
  const evidenceFiles=await evidenceFilesForBackup(workspace.cases);
  downloadJSON({
   format:"zig-litigation-workspace",
   version:3,
   exportedAt:new Date().toISOString(),
   workspace,
   evidenceFiles
  },"litigation-workspace-backup.json");
 }catch(error){alert("Workspace backup could not be created. "+(error.message||String(error)));}
}

// SETTLEMENT FUNDS FRONTEND
function settlementDefendantKey(c=current()){
 const name=String(c.defendant||"").trim().toLowerCase();
 if(!name)return "case-"+String(c.id);
 return "defendant-"+name.normalize("NFKC").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,100);
}
async function settlementApi(path,method="GET",body=null){
 const options={method,headers:{"Accept":"application/json"}};
 if(body!==null){
   options.headers["Content-Type"]="application/json";
   options.body=JSON.stringify(body);
 }
 const response=await fetch(path,options);
 const textBody=await response.text();
 let data;
 try{data=textBody?JSON.parse(textBody):null;}
 catch{throw new Error("Server returned a non-JSON response (HTTP "+response.status+").");}
 if(!response.ok)throw new Error(data?.error||("HTTP "+response.status));
 return data;
}
function settlementStatusTag(status){
 const good=status==="confirmed"||status==="completed";
 const warn=status==="unverified"||status==="pending"||status==="investigating"||status==="lead";
 return `<span class="tag ${good?"good":warn?"warn":""}">${esc(status||"unknown")}</span>`;
}
function settlementDate(value){
 if(!value)return "Not recorded";
 const n=Number(value);
 if(Number.isFinite(n)&&n>0)return new Date(n*1000).toLocaleString();
 return String(value);
}
async function loadSettlementPage(){
 const funds=document.getElementById("settlementFundList");
 const research=document.getElementById("settlementResearchList");
 if(!funds||!research)return;
 const c=current();
 try{
   const [fundRows,researchRows]=await Promise.all([
     settlementApi("/api/cases/"+encodeURIComponent(c.id)+"/settlement-funds"),
     settlementApi("/api/cases/"+encodeURIComponent(c.id)+"/settlement-research")
   ]);
   if(page!=="settlement"||current().id!==c.id)return;
   renderSettlementFunds(Array.isArray(fundRows)?fundRows:[]);
   renderSettlementResearch(Array.isArray(researchRows)?researchRows:[]);
 }catch(error){
   const message=esc(error.message||String(error));
   funds.innerHTML=`<p class="error">Could not load settlement records: ${message}</p><button class="button small" onclick="loadSettlementPage()">Retry</button>`;
   research.innerHTML=`<p class="error">Could not load research records: ${message}</p><button class="button small" onclick="loadSettlementPage()">Retry</button>`;
 }
}
function renderSettlementFunds(rows){
 const target=document.getElementById("settlementFundList");
 if(!target)return;
 if(!rows.length){target.innerHTML=empty("No settlement fund or escrow records have been entered for this case.");return;}
 target.innerHTML=`<div class="list">${rows.map(f=>`
 <article class="item settlement-record">
  <div class="settlement-main">
   <strong>${esc(f.name)}</strong>
   <p>${esc(f.record_type||"settlement_fund")} · ${esc(f.amount||"Amount not disclosed")} ${esc(f.currency||"USD")}</p>
   <p>Administrator: ${esc(f.administrator||"Not identified")}</p>
   <p>Disclosure date: ${esc(f.disclosure_date||"Not recorded")}</p>
   <p>Public reference: ${esc(f.public_reference||"Not supplied")}</p>
   <p>${esc(f.notes||"No notes.")}</p>
   ${settlementStatusTag(f.status)}
   <p class="muted">Record ID: ${esc(f.id)}</p>
   <div class="settlement-sources" id="settlement-sources-${esc(f.id)}">
    <strong>Attached sources (${Array.isArray(f.sources)?f.sources.length:0})</strong>
    ${(Array.isArray(f.sources)?f.sources:[]).map(s=>`
      <div class="settlement-source">
       <strong>${esc(s.title)}</strong>
       ${s.url?`<p><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a></p>`:""}
       <p>${esc(s.issuing_organization||"")}${s.document_reference?" · "+esc(s.document_reference):""}</p>
       <p class="muted">Retrieved: ${settlementDate(s.retrieved_at)}</p>
       <p>${esc(s.notes||"")}</p>
       <small>Source ID: ${esc(s.id)}</small>
      </div>`).join("")||`<p class="muted">No source attached.</p>`}
   </div>
   <div class="item-actions">
    <button class="button small" onclick="addSettlementSource('${esc(f.id)}')">Attach source</button>
    <button class="button small" onclick="verifySettlementFund('${esc(f.id)}')">Update verification</button>
    <button class="button small danger" onclick="archiveSettlementFund('${esc(f.id)}')">Archive</button>
   </div>
   ${(Array.isArray(f.verification_history)&&f.verification_history.length)?`
    <details><summary>Verification history (${f.verification_history.length})</summary>
    ${f.verification_history.map(v=>`<p>${settlementStatusTag(v.status)} ${settlementDate(v.verified_at)} · ${esc(v.verifier_notes||"")}${v.source_id?" · Source "+esc(v.source_id):""}</p>`).join("")}
    </details>`:""}
  </div>
 </article>`).join("")}</div>`;
}
function renderSettlementResearch(rows){
 const target=document.getElementById("settlementResearchList");
 if(!target)return;
 if(!rows.length){target.innerHTML=empty("No settlement research has been recorded for this case.");return;}
 target.innerHTML=`<div class="list">${rows.map(r=>`
 <article class="item">
  <div>
   <strong>${esc(r.query)}</strong>
   <p>Defendant key: ${esc(r.defendant_id)}</p>
   ${settlementStatusTag(r.status)}
   <p>${esc(r.notes||"No notes.")}</p>
   <p class="muted">Created: ${settlementDate(r.created_at)} · Updated: ${settlementDate(r.updated_at)}</p>
   <p class="muted">Research ID: ${esc(r.id)}</p>
   <details>
    <summary>Status history (${Array.isArray(r.status_history)?r.status_history.length:0})</summary>
    ${(Array.isArray(r.status_history)?r.status_history:[]).map(h=>`<p>${esc(h.previous_status||"initial")} → ${esc(h.status)} · ${settlementDate(h.changed_at)} · ${esc(h.notes||"")}</p>`).join("")||`<p class="muted">No status events returned by the server.</p>`}
   </details>
   <button class="button small" onclick="updateSettlementResearch('${esc(r.id)}','${esc(r.status)}','${esc(r.notes||"")}')">Update research</button>
   <button class="button small" onclick="viewSettlementResearchHistory('${esc(r.id)}')">Refresh history</button>
  </div>
 </article>`).join("")}</div>`;
}
function createSettlementFund(){
 const c=current();
 showModal("Add settlement fund / escrow record",`
 <div class="form-grid">
  ${field("Record name","name","","text",true)}
  <div class="field"><label>Record type</label><select name="record_type"><option value="settlement_fund">Settlement fund</option><option value="escrow_account">Escrow account</option><option value="trust_account">Trust account</option><option value="settlement_agreement">Settlement agreement</option><option value="court_registry">Court registry / deposit</option><option value="other_public_record">Other public record</option></select></div>
  ${field("Amount (as publicly disclosed)","amount")}
  ${field("Currency","currency","USD")}
  ${field("Disclosure date","disclosure_date","", "date")}
  ${field("Administrator / trustee","administrator")}
  ${field("Public document reference","public_reference")}
  ${field("Notes and limitations","notes","","textarea",true)}
  <div class="field full"><label>Defendant key</label><input value="${esc(settlementDefendantKey(c))}" disabled><small>Derived from this case's defendant name.</small></div>
 </div>`,async d=>{
   await settlementApi("/api/cases/"+encodeURIComponent(c.id)+"/settlement-funds","POST",{
    defendant_id:settlementDefendantKey(c),name:d.name,record_type:d.record_type,
    amount:d.amount,currency:d.currency,disclosure_date:d.disclosure_date,
    administrator:d.administrator,public_reference:d.public_reference,notes:d.notes
   });
   await loadSettlementPage();
 });
}
function createSettlementResearch(){
 const c=current();
 showModal("New settlement research question",`
 <div class="form-grid">
  ${field("Research question","query","","text",true)}
  ${field("Initial notes / intended public sources","notes","","textarea",true)}
  <div class="field full"><label>Defendant key</label><input value="${esc(settlementDefendantKey(c))}" disabled></div>
 </div>`,async d=>{
   await settlementApi("/api/cases/"+encodeURIComponent(c.id)+"/settlement-research","POST",{
    defendant_id:settlementDefendantKey(c),query:d.query,notes:d.notes
   });
   await loadSettlementPage();
 });
}
function addSettlementSource(fundId){
 showModal("Attach public source",`
 <div class="form-grid">
  ${field("Source title","title","","text",true)}
  ${field("Public URL","url","")}
  ${field("Issuing organization","issuing_organization")}
  ${field("Document / docket reference","document_reference")}
  ${field("Source notes and relevant pages","notes","","textarea",true)}
 </div>`,async d=>{
   await settlementApi("/api/settlement-funds/"+encodeURIComponent(fundId)+"/sources","POST",d);
   await loadSettlementPage();
 });
}
async function verifySettlementFund(fundId){
 let sources=[];
 try{sources=await settlementApi("/api/settlement-funds/"+encodeURIComponent(fundId)+"/sources");}
 catch(error){alert("Could not retrieve sources: "+(error.message||String(error)));return;}
 const sourceOptions=sources.map(s=>`<option value="${esc(s.id)}">${esc(s.title)} — ${esc(s.id)}</option>`).join("");
 showModal("Record verification",`
 <div class="form-grid">
  <div class="field full"><label>Verification status</label><select name="status"><option value="unverified">Unverified</option><option value="lead">Lead — not confirmed</option><option value="confirmed">Confirmed against attached source</option></select></div>
  <div class="field full"><label>Attached source required for confirmation</label><select name="source_id"><option value="">Select a source</option>${sourceOptions}</select></div>
  ${field("Verification notes","verifier_notes","","textarea",true)}
  <p class="muted">The server rejects a confirmed status unless the selected source is already attached to this record.</p>
 </div>`,async d=>{
   await settlementApi("/api/settlement-funds/"+encodeURIComponent(fundId)+"/verify","POST",d);
   await loadSettlementPage();
 });
}
async function archiveSettlementFund(fundId){
 if(!confirm("Archive this settlement record? It will be hidden from the active case list but retained in server storage."))return;
 try{
   await settlementApi("/api/settlement-funds/"+encodeURIComponent(fundId)+"/archive","POST",{});
   await loadSettlementPage();
 }catch(error){alert("Archive failed: "+(error.message||String(error)));}
}
function updateSettlementResearch(researchId,status,notes){
 const states=["pending","investigating","lead_found","no_public_record_found","completed","rejected"];
 showModal("Update settlement research",`
 <div class="form-grid">
  <div class="field full"><label>Status</label><select name="status">${states.map(s=>`<option value="${s}" ${s===status?"selected":""}>${s}</option>`).join("")}</select></div>
  ${field("Research notes","notes",notes,"textarea",true)}
 </div>`,async d=>{
   await settlementApi("/api/settlement-research/"+encodeURIComponent(researchId),"POST",d);
   await loadSettlementPage();
 });
}
async function viewSettlementResearchHistory(researchId){
 try{
   const history=await settlementApi("/api/settlement-research/"+encodeURIComponent(researchId)+"/history");
   alert(history.length?history.map(h=>(h.previous_status||"initial")+" → "+h.status+" · "+settlementDate(h.changed_at)+"\n"+(h.notes||"")).join("\n\n"):"No status history has been recorded.");
 }catch(error){alert("History could not be loaded: "+(error.message||String(error)));}
}
async function searchSettlementAcrossCases(){
 const target=document.getElementById("settlementCrossCaseResults");
 if(!target)return;
 target.innerHTML=empty("Searching…");
 try{
   const key=settlementDefendantKey(current());
   const [funds,research]=await Promise.all([
    settlementApi("/api/settlement-funds/search","POST",{defendant_id:key}),
    settlementApi("/api/settlement-research/search","POST",{defendant_id:key})
   ]);
   target.innerHTML=`
    <h3>Funds and escrow records</h3>
    ${funds.length?`<div class="list">${funds.map(f=>`<div class="item"><div><strong>${esc(f.name)}</strong><p>Case ID: ${esc(f.case_id)}</p><p>${esc(f.amount||"Amount not disclosed")} ${esc(f.currency||"USD")} · ${esc(f.status)}</p></div></div>`).join("")}</div>`:empty("No matching fund records.")}
    <h3>Research records</h3>
    ${research.length?`<div class="list">${research.map(r=>`<div class="item"><div><strong>${esc(r.query)}</strong><p>Case ID: ${esc(r.case_id)} · ${esc(r.status)}</p></div></div>`).join("")}</div>`:empty("No matching research records.")}`;
 }catch(error){target.innerHTML=`<p class="error">${esc(error.message||String(error))}</p>`;}
}


document.getElementById("navigation").addEventListener("click",e=>{
 const b=e.target.closest("[data-page]");
 if(!b)return;
 page=b.dataset.page;
 render();
});
document.getElementById("caseSelect").addEventListener("change",e=>switchCase(e.target.value));
document.getElementById("newCase").onclick=createCase;
document.getElementById("exportAll").onclick=()=>exportCase();
document.getElementById("exportWorkspace").onclick=exportWorkspace;

const restoreBackupButton=document.getElementById("restoreBackup");
const restoreBackupInput=document.getElementById("restoreBackupInput");
restoreBackupButton.onclick=()=>restoreBackupInput.click();
restoreBackupInput.addEventListener("change",async()=>{
 const file=restoreBackupInput.files?.[0];
 restoreBackupInput.value="";
 if(!file)return;
 if(!confirm("Merge this backup into the current workspace? Imported cases will be added as separate copies. Existing cases will not be overwritten."))return;
 await handleBackupRestore(file);
});

document.getElementById("printPage").onclick=()=>window.print();
document.getElementById("closeModal").onclick=()=>document.getElementById("modal").classList.add("hidden");
document.getElementById("modal").addEventListener("click",e=>{if(e.target.id==="modal")e.currentTarget.classList.add("hidden");});

render();
if(page==="cases")renderSearchResults();
