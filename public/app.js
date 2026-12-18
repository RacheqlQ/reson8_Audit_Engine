import { normalizeReportAccessKey, readPdfResponse, selectReportAccessKey, triggerPdfDownload } from "./report-download.js?v=20261121-9";
import { getAccountAccessToken, initIntakeAccountControls } from "./account-auth.js?v=20261214-5";
import { createAuditPoller } from "./audit-polling.js?v=20261124-1";
import { detectTrackPlatform } from "./dsp-url.js?v=20261116-2";
const input=document.querySelector("#audioFile"),dropzone=document.querySelector("#dropzone"),filePanel=document.querySelector("#filePanel"),fileName=document.querySelector("#fileName"),fileDetails=document.querySelector("#fileDetails"),removeFile=document.querySelector("#removeFile"),submit=document.querySelector("#submitAudit"),actionMessage=document.querySelector("#actionMessage"),preflightState=document.querySelector("#preflightState"),resultPanel=document.querySelector("#resultPanel"),resultName=document.querySelector("#resultName"),jobId=document.querySelector("#jobId"),serverHash=document.querySelector("#serverHash");
const listeningWaveform=document.querySelector("#listeningWaveform"),waveformStatus=document.querySelector("#waveformStatus");
const reviewZoom=document.querySelector("#reviewZoom"),reviewLaneFilter=document.querySelector("#reviewLaneFilter"),reviewReviewSummary=document.querySelector("#reviewReviewSummary"),reviewImpactPreview=document.querySelector("#reviewImpactPreview");
const listeningReviewPanel=document.querySelector("#listeningReviewPanel"),reviewPlayer=document.querySelector("#reviewPlayer"),reviewTime=document.querySelector("#reviewTime"),reviewCategory=document.querySelector("#reviewCategory"),reviewDecision=document.querySelector("#reviewDecision"),reviewAutomatedLabel=document.querySelector("#reviewAutomatedLabel"),reviewCorrectedLabel=document.querySelector("#reviewCorrectedLabel"),reviewNote=document.querySelector("#reviewNote"),reviewOverallNotes=document.querySelector("#reviewOverallNotes"),listeningReviewState=document.querySelector("#listeningReviewState"),listeningReviewDecisions=document.querySelector("#listeningReviewDecisions"),listeningReviewMessage=document.querySelector("#listeningReviewMessage"),addReviewDecision=document.querySelector("#addReviewDecision"),saveListeningReviewButton=document.querySelector("#saveListeningReview"),useCurrentTime=document.querySelector("#useCurrentTime"),reviewRangeStart=document.querySelector("#reviewRangeStart"),reviewRangeEnd=document.querySelector("#reviewRangeEnd"),reviewMarkerCount=document.querySelector("#reviewMarkerCount"),reviewUndo=document.querySelector("#reviewUndo"),reviewRedo=document.querySelector("#reviewRedo");
const entrustToChiefOfStaffButton=document.querySelector("#entrustToChiefOfStaff"),chiefOfStaffHandoffMessage=document.querySelector("#chiefOfStaffHandoffMessage");
const auditStatus=document.querySelector("#auditStatus"),resultMessage=document.querySelector("#resultMessage"),reportActions=document.querySelector("#reportActions"),sampleReportButton=document.querySelector("#sampleReportButton"),reportDownloadMessage=document.querySelector("#reportDownloadMessage"),evidenceChain=document.querySelector("#evidenceChain"),accessTokenDisplay=document.querySelector("#accessTokenDisplay"),revealAccessTokenButton=document.querySelector("#revealAccessTokenButton"),copyAccessTokenButton=document.querySelector("#copyAccessTokenButton"),fullReportAccessKey=document.querySelector("#fullReportAccessKey"),unlockFullReportButton=document.querySelector("#unlockFullReportButton"),tokenSaveMessage=document.querySelector("#tokenSaveMessage"),unlockAuditId=document.querySelector("#unlockAuditId");
const catalogUrl=document.querySelector("#catalogUrl"),detectCatalog=document.querySelector("#detectCatalog"),catalogPlatform=document.querySelector("#catalogPlatform"),catalogPreview=document.querySelector("#catalogPreview"),catalogSourceStatuses=document.querySelector("#catalogSourceStatuses"),catalogState=document.querySelector("#catalogState"),catalogCheck=document.querySelector("#catalogCheck");
const checks={type:document.querySelector("#checkType"),size:document.querySelector("#checkSize"),hash:document.querySelector("#checkHash")};
const MAX_BYTES=50*1024*1024,AUDIO_EXTENSIONS=new Set(["mp3","wav","flac","aiff","aif","aifc","caf","au","snd"]);
const EVIDENCE_STEPS=[
  {id:"intake",number:"01",title:"Secure intake",description:"Private master + integrity hash"},
  {id:"recognition",number:"02",title:"Recognition",description:"AudD and catalog identity evidence"},
  {id:"sonic_dna",number:"03",title:"Sonic measurement",description:"Full-master audio analysis"},
  {id:"reconciliation",number:"04",title:"Reconciliation",description:"Identifiers + source evidence"},
  {id:"assessment",number:"05",title:"A&R assessment",description:"Evidence-bound interpretation"},
  {id:"report",number:"06",title:"PDF reports",description:"Sample + full report persistence"},
  {id:"finalization",number:"07",title:"Audit finalization",description:"Terminal completion + integrity checks"}
];
let selectedFile=null,digest=null,catalogReady=false,currentAuditPayload=null,reportAccessToken=null,tokenRevealed=false,chiefOfStaffMandateId=null;
let masterPlaybackUrl=null,listeningDecisions=[],waveformPeaks=new Float32Array(0),waveformDuration=0,reviewUndoStack=[],reviewRedoStack=[],reviewLoopEnabled=false,lastSavedReviewSignature="";

