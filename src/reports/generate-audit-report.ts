import { PDFDocument, rgb, type PDFFont, type PDFPage } from "@cantoo/pdf-lib";
import type { ArAssessment } from "../providers/groq/client.js";
import type { MarketObservation } from "../intelligence/predictive-trend-engine.js";
import { loadReportFonts } from "./fonts.js";
import { hasReportableKeyCandidates, isReliableKey, isReliableTempo, hasMultipleTuningWindows, sanitizeAssessmentForEvidence } from "./evidence-guardrails.js";
import { buildStrengthRiskChartRows, chartPanelHeight, chartPanelLayoutErrors, countEvidenceLayers, drawChartPanel, type ChartPanelInput, type ChartRow } from "./charts.js";
import { hasSubmittedMasterAudio } from "../audio/master-audio-evidence.js";
import type { RealMasterAuditContract } from "../audio/real-master-contract.js";
import type { MarketPlacementPlan } from "../strategy/market-placement.js";
import type { TonalResolution } from "../audio/tonal-resolution.js";
import type { VocalArrangementAnalysis } from "../audio/vocal-arrangement-analysis.js";
import { sanitizePublicReportLine, sanitizePublicReportText } from "./v2/public-language.js";
import { buildReconciledArIntelligence, hasExecutableCampaignBrief } from "./v2/reconciled-ar-intelligence.js";
import { adaptReportV2 } from "./v2/adapters.js";
import { buildStrengthRiskSummary, buildSwotSmartLines, buildSwotSmartSections } from "./v2/render.js";

export function strengthRiskChartDisclosure():string{
 return "Counts evidence-backed inferences across Strengths, Weaknesses, Opportunities and Threats. Proposed opportunities and generic fallback statements are not counted; the category counts are not a severity score or target number.";
}
export type AuditReportTier = "sample" | "full";
export interface AuditReportInput { auditId:string; generatedAt:string; evidence:Record<string,unknown>; sonicDna:Record<string,unknown>|null; marketObservations?: readonly MarketObservation[]; assessment:ArAssessment; executionMode?:"master"|"combined"|"dsp_link"; realMasterContract?:RealMasterAuditContract; marketPlacement?:MarketPlacementPlan; tonalResolution?:TonalResolution|null; vocalAndSectionPageData?:VocalArrangementAnalysis|null; }
export interface ReportRect { x:number;y:number;width:number;height:number;id:string; }
export interface ReportPagePlan { title:string;text:string[]; }
const W=595.28,H=841.89,M=48,TOP=735,BOTTOM=76,AVAILABLE=TOP-BOTTOM;
const C={navy:rgb(11/255,27/255,58/255),blue:rgb(47/255,107/255,1),violet:rgb(124/255,77/255,1),teal:rgb(31/255,209/255,178/255),coral:rgb(1,107/255,94/255),paper:rgb(247/255,245/255,240/255),ink:rgb(22/255,29/255,43/255),muted:rgb(91/255,101/255,119/255),line:rgb(220/255,222/255,226/255),white:rgb(1,1,1)};
export function normalizeReportText(value: string): string {
 return value.normalize("NFKC")
  .replace(/[\u2018\u2019\u201A\u201B]/g,"'")
  .replace(/[\u201C\u201D\u201E\u201F]/g,'"')
  .replace(/[\u2010-\u2015\u2212]/g,"-")
  .replace(/[\u00A0\u202F]/g," ")
  .replace(/[\u2026]/g,"...")
  .replace(/[\u2022\u25CF]/g,"-")
  .replace(/[\u00D7]/g,"x")
  .replace(/[\u266F]/g,"#")
  .replace(/[\u266D]/g,"b")
  .replace(/[\u2190-\u21FF]/g," ")
  .replace(/[\u2260]/g,"!=")
  .replace(/[\u2264]/g,"<=")
  .replace(/[\u2265]/g,">=")
  .replace(/[\u00A9]/g,"(c)")
  .replace(/[\u00AE]/g,"(R)")
  .replace(/[\u2122]/g,"TM")
  .replace(/[\uFFFD]/g,"")
  .replace(/[^\x20-\x7E\u00A0-\u00FF]/g,"");
}
function drawPublicText(page:PDFPage,value:string,options:Parameters<PDFPage["drawText"]>[1]):void {
 const safe=sanitizePublicReportText(value);
 if(safe)page.drawText(normalizeReportText(safe),options);
}
const text=(v:unknown):string=>v===null||v===undefined||v===""?"":Array.isArray(v)?v.map(text).filter(Boolean).join(", "):typeof v==="object"?"":typeof v==="number"&&Number.isFinite(v)?String(Number(v.toFixed(2))):normalizeReportText(String(v));
const isHttpsUrl=(value:unknown):boolean=>{
 if(typeof value!=="string")return false;
 try{const parsed=new URL(value);return parsed.protocol==="https:"&&Boolean(parsed.hostname);}
 catch{return false;}
};
const isValidVerificationDate=(value:unknown):boolean=>
 typeof value==="string"
 && /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value)
 && Number.isFinite(Date.parse(value));
const val=(v:unknown,fallback="Not supplied")=>text(v)||fallback;
const metric=(v:unknown,decimals:number,fallback="Not supplied")=>typeof v==="number"&&Number.isFinite(v)?v.toFixed(decimals):val(v,fallback);

export function catalogPopularityEvidenceLine(evidence: Record<string, unknown>): string {
 const raw = evidence.catalogPopularity;
 const score = typeof raw === "number" && Number.isFinite(raw) ? raw
  : typeof raw === "string" && raw.trim() && Number.isFinite(Number(raw)) ? Number(raw) : null;
 if (score === null) {
  return "Provider catalogue-popularity field: unavailable. No popularity, audience or demand estimate is inferred.";
 }
 const scale = text(evidence.catalogPopularityScale);
 const scaleLabel = scale === "0_1" ? "0–1 provider scale"
  : scale === "0_100" ? "0–100 provider scale" : "provider scale not specified";
 const fieldProvenance = evidence.fieldProvenance && typeof evidence.fieldProvenance === "object" && !Array.isArray(evidence.fieldProvenance)
  ? evidence.fieldProvenance as Record<string, unknown> : {};
 const rawProvider = text(evidence.platform) ?? text(evidence.catalogPopularitySource)
  ?? text(fieldProvenance.catalogPopularity) ?? "DSP provider";
 const provider = rawProvider.toLowerCase() === "tidal" ? "TIDAL"
  : rawProvider.toLowerCase() === "apple_music" ? "Apple Music"
  : rawProvider.toLowerCase() === "spotify" ? "Spotify"
  : rawProvider.replace(/[_-]+/g, " ").replace(/(^|[ _-])([a-z])/g, (_match, prefix, letter) => prefix + letter.toUpperCase());
 return provider + " catalogue-popularity field: " + score.toFixed(scale === "0_100" ? 1 : 3)
  + " (" + scaleLabel + "). Provider-specific catalogue metadata only; not streams, listeners, audience share, playlist reach, demand or campaign performance.";
}
const EXTERNAL_ID_LABELS:Record<string,string>={spotify:"Spotify",apple_music:"Apple Music",tidal:"TIDAL",deezer:"Deezer",youtube_music:"YouTube Music",audiomack:"Audiomack",audd:"AudD",musicbrainz:"MusicBrainz"};
function externalIdentifierValue(value:unknown):string[]{
 const scalar=(candidate:unknown):string|null=>{
  if(typeof candidate==="string"&&candidate.trim())return normalizeReportText(candidate.trim());
  if(typeof candidate==="number"&&Number.isFinite(candidate))return String(candidate);
  return null;
 };
 const direct=scalar(value);
 if(direct)return [direct];
 if(Array.isArray(value))return value.map(scalar).filter((entry):entry is string=>Boolean(entry));
 if(value&&typeof value==="object"){
  const record=value as Record<string,unknown>;
  for(const key of ["id","value","uri","url"]){
   const candidate=scalar(record[key]);
   if(candidate)return [candidate];
  }
 }
 return [];
}
function externalIdentifiers(value:unknown):string{
 if(!value||typeof value!=="object"||Array.isArray(value))return "";
 return Object.entries(value as Record<string,unknown>).flatMap(([provider,raw])=>{
  const identifiers=externalIdentifierValue(raw);
  if(!identifiers.length)return [];
  const label=EXTERNAL_ID_LABELS[provider]??provider.replace(/[_-]+/g," ").replace(/\b\w/g,(letter)=>letter.toUpperCase());
  return [label+": "+identifiers.join(", ")];
 }).join("; ");
}
const chartValue=(v:unknown):string|number|null=>typeof v==="string"||typeof v==="number"&&Number.isFinite(v)?v:null;
function wrap(value:string,font:PDFFont,size:number,width:number):string[]{
 value=normalizeReportText(value);
 const out:string[]=[];let line="";
 for(const word of value.split(/\s+/).filter(Boolean)){
  if(font.widthOfTextAtSize(word,size)>width){
   if(line){out.push(line);line="";}
   let part="";for(const char of word){if(font.widthOfTextAtSize(part+char,size)>width&&part){out.push(part);part=char;}else part+=char;}
   line=part;continue;
  }
  const candidate=line?line+" "+word:word;
  if(font.widthOfTextAtSize(candidate,size)>width&&line){out.push(line);line=word;}else line=candidate;
 }
 if(line)out.push(line);return out;
}
export function checkLayout(rects:ReportRect[]):{ok:boolean;errors:string[]}{
 const errors:string[]=[];
 for(let i=0;i<rects.length;i++){const a=rects[i];if(a.x<0||a.y<0||a.x+a.width>W+.01||a.y+a.height>H+.01)errors.push("Out-of-page element: "+a.id);
  for(let j=i+1;j<rects.length;j++){const b=rects[j];if(a.x<b.x+b.width-.5&&a.x+a.width>b.x+.5&&a.y<b.y+b.height-.5&&a.y+a.height>b.y+.5)errors.push("Intersecting elements: "+a.id+" / "+b.id);}}
 return {ok:errors.length===0,errors};
}
export function checkPageDensity(rects:ReportRect[]):{ok:boolean;emptyRatio:number}{
 if(rects.length===0)return {ok:false,emptyRatio:1};
 const top=Math.max(...rects.map(r=>r.y+r.height)),bottom=Math.min(...rects.map(r=>r.y));
 const occupied=Math.max(0,Math.min(AVAILABLE,top-bottom));
 const ratio=Math.max(0,Math.min(1,1-occupied/AVAILABLE));
 return {ok:ratio<=.4,emptyRatio:ratio};
}
function header(page:PDFPage,title:string,n:number,f:{regular:PDFFont;bold:PDFFont},accent=C.blue,fixture=false){page.drawRectangle({x:0,y:H-7,width:W,height:7,color:accent});drawPublicText(page,"RESON8 / A&R INTELLIGENCE",{x:M,y:H-34,size:8,font:f.bold,color:C.navy});if(fixture)drawPublicText(page,"SYNTHETIC FIXTURE",{x:W-M-105,y:H-34,size:6.5,font:f.bold,color:C.coral});drawPublicText(page,title.toUpperCase(),{x:M,y:H-58,size:7,font:f.bold,color:accent});page.drawLine({start:{x:M,y:H-68},end:{x:W-M,y:H-68},color:C.line,thickness:.7});page.drawLine({start:{x:M,y:43},end:{x:W-M,y:43},color:C.line,thickness:.7});drawPublicText(page,"CONFIDENTIAL • EVIDENCE-LED ASSESSMENT",{x:M,y:28,size:6.5,font:f.regular,color:C.muted});drawPublicText(page,String(n).padStart(2,"0"),{x:W-M-18,y:27,size:8,font:f.bold,color:C.navy});}
function cover(pdf:PDFDocument,input:AuditReportInput,f:{regular:PDFFont;bold:PDFFont}){
 const p=pdf.addPage([W,H]);p.drawRectangle({x:0,y:0,width:W,height:H,color:C.paper});p.drawRectangle({x:0,y:H-14,width:W,height:14,color:C.navy});
 const coverRects:ReportRect[]=[];
 const add=(id:string,x:number,y:number,width:number,height:number)=>coverRects.push({x,y,width,height,id});
 drawPublicText(p,"RESON8",{x:M,y:H-82,size:17,font:f.bold,color:C.navy});add("cover-logo",M,H-85,90,20);
 drawPublicText(p,"A&R INTELLIGENCE",{x:M,y:H-103,size:8,font:f.bold,color:C.blue});add("cover-subtitle",M,H-106,140,10);
 drawPublicText(p,"TRACK AUDIT",{x:M,y:H-210,size:11,font:f.bold,color:C.violet});add("cover-kicker",M,H-213,100,13);
 drawPublicText(p,"Artist & release",{x:M,y:H-260,size:31,font:f.bold,color:C.navy});add("cover-title-line-1",M,H-264,230,34);
 drawPublicText(p,"decision brief",{x:M,y:H-299,size:31,font:f.bold,color:C.navy});add("cover-title-line-2",M,H-303,230,34);
 const artistLines=wrap(val(input.evidence.artist,"Artist not supplied"),f.bold,15,W-2*M);
 let artistY=H-360;for(let n=0;n<artistLines.length;n++){drawPublicText(p,artistLines[n],{x:M,y:artistY,size:15,font:f.bold,color:C.ink});add("cover-artist-"+n,M,artistY-3,W-2*M,18);artistY-=18;}
 const titleLines=wrap(val(input.evidence.title,"Track not supplied"),f.regular,12,W-2*M);
 let titleY=artistY-6;for(let n=0;n<titleLines.length;n++){drawPublicText(p,titleLines[n],{x:M,y:titleY,size:12,font:f.regular,color:C.muted});add("cover-track-"+n,M,titleY-3,W-2*M,15);titleY-=15;}
 if(titleY<365)console.warn("[report-layout] Cover identity text exceeds its preferred area.");
 p.drawRectangle({x:M,y:250,width:W-2*M,height:104,color:C.navy});
 drawPublicText(p,"ASSESSMENT VERDICT",{x:M+18,y:326,size:7,font:f.bold,color:C.teal});add("cover-verdict-label",M+18,323,130,9);
 drawPublicText(p,coverVerdictLabel(input).toUpperCase(),{x:M+18,y:292,size:15,font:f.bold,color:C.white});add("cover-verdict",M+18,289,180,22);
 drawPublicText(p,"EVIDENCE STATUS",{x:W-M-116,y:326,size:7,font:f.bold,color:C.teal});add("cover-evidence-status-label",W-M-116,323,105,9);
 drawPublicText(p,"Not a commercial guarantee",{x:W-M-116,y:292,size:7,font:f.bold,color:C.white});add("cover-evidence-status-value",W-M-116,289,105,12);
 const releaseDateValue=text(input.evidence.releaseDate);
 const releaseDateSource=metadataFieldSource(input.evidence,"releaseDate");
 const releaseDateStatus=metadataFieldStatus(input.evidence,"releaseDate");
 const releaseDateVerified=Boolean(releaseDateValue&&releaseDateSource!=="Field source: unavailable"&&!/conflict|unavailable|not supplied|synthetic/i.test(releaseDateStatus));
 const dateLines=wrap("Audit Date: "+input.generatedAt.slice(0,10)+" · Release Date: "+(releaseDateVerified?releaseDateValue:"Pending source review"),f.regular,8,W-2*M);
 let dateY=210;for(let n=0;n<dateLines.length;n++){drawPublicText(p,dateLines[n],{x:M,y:dateY,size:8,font:f.regular,color:C.muted});add("cover-date-version-"+n,M,dateY-2,W-2*M,11);dateY-=12;}
 const versionLines=wrap("Report version "+input.assessment.assessmentVersion,f.regular,7,W-2*M);
 let versionY=dateY-2;for(let n=0;n<versionLines.length;n++){drawPublicText(p,versionLines[n],{x:M,y:versionY,size:7,font:f.regular,color:C.muted});add("cover-version-"+n,M,versionY-2,W-2*M,10);versionY-=11;}
 const auditLines=wrap("Audit "+input.auditId,f.regular,7,W-2*M);
 let auditY=versionY-2;for(let n=0;n<auditLines.length;n++){drawPublicText(p,auditLines[n],{x:M,y:auditY,size:7,font:f.regular,color:C.muted});add("cover-audit-id-"+n,M,auditY-2,W-2*M,10);auditY-=11;}
 if(input.evidence.fixture===true){drawPublicText(p,"FIXTURE — NOT A REAL ANALYSIS",{x:M,y:70,size:8,font:f.bold,color:C.coral});add("cover-fixture-label",M,67,230,10);}
 drawPublicText(p,"PRIVATE & CONFIDENTIAL",{x:M,y:54,size:7,font:f.bold,color:C.navy});add("cover-confidentiality",M,51,200,9);
 const coverCheck=checkLayout(coverRects);if(!coverCheck.ok)console.warn("[report-layout] Cover layout warnings:",coverCheck.errors);
}
interface Section{title:string;accent:"blue"|"violet"|"teal"|"coral";body:string[];}
function verdictLabel(v:string):string{const m:Record<string,string>={high:"Ready to pitch",moderate:"Develop",low:"Needs work",undetermined:"PROPOSED A&R THESIS"};return m[v.toLowerCase()]??"PROPOSED A&R THESIS";}
export interface ArNotesDecisionContext { heading:string; verdict:string; summary:string; prompts:string[]; }
export function paginateArNotesSummary(lines:string[]):string[][] {
 const chunks:string[][]=[];let offset=0;
 while(lines.length-offset>16){
  const count=Math.min(42,lines.length-offset-16);
  chunks.push(lines.slice(offset,offset+count));
  offset+=count;
 }
 chunks.push(lines.slice(offset));
 return chunks;
}
export function buildArNotesDecisionContext(input:AuditReportInput):ArNotesDecisionContext {
 const safeAssessment=sanitizeAssessmentForEvidence(input.assessment,input.sonicDna,input.evidence,input.tonalResolution as unknown as Record<string,unknown>);
 const openItems=[...(Array.isArray(safeAssessment.evidenceGaps)?safeAssessment.evidenceGaps:[]),...(Array.isArray(safeAssessment.risks)?safeAssessment.risks:[])]
  .filter((item):item is string=>typeof item==="string"&&item.trim().length>0)
  .map(professionalEvidenceLanguage)
  .filter((item)=>item.trim().length>0)
  .filter((item,index,items)=>items.indexOf(item)===index)
  .slice(0,1)
  .map((item)=>item.length>105?item.slice(0,102)+"...":item);
 const fullSummary=professionalEvidenceLanguage(val(safeAssessment.executiveSummary,"No track-specific executive summary was returned. Use the evidence ledger and action plan below; do not infer creative or commercial outcomes."));
 const safeSummary=fullSummary.length>180?fullSummary.slice(0,177)+"...":fullSummary;
 const reconciliation=reportRecord(input.evidence.reconciliation);
 const identityConflictFields=reportArray(reconciliation.conflicts).map(reportRecord)
  .map(item=>String(item.field??"").trim()).filter(Boolean).slice(0,4);
 const identityAction=identityConflictFields.length
  ?"Resolve the recording identity conflicts in "+identityConflictFields.join(", ")+" against the distributor/DSP record and embedded master metadata before external pitching."
  :"";
 const nextAction=val((safeAssessment as unknown as Record<string,unknown>).nextAction,
  val(reportRecord(safeAssessment.releaseStrategy).recommendation,identityAction||"Request artist-approved objectives and positioning, complete source-backed identity and rights checks, and record a human listening review before external activation."));
 return {
  heading:"DECISION CONTEXT",
  verdict:coverVerdictLabel(input).toUpperCase(),
  summary:[
   ...(typeof safeAssessment.confidence==="number"&&safeAssessment.confidence<=0?["The supplied evidence is insufficient; track-specific conclusions are withheld."]:[]),
   "Decision basis: "+safeSummary,
   "Open diligence: "+(openItems.join(" ")||"Confirm any remaining identity, rights, credits and delivery gates before external use; retain a dated decision record."),
   "Next action: "+nextAction,
  ].join(" "),
  prompts:[
   "What evidence would change the current decision?",
   "Which identity, rights or source gaps remain unresolved?",
   "What should be checked before any external pitch?",
  ],
 };
}
export function buildArNotesDecisionContextFull(input:AuditReportInput):ArNotesDecisionContext {
 const safeAssessment=sanitizeAssessmentForEvidence(input.assessment,input.sonicDna,input.evidence,input.tonalResolution as unknown as Record<string,unknown>);
 const internalStatusNotice=/(?:vocal analysis.{0,80}(?:temporarily disabled|not performed|unavailable|disabled|not run)|vocal presence(?:\s*\/\s*absence)? is unknown|no vocal conclusion is available|learned audio model.{0,40}disabled|detection model.{0,40}disabled)/i;
 // The A&R Notes panel is a concise decision brief, not a second copy of the
 // complete assessment. Keep its text bounded so unusually verbose provider output
 // cannot make the PDF renderer fail; the complete evidence remains in the report's
 // dedicated evidence, SWOT and action sections.
 const openItems=[...(Array.isArray(safeAssessment.evidenceGaps)?safeAssessment.evidenceGaps:[]),...(Array.isArray(safeAssessment.risks)?safeAssessment.risks:[]),...(Array.isArray(safeAssessment.limitations)?safeAssessment.limitations:[])]
  .filter((item):item is string=>typeof item==="string"&&item.trim().length>0)
  .filter(item=>!internalStatusNotice.test(item))
  .map(professionalEvidenceLanguage)
  .filter((item)=>item.trim().length>0)
  .filter((item,index,items)=>items.indexOf(item)===index);
 const boundedSentences=(value:string,max:number,fallback:string)=>{
  const sentences=value.match(/[^.!?]+[.!?]+/g)??[];
  let result="";
  for(const sentence of sentences){
   const next=(result?" ":"")+sentence.trim();
   if(result.length+next.length>max)break;
   result+=next;
  }
  return result||fallback;
 };
 const selectedOpenItems=openItems.slice(0,2).map(item=>boundedSentences(item,140,"Confirm the remaining identity, rights and delivery evidence gaps and record the owner and next decision."));
 const openDiligence=selectedOpenItems.join(" ")+(openItems.length>selectedOpenItems.length?" "+(openItems.length-selectedOpenItems.length)+" additional diligence item(s) are detailed in the evidence and action sections.":"");
 const rawSummary=professionalEvidenceLanguage(val(safeAssessment.executiveSummary,"No track-specific executive summary was returned. Use the evidence ledger and action plan below; do not infer creative or commercial outcomes."));
 const fullSummary=boundedSentences(rawSummary,480,"No track-specific executive summary was returned. Use the evidence ledger and action plan below; do not infer creative or commercial outcomes.");
 const nextAction=val((safeAssessment as unknown as Record<string,unknown>).nextAction, val(reportRecord(safeAssessment.releaseStrategy).recommendation,"Request artist-approved objectives, complete source-backed identity and rights checks, and record a human listening review before external activation."));
 const sampleContext=buildArNotesDecisionContext(input);
 const summary=rawSummary.length>480
  ?sampleContext.summary.split("...").join("")+(selectedOpenItems[1]?" Additional diligence: "+selectedOpenItems[1]:"")+(openItems.length>2?" "+(openItems.length-2)+" further diligence item(s) are detailed in the evidence and action sections.":"")
  :["Decision basis: "+fullSummary,"Open diligence: "+(openDiligence||"No additional diligence items were recorded."),"Next action: "+nextAction].join(" ");
 return {
  heading:"DECISION CONTEXT",
  verdict:coverVerdictLabel(input).toUpperCase(),
  summary:(typeof safeAssessment.confidence==="number"&&safeAssessment.confidence<=0?"The supplied evidence is insufficient; track-specific conclusions are withheld. ":"")+summary,
  prompts:[
   "What evidence would change the current decision?",
   "Which identity, rights or source gaps remain unresolved?",
   "What should be checked before any external pitch?",
  ],
 };
}

