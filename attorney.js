/* Multi-state attorney directory, outreach and proposal comparison. */
let attorneySearch="";
function safeAttorneyUrl(value){const u=String(value||"").trim();return /^https?:\/\//i.test(u)?u:"";}
function attorneyRecords(c=current()){if(!Array.isArray(c.attorneys))c.attorneys=[];return c.attorneys;}
function attorneyPage(){
 const c=current(),all=attorneyRecords(c),q=attorneySearch.trim().toLowerCase();
 const shown=all.map((a,i)=>({a,i})).filter(({a})=>!q||[a.name,a.firm,a.city,a.state,a.practice,a.email,a.phone,a.barNumber,a.status].join(" ").toLowerCase().includes(q));
 const total=all.reduce((n,a)=>n+(Array.isArray(a.proposals)?a.proposals.length:0),0);
 const cards=shown.map(({a,i})=>{
  if(!Array.isArray(a.proposals))a.proposals=[];
  const proposals=a.proposals.map((p,j)=>`<div class="attorney-proposal"><strong>Proposal ${j+1}</strong><p>${esc(p.feeType||"Fee not specified")} · Settlement ${esc(p.settlementFee||"—")}% · Trial ${esc(p.trialFee||"—")}% · Appeal ${esc(p.appealFee||"—")}%</p><p>Damages / relief assessment: ${esc(p.assessment||"Not supplied")}</p><p>Settlement assessment: ${esc(p.settlementAssessment||"Not supplied")}</p><p>Costs: ${esc(p.costs||"Not supplied")} · ${esc(p.expenseOrder||"Expense order not specified")}</p><p>Scope: ${esc(p.scope||"Not supplied")}</p><p class="muted smalltext">Received: ${esc(p.received||"Not dated")}</p><div class="item-actions"><button class="button small" onclick="editAttorneyProposal(${i},${j})">Edit proposal</button><button class="button small danger" onclick="deleteAttorneyProposal(${i},${j})">Delete</button></div></div>`).join("");
  const email=a.email?`<a href="mailto:${encodeURIComponent(a.email)}">${esc(a.email)}</a>`:"Not listed";
  const websiteUrl=safeAttorneyUrl(a.website);const website=websiteUrl?`<a href="${esc(websiteUrl)}" target="_blank" rel="noopener">Website</a>`:"";
  const sourceUrl=safeAttorneyUrl(a.sourceUrl);const source=sourceUrl?`<a href="${esc(sourceUrl)}" target="_blank" rel="noopener">Source record</a>`:"Source not recorded";
  return `<article class="case-card attorney-card"><div class="row"><h3>${esc(a.name||"Unnamed attorney")}</h3><span class="tag ${a.status==="Retained"?"good":"warn"}">${esc(a.status||"Not contacted")}</span></div><p><strong>${esc(a.firm||"Firm not listed")}</strong> · ${esc(a.city||"Location not listed")} · ${esc(normalizeAttorneyState(a.state)||"NV")}</p><p>Bar number: ${esc(a.barNumber||"Not recorded")} · Practice areas: ${esc(a.practice||"Not recorded")}</p><p>Phone: ${esc(a.phone||"Not listed")} · Email: ${email}</p><p>${website} ${source} · Verified: ${esc(a.verifiedOn||"Not verified")}</p><p class="muted">Outreach: ${esc(a.outreachNote||"No outreach note")}</p><div class="row"><button class="button small" onclick="editAttorney(${i})">Edit contact / status</button><button class="button small primary" onclick="inviteAttorney(${i})">Prepare invitation</button><button class="button small" onclick="addAttorneyProposal(${i})">Add proposal</button><button class="button small danger" onclick="removeAttorney(${i})">Delete</button></div>${proposals||`<p class="muted smalltext">No proposal recorded. A listing is not evidence of interest or availability.</p>`}</article>`;
 }).join("");
 return `<div class="grid">${stat("Attorney contacts",all.length,"Saved to this case")}${stat("Proposals",total,"Terms entered manually")}${stat("Interested / reviewing",all.filter(a=>["Interested","Reviewing"].includes(a.status)).length,"Recorded responses")}${stat("Retained",all.filter(a=>a.status==="Retained").length,"Update after agreement")}</div>
 <section class="panel"><div class="panel-head"><h2>Official state attorney directories</h2><button class="button primary small" onclick="addAttorney()">+ Add attorney</button></div><p>Use official state bar sources to look up individual attorneys and check available public license information. Record the source and date when adding a contact.</p><div class="row"><a class="button" href="https://nvbar.org/for-the-public/find-a-lawyer/" target="_blank" rel="noopener">Nevada State Bar</a><a class="button" href="https://apps.calbar.ca.gov/attorney/LicenseeSearch/QuickSearch" target="_blank" rel="noopener">State Bar of California</a><a class="button" href="https://www.vsb.org/attorney-lookup/" target="_blank" rel="noopener">Virginia State Bar</a></div><p class="muted smalltext">No verified public bulk-download/API feed is integrated. This tool does not scrape these directories or claim to contain every attorney in any state. Import only rosters you are authorized to use.</p></section>
 <section class="panel"><div class="panel-head"><h2>Case contacts & proposals</h2><span class="tag">${all.length} saved</span></div><input class="search-input" id="attorneySearch" placeholder="Filter saved attorneys by name, firm, practice, city..." value="${esc(attorneySearch)}"><div class="list">${cards||empty("No attorneys saved for this case. Use the official directory, then add verified public contact details here.")}</div></section>
 <section class="panel"><h2>Proposal comparison safeguards</h2><p>Compare written fee terms, scope, costs, and proposed remedies—not just a percentage. Contingency percentages may differ at settlement, trial, or appeal. Record whether expenses are deducted before or after the fee and who is responsible if there is no recovery. Confirm all terms in a signed written agreement before retaining counsel.</p><p class="muted">Damages estimates and settlement assessments are attorney-provided opinions, not guarantees or verified case values. Some claims primarily seek access to records or nonmonetary relief; do not assume every legal theory supports damages or contingency recovery.</p><button class="button" onclick="exportAttorneyComparison()">Export attorney comparison (JSON)</button></section>`;
}
function renderAttorneyPage(){
 document.getElementById("caseName").textContent=current().title;
 document.getElementById("caseSelect").value=current().id;
 document.getElementById("pageTitle").textContent="Attorney marketplace";
 document.getElementById("pageSubtitle").textContent="Find Nevada counsel, track case-review outreach, and compare submitted terms.";
 document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page==="attorneys"));
 document.getElementById("pageContent").innerHTML=attorneyPage();
 const search=document.getElementById("attorneySearch");
 if(search)search.addEventListener("input",()=>{attorneySearch=search.value;const pos=search.selectionStart;renderAttorneyPage();const next=document.getElementById("attorneySearch");next.focus();next.setSelectionRange(pos,pos);});
}
const litigationRender=render;
render=function(){if(page==="attorneys"){renderAttorneyPage();return;}litigationRender();};
function addAttorney(i=-1){
 const c=current(),a=i>=0?attorneyRecords(c)[i]:{name:"",firm:"",barNumber:"",city:"",state:"NV",practice:"",phone:"",email:"",website:"",status:"Not contacted",sourceUrl:"",verifiedOn:"",outreachNote:""};
 const record={...a,state:normalizeAttorneyState(a.state)||"NV"};
 const statuses=["Not contacted","Contacted","Interested","Declined","Reviewing","Retained"];
 showModal(i<0?"Add attorney":"Edit attorney contact",`<div class="form-grid">${field("Attorney name","name",record.name)}${field("Firm","firm",record.firm)}<div class="field"><label>Bar jurisdiction</label><select name="state">${attorneyStateOptions(record.state)}</select></div>${field("Bar number","barNumber",record.barNumber)}${field("City / location","city",record.city)}${field("Practice areas","practice",a.practice,"textarea",true)}${field("Business phone","phone",a.phone)}${field("Public business email","email",a.email,"email")}${field("Website","website",a.website)}<div class="field"><label>Outreach status</label><select name="status">${statuses.map(s=>`<option ${a.status===s?"selected":""}>${s}</option>`).join("")}</select></div>${field("Source URL (official/public listing)","sourceUrl",a.sourceUrl,"url",true)}${field("Date verified","verifiedOn",a.verifiedOn,"date")}${field("Outreach notes","outreachNote",a.outreachNote,"textarea",true)}</div>`,d=>{if(i<0)attorneyRecords(c).push({...d,proposals:[]});else attorneyRecords(c)[i]={...attorneyRecords(c)[i],...d};});
}
function editAttorney(i){addAttorney(i);}
function removeAttorney(i){if(!confirm("Delete this attorney and all proposals from this case?"))return;attorneyRecords().splice(i,1);save("Attorney contact deleted");render();}
function inviteAttorney(i){
 const a=attorneyRecords()[i],c=current();
 if(!a.email){alert("No email address is recorded. Verify a public business email first.");return;}
 const subject=`Request for case review and representation — ${c.title}`;
 const body=`Hello ${a.name||"Counsel"},\n\nI am seeking an attorney to review a potential matter and advise whether your office may be interested in representation.\n\nMatter: ${c.title}\nCourt / status: ${c.court||"Not specified"} / ${c.status||"Not specified"}\nClaims or issues: ${(c.claims||[]).map(x=>x.name+" ("+x.authority+")").join("; ")||"Summary available upon request"}\n\nWould your office be willing to conduct a preliminary conflict check and let me know whether you handle this type of matter, whether you are accepting consultations, and what information you would need for an initial review? Please explain your fee structure, costs, scope of representation, and any consultation fee.\n\nI will provide a carefully selected, redacted case summary and supporting records after discussing conflicts and a secure method of transmission. Please do not treat this message as authorization to represent me.\n\nThank you.\n${c.plaintiff||""}`;
 
 a.outreachNote=(a.outreachNote?a.outreachNote+"\n":"")+"Invitation email prepared "+new Date().toISOString()+"; sending remains user-controlled.";
 save("Attorney invitation prepared");
 window.location.href="mailto:"+encodeURIComponent(a.email)+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
 render();
}
function addAttorneyProposal(i,j=-1){
 const a=attorneyRecords()[i];if(!Array.isArray(a.proposals))a.proposals=[];
 const p=j>=0?a.proposals[j]:{feeType:"Contingency",settlementFee:"",trialFee:"",appealFee:"",costs:"",expenseOrder:"Not specified",noRecovery:"",scope:"",assessment:"",settlementAssessment:"",received:new Date().toISOString().slice(0,10)};
 showModal(j<0?"Record attorney proposal":"Edit attorney proposal",`<div class="form-grid"><div class="field"><label>Fee arrangement</label><select name="feeType">${["Contingency","Hourly","Flat fee","Hybrid","Other"].map(v=>`<option ${p.feeType===v?"selected":""}>${v}</option>`).join("")}</select></div>${field("Settlement fee (%)","settlementFee",p.settlementFee,"number")}${field("Trial fee (%)","trialFee",p.trialFee,"number")}${field("Appeal fee (%)","appealFee",p.appealFee,"number")}${field("Costs / expenses","costs",p.costs,"textarea",true)}<div class="field"><label>Expense deduction order</label><select name="expenseOrder">${["Not specified","Expenses deducted before fee","Expenses deducted after fee","Other / see agreement"].map(v=>`<option ${p.expenseOrder===v?"selected":""}>${v}</option>`).join("")}</select></div>${field("Client responsibility if no recovery","noRecovery",p.noRecovery,"textarea",true)}${field("Scope (claims, stages, appeals, exclusions)","scope",p.scope,"textarea",true)}${field("Damages / nonmonetary relief assessment","assessment",p.assessment,"textarea",true)}${field("Settlement assessment and assumptions","settlementAssessment",p.settlementAssessment,"textarea",true)}${field("Proposal received date","received",p.received,"date")}</div>`,d=>{if(j<0)a.proposals.push(d);else a.proposals[j]=d;});
}
function editAttorneyProposal(i,j){addAttorneyProposal(i,j);}
function deleteAttorneyProposal(i,j){if(!confirm("Delete this proposal?"))return;attorneyRecords()[i].proposals.splice(j,1);save("Attorney proposal deleted");render();}
function exportAttorneyComparison(){const c=current();downloadJSON({format:"zig-litigation-attorney-comparison",version:1,exportedAt:new Date().toISOString(),case:{id:c.id,title:c.title},attorneys:attorneyRecords(c)},safeName(c.title)+"-attorney-comparison.json");}
const attorneyNav=document.createElement("button");
attorneyNav.className="nav-item";attorneyNav.dataset.page="attorneys";attorneyNav.innerHTML='⚖ <span>Attorney marketplace</span>';
document.getElementById("navigation").appendChild(attorneyNav);