function setCheck(el,state,value){el.classList.remove("ok","bad");if(state)el.classList.add(state);el.querySelector("b").textContent=value;}
function extensionOf(name){return name.includes(".")?name.split(".").pop().toLowerCase():"";}
function formatBytes(bytes){if(bytes<1024)return bytes+" B";if(bytes<1024*1024)return(bytes/1024).toFixed(1)+" KB";return(bytes/(1024*1024)).toFixed(2)+" MB";}
function setMasterPlayback(url){if(masterPlaybackUrl)URL.revokeObjectURL(masterPlaybackUrl);masterPlaybackUrl=url;reviewPlayer.src=url;reviewPlayer.load();}
function drawReviewWaveform(){
  const canvas=listeningWaveform;if(!canvas)return;
  const rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  const width=Math.max(320,Math.floor(rect.width*dpr)),height=Math.max(60,Math.floor(rect.height*dpr));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const ctx=canvas.getContext("2d");if(!ctx)return;
  ctx.clearRect(0,0,width,height);
  const style=getComputedStyle(document.documentElement),muted=style.getPropertyValue("--muted-2").trim()||"#758096",accent=style.getPropertyValue("--accent").trim()||"#d7b56d",line=style.getPropertyValue("--line").trim()||"#344054";
  const center=height/2,duration=waveformDuration||reviewPlayer.duration,zoom=Number(reviewZoom?.value)||1,viewDuration=Number.isFinite(duration)&&duration>0?duration/zoom:duration,playhead=Number.isFinite(reviewPlayer.currentTime)?reviewPlayer.currentTime:0,viewStart=Number.isFinite(duration)&&duration>0?Math.max(0,Math.min(Math.max(0,duration-viewDuration),playhead-viewDuration/2)):0,barWidth=Math.max(1,width/Math.max(1,Math.min(width,waveformPeaks.length)));
  ctx.fillStyle=line;ctx.fillRect(0,center,width,1);
  if(waveformPeaks.length&&Number.isFinite(duration)&&duration>0){ctx.fillStyle=muted;for(let i=0;i<width;i++){const sampleTime=viewStart+(i/width)*viewDuration,peakIndex=Math.max(0,Math.min(waveformPeaks.length-1,Math.floor(sampleTime/duration*waveformPeaks.length))),peak=waveformPeaks[peakIndex]||0,bar=Math.max(1,peak*(height*.78));ctx.fillRect(i,center-bar/2,Math.max(1,barWidth*.72),bar);}}
  if(Number.isFinite(duration)&&duration>0){
    listeningDecisions.forEach(item=>{const start=Number(item.startSeconds??item.timeSeconds),end=item.endSeconds===undefined?start:Number(item.endSeconds);if(end<viewStart||start>viewStart+viewDuration)return;const x=Math.max(0,Math.min(width-1,(start-viewStart)/viewDuration*width)),right=Math.max(x,Math.min(width-1,(end-viewStart)/viewDuration*width));if(right>x+1){ctx.fillStyle="rgba(72,190,178,.25)";ctx.fillRect(x,4,right-x,height-8);}ctx.fillStyle=accent;ctx.fillRect(x,4,2,height-8);ctx.beginPath();ctx.arc(x,7,3*dpr,0,Math.PI*2);ctx.fill();});
    if(Number.isFinite(reviewPlayer.currentTime)){const x=Math.max(0,Math.min(width-1,(reviewPlayer.currentTime-viewStart)/viewDuration*width));ctx.fillStyle="#ffffff";ctx.fillRect(x,0,Math.max(1,dpr),height);}
  }
}
async function loadReviewWaveform(blob){
  waveformPeaks=new Float32Array(0);waveformDuration=0;drawReviewWaveform();
  if(!blob||!listeningWaveform)return;
  const AudioContextCtor=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextCtor){waveformStatus.textContent="Waveform preview is not supported by this browser; audio playback and timestamp markers remain available.";return;}
  let context;
  try{
    waveformStatus.textContent="Analysing the uploaded master for its listening waveform…";
    context=new AudioContextCtor();
    const buffer=await context.decodeAudioData(await blob.arrayBuffer());
    const samples=buffer.getChannelData(0),width=Math.max(320,Math.min(1600,Math.floor((listeningWaveform.clientWidth||800)*(window.devicePixelRatio||1))));
    const block=Math.max(1,Math.floor(samples.length/width)),peaks=new Float32Array(width);
    for(let i=0;i<width;i++){let peak=0;const start=i*block,end=Math.min(samples.length,start+block);for(let j=start;j<end;j++)peak=Math.max(peak,Math.abs(samples[j]||0));peaks[i]=peak;}
    waveformPeaks=peaks;waveformDuration=buffer.duration;drawReviewWaveform();
    waveformStatus.textContent="Waveform generated from the uploaded master · "+Math.floor(buffer.duration/60)+":"+String(Math.floor(buffer.duration%60)).padStart(2,"0");
  }catch{waveformStatus.textContent="Waveform decoding is unavailable for this format; audio playback and timestamp markers remain available.";}
  finally{if(context)await context.close().catch(()=>{});}
}