export function coverVerdictLabel(input:AuditReportInput):string {
 const safeAssessment=sanitizeAssessmentForEvidence(input.assessment,input.sonicDna,input.evidence,input.tonalResolution as unknown as Record<string,unknown>);
 return verdictLabel(val(safeAssessment.commercialRead?.marketability,"undetermined"));
}
function verdictRule(v:string):string{const m:Record<string,string>={high:"Ready to pitch requires documented commercial-performance evidence, a defined reporting period and a supportable release proposition.",moderate:"Develop applies when evidence supports a credible direction but important execution or positioning work remains.",low:"Needs work applies when supplied evidence identifies material gaps that should be addressed before pitching.",undetermined:"A proposed A&R/commercial thesis is provided from available audio and source-matched metadata; no historical performance, demand or partner interest is inferred."};return m[v.toLowerCase()]??m.undetermined;}
function hasPostReleaseSourceContext(input:AuditReportInput):boolean{
 const combination=String(input.evidence.sourceCombination??"").toLowerCase();
 return input.executionMode==="combined"||input.executionMode==="dsp_link"||combination==="master_and_dsp"||combination==="dsp_only";
}
function hasMeaningfulContextValue(value:unknown):boolean{
 if(typeof value==="string")return value.trim().length>=8;
 if(Array.isArray(value))return value.some(hasMeaningfulContextValue);
 if(value&&typeof value==="object")return Object.entries(value as Record<string,unknown>)
  .some(([key,item])=>!/(?:status|source|confidence|provenance|retrievedAt|updatedAt)/i.test(key)&&hasMeaningfulContextValue(item));
 return value!==null&&value!==undefined&&typeof value==="number"&&Number.isFinite(value);
}
function hasArtistDevelopmentEvidence(evidence:Record<string,unknown>):boolean{
 const contextKeys=["artistMarketContext","artistDevelopmentContext","campaignBrief","currentCampaignBrief","artistGoals","repertoire","creativePriorities","careerStage","teamContext"];
 return contextKeys.some(key=>hasMeaningfulContextValue(evidence[key]));
}
function hasCurrentCampaignBrief(evidence:Record<string,unknown>):boolean{
 const context=evidence.artistDevelopmentContext&&typeof evidence.artistDevelopmentContext==="object"&&!Array.isArray(evidence.artistDevelopmentContext)?evidence.artistDevelopmentContext as Record<string,unknown>:{};
 const brief=evidence.currentCampaignBrief??evidence.campaignBrief??context.currentCampaignBrief??context.campaignBrief;
 if(!brief||typeof brief!=="object"||Array.isArray(brief))return false;
 const fields=Object.fromEntries(Object.entries(brief as Record<string,unknown>)
  .filter(([key,value])=>!/(?:status|source|confidence|provenance|retrievedAt|updatedAt)/i.test(key)&&hasMeaningfulContextValue(value)));
 const keys=Object.keys(fields).map(key=>key.toLowerCase());
 const hasObjective=keys.some(key=>/(?:objective|goal|outcome|purpose)/i.test(key));
 const hasAudience=keys.some(key=>/(?:audience|territory|market|demographic)/i.test(key));
 const hasExecutionResource=keys.some(key=>/(?:asset|resource|budget|channel|platform|owner|timeline|schedule)/i.test(key));
 return hasObjective&&hasAudience&&hasExecutionResource;
}
function isUnsupportedInstrumentPrescription(value:unknown):boolean{
 return typeof value==="string"&&/\b(?:add|introduce|layer|boost|enhance|bring in|use)\b.{0,90}\b(?:synth(?:esizer)?s?|pads?|cymbals?|drums?|guitars?|bass(?:es)?|pianos?|strings?|brass|woodwinds?)\b/i.test(value);
}
function isLyricRecommendation(value:unknown):boolean{return typeof value==="string"&&/\blyric(?:s|[- ]video|[- ]based)?\b/i.test(value);}
function industryPractice(v:string):string{return "General industry guidance — "+v.replace(/^(?:INDUSTRY PRACTICE\s*[—:-]\s*)+/i,"").trim();}

function drawSpotifyMark(page:PDFPage,x:number,y:number,size:number):void {
 const green=rgb(30/255,215/255,96/255),black=rgb(0,0,0),scale=size/24;
 page.drawCircle({x:x+size/2,y:y+size/2,size:size/2,color:green});
 for(const path of [
  "M 3 7 C 8 4.8 16 5.4 21 8.5",
  "M 4 12 C 8.5 10 15 10.7 19.5 13.4",
  "M 5.5 17 C 9 15.6 13.5 16.2 17.5 18.3",
 ]) page.drawSvgPath(path,{x:x+size*0.08,y:y+size*0.08,scale,borderColor:black,borderWidth:Math.max(0.8,size/12)});
}