/* STATEWIDE NV / CA / VA DIRECTORY — authorized CSV import and case outreach */
const ATTORNEY_STATES=[
 {code:"NV",name:"Nevada"},
 {code:"CA",name:"California"},
 {code:"VA",name:"Virginia"}
];
function normalizeAttorneyState(value){
 const v=String(value||"").trim().toUpperCase();
 return ({NV:"NV",NEVADA:"NV",CA:"CA",CALIFORNIA:"CA",VA:"VA",VIRGINIA:"VA"})[v]||"";
}
function attorneyStateOptions(selected){
 return ATTORNEY_STATES.map(s=>
  `<option value="${s.code}" ${normalizeAttorneyState(selected)===s.code?"selected":""}>${s.name} (${s.code})</option>`
 ).join("");
}
function attorneyDirectoryIdentity(record){
 const state=normalizeAttorneyState(record.state)||"NV";
 const bar=normalizeAttorneyBarNumber(record.barNumber);
 if(bar)return "bar-"+state+"-"+bar;
 const composite=[
  state,String(record.name||"").toLowerCase(),
  String(record.email||"").toLowerCase(),
  String(record.firm||"").toLowerCase(),
  String(record.city||"").toLowerCase(),
  String(record.phone||"").replace(/\D/g,""),
  safeAttorneyUrl(record.website).toLowerCase(),
  safeAttorneyUrl(record.sourceUrl).toLowerCase()
 ].join("|");
 return "record-"+state+"-"+attorneyStableHash(composite);
}
const ATTORNEY_DB="zig-litigation-attorney-directory-v1";
let attorneyDirectory=[];
let attorneySelected=new Set();
let attorneyDirectoryReady=false;
let attorneyDirectoryFilter={q:"",state:"",status:"",city:"",practice:"",sort:"name"};
let attorneyCampaignQueue=[];
let attorneyCampaignIndex=0;
let attorneyCampaignCase=null;
let attorneyCampaignOffer=null;
let attorneyCampaignBusy=false;