async function loadPrivateMasterPlayback(){if(masterPlaybackUrl||!reportAccessToken||!currentAuditPayload?.jobId)return;try{const response=await fetch("/v1/audits/"+encodeURIComponent(currentAuditPayload.jobId)+"/master",{headers:{"x-reson8-report-token":reportAccessToken}});if(!response.ok)throw new Error("Uploaded master playback is unavailable.");const blob=await response.blob();setMasterPlayback(URL.createObjectURL(blob));loadReviewWaveform(blob);}catch(error){listeningReviewMessage.textContent=error instanceof Error?error.message:"Unable to load uploaded master.";}}
function snapshotReview(){reviewUndoStack.push(JSON.stringify(listeningDecisions));if(reviewUndoStack.length>50)reviewUndoStack.shift();reviewRedoStack=[];updateReviewHistoryControls();}
function updateReviewHistoryControls(){reviewUndo.disabled=!reviewUndoStack.length;reviewRedo.disabled=!reviewRedoStack.length;}
function restoreReviewSnapshot(from,to){if(!from.length)return;to.push(JSON.stringify(listeningDecisions));listeningDecisions=JSON.parse(from.pop());updateReviewHistoryControls();renderListeningDecisions();}
function listeningReviewSignature(){return JSON.stringify({overallNotes:reviewOverallNotes.value,decisions:listeningDecisions,contributeToEngineLearning:document.getElementById("contributeListeningLearning")?.checked===true});}
function updateListeningReviewControls(){const completed=currentAuditPayload?.status==="completed";saveListeningReviewButton.disabled=!completed||listeningDecisions.length===0||listeningReviewSignature()===lastSavedReviewSignature;addReviewDecision.disabled=!currentAuditPayload?.jobId;if(!completed)listeningReviewState.textContent=currentAuditPayload?.status==="failed"?"Audit failed":"Listen and annotate; save is enabled when analysis completes.";}
function seekReview(seconds,play=false){const duration=waveformDuration||reviewPlayer.duration;if(!Number.isFinite(duration)||duration<=0)return;reviewPlayer.currentTime=Math.max(0,Math.min(duration,seconds));reviewTime.value=reviewPlayer.currentTime.toFixed(2);drawReviewWaveform();if(play)reviewPlayer.play().catch(()=>{});}
function jumpReviewMarker(direction){const time=reviewPlayer.currentTime,items=listeningDecisions.map(x=>Number(x.startSeconds??x.timeSeconds)).sort((x,y)=>x-y),next=direction<0?items.filter(x=>x<time-.05).pop():items.find(x=>x>time+.05);if(next!==undefined)seekReview(next,true);}
function renderListeningDecisions(){listeningReviewDecisions.replaceChildren();listeningDecisions.sort((x,y)=>Number(x.startSeconds??x.timeSeconds)-Number(y.startSeconds??y.timeSeconds));const counts={confirm:0,correct:0,reject:0};listeningDecisions.forEach(item=>counts[item.decision]=(counts[item.decision]||0)+1);reviewReviewSummary.textContent=counts.confirm+" confirmations · "+counts.correct+" corrections · "+counts.reject+" rejections";const impactLabels={vocal:"Vocal assessment",key:"Tonal analysis",tempo:"Tempo assessment",section:"Arrangement / song structure",transition:"Transitions",mix:"Production assessment",instrumentation:"Instrumentation",rhythm:"Rhythm / groove",dynamics:"Dynamics / energy",stereo:"Stereo / spatial image",other:"Listening notes"};const impacted=[...new Set(listeningDecisions.map(x=>impactLabels[x.category]||"Listening notes"))];reviewImpactPreview.replaceChildren();const impactTitle=document.createElement("strong"),impactText=document.createElement("span");impactTitle.textContent="Potential report impact";impactText.textContent=impacted.length?impacted.join(" · "):"Add review annotations to see which report areas may be affected.";reviewImpactPreview.append(impactTitle,impactText);const lane=reviewLaneFilter.value;listeningDecisions.forEach((item,index)=>{if(lane!=="all"&&item.category!==lane)return;const li=document.createElement("li"),jump=document.createElement("button"),summary=document.createElement("span"),actions=document.createElement("div"),edit=document.createElement("button"),remove=document.createElement("button"),start=Number(item.startSeconds??item.timeSeconds),end=item.endSeconds===undefined?null:Number(item.endSeconds);jump.type="button";jump.className="review-marker";jump.textContent=(end===null?start.toFixed(2):start.toFixed(2)+"–"+end.toFixed(2))+"s · "+item.category+" · "+item.decision;jump.addEventListener("click",()=>seekReview(start,true));summary.textContent=(item.correctedLabel||item.automatedLabel||"Listening annotation")+(item.note?" — "+item.note:"");edit.type="button";edit.className="ghost-btn";edit.textContent="Edit";edit.addEventListener("click",()=>{reviewTime.value=start.toFixed(2);reviewRangeStart.value=end===null?"":start.toFixed(2);reviewRangeEnd.value=end===null?"":end.toFixed(2);reviewCategory.value=item.category;reviewDecision.value=item.decision;reviewAutomatedLabel.value=item.automatedLabel||"";reviewCorrectedLabel.value=item.correctedLabel||"";reviewNote.value=item.note||"";addReviewDecision.dataset.editIndex=String(index);addReviewDecision.textContent="Update annotation";seekReview(start);});remove.type="button";remove.className="ghost-btn";remove.textContent="Delete";remove.addEventListener("click",()=>{snapshotReview();listeningDecisions.splice(index,1);renderListeningDecisions();});actions.append(edit,remove);li.append(jump,summary,actions);listeningReviewDecisions.append(li);});reviewMarkerCount.textContent=listeningDecisions.length+" annotation"+(listeningDecisions.length===1?"":"s");listeningReviewState.textContent=listeningDecisions.length+" full-track annotations";drawReviewWaveform();updateListeningReviewControls();}
function addListeningDecision(){const time=Number(reviewTime.value),start=reviewRangeStart.value.trim()===""?time:Number(reviewRangeStart.value),end=reviewRangeEnd.value.trim()===""?undefined:Number(reviewRangeEnd.value),duration=waveformDuration||reviewPlayer.duration,category=reviewCategory.value,decision=reviewDecision.value,correctedLabel=reviewCorrectedLabel.value.trim();if(!Number.isFinite(start)||start<0||(Number.isFinite(duration)&&start>duration)){listeningReviewMessage.textContent="Enter a valid start time within the track.";return;}if(end!==undefined&&(!Number.isFinite(end)||end<start||end>duration)){listeningReviewMessage.textContent="Range end must be after its start and within the track.";return;}if(decision==="correct"&&!correctedLabel){listeningReviewMessage.textContent="Add the corrected label before saving this correction.";return;}const index=Number(addReviewDecision.dataset.editIndex);snapshotReview();const item={timeSeconds:Math.round(start*100)/100,startSeconds:Math.round(start*100)/100,...(end!==undefined?{endSeconds:Math.round(end*100)/100}:{}),category,decision,automatedLabel:reviewAutomatedLabel.value.trim(),correctedLabel,note:reviewNote.value.trim()};if(Number.isInteger(index)&&index>=0&&index<listeningDecisions.length){listeningDecisions[index]=item;delete addReviewDecision.dataset.editIndex;addReviewDecision.textContent="Add annotation / marker";}else listeningDecisions.push(item);reviewRangeStart.value="";reviewRangeEnd.value="";reviewNote.value="";renderListeningDecisions();listeningReviewMessage.textContent="Annotation saved in the review draft. It remains separate from original machine measurements.";}
async function saveListeningReview(){if(!reportAccessToken||!currentAuditPayload?.jobId||!listeningDecisions.length)return;saveListeningReviewButton.disabled=true;listeningReviewMessage.textContent="Saving review and regenerating Sample + Full reports…";try{const response=await fetch("/v1/audits/"+encodeURIComponent(currentAuditPayload.jobId)+"/listening-review",{method:"POST",headers:{"Content-Type":"application/json","x-reson8-report-token":reportAccessToken},body:JSON.stringify({overallNotes:reviewOverallNotes.value,decisions:listeningDecisions,contributeToEngineLearning:document.getElementById("contributeListeningLearning")?.checked===true})});const payload=await response.json().catch(()=>({}));if(!response.ok)throw new Error(payload.message||"Listening review could not be saved.");const statusResponse=await fetch("/v1/audits/"+encodeURIComponent(currentAuditPayload.jobId),{headers:{"x-reson8-report-token":reportAccessToken}});if(statusResponse.ok)applyAuditPayload(await statusResponse.json());lastSavedReviewSignature=listeningReviewSignature();listeningReviewMessage.textContent="Review revision "+payload.revision+" saved. New Sample v"+payload.sampleVersion+" and Full v"+payload.fullVersion+" reports are ready. Your annotations remain visible for further review.";resultMessage.textContent="Human listening review saved. Both report tiers have been regenerated from the original evidence plus your timestamped decisions.";renderListeningDecisions();}catch(error){listeningReviewMessage.textContent=error instanceof Error?error.message:"Listening review failed.";updateListeningReviewControls();}}