function normalizeRmsEnvelopeWording(value:string):string {
 return value
  .replaceAll("RMS-envelope spread (internal proxy; not mastering RMS-envelope spread (internal proxy; not mastering dynamic range))","RMS-envelope spread (internal proxy; not a mastering dynamic-range measure)")
  .replaceAll("RMS-envelope spread (internal proxy; not mastering dynamic range)","RMS-envelope spread (internal proxy; not a mastering dynamic-range measure)");
}
export function reportableAssessmentItems(items:string[]):string[] {
 return items.map(professionalEvidenceLanguage).map((item)=>item.trim()).filter(Boolean);
}
export function reconciledAssessmentItems(items:string[]):string[] {
 return reportableAssessmentItems(items.map(item=>String(item??"").trim()).filter(item=>
  item&&!/^(?:not supplied|not provided|not available)(?: in the assessment)?\.?$/i.test(item)
 ));
}
function professionalEvidenceLanguage(value:string):string {
 value=normalizeRmsEnvelopeWording(value);
 return value
  .replace(/acousticFeatureProfile\.predictions\.mood/gi,"provisional uploaded-master mood analysis")
  .replace(/acousticFeatureProfile\.predictions\.energy/gi,"provisional uploaded-master energy analysis")
  .replace(/\bVALIDATED_MODEL_NOT_CONFIGURED\b/gi,"a validated mood model is not configured")
  .replace(/\bCALIBRATED_ENERGY_MODEL_NOT_CONFIGURED\b/gi,"a validated energy model is not available")
  .replace(/\bCALIBRATED_CLASSIFIER_NOT_CONFIGURED\b/gi,"a validated song-key model is not available")
  .replace(/\bTEMPO_BELOW_REPORTING_THRESHOLD\b/gi,"tempo candidate below the reporting threshold")
  .replace(/\bMEASUREMENT_UNAVAILABLE\b/gi,"measurement not available")
  .replace(/\bPROVIDER_NOT_CONFIGURED\b/gi,"provider lookup not configured")
  .replace(/\bNO_UNAMBIGUOUS_RECORD_ID\b/gi,"no unambiguous provider record was returned")
  .replace(/\bPROVIDER_LOOKUP_UNAVAILABLE\b/gi,"provider lookup unavailable")
  .replace(/Vocal analysis:\s*Not performed[^.]*\./gi,"")
  .replace(/vocal presence\/absence is unknown[^.]*\./gi,"")
  .replace(/(?:learned audio(?:-genre)?|audio-only genre|vocal|detection|classification) model(?: status)?[^.]*\b(?:disabled|not configured|unavailable)\b[^.]*\.?/gi,"")
  .replace(/(?:model|detector) status:\s*(?:disabled|not configured|unavailable)[^.]*\.?/gi,"")
  .replace(/\bmodel:\s*disabled\b[^.]*\.?/gi,"")
  .replace(/audio-only genre classification[^.]*\bdisabled\b[^.]*\.?/gi,"")
  .replace(/\b(?:insufficient_evidence|signal_diagnostics_only|not_analyzed)\b/gi,"")
  .replace(/autocorrelation_voiced_periodicity/gi,"")
  .replace(/(?:vocal analysis|learned audio model) (?:is|was) temporarily disabled[^.]*\./gi,"")
  .replace(/vocal analysis (?:was|is) not performed[^.]*\./gi,"")
  .replace(/key and mode confidence was below threshold[^.]*\.?/gi,"")
  .replace(/tempo candidate prominence is too weak[^.]*\.?/gi,"")
  .replace(/high_frequency_transient_autocorrelation|fft_harmonic_chroma_ensemble/gi,"")
  .replace(/periodic energy is not proof of human vocals[^.]*\.?/gi,"")
  .replace(/singing, speech, vocal presence\/absence and vocal arrangement remain undetermined[^.]*\.?/gi,"")
  .replace(/\bOBSERVED\b/g,"Measured from the uploaded master")
  .replace(/\bRECOGNIZED\b/g,"Returned by an external source")
  .replace(/\bRECONCILED\b/g,"Matched across independent sources")
  .replace(/\bINFERRED\b/g,"Analytical hypothesis")
  .replace(/\bINDUSTRY PRACTICE\b/g,"General industry guidance")
  .replace(/\bcalibrated\b/gi,"")
  .replace(/No validated model prediction is available\.?/gi,"")
  .replace(/\bconfidence\b/gi,"reliability")
  .replace(/derived arithmetic relationships[^.]*\.?/gi,"")
  .replace(/independently validated beat interpretations[^.]*\.?/gi,"")
   .replace(/\bGoertzel\b/gi,"")
   .replace(/\bFFT\b/gi,"frequency-domain analysis")
  .replace(/\bnot independently verified\b/gi,"source match still required")
  .replace(/\bindependently verified\b/gi,"source-matched")
  .replace(/\breferences to verify\b/gi,"references to review")
  .replace(/\bunverified\b/gi,"pending")
  .replace(/\bverified\b/gi,"source-backed")
  .replace(/\bverification\b/gi,"review")
  .replace(/\breconciled\b/gi,"matched")
  .replace(/\breconciliation\b/gi,"source review")
  .replace(/\bcross-checked\b/gi,"matched")
  // Final public-copy guard for arbitrary model-supplied prose.
  .replace(/\bunverified\b/gi,"pending source review")
  .replace(/\bverified\b/gi,"supported by the supplied source")
  .replace(/\bnot reconciled\b/gi,"not yet matched across sources")
  .replace(/\breconciled\b/gi,"matched across sources")
  .replace(/\breconciliation\b/gi,"source matching")
  .replace(/\bcross-checked\b/gi,"matched against another source")
  .replace(/\bverification\b/gi,"source review");
}
function executiveDiagnosticMessage(code:string,message:string,metricName?:string):string {
 const known:Record<string,string>={
  VALIDATED_MODEL_NOT_CONFIGURED:"A validated mood model is not configured; provisional signal-derived mood tags are shown separately where available.",
  CALIBRATED_ENERGY_MODEL_NOT_CONFIGURED:"No validated energy estimate is available; provisional listening directions are shown separately where available.",
  CALIBRATED_CLASSIFIER_NOT_CONFIGURED:"No validated song-key result is available; possible keys are shown as provisional where supported.",
  TEMPO_BELOW_REPORTING_THRESHOLD:"A tempo candidate was returned but did not meet the reporting threshold; it remains provisional.",
  MEASUREMENT_UNAVAILABLE:"The analysis stage did not provide a reportable measurement for this field.",
  PROVIDER_NOT_CONFIGURED:"This catalogue provider is not configured for lookup.",
  NO_UNAMBIGUOUS_RECORD_ID:"The provider did not return one unambiguous catalogue record.",
  PROVIDER_LOOKUP_UNAVAILABLE:"The catalogue lookup did not return a usable provider record.",
  PROVIDER_RETRIEVAL_TIMESTAMP_MISSING:"The provider result did not include a retrieval timestamp, so it was not used as a source-backed record.",
 };
 if(metricName==="tempo_bpm"&&code==="MEASUREMENT_UNAVAILABLE")return "No tempo value passed the reliability threshold. Any provisional candidate is reported separately in the Sonic DNA analysis.";
 const safe=known[code]??message
  .replace(/acousticFeatureProfile\.predictions\.mood/gi,"the uploaded-master provisional mood analysis")
  .replace(/acousticFeatureProfile\.predictions\.energy/gi,"the uploaded-master provisional energy analysis")
  .replace(/CALIBRATED_ENERGY_MODEL_NOT_CONFIGURED|VALIDATED_MODEL_NOT_CONFIGURED|CALIBRATED_CLASSIFIER_NOT_CONFIGURED|MEASUREMENT_UNAVAILABLE|PROVIDER_NOT_CONFIGURED|NO_UNAMBIGUOUS_RECORD_ID|PROVIDER_LOOKUP_UNAVAILABLE|PROVIDER_RETRIEVAL_TIMESTAMP_MISSING/g,"analysis limitation");
 return professionalEvidenceLanguage(safe).replace(/\s+/g," ").trim();
}
function safeSourceFileLabel(sourceAudioPath:string):string {
 const basename=sourceAudioPath.split(/[\/]/).filter(Boolean).pop()??"";
 const safe=normalizeReportText(basename.replace(/[\u0000-\u001F\u007F]/g,"").trim()).slice(0,100);
 return safe||"Uploaded audio master";
}
function executiveMethodLabel(method:string):string {
 const labels:Record<string,string>={
  decoded_master_duration:"decoded audio duration",audio_decoder:"audio decoder metadata",
  high_frequency_transient_autocorrelation:"transient-based tempo estimator",transient_autocorrelation:"transient-based tempo estimator",
  audio_decoder_loudness:"audio loudness measurement",audio_decoder_loudness_range:"EBU loudness-range measurement",
  audio_decoder_true_peak:"true-peak measurement",pcm_rms:"PCM RMS signal measurement",
  pcm_rms_envelope_p95_p10:"RMS-envelope percentile measurement",fft_spectral_centroid:"spectral-centroid analysis",
  fft_spectral_bandwidth:"spectral-bandwidth analysis",fft_spectral_rolloff:"spectral-rolloff analysis",
  pcm_zero_crossing_rate:"zero-crossing-rate analysis",audio_feature_heuristics_v1:"signal-feature heuristic analysis"
 };
 return labels[method]??"signal-analysis method (technical identifier withheld)";
}
function executiveMetricLabel(name:string):string {
 const labels:Record<string,string>={tempo_bpm:"Confirmed tempo",integrated_loudness_lufs:"Integrated loudness",loudness_range_lu:"Loudness range",true_peak_dbfs:"True peak",rms_level_dbfs:"RMS signal level",rms_envelope_spread_db:"RMS-envelope spread (internal proxy)",spectral_centroid_hz:"Spectral centroid",spectral_bandwidth_hz:"Spectral bandwidth",spectral_rolloff_hz:"Spectral rolloff",zero_crossing_rate:"Zero-crossing rate"};
 return labels[name]??name.replace(/^acoustic_/,"").replace(/_median$/," median").replace(/_/g," ").replace(/\b\w/g,(letter)=>letter.toUpperCase());
}
export function metadataFieldStatus(e:Record<string,unknown>,field:string):string{
 const value=text(field==="genre"?(e.genre??e.genres):e[field]);
 if(!value)return "Unavailable — no source result";
 const sources=Array.isArray(e.sources)?e.sources:[];
 if(e.fixture===true||sources.includes("synthetic_audio_fixture"))return "Synthetic test value — not a real identity match";
 const reconciliation=e.reconciliation&&typeof e.reconciliation==="object"?e.reconciliation as Record<string,unknown>:{};
 const conflicts=Array.isArray(reconciliation.conflicts)?reconciliation.conflicts as Array<Record<string,unknown>>:[];
 if(conflicts.some((entry)=>entry.field===field))return "Conflicting source values";
 const reconciled=Array.isArray(reconciliation.reconciledFields)?reconciliation.reconciledFields:[];
 if(reconciled.includes(field))return "Matched across independent sources";
 const fieldStatuses=reconciliation.fieldStatus&&typeof reconciliation.fieldStatus==="object"
  ?reconciliation.fieldStatus as Record<string,unknown>:{};
 const fieldProvenance=e.fieldProvenance&&typeof e.fieldProvenance==="object"?e.fieldProvenance as Record<string,unknown>:{};
 const fieldSource=text(fieldProvenance[field])?.toLowerCase()??"";
 // The designated Apple Music release date is a valid canonical source even
 // when another DSP publishes a different date. Preserve the difference as
 // attributed platform context instead of downgrading the report to pending.
 if(field==="releaseDate"&&fieldStatuses.releaseDate==="single_source"&&fieldSource==="apple_music")
  return "Apple Music source — canonical release date; other DSP dates remain platform context";
 const catalogueRecords=[...(Array.isArray(e.catalogSources)?e.catalogSources:[]),...(Array.isArray(e.sources)?e.sources:[])]
  .filter((source):source is Record<string,unknown>=>Boolean(source)&&typeof source==="object"&&!Array.isArray(source));
 const hasAttributedCatalogueRecord=Boolean(fieldSource)&&catalogueRecords.some(source=>{
  const status=String(source.status??source.evidenceClass??"").toLowerCase();
  const provider=String(source.platform??source.provider??"").toLowerCase();
  const recognized=["recognized","matched","cross_checked"].includes(status);
  return recognized&&(fieldSource==="reconciled_tracks"||provider===fieldSource);
 });
 if(hasAttributedCatalogueRecord)return "Returned by an identification or catalog source";
 const providers=Array.isArray(e.sourceProviders)?e.sourceProviders:[];
 if(providers.length&&providers.every((provider)=>provider==="id3"))return "Read from embedded audio tags";
 if(providers.length||e.evidenceClass==="RECOGNIZED")return "Returned by an identification or catalog source";
 if(e.evidenceClass==="INFERRED")return "Analytical hypothesis — not confirmed by external records";
 const checked=Array.isArray(e.metadataSourcesChecked)?e.metadataSourcesChecked:[];
 if(checked.includes("synthetic_audio_fixture"))return "Synthetic test value — not a real identity match";
 if((field==="artist"||field==="title")&&checked.includes("filename"))return "Parsed from uploaded filename — source match still required";
 return "Available — source classification not confirmed";
}
export function metadataFieldSource(e:Record<string,unknown>,field:string):string{
 const provenance=e.fieldProvenance&&typeof e.fieldProvenance==="object"?e.fieldProvenance as Record<string,unknown>:{};
 const provider=provenance[field];
 const labels:Record<string,string>={spotify:"Spotify",musicbrainz:"MusicBrainz",tidal:"TIDAL",apple_music:"Apple Music",deezer:"Deezer",youtube_music:"YouTube Music",audiomack:"Audiomack",audd:"AudD recognition",id3:"Embedded audio tags",filename:"Uploaded filename",reconciled_tracks:"Catalogue records"};
 return typeof provider==="string"&&labels[provider]? "Field source: "+labels[provider] : "Field source: unavailable";
}
function windowConsensusSummary(value:unknown,_independent?:unknown):string|null {
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const record=value as Record<string,unknown>;
 const count=typeof record.windowCount==="number"&&Number.isInteger(record.windowCount)?record.windowCount:0;
 if(count<1)return null;
 const agreement=typeof record.observedAgreement==="number"&&Number.isFinite(record.observedAgreement)?record.observedAgreement:null;
 if(agreement===null||typeof record.winner!=="string"||!record.winner.trim())return "No consistent reading was available across the analyzed sections.";
 return agreement>=0.7
  ?"Readings are broadly consistent across the analyzed sections."
  :"Readings vary across the analyzed sections; no single result is confirmed.";
}

export function sonicDashboardRowsForReport(s:Record<string,unknown>|null,hasAudio:boolean,canonicalTonalResolution?:Record<string,unknown>|null):Array<{label:string;value:string|null}> {
 const harmonicSource=s?.harmonicFeatures&&typeof s.harmonicFeatures==="object"?s.harmonicFeatures as Record<string,unknown>:{};
 const tonalResolution=canonicalTonalResolution??(harmonicSource.tonalResolution&&typeof harmonicSource.tonalResolution==="object"?harmonicSource.tonalResolution as Record<string,unknown>:s?.tonalResolution&&typeof s.tonalResolution==="object"?s.tonalResolution as Record<string,unknown>:{});
 const humanKeyReview=tonalResolution.humanReview&&typeof tonalResolution.humanReview==="object"?tonalResolution.humanReview as Record<string,unknown>:{};
 const humanKeyReviewed=humanKeyReview.source==="operator_review"&&typeof humanKeyReview.tonic==="string"&&(humanKeyReview.mode==="major"||humanKeyReview.mode==="minor");
 const canonicalAudio=s?{...s,tonalResolution,harmonicFeatures:{...harmonicSource,tonalResolution},...(humanKeyReviewed?{key:humanKeyReview.tonic,mode:humanKeyReview.mode}:tonalResolution.status==="CONFIRMED"?{key:tonalResolution.tonic,mode:tonalResolution.mode}:{})}:s;
 const tempoReliable=hasAudio&&isReliableTempo(canonicalAudio as unknown as Parameters<typeof isReliableTempo>[0]);
 const keyReliable=hasAudio&&(humanKeyReviewed||isReliableKey(canonicalAudio as unknown as Parameters<typeof isReliableKey>[0]));
 const tuningOffsetReportable=hasAudio&&hasMultipleTuningWindows(s)&&typeof s?.keySegmentAgreement==="number"&&Number.isFinite(s.keySegmentAgreement)&&s.keySegmentAgreement<=0.2;
 const rhythm=s?.rhythmFeatures&&typeof s.rhythmFeatures==="object"?s.rhythmFeatures as Record<string,unknown>:{};
 const tempoVerdict=rhythm.tempoVerdict&&typeof rhythm.tempoVerdict==="object"?rhythm.tempoVerdict as Record<string,unknown>:{};
 const rawTempoCandidate=typeof tempoVerdict.primary_candidate_bpm==="number"&&Number.isFinite(tempoVerdict.primary_candidate_bpm)?tempoVerdict.primary_candidate_bpm:
  typeof s?.tempoCandidateBpm==="number"&&Number.isFinite(s.tempoCandidateBpm)?s.tempoCandidateBpm:null;
 const tempoCandidate=tempoVerdict.confirmation_status==="UNDETERMINED"?null:rawTempoCandidate;
 const tempoCandidateConfidence=typeof tempoVerdict.prominence_score==="number"&&Number.isFinite(tempoVerdict.prominence_score)?tempoVerdict.prominence_score:s?.tempoConfidence;
 const tempoCandidateReportable=hasAudio&&!tempoReliable&&tempoCandidate!==null&&typeof tempoCandidateConfidence==="number"&&Number.isFinite(tempoCandidateConfidence)&&tempoCandidateConfidence>0;
 const plausibleTempoRelationships=tempoCandidate===null?[]:[
  {label:"half-time",bpm:tempoCandidate/2},
  {label:"double-time",bpm:tempoCandidate*2},
 ].filter(candidate=>candidate.bpm>=40&&candidate.bpm<=220);
 const alternateTempo=typeof s?.alternateTempo==="number"&&Number.isFinite(s.alternateTempo)&&s.alternateTempo>=40&&s.alternateTempo<=240?s.alternateTempo:null;
 const primaryTempo=tempoReliable&&typeof tempoVerdict.primary_candidate_bpm==="number"&&Number.isFinite(tempoVerdict.primary_candidate_bpm)?Number(tempoVerdict.primary_candidate_bpm):typeof s?.bpm==="number"&&Number.isFinite(s.bpm)?s.bpm:null;
 const tempoRatio=primaryTempo!==null&&alternateTempo!==null?alternateTempo/primaryTempo:null;
 const alternateTempoRelation=tempoRatio!==null&&Math.abs(tempoRatio-0.5)<=0.03?"half-time":tempoRatio!==null&&Math.abs(tempoRatio-2)<=0.06?"double-time":"related pulse";
 const beatTimes=Array.isArray(rhythm.beatTimesSeconds)?rhythm.beatTimesSeconds:[];
 const harmonic=s?.harmonicFeatures&&typeof s.harmonicFeatures==="object"?s.harmonicFeatures as Record<string,unknown>:{};
 const tonalCandidates=Array.isArray(tonalResolution.candidates)?tonalResolution.candidates.filter((item):item is Record<string,unknown>=>Boolean(item&&typeof item==="object")):[];
 const legacyCandidates=Array.isArray(harmonic.topCandidates)?harmonic.topCandidates.filter((item):item is Record<string,unknown>=>Boolean(item&&typeof item==="object")):[];
 const keyCandidates=humanKeyReviewed
  ? [String(humanKeyReview.tonic)+" "+String(humanKeyReview.mode)+" (human-reviewed)",humanKeyReview.relativeMinor?"Relative minor: "+String(humanKeyReview.relativeMinor)+" minor":null].filter(Boolean).join("; ")
  : hasReportableKeyCandidates(canonicalAudio)?(tonalCandidates.length?tonalCandidates.slice(0,3).map(item=>[text(item.tonic),text(item.mode)].filter(Boolean).join(" ")):legacyCandidates.slice(0,3).map(item=>[text(item.key),text(item.mode)].filter(Boolean).join(" "))).join("; "):"";
 const tonalReasonCodes=Array.isArray(tonalResolution.reasonCodes)?tonalResolution.reasonCodes.filter((item):item is string=>typeof item==="string"):[];
 const tonalReasonText=tonalReasonCodes.map(code=>({
  RELATIVE_MAJOR_MINOR_AMBIGUITY:"Relative major/minor readings remain close.",
  LOW_WINDOW_CONSENSUS:"The analyzed windows do not consistently support one tonic.",
  LOW_BOOTSTRAP_CONSENSUS:"Resampled window rankings are not stable enough for confirmation.",
  LOW_RUNNER_UP_MARGIN:"The leading candidate is too close to the next candidate.",
  ADJACENT_FIFTHS_AMBIGUITY:"Adjacent Circle of Fifths candidates remain close.",
  INSUFFICIENT_TONAL_EVIDENCE:"The master did not contain enough stable harmonic evidence."
 } as Record<string,string>)[code]??"Tonal evidence remains provisional.").join(" ");
 return [
  {label:"TEMPO BPM",value:tempoReliable?metric(primaryTempo,1):null},
  {label:"TEMPO ALTERNATE INTERPRETATION",value:tempoReliable&&alternateTempo!==null&&primaryTempo!==null&&alternateTempo!==primaryTempo?String(alternateTempo)+" BPM ("+alternateTempoRelation+" interpretation; alternate metrical level)":null},
  {label:"TEMPO CANDIDATE BPM",value:tempoCandidateReportable?String(tempoCandidate)+" BPM (provisional; confirm by listening)":null},
  {label:"ALTERNATIVE PULSE READINGS",value:tempoCandidateReportable?plausibleTempoRelationships.map(candidate=>candidate.label+" "+candidate.bpm.toFixed(1)+" BPM").join("; ")||null:null},
  {label:"TEMPO DETECTION REASON",value:hasAudio&&!tempoReliable?"A single tempo could not be confirmed from the supplied recording.":null},
  {label:"TEMPO READINGS ACROSS SECTIONS",value:hasAudio?windowConsensusSummary(rhythm.windowConsensus):null},
  {label:"BEAT TIMING",value:!hasAudio?null:beatTimes.length?"A tentative beat guide is available; confirm by listening.":"Not established"},
  {label:"KEY / MODE",value:keyReliable?[text(canonicalAudio?.key),text(canonicalAudio?.mode)].filter(Boolean).join(" ")+(humanKeyReviewed?" · human-reviewed":"")||null:null},
  {label:"KEY / MODE CANDIDATES",value:hasAudio&&keyCandidates?keyCandidates:null},
  {label:"TONAL RESOLUTION STATE",value:hasAudio&&humanKeyReviewed?"PROVISIONAL · human-reviewed key displayed":hasAudio&&typeof tonalResolution.status==="string"?tonalResolution.status:null},
  {label:"CIRCLE OF FIFTHS TONIC",value:hasAudio&&humanKeyReviewed?String(humanKeyReview.tonic)+" "+String(humanKeyReview.mode)+" (human-reviewed)":hasAudio&&tonalResolution.status!=="UNAVAILABLE"&&typeof tonalResolution.tonic==="string"?text(tonalResolution.tonic)+" "+text(tonalResolution.mode)+" ("+text(tonalResolution.status).toLowerCase()+")":null},
  {label:"TONAL RESOLUTION DIAGNOSTICS",value:hasAudio&&humanKeyReviewed?"The signal-only estimator remains provisional; the displayed key follows an operator listening review.":hasAudio&&tonalReasonText?tonalReasonText:null},
  {label:"TONAL WINDOW CONSENSUS",value:hasAudio&&typeof tonalResolution.windowAgreement==="number"?"Window agreement "+(tonalResolution.windowAgreement*100).toFixed(0)+"%; bootstrap share "+(typeof tonalResolution.bootstrapShare==="number"?(tonalResolution.bootstrapShare*100).toFixed(0)+"%":"not available"):null},
  {label:"KEY WINDOW CONSENSUS",value:hasAudio?windowConsensusSummary(harmonic.windowConsensus,harmonic.independentEstimator):null},
  {label:"SELECTED TUNING REFERENCE",value:hasAudio&&tonalResolution.status==="CONFIRMED"?"The selected tuning reference supports this confirmed song key; additional analysis windows do not reduce key confidence.":null},
  {label:"KEY CANDIDATE REASON",value:hasAudio&&!keyReliable?(tonalReasonText||"A single song key could not be confirmed from the supplied recording."):null},
 ...(tuningOffsetReportable?[{label:"TUNING OFFSET CANDIDATE CENTS",value:metric(s?.keyTuningCents,0)+" (multiple tonal windows; provisional)"}]:[]),
  {label:"INTEGRATED LOUDNESS LUFS",value:hasAudio?metric(s?.loudnessLufs,1):null},
  {label:"LOUDNESS RANGE LRA",value:hasAudio?metric(s?.loudnessRangeLu,1):null},
  {label:"TRUE PEAK dBTP",value:hasAudio?metric(s?.truePeakDbfs,1):null},
  {label:"RMS LEVEL dBFS",value:hasAudio?metric(s?.rmsLevelDbfs,1):null},
  {label:"RMS ENVELOPE SPREAD (PROXY) dB",value:hasAudio?metric(s?.dynamicRangeDb,1):null},
  {label:"RMS ENERGY",value:hasAudio?metric(s?.rmsEnergy,2):null},
  {label:"SPECTRAL CENTROID HZ",value:hasAudio?metric(s?.spectralCentroidHz,0):null}
 ];
}