function openAttorneyDB(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(ATTORNEY_DB,1);
  request.onupgradeneeded=()=>{
   const db=request.result;
   if(!db.objectStoreNames.contains("candidates"))
    db.createObjectStore("candidates",{keyPath:"id"});
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
}
function mergeAttorneyOutreachNotes(first,second){
 const a=String(first||"");
 const b=String(second||"");
 const separator="\n\n--- Additional note from merged directory record ---\n";
 if(!b.trim())return a;
 if(!a.trim())return b;
 if(a===b||a.split(separator).includes(b))return a;
 return a+separator+b;
}
async function readAttorneyDirectory(){
 const db=await openAttorneyDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("candidates","readonly");
  const request=tx.objectStore("candidates").getAll();
  request.onsuccess=()=>{
   const source=request.result||[];
   const records=[],byId=new Map();
   let changed=false;
   try{
    for(const original of source){
     const record={...original};
     if(record.membershipStatus===undefined&&record.status!==undefined){
      record.membershipStatus=record.status;
      delete record.status;
      changed=true;
     }
     const normalizedState=normalizeAttorneyState(record.state)||"NV";
     if(record.state!==normalizedState){
      record.state=normalizedState;
      changed=true;
     }
     const targetId=attorneyDirectoryIdentity(record);
     if(targetId!==record.id){
      record.id=targetId;
      changed=true;
     }
     const previous=byId.get(targetId);
     if(previous){
      if(attorneyMatchKey(previous.name)!==attorneyMatchKey(record.name)){
       throw new Error("Conflicting attorney records share a state-specific directory identity. Existing directory data was left unchanged.");
      }
      for(const [key,value] of Object.entries(record)){
       if(key==="id"||value===null||value===undefined)continue;
       if(typeof value==="string"&&!value.trim())continue;
       if(!previous[key]||
          (typeof previous[key]==="string"&&!previous[key].trim())){
        previous[key]=value;
       }
      }
      previous.outreachNote=mergeAttorneyOutreachNotes(previous.outreachNote,record.outreachNote);
      changed=true;
     }else{
      byId.set(targetId,record);
      records.push(record);
     }
    }
   }catch(error){
    db.close();
    reject(error);
    return;
   }
   db.close();
   if(!changed){resolve(records);return;}
   replaceAttorneyDirectory(records).then(()=>resolve(records)).catch(reject);
  };
  request.onerror=()=>{db.close();reject(request.error);};
 });
}
async function replaceAttorneyDirectory(records){
 const db=await openAttorneyDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("candidates","readwrite");
  const store=tx.objectStore("candidates");
  store.clear();
  for(const record of records)store.put(record);
  tx.oncomplete=()=>{db.close();resolve();};
  tx.onerror=()=>{db.close();reject(tx.error);};
  tx.onabort=()=>{db.close();reject(tx.error||new Error("Directory migration was aborted."));};
 });
}
async function writeAttorneyDirectory(records){
 const db=await openAttorneyDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("candidates","readwrite");
  const store=tx.objectStore("candidates");
  for(const record of records)store.put(record);
  tx.oncomplete=()=>{db.close();resolve();};
  tx.onerror=()=>{db.close();reject(tx.error);};
  tx.onabort=()=>{db.close();reject(tx.error||new Error("Directory write was aborted."));};
 });
}
async function writeAttorneyDirectoryImport(records,obsoleteIds){
 const db=await openAttorneyDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("candidates","readwrite");
  const store=tx.objectStore("candidates");
  for(const id of obsoleteIds)store.delete(id);
  for(const record of records)store.put(record);
  tx.oncomplete=()=>{db.close();resolve();};
  tx.onerror=()=>{db.close();reject(tx.error);};
  tx.onabort=()=>{db.close();reject(tx.error||new Error("Directory import transaction was aborted."));};
 });
}
async function deleteAttorneyDirectoryRecord(id){
 const db=await openAttorneyDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("candidates","readwrite");
  tx.objectStore("candidates").delete(id);
  tx.oncomplete=()=>{db.close();resolve();};
  tx.onerror=()=>{db.close();reject(tx.error);};
  tx.onabort=()=>{db.close();reject(tx.error||new Error("Directory deletion was aborted."));};
 });
}
function attorneyHeaderKey(s){
 return String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");
}
function attorneyStableHash(value){
 let h=2166136261;
 for(let i=0;i<value.length;i++){
  h^=value.charCodeAt(i);
  h=Math.imul(h,16777619);
 }
 return (h>>>0).toString(36);
}
function parseAttorneyCSV(text){
 text=String(text||"").replace(/^\uFEFF/,"");
 const rows=[];
 let row=[],cell="",quoted=false,afterQuote=false;
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(quoted){
   if(ch==='"'&&text[i+1]==='"'){cell+='"';i++;}
   else if(ch==='"'){quoted=false;afterQuote=true;}
   else if(ch==="\r"&&text[i+1]==="\n"){cell+="\n";i++;}
   else cell+=ch;
  }else if(afterQuote){
   if(ch===","){
    row.push(cell);cell="";afterQuote=false;
   }else if(ch==="\n"||ch==="\r"){
    if(ch==="\r"&&text[i+1]==="\n")i++;
    row.push(cell);rows.push(row);row=[];cell="";afterQuote=false;
   }else if(ch===" "||ch==="\t"){
    continue;
   }else{
    throw new Error("Unexpected character after a quoted CSV field.");
   }
  }else if(ch==='"'){
   if(cell.length)throw new Error("Unexpected quote in an unquoted CSV field.");
   quoted=true;
  }else if(ch===","){
   row.push(cell);cell="";
  }else if(ch==="\n"||ch==="\r"){
   if(ch==="\r"&&text[i+1]==="\n")i++;
   row.push(cell);rows.push(row);row=[];cell="";
  }else cell+=ch;
 }
 if(quoted)throw new Error("CSV contains an unterminated quoted field.");
 row.push(cell);
 if(row.some(x=>x.trim()))rows.push(row);
 if(rows.length<2)throw new Error("CSV must contain a header row and at least one candidate.");

 const headers=rows.shift().map(attorneyHeaderKey);
 if(headers.some(header=>!header))
  throw new Error("CSV contains an empty or invalid header column. Every column needs a name.");
 const aliases={
  name:["name","fullname","attorneyname","membername"],
  barNumber:["barnumber","barid","membernumber","licensenumber"],
  membershipStatus:["status","memberstatus","licensestatus"],
  admissionDate:["admissiondate","dateadmitted"],
  firm:["firm","lawfirm","organization","employer"],
  city:["city","businesscity","officecity"],
  state:["state","businessstate"],
  practice:["practice","practicearea","practiceareas","areasofpractice"],
  email:["email","businessemail","publicemail","workemail"],
  phone:["phone","businessphone","telephone","officephone"],
  website:["website","firmwebsite","url"],
  sourceUrl:["sourceurl","profileurl","recordurl","officialurl"],
  verifiedOn:["verifiedon","verificationdate","retrieveddate"]
 };
 const indexes={};
 for(const [key,names] of Object.entries(aliases)){
  const matches=headers.reduce((count,h)=>count+(names.includes(h)?1:0),0);
  if(matches>1)throw new Error("CSV has multiple columns mapped to "+key+". Keep only one corresponding column.");
  indexes[key]=headers.findIndex(h=>names.includes(h));
 }
 if(indexes.name<0)throw new Error("CSV needs a Name or Full Name column.");
 if(indexes.state<0)throw new Error("CSV needs a State column containing NV, CA, or VA.");

 const output=[],byId=new Map();
 for(let rowIndex=0;rowIndex<rows.length;rowIndex++){
  const values=rows[rowIndex];
  if(!values.some(value=>String(value||"").trim()))continue;
  if(values.length!==headers.length){
   throw new Error("CSV row "+(rowIndex+2)+" has "+values.length+" fields; expected "+headers.length+". Import was not completed.");
  }
  const get=k=>indexes[k]>=0?String(values[indexes[k]]||"").trim():"";
  const name=get("name");
  if(!name)continue;
  const state=normalizeAttorneyState(get("state"));
  if(!state)throw new Error("Invalid or missing state near CSV row "+(rowIndex+2)+". Use NV, CA, or VA.");

  const barNumber=get("barNumber");
  const normalizedBar=normalizeAttorneyBarNumber(barNumber);
  const email=get("email").toLowerCase();
  const firm=get("firm").toLowerCase();
  const city=get("city").toLowerCase();
  const phone=get("phone").replace(/\D/g,"");
  const website=safeAttorneyUrl(get("website"));
  const sourceUrl=safeAttorneyUrl(get("sourceUrl"));
  const candidate={
   id:"",name,barNumber,
   membershipStatus:get("membershipStatus"),
   admissionDate:get("admissionDate"),
   firm:get("firm"),city:get("city"),
   state,
   practice:get("practice"),email:get("email"),
   phone:get("phone"),website,sourceUrl,
   verifiedOn:get("verifiedOn"),
   sourceType:"Authorized CSV import",
   importedOn:new Date().toISOString()
  };
  candidate.id=attorneyDirectoryIdentity(candidate);
  const identity=candidate.id;

  const previous=byId.get(identity);
  if(previous){
   if(normalizedBar&&
      attorneyMatchKey(previous.name)!==attorneyMatchKey(candidate.name)){
    throw new Error(
     "Conflicting attorney names for bar number "+barNumber+
     " near CSV row "+(rowIndex+2)+". Import was not completed."
    );
   }
   for(const [key,value] of Object.entries(candidate)){
    if(key==="id"||value===null||value===undefined)continue;
    if(typeof value==="string"&&!value.trim())continue;
    if(!previous[key]||
       (typeof previous[key]==="string"&&!previous[key].trim())){
     previous[key]=value;
    }
   }
  }else{
   byId.set(identity,candidate);
   output.push(candidate);
  }
 }

 if(!output.length)throw new Error("No usable attorney records were found.");
 return output;
}
function attorneyDirectoryMatches(a){
 const f=attorneyDirectoryFilter,q=f.q.trim().toLowerCase();
 if(q&&![
  a.name,a.barNumber,a.firm,a.city,a.state,a.practice,a.email,a.membershipStatus
 ].join(" ").toLowerCase().includes(q))return false;
 if(f.state&&normalizeAttorneyState(a.state||"NV")!==f.state)return false;
 if(f.status&&String(a.membershipStatus||"").toLowerCase()!==f.status.toLowerCase())return false;
 if(f.city&&!String(a.city||"").toLowerCase().includes(f.city.toLowerCase()))return false;
 if(f.practice&&!String(a.practice||"").toLowerCase().includes(f.practice.toLowerCase()))return false;
 return true;
}
function attorneyDirectorySorted(){
 const rows=attorneyDirectory.filter(attorneyDirectoryMatches);
 const key=attorneyDirectoryFilter.sort;
 rows.sort((a,b)=>{
  const av=String(a[key]||"").toLowerCase(),bv=String(b[key]||"").toLowerCase();
  return av.localeCompare(bv);
 });
 return rows;
}
async function refreshAttorneyDirectory(){
 try{
  attorneyDirectory=await readAttorneyDirectory();
  attorneyDirectoryReady=true;
  if(page==="attorneys")renderAttorneyPage();
 }catch(e){
  console.error("Attorney directory storage error",e);
  alert("The browser could not open the attorney directory database: "+e.message);
 }
}
function attorneyMatchKey(value){
 return String(value||"").toLowerCase().replace(/[^a-z0-9]/g,"");
}
function normalizeAttorneyBarNumber(value){
 return attorneyMatchKey(value);
}
function attorneyFallbackMatch(record,records){
 const name=attorneyMatchKey(record.name);
 const firm=attorneyMatchKey(record.firm);
 const city=attorneyMatchKey(record.city);
 const state=normalizeAttorneyState(record.state||"NV");
 if(!name||!firm||!city||!state)return null;
 const incomingBar=attorneyMatchKey(record.barNumber);
 const matches=records.filter(old=>{
  const existingBar=attorneyMatchKey(old.barNumber);
  if(incomingBar&&existingBar&&incomingBar!==existingBar)return false;
  return attorneyMatchKey(old.name)===name&&
   attorneyMatchKey(old.firm)===firm&&
   attorneyMatchKey(old.city)===city&&
   normalizeAttorneyState(old.state||"NV")===state;
 });
 return matches.length===1?matches[0]:null;
}
function mergeAttorneyImport(old,record){
 const merged={...(old||{})};
 for(const [key,value] of Object.entries(record)){
  if(key==="id")continue;
  if(value===null||value===undefined)continue;
  if(typeof value==="string"&&!value.trim())continue;
  merged[key]=value;
 }
 merged.id=attorneyDirectoryIdentity(merged);
 if(old&&Object.prototype.hasOwnProperty.call(old,"outreachNote"))
  merged.outreachNote=old.outreachNote;
 return merged;
}
async function importAttorneyCSV(input){
 const file=input.files?.[0];
 if(!file)return;
 try{
  if(file.size>25*1024*1024)throw new Error("CSV exceeds the 25 MB import limit.");
  const parsed=parseAttorneyCSV(await file.text());
  const records=attorneyDirectory.slice();
  const positions=new Map(records.map((a,i)=>[a.id,i]));
  const obsoleteIds=new Set();
  const matchedIndexes=new Set();
  const selectionIdentityChanges=[];
  let updated=0,added=0,ambiguous=0;
  for(const a of parsed){
   let old=positions.has(a.id)?records[positions.get(a.id)]:null;
   if(old){
    const targetIndex=positions.get(a.id);
    const duplicateFallback=records.some((record,index)=>
     index!==targetIndex&&attorneyFallbackMatch(a,[record])
    );
    if(duplicateFallback){
     throw new Error("Import identity collision: this state/bar-number identity also matches another existing fallback record. No CSV changes were saved.");
    }
   }
   if(!old){
    const match=attorneyFallbackMatch(a,records);
    if(match)old=match;
    else{
     const name=attorneyMatchKey(a.name),firm=attorneyMatchKey(a.firm);
     const city=attorneyMatchKey(a.city),state=normalizeAttorneyState(a.state||"NV");
     if(name&&firm&&city&&state&&records.some(r=>{
      const existingBar=attorneyMatchKey(r.barNumber);
      const incomingBar=attorneyMatchKey(a.barNumber);
      if(existingBar&&incomingBar&&existingBar!==incomingBar)return false;
      return attorneyMatchKey(r.name)===name&&
       attorneyMatchKey(r.firm)===firm&&
       attorneyMatchKey(r.city)===city&&
       normalizeAttorneyState(r.state||"NV")===state;
     }))ambiguous++;
    }
   }
   if(old){
    const matchedIndex=records.findIndex(record=>record.id===old.id);
    if(matchedIndex<0)
     throw new Error("Matched directory record disappeared during import.");
    if(matchedIndexes.has(matchedIndex))
     throw new Error("Import identity collision: multiple CSV identities resolve to the same existing attorney record. No CSV changes were saved.");
    matchedIndexes.add(matchedIndex);
   }
   const merged=mergeAttorneyImport(old,a);
   if(old){
    const oldId=old.id;
    const index=records.findIndex(r=>r.id===oldId);
    if(index<0)throw new Error("Matched directory record disappeared during import.");
    const collisionIndex=positions.get(merged.id);
    if(collisionIndex!==undefined&&collisionIndex!==index){
     throw new Error("Import identity collision: the updated attorney identity already belongs to another directory record. No CSV changes were saved.");
    }
    records[index]=merged;
    positions.delete(oldId);
    positions.set(merged.id,index);
    if(oldId!==merged.id){
     obsoleteIds.add(oldId);
     if(attorneySelected.has(oldId))
      selectionIdentityChanges.push([oldId,merged.id]);
    }
    updated++;
   }else{
    positions.set(merged.id,records.length);
    records.push(merged);
    added++;
   }
  }
  await writeAttorneyDirectoryImport(records,obsoleteIds);
  for(const [oldId,newId] of selectionIdentityChanges){
   attorneySelected.delete(oldId);
   attorneySelected.add(newId);
  }
  attorneyDirectory=records;
  attorneyDirectoryReady=true;
  input.value="";
  alert("Imported "+parsed.length+" rows. Added: "+added+". Updated: "+updated+". Ambiguous matches left separate: "+ambiguous+". Total stored: "+records.length+".");
  renderAttorneyPage();
 }catch(e){
  input.value="";
  alert("CSV import failed: "+e.message);
 }
}
function exportAttorneyDirectory(){
 downloadJSON({
  format:"authorized-multi-state-attorney-directory",
  version:2,
  states:["NV","CA","VA"],
  exportedAt:new Date().toISOString(),
  records:attorneyDirectory
 },"multi-state-attorney-directory-backup.json");
}
function setAttorneyFilter(key,value){
 attorneyDirectoryFilter[key]=value;
 renderAttorneyPage();
 const el=document.getElementById("directory-"+key);
 if(el){el.focus();if(el.setSelectionRange)el.setSelectionRange(value.length,value.length);}
}
function toggleAttorneyCandidate(id,checked){
 if(checked)attorneySelected.add(id);
 else attorneySelected.delete(id);
 const count=document.getElementById("selectedAttorneyCount");
 if(count)count.textContent=attorneySelected.size+" selected";
  const prepareButton=document.getElementById("prepareSelectedAttorneyEmails");
  if(prepareButton)prepareButton.textContent="Prepare selected email drafts ("+attorneySelected.size+")";
}
function selectVisibleAttorneys(checked){
 for(const a of attorneyDirectorySorted()){
  if(checked)attorneySelected.add(a.id);
  else attorneySelected.delete(a.id);
 }
 renderAttorneyPage();
}
function editAttorneyOffer(){
 const c=current();
 const o=c.attorneyOffer||{};
 showModal("Case-specific attorney outreach offer",`<div class="form-grid">
 ${field("Proposed representation arrangement","arrangement",o.arrangement||"Contingency fee to be discussed","text",true)}
 ${field("Proposed settlement fee / percentage","settlement",o.settlement||"To be negotiated")}
 ${field("Proposed trial fee / percentage","trial",o.trial||"To be negotiated")}
 ${field("Proposed appeal fee / percentage","appeal",o.appeal||"To be negotiated")}
 ${field("Costs and expenses proposal","costs",o.costs||"Request written explanation of costs and responsibility","textarea",true)}
 ${field("Scope of representation requested","scope",o.scope||"Initial case evaluation and potential representation through resolution","textarea",true)}
 ${field("Additional explanation of the offer","explanation",o.explanation||"I am seeking a written proposal explaining the fee arrangement, scope, expenses, and any conditions.","textarea",true)}
 </div>`,d=>{c.attorneyOffer=d;});
}
let attorneyCampaignPendingMailto="";
function updateAttorneyCampaignUI(){
 const prepareButton=document.getElementById("prepareSelectedEmailDrafts")||document.getElementById("prepareSelectedAttorneyEmails");
 if(prepareButton){prepareButton.disabled=attorneyCampaignBusy||!!attorneyCampaignPendingMailto;}

 const status=document.getElementById("attorneyCampaignStatus");
 const button=document.getElementById("nextAttorneyEmail");
 const total=attorneyCampaignQueue.length;
 const done=attorneyCampaignIndex;
 if(status){
  status.textContent=attorneyCampaignPendingMailto
   ?"Draft saved for "+(done+1)+" of "+total+". Tap Open email draft to hand it to your email app. Messages are not sent automatically."
   :total
    ?done+" of "+total+" email draft handoffs requested. Messages are not sent automatically."
    :"No active email preparation queue.";
 }
 if(button){
  button.disabled=attorneyCampaignBusy||!total||done>=total;
  button.textContent=attorneyCampaignPendingMailto
   ?"Open email draft"
   :done>=total
    ?"Email queue complete"
    :"Prepare next email ("+(done+1)+" of "+total+")";
 }
}
function prepareSelectedAttorneyEmails(){
 if(attorneyCampaignPendingMailto){alert("Open the saved email draft before starting another queue.");return;}

 if(attorneyCampaignBusy)return;
 const c=current();
 const selected=attorneyDirectory.filter(a=>attorneySelected.has(a.id));
 if(!selected.length){
  alert("Select at least one attorney candidate first.");
  return;
 }
 attorneyCampaignQueue=selected.filter(a=>a.email).map(a=>({...a}));
 attorneyCampaignPendingMailto="";
 attorneyCampaignIndex=0;
 attorneyCampaignCase=JSON.parse(JSON.stringify(c));
 attorneyCampaignOffer=JSON.parse(JSON.stringify(c.attorneyOffer||{}));
 if(!attorneyCampaignQueue.length){
  updateAttorneyCampaignUI();
  alert("None of the selected candidates has a recorded public business email.");
  return;
 }
 if(attorneyCampaignQueue.length!==selected.length)
  alert((selected.length-attorneyCampaignQueue.length)+" selected candidate(s) have no email and will be skipped.");
 updateAttorneyCampaignUI();
 prepareNextAttorneyEmail();
}
async function prepareNextAttorneyEmail(){
 if(attorneyCampaignBusy)return;
 if(attorneyCampaignPendingMailto){
  updateAttorneyCampaignUI();
  return;
 }
 if(attorneyCampaignIndex>=attorneyCampaignQueue.length){
  updateAttorneyCampaignUI();
  return;
 }
 attorneyCampaignBusy=true;
 updateAttorneyCampaignUI();
 const a=attorneyCampaignQueue[attorneyCampaignIndex];
 const c=attorneyCampaignCase,o=attorneyCampaignOffer||{};
 if(!c){
  attorneyCampaignBusy=false;
  updateAttorneyCampaignUI();
  alert("The outreach case snapshot is missing. Start the email preparation again.");
  return;
 }
 const subject="Request for representation proposal — "+c.title;
 const claims=(c.claims||[]).map(x=>x.name+" ("+x.authority+")").join("; ");
 const body=`Hello ${a.name||"Counsel"},

I am contacting you to ask whether you would consider reviewing my matter and providing a written proposal for representation.

CASE INFORMATION
Matter: ${c.title}
Plaintiff: ${c.plaintiff||"Not specified"}
Defendant: ${c.defendant||"Not specified"}
Court / venue: ${c.court||"Not specified"}
Current status: ${c.status||"Not specified"}
Claims and issues: ${claims||"A case summary is available upon request."}

PROPOSED REPRESENTATION ARRANGEMENT
Arrangement: ${o.arrangement||"Open to discussion"}
Settlement fee: ${o.settlement||"Requesting your proposal"}
Trial fee: ${o.trial||"Requesting your proposal"}
Appeal fee: ${o.appeal||"Requesting your proposal"}
Costs and expenses: ${o.costs||"Please explain responsibility for costs and expenses."}
Requested scope: ${o.scope||"Initial review and potential representation."}
Offer explanation: ${o.explanation||"Please provide your proposed terms and any conditions."}

Please advise whether your office handles these issues, whether you are accepting matters, and whether you can conduct a preliminary conflict check. Please explain your proposed fees, costs, scope, exclusions, and any consultation charge in writing.

I will provide a redacted case summary and supporting records after conflict screening and agreement on a secure transmission method. This inquiry is not an agreement to retain counsel and does not authorize representation.

Thank you,
${c.plaintiff||"The prospective client"}

${normalizeAttorneyState(a.state)||"NV"} Bar number / record reference for your listing: ${a.barNumber||"Not recorded"}`;
 const existing=attorneyDirectory.find(x=>x.id===a.id);
 if(!existing){
  attorneyCampaignBusy=false;
  updateAttorneyCampaignUI();
  alert("This candidate is no longer in the imported directory. The queue has stopped.");
  return;
 }
 const updated={
  ...existing,
  outreachNote:(existing.outreachNote?existing.outreachNote+"\n":"")+
   "Case-specific email draft prepared "+new Date().toISOString()+"; not confirmed sent."
 };
 try{
  await writeAttorneyDirectory([updated]);
 }catch(e){
  attorneyCampaignBusy=false;
  updateAttorneyCampaignUI();
  alert("Could not save the outreach record: "+e.message);
  return;
 }
 Object.assign(existing,updated);
 attorneyCampaignPendingMailto="mailto:"+encodeURIComponent(a.email)+
  "?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
 attorneyCampaignBusy=false;
 updateAttorneyCampaignUI();
}
function openAttorneyCampaignDraft(){
 if(attorneyCampaignBusy)return;
 const mailto=attorneyCampaignPendingMailto;
 if(!mailto){
  prepareNextAttorneyEmail();
  return;
 }
 // This navigation is initiated directly by the user's button tap.
 attorneyCampaignPendingMailto="";
 window.location.href=mailto;
 attorneyCampaignIndex++;
 updateAttorneyCampaignUI();
}
function removeDirectoryCandidate(id){
 if(!confirm("Remove this candidate from the local imported directory?"))return;
 deleteAttorneyDirectoryRecord(id).then(()=>{
  attorneyDirectory=attorneyDirectory.filter(a=>a.id!==id);
  attorneySelected.delete(id);
  renderAttorneyPage();
 }).catch(e=>alert("Could not remove candidate: "+e.message));
}
function renderDirectoryPanel(){
 const rows=attorneyDirectorySorted();
 const cities=[...new Set(attorneyDirectory.map(a=>a.city).filter(Boolean))].sort();
 const statuses=[...new Set(attorneyDirectory.map(a=>a.membershipStatus).filter(Boolean))].sort();
 const practices=[...new Set(attorneyDirectory.flatMap(a=>String(a.practice||"").split(/[;,|]/).map(x=>x.trim())).filter(Boolean))].sort();
 const cards=rows.slice(0,500).map(a=>`
 <article class="case-card attorney-card">
  <div class="row">
   <label><input type="checkbox" ${attorneySelected.has(a.id)?"checked":""} data-candidate="${esc(a.id)}"> Select</label>
   <h3>${esc(a.name)}</h3>
   <span class="tag">${esc(a.membershipStatus||"Status not supplied")}</span>
  </div>
  <p><strong>${esc(a.firm||"Firm not listed")}</strong> · ${esc([a.city,a.state].filter(Boolean).join(", ")||"Location not listed")}</p>
  <p>Bar number: ${esc(a.barNumber||"Not supplied")} · Admission: ${esc(a.admissionDate||"Not supplied")}</p>
  <p>Practice areas: ${esc(a.practice||"Not supplied")}</p>
  <p>Email: ${a.email?`<a href="mailto:${encodeURIComponent(a.email)}">${esc(a.email)}</a>`:"Not supplied"} · Phone: ${esc(a.phone||"Not supplied")}</p>
  <p>${safeAttorneyUrl(a.sourceUrl)?`<a href="${esc(safeAttorneyUrl(a.sourceUrl))}" target="_blank" rel="noopener">Source record</a>`:"No source URL"} · Verified: ${esc(a.verifiedOn||"Not supplied")}</p>
  <div class="row"><button class="button small danger" onclick="removeDirectoryCandidate('${esc(a.id)}')">Remove from directory</button></div>
 </article>`).join("");
 return `<section class="panel">
 <div class="panel-head"><h2>NV / CA / VA candidate directory</h2><span class="tag">${attorneyDirectory.length} records stored</span></div>
 <p>Import authorized Nevada, California, or Virginia rosters. Records remain in this browser's IndexedDB and are separate from individual case records. Importing does not verify bar status or endorse a candidate.</p>
 <div class="row"><input id="attorneyCsvFile" type="file" accept=".csv,text/csv"><button class="button primary" id="importAttorneyCsv">Import authorized CSV</button><button class="button" onclick="exportAttorneyDirectory()">Export directory backup</button></div>
 <p class="muted smalltext">Required columns: Name and State (NV, CA, or VA). Optional columns include Bar Number, Status, Admission Date, Firm, City, Practice Area, Business Email, Business Phone, Website, Source URL, and Verified On. CSV import limit: 25 MB.</p>
 </section>
 <section class="panel">
 <div class="panel-head"><h2>Find and select candidates</h2><strong id="selectedAttorneyCount">${attorneySelected.size} selected</strong></div>
 <div class="form-grid">
 <div class="field full"><label>Search name, bar number, firm, city, state, practice area, or email</label><input id="directory-q" value="${esc(attorneyDirectoryFilter.q)}" placeholder="Search NV, CA, VA candidates"></div>
 <div class="field"><label>State</label><select id="directory-state"><option value="">All states</option>${attorneyStateOptions(attorneyDirectoryFilter.state)}</select></div>
 <div class="field"><label>Membership status</label><select id="directory-status"><option value="">All statuses</option>${statuses.map(s=>`<option value="${esc(s)}" ${attorneyDirectoryFilter.status===s?"selected":""}>${esc(s)}</option>`).join("")}</select></div>
 <div class="field"><label>City contains</label><input id="directory-city" value="${esc(attorneyDirectoryFilter.city)}" placeholder="Any city"></div>
 <div class="field"><label>Practice area contains</label><input id="directory-practice" value="${esc(attorneyDirectoryFilter.practice)}" placeholder="Any practice area"></div>
 <div class="field"><label>Sort by</label><select id="directory-sort">${["name","state","city","firm","membershipStatus","barNumber","admissionDate","verifiedOn"].map(s=>`<option value="${s}" ${attorneyDirectoryFilter.sort===s?"selected":""}>${s}</option>`).join("")}</select></div>
 </div>
 <div class="row"><label><input type="checkbox" id="selectVisible"> Select all filtered candidates</label><button class="button" onclick="attorneySelected.clear();renderAttorneyPage()">Clear selection</button></div>
 <p class="muted smalltext">Showing ${Math.min(rows.length,500)} of ${rows.length} matching records. The display is capped at 500 records per view for browser performance.</p>
 <div class="row"><button class="button" onclick="editAttorneyOffer()">Set case-specific representation offer</button><button class="button primary" id="prepareSelectedAttorneyEmails" onclick="prepareSelectedAttorneyEmails()">Prepare selected email drafts (${attorneySelected.size})</button></div>
 <div class="panel"><p id="attorneyCampaignStatus">No active email preparation queue.</p><button class="button primary" id="nextAttorneyEmail" disabled>Prepare next email</button></div>
 <div class="list">${cards||empty("No candidates match these filters. Import an authorized roster or adjust your search.")}</div>
 </section>`;
}
function renderAttorneyPage(){
 const c=current();
 document.getElementById("caseName").textContent=c.title;
 document.getElementById("caseSelect").value=c.id;
 document.getElementById("pageTitle").textContent="Attorney marketplace";
 document.getElementById("pageSubtitle").textContent="Multi-state candidate directory, case-specific outreach, and proposal comparison.";
 document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page==="attorneys"));
 document.getElementById("pageContent").innerHTML=`
 <div class="grid">
 ${stat("Directory candidates",attorneyDirectory.length,"Imported authorized records")}
 ${stat("Selected candidates",attorneySelected.size,"For this outreach session")}
 ${stat("Case contacts",attorneyRecords(c).length,"Manually saved contacts")}
 ${stat("Case proposals",attorneyRecords(c).reduce((n,a)=>n+(a.proposals||[]).length,0),"Recorded offers")}
 </div>
 ${renderDirectoryPanel()}
 ${attorneyPage()}
 `;
 const bind=(id,key)=>{
  const el=document.getElementById(id);
  if(el){
   const event=el.tagName==="SELECT"?"change":"input";
   el.addEventListener(event,()=>setAttorneyFilter(key,el.value));
  }
 };
 bind("directory-q","q");bind("directory-state","state");bind("directory-status","status");
 bind("directory-city","city");bind("directory-practice","practice");bind("directory-sort","sort");
 const file=document.getElementById("attorneyCsvFile");
 document.getElementById("importAttorneyCsv")?.addEventListener("click",()=>importAttorneyCSV(file));
 document.getElementById("selectVisible")?.addEventListener("change",e=>selectVisibleAttorneys(e.target.checked));
 document.querySelectorAll("[data-candidate]").forEach(el=>el.addEventListener("change",()=>toggleAttorneyCandidate(el.dataset.candidate,el.checked)));
 document.getElementById("nextAttorneyEmail")?.addEventListener("click",()=>{if(attorneyCampaignPendingMailto)openAttorneyCampaignDraft();else prepareNextAttorneyEmail();});
 updateAttorneyCampaignUI();
}
refreshAttorneyDirectory();