async function sha256(file){const buffer=await file.arrayBuffer(),hash=await crypto.subtle.digest("SHA-256",buffer);return[...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,"0")).join("");}

function updateSubmit(){
  const hasMaster=Boolean(selectedFile&&digest),hasCatalog=catalogReady;
  submit.disabled=!(hasMaster||hasCatalog);
  submit.querySelector("span").textContent=hasMaster&&hasCatalog?"Start combined A&R audit":hasMaster?"Start master A&R audit":hasCatalog?"Start DSP A&R audit":"Start A&R audit";
}
async function inspect(file){
  selectedFile=file;digest=null;resultPanel.classList.add("hidden");filePanel.classList.remove("hidden");
  try{setMasterPlayback(URL.createObjectURL(file));loadReviewWaveform(file);}catch{listeningReviewMessage.textContent="Browser playback is unavailable for this file format."; }fileName.textContent=file.name;fileDetails.textContent=formatBytes(file.size)+" · "+(file.type||"audio")+" · "+extensionOf(file.name).toUpperCase();
  const validType=AUDIO_EXTENSIONS.has(extensionOf(file.name)),validSize=file.size>0&&file.size<=MAX_BYTES;
  setCheck(checks.type,validType?"ok":"bad",validType?"PASS":"INVALID");setCheck(checks.size,validSize?"ok":"bad",validSize?"PASS":"OVER LIMIT");
  if(validType&&validSize){preflightState.textContent="Computing integrity…";try{digest=await sha256(file);setCheck(checks.hash,"ok",digest.slice(0,12)+"…");preflightState.textContent="Ready for secure intake";actionMessage.textContent="Ready. Anonymous audit intake is enabled.";}catch{setCheck(checks.hash,"bad","FAILED");preflightState.textContent="Integrity check failed";actionMessage.textContent="Could not calculate the local integrity hash.";}}
  else{setCheck(checks.hash,"","—");preflightState.textContent="Fix the source file";actionMessage.textContent="Choose a supported audio file under 50 MB.";}
  updateSubmit();
}
function clearFile(){selectedFile=null;digest=null;input.value="";if(masterPlaybackUrl){URL.revokeObjectURL(masterPlaybackUrl);masterPlaybackUrl=null;reviewPlayer.removeAttribute("src");reviewPlayer.load();waveformPeaks=new Float32Array(0);waveformDuration=0;drawReviewWaveform();}filePanel.classList.add("hidden");preflightState.textContent="Waiting for source";setCheck(checks.type,"","—");setCheck(checks.size,"","—");setCheck(checks.hash,"","—");updateSubmit();}
function getCatalogUrls(){
  return catalogUrl.value.split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
}