export function signalDashboardRowsForReport(s:Record<string,unknown>|null,hasAudio:boolean):Array<{label:string;value:string|null}> {
 const vocal=s?.vocalFeatures&&typeof s.vocalFeatures==="object"?s.vocalFeatures as Record<string,unknown>:{};
 const profile=s?.acousticFeatureProfile&&typeof s.acousticFeatureProfile==="object"?s.acousticFeatureProfile as Record<string,unknown>:{};
 const descriptors=profile.descriptors&&typeof profile.descriptors==="object"?profile.descriptors as Record<string,unknown>:{};
 const provenance=profile.provenance&&typeof profile.provenance==="object"?profile.provenance as Record<string,unknown>:{};
 const descriptor=(name:string,decimals:number):string|null=>{
  const value=descriptors[name];
  const median=value&&typeof value==="object"?(value as Record<string,unknown>).median:null;
  return hasAudio&&profile.status==="measured"?metric(median,decimals,"Unavailable"):hasAudio?"Unavailable":null;
 };
 return [
  {label:"SAMPLE RATE HZ",value:hasAudio?metric(s?.sampleRate,0):null},
  {label:"CHANNELS",value:hasAudio?metric(s?.channels,0):null},
  {label:"SPECTRAL CENTROID HZ",value:hasAudio?metric(s?.spectralCentroidHz,0):null},
  {label:"SPECTRAL BANDWIDTH HZ",value:hasAudio?metric(s?.spectralBandwidthHz,0):null},
  {label:"SPECTRAL ROLLOFF HZ",value:hasAudio?metric(s?.spectralRolloffHz,0):null},
  {label:"ZERO CROSSING RATE",value:hasAudio?metric(s?.zeroCrossingRate,4):null},
  {label:"WINDOWED RMS MEDIAN DBFS",value:descriptor("rmsDbfs",2)},
  {label:"WINDOWED PEAK MEDIAN DBFS",value:descriptor("peakDbfs",2)},
  {label:"WINDOWED CREST FACTOR DB",value:descriptor("crestFactorDb",2)},
  {label:"SPECTRAL FLATNESS MEDIAN",value:descriptor("spectralFlatness",4)},
  {label:"LOW BAND ENERGY RATIO",value:descriptor("lowBandEnergyRatio",4)},
  {label:"MID BAND ENERGY RATIO",value:descriptor("midBandEnergyRatio",4)},
  {label:"HIGH BAND ENERGY RATIO",value:descriptor("highBandEnergyRatio",4)},
  {label:"ACOUSTIC PROFILE / WINDOWING",value:hasAudio?val(provenance.featureVersion,"Unavailable")+"; "+metric(provenance.windowCount,0,"0")+" windows":null},
  {label:"PROVISIONAL MOOD TAGS",value:hasAudio?(()=>{const predictions=profile.predictions&&typeof profile.predictions==="object"?profile.predictions as Record<string,unknown>:{};const mood=predictions.mood&&typeof predictions.mood==="object"?predictions.mood as Record<string,unknown>:{};return mood.status==="provisional"&&Array.isArray(mood.labels)?mood.labels.map(text).filter(Boolean).join(", ")+" (heuristic)": "Unavailable — insufficient audio evidence";})():null},
  {label:"PROVISIONAL ENERGY",value:hasAudio?(()=>{const predictions=profile.predictions&&typeof profile.predictions==="object"?profile.predictions as Record<string,unknown>:{};const energy=predictions.energy&&typeof predictions.energy==="object"?predictions.energy as Record<string,unknown>:{};return energy.status==="provisional"?val(energy.label)+" / "+metric(energy.score,0)+"/100 (heuristic)": "Unavailable — insufficient audio evidence";})():null},
  {label:"SIGNAL PERIODICITY ACTIVITY RATIO",value:hasAudio?metric(vocal.periodicityActivityRatio,2):null}
 ];
}