async function previewCatalog(){
  const urls=getCatalogUrls();catalogReady=false;catalogPreview.classList.add("hidden");catalogPreview.textContent="";catalogSourceStatuses.classList.add("hidden");catalogSourceStatuses.textContent="";catalogState.textContent="Validating…";
  if(!urls.length){catalogState.textContent="Waiting for URLs";catalogPlatform.textContent="No DSP links submitted";setCheck(catalogCheck,"","—");updateSubmit();return;}
  try{
    if(urls.length>8)throw new Error("A maximum of 8 DSP track links is allowed");
    const platforms=urls.map(detectTrackPlatform);
    catalogPlatform.textContent=platforms.join(" · ");
    setCheck(catalogCheck,"ok",urls.length+" LINKS");
    catalogState.textContent="Ready for server verification";
    catalogReady=true;
    catalogPreview.textContent=urls.length+" track link(s) will be normalized, deduplicated and checked against official provider endpoints. Duplicate platform + track IDs are processed once.";
    catalogPreview.classList.remove("hidden");
    catalogSourceStatuses.textContent="Provider lookup statuses will appear here after secure submission.";
    catalogSourceStatuses.classList.remove("hidden");
    actionMessage.textContent="Ready. One audit will reconcile all submitted DSP sources.";
  }catch(e){
    catalogState.textContent="Invalid source";
    catalogPlatform.textContent="One or more links are unsupported";
    setCheck(catalogCheck,"bad","INVALID");
    actionMessage.textContent=e instanceof Error?e.message:"Invalid catalog URL";
  }
  updateSubmit();
}
function renderCatalogStatuses(payload){
  if(!catalogSourceStatuses)return;
  const statuses=Array.isArray(payload.catalogSources)?payload.catalogSources:[];
  const submitted=Array.isArray(payload.catalogUrlsSubmitted)?payload.catalogUrlsSubmitted:[];
  catalogSourceStatuses.replaceChildren();
  if(!submitted.length&&!statuses.length){catalogSourceStatuses.classList.add("hidden");return;}
  const heading=document.createElement("strong");
  heading.textContent="DSP provider status";
  catalogSourceStatuses.appendChild(heading);
  const list=document.createElement("ul");
  for(const item of statuses){
    const li=document.createElement("li");
    li.textContent=[item.platform,item.status?.toUpperCase(),item.reason||item.error,item.canonicalUrl].filter(Boolean).join(" · ");
    list.appendChild(li);
  }
  if(!statuses.length){
    const li=document.createElement("li");
    li.textContent=submitted.length+" source link(s) queued for lookup";
    list.appendChild(li);
  }
  catalogSourceStatuses.appendChild(list);
  catalogSourceStatuses.classList.remove("hidden");
}
function renderEvidenceChain(progress,currentStepIndex=0){
  if(!evidenceChain)return;
  const stages=Array.isArray(progress?.stages)?progress.stages:null;
  const fallbackActive=Math.min(Math.max(Number(currentStepIndex)||0,0),5);
  const resolved=EVIDENCE_STEPS.map((step,index)=>{
    const serverStage=stages?.find(stage=>stage.id===step.id);
    const percent=serverStage?Math.max(0,Math.min(100,Number(serverStage.percent)||0)):(index<fallbackActive?100:0);
    const status=serverStage?.status||(percent===100?"completed":index===fallbackActive?"in_progress":"pending");
    return {...step,percent,status};
  });
  evidenceChain.replaceChildren();
  for(const step of resolved){
    const li=document.createElement("li");
    li.className="pipeline-stage status-"+step.status;
    if(step.status==="in_progress")li.setAttribute("aria-current","step");
    const number=document.createElement("span");number.className="pipeline-number";number.textContent=step.number;
    const content=document.createElement("div");content.className="pipeline-content";
    const heading=document.createElement("div");heading.className="pipeline-heading";
    const title=document.createElement("strong");title.textContent=step.title;
    const percent=document.createElement("b");percent.className="pipeline-percent";percent.textContent=step.percent+"%";
    heading.append(title,percent);
    const description=document.createElement("small");description.textContent=step.description;
    const track=document.createElement("div");track.className="progress-track stage-track";track.setAttribute("role","progressbar");track.setAttribute("aria-label",step.title+" completion");track.setAttribute("aria-valuemin","0");track.setAttribute("aria-valuemax","100");track.setAttribute("aria-valuenow",String(step.percent));
    const fill=document.createElement("span");fill.className="progress-fill";fill.style.width=step.percent+"%";track.appendChild(fill);
    const state=document.createElement("small");state.className="pipeline-state";state.textContent=step.status==="not_applicable"?"Not applicable":step.status==="completed"?"Complete":step.status==="failed"?"Failed":step.status==="in_progress"?"In progress":"Waiting";
    content.append(heading,description,track,state);li.append(number,content);evidenceChain.appendChild(li);
  }
  const overall=Math.max(0,Math.min(100,Number(progress?.overallPercent)||0));
  const overallPercent=document.querySelector("#overallProgressPercent"),overallBar=document.querySelector("#overallProgressBar"),overallFill=document.querySelector("#overallProgressFill"),overallCaption=document.querySelector("#overallProgressCaption");
  if(overallPercent)overallPercent.textContent=overall+"%";
  if(overallBar)overallBar.setAttribute("aria-valuenow",String(overall));
  if(overallFill)overallFill.style.width=overall+"%";
  if(overallCaption)overallCaption.textContent=(progress?.completedStages??resolved.filter(stage=>stage.status==="completed").length)+" complete · "+(progress?.notApplicableStages??resolved.filter(stage=>stage.status==="not_applicable").length)+" not applicable · "+(progress?.totalStages??resolved.length)+" total stages";
}
function renderAssessmentDiagnostics(payload){
  const panel=document.querySelector("#assessmentDiagnostics");
  if(!panel)return;
  const diagnostics=payload.assessmentDiagnostics||{};
  const attempts=Array.isArray(diagnostics.providerAttempts)?diagnostics.providerAttempts:[];
  const completed=Array.isArray(diagnostics.completedSections)?diagnostics.completedSections:[];
  panel.replaceChildren();
  const disclosure=panel.closest("details");
  if(!attempts.length&&!completed.length){panel.classList.add("hidden");disclosure?.classList.add("hidden");return;}
  const heading=document.createElement("strong");
  heading.textContent="Assessment diagnostics · "+completed.length+"/9 sections completed";
  panel.appendChild(heading);
  const sectionList=document.createElement("p");
  sectionList.textContent="Completed sections: "+(completed.map(item=>item.group).join(", ")||"none yet");
  panel.appendChild(sectionList);
  if(attempts.length){
    const list=document.createElement("ol");
    for(const item of attempts.slice(-12)){
      const li=document.createElement("li");
      const usage=item.actualUsage?.status==="reported"
        ? " · prompt "+(item.actualUsage.promptTokens??"?")+" / completion "+(item.actualUsage.completionTokens??"?")+" / total "+(item.actualUsage.totalTokens??"?")
        : " · usage unavailable";
      const validation=Array.isArray(item.validationIssues)&&item.validationIssues.length
        ? " · validation: "+item.validationIssues.map(issue=>[issue.code,Array.isArray(issue.path)?issue.path.join("."):""].filter(Boolean).join(" ")).join("; ")
        : "";
      const threshold=item.validationField
        ? " · threshold: "+item.validationField+" ("+(item.validationRule||"rule")+", actual "+(item.actualWords??item.actualItems??"?")+", minimum "+(item.minimumWords??item.minimumItems??"?")+")"
        : "";
      li.textContent=[
        item.createdAt?new Date(item.createdAt).toLocaleTimeString():"",
        item.group||"assessment",
        item.provider||"provider",
        item.model||"",
        "attempt "+(item.attempt??"?"),
        item.httpStatus==null?"no HTTP status":"HTTP "+item.httpStatus,
        item.failureKind||item.failureClass||item.errorType||"completed",
        item.finishReason?"finish "+item.finishReason:"",
        typeof item.estimatedInputTokens==="number"?"estimated input "+item.estimatedInputTokens:"",
      ].filter(Boolean).join(" · ")+usage+validation+threshold;
      list.appendChild(li);
    }
    panel.appendChild(list);
  }
  panel.classList.remove("hidden");
  disclosure?.classList.remove("hidden");
}
function stopPolling(){auditPoller.stop();}
function applyAuditPayload(payload){
  currentAuditPayload={...payload,displayName:currentAuditPayload?.displayName??payload.displayName};
  renderCatalogStatuses(payload);
  renderAssessmentDiagnostics(payload);
  const sampleAvailable=payload.sample?.available===true;
  const fullAvailable=payload.full?.available===true;
  sampleReportButton.disabled=!sampleAvailable;
  unlockFullReportButton.disabled=!fullAvailable;
  reportActions.classList.toggle("hidden",!(sampleAvailable||fullAvailable));
  if(entrustToChiefOfStaffButton)entrustToChiefOfStaffButton.disabled=payload.status!=="completed"||!fullAvailable||Boolean(chiefOfStaffMandateId);
  renderEvidenceChain(payload.progress,payload.currentStepIndex ?? (payload.status==="completed" ? 5 : 0));
  auditStatus.textContent=(payload.status||"unknown").toUpperCase();
  auditStatus.className=payload.status==="failed"?"failed":payload.status==="completed"?"completed":"queued";
  if(listeningReviewPanel&&currentAuditPayload?.jobId&&selectedFile){listeningReviewPanel.classList.remove("hidden");updateListeningReviewControls();}
  const identity = payload.identity && typeof payload.identity === "object" ? payload.identity : {};
  const progressStages=Array.isArray(payload.progress?.stages)?payload.progress.stages:[];
  const activeStage=progressStages.find(stage=>stage.status==="in_progress")||progressStages.find(stage=>stage.status==="failed")||progressStages.find(stage=>Number(stage.percent)>0&&Number(stage.percent)<100);
  const stageDefinition=EVIDENCE_STEPS.find(step=>step.id===activeStage?.id);
  const fallbackStage=Number.isInteger(payload.currentStepIndex)?EVIDENCE_STEPS[payload.currentStepIndex]?.title:null;
  const historyStage=payload.status==="completed"?"Audit finalization":stageDefinition?.title||activeStage?.id||fallbackStage||"Processing";
  const rawProgressPercent=payload.progress?.overallPercent;
  const progressPercent=typeof rawProgressPercent==="number"&&Number.isFinite(rawProgressPercent)?Math.max(0,Math.min(100,rawProgressPercent)):null;
  const historyStatus={
    jobId:payload.jobId||currentAuditPayload?.jobId,
    displayName:currentAuditPayload?.displayName,
    trackTitle:payload.trackTitle||payload.title||identity.title,
    artistName:payload.artistName||payload.artist||identity.artist,
    status:payload.status||"queued",
    historyAt:new Date().toISOString(),
    historyStage,
    progressPercent
  };
  document.dispatchEvent(new CustomEvent("reson8:audit-status",{detail:historyStatus}));
  if(payload.status==="completed"){
    resultMessage.textContent=sampleAvailable&&fullAvailable
      ?"Audit complete. Sample and Full PDF reports are ready for download."
      :sampleAvailable||fullAvailable
        ?"Audit complete. One PDF report is ready for download."
        :"Audit completed, but no PDF report is currently available.";
  }else if(payload.status==="failed"&&(sampleAvailable||fullAvailable)){
    resultMessage.textContent="Report processing ended with a partial result. Download any report marked available below.";
  }
}
const auditPoller=createAuditPoller({onPayload:applyAuditPayload,onMessage:message=>{resultMessage.textContent=message;}});
async function pollAudit(job,token){await auditPoller.poll(job,token);}


async function entrustAuditToChiefOfStaff(){
  if(!currentAuditPayload?.jobId||!entrustToChiefOfStaffButton)return;
  if(currentAuditPayload.status!=="completed"||currentAuditPayload.full?.available!==true){
    chiefOfStaffHandoffMessage.textContent="Complete the Full report before entrusting this audit.";
    return;
  }
  let headers={};
  if(reportAccessToken)headers["x-reson8-report-token"]=reportAccessToken;
  else{
    const accountToken=await getAccountAccessToken();
    if(!accountToken){chiefOfStaffHandoffMessage.textContent="Sign in or use this audit's private access key before entrusting it.";return;}
    headers.Authorization="Bearer "+accountToken;
  }
  entrustToChiefOfStaffButton.disabled=true;
  entrustToChiefOfStaffButton.textContent="Transferring audit context…";
  chiefOfStaffHandoffMessage.textContent="Sending the completed, sanitized report context to the BlackBeard Chief of Staff. The audit key and uploaded audio are not transferred.";
  try{
    const response=await fetch("/v1/audits/"+encodeURIComponent(currentAuditPayload.jobId)+"/entrust-to-chief-of-staff",{method:"POST",headers});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(payload.message||"Chief of Staff handoff failed.");
    chiefOfStaffMandateId=payload.mandateId||null;
    chiefOfStaffHandoffMessage.textContent="Entrusted successfully. Chief of Staff mandate #"+(payload.mandateId||"created")+" is active for up to "+(payload.durationHours||12)+" hours. Open the BlackBeard Business Centre Executive Summary to follow progress.";
    entrustToChiefOfStaffButton.textContent="Entrusted to Chief of Staff";
  }catch(error){
    entrustToChiefOfStaffButton.disabled=false;
    entrustToChiefOfStaffButton.textContent="Entrust this audit to Chief of Staff →";
    chiefOfStaffHandoffMessage.textContent=error instanceof Error?error.message:"Chief of Staff handoff failed.";
  }
}