const reportRecord=(value:unknown):Record<string,unknown>=>value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
const reportArray=(value:unknown):unknown[]=>Array.isArray(value)?value:[];
export function chartsForSection(i:AuditReportInput,title:string,assessmentOverride?:AuditReportInput["assessment"]):ChartPanelInput[]{
 const rawAssessment=reportRecord(assessmentOverride??i.assessment),a=assessmentOverride??sanitizeAssessmentForEvidence(i.assessment,i.sonicDna,i.evidence,i.tonalResolution as unknown as Record<string,unknown>),e=i.evidence,s=i.sonicDna,hasAudio=hasSubmittedMasterAudio(e,s),dspOnly=i.executionMode==="dsp_link"||e.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(e.auditType??"")),noAudioLabel=dspOnly?"Not measured":"Not analysed",counts=countEvidenceLayers(Array.isArray(a.evidenceLabels)?a.evidenceLabels:[]);

 if(title==="Evidence ledger and provenance")return [{title:"Evidence layers",kind:"layers",evidenceClass:"assessment-derived",rows:[{label:"Measured",value:counts.OBSERVED},{label:"Source matches",value:counts.RECOGNIZED},{label:"Matched",value:counts.RECONCILED},{label:"Hypotheses",value:counts.INFERRED}],shows:"Counts of claims carrying each evidence label in this assessment.",cantShow:"Whether a claim is true, complete or commercially meaningful.",evidenceRefs:["assessment.evidenceLabels"]}];
 if(title==="Recording identity and source details"){
  const sources=Array.isArray(e.catalogSources)
   ?e.catalogSources.filter((item):item is Record<string,unknown>=>Boolean(item&&typeof item==="object"))
   :[];
  const count=(status:string)=>sources.filter((item)=>String(item.status??"").toLowerCase()===status).length;
  const recognized=count("recognized"),partial=count("partial"),unavailable=Math.max(0,sources.length-recognized-partial);
  const recognizedPlatforms=sources.filter(item=>String(item.status??"").toLowerCase()==="recognized")
   .map(item=>({apple_music:"Apple Music",spotify:"Spotify",tidal:"TIDAL",youtube_music:"YouTube Music",deezer:"Deezer",audiomack:"Audiomack"} as Record<string,string>)[String(item.platform??"").toLowerCase()]??String(item.platform??""))
   .filter(Boolean);
  const recognizedLabel=recognized===1&&recognizedPlatforms.length===1?"Recognized · "+recognizedPlatforms[0]:"Recognized";
  return [{title:"Music platform coverage",kind:"bars",evidenceClass:"provider-recognized",unavailable:sources.length===0,rows:[
   {label:recognizedLabel,value:recognized},
   ...(partial>0?[{label:"Partial",value:partial}]:[]),
   ...(unavailable>0?[{label:"Unavailable",value:unavailable}]:[]),
   {label:"Unchecked / pending · total not enumerated",value:"Not enumerated"},
  ],shows:sources.length
   ?"Provider lookup outcomes across submitted links. The total number of eligible platforms was not enumerated; pending coverage is shown without an invented count."
   :"No submitted DSP provider lookup outcomes were recorded; coverage is unavailable, not zero.",
   cantShow:"Audience size, stream counts, playlist placement or listener demand.",evidenceRefs:["evidence.catalogSources"]}];
 }
 if(title==="Sonic DNA and technical profile")return [
  {
   title:"Sonic DNA dashboard",kind:"sonic",evidenceClass:"measured",unavailable:!hasAudio,
   rows:sonicDashboardRowsForReport(s,hasAudio,i.tonalResolution&&typeof i.tonalResolution==="object"?i.tonalResolution as unknown as Record<string,unknown>:null).map(row=>({...row,value:hasAudio?row.value:noAudioLabel,label:row.label==="TEMPO BPM"&&row.value!==null?row.label+" · CONFIRMED":row.label==="KEY / MODE"&&row.value!==null?row.label+(String(row.value).includes("human-reviewed")?" · HUMAN-REVIEWED":" · CONFIRMED"):row.label})),
   shows:"Supported tempo and song-key findings, plus direct loudness and signal-level measurements from the uploaded master.",cantShow:"Audience demand, listener response, mastering quality or commercial performance.",evidenceRefs:["sonicDna"]
  },
  {
   title:"Signal characteristics",kind:"sonic",evidenceClass:"measured",unavailable:!hasAudio,
   rows:signalDashboardRowsForReport(s,hasAudio).map(row=>({...row,value:hasAudio?row.value:noAudioLabel})),
   shows:"File format and signal-derived acoustic descriptors with their original units. "+(s?.acousticFeatureProfile&&typeof s.acousticFeatureProfile==="object"?(()=>{const profile=s.acousticFeatureProfile as Record<string,unknown>,p=profile.provenance&&typeof profile.provenance==="object"?profile.provenance as Record<string,unknown>:{};return "Profile "+val(p.featureVersion,"unavailable")+"; analysis "+val(p.analysisSampleRateHz,"unknown")+" Hz; "+val(p.windowCount,"0")+" windows; "+val(p.windowSizeSamples,"unknown")+"-sample windows / "+val(p.hopSizeSamples,"unknown")+"-sample hop; "+val(p.aggregation,"unknown")+"; "+val(p.downmix,"unknown")+"; resampling "+val(p.analysisResampling,"unknown")+"."})():"Acoustic feature profile not available."),cantShow:"Validated perceptual mood/energy accuracy, vocal presence, genre or commercial performance.",evidenceRefs:["sonicDna.acousticFeatureProfile","sonicDna"]
  }
 ];
 if(title==="Production and arrangement guidance"){
  const vocal=i.vocalAndSectionPageData??(s?.vocalArrangementAnalysis&&typeof s.vocalArrangementAnalysis==="object"?s.vocalArrangementAnalysis as Record<string,unknown>:{});
  const signed=(value:unknown,unit:string)=>typeof value==="number"&&Number.isFinite(value)?(value>0?"+":"")+value.toFixed(1)+" "+unit:"Not measured";
  const loudnessValue=typeof s?.integratedLoudnessLufs==="number"&&Number.isFinite(s.integratedLoudnessLufs)?s.integratedLoudnessLufs:s?.loudnessLufs;
  const loudness=typeof loudnessValue==="number"&&Number.isFinite(loudnessValue)?(loudnessValue>0?"-"+Math.abs(loudnessValue).toFixed(1):loudnessValue.toFixed(1))+" LUFS":"Not measured";
  // This dedicated whole-master band metric is persisted in the vocal
  // projection or canonical sonicDna record. Never substitute generic RMS
  // or loudness values for this explicitly named measurement.
  const vocalBandEnergyDbfs=
   typeof vocal.vocalBandEnergyDbfs==="number"&&Number.isFinite(vocal.vocalBandEnergyDbfs)
    ?vocal.vocalBandEnergyDbfs
    :typeof s?.vocalBandEnergyDbfs==="number"&&Number.isFinite(s.vocalBandEnergyDbfs)
     ?s.vocalBandEnergyDbfs:null;
  const vocalBandEnergy=hasAudio?(vocalBandEnergyDbfs===null?"Not determined":signed(vocalBandEnergyDbfs,"dBFS")):"Not measured";
  return [{title:"Master signal & delivery headroom",kind:"signal",evidenceClass:"measured",unavailable:!hasAudio,rows:[
   {label:"Integrated loudness",value:hasAudio?loudness:"Not measured",rationale:"Reference only; not a mastering verdict"},
   {label:"True peak",value:hasAudio?signed(s?.truePeakDbfs,"dBTP")+" vs. -1.0 dBTP target":"Not measured",rationale:"Review delivery ceiling against partner specification"},
   {label:"RMS",value:hasAudio?signed(s?.rmsLevelDbfs,"dBFS"):"Not measured",rationale:"Measured signal level"},
   {label:"Loudness range",value:hasAudio?signed(s?.loudnessRangeLu,"LU"):"Not measured",rationale:"Measured programme variation"},
   {label:"Vocal-band energy",value:vocalBandEnergy,rationale:"Signal-derived proxy; not proof of human vocals"}
  ],shows:"Direct master-signal measurements and a signal-derived vocal-band proxy where an uploaded master is present.",cantShow:"Mastering quality, delivery compliance, vocal identity or audience response.",evidenceRefs:["sonicDna"]}];
 }
 if(title==="Strengths, risks and actions"||title==="Strengths and creative leverage"||title==="SWOT analysis"){
  const swot=buildSwotSmartSections(i,a as unknown as Record<string,unknown>);
  const rows=swot.map(section=>({label:section.label[0]+section.label.slice(1).toLowerCase(),value:section.inferenceCount}));
  return [{title:"SWOT inference counts",kind:"swot",evidenceClass:"inferred",rows,
   shows:"Evidence-backed inference counts across Strengths, Weaknesses, Opportunities and Threats. Missing findings remain zero; proposed actions are excluded.",
   cantShow:"Relative severity, priority, probability of success or commercial outcomes.",
   evidenceRefs:["assessment.strengths","assessment.risks","evidence.artistMarketContext.opportunities","evidence.artistMarketContext.threats"]}];
 }
 if(title==="Promotion plan"){
  return [{title:"Discovery pathway",kind:"chain",evidenceClass:"illustrative",rows:[
   {label:"Content",value:"Select a short-form excerpt only after human listening review and rights approval; no hook is pre-approved."},
   {label:"Discovery",value:"Research DSP playlist archetypes for the supported genre and proposed lanes; verify eligibility and submission routes."},
   {label:"Listener action",value:"Review source-attributed saves, completion and referral responses only when platform reporting is available."}
  ],shows:"Conditional post-release research and asset-approval steps; not a campaign commitment, placement forecast or evidence of listener demand.",cantShow:"Approved assets, curator interest, playlist placement, audience size or commercial performance.",evidenceRefs:["reportTemplates.discoveryPathway","reportTemplates.postReleaseDeliverables"]}];
 }
 if(title==="Promotion and campaign strategy"){
  const catalogMetadata=reportRecord(e.catalogMetadata),genreClassification=reportRecord(e.genreClassification);
  const sourceGenre=String(e.genre??catalogMetadata.primaryGenreName??genreClassification.primaryGenre??"").trim();
  const market=reportRecord(i.marketPlacement),commercialStrategy=reportRecord(market.commercialStrategy);
  const primaryMarketLane=reportRecord(commercialStrategy.primaryLane);
  const marketAdjacent=reportArray(commercialStrategy.adjacentLanes);
  const assessmentPosition=reportRecord(rawAssessment.aAndRPositioning);
  const assessmentAdjacent=reportArray(assessmentPosition.adjacentLanes);
  const adjacentSource=marketAdjacent.length?marketAdjacent:assessmentAdjacent.length?assessmentAdjacent:reportArray(genreClassification.adjacentLanes);
  const assessmentPrimaryLane=String(assessmentPosition.primaryLane??"").trim();
  const adjacentLanes=adjacentSource.map(value=>typeof value==="string"?value.trim():String(reportRecord(value).label??"").trim())
   .filter(Boolean).filter(lane=>lane.toLowerCase()!==sourceGenre.toLowerCase()&&lane.toLowerCase()!==assessmentPrimaryLane.toLowerCase()).slice(0,4);
  if(sourceGenre){
   const rows:ChartRow[]=[
    {label:"Source-returned genre cue",value:sourceGenre},
    ...adjacentLanes.map((lane,index)=>({label:"Adjacent lane "+(index+1),value:lane}))
   ];
   return [{title:"Lane constellation",kind:"constellation",evidenceClass:"inferred",rows,
    shows:"Source-returned genre context and assessment-supplied adjacent positioning hypotheses.",
    cantShow:"Confirmed genre identity, playlist placement, audience demand or commercial performance.",
    evidenceRefs:["evidence.genre","evidence.catalogMetadata.primaryGenreName","marketPlacement.commercialStrategy","assessment.aAndRPositioning.adjacentLanes"]}];
  }
  const rawPromotion=a.promotionPlan??{};
  const categories=Array.isArray(rawPromotion.playlistCategories)?rawPromotion.playlistCategories.map(value=>String(value??"").trim()).filter(Boolean).slice(0,3):[];
  const angles=Array.isArray(rawPromotion.pitchingAngles)?rawPromotion.pitchingAngles.map(value=>String(value??"").trim()).filter(Boolean).slice(0,3):[];
  const researchAction="Research current category-level programming from official platform and curator sources; record source, date, eligibility, fit rationale and submission route. Do not infer placement or curator interest.";
  const rows=categories.length?categories.map((category,index)=>({
   label:category,
   value:angles[index]||"Prepare a category-specific pitch angle after human listening review, identity/rights checks and artist approval.",
   rationale:angles[index]?"Assessment-supplied research direction; verify current eligibility, source details and artist approval before external use.":"Pitch angle requires a human-reviewed excerpt and approved artist positioning."
  })):[{
   label:"Playlist research action",
   value:researchAction,
   rationale:"No named playlist target, placement, curator relationship or audience demand is asserted."
  }];
  return [{title:"DSP playlist & pitch matrix",kind:"matrix",evidenceClass:"inferred",rows,shows:"Category-level research actions and any assessment-supplied pitch directions; no named playlist target or placement is asserted.",cantShow:"Playlist placement, curator acceptance, listener demand or campaign performance.",evidenceRefs:["assessment.promotionPlan.playlistCategories","assessment.promotionPlan.pitchingAngles"]}];
 }
 if(title==="30 / 60 / 90-day execution plan"){
  const hasBrief=hasExecutableCampaignBrief(i.evidence as Record<string,unknown>);
  const plan:Record<string,unknown>=hasBrief&&a.executionPlan&&typeof a.executionPlan==="object"?(a.executionPlan as Record<string,unknown>):{};
  const smartActions=buildReconciledArIntelligence(i).smartActions??[];
  const renderActions=(windows:string[])=>smartActions.filter(action=>windows.includes(action.window))
   .map(action=>action.window+": "+action.specific+" Deliverable: "+action.measurable+" Owner / resources: "+action.achievable+" Exit: "+action.timeBound).join(" ");
  const phases=[
   {label:"Days 1–30",value:String(plan.days30??"").trim(),derived:hasBrief?"":renderActions(["Days 1–14","Days 15–30"])},
   {label:"Days 31–60",value:String(plan.days60??"").trim(),derived:hasBrief?"":renderActions(["Days 31–60"])},
   {label:"Days 61–90",value:String(plan.days90??"").trim(),derived:hasBrief?"":renderActions(["Days 61–90"])},
  ].map(phase=>({...phase,usedDerived:!phase.value&&Boolean(phase.derived),resolved:phase.value||phase.derived}));
  const phaseFallback:Record<string,string>={
   "Days 1–30":"Reconcile recording identity and rights, then complete a human listening review. Owner: A&R / catalogue role. Deliverables: dated identity register, rights checklist and listening notes. Evidence: provider records, clearance documents and time-coded reviewer notes. Success measure: each field is sourced or marked unresolved and each gate has a decision. Deadline: Day 30. Dependencies: approved master, source access and reviewer availability. Go / hold: hold external pitching until identity and rights gates are closed.",
   "Days 31–60":"Prepare an internal A&R pack and research current curator, playlist and territory categories. Owner: A&R / campaign role. Deliverables: version-controlled pitch pack, research register and approved-asset checklist. Evidence: verified credits, human-reviewed excerpt, dated sources and asset permissions. Success measure: every claim and asset is traceable and approved. Deadline: Day 60. Dependencies: identity/rights register, artist objectives and approved assets. Go / hold: activate externally only after approvals and eligibility checks.",
   "Days 61–90":"Review attributable results, close rights/delivery actions and record the next-cycle decision. Owner: campaign lead / A&R role. Deliverables: dated performance review, outstanding-rights register and next-cycle decision log. Evidence: provider analytics, dated outreach records and rights/delivery documents. Success measure: every outcome is attributable and unresolved actions have an owner. Deadline: Day 90. Dependencies: authorised analytics and approved activation records. Go / hold: decide from evidence; do not claim unmeasured outcomes."
  };
  const completePhase=(value:string)=>/owner:/i.test(value)&&/deliverables?:/i.test(value)&&/evidence:/i.test(value)&&/success measure:/i.test(value)&&/deadline:/i.test(value)&&/dependencies:/i.test(value)&&/go\s*\/\s*hold:/i.test(value);
  const rows=phases.map(phase=>{
   const candidate=phase.resolved||"";
   return {label:phase.label,value:completePhase(candidate)?candidate:phaseFallback[phase.label]!};
  });
  const usesDerivedActions=phases.some(phase=>phase.usedDerived&&completePhase(phase.derived));
  return [{title:"30 / 60 / 90-day execution plan",kind:"timeline",evidenceClass:usesDerivedActions?"inferred":"assessment-derived",chartState:"PROPOSED",unavailable:!phases.some(phase=>Boolean(phase.resolved)),rows,
   shows:"Assessment-supplied milestones and operational actions derived from the recording's outstanding identity, rights, listening and campaign-approval evidence gates.",
   cantShow:"Completed deliverables, confirmed owners, calendar commitments or guaranteed outcomes.",
   evidenceRefs:usesDerivedActions
    ?["assessment.executionPlan.days30","assessment.executionPlan.days60","assessment.executionPlan.days90","evidence.reconciliation","evidence.rightsClearanceVerified","evidence.masterApprovalVerified","evidence.humanListeningReview","evidence.artistDevelopmentContext","evidence.artistMarketContext","evidence.genre","evidence.catalogSources","evidence.dspLink"]
    :["assessment.executionPlan.days30","assessment.executionPlan.days60","assessment.executionPlan.days90"]}];
 }
 return [];
}