async function submitAudit(){
  stopPolling();reportAccessToken=null;currentAuditPayload=null;tokenRevealed=false;chiefOfStaffMandateId=null;if(entrustToChiefOfStaffButton){entrustToChiefOfStaffButton.disabled=true;entrustToChiefOfStaffButton.textContent="Entrust this audit to Chief of Staff →";}if(chiefOfStaffHandoffMessage)chiefOfStaffHandoffMessage.textContent="";accessTokenDisplay.textContent="••••••••••••••••••••••••••••••••";revealAccessTokenButton.disabled=true;copyAccessTokenButton.disabled=true;fullReportAccessKey.value="";tokenSaveMessage.textContent="";
  submit.disabled=true;submit.querySelector("span").textContent="Submitting…";
  try{
    const hasMaster=Boolean(selectedFile&&digest),hasCatalog=catalogReady;
    const urls=hasCatalog?getCatalogUrls():[];
    const accountToken=await getAccountAccessToken();
    // Never silently create a device-local audit when the user expects a
    // cross-device account library. Expired/missing sessions must be renewed
    // through sign-in before a job is accepted.
    if(!accountToken)throw new Error("Your account session is not active. Sign in again before submitting so this audit is saved to your cross-device Audit History.");
    let response;
    if(hasMaster){
      const extension=extensionOf(selectedFile.name);
      const audioMimeTypes={mp3:"audio/mpeg",wav:"audio/wav",flac:"audio/flac",aiff:"audio/aiff",aif:"audio/aiff",aifc:"audio/aiff",caf:"audio/caf",au:"audio/basic",snd:"audio/basic"};
      const headers={"Content-Type":audioMimeTypes[extension]||selectedFile.type||"application/octet-stream","X-Audio-Filename":selectedFile.name};
      headers.Authorization="Bearer "+accountToken;
      if(hasCatalog){headers["X-Catalog-Url"]=urls[0];headers["X-Catalog-Urls"]=JSON.stringify(urls);}
      response=await fetch("/v1/audits",{method:"POST",headers,body:selectedFile});
    }else if(hasCatalog){
      response=await fetch("/v1/audits/catalog",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+accountToken},body:JSON.stringify({urls})});
    }else throw new Error("Provide a valid master file, DSP link, or both.");
    const payload=await response.json().catch(()=>({}));
    if(!response.ok&&payload.error==="DUPLICATE_AUDIT_EXISTS"&&payload.historyUrl){
      const historyLink=document.createElement("a");historyLink.href=payload.historyUrl;historyLink.textContent="Open Audit History";
      actionMessage.replaceChildren(document.createTextNode((payload.message||"This master already has an audit. ")+" "),historyLink);
      submit.disabled=false;updateSubmit();return;
    }
    if(!response.ok)throw new Error(payload.message||"Audit intake failed");
    const submittedName=hasMaster?selectedFile.name.replace(/\.[^.]+$/,""):catalogPlatform.textContent+" "+(new URL(urls[0]).pathname.split("/").filter(Boolean).at(-1)||"catalog");
    const displayName=submittedName.replace(/[\s]+/g," ").trim().slice(0,100)||"Untitled audit";
    jobId.textContent=payload.jobId||"—";jobId.title=payload.jobId||"";if(unlockAuditId)unlockAuditId.textContent=payload.jobId||"—";resultName.textContent=displayName+" — AUDIT ACCEPTED";serverHash.textContent=payload.sha256||"—";serverHash.title=payload.sha256||"";reportAccessToken=payload.reportAccessToken||null;currentAuditPayload={jobId:payload.jobId,status:"queued",currentStepIndex:0,displayName};resultPanel.classList.remove("hidden");reportActions.classList.add("hidden");auditStatus.textContent=(payload.status||"queued").toUpperCase();auditStatus.className=payload.status==="completed"?"completed":payload.status==="processing"?"processing":"queued";
    if(hasMaster){listeningReviewPanel.classList.remove("hidden");listeningDecisions=[];renderListeningDecisions();drawReviewWaveform();if(!masterPlaybackUrl)loadPrivateMasterPlayback();}else listeningReviewPanel.classList.add("hidden");
    const acceptedStatus=payload.status||"queued";currentAuditPayload.status=acceptedStatus;const submittedAt=new Date().toISOString();const historyEntry={jobId:payload.jobId,displayName,sourceType:hasMaster&&hasCatalog?"combined":hasMaster?"master":"catalog",status:acceptedStatus,submittedAt,historyAt:submittedAt,historyStage:acceptedStatus==="completed"?"Audit finalization":"Secure intake",progressPercent:acceptedStatus==="completed"?100:0};
    document.dispatchEvent(new CustomEvent("reson8:audit-submitted",{detail:historyEntry}));
    resultMessage.textContent=payload.reusedExisting
      ?acceptedStatus==="failed"?"The previous audit could not be completed. Its retry has been queued.":acceptedStatus==="completed"?"This master already has a completed audit. Its existing result has been reopened.":"This master already has an active audit. Reconnected to its existing job."
      :hasMaster&&hasCatalog?"Accepted. Master Sonic DNA and DSP catalog evidence will be reconciled into one report.":hasMaster?"Accepted. Master Sonic DNA analysis is processing.":"Accepted. DSP catalog analysis is processing.";
    if(reportAccessToken){
      revealAccessTokenButton.disabled=false;
      copyAccessTokenButton.disabled=false;
      tokenSaveMessage.textContent="Private key issued. Reveal or copy it now, or paste it into the access-key field to unlock the full report. It cannot be recovered after this page is closed or reloaded.";
    }else{
      revealAccessTokenButton.disabled=true;
      copyAccessTokenButton.disabled=true;
      tokenSaveMessage.textContent="The server did not return an access key. Contact support before leaving this page.";
    }
    submit.querySelector("span").textContent="Audit processing";pollAudit(payload.jobId,reportAccessToken);
  }catch(e){actionMessage.textContent=e instanceof Error?e.message:"Audit intake failed.";submit.disabled=false;updateSubmit();}
}
function renderAccessToken(){
  accessTokenDisplay.textContent=reportAccessToken
    ? tokenRevealed?reportAccessToken:"•".repeat(Math.min(reportAccessToken.length,64))
    : "No key issued";
  revealAccessTokenButton.textContent=tokenRevealed?"Hide":"Reveal";
}
async function copyAccessToken(){
  if(!reportAccessToken){tokenSaveMessage.textContent="No private key is available to copy.";return;}
  try{
    await navigator.clipboard.writeText(reportAccessToken);
    tokenSaveMessage.textContent="Private audit key copied. Keep it secure.";
  }catch{
    tokenSaveMessage.textContent="Clipboard access was unavailable. Reveal the key and copy it manually.";
  }
}
function revealAccessToken(){
  if(!reportAccessToken)return;
  tokenRevealed=!tokenRevealed;
  renderAccessToken();
}
async function unlockFullReport(){
  const pastedKey=fullReportAccessKey.value;
  const accessToken=selectReportAccessKey(pastedKey,reportAccessToken);
  if(!accessToken){tokenSaveMessage.textContent="Paste this audit's private key before unlocking.";return;}
  const normalizedKey=normalizeReportAccessKey(accessToken);
  if(!/^[0-9a-f]{64}$/.test(normalizedKey)){tokenSaveMessage.textContent="This entry is not the issued 64-character private key. Use Copy key or reveal and paste the exact key for this audit.";return;}
  if(!currentAuditPayload?.jobId||(unlockAuditId&&unlockAuditId.textContent!==currentAuditPayload.jobId)){tokenSaveMessage.textContent="The displayed audit ID does not match the current submission.";return;}
  await downloadReport("full",normalizedKey);
}
async function downloadReport(tier,accessToken=reportAccessToken){
  if(!accessToken){reportDownloadMessage.textContent="This audit's private access token is unavailable. Submit a new audit to receive a fresh token.";return;}
  reportDownloadMessage.textContent="Retrieving "+tier+" PDF…";
  try{
    const response=await fetch("/v1/audits/"+encodeURIComponent(currentAuditPayload.jobId)+"/reports/"+tier,{headers:{"x-reson8-report-token":accessToken}});
    if(response.status===404&&tier==="full"){reportDownloadMessage.textContent="Invalid key or report not found for this audit";return;}
    const blob=await readPdfResponse(response);
    const name=(currentAuditPayload?.displayName||currentAuditPayload?.jobName||"audit").replace(/[^A-Za-z0-9._-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,80)||"audit";
    triggerPdfDownload(blob,"reson8-"+name+"-"+tier+".pdf");
    reportDownloadMessage.textContent=tier+" PDF downloaded successfully.";
  }catch(error){reportDownloadMessage.textContent=error instanceof Error?error.message:"Report retrieval failed.";}
}
input.addEventListener("change",()=>input.files?.[0]&&inspect(input.files[0]));removeFile.addEventListener("click",clearFile);detectCatalog.addEventListener("click",previewCatalog);catalogUrl.addEventListener("input",()=>{
  catalogReady=false;setCheck(catalogCheck,"","—");
  const urls=getCatalogUrls();
  const complete=urls.length>0&&urls.every(value=>/^https:\/\/\S+$/i.test(value.trim())||/^\[[^\]]+\]\(https:\/\/[^)\s]+\)$/i.test(value.trim())||/^<https:\/\/[^<>]+>$/i.test(value.trim()));
  if(complete)previewCatalog();else updateSubmit();
});catalogUrl.addEventListener("blur",previewCatalog);submit.addEventListener("click",submitAudit);
addReviewDecision.addEventListener("click",addListeningDecision);reviewLaneFilter.addEventListener("change",renderListeningDecisions);reviewZoom.addEventListener("change",drawReviewWaveform);reviewOverallNotes.addEventListener("input",updateListeningReviewControls);document.getElementById("contributeListeningLearning")?.addEventListener("change",updateListeningReviewControls);document.querySelector("#reviewBackLarge").addEventListener("click",()=>seekReview(reviewPlayer.currentTime-30));document.querySelector("#reviewBack").addEventListener("click",()=>seekReview(reviewPlayer.currentTime-5));document.querySelector("#reviewForward").addEventListener("click",()=>seekReview(reviewPlayer.currentTime+5));document.querySelector("#reviewForwardLarge").addEventListener("click",()=>seekReview(reviewPlayer.currentTime+30));document.querySelector("#reviewPreviousMarker").addEventListener("click",()=>jumpReviewMarker(-1));document.querySelector("#reviewNextMarker").addEventListener("click",()=>jumpReviewMarker(1));document.querySelector("#setRangeStart").addEventListener("click",()=>reviewRangeStart.value=reviewPlayer.currentTime.toFixed(2));document.querySelector("#setRangeEnd").addEventListener("click",()=>reviewRangeEnd.value=reviewPlayer.currentTime.toFixed(2));document.querySelector("#reviewClearRange").addEventListener("click",()=>{reviewRangeStart.value="";reviewRangeEnd.value="";});document.querySelector("#reviewPlaybackRate").addEventListener("change",e=>reviewPlayer.playbackRate=Number(e.target.value)||1);document.querySelector("#reviewLoopToggle").addEventListener("click",e=>{reviewLoopEnabled=!reviewLoopEnabled;e.currentTarget.textContent="Loop A–B: "+(reviewLoopEnabled?"on":"off");e.currentTarget.setAttribute("aria-pressed",String(reviewLoopEnabled));});reviewUndo.addEventListener("click",()=>restoreReviewSnapshot(reviewUndoStack,reviewRedoStack));reviewRedo.addEventListener("click",()=>restoreReviewSnapshot(reviewRedoStack,reviewUndoStack));document.querySelector(".review-controls-disclosure")?.addEventListener("toggle",event=>{if(event.currentTarget.open)requestAnimationFrame(drawReviewWaveform);});let reviewDragStart=null;listeningWaveform.addEventListener("pointerdown",event=>{const rect=listeningWaveform.getBoundingClientRect();if(rect.width>0){reviewDragStart=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width));listeningWaveform.setPointerCapture?.(event.pointerId);}});listeningWaveform.addEventListener("pointerup",event=>{if(reviewDragStart===null)return;const rect=listeningWaveform.getBoundingClientRect(),duration=waveformDuration||reviewPlayer.duration,zoom=Number(reviewZoom.value)||1;if(!Number.isFinite(duration)||duration<=0||rect.width<=0){reviewDragStart=null;return;}const endRatio=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width)),viewDuration=duration/zoom,viewStart=Math.max(0,Math.min(Math.max(0,duration-viewDuration),reviewPlayer.currentTime-viewDuration/2)),a=viewStart+reviewDragStart*viewDuration,b=viewStart+endRatio*viewDuration;reviewDragStart=null;if(Math.abs(b-a)>Math.max(.15,viewDuration*.008)){reviewRangeStart.value=Math.min(a,b).toFixed(2);reviewRangeEnd.value=Math.max(a,b).toFixed(2);seekReview(Math.min(a,b));}else seekReview(a);});listeningWaveform.addEventListener("pointercancel",()=>{reviewDragStart=null;});reviewPlayer.addEventListener("timeupdate",()=>{if(reviewLoopEnabled){const start=Number(reviewRangeStart.value),end=Number(reviewRangeEnd.value);if(reviewRangeStart.value!==""&&reviewRangeEnd.value!==""&&end>start&&reviewPlayer.currentTime>=end)seekReview(start,true);}drawReviewWaveform();});reviewPlayer.addEventListener("loadedmetadata",drawReviewWaveform);window.addEventListener("resize",drawReviewWaveform);saveListeningReviewButton.addEventListener("click",saveListeningReview);useCurrentTime.addEventListener("click",()=>{if(Number.isFinite(reviewPlayer.currentTime))reviewTime.value=reviewPlayer.currentTime.toFixed(2);});
sampleReportButton.addEventListener("click",()=>downloadReport("sample"));
entrustToChiefOfStaffButton?.addEventListener("click",entrustAuditToChiefOfStaff);
revealAccessTokenButton.addEventListener("click",revealAccessToken);
copyAccessTokenButton.addEventListener("click",copyAccessToken);
unlockFullReportButton.addEventListener("click",unlockFullReport);
["dragenter","dragover"].forEach(type=>dropzone.addEventListener(type,e=>{e.preventDefault();dropzone.classList.add("dragover");}));
["dragleave","drop"].forEach(type=>dropzone.addEventListener(type,e=>{e.preventDefault();dropzone.classList.remove("dragover");}));
dropzone.addEventListener("drop",e=>{const f=e.dataTransfer?.files?.[0];if(f)inspect(f);});
initIntakeAccountControls();
renderEvidenceChain(null,0);
updateSubmit();