function sections(i:AuditReportInput):Section[]{
 const a=sanitizeAssessmentForEvidence(i.assessment,i.sonicDna,i.evidence,i.tonalResolution as unknown as Record<string,unknown>),e=i.evidence,s=i.sonicDna,hasAudio=Boolean(s&&s.provenance==="uploaded_audio_master"),hasMasterAudio=hasSubmittedMasterAudio(e,s),tempoReliable=isReliableTempo(s);
 const tonalSource=i.tonalResolution??(s?.harmonicFeatures&&typeof s.harmonicFeatures==="object"?(s.harmonicFeatures as Record<string,unknown>).tonalResolution:undefined)??s?.tonalResolution;
 const tonalResolution=tonalSource&&typeof tonalSource==="object"?tonalSource as Record<string,unknown>:{};
 const catalogSources=Array.isArray(e.catalogSources)?e.catalogSources.filter((item):item is Record<string,unknown>=>Boolean(item&&typeof item==="object")):[];
 const sourceCombination=String(e.sourceCombination??"");
 const sourceCombinationLabel=sourceCombination==="master_and_dsp"||(sourceCombination==="combined"&&hasMasterAudio&&catalogSources.length>0)?"Combined — uploaded master audio + submitted DSP catalog link.":sourceCombination==="master_only"?"Master audio only.":sourceCombination==="dsp_only"?"DSP catalog link only.":hasMasterAudio?"Master audio submitted; DSP source combination not recorded.":"DSP source combination not recorded.";
 const providerName=(value:unknown)=>(({apple_music:"Apple Music",spotify:"Spotify",tidal:"TIDAL",youtube_music:"YouTube Music",deezer:"Deezer",audiomack:"Audiomack",musicbrainz:"MusicBrainz"} as Record<string,string>)[String(value)]??text(value))||"DSP provider";
 const providerLookupSummary=catalogSources.length?catalogSources.map((item)=>providerName(item.platform)+" — "+text(item.status||"unknown")+" — "+text(item.reason||"No lookup reason was recorded.")+(text(item.canonicalUrl)?" — "+text(item.canonicalUrl):"")+(String(item.platform)==="musicbrainz"?" — EVALUATION ONLY: commercial-use permission has not been confirmed; do not distribute this report commercially until permission is confirmed.":"")).join("; "):String(e.sourceCombination??"")==="master_and_dsp"?"No DSP provider lookup result was recorded; the submitted link requires retry or manual review.":"No DSP provider lookup result was recorded.";
 const platformPresenceSummary=catalogSources.length?catalogSources.map((item)=>providerName(item.platform)+": "+text(item.status||"unknown")+(text(item.canonicalUrl)?" ("+text(item.canonicalUrl)+")":"")).join("; "):"Not supplied — no platform presence results were recorded.";
 const genreRecord=(s?.genreClassification??e.genreClassification)&&typeof (s?.genreClassification??e.genreClassification)==="object"?(s?.genreClassification??e.genreClassification) as Record<string,unknown>:{};
 const genreCandidates=Array.isArray(genreRecord.genres)?genreRecord.genres.filter((item):item is Record<string,unknown>=>Boolean(item&&typeof item==="object")):[];
 const genreLabels=genreCandidates.map((item)=>text(item.label)).filter(Boolean);
 const genreSources=[...new Set(genreCandidates.flatMap((item)=>Array.isArray(item.sources)?item.sources.filter((value):value is string=>typeof value==="string"):[]))];
 const genreUnmappedDetails=Array.isArray(genreRecord.unmappedTags)?genreRecord.unmappedTags.flatMap((item)=>{
  if(!item||typeof item!=="object")return [];
  const record=item as Record<string,unknown>,provider=text(record.provider),tag=text(record.tag);
  return provider&&tag?[provider+" — "+tag]:[];
 }):[];
 const primaryGenre=text(genreRecord.primaryGenre)||"No primary genre asserted — insufficient or conflicting provider evidence";

 const verifiedCuratorTargets=Array.isArray(e.curatorTargets)?e.curatorTargets.filter((item):item is Record<string,unknown>=>{
  if(!item||typeof item!=="object"||Array.isArray(item))return false;
  const target=item as Record<string,unknown>;
  return target.status==="verified"
   && Boolean(text(target.name))
   && Boolean(text(target.platform))
   && isHttpsUrl(target.sourceUrl)
   && Boolean(text(target.fitRationale))
   && isHttpsUrl(target.submissionRoute)
   && Boolean(text(target.submissionRequirements))
   && isValidVerificationDate(target.verifiedAt);
 }):[];
 const playlistDiscovery= e.playlistDiscovery&&typeof e.playlistDiscovery==="object"&&!Array.isArray(e.playlistDiscovery)
  ? e.playlistDiscovery as Record<string,unknown> : {};
 const playlistCandidates=Array.isArray(playlistDiscovery.candidates)
  ? playlistDiscovery.candidates.filter((item):item is Record<string,unknown>=>Boolean(item&&typeof item==="object"&&!Array.isArray(item))) : [];
 const playlistOutcomes=Array.isArray(playlistDiscovery.outcomes)
  ? playlistDiscovery.outcomes.filter((item):item is Record<string,unknown>=>Boolean(item&&typeof item==="object"&&!Array.isArray(item))) : [];
 const unavailablePlaylistSearch=playlistOutcomes.some((outcome)=>{
  const status=text(outcome.status).toLowerCase();
  return ["unavailable","not_configured","partial","failed","error","timeout"].includes(status);
 });
 const completedPlaylistSearchWithoutMatches=playlistOutcomes.some((outcome)=>{
  const status=text(outcome.status).toLowerCase();
  return ["no_matches","no_match","empty"].includes(status);
 });
 // Consolidate provider outcomes at report level; never expose provider
 // identifiers, raw errors, or duplicate failure notices.
 const playlistOutcomeStatusLines=unavailablePlaylistSearch
  ?["A music-platform search could not be completed. No playlist target is asserted from this result."]
  :completedPlaylistSearchWithoutMatches
   ?["No qualifying playlist match was returned."]
   :playlistOutcomes.length||playlistCandidates.length?[]
    :["Playlist discovery not run: no normalized ISRC or persisted provider outcome was available; no playlist target is asserted."];
  const playlistMoodTags=Array.isArray(playlistDiscovery.moodTagsUsed)?playlistDiscovery.moodTagsUsed.map(text).filter(Boolean):[];
 const acousticProfile=s?.acousticFeatureProfile&&typeof s.acousticFeatureProfile==="object"?s.acousticFeatureProfile as Record<string,unknown>:{};
 const audioGenre=s?.audioGenreInference&&typeof s.audioGenreInference==="object"?s.audioGenreInference as Record<string,unknown>:{};
 const audioGenreCandidates=Array.isArray(audioGenre.candidates)?audioGenre.candidates.filter((item):item is Record<string,unknown>=>Boolean(item&&typeof item==="object")):[];
 const audioGenreRanking=audioGenreCandidates.slice(0,3).map((item)=>text(item.label)+" "+text(item.score)+"/100").join(", ");
 const audioGenrePrimary=text(audioGenre.primaryGenre);
 const audioGenreEvidence=Array.isArray(audioGenre.evidence)?audioGenre.evidence.map(text).filter(Boolean):[];
 const audioGenreLimitations=Array.isArray(audioGenre.limitations)?audioGenre.limitations.map(text).filter(Boolean):[];
 const acousticPredictions=acousticProfile.predictions&&typeof acousticProfile.predictions==="object"?acousticProfile.predictions as Record<string,unknown>:{};
 const provisionalMood=acousticPredictions.mood&&typeof acousticPredictions.mood==="object"?acousticPredictions.mood as Record<string,unknown>:{};
 const provisionalEnergy=acousticPredictions.energy&&typeof acousticPredictions.energy==="object"?acousticPredictions.energy as Record<string,unknown>:{};
 const masterMoodTags=provisionalMood.status==="provisional"&&Array.isArray(provisionalMood.labels)?provisionalMood.labels.map(text).filter(Boolean):[];
 const masterEnergyLabel=provisionalEnergy.status==="provisional"?text(provisionalEnergy.label):"";
 const playlistMoodSource=text(playlistDiscovery.moodSource)||"source not supplied";
 const playlistMoodNotes=[
  ...(playlistMoodSource.includes("catalogue sonic profile")?["Catalogue mood descriptors are provider-supplied metadata, not an audio-derived mood measurement."]:[]),
  ...(playlistMoodSource.includes("uploaded-master provisional audio_feature_heuristics_v1")?["Uploaded-master mood tags are provisional listening directions, not confirmed descriptions."]:[])
 ];
 const uploadedMoodNote=masterMoodTags.length?" Uploaded-master provisional mood tags: "+masterMoodTags.join(", ")+" (provisional listening direction).":"";
 const uploadedEnergyNote=masterEnergyLabel?" Provisional uploaded-master energy estimate: "+masterEnergyLabel+" (provisional estimate).":"";
 const playlistMoodSummary=playlistMoodTags.length
  ? "Mood search tags: "+playlistMoodTags.join(", ")+" [Source: "+playlistMoodSource+"]. "+(playlistMoodNotes.join(" ")||"Source attribution is incomplete; no confirmed mood finding is made.")+uploadedMoodNote+uploadedEnergyNote
  : masterMoodTags.length||masterEnergyLabel
   ? "No source-attributed DSP mood tags were returned for playlist search."+uploadedMoodNote+uploadedEnergyNote+" These provisional master-derived descriptors are presented as analysis context, not as validated playlist-fit or audience-response evidence."
   : "Mood alignment was not asserted because neither source-attributed DSP mood tags nor uploaded-master provisional mood tags were available; playlist matching is limited to the confirmed genre and adjacent lanes.";
 const vocalFeatures=s?.vocalFeatures&&typeof s.vocalFeatures==="object"&&!Array.isArray(s.vocalFeatures)?s.vocalFeatures as Record<string,unknown>:null;
 const vocalStatus=String(vocalFeatures?.status??"not_recorded");
 const vocalAnalysisPerformed=Boolean(vocalFeatures&&["analyzed","measured","completed"].includes(vocalStatus));
 const sonicDnaBody: string[] = [];
 if (hasAudio) {
  if (tonalResolution.status === "CONFIRMED") sonicDnaBody.push("The selected tuning reference supports this confirmed song key; additional analysis windows do not reduce key confidence.");
  sonicDnaBody.push(e.fixture ? "FIXTURE VALUES — synthetic audio-profile test data" : "The Sonic DNA dashboard separates confirmed measurements from provisional findings and unavailable results. Only supported measurements are presented as confirmed.");
  sonicDnaBody.push(audioGenre.status==="PROVISIONAL"&&audioGenrePrimary
   ? "Audio-only genre hypothesis: "+audioGenrePrimary+" (provisional broad-family inference; heuristic compatibility score "+text(audioGenre.confidence)+"/100, not a calibrated probability). Supporting acoustic evidence: "+(audioGenreEvidence.join("; ")||"not recorded")+". DSP-matched genre evidence, when available, remains the primary metadata source."
   : audioGenre.status==="ABSTAINED"
    ? "Audio-only genre inference: abstained. No genre family is asserted because the measured acoustic evidence did not meet the confidence and separation gates. Ranked heuristic compatibility scores (not probabilities): "+(audioGenreRanking||"not available")+". "
    : "Audio-only genre inference: unavailable; there were not enough usable measured acoustic windows to make a defensible family-level hypothesis.");
  if(audioGenreLimitations.length)sonicDnaBody.push("Genre inference limitations: "+audioGenreLimitations.slice(0,3).join(" "));
  sonicDnaBody.push(
   masterMoodTags.length || masterEnergyLabel
    ? "Mood and energy: these are provisional listening directions from the uploaded recording, not confirmed descriptions."
    : "No supported mood or energy description is available from this recording."
  );
  const arrangementAnalysis = s?.vocalArrangementAnalysis && typeof s.vocalArrangementAnalysis === "object" && !Array.isArray(s.vocalArrangementAnalysis) ? s.vocalArrangementAnalysis as Record<string, unknown> : null;
  const arrangementSections = Array.isArray(arrangementAnalysis?.sections) ? arrangementAnalysis.sections.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item))) : [];
  const arrangementTransitions = Array.isArray(arrangementAnalysis?.transitions) ? arrangementAnalysis.transitions : [];
  if (arrangementSections.length) {
   const sequence = arrangementSections.slice(0, 12).map((item) => String(item.displayLabel ?? item.label ?? "Section")).join(" → ");
   sonicDnaBody.push("Track structure and section boundaries: " + arrangementSections.length + " provisional signal-derived section(s) and " + arrangementTransitions.length + " transition(s) detected. Sequence: " + sequence + (arrangementSections.length > 12 ? " → …" : "") + ". Boundaries are hypotheses from the uploaded master; reference arrangements guide interpretation but do not replace measured transitions or human listening confirmation.");
  } else {
   sonicDnaBody.push("Track structure and section boundaries: no usable section sequence was produced from this master; canonical section labels are withheld rather than inferred from track position or metadata alone.");
  }
  const provisionalTempoCandidate=typeof s?.tempoCandidateBpm==="number"&&Number.isFinite(s.tempoCandidateBpm)?s.tempoCandidateBpm:null;
  if(provisionalTempoCandidate!==null&&!tempoReliable&&typeof s?.tempoConfidence==="number"&&Number.isFinite(s.tempoConfidence)&&s.tempoConfidence>0){
   const tempoRelationships=[
    {label:"half-time",bpm:provisionalTempoCandidate/2},
    {label:"double-time",bpm:provisionalTempoCandidate*2},
   ].filter(candidate=>candidate.bpm>=40&&candidate.bpm<=220);
   sonicDnaBody.push(
    "Possible tempo readings: "+provisionalTempoCandidate+" BPM"+
    (tempoRelationships.length?"; "+tempoRelationships.map(candidate=>candidate.label+" "+candidate.bpm.toFixed(1)+" BPM").join("; "):"")+
    " (provisional; confirm by listening)."
   );
  }
  if (vocalAnalysisPerformed) {
   const vocalSegments=Array.isArray(vocalFeatures?.activitySegments)?vocalFeatures.activitySegments.filter((item):item is Record<string,unknown>=>Boolean(item&&typeof item==="object"&&!Array.isArray(item))):[];
   const segmentSummary=vocalSegments.slice(0,8).map((segment)=>metric(segment.startSeconds,2)+"–"+metric(segment.endSeconds,2)+" s").join("; ");
   const pitch=vocalFeatures?.pitch&&typeof vocalFeatures.pitch==="object"?vocalFeatures.pitch as Record<string,unknown>:{};
   const pitchRange=typeof pitch.lowerHz==="number"&&typeof pitch.upperHz==="number"
    ?metric(pitch.lowerHz,0)+"–"+metric(pitch.upperHz,0)+" Hz (median "+metric(pitch.medianHz,0)+" Hz)":"Not determined";
   sonicDnaBody.push(
    "Vocal presence: "+val(vocalFeatures?.voicePresence,"Not determined")
    +"; estimated activity: "+(typeof vocalFeatures?.vocalActivityRatio==="number"?(vocalFeatures.vocalActivityRatio*100).toFixed(1)+"%":"Not measured")
    +"; active duration: "+metric(vocalFeatures?.activeDurationSeconds,2)+" s"
    +(segmentSummary?"; activity intervals: "+segmentSummary:"")
    +"; estimated fundamental-frequency candidates: "+pitchRange
    +"; delivery: "+val(vocalFeatures?.delivery,"Not classified")
    +"; layering: "+val(vocalFeatures?.layering,"Not classified")
   );
  }
 } else if (s) {
  sonicDnaBody.push("Provider-supplied sonic context is catalogue metadata and is not substituted for measurements from an uploaded master.");
  sonicDnaBody.push("Tonal analysis: Not analysed because no uploaded master was supplied.");
  const providerMoodTags=Array.isArray(s.moodTags)?s.moodTags.map(text).filter(Boolean):[];
  if(providerMoodTags.length&&s.provenance==="tidal_catalog_metadata")sonicDnaBody.push("Provider-supplied catalogue mood descriptors: "+providerMoodTags.join(", ")+" [Source: TIDAL].");
 } else if (hasMasterAudio) {
  sonicDnaBody.push("An uploaded master was supplied, but completed master-derived measurements are not available in this report.");
 } else {
  sonicDnaBody.push("No uploaded master was supplied; tempo, key/mode, loudness and spectral measurements require the recording itself.");
  sonicDnaBody.push("Required next input: upload the actual master audio file. Do not infer genre, production quality or mastering readiness from DSP metadata alone.");
 }

 const playlistCandidateLines=["spotify","apple_music"].flatMap((providerKey)=>{
 const providerItems=playlistCandidates.filter((item)=>text(item.provider)===providerKey);
 if(!providerItems.length)return [];
 const providerHeading=providerKey==="spotify"?"SPOTIFY PLAYLIST RESULTS":"APPLE MUSIC PLAYLIST RESULTS";
 return [providerHeading,...providerItems.flatMap((target,index)=>{
  const name=text(target.name),provider=providerKey==="spotify"?"Spotify":"Apple Music",url=text(target.url),basis=Array.isArray(target.matchBasis)?target.matchBasis.map(text).filter(Boolean):[];
  const presence=target.containsIsrc===true?"The audited ISRC is already present; treat this as existing playlist presence, not an outreach prospect."
   :target.containsIsrc===false?"The inspected playlist tracks did not include this ISRC; this is not proof that the recording is absent from every playlist version."
   :"Playlist track membership was not inspected completely by this provider."; 
  return [
   "AVAILABLE PLAYLIST "+(index+1)+": "+name+" - "+provider,
   "Alignment: "+(basis.join("; ")||"No match rationale supplied"),
   "Playlist owner / curator: "+(text(target.curatorName)||"Not supplied")+"; playlist type: "+(text(target.playlistType)||"Not supplied")+"; track count: "+(text(target.trackCount)||"Not supplied"),
   presence,
   ...(Array.isArray(target.moodMatches)&&target.moodMatches.length?["Mood evidence source: "+(text(target.moodSource)||"source not supplied")]:[]),
   "Playlist source: "+url+"; checked: "+(text(target.retrievedAt)||"retrieval time not supplied")
  ];
 })];
});
const curatorCampaignBody=[
  ...(verifiedCuratorTargets.length?verifiedCuratorTargets.flatMap((target,index)=>[
   "CONFIRMED CURATOR TARGET "+(index+1)+": "+text(target.name)+" — "+text(target.platform),
   "Fit rationale: "+text(target.fitRationale),
   "Official submission route: "+text(target.submissionRoute),
   "Published requirements: "+text(target.submissionRequirements),
   "Official source: "+text(target.sourceUrl),
   "Source checked on: "+text(target.verifiedAt)
  ]):["No named curator contact or official submission opportunity has been confirmed from an official source. Playlist catalog availability does not establish an open submission route, acceptance or placement."]),
  // Provider-level failure details are deliberately omitted here; the A&R positioning section carries one consolidated public outcome.
  ...playlistOutcomeStatusLines,
  "Playlist discovery is a targeting aid only; it does not establish curator interest, editorial acceptance, placement, audience size or commercial performance."
 ];
 const reconciliation=e.reconciliation&&typeof e.reconciliation==="object"?e.reconciliation as Record<string,unknown>:{};
 const conflictSummary=Array.isArray(reconciliation.conflicts)?reconciliation.conflicts.map((item)=>{const conflict=item&&typeof item==="object"?item as Record<string,unknown>:{};return text(conflict.field)+": "+(Array.isArray(conflict.values)?conflict.values.map(text).join(" vs "):"Conflicting values");}).join("; "):"No conflict details supplied";
 const score=(name:string,v:{score:number|null;rationale:string})=>name+" — "+(v.score===null?"NOT SCORED":v.score+"/100")+" — "+v.rationale;
 const output:Section[]=[
 {title:"Executive assessment",accent:"blue",body:[...(e.fixture?["FIXTURE — synthetic renderer test data; not a real analysis."]:[]),...(typeof a.confidence==="number"&&a.confidence<=0?["The supplied evidence is insufficient; track-specific conclusions are withheld."]:[]),a.executiveSummary,"Verdict: "+verdictLabel(a.commercialRead.marketability),"Verdict rule: "+verdictRule(a.commercialRead.marketability),"Reason: "+a.commercialRead.rationale,"Assessment basis: "+(e.fixture?"Synthetic renderer fixture — no real master or identity evidence.":hasMasterAudio?"Uploaded master submitted; master-derived measurements are reported separately.":"Metadata/provider evidence only; no uploaded master."),"Submitted source combination: "+sourceCombinationLabel ]},
 {title:"Recording identity and source details",accent:"violet",body:[
 ...(["artist","title","album","genre","isrc","upc","label","releaseDate"] as const).map((field)=>({artist:"Artist",title:"Track",album:"Album",genre:"Genre",isrc:"ISRC",upc:"UPC",label:"Label",releaseDate:"Release date"}[field])+": "+metadataFieldStatus(e,field)+" — "+(text(field==="genre"?(e.genre??e.genres):e[field])||"No value returned by the supplied or queried sources")+" — "+metadataFieldSource(e,field)),
 "DSP provider lookup outcomes: "+providerLookupSummary,
 "Platform presence and consistency: "+platformPresenceSummary,
 "When source records differ: the report shows the conflicting values side by side; a preferred identity value does not prove the other source was wrong.",
 "Conflict details: "+conflictSummary,
 "External identifiers: "+(externalIdentifiers(e.externalIds)?(e.fixture?"Synthetic test identifiers — ":"Available — ")+externalIdentifiers(e.externalIds):"Unavailable — no external identifiers returned"),
 "Sources checked: "+val((Array.isArray(e.metadataSourcesChecked)?e.metadataSourcesChecked:Array.isArray(e.sourceProviders)?e.sourceProviders:Array.isArray(e.sources)?e.sources:null)?.filter((provider)=>provider!=="synthetic_audio_fixture").map((provider)=>({spotify:"Spotify",tidal:"TIDAL",apple_music:"Apple Music",deezer:"Deezer",youtube_music:"YouTube Music",audiomack:"Audiomack",musicbrainz:"MusicBrainz",id3:"Embedded audio tags",filename:"Uploaded filename",audd:"Audio recognition"} as Record<string,string>)[String(provider)]??String(provider)).join(", ")||"No external metadata sources were checked"),
 "Coverage status: "+val(e.evidenceStatus??e.status,"Partial — one or more identity fields remain unavailable"),
 "Review note: unavailable fields are not inferred or fabricated. Analytical recommendations remain hypotheses and are not presented as confirmed identity details.",
 e.isrc ? "ISRC-led catalogue read: the recording code is used to join MusicBrainz and configured DSP catalogue records; source-specific conflicts and field provenance are retained above." : "No ISRC-led catalogue join was available for this recording.",
 e.isrc ? "Marketing evidence boundary: the ISRC supports recording-level identity joins; it does not establish playlist fit, curator interest or audience demand." : "Marketing targeting: No recording-level identifier is available for a source-backed catalogue search. Confirm the ISRC with the distributor before researching category-level targets."
]},
 {title:"Evidence ledger and provenance",accent:"teal",body:a.evidenceLabels.map(x=>(({OBSERVED:"Measured from the uploaded master",RECOGNIZED:"Returned by an external identification source",RECONCILED:"Matched across independent sources",INFERRED:"Analytical hypothesis — not confirmed by external records","INDUSTRY PRACTICE":"General industry guidance"} as Record<string,string>)[x.label]??"Evidence item")+" — "+professionalEvidenceLanguage(x.claim)+" [Source: "+x.source+"]")},
 {title:"Sonic DNA and technical profile",accent:"blue",body:["AUDIT EXECUTION MODE: "+(i.executionMode==="dsp_link"?"METADATA-ONLY — no uploaded master was analysed; Sonic DNA measurements are not claimed.":i.executionMode==="combined"?"COMBINED — uploaded master measurements are separate from DSP catalogue records.":i.executionMode==="master"?"UPLOADED MASTER — direct signal measurements are derived from the submitted audio.":sourceCombinationLabel),...sonicDnaBody]},
 ...(i.realMasterContract? [{
  title:"Master evidence contract and provenance",accent:"teal" as const,
  body:[
   "SOURCE FILE: "+safeSourceFileLabel(i.realMasterContract.source.sourceAudioPath),
   "SOURCE SHA-256: "+i.realMasterContract.source.sha256,
   "SOURCE MIME / SIZE: "+i.realMasterContract.source.mimeType+" / "+i.realMasterContract.source.byteLength+" bytes",
   ...i.realMasterContract.directSignalMeasurements.map((m)=>executiveMetricLabel(m.name)+": "+(m.status==="measured"?text(m.value)+" "+m.unit+"; method: "+executiveMethodLabel(m.method)+"; measured: "+m.measuredAt:"Not reported as a confirmed measurement; "+m.diagnostics.map((d)=>executiveDiagnosticMessage(d.code,d.message,m.name)).join("; "))),
   ...(i.realMasterContract.provisionalPredictions??[]).map((p)=>"PROVISIONAL "+(p.name==="audio_mood"?"MOOD DIRECTION":"ENERGY DIRECTION")+": "+p.label+" (exploratory; confirm by listening)."),
   
   ...(i.realMasterContract.externalRecords??[]).map((r)=>r.status==="verified"
     ?"EXTERNAL RECORD: "+r.provider+" / "+r.recordId+"; retrieved: "+r.retrievedAt+"; fields: "+Object.keys(r.fields).join(", ")+"; field provenance: "+Object.entries(r.fieldProvenance).map(([field,p])=>field+"="+p.provider+"/"+p.recordId+"@"+p.retrievedAt).join(", ")
     :"EXTERNAL RECORD UNAVAILABLE: "+r.provider+" — "+executiveDiagnosticMessage(r.reasonCode,r.diagnostic.message)),
   ...(i.realMasterContract.pipelineDiagnostics??[]).map((d)=>"PIPELINE LIMITATION: "+executiveDiagnosticMessage(d.code,d.message)),
   "Provenance rule: direct signal measurements are observed from the uploaded master; catalogue records are provider-returned and do not establish streams, listeners, revenue or demand."
  ]
 }] : []),
 {title:"Creative identity and A&R positioning",accent:"violet",body:["Provider-backed genre evidence: "+primaryGenre+(genreSources.length?"; contributing sources: "+genreSources.join(", "):""),(a.creativeIdentity?.trim().replace(/automated classification model has abstained/gi,"")||"No creative identity statement is confirmed. Request an artist-approved bio, creative point of view, goals and wider repertoire; do not infer artist identity from one recording."),"Primary lane: "+(a.aAndRPositioning.primaryLane?.trim()||"No artist-level positioning is confirmed. Request the approved artist proposition and wider repertoire before defining a lane."),"Adjacent lanes: "+(a.aAndRPositioning.adjacentLanes.length?a.aAndRPositioning.adjacentLanes.join(", "):"No adjacent lane is established. Compare wider repertoire with verified reference recordings after artist briefing and human listening."),
 ...(playlistCandidateLines.length?["DSP playlist candidates aligned to the confirmed genre/adjacent lanes:",...playlistCandidateLines]:["No aligned DSP playlist candidates are currently available from the configured catalogue search APIs."]),
 playlistMoodSummary,
 (a.aAndRPositioning.rationale?.trim()||"No positioning rationale was supplied. Request artist-approved goals and creative proposition, then document the evidence behind any lane hypothesis.")]} ,
 {title:"SWOT analysis",accent:"teal",body:buildSwotSmartLines(i).filter(line=>!/^Days\\s+\\d+/i.test(line))},
 {title:"Evidence-derived scorecard",accent:"blue",body:[score("Tempo and lane fit",a.scorecard.tempoLaneFit),score("Rhythmic consistency",a.scorecard.rhythmicConsistency),score("RMS-envelope spread (internal proxy) and RMS signal level",a.scorecard.dynamicRangeLoudness),score("Metadata completeness",a.scorecard.metadataCompleteness),score("Release readiness",a.scorecard.releaseReadiness)]},
 {title:"Human listening checklist (unscored)",accent:"violet",body:a.humanListeningChecklist.length?a.humanListeningChecklist:["Complete a time-coded human listening review of the hook, vocal/instrument distinction, provisional section boundaries, transitions and ending; retain uncertain findings as provisional."]},
 {title:"Production and arrangement guidance",accent:"teal",body:!hasAudio
  ?["No uploaded master was available, so production and arrangement observations are withheld. Submit the approved master for signal analysis and time-coded listening review."]
  :[
   ...[a.productionArrangementGuidance,...a.listeningChecks].filter(value=>Boolean(String(value??"").trim())&&!isUnsupportedInstrumentPrescription(value)),
   ...(![a.productionArrangementGuidance,...a.listeningChecks].some(value=>Boolean(String(value??"").trim())&&!isUnsupportedInstrumentPrescription(value))?["No track-specific production guidance is supported. Review mix translation, vocal/instrument balance, dynamics and delivery specifications with a qualified engineer; do not infer quality from spectral measurements."]:[])
  ]},
 {title:"Comparable lanes and listening references",accent:"violet",body:hasArtistDevelopmentEvidence(i.evidence)
  ?["Analytical hypotheses — comparisons have not been checked against external records",a.laneHypothesis,...a.referencesToVerify,a.verificationMethod]
  :["No artist repertoire, goals or comparable-research brief was supplied. Request an approved bio and wider repertoire, then select verified reference recordings for human comparison."]},
 {title:"Promotion plan",accent:"coral",body:!hasArtistDevelopmentEvidence(i.evidence)
  ?["No campaign is authorised. Request an artist-approved objective, audience context, rights-cleared assets, resources and accountable role assignments; prepare internal research only until approved."]
  :[
   ...(!hasPostReleaseSourceContext(i)&&a.promotionPlan.preRelease?.trim()?[a.promotionPlan.preRelease]:[]),
   ...(!hasPostReleaseSourceContext(i)&&a.promotionPlan.releaseWindow?.trim()?[a.promotionPlan.releaseWindow]:[]),
   ...(hasPostReleaseSourceContext(i)&&a.promotionPlan.postRelease?.trim()?[a.promotionPlan.postRelease]:[]),
   "Content concepts: "+(a.promotionPlan.contentIdeas.filter(value=>!isLyricRecommendation(value)).length?a.promotionPlan.contentIdeas.filter(value=>!isLyricRecommendation(value)).join(" • "):"No visual concept is approved. Request artist visual direction, campaign brief and rights-cleared assets before commissioning content."),
   "Pitch angles: "+(a.promotionPlan.pitchingAngles.filter(value=>!isLyricRecommendation(value)).length?a.promotionPlan.pitchingAngles.filter(value=>!isLyricRecommendation(value)).join(" • "):"No pitch angle is approved. Confirm recording identity, rights, artist positioning and a human-reviewed excerpt before drafting source-backed pitch copy.")
  ]},
 {title:"Curator campaign and target review",accent:"coral",body:curatorCampaignBody},
 {title:"Label and partner fit",accent:"blue",body:hasArtistDevelopmentEvidence(i.evidence)?[
  ...[a.labelPartnerFit.partnerProfile,...a.labelPartnerFit.criteriaToDemonstrate,a.labelPartnerFit.diligenceBeforeContact].filter(value=>Boolean(String(value??"").trim())),
  ...(!a.labelPartnerFit.partnerProfile?.trim()&&!a.labelPartnerFit.criteriaToDemonstrate.length&&!a.labelPartnerFit.diligenceBeforeContact?.trim()?["No partner-fit assessment is supported. Define artist objectives, catalogue fit, partner capabilities, rights requirements and diligence criteria before outreach."]:[])
 ]:["No artist career-stage, goals, repertoire, team or audience evidence was supplied. Request an approved artist profile and diligence brief before recommending a label or partner."]},
 {title:"30 / 60 / 90-day execution plan",accent:"violet",body:hasArtistDevelopmentEvidence(i.evidence)?[
  "DAYS 01–30 — "+(a.executionPlan.days30?.trim()||"Complete this phase with a role owner, deliverable, evidence requirement, success measure, deadline, dependency and go/hold gate before activation."),
  "DAYS 31–60 — "+(a.executionPlan.days60?.trim()||"Complete this phase with a role owner, deliverable, evidence requirement, success measure, deadline, dependency and go/hold gate before activation."),
  "DAYS 61–90 — "+(a.executionPlan.days90?.trim()||"Complete this phase with a role owner, deliverable, evidence requirement, success measure, deadline, dependency and go/hold gate before activation.")
 ]:["Request artist-approved objectives, assign A&R/rights/campaign roles, and build distinct 30/60/90-day deliverables with evidence, success measures, deadlines, dependencies and go/hold gates."]},
 ...(i.marketPlacement?[
 {title:"Executive market placement and DSP targeting",accent:"blue" as const,body:[
  ...(i.marketPlacement.playlistPresence.length?["EXISTING ISRC PRESENCE — not an outreach prospect",...i.marketPlacement.playlistPresence.map((target)=>target.provider+" — "+target.name+" — exact ISRC present — "+target.matchBasis.join("; ")+" — retrieved "+val(target.retrievedAt))]:[]),
  ...(i.marketPlacement.playlistTargets.length?["TARGET SHORTLIST — membership not confirmed",...i.marketPlacement.playlistTargets.map((target)=>"TARGET "+target.rank+" — "+target.provider+" — "+target.name+" — priority "+target.priorityScore+"/85 — "+(target.matchStatus==="membership_unverified"?"membership not confirmed":target.matchStatus.replace(/_/g," "))+" — "+target.matchBasis.join("; ")+" — retrieved "+val(target.retrievedAt))]:["No outreach shortlist candidates are available from the configured provider results."]),
  "Targeting rule: exact ISRC presence ranks ahead of genre/mood similarity; priority scores are ordering aids, not placement probabilities.",
  "Acoustic similarity: "+i.marketPlacement.acousticSimilarity.reason,
  "Playlist limitations: candidates do not establish curator interest, editorial acceptance, placement, audience size or commercial performance."
 ]},
 {title:"Territory prioritization",accent:"teal" as const,body:[
  i.marketPlacement.territoryPriorities.status==="available"?"SOURCE: "+i.marketPlacement.territoryPriorities.provider+" — metric "+i.marketPlacement.territoryPriorities.metric+" — period "+i.marketPlacement.territoryPriorities.reportingPeriod+" — retrieved "+i.marketPlacement.territoryPriorities.retrievedAt:i.marketPlacement.territoryPriorities.reason,
  ...i.marketPlacement.territoryPriorities.territories.map((territory,index)=>(index+1)+". "+territory.countryCode+" — "+territory.value+" "+i.marketPlacement!.territoryPriorities.metric),
  "Territory rankings are not inferred from artist location, genre popularity or catalogue presence."
 ]},
 {title:"Timestamped short-form edit candidates",accent:"violet" as const,body:[
  ...(i.marketPlacement.shortFormHooks.segments.length?i.marketPlacement.shortFormHooks.segments.map((segment,index)=>"EDIT CANDIDATE "+(index+1)+" — "+segment.startSeconds.toFixed(2)+"s to "+segment.endSeconds.toFixed(2)+"s — relative signal priority "+segment.score+"/100 — "+segment.signals.join(", ")):["No timestamped excerpt candidates are available: "+i.marketPlacement.shortFormHooks.limitations[0]]),
  "Method: "+i.marketPlacement.shortFormHooks.method,
  ...i.marketPlacement.shortFormHooks.limitations
 ]},
 {title:"DJ, club and sync channel feasibility",accent:"coral" as const,body:[
  "DJ — "+i.marketPlacement.positioning.dj.status.toUpperCase()+" — "+i.marketPlacement.positioning.dj.reason,
  ...i.marketPlacement.positioning.dj.basis.map((item)=>"DJ evidence: "+item),
  ...i.marketPlacement.positioning.dj.limitations,
  "CLUB — "+i.marketPlacement.positioning.club.status.toUpperCase()+" — "+i.marketPlacement.positioning.club.reason,
  ...i.marketPlacement.positioning.club.basis.map((item)=>"Club evidence: "+item),
  ...i.marketPlacement.positioning.club.limitations,
  "SYNC — "+i.marketPlacement.positioning.sync.status.toUpperCase()+" — "+i.marketPlacement.positioning.sync.reason,
  ...i.marketPlacement.positioning.sync.basis.map((item)=>"Sync gate: "+item),
  ...i.marketPlacement.positioning.sync.limitations
 ]},
 ...(hasCurrentCampaignBrief(e)?[{title:"360-degree marketing rollout",accent:"blue" as const,body:[
  ...i.marketPlacement.rollout.flatMap((phase)=>[phase.phase.replace(/_/g," ").toUpperCase(),...phase.actions,...phase.gates.map((gate)=>"GATE: "+gate)]),
  ...i.marketPlacement.globalLimitations
 ]}]:[])
 ]:[]),
 {title:"Commercial evidence, measurement and decision gates",accent:"blue",body:[
   catalogPopularityEvidenceLine(e),"Audience telemetry: "+val(e.audienceTelemetry),
   ...(hasArtistDevelopmentEvidence(e)?["DECISION RECORD",...(a.releaseStrategy.recommendation.trim()?[a.releaseStrategy.recommendation]:[]),...a.releaseStrategy.priorities.map((p,n)=>"Priority "+(n+1)+": "+p)]:["No artist-level release strategy is approved. Request the artist objectives, repertoire, rights status, target audience and resource plan before committing campaign activity."]),
   "Evidence gaps: "+a.evidenceGaps.join(" "),"Limitations: "+a.limitations.join(" ")
  ]}
 ];
 return output.map((section)=>({...section,body:section.body.map(professionalEvidenceLanguage).filter((paragraph)=>paragraph.trim().length>0)}));
}
export function chartLayoutIssuesForReport(input:AuditReportInput):string[]{
 const issues:string[]=[];for(const section of sections(input)){for(const panel of chartsForSection(input,section.title)){issues.push(...chartPanelLayoutErrors(panel.kind??"bars",panel.rows,M,TOP,chartPanelHeight(panel.kind,panel.rows)));}}return issues;
}
export function planAuditReportPages(input:AuditReportInput,tier:AuditReportTier):ReportPagePlan[]{const all=sections(input);return (tier==="sample"?all.slice(0,8):all).map(s=>({title:s.title,text:s.body}));}
export async function generateAuditReport(input:AuditReportInput,tier:AuditReportTier,signal?:AbortSignal):Promise<Uint8Array>{
 signal?.throwIfAborted();
 const pdf=await PDFDocument.create(),fonts=await loadReportFonts(pdf);
 signal?.throwIfAborted();
 cover(pdf,input,fonts);
 const selected=tier==="sample"?sections(input).slice(0,8):sections(input);
 const estimatedHeight=selected.reduce((total,section)=>{
  const titleHeight=wrap(section.title,fonts.bold,19.5,W-2*M-34).length*25+10;
  const bodyHeight=section.body.reduce((sum,para)=>{
   const size=para===para.toUpperCase()&&para.length<100?8:9.7,lineHeight=size*1.4;
   const lineCount=wrap(para,fonts.regular,size,W-2*M-16).length;
   const perPage=Math.max(1,Math.floor((AVAILABLE-50)/lineHeight));
   return sum+lineCount*lineHeight+Math.ceil(lineCount/perPage)*8;
  },0);
  return total+titleHeight+bodyHeight+12;
 },0);
 const chartAllowance=selected.reduce((n,section)=>n+chartsForSection(input,section.title).reduce((sum,p)=>sum+chartPanelHeight(p.kind,p.rows)+14,0),0);
 const totalEstimatedHeight=estimatedHeight+chartAllowance;
 const plannedPages=Math.max(1,Math.ceil(totalEstimatedHeight/(AVAILABLE*.9)));
 if(plannedPages>18)console.warn("[report-layout] Estimated report body exceeds the preferred page plan:",plannedPages);
 let pageNo=1,page=pdf.addPage([W,H]),y=TOP,rects:ReportRect[]=[];
 header(page,"Audit findings",pageNo,fonts,C.blue,input.evidence.fixture===true);
 const chromeRects=():ReportRect[]=>[{x:M,y:H-44,width:220,height:10,id:"header-brand"},{x:M,y:H-64,width:W-2*M,height:8,id:"header-title"},{x:M,y:H-68,width:W-2*M,height:0.7,id:"header-rule"},{x:M,y:43,width:W-2*M,height:0.7,id:"footer-rule"},{x:M,y:25,width:250,height:10,id:"footer-text"},{x:W-M-18,y:25,width:18,height:10,id:"footer-page-number"}];
 const validate=(checkDensity=true)=>{const layout=checkLayout([...chromeRects(),...rects]);if(!layout.ok)console.warn("[report-layout] Page "+pageNo+" layout warnings:",layout.errors);if(!checkDensity)return;const density=checkPageDensity(rects);if(!density.ok||1-density.emptyRatio<.6)console.warn("[report-layout] Page "+pageNo+" content occupancy is below the 60% minimum target ("+Math.round((1-density.emptyRatio)*100)+"%).");};
 const nextPage=(title:string,accent:typeof C[keyof typeof C],checkDensity=true)=>{validate(checkDensity);pageNo++;page=pdf.addPage([W,H]);header(page,title,pageNo,fonts,accent,input.evidence.fixture===true);y=TOP;rects=[];};
 for(let si=0;si<selected.length;si++){
  const section=selected[si],accent=C[section.accent],titleLines=wrap(section.title,fonts.bold,19.5,W-2*M-34),titleH=titleLines.length*25+10;
  const sonicBlock=section.title==="Sonic DNA and technical profile";
  const keepTogetherCount=section.title==="Curator campaign and target review"?Math.min(3,section.body.length)
    :section.title==="Creative identity and A&R positioning"?Math.min(4,section.body.length)
    :section.title==="Human listening checklist (unscored)"?Math.min(5,section.body.length)
    :chartsForSection(input,section.title).length?Math.min(2,section.body.length):Math.min(1,section.body.length);
  const openingHeight=section.body.slice(0,keepTogetherCount).reduce((sum,para)=>{
   const size=para===para.toUpperCase()&&para.length<100?8:9.7;
   return sum+wrap(para,fonts.regular,size,W-2*M-16).length*size*1.4+8;
  },0);
  const sonicHeight=sonicBlock?section.body.reduce((sum,p)=>{const size=p===p.toUpperCase()&&p.length<100?8:9.7;return sum+wrap(p,fonts.regular,size,W-2*M-16).length*size*1.4+8;},0):0;
  // Keep the section heading with its opening two paragraphs when possible, preventing
  // a heading/first-paragraph orphan while still allowing genuinely long sections to flow.
  if(y-titleH-openingHeight<BOTTOM+30||(sonicBlock&&y-titleH-sonicHeight<BOTTOM+45))nextPage(section.title,accent);
  const titleRect={x:M,y:y-titleH,width:W-2*M,height:titleH,id:"section-title-"+si};rects.push(titleRect);
  drawPublicText(page,String(si+1).padStart(2,"0"),{x:M,y:y-2,size:8,font:fonts.bold,color:accent});
  let ty=y;for(const line of titleLines){drawPublicText(page,line,{x:M+34,y:ty,size:19.5,font:fonts.bold,color:C.navy});ty-=25;}y=ty-10;
  for(let pi=0;pi<section.body.length;pi++){
   const para=section.body[pi],size=para===para.toUpperCase()&&para.length<100?8:(section.title==="Decision record and evidence gates"?9.0:9.7);
   const lines=wrap(para,fonts.regular,size,W-2*M-16),lineHeight=size*(section.title==="Decision record and evidence gates"?1.2:1.4);
   let offset=0,chunk=0;
   while(offset<lines.length){
    let capacity=Math.floor((y-BOTTOM-8)/lineHeight);
    if(capacity<1){nextPage(section.title,accent);capacity=Math.floor((y-BOTTOM-8)/lineHeight);}
    const paragraphGap=section.title==="Decision record and evidence gates"?3:8;
    const fullParagraphHeight=lines.length*lineHeight+paragraphGap;
    if(offset===0&&fullParagraphHeight<=AVAILABLE&&fullParagraphHeight>y-BOTTOM-8){nextPage(section.title,accent);capacity=Math.floor((y-BOTTOM-8)/lineHeight);}
    const count=Math.min(capacity,lines.length-offset),height=count*lineHeight+paragraphGap;
    const r={x:M,y:y-height,width:W-2*M,height,id:"section-"+si+"-paragraph-"+pi+"-part-"+chunk};rects.push(r);

    for(let li=0;li<count;li++){
      const line=lines[offset+li],spotifyAttribution=(offset+li===0&&line==="SPOTIFY PLAYLIST RESULTS")||(offset+li===0&&/^AVAILABLE PLAYLIST/.test(line)&&/ - Spotify$/.test(line));
      const textX=M+(spotifyAttribution?31:8);
      if(spotifyAttribution)drawSpotifyMark(page,M+8,y-li*lineHeight-4,18);
      if(fonts.regular.widthOfTextAtSize(line,size)>W-textX-M+.01)console.warn("[report-layout] Text width overflow:",r.id);
      drawPublicText(page,line,{x:textX,y:y-li*lineHeight,size,font:fonts.regular,color:size<9?accent:C.ink});
     }
    y-=height;offset+=count;chunk++;
    if(offset<lines.length)nextPage(section.title,accent);
   }
  }
  for(const panel of chartsForSection(input,section.title)){
   const panelHeight=chartPanelHeight(panel.kind,panel.rows);
   const layoutIssues=chartPanelLayoutErrors(panel.kind??"bars",panel.rows,M,y-8,panelHeight);if(layoutIssues.length)console.warn("[report-layout] Chart layout warnings:",layoutIssues);
   // Keep the chart on this page whenever its complete card clears the footer; low page fill alone is not a reason to orphan it.
   if(y-8-panelHeight<BOTTOM+45){
    nextPage(section.title,accent,false);
    const visualHeading=wrap(section.title,fonts.bold,14,W-2*M-20);
    visualHeading.forEach((part,index)=>drawPublicText(page,part,{x:M+8,y:TOP-20-index*18,size:14,font:fonts.bold,color:accent}));
    drawPublicText(page,"Visual summary of the evidence and recommendations in this section.",{x:M+8,y:TOP-20-visualHeading.length*18,size:9.7,font:fonts.regular,color:C.muted});
    rects.push({x:M+8,y:TOP-20-visualHeading.length*18-5,width:W-2*M-16,height:visualHeading.length*18+30,id:"chart-context-"+si});
    y=TOP-20-visualHeading.length*18-35;
   }
   const panelTop=y-8;
   drawChartPanel(page,{...panel,fixture:input.evidence.fixture===true,y:panelTop},fonts.regular,fonts.bold);
   rects.push({x:M,y:panelTop-panelHeight,width:W-2*M,height:panelHeight,id:"chart-"+si+"-"+panel.title.replace(/\s+/g,"-")});
   y=panelTop-panelHeight-14;
  }
  y-=12;
 }
 // Render the same decision context on either notes path. Long summaries continue
 // across context pages; the editable notes field remains a single widget on the final page.
 const form=pdf.getForm(),field=form.createTextField("ar_notes");field.enableMultiline();
 const decisionContext=buildArNotesDecisionContext(input);
 const allSummaryLines=wrap(decisionContext.summary,fonts.regular,8.2,W-2*M-28);
 const drawDecisionContext=(target:PDFPage,topY:number,shouldDraw=true,summaryLines=allSummaryLines,includePrompts=true):{rects:ReportRect[];bottom:number}=>{
  const cardHeight=50+summaryLines.length*11,cardBottom=topY-cardHeight;
  if(shouldDraw){
   target.drawRectangle({x:M,y:cardBottom,width:W-2*M,height:cardHeight,color:C.paper,borderColor:C.line,borderWidth:.7});
   drawPublicText(target,decisionContext.heading,{x:M+14,y:topY-14,size:7,font:fonts.bold,color:C.violet});
   drawPublicText(target,decisionContext.verdict,{x:M+14,y:topY-36,size:12,font:fonts.bold,color:C.navy});
  }
  let summaryY=topY-54;
  for(const line of summaryLines){if(shouldDraw)drawPublicText(target,line,{x:M+14,y:summaryY,size:8.2,font:fonts.regular,color:C.ink});summaryY-=11;}
  const rects:ReportRect[]=[{x:M,y:cardBottom,width:W-2*M,height:cardHeight,id:"decision-context"}];
  if(!includePrompts)return {rects,bottom:cardBottom};
  const promptsTitleY=cardBottom-18;
  if(shouldDraw)drawPublicText(target,"REVIEW PROMPTS",{x:M,y:promptsTitleY,size:7,font:fonts.bold,color:C.violet});
  rects.push({x:M,y:promptsTitleY-3,width:220,height:10,id:"review-prompts-title"});
  let promptY=promptsTitleY-17,bottom=promptY;
  for(let index=0;index<decisionContext.prompts.length;index++){
   const lines=wrap(decisionContext.prompts[index],fonts.regular,7.5,W-2*M-24);
   const height=lines.length*10;
   for(let line=0;line<lines.length;line++)if(shouldDraw)drawPublicText(target,(line===0?"- ":"  ")+lines[line],{x:M+8,y:promptY-line*10,size:7.5,font:fonts.regular,color:C.muted});
   rects.push({x:M+8,y:promptY-height+2,width:W-2*M-16,height:height,id:"review-prompt-"+index});
   bottom=Math.min(bottom,promptY-height+2);
   promptY-=height+4;
  }
  return {rects,bottom};
 };
 const notesFieldBottom=BOTTOM+12,notesTitleY=y-18,notesSubtitleY=notesTitleY-25;
 const inlineContextTop=notesSubtitleY-32;
 const inlineLayout=drawDecisionContext(page,inlineContextTop,false,allSummaryLines,true);
 const inlineFieldTop=inlineLayout.bottom-18;
 const inlineNotesHeight=inlineFieldTop-notesFieldBottom;
 if(inlineNotesHeight>=180){
  const inlineContext=drawDecisionContext(page,inlineContextTop,true,allSummaryLines,true);
  drawPublicText(page,"A&R NOTES",{x:M,y:notesTitleY,size:16,font:fonts.bold,color:C.violet});
  drawPublicText(page,"Private working notes — editable field",{x:M,y:notesSubtitleY,size:8.5,font:fonts.regular,color:C.muted});
  field.addToPage(page,{x:M,y:notesFieldBottom,width:W-2*M,height:inlineNotesHeight,borderWidth:1,borderColor:C.violet,backgroundColor:C.white});
  field.setFontSize(9);field.updateAppearances(fonts.regular);
  rects.push(
   {x:M,y:notesTitleY-4,width:220,height:20,id:"notes-title"},
   {x:M,y:notesSubtitleY-3,width:300,height:12,id:"notes-subtitle"},
   ...inlineContext.rects,
   {x:M,y:notesFieldBottom,width:W-2*M,height:inlineNotesHeight,id:"A&R notes field"}
  );
  validate();
 }else{
  // A compact continuation marker fills the intentional transition space and tells readers
  // exactly where the complete decision context and editable notes field continue.
  if(y-BOTTOM>=70){
   const markerText="A&R NOTES CONTINUE — decision context, review prompts and editable working field follow on the next page.";
   const markerY=y-58;
   page.drawRectangle({x:M,y:markerY,width:W-2*M,height:46,color:C.paper,borderColor:C.line,borderWidth:.7});
   const markerLines=wrap(markerText,fonts.regular,8,W-2*M-24);
   markerLines.forEach((line,index)=>drawPublicText(page,line,{x:M+12,y:markerY+29-index*11,size:8,font:fonts.regular,color:C.navy}));
   rects.push({x:M,y:markerY,width:W-2*M,height:46,id:"notes-continuation-marker"});
  }
  // This final body page intentionally hands off to a dedicated notes section;
  // the density heuristic is applied to the following notes pages instead.
  validate(false);
  // Keep at most 42 summary lines on continuation pages and at most 16 on the final
  // notes page, leaving room for all prompts and a meaningful editable field.
  const summaryChunks=paginateArNotesSummary(allSummaryLines);
  for(let chunkIndex=0;chunkIndex<summaryChunks.length;chunkIndex++){
   const isLast=chunkIndex===summaryChunks.length-1;
   const notes=pdf.addPage([W,H]);pageNo++;
   header(notes,chunkIndex===0?"A&R notes":"A&R notes continued",pageNo,fonts,C.violet,input.evidence.fixture===true);
   drawPublicText(notes,"A&R NOTES",{x:M,y:TOP,size:20,font:fonts.bold,color:C.navy});
   drawPublicText(notes,chunkIndex===0?"Private working notes — editable field":"DECISION CONTEXT — CONTINUED",{x:M,y:TOP-27,size:9,font:fonts.regular,color:C.muted});
   const notesContext=drawDecisionContext(notes,TOP-105,true,summaryChunks[chunkIndex],isLast);
   const noteRects:ReportRect[]=[
    {x:M,y:TOP-4,width:220,height:24,id:"notes-title"},
    {x:M,y:TOP-32,width:300,height:14,id:"notes-subtitle"},
    ...notesContext.rects
   ];
   if(isLast){
    const notesFieldY=145,notesFieldTop=notesContext.bottom-18,rawNotesFieldHeight=notesFieldTop-notesFieldY,notesFieldHeight=Math.max(80,rawNotesFieldHeight);
    if(rawNotesFieldHeight<160)console.warn("[report-layout] A&R Notes field is below the preferred height:",rawNotesFieldHeight);
    field.addToPage(notes,{x:M,y:notesFieldY,width:W-2*M,height:notesFieldHeight,borderWidth:1,borderColor:C.violet,backgroundColor:C.white});
    field.setFontSize(9);field.updateAppearances(fonts.regular);
    noteRects.push({x:M,y:notesFieldY,width:W-2*M,height:notesFieldHeight,id:"A&R notes field"});
   }
   const notesCheck=checkLayout([...chromeRects(),...noteRects]);if(!notesCheck.ok)console.warn("[report-layout] A&R Notes layout warnings:",notesCheck.errors);
   const notesDensity=checkPageDensity(noteRects);if(!notesDensity.ok)console.warn("[report-layout] A&R Notes page density is below the preferred threshold.");
  }
 }
 if(tier==="full"&&pdf.getPageCount()<10)console.warn("[report-layout] Full report is below the preferred 10-page target:",pdf.getPageCount());
 if(pdf.getPageCount()>20)console.warn("[report-layout] Report exceeds the preferred 20-page target:",pdf.getPageCount());
 signal?.throwIfAborted();
 const bytes=await pdf.save();
 signal?.throwIfAborted();
 return bytes;
}
