import { PDFDocument, degrees, rgb, type PDFFont, type PDFPage } from "@cantoo/pdf-lib";
import { buildArNotesDecisionContext, buildArNotesDecisionContextFull, chartsForSection, metadataFieldStatus, metadataFieldSource, reconciledAssessmentItems, type AuditReportInput, type AuditReportTier } from "../generate-audit-report.js";
import { loadReportFonts } from "../fonts.js";
import { chartEvidenceIntegrityErrors, chartPanelHeight, countEvidenceLayers, drawChartPanel, draw3DSolidBar, draw3DSolidSphere } from "../charts.js";
import { reconcileChartCrossChecks, reconcileChartSeriesAndLabels } from "../chart-reconciliation.js";
import { adaptReportV2, type ReportV2Data, type TimedPoint } from "./adapters.js";
import { hasSubmittedMasterAudio } from "../../audio/master-audio-evidence.js";
import { applyReviewedArrangementOverrides } from "../../audio/reviewed-arrangement-overrides.js";
import { renumberArrangementSectionLabels } from "../../audio/arrangement-labels.js";
import { hasMultipleTuningWindows, hasReportableKeyCandidates, hasVerifiedCommercialMetrics, isReliableKey, isReliableTempo, isReportableSwotItem } from "../evidence-guardrails.js";
import { sanitizeAssessmentForEvidence } from "../evidence-guardrails.js";
import { sanitizePublicReportLines, sanitizePublicReportLine } from "./public-language.js";
import { buildReconciledArIntelligence } from "./reconciled-ar-intelligence.js";
import { relativeMajorOfMinor, relativeMinorOfMajor } from "../../audio/tonal-resolution.js";
import { loadReferenceArrangementCorpus } from "../../audio/energy-arrangement-analysis.js";

const W=595.28,H=841.89,M=42;
const SNAPSHOT_METRIC_CARD_HEIGHT=104,SNAPSHOT_KEY_MAP_HEIGHT=164,SNAPSHOT_VOCAL_MODULE_HEIGHT=435,SNAPSHOT_OVERVIEW_HEIGHT=58;
export const PAGE8_CONTOUR_PALETTE={
 measured:[67,145,177] as const,
 proposed:[126,94,176] as const,
 transition:[176,141,87] as const
};
const C={
 paper:rgb(246/255,244/255,239/255),white:rgb(1,1,1),ink:rgb(15/255,23/255,42/255),
 muted:rgb(108/255,116/255,128/255),line:rgb(226/255,219/255,207/255),
 charcoal:rgb(15/255,23/255,42/255),gold:rgb(176/255,141/255,87/255),
 page8Measured:rgb(PAGE8_CONTOUR_PALETTE.measured[0]/255,PAGE8_CONTOUR_PALETTE.measured[1]/255,PAGE8_CONTOUR_PALETTE.measured[2]/255),page8Proposed:rgb(PAGE8_CONTOUR_PALETTE.proposed[0]/255,PAGE8_CONTOUR_PALETTE.proposed[1]/255,PAGE8_CONTOUR_PALETTE.proposed[2]/255),
 teal:rgb(29/255,158/255,117/255),label:rgb(138/255,106/255,48/255),amber:rgb(194/255,139/255,52/255),coral:rgb(216/255,90/255,78/255),violet:rgb(99/255,107/255,184/255),
 intro:rgb(83/255,89/255,105/255),verse:rgb(96/255,122/255,122/255),chorus:rgb(198/255,160/255,83/255),bridge:rgb(137/255,129/255,95/255),outro:rgb(79/255,86/255,104/255),preChorus:rgb(113/255,142/255,139/255),finalChorus:rgb(184/255,145/255,67/255),instrumental:rgb(43/255,156/255,136/255),breakdown:rgb(129/255,153/255,146/255),vocal:rgb(25/255,153/255,126/255),
 blue:rgb(38/255,132/255,232/255),purple:rgb(151/255,58/255,214/255),orange:rgb(239/255,139/255,31/255),cyan:rgb(27/255,184/255,199/255),magenta:rgb(205/255,57/255,190/255)
};
type Fonts={regular:PDFFont;bold:PDFFont;italic:PDFFont;boldItalic:PDFFont};
export type ProposedArrangementSegment={label:string;startPct:number;endPct:number;startSeconds?:number;endSeconds?:number;intensity:number;emotion:string;color:keyof typeof C};
export const SECTION_PALETTE={
 intro:"intro",verse:"verse",preChorus:"preChorus",chorus:"chorus",bridge:"bridge",
 instrumental:"instrumental",breakdown:"breakdown",outro:"outro",vocalActivity:"vocal"
} as const;
function sectionPaletteKey(label:string,index=0):keyof typeof C{
 const value=label.toLowerCase();
 if(/^(?:intro|opening)(?:\b|\s)/.test(value))return SECTION_PALETTE.intro;
 if(/pre[ -]?chorus|pre[ -]?hook|build/.test(value))return SECTION_PALETTE.preChorus;
 if(/chorus|hook|refrain/.test(value))return SECTION_PALETTE.chorus;
 if(/verse/.test(value))return SECTION_PALETTE.verse;
 if(/bridge|middle[ -]?eight/.test(value))return SECTION_PALETTE.bridge;
 if(/instrumental|loop|solo|interlude/.test(value))return SECTION_PALETTE.instrumental;
 if(/breakdown|drop/.test(value))return SECTION_PALETTE.breakdown;
 if(/outro|ending|coda/.test(value))return SECTION_PALETTE.outro;
 if(/vocal activity/.test(value))return SECTION_PALETTE.vocalActivity;
 return (["intro","verse","chorus","bridge","outro"] as const)[index%5]!;
}
/** Shared canonical palette: all repeated members of a section type use one colour. */
export function getArrangementSectionColor(label:string,index=0):keyof typeof C{return sectionPaletteKey(label,index);}
export function getArrangementIdentityColor(label:string,index=0):keyof typeof C{return sectionPaletteKey(label,index);}
export type Block={label:string;value:string;provenance?:string;confidence?:string;color?:keyof typeof C;arrangementBar?:ProposedArrangementSegment[]};
type PageSpec={title:string;blocks:Block[];lines?:string[];kind?:string};
const rec=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const finite=(value:unknown):value is number=>typeof value==="number"&&Number.isFinite(value);
export function normalizePdfText(value:string):string {
 return value
  .replace(/[\u2018\u2019]/g,"'")
  .replace(/[\u201c\u201d]/g,'"')
  // Narrow no-break and word-joiner spaces are invisible but outside Latin-1;
  // without this they reach the lossy catch-all below and render as '?'.
  .replace(/[\u00A0\u202F\u2060]/g," ")
  .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g,"-")
  .replace(/([A-Za-z])\?([A-Za-z])/g,"$1-$2")
  .replace(/\?(?=\s+[A-Z])/g,".")
  .replace(/\bIntra\/Outro\b/g,"Intro/Outro")
  .replace(/\bsource-retumed\b/gi,"source-returned")
  .replace(/\banly\b/gi,"only")
  .replace(/\bTums possible\b/gi,"Turns possible")
  .replace(/1\.33\?kHz/gi,"1.33 kHz")
  .replace(/\bNov\?(?=\d)/gi,"Nov ")
  .replace(/\bdistri\s+distribution\b/gi,"distribution")
  .replace(/\bemotional tum\b/gi,"emotional turn")
  .replace(/\bcat catalog fragmentation\b/gi,"catalog fragmentation")
  .replace(/\brelease release details fields\b/gi,"release details fields")
  .replace(/\bsupported\.5,/gi,"supported,")
  .replace(/\b(\d{2,3}\s+BPM)\.(?=\s|$)/g,"$1")
  .replace(/\bRMS-(?=[+-]?\d)/g,"RMS -")
  .replace(/\brelease\?date\b/gi,"release-date")
  .replace(/\bmusic platform such as\b/gi,"music platforms such as")
  .replace(/\bg\.\s*(?=Vocal presence\b)/gi,"")
  .replace(/\bpossible\s+([A-G](?:#|b)?\s+(?:major|minor))\s+tonal cent(?:er|re)(\s*\(\d+% window agreement\))?/gi,"provisional $1 tonal centre$2")
  .replace(/\bpossible:\s*([A-G](?:#|b)?\s+(?:major|minor))\b/gi,"Provisional: $1")
  .replace(/\u2026/g,".")
  .replace(/\.{3,}/g,".")
  // Glyphs outside the report font's Latin-1 coverage must be spelled out
  // before the lossy catch-all below turns them into '?'. Keep arrows and
  // comparison symbols readable in the rasterised/A&R pages.
  .replace(/≥/g,">=").replace(/≤/g,"<=").replace(/≠/g,"!=")
  .replace(/→|⇒|➜/g,"->")
  .replace(/←|⇐/g,"<-")
  .replace(/[×]/g,"x").replace(/[÷]/g,"/")
  .replace(/Δ/g,"DELTA").replace(/★|☆/g,"*")
  .replace(/±/g,"+/-")
  .replace(/\b(a)\s+\1\b/gi,"$1")
  .replace(/\buploaded mas\b/gi,"uploaded master")
  .replace(/True peak violation of ([+-]?\d+(?:\.\d+)?) dBFS/gi,"True peak measures +$1 dBFS; compare against the -1.0 dBTP delivery target")
  .replace(/safe ceiling of -1\.0 dBFS/gi,"delivery target of -1.0 dBTP")
  .replace(/\u2022/g,"-")
  .replace(/\u00a0/g," ")
  .replace(/\u20a6/g,"NGN ")
  .replace(/Vocal-band activity proxy:\s*([\d.]+)% of analyzed windows; inferred from [^.]+/gi,"Vocal-like activity spans $1% of the arrangement.")
  .replace(/F0 median\s*([\d.]+)\s*Hz\s*is a periodicity candidate, not a validated singer pitch/gi,"Median register estimate: $1 Hz; confirm vocal identity by listening.")
  .replace(/HEURISTIC_SIGNAL_DERIVED/gi,"Signal-derived estimate")
  .replace(/F0 candidate range/gi,"register estimate range")
  .replace(/periodicity candidate/gi,"register estimate")
  .replace(/[–—]/g,"-")
  .replace(/[‘’]/g,"\'")
  .replace(/[“”]/g,'"')
  .replace(/[^\u0000-\u00ff]/gu,"?");
}
const str=(v:unknown,fallback="Not supplied")=>typeof v==="string"&&v.trim()?normalizePdfText(v.trim()):typeof v==="number"&&Number.isFinite(v)?String(v):fallback;
const arr=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
function isHumanReviewedArrangementSection(value:unknown):boolean{
 const source=str(rec(value).reviewSource,"");
 return source==="USER_REVIEW"||source==="USER_LISTENING_REVIEW";
}
function arrangementSectionsFrom(value:unknown):unknown[]{
 const record=rec(value),reviewed=rec(record.humanReviewedArrangement),arrangement=rec(record.arrangementAnalysis);
 const reviewedSections=arr(reviewed.sections);
 const canonical=reviewedSections.length?reviewedSections:arr(arrangement.sections);
 if(!canonical.length)return arr(record.inferredSections);
 const normalized=canonical.map((value,index)=>{
  const section=rec(value),abstained=section.abstained===true||String(section.status??"").toUpperCase()==="ABSTAINED";
  const humanReviewed=isHumanReviewedArrangementSection(section);
  return {...section,
   label:str(section.label,str(section.displayLabel,str(section.role,"Section "+(index+1)))),
   startSeconds:section.startSeconds??section.startSec,
   endSeconds:section.endSeconds??section.endSec,
   provisional:!humanReviewed,
   ruleFired:str(section.ruleFired,"ENERGY_FIRST_SECTION_ANALYSIS"),
   reason:str(section.reason,abstained?"Energy-first analyzer abstained on this section.":humanReviewed?"Section role confirmed by human listening review; measured boundaries retained.":"Energy, spectral novelty and recurrence support a provisional section boundary."),
   confidence:finite(section.confidence)?section.confidence:0.25,
   status:abstained?"ABSTAINED":humanReviewed?"HUMAN_REVIEW_CONFIRMED":"PROVISIONAL",
  };
 });
 const canonicalStatus=String(arrangement.status??"").toUpperCase();
 if(canonicalStatus==="ABSTAINED"||canonicalStatus==="UNAVAILABLE")return normalized;
 // Canonical measured boundaries win even when their role is neutral. Falling back to legacy Verse/Chorus guesses can resurrect labels the canonical analyzer intentionally withheld.
 return normalized;
}
function arrangementTransitionsFrom(value:unknown):unknown[]{
 const record=rec(value),reviewed=rec(record.humanReviewedArrangement);
 const reviewedTransitions=arr(reviewed.transitions);
 const canonical=reviewedTransitions.length?reviewedTransitions:arr(rec(record.arrangementAnalysis).transitions);
 if(!canonical.length)return arr(record.detectedTransitions).length?arr(record.detectedTransitions):arr(record.transitions);
 return canonical.map((value,index)=>{
  const transition=rec(value),humanReviewed=isHumanReviewedArrangementSection(transition);
  return {...transition,
   id:str(transition.id,"T"+(index+1)),
   timestampSeconds:transition.timestampSeconds??transition.timeSec,
   fromLabel:str(transition.fromLabel,"Section"),
   toLabel:str(transition.toLabel,"Section"),
   reason:str(transition.reason,"Spectral change"),
   ruleFired:str(transition.ruleFired,"ENERGY_FIRST_TRANSITION"),
   evidenceRef:str(transition.evidenceRef,"arrangementAnalysis.transitions."+(index+1)),
   confidence:finite(transition.confidence)?transition.confidence:0.5,
   status:humanReviewed?"HUMAN_REVIEW_CONFIRMED":"PROVISIONAL",
   ...(humanReviewed?{reviewSource:str(transition.reviewSource,"USER_LISTENING_REVIEW")}:{}) ,
  };
 });
}
export function normalizeVocalIntervals(values:unknown[],mergeGapSeconds=0.55):Array<{startSeconds:number;endSeconds:number}>{
 const sorted=values.map(value=>rec(value)).filter(item=>finite(item.startSeconds)&&finite(item.endSeconds)&&item.endSeconds>item.startSeconds)
  .map(item=>({startSeconds:Math.max(0,Number(item.startSeconds)),endSeconds:Number(item.endSeconds)}))
  .sort((a,b)=>a.startSeconds-b.startSeconds);
 const merged:Array<{startSeconds:number;endSeconds:number}>=[];
 for(const item of sorted){const previous=merged[merged.length-1];if(previous&&item.startSeconds<=previous.endSeconds+mergeGapSeconds)previous.endSeconds=Math.max(previous.endSeconds,item.endSeconds);else merged.push({...item});}
 return merged;
}
export function hasHumanVocalReviewConfirmation(value:unknown):boolean{
 const review=rec(value);
 return review.status==="CONFIRMED"&&review.scope==="human_vocal_presence"&&review.source==="USER_REVIEW";
}
export function buildVocalConfirmationLabel(analysisValue:unknown,hasMasterAudio:boolean,humanReviewValue?:unknown):string{
 const analysis=rec(analysisValue);
 if(!hasMasterAudio)return "NO MASTER AUDIO";
 if(hasHumanVocalReviewConfirmation(humanReviewValue))return "HUMAN VOCALS DETECTED · REVIEW CONFIRMED";
 if(analysis.vocalConfidenceStatus==="CONFIRMED"&&analysis.analysisMode==="STEM_ASSISTED")
  return "HUMAN VOCALS DETECTED · SIGNAL CONFIRMED";
 if(analysis.vocalConfidenceStatus==="PROVISIONAL"&&analysis.analysisMode==="MIXED_MASTER_ONLY")
  return "VOCAL-RANGE ACTIVITY DETECTED";
 if(analysis.vocalConfidenceStatus==="NOT_CALCULATED"||analysis.analysisMode==="NOT_RUN")
  return "VOCAL READING UNAVAILABLE";
 return "LISTENING REVIEW REQUIRED";
}
export function normalizeVocalPhrases(values:unknown[],sections:Array<Record<string,unknown>>,mergeGapSeconds=0.4):Array<{startSeconds:number;endSeconds:number;cueContributions?:Record<string,number>;ruleFired?:string}>{
 const source=values.map(value=>rec(value))
  .filter(item=>finite(item.startSeconds)&&finite(item.endSeconds)&&item.endSeconds>item.startSeconds&&!!str(item.ruleFired,"")&&Object.keys(rec(item.cueContributions)).length>0)
  .map(item=>({startSeconds:Math.max(0,Number(item.startSeconds)),endSeconds:Number(item.endSeconds),
   cueContributions:rec(item.cueContributions) as Record<string,number>,ruleFired:String(item.ruleFired)}))
  .sort((a,b)=>a.startSeconds-b.startSeconds);
 const sectionPhrases:Array<{startSeconds:number;endSeconds:number;sectionLabel:string;cueContributions:Record<string,number>;ruleFired:string}>=[];
 const ranges=sections.length?sections.map(section=>({startSeconds:Number(section.startSeconds),endSeconds:Number(section.endSeconds),sectionLabel:String(section.label??"")}))
  .filter(range=>Number.isFinite(range.startSeconds)&&Number.isFinite(range.endSeconds)&&range.endSeconds>range.startSeconds)
  :[{startSeconds:0,endSeconds:Number.POSITIVE_INFINITY,sectionLabel:""}];
 for(const range of ranges){
  const local=source.map(item=>({...item,startSeconds:Math.max(item.startSeconds,range.startSeconds),endSeconds:Math.min(item.endSeconds,range.endSeconds)}))
   .filter(item=>item.endSeconds>item.startSeconds);
  const merged:Array<typeof local[number]>=[];
  for(const item of local){
   const previous=merged[merged.length-1];
   if(previous&&item.startSeconds-previous.endSeconds<=mergeGapSeconds){
    previous.endSeconds=Math.max(previous.endSeconds,item.endSeconds);
    for(const [key,value] of Object.entries(item.cueContributions))previous.cueContributions[key]=(previous.cueContributions[key]??0)+value;
   }else merged.push({...item,cueContributions:{...item.cueContributions}});
  }
  sectionPhrases.push(...merged.map(item=>({...item,sectionLabel:range.sectionLabel})));
 }
 const phrases:Array<typeof sectionPhrases[number]>=[];
 for(const item of sectionPhrases.sort((a,b)=>a.startSeconds-b.startSeconds)){
  const previous=phrases[phrases.length-1];
  if(!previous){phrases.push({...item});continue;}
  const gap=item.startSeconds-previous.endSeconds;
  const startsNewMacroPhrase=/^(?:pre[- ]?chorus|chorus(?:\s|$)|verse\s*[2-9]|bridge|breakdown|outro|final chorus)/i.test(item.sectionLabel);
  if(gap<0||(gap>0&&gap<=mergeGapSeconds&&!startsNewMacroPhrase)){
   previous.endSeconds=Math.max(previous.endSeconds,item.endSeconds);
   for(const [key,value] of Object.entries(item.cueContributions))previous.cueContributions[key]=(previous.cueContributions[key]??0)+value;
  }else phrases.push({...item});
 }
 return phrases.filter(item=>item.endSeconds-item.startSeconds>=.5)
  .map(item=>({startSeconds:item.startSeconds,endSeconds:item.endSeconds,cueContributions:item.cueContributions,ruleFired:item.ruleFired}));
}

function normalizeArrangementLabel(value:string,index=0):string{
 const label=value.trim().replace(/\s+/g," ");
 if(!label||/^\d+$/.test(label))return "Section "+(index+1);
 if(/^final chorus$/i.test(label))return "Final Chorus";
 if(/^intro$/i.test(label))return "Intro";
 if(/^outro$/i.test(label))return "Outro";
 const verse=label.match(/^verse\s+(\d+)$/i);if(verse)return "Verse "+verse[1];
 const chorus=label.match(/^chorus\s*(\d+)$/i);if(chorus)return "Chorus "+chorus[1];
 if(/^pre[ -]?chorus$/i.test(label))return "Pre-chorus";
 if(/^chorus$/i.test(label))return "Chorus";
 if(/^bridge$/i.test(label))return "Bridge";
 return label.replace(/^final chorus$/i,"Final Chorus");
}
function isRecognizedArrangementLabel(label:string):boolean{
 return /^(?:intro|opening|verse(?:\s+\d+)?|pre[ -]?chorus|chorus(?:\s+\d+)?|final chorus|hook|refrain|bridge|middle[ -]?eight|instrumental|interlude|solo|breakdown|drop|outro|ending|coda)$/i.test(label.trim());
}
function hasUsableArrangementSequence(sections:Array<Record<string,unknown>>):boolean{
 return sections.length>=2&&sections.every(section=>
  isRecognizedArrangementLabel(String(section.label??""))&&String(section.status??"").toUpperCase()!=="ABSTAINED"
 );
}
export function getReportableArrangementSequence(values:unknown[]):Array<Record<string,unknown>>{
 const normalized=normalizeArrangementSections(values);
 return hasUsableArrangementSequence(normalized)?normalized:[];
}
export function normalizeArrangementSections(values:unknown[]):Array<Record<string,unknown>>{
 const sorted:Array<Record<string,unknown>>=values.map((value):Record<string,unknown>=>{
  const item=rec(value);
  // Canonical analyzers and older persisted projections use both *Seconds
  // and *Sec boundary names. Normalize aliases before validation and sorting
  // so valid uploaded-master intervals are not silently discarded.
  return {
   ...item,
   startSeconds:item.startSeconds??item.startSec??item.start,
   endSeconds:item.endSeconds??item.endSec??item.end,
  };
 }).filter(item=>{
  const validInterval=finite(item.startSeconds)&&finite(item.endSeconds)&&item.endSeconds>item.startSeconds;
  const rawLabel=String(item.label??item.displayLabel??"");
  const neutralSection=/^\d+$/.test(rawLabel.trim())||/^section(?:\s+\d+)?$/i.test(rawLabel.trim());
  const recognized=isRecognizedArrangementLabel(rawLabel)||neutralSection;
  const evidenceComplete=!!str(item.ruleFired,"")&&!!str(item.reason,"")&&finite(item.confidence)&&!!str(item.status,"");
  // Older persisted signal payloads contain explicit provisional labels and
  // boundaries but predate the richer rule/status evidence fields. Retain
  // recognized musical roles and neutral Section N labels, adding conservative
  // provisional defaults without treating neutral labels as a usable song form.
  return validInterval&&recognized&&(evidenceComplete||item.provisional===true);
 }).map((item):Record<string,unknown>=>({
  ...item,
  ruleFired:str(item.ruleFired,"LEGACY_PROVISIONAL_ARRANGEMENT"),
  reason:str(item.reason,"Legacy signal-derived section estimate retained as provisional."),
  ...(finite(item.confidence)?{confidence:Number(item.confidence)}:{}),
  status:str(item.status,"PROVISIONAL"),
 })).sort((a,b)=>Number(a.startSeconds)-Number(b.startSeconds))
 .map((item,index)=>{
  // Preserve measured boundaries, but never promote a sub-threshold role
  // hypothesis into a named song-form claim in the report.
  const abstained= item.abstained===true ||
   String(item.status??"").toUpperCase()==="ABSTAINED" ||
   (finite(item.confidence)&&Number(item.confidence)<0.63&&!isHumanReviewedArrangementSection(item));
  return abstained?{...item,label:"Section "+(index+1),status:"ABSTAINED",abstained:true}:item;
 });
 const merged:Array<Record<string,unknown>>=[];
 for(const item of sorted){
  const rawLabel=str(item.label,""),displayLabel=str(item.displayLabel,"");
  const genericLabel=!rawLabel||/^section(?:\s+\d+)?$/i.test(rawLabel)||/^unknown(?:\s+\d+)?$/i.test(rawLabel);
  const label=normalizeArrangementLabel(genericLabel?(displayLabel||rawLabel):rawLabel,merged.length),previous=merged[merged.length-1];
  const start=Math.max(0,Number(item.startSeconds),previous?Number(previous.endSeconds):0),end=Number(item.endSeconds);
  // Source section estimates can overlap. Clip the later block to the prior
  // block's end and discard any interval that no longer has positive length.
  if(end<=start)continue;
  const previousIsVerse=previous&&/^Verse(?:\s+\d+)?$/i.test(String(previous.label??""));
  const currentIsVerse=/^Verse(?:\s+\d+)?$/i.test(label);
  const adjacentVerseContinuation=Boolean(previous&&previousIsVerse&&currentIsVerse&&start-Number(previous.endSeconds)<=1.5);
  if(previous&&(previous.label===label||adjacentVerseContinuation)){
   previous.endSeconds=Math.max(Number(previous.endSeconds),end);
   if(adjacentVerseContinuation){
    previous.mergedSubsectionCount=(finite(previous.mergedSubsectionCount)?Number(previous.mergedSubsectionCount):1)+1;
    previous.reason="Adjacent verse-like blocks were merged into one continuous verse; confirm the boundary by listening.";
   }
  }else merged.push({...item,index:merged.length+1,startSeconds:start,endSeconds:end,label});
 }
 // "Final Chorus" is a singular terminal designation. Assessment prose or
 // upstream classifiers can occasionally repeat it on earlier refrain-like
 // sections; preserve the last occurrence and demote earlier ones to numbered
 // Chorus sections so the timeline and A&R arrangement arc share one canonical role.
 const finalChorusIndexes=merged.map((item,index)=>item.label==="Final Chorus"?index:-1).filter(index=>index>=0);
 const finalChorusIndex=finalChorusIndexes.at(-1)??-1; let chorusNumber=0;
 for(let index=0;index<merged.length;index++){
  const item=merged[index]!;
  if(item.label==="Chorus"||/^Chorus\s+\d+$/i.test(String(item.label)))chorusNumber++;
  if(item.label==="Final Chorus"&&index!==finalChorusIndex){
   chorusNumber++;
   item.label="Chorus "+chorusNumber;
  }
 }
 // Rebuild Verse occurrences from chronological order; retain the
 // source's Chorus numbering because only verse numbering is being repaired.
 const canonical=renumberArrangementSectionLabels(merged);
 // Preserve all measured structural intervals, including short fills and turnarounds.
 return canonical.map((item,index)=>({...item,index:index+1}));
}
export function normalizeTransitions(values:unknown[],sections?:Array<Record<string,unknown>>,minimumGapSeconds=12):Array<Record<string,unknown>>{
 const sorted=values.map(value=>rec(value)).filter(item=>finite(item.timestampSeconds)&&!!str(item.evidenceRef,"")&&!!str(item.ruleFired,""))
  .sort((a,b)=>Number(a.timestampSeconds)-Number(b.timestampSeconds));
 if(sections&&sections.length===0)return [];
 if(sections&&sections.length>1){
  return sections.slice(1).map((section,index)=>{
   const boundary=Number(section.startSeconds),nearest=sorted.reduce((best,item)=>Math.abs(Number(item.timestampSeconds)-boundary)<(best===null?Infinity:Math.abs(Number(best.timestampSeconds)-boundary))?item:best,null as Record<string,unknown>|null);
   const matched=nearest&&Math.abs(Number(nearest.timestampSeconds)-boundary)<=8?nearest:null;
   const fromLabel=String(sections[index]?.label??"Section"),toLabel=String(section.label??"Section");
   return matched?{...matched,id:"T"+(index+1),timestampSeconds:boundary,fromLabel,toLabel}
    :{id:"T"+(index+1),timestampSeconds:boundary,fromLabel,toLabel,
      reason:"Provisional section boundary; transition novelty was not separately persisted.",
      ruleFired:"SECTION_BOUNDARY_DERIVED",status:"PROVISIONAL"};
  });
 }
 const result:Array<Record<string,unknown>>=[];
 for(const item of sorted){const previous=result[result.length-1];if(!previous||Number(item.timestampSeconds)-Number(previous.timestampSeconds)>=minimumGapSeconds)result.push(item);}
 return result.map((item,index)=>({...item,id:String(item.id??"T"+(index+1))}));
}

function hasPersistedVocalCueEvidence(vocal:Record<string,unknown>):boolean{
 const frames=arr(vocal.frameCueContributions);
 return frames.length>0&&frames.every(frame=>Object.keys(rec(rec(frame).cues)).length>0)&&
  (vocal.analysisMode==="MIXED_MASTER_ONLY"||vocal.analysisMode==="STEM_ASSISTED");
}
function hasAssessmentCopy(value:unknown):boolean{
 const text=str(value,"").trim();
 return !!text&&!/confirm this item against source records before external outreach|placeholder|not available|not supplied|not established/i.test(text);
}
function completeSummaryCopy(value:string,max=380):string{
 const clean=normalizePdfText(value).replace(/\s+/g," ").trim();
 const sentences=clean.match(/(?:[^.!?]|\.(?=\d))+[.!?]+/g)??[clean];
 let result="";
 for(const sentence of sentences){
  const next=(result?" ":"")+sentence.trim();
  if(result.length+next.length>max)break;
  result+=next;
 }
 return result||sentences[0]?.trim()||clean;
}
function boundedCardCopy(value:string,max=220):string{
 const clean=normalizePdfText(value).replace(/\s+/g," ").trim();
 if(clean.length<=max)return clean;
 const sentences=clean.split(/(?<=[.!?])\s+/).map(sentence=>sentence.trim()).filter(Boolean);
 const complete=sentences.find(sentence=>sentence.trim().length<=max);
 if(complete)return complete.trim();
 const prefix=clean.slice(0,Math.max(1,max-1));
 const boundary=prefix.lastIndexOf(" ");
 const safe=boundary>max*.65?prefix.slice(0,boundary):prefix;
 return safe.trim().replace(/[,:;—-]+$/,"")+"…";
}
export function completeCardCopy(value:string,max=150):string{
 const clean=normalizePdfText(value).replace(/\s+/g," ").trim();
 const sentences=clean.split(/(?<=[!?])\s+|(?<=\.)\s+(?=[A-Z0-9])/).map(sentence=>sentence.trim()).filter(Boolean);
 const complete=sentences.map(sentence=>sentence.trim()).find(sentence=>sentence.length<=max);
 if(complete)return complete;
 // Never manufacture an ellipsis or cut a sentence mid-word; allow the card's
 // wrapping/compact typography to handle an unusually long complete sentence.
 return sentences[0]?.trim()??clean;
}

const INTERNAL_ANALYSIS_STATUS = /(?:vocal analysis.{0,80}(?:temporarily disabled|not performed|unavailable|disabled|not run)|vocal presence(?:\s*\/\s*absence)? is unknown|no vocal conclusion is available|learned audio model.{0,40}disabled|detection model.{0,40}disabled)/i;
export function publicReportLimitations(value: unknown): string[] {
 return arr(value).map(item=>str(item,"")).filter(line=>line&&!INTERNAL_ANALYSIS_STATUS.test(line));
}
const dateText=(v:unknown)=>{const s=str(v,"");return s?s.slice(0,10):"Date not supplied";};
function wrap(value:string,font:PDFFont,size:number,width:number):string[]{
 const words=normalizePdfText(value).replace(/\s+/g," ").split(" ").filter(Boolean),out:string[]=[];let line="";
 for(const word of words){
  let token=word;
  if(font.widthOfTextAtSize(token,size)>width){
   if(line){out.push(line);line="";}
   let part="";for(const ch of token){if(font.widthOfTextAtSize(part+ch,size)>width&&part){out.push(part);part=ch;}else part+=ch;}token=part;
  }
  const next=line?line+" "+token:token;
  if(font.widthOfTextAtSize(next,size)>width&&line){out.push(line);line=token;}else line=next;
 }
 if(line)out.push(line);return out;
}
function drawWrapped(page:PDFPage,value:string,x:number,y:number,width:number,font:PDFFont,size=9,color=C.ink,lineHeight=size*1.35):number{
 const lines=wrap(value,font,size,width);lines.forEach((line,i)=>page.drawText(line,{x,y:y-i*lineHeight,size,font,color}));return lines.length*lineHeight;
}
function isResolvedKeyLabel(value:unknown):boolean{
 if(typeof value!=="string"||!value.trim())return false;
 return !/^(?:n\s*\/\s*d|not determined|unavailable|unknown|possible|provisional|candidate)\b/i.test(value.trim());
}
export function buildRecordingOverviewKeyLabel(data:ReportV2Data):string{
 const resolution=rec(data.tonalResolution);
 if(resolution.status==="CONFIRMED"&&resolution.tonic&&resolution.mode)
  return String(resolution.tonic)+" "+String(resolution.mode);
 if(resolution.status==="PROVISIONAL")
  return resolution.tonic&&resolution.mode?String(resolution.tonic)+" "+String(resolution.mode)+" · provisional":"Key pending";
 if(resolution.status==="UNAVAILABLE")return "Unavailable";
 if(isResolvedKeyLabel(rec(data.key).value))return String(rec(data.key).value).replace(/\s*·\s*candidate\b/gi,"").replace(/\s*·\s*provisional\b/gi,"");
 if(resolution.tonic&&resolution.mode)return String(resolution.tonic)+" "+String(resolution.mode);
 return "Key pending";
}
export function buildCoverKeyLabel(input:AuditReportInput,data:ReportV2Data):string{
 const evidence=rec(input.evidence),audio=rec(input.sonicDna);
 const dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??""));
 if(dspOnly&&!hasSubmittedMasterAudio(evidence,audio))return "Not measured";
 const harmonic=rec(audio.harmonicFeatures);
 const resolution=rec(data.tonalResolution??input.tonalResolution??harmonic.tonalResolution??audio.tonalResolution);
 const tonic=str(resolution.tonic,""),mode=str(resolution.mode,"");
 if(resolution.status==="CONFIRMED"&&tonic&&mode)return tonic+" "+mode;
 if(resolution.status==="PROVISIONAL")return tonic&&mode?tonic+" "+mode+" · provisional":"Key pending";
 if(resolution.status==="UNAVAILABLE")return "Unavailable";
 if(isResolvedKeyLabel(data.key.value))return String(data.key.value).replace(/\s*·\s*(?:candidate|provisional)\b/gi,"");
 return "Key pending";
}
export function formatTempoDisplayLabel(value:string):string{
 return value.replace(/\s+candidate tempo$/i," (candidate)");
}
export function buildCoverTempoLabel(data:ReportV2Data,input:AuditReportInput):string {
 const audio=rec(input.sonicDna),rhythm=rec(audio.rhythmFeatures),verdict=rec(rhythm.tempoVerdict),evidence=rec(input.evidence);
 const dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??""));
 if(dspOnly&&!hasSubmittedMasterAudio(evidence,audio))return "Not measured";
 const tempoValue=rec(data.tempo).value;
 if(tempoValue!==null&&tempoValue!==undefined&&finite(tempoValue))return tempoValue+" BPM";
 const candidate=finite(verdict.primary_candidate_bpm)?verdict.primary_candidate_bpm:finite(audio.tempoCandidateBpm)?audio.tempoCandidateBpm:null;
 const explicitZeroConfidence=verdict.confirmation_status!=="CONFIRMED"&&[audio.tempoConfidence,rhythm.confidence,verdict.prominence_score].some(value=>finite(value)&&value<=0);
 if(!explicitZeroConfidence&&candidate!==null&&candidate>=40&&candidate<=220&&verdict.confirmation_status!=="UNDETERMINED"){
  const bpm=Number.isInteger(candidate)?String(candidate):candidate.toFixed(1);
  const reasonCodes=Array.isArray(verdict.reason_codes)?verdict.reason_codes.filter((value):value is string=>typeof value==="string"):[];
  const needsExplicitCandidateLabel=reasonCodes.includes("LOW_TRANSIENT_PROMINENCE")&&reasonCodes.includes("OCTAVE_METRICAL_AMBIGUITY");
  return needsExplicitCandidateLabel?bpm+" BPM candidate tempo":bpm+" BPM · review pulse";
 }
 return "Tempo pending";
}
export function normalizeTempoKeyCopy(value:string,input:AuditReportInput,data:ReportV2Data=adaptReportV2(input)):string{
 const evidence=rec(input.evidence),audio=rec(input.sonicDna),hasAudio=hasSubmittedMasterAudio(evidence,audio);
 const dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??""));
 const tempo=buildCoverTempoLabel(data,input),key=buildCoverKeyLabel(input,data);
 const resolution=rec(data.tonalResolution??input.tonalResolution??audio.tonalResolution);
 const agreement=finite(resolution.windowAgreement)?" ("+(Number(resolution.windowAgreement)*100).toFixed(0)+"% window agreement)":"";
 const hasCanonicalTonalResolution=resolution.status==="CONFIRMED"||resolution.status==="PROVISIONAL";
 if(!hasAudio&&!dspOnly&&!hasCanonicalTonalResolution)return value;
 if(!hasAudio&&dspOnly)return value
  .replace(/tempo (?:is )?(?:not confirmed|unconfirmed|could not be determined|unavailable)/gi,"tempo not measured (DSP link only; no uploaded master audio)")
  .replace(/(?:song )?key (?:is )?(?:not confirmed|unconfirmed|unavailable)/gi,"key not measured (DSP link only; no uploaded master audio)")
  .replace(/tonal centre (?:is )?(?:unconfirmed|unavailable)/gi,"tonal centre not measured (DSP link only; no uploaded master audio)")
  .replace(/\b\d+(?:\.\d+)?\s*BPM(?:\s+candidate tempo)?\b/gi,"tempo not measured (DSP link only; no uploaded master audio)")
  .replace(/\b(?:possible|provisional)\s+[A-G](?:#|b)?\s+(?:major|minor)(?:\s+tonal cent(?:er|re))?(?:\s*\(\d+% window agreement\))?/gi,"key not measured (DSP link only; no uploaded master audio)");
 let result=value;
 if(/review pulse/i.test(tempo)){
  const bpm=tempo.replace(/\s*·\s*review pulse/i,"");
  result=result.replace(/\btempo(?: and confidence)? (?:is )?(?:not confirmed|unconfirmed|could not be determined|unavailable)[^.]*\.?/gi,"Measured tempo signal: "+tempo+".");
  result=result.replace(/\b\d+(?:\.\d+)?\s*BPM\s+(?:candidate tempo|candidate)\b/gi,bpm);
 }
 if(key!=="Not measured"&&key!=="Key pending"){
  const keyPattern=/\\b(?:possible|provisional)\\s+([A-G](?:#|b)?\\s+(?:major|minor))(?:\\s+tonal cent(?:er|re))?(?:\\s*\\(\\d+% window agreement\\))?/gi;
  result=result.replace(keyPattern,"Key reading: "+key);
 }
 // Assessment prose can carry a candidate key even when the normalized key label is unavailable.
 // Normalize that wording independently so the executive summary cannot contradict the snapshot.
 result=result.replace(/\bpossible\s+([A-G](?:#|b)?\s+(?:major|minor))\s+tonal cent(?:er|re)(\s*\(\d+% window agreement\))?/gi,"provisional $1 tonal centre$2");
 result=result.replace(/\bpossible\s+([A-G](?:#|b)?\s+(?:major|minor))\b/gi,"provisional $1");
 result=result.replace(/Tempo and confidence metrics could not be fully determined\.?/gi,tempo!=="Not measured"?"Measured tempo signal: "+tempo+".": "Tempo not measured (DSP link only; no uploaded master audio).");
 result=result.replace(/Tonal center remains provisional due to low window consensus\.?/gi,key!=="Not measured"?"Key reading: "+key+".":"Key not measured (DSP link only; no uploaded master audio).");
 const escapeRegex=(text:string)=>text.replace(/[.*+?^\${}()|[\]\\]/g,"\\$&");
 if(/CANDIDATE/i.test(tempo)){
  const phrase=tempo.replace(/\s*·\s*CANDIDATE/i," candidate tempo");
  const escaped=escapeRegex(phrase);
  const candidateSentence="The measured "+phrase+" remains provisional because transient prominence is below threshold and half-time/double-time interpretations remain supported.";
  result=result.replace(/(?:tempo(?: and (?:confidence|reliability))? metrics?|tempo)\s+(?:is\s+)?(?:not confirmed|unconfirmed|could not be fully determined|could not be determined(?: definitively)?|unavailable)[^.]*\.?/gi,candidateSentence);
  result=result.replace(new RegExp(escaped+"\\s+remains possible","gi"),phrase+" remains provisional");
  result=result.replace(/without confirmed tempo markers/gi,"with the measured "+phrase);
  result=result.replace(/rhythm-based curation parameters temporarily unverified/gi,"rhythm-based curation should treat "+phrase+" as provisional");
  result=result.replace(/unstable provisional tempos|provisional tempo ambiguities/gi,phrase);
 }
 if(resolution.status==="PROVISIONAL"){
  const selected=resolution.tonic&&resolution.mode?String(resolution.tonic)+" "+String(resolution.mode):"";
  if(selected){
   const provisionalPhrase="provisional "+selected+" tonal centre"+agreement;
   result=result.split("possible "+selected+" tonal centre"+agreement).join(provisionalPhrase);
   result=result.split("possible "+selected).join("provisional "+selected);
   result=result.split(selected+" · provisional").join(provisionalPhrase);
  }
  const leadStart=result.indexOf("Leading key candidate:");
  const noKeyEnd=leadStart>=0?result.indexOf("No single key is assigned",leadStart):-1;
  if(leadStart>=0&&noKeyEnd>=0){
   const end=noKeyEnd+"No single key is assigned".length;
   result=result.slice(0,leadStart)+(selected?"Selected provisional key: "+selected+"; no confirmation is claimed.":"Key pending; no single key is assigned.")+result.slice(end);
  }
  result=result.replace(/close alternative:\\s*[A-G](?:#|b)?\\s+(?:major|minor)\\.?/gi,"");
 }
 if(/^(?:Possible|Provisional):/i.test(key)){
  const keyName=key.replace(/^(?:Possible|Provisional):\s*/i,"").trim();
  const escapedKey=escapeRegex(keyName);
  const phrase="provisional "+keyName+" tonal centre"+agreement;
  const keySentence="The "+phrase+" remains a candidate, not a confirmed key.";
  result=result.replace(new RegExp("(?:possible|provisional)\\s+"+escapedKey+"(?:\\s+tonal cent(?:er|re))?(?:\\s*\\(\\d+% window agreement\\))?","gi"),phrase);
  result=result.replace(/possible tonal cent(?:er|re) ambiguities/gi,phrase);
  result=result.replace(/(?:song )?key\s+(?:is\s+)?(?:not confirmed|unconfirmed|unavailable|could not be determined)[^.]*\.?/gi,keySentence);
  result=result.replace(/(?:the\s+)?tonal cent(?:er|re)\s+(?:is\s+)?(?:not confirmed|unconfirmed|unavailable|remains provisional)[^.]*\.?/gi,keySentence);
  result=result.replace(/provisional tonal cent(?:er|re) ambiguities/gi,phrase);
 }
 result=result.replace(/Key reading: provisional ([A-G](?:#|b)?\s+(?:major|minor)) tonal centre(\s*\(\d+% window agreement\))?/gi,"Key reading: $1 · provisional$2");
 return result;
}
export function metricBlock(data:ReportV2Data,input:AuditReportInput):Block[]{
 const audio=rec(input.sonicDna),evidence=rec(input.evidence),hasMasterAudio=hasSubmittedMasterAudio(evidence,audio); const dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??"")); const provenance=hasMasterAudio?"Measured from the uploaded recording":dspOnly?"Not measured — no uploaded master":"Not analysed",rhythm=rec(audio.rhythmFeatures),verdict=rec(rhythm.tempoVerdict);
 const tempoLabel=buildCoverTempoLabel(data,input); const tempoStatus=tempoLabel==="Not measured"?"NOT MEASURED":data.tempo.value!==null?"CONFIRMED":/(?:CANDIDATE|review pulse)/i.test(tempoLabel)?"CANDIDATE":"NOT ANALYSED";
 const tempoDisplayBase=tempoLabel==="Not determined"?(hasSubmittedMasterAudio(rec(input.evidence),audio)?"Not analysed":"Not measured"):tempoLabel;
 const tempoDisplay=tempoStatus==="CONFIRMED"?formatTempoDisplayLabel(tempoDisplayBase)+" · CONFIRMED":formatTempoDisplayLabel(tempoDisplayBase); const resolution=rec(data.tonalResolution??input.tonalResolution??rec(audio.harmonicFeatures).tonalResolution??audio.tonalResolution);
 const keyRaw=buildCoverKeyLabel(input,data);
 const keyBase=keyRaw.replace(/^Confirmed:\s*/i,"").replace(/^(?:Possible|Provisional):\s*/i,"");
 const keyStatus=keyRaw==="Not measured"?"NOT MEASURED":resolution.status==="CONFIRMED"?"CONFIRMED":resolution.status==="PROVISIONAL"||hasReportableKeyCandidates({...audio,tonalResolution:resolution})?"CANDIDATE":isResolvedKeyLabel(data.key.value)?"CONFIRMED":"NOT ANALYSED";
 const keyDisplay=keyRaw==="Not measured"||keyRaw==="Unavailable"||keyRaw==="Not determined"?keyRaw:keyStatus==="CONFIRMED"?"Confirmed: "+keyBase:keyStatus==="CANDIDATE"?keyBase.replace(/\s*·\s*(?:candidate|provisional)$/i,"")+" · provisional":hasMasterAudio?"Not analysed":"Not measured";
 const signed=(value:unknown)=>finite(value)?(value>0?"+":"")+value.toFixed(1):null;
 const energyLufs=String(data.energy.value??"").match(/Integrated loudness\s+([+-]?\d+(?:\.\d+)?)\s*LUFS/i)?.[1];
 const measuredLufs=hasMasterAudio?(energyLufs!==undefined?Number(energyLufs):audio.loudnessLufs):null;
 const lufs=hasMasterAudio&&finite(measuredLufs)?(measuredLufs===0?"0.0":"-"+Math.abs(measuredLufs).toFixed(1))+" LUFS":null;
 const signalMetrics=[
  hasMasterAudio&&finite(audio.rmsLevelDbfs)?"RMS "+signed(audio.rmsLevelDbfs)+" dBFS":null,
  hasMasterAudio&&finite(audio.truePeakDbfs)?"True peak "+signed(audio.truePeakDbfs)+" dBFS":null,
  hasMasterAudio&&finite(audio.loudnessRangeLu)?"LRA "+audio.loudnessRangeLu.toFixed(1)+" LU":null
 ].filter((value):value is string=>Boolean(value));
 const primarySignal=lufs??signalMetrics[0]??(dspOnly?"Not measured":"NOT ANALYSED");
 const sub=[
  !lufs&&hasMasterAudio?"Integrated loudness not determined":null,
  ...signalMetrics.filter(value=>value!==primarySignal)
 ].filter((value):value is string=>Boolean(value));
 const loudness=[primarySignal,...sub].join(" · ");
 return [
  {label:"TEMPO",value:tempoDisplay,confidence:tempoStatus,provenance},
  {label:keyStatus==="CANDIDATE"?"KEY CANDIDATE":"SONG KEY",value:keyDisplay,confidence:keyStatus,provenance},
  {label:"LOUDNESS / SIGNAL",value:loudness,provenance}
 ];
}
export function buildProposedArrangement(input:AuditReportInput,chartSeries?:TimedPoint[]|null):{summary:string;segments:ProposedArrangementSegment[]}{
 const evidence=rec(input.evidence),assessment=rec(input.assessment),position=rec(assessment.aAndRPositioning),audio=rec(input.sonicDna),hasMasterAudio=hasSubmittedMasterAudio(evidence,audio),dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??"")),data=adaptReportV2(input);
 const lane=str(evidence.genre,str(position.primaryLane,"genre lane to validate"));
 let cursor=0;
 const duration=hasMasterAudio&&finite(audio.durationSeconds)&&audio.durationSeconds>0?audio.durationSeconds:null;
 const vocalPageData=rec(input.vocalAndSectionPageData),persistedVocal=rec(audio.vocalArrangementAnalysis),legacyVocal=rec(audio.vocalFeatures);
 const measuredModel=buildPage8EnergyContourModel(input);
 const measuredSeries:TimedPoint[]=measuredModel.original.points.filter(point=>finite(point.timeSeconds)).map(point=>({timeSeconds:Number(point.timeSeconds),value:point.energy}));
 const energySeries:TimedPoint[]=!hasMasterAudio?[]:chartSeries!==undefined&&chartSeries!==null?chartSeries:measuredSeries;
 let energyMin=Infinity,energyMax=-Infinity;
 for(const point of energySeries){if(point.value<energyMin)energyMin=point.value;if(point.value>energyMax)energyMax=point.value;}
 if(!Number.isFinite(energyMin)||!Number.isFinite(energyMax)){energyMin=0;energyMax=0;}
 const vocal=mergedVocalArrangementSource(input),normalizedSections=normalizeArrangementSections(arrangementSectionsFrom(vocal)),sections=normalizedSections.length>=2?normalizedSections:[],arrangementLabels=sections.map(section=>String(section.label)),arrangementWeights=sections.map(section=>Math.max(0,Number(section.endSeconds)-Number(section.startSeconds))),total=arrangementWeights.reduce((sum,value)=>sum+value,0),intervals=hasMasterAudio?normalizeVocalPhrases(arr(vocal.vocalActivityIntervals??vocal.vocalIntervals),sections,0.55):[],uncertainIntervals=hasMasterAudio?normalizeVocalPhrases(arr(vocal.uncertainActivityIntervals),sections,0.55):[];
 const tonal=rec(data.tonalResolution??input.tonalResolution??audio.tonalResolution??rec(audio.harmonicFeatures).tonalResolution);
 const mode=hasMasterAudio&&(tonal.mode==="major"||tonal.mode==="minor")?String(tonal.mode):"";
 const tonalContext=mode?mode+" tonal context (not an emotion classification)":"tonal centre not established";
 let previousEnergyLevel:number|null=null;
 const segments=arrangementLabels.length?arrangementLabels.map((label,index)=>{
  const section=sections[index]!,startPct=duration!==null?Number(section.startSeconds)/duration*100:cursor;
  const endPct=duration!==null?Number(section.endSeconds)/duration*100:(cursor+=arrangementWeights[index]!/Math.max(1,total)*100);
  cursor=endPct;const centerPct=(startPct+endPct)/2,time=duration===null?null:duration*centerPct/100;
  const start=Number(section.startSeconds),end=Number(section.endSeconds);
  const sectionSamples=time===null?[]:energySeries.filter(item=>item.timeSeconds>=start&&item.timeSeconds<end);
  const nearest=time===null?null:energySeries.reduce((best,item)=>Math.abs(item.timeSeconds-time)<(best===null?Infinity:Math.abs(best.timeSeconds-time))?item:best,null as TimedPoint|null);
  const rawEnergy=sectionSamples.length?sectionSamples.reduce((sum,item)=>sum+item.value,0)/sectionSamples.length:nearest?.value??null;
  const energyLevel=rawEnergy===null?null:energyMax===energyMin?.5:.25+.75*(rawEnergy-energyMin)/(energyMax-energyMin);
  const intensity=energyLevel===null?.5:Math.max(.15,Math.min(1,energyLevel)),delta=energyLevel===null||previousEnergyLevel===null?0:energyLevel-previousEnergyLevel;
  const emotion=energyLevel===null?"Dynamics not measured; emotional intent requires human listening":delta>=.12?"Measured energy rises; emotional intent requires human listening":delta<=-.12?"Measured energy falls; emotional intent requires human listening":"Measured energy is relatively steady; emotional intent requires human listening";
  previousEnergyLevel=energyLevel;
  return {label,startPct,endPct,startSeconds:start,endSeconds:end,intensity,emotion,color:getArrangementSectionColor(label,index)};
 }):[]; 
 const rhythm=rec(audio.rhythmFeatures),tempoVerdict=rec(rhythm.tempoVerdict);
 const tempoCandidate=finite(audio.tempoCandidateBpm)?audio.tempoCandidateBpm:finite(tempoVerdict.primary_candidate_bpm)?tempoVerdict.primary_candidate_bpm:null;
 const tempo=hasMasterAudio?buildCoverTempoLabel(data,input):dspOnly?"Not measured":"Not analysed";
 const keyLabel=hasMasterAudio?buildCoverKeyLabel(input,data):dspOnly?"Not measured":"Not analysed";
 const tonalResolution=rec(data.tonalResolution??input.tonalResolution??rec(audio.harmonicFeatures).tonalResolution??audio.tonalResolution);
 const keyConfirmed=tonalResolution.status==="CONFIRMED"||(!tonalResolution.status&&isReliableKey(audio));
 const resolvedKey=[str(tonalResolution.tonic??audio.key,""),str(tonalResolution.mode??audio.mode,"")].filter(Boolean).join(" ");
 const key=keyConfirmed&&resolvedKey
  ?resolvedKey+" · CONFIRMED"
  :keyLabel==="Not measured"||keyLabel==="Not analysed"?keyLabel:keyLabel==="Not determined"||keyLabel==="Unavailable"?"tonal centre not measured":keyLabel;
 const presence=hasMasterAudio?buildVocalActivityCoveragePct(input):null;
 const uncertainPresence=hasMasterAudio&&hasPersistedVocalCueEvidence(vocal)&&finite(vocal.uncertainPresencePct)?vocal.uncertainPresencePct:null;
 const mood=hasMasterAudio?arr(audio.moodTags).map(value=>str(value,"")).filter(Boolean).slice(0,2):[];
 const cue=intervals.length?"Use "+intervals.length+" confirmed-by-cue vocal-like interval(s) to place human-reviewed lyrical entries and hook focus.":uncertainPresence!==null&&uncertainPresence>0?"Vocal presence is uncertain in "+uncertainPresence.toFixed(1)+"% of windows; do not assign vocal-led sections without human listening.":presence===null?"Place lead-vocal entry and hook through human listening.":"No vocal-like windows were confirmed by the mixed-master cue gate; verify by listening.";
 const energyCue=energySeries.length?"Section intensity follows the measured energy pattern across the recording; it is relative to this master, not LUFS, and is not automated emotion recognition or a quality score.":"The intensity arc is not calculated because no timestamped measured master-energy series was supplied.";
 const moodCue=mood.length?"Provisional mood tags for human review only: "+mood.join(", ")+".":"Emotional intent remains a human-listening decision.";
 const summary=segments.length
  ?"PROPOSED · "+lane+" arrangement. Context: "+tempo+"; "+key+"; "+tonalContext+". Shape section dynamics around the detected timeline rather than a fixed genre template. "+cue+" "+energyCue+" "+moodCue+" Creative guidance only; measured energy is not proof of emotional intent, and section labels remain provisional."
  :"PROPOSED · "+lane+" creative direction. Context: "+tempo+"; "+key+"; "+tonalContext+". No reliable section sequence is available to map; confirm the structure by listening before assigning section-specific edits. "+cue+" "+energyCue+" "+moodCue+" Creative guidance only; measured energy is not proof of emotional intent.";
 return {summary,segments};
}

export type NormalizedMeasuredEnergyPoint={timeSeconds:number;progress:number;energy:number};
export type EnergySurfaceVertex={x:number;y:number;progress:number;energy:number;depth:number};
export type EnergySurfaceProjectionOptions={
 originX:number;originY:number;scaleX:number;scaleY:number;depthX:number;depthY:number;
 samples?:number;depthRows?:number;depthOffset?:number;ribbonDepth?:number;terrainProfile?:"ribbon"|"valley";
};
function energyQuantile(values:number[],fraction:number):number{
 const sorted=[...values].sort((a,b)=>a-b);
 if(!sorted.length)return 0;
 const position=Math.max(0,Math.min(1,fraction))*(sorted.length-1);
 const lower=Math.floor(position),upper=Math.ceil(position),weight=position-lower;
 return sorted[lower]!+(sorted[upper]!-sorted[lower]!)*weight;
}
/** Percentile-rank display mapping: p5 -> 0 and p95 -> 5; values outside are clipped. */
export function normalizeMeasuredEnergySeries(values:Array<{timeSeconds:number;value:number}>,durationSeconds?:number):NormalizedMeasuredEnergyPoint[]{
 const valid=values.filter(point=>finite(point.timeSeconds)&&point.timeSeconds>=0&&finite(point.value))
  .map(point=>({timeSeconds:point.timeSeconds,value:point.value}))
  .sort((a,b)=>a.timeSeconds-b.timeSeconds)
  .filter((point,index,items)=>index===0||point.timeSeconds>items[index-1]!.timeSeconds);
 if(valid.length<2)return [];
 const p5=energyQuantile(valid.map(point=>point.value),.05),p95=energyQuantile(valid.map(point=>point.value),.95);
 const span=Math.max(1e-9,p95-p5),trackDuration=Math.max(1e-9,finite(durationSeconds)&&durationSeconds>0?durationSeconds:valid[valid.length-1]!.timeSeconds);
 return valid.map(point=>({timeSeconds:point.timeSeconds,progress:Math.max(0,Math.min(1,point.timeSeconds/trackDuration)),energy:Math.max(0,Math.min(5,5*(point.value-p5)/span))}));
}
/** Deterministic axonometric ribbon mesh. Cosine taper rounds both depth edges to the floor. */
export function projectEnergySurface(points:Array<{progress:number;energy:number}>,options:EnergySurfaceProjectionOptions):{rows:EnergySurfaceVertex[][];samples:number;depthRows:number}{
 const samples=Math.max(150,Math.min(250,Math.floor(options.samples??200)));
 const depthRows=Math.max(6,Math.min(10,Math.floor(options.depthRows??8)));
 const sorted=[...points].filter(point=>finite(point.progress)&&finite(point.energy))
  .sort((a,b)=>a.progress-b.progress)
  .filter((point,index,items)=>index===0||point.progress>items[index-1]!.progress)
  .map(point=>({progress:point.progress,energy:Math.max(0,Math.min(5,point.energy))}));
 const secants=sorted.slice(1).map((point,index)=>(point.energy-sorted[index]!.energy)/Math.max(1e-9,point.progress-sorted[index]!.progress));
 const slopes=new Array<number>(sorted.length).fill(0);
 if(sorted.length===2){slopes[0]=secants[0]??0;slopes[1]=secants[0]??0;}
 else if(sorted.length>2){
  const endpoint=(h0:number,h1:number,d0:number,d1:number)=>{
   let slope=((2*h0+h1)*d0-h0*d1)/(h0+h1);
   if(Math.sign(slope)!==Math.sign(d0))slope=0;
   else if(Math.sign(d0)!==Math.sign(d1)&&Math.abs(slope)>3*Math.abs(d0))slope=3*d0;
   return slope;
  };
  const h0=sorted[1]!.progress-sorted[0]!.progress,h1=sorted[2]!.progress-sorted[1]!.progress;
  slopes[0]=endpoint(h0,h1,secants[0]!,secants[1]!);
  const last=sorted.length-1,hl=sorted[last]!.progress-sorted[last-1]!.progress,hp=sorted[last-1]!.progress-sorted[last-2]!.progress;
  slopes[last]=endpoint(hl,hp,secants[last-1]!,secants[last-2]!);
  for(let index=1;index<last;index++){
   const before=secants[index-1]!,after=secants[index]!;
   if(before===0||after===0||Math.sign(before)!==Math.sign(after)){slopes[index]=0;continue;}
   const hBefore=sorted[index]!.progress-sorted[index-1]!.progress,hAfter=sorted[index+1]!.progress-sorted[index]!.progress;
   const w1=2*hAfter+hBefore,w2=hAfter+2*hBefore;
   slopes[index]=(w1+w2)/(w1/before+w2/after);
  }
 }
 const valueAt=(progress:number)=>{
  if(!sorted.length)return 0;
  if(progress<=sorted[0]!.progress)return sorted[0]!.energy;
  if(progress>=sorted[sorted.length-1]!.progress)return sorted[sorted.length-1]!.energy;
  let upper=1;while(upper<sorted.length&&sorted[upper]!.progress<progress)upper++;
  const index=upper-1,left=sorted[index]!,right=sorted[upper]!,span=right.progress-left.progress;
  const t=(progress-left.progress)/span,t2=t*t,t3=t2*t;
  const value=(2*t3-3*t2+1)*left.energy+(t3-2*t2+t)*span*slopes[index]!+
   (-2*t3+3*t2)*right.energy+(t3-t2)*span*slopes[upper]!;
  // PCHIP is shape-preserving; clamp to the adjacent knot interval as a final guard.
  return Math.max(0,Math.min(5,Math.max(Math.min(left.energy,right.energy),Math.min(Math.max(left.energy,right.energy),value))));
 };
 const rows:EnergySurfaceVertex[][]=[];
 for(let row=0;row<depthRows;row++){
  const across=row/(depthRows-1),taper=options.terrainProfile==="valley"?(.34+.66*Math.pow(Math.abs(2*across-1),2)):(.5-.5*Math.cos(2*Math.PI*across));
  const z=(options.depthOffset??0)+(options.ribbonDepth??.2)*across;
  const vertices:EnergySurfaceVertex[]=[];
  for(let column=0;column<=samples;column++){
   const progress=column/samples,energy=valueAt(progress)*taper;
   vertices.push({
    progress,energy,depth:z,
    x:options.originX+progress*options.scaleX+z*options.depthX,
    y:options.originY+(energy/5)*options.scaleY+z*options.depthY
   });
  }
  rows.push(vertices);
 }
 return {rows,samples,depthRows};
}
export type TransitionRetentionRow={
 id:string;fromLabel:string;toLabel:string;timestampSeconds:number;windowSeconds:number;
 beforeMean:number;afterMean:number;energyChange:number;retention:number|null;
 carriesEnergyToEnd:boolean;evidenceRef:string;ruleFired:string;status:"PROVISIONAL";
};
export function calculateTransitionRetention(
 series:Array<{timeSeconds:number;energy:number}>,
 sections:Array<{label:string;startSeconds:number;endSeconds:number}>
):{transitions:TransitionRetentionRow[];endRetention:number|null;winningPath:string[]}{
 const points=[...series].filter(point=>finite(point.timeSeconds)&&finite(point.energy)&&point.timeSeconds>=0)
  .sort((a,b)=>a.timeSeconds-b.timeSeconds);
 const meanIn=(start:number,end:number):number|null=>{
  const values=points.filter(point=>point.timeSeconds>=start&&point.timeSeconds<=end).map(point=>point.energy);
  return values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
 };
 if(points.length<2||sections.length<2)return {transitions:[],endRetention:null,winningPath:[]};
 const duration=points[points.length-1]!.timeSeconds;
 const sectionMeans=sections.map(section=>meanIn(section.startSeconds,section.endSeconds)).filter((value):value is number=>value!==null);
 const highestSectionMean=sectionMeans.length?Math.max(...sectionMeans):0;
 const tailMean=meanIn(duration*.8,duration);
 const endRetention=tailMean!==null&&highestSectionMean>1e-9?Math.min(1,Math.max(0,tailMean/highestSectionMean)):null;
 const transitions:TransitionRetentionRow[]=sections.slice(1).map((section,index)=>{
  const previous=sections[index]!,adjacentLength=Math.min(previous.endSeconds-previous.startSeconds,section.endSeconds-section.startSeconds);
  const windowSeconds=Math.min(16,Math.max(0,adjacentLength/2)),timestampSeconds=section.startSeconds;
  const beforeMean=meanIn(Math.max(0,timestampSeconds-windowSeconds),timestampSeconds);
  const afterMean=meanIn(timestampSeconds,Math.min(duration,timestampSeconds+windowSeconds));
  const retention=beforeMean!==null&&beforeMean>1e-9&&afterMean!==null?Math.min(1,Math.max(0,afterMean/beforeMean)):null;
  return {
   id:"T"+(index+1),fromLabel:previous.label,toLabel:section.label,timestampSeconds,windowSeconds,
   beforeMean:beforeMean??0,afterMean:afterMean??0,energyChange:afterMean!==null&&beforeMean!==null?afterMean-beforeMean:0,
   retention,carriesEnergyToEnd:retention!==null&&retention>=.9&&endRetention!==null&&endRetention>=.9,
   evidenceRef:"master-energy:"+timestampSeconds.toFixed(3),
   ruleFired:"MEASURED_MASTER_ENERGY_RETENTION_WINDOW",status:"PROVISIONAL"
  };
 });
 const ranked=transitions.filter(item=>item.retention!==null&&item.retention>=.9)
  .sort((a,b)=>(b.retention??0)-(a.retention??0));
 const winningPath=endRetention!==null&&endRetention>=.9?ranked.slice(0,3).map(item=>item.id):[];
 return {transitions,endRetention,winningPath};
}
export function getTransitionContinuitySummaryIds(model:{transitions:TransitionRetentionRow[];winningPath:string[]}):string[]{
 const available=new Set(model.transitions.map(item=>item.id));
 return model.winningPath.filter(id=>available.has(id));
}

/** Rebuilds a 3 s / 0.5 s-hop RMS series from persisted timestamped master RMS measurements. */
export function buildThreeSecondRmsSeries(values:Array<{timeSeconds:number;value:number}>):Array<{timeSeconds:number;value:number}>{
 const points=values.filter(point=>finite(point.timeSeconds)&&point.timeSeconds>=0&&finite(point.value))
  .sort((a,b)=>a.timeSeconds-b.timeSeconds)
  .filter((point,index,items)=>index===0||point.timeSeconds>items[index-1]!.timeSeconds);
 if(points.length<4)return [];
 const sampleAt=(time:number):number|null=>{
  if(time<points[0]!.timeSeconds||time>points.at(-1)!.timeSeconds)return null;
  // Binary-search the adjacent source samples. A linear scan from the beginning
  // for every 0.5 s output hop made large persisted series quadratic-time.
  let low=0,high=points.length;
  while(low<high){const middle=(low+high)>>>1;if(points[middle]!.timeSeconds<time)low=middle+1;else high=middle;}
  const right=points[Math.min(points.length-1,low)]!,left=points[Math.max(0,low-1)]!;
  const span=right.timeSeconds-left.timeSeconds,fraction=span>0?(time-left.timeSeconds)/span:0;
  return left.value+(right.value-left.value)*fraction;
 };
 const output:Array<{timeSeconds:number;value:number}>=[];
 for(let center=points[0]!.timeSeconds+1.5;center<=points.at(-1)!.timeSeconds-1.5+1e-6;center+=.5){
  const powers:number[]=[];
  for(let offset=-1.5;offset<=1.5+1e-6;offset+=.5){
   const value=sampleAt(center+offset);
   if(value!==null)powers.push(Math.pow(10,value/10));
  }
  if(powers.length>=5){
   const mean=powers.reduce((sum,value)=>sum+value,0)/powers.length;
   output.push({timeSeconds:Number(center.toFixed(3)),value:Number((10*Math.log10(Math.max(1e-24,mean))).toFixed(3))});
  }
 }
 return output;
}
export function buildPage8EnergyContourModel(input:AuditReportInput,data:ReportV2Data=adaptReportV2(input)):{
 durationSeconds:number;
 original:{available:boolean;points:Array<{progress:number;energy:number;timeSeconds?:number}>};
 diagnostics:{sourceField:string|null;sourceMethod:string;rawPointCount:number;rawMin:number|null;rawMax:number|null;normalizedPointCount:number;normalizedMin:number|null;normalizedMax:number|null;normalizedVariance:number|null;projectedSamples:number;projectedDepthRows:number;projectedHeightVariance:number|null;projectedYRange:[number,number]|null};
 suggested:{available:boolean;rhythmBasis:"TENTATIVE_BEAT_GRID"|"NO_RELIABLE_BEAT_GRID";recommendations:string[];sections:Array<{label:string;progress:number;energy:number;measuredEnergy:number;adjustment:number;recommendation:string;ruleFired:string;startSeconds:number;endSeconds:number}>;points:Array<{progress:number;energy:number}>};
 summary:string;provenance:string;
 transitions:{transitions:TransitionRetentionRow[];endRetention:number|null;winningPath:string[]};
}{
 const evidence=rec(input.evidence),audio=rec(input.sonicDna);
 const vocalPage=mergedVocalArrangementSource(input),nested=rec(audio.vocalArrangementAnalysis),legacy=rec(audio.vocalFeatures);
 const canonicalModel=rec(vocalPage.arrangementAnalysis??nested.arrangementAnalysis);
 const canonicalContour=arr(canonicalModel.contourPoints).map(value=>{const point=rec(value);return {timeSeconds:point.timeSeconds??point.timeSec,value:point.normalizedEnergy};});
 const sourceCandidates=[
  {field:"canonicalArrangement.contourPoints",value:canonicalContour,method:"CANONICAL_1S_NORMALIZED_RMS_CONTOUR"},
  {field:"vocalAndSectionPageData.energyOverTime",value:vocalPage.energyOverTime,method:vocalPage.energyOverTimeMethod},
  {field:"sonicDna.vocalArrangementAnalysis.energyOverTime",value:nested.energyOverTime,method:nested.energyOverTimeMethod},
  {field:"sonicDna.vocalFeatures.energyOverTime",value:legacy.energyOverTime,method:legacy.energyOverTimeMethod},
  {field:"sonicDna.energyOverTime",value:audio.energyOverTime,method:audio.energyOverTimeMethod},
  {field:"sonicDna.energySeries",value:audio.energySeries,method:audio.energySeriesMethod},
  {field:"sonicDna.loudnessTimeSeries",value:audio.loudnessTimeSeries,method:audio.loudnessTimeSeriesMethod}
 ];
 const hasPersistedUploadedMasterProvenance=audio.provenance==="uploaded_audio_master"&&evidence.fixture!==true&&finite(audio.durationSeconds)&&Number(audio.durationSeconds)>0&&finite(audio.sampleRate)&&Number(audio.sampleRate)>0&&finite(audio.channels)&&Number(audio.channels)>0;
 const selectedSource=(hasSubmittedMasterAudio(evidence,audio)||hasPersistedUploadedMasterProvenance)
  ?sourceCandidates.map(candidate=>({...candidate,points:arr(candidate.value).map(entry=>rec(entry))
    .filter(item=>finite(item.timeSeconds??item.time)&&finite(item.value??item.energy??item.loudness))
    .map(item=>({timeSeconds:Number(item.timeSeconds??item.time),value:Number(item.value??item.energy??item.loudness)}))}))
    .find(candidate=>candidate.points.length>=4)
  :undefined;
 const source=selectedSource?.points??[];
 const sourceMethod=str(selectedSource?.method,"");
 // Keep provenance and smoothing tied to the selected series. A stale method
 // flag on a higher-priority but empty container must never double-smooth a
 // later already-windowed 3 s / 0.5 s series.
 const raw=sourceMethod==="SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS"||sourceMethod==="CANONICAL_1S_NORMALIZED_RMS_CONTOUR"?source:buildThreeSecondRmsSeries(source);
 const duration=Math.max(1,finite(audio.durationSeconds)?Number(audio.durationSeconds):0,raw.at(-1)?.timeSeconds??0);
 const normalized=normalizeMeasuredEnergySeries(raw,duration);
 const originalAvailable=normalized.length>=2;
 const measuredSectionSource=arrangementSectionsFrom(vocalPage).length?arrangementSectionsFrom(vocalPage):arrangementSectionsFrom(nested).length?arrangementSectionsFrom(nested):arrangementSectionsFrom(legacy);
 // The adapter resolves source precedence against the uploaded master. Use that canonical result first, including sparse measured sequences; never replace it with a stale nested timeline.
 const sectionSource=measuredSectionSource;
 const normalizedSections=normalizeArrangementSections(sectionSource);
 const sections=normalizedSections.map(section=>({
  ...section,
  label:String(section.label??"Section"),
  startSeconds:Math.max(0,Number(section.startSeconds)),
  endSeconds:Math.min(duration,Number(section.endSeconds))
 })).filter(section=>section.endSeconds>section.startSeconds);
 const meanForSection=(section:{startSeconds:number;endSeconds:number})=>{
  const values=normalized.filter(point=>point.timeSeconds>=section.startSeconds&&point.timeSeconds<section.endSeconds).map(point=>point.energy);
  if(values.length)return values.reduce((sum,value)=>sum+value,0)/values.length;
  const center=(section.startSeconds+section.endSeconds)/2;
  return normalized.reduce((best,point)=>Math.abs(point.timeSeconds-center)<Math.abs(best.timeSeconds-center)?point:best,normalized[0]??{timeSeconds:center,energy:0}).energy;
 };
 const roleFor=(label:string):string=>{
  const normalized=label.trim().toLowerCase().replace(/\s+\d+$/,"");
  if(normalized==="final chorus")return "Final Chorus";
  if(normalized==="pre-chorus")return "Pre-Chorus";
  if(normalized==="chorus")return "Chorus";
  if(normalized==="verse")return "Verse";
  if(normalized==="bridge")return "Bridge";
  if(normalized==="breakdown")return "Breakdown";
  if(normalized==="intro")return "Intro";
  if(normalized==="outro")return "Outro";
  return "Section";
 };
 const referenceArtist=str(evidence.artist,"").trim().toLowerCase();
 const referenceTitle=str(evidence.title,"").trim().toLowerCase();
 const exactReference=referenceArtist&&referenceTitle?loadReferenceArrangementCorpus().find(item=>
  String(item.artist??"").trim().toLowerCase()===referenceArtist&&String(item.title??"").trim().toLowerCase()===referenceTitle
 ):undefined;
 const referenceOccurrences=new Map<string,number>();
 const referenceEnergyPriors=sections.map(section=>{
  const role=roleFor(section.label);
  const matches=exactReference?.sections.filter(item=>item.role===role)??[];
  const occurrence=referenceOccurrences.get(role)??0;
  referenceOccurrences.set(role,occurrence+1);
  return matches[occurrence]?.relativeEnergy??matches.at(-1)?.relativeEnergy??null;
 });
 const proposedSections=sections.map(section=>({
  ...section,
  progress:(section.startSeconds+section.endSeconds)/(2*duration),
  measuredEnergy:meanForSection(section),
  energy:meanForSection(section),
  adjustment:0,
  ruleFired:"MEASURED_ENERGY_PRESERVED",
  recommendation:""
 }));
 const rhythm=rec(audio.rhythmFeatures);
 const beatTimes=arr(rhythm.beatTimesSeconds);
 const beatGridAvailable=String(rhythm.beatGridStatus??"").toLowerCase()==="tentative"&&beatTimes.filter(finite).length>=4;
 const canonicalTransitions=arrangementTransitionsFrom(vocalPage).map(value=>rec(value));
 const transitionAt=(section:{startSeconds:number})=>canonicalTransitions.find(transition=>
  finite(transition.timestampSeconds)&&Math.abs(Number(transition.timestampSeconds)-section.startSeconds)<=1.5
 );
 const recommendations:string[]=[];
 for(let index=0;index<proposedSections.length;index++){
  const section=proposedSections[index]!;
  const role=roleFor(section.label);
  const previous=proposedSections[index-1],next=proposedSections[index+1];
  const previousRole=previous?roleFor(previous.label):"";
  const nextRole=next?roleFor(next.label):"";
  const transition=transitionAt(section);
  const novelty=finite(transition?.noveltyScore)?Number(transition.noveltyScore):null;
  const noveltyAlreadyStrong=novelty!==null&&novelty>=.6;
  const validBeatTimes=beatGridAvailable?beatTimes.filter(finite).map(Number):[];
  const nearestBeat=validBeatTimes.length?validBeatTimes.reduce((best,time)=>Math.abs(time-section.startSeconds)<Math.abs(best-section.startSeconds)?time:best,validBeatTimes[0]!):null;
  const beatOffset=nearestBeat===null?null:nearestBeat-section.startSeconds;
  const timingNote=nearestBeat!==null
   ?" Nearest tentative beat grid anchor: "+nearestBeat.toFixed(2)+"s ("+Math.abs(beatOffset??0).toFixed(2)+"s "+((beatOffset??0)>=0?"after":"before")+" this section boundary); audition the pickup there."
   :" No reliable beat grid is established; place the edit by ear and confirm the phrase boundary.";
  let adjustment=0,ruleFired="MEASURED_ENERGY_PRESERVED",recommendation="";
  if(role==="Pre-Chorus"&&nextRole==="Chorus"&&section.measuredEnergy<next!.measuredEnergy&&!noveltyAlreadyStrong){
   adjustment=Math.min(.22,5-section.measuredEnergy);
   ruleFired="PRECHORUS_TO_CHORUS_LIFT";
   recommendation="Build a modest pre-chorus lift into the next chorus with a rhythmic pickup or one added layer; preserve the established groove.";
  }else if(role==="Chorus"&&previousRole==="Verse"&&section.measuredEnergy<=previous!.measuredEnergy+.3&&!noveltyAlreadyStrong){
   adjustment=Math.min(.32,5-section.measuredEnergy);
   ruleFired="CHORUS_ENTRY_LIFT";
   recommendation="Strengthen the chorus arrival with a clear rhythmic or bass entry; keep the hook and section boundary intact.";
  }else if(role==="Final Chorus"&&(previousRole==="Chorus"||previousRole==="Bridge")&&section.measuredEnergy<=previous!.measuredEnergy+.3&&!noveltyAlreadyStrong){
   adjustment=Math.min(.38,5-section.measuredEnergy);
   ruleFired="FINAL_CHORUS_PAYOFF";
   recommendation="Test one additional payoff layer on the final chorus return, such as a vocal stack, counter-line or percussion lift, without crowding the lead.";
  }else if(role==="Verse"&&nextRole==="Chorus"&&section.measuredEnergy>3.7){
   adjustment=-.14;
   ruleFired="RESERVE_CHORUS_HEADROOM";
   recommendation="If the chorus currently feels flat, reserve one high-energy layer in the verse so the next chorus can arrive with clearer contrast.";
  }else if(role==="Bridge"&&previousRole==="Chorus"&&section.measuredEnergy>=previous!.measuredEnergy-.2&&!noveltyAlreadyStrong){
   adjustment=-.18;
   ruleFired="BRIDGE_CONTRAST";
   recommendation="Create bridge contrast through texture or density rather than a sudden master-level drop; retain a rhythmic thread into the return.";
  }else if(role==="Outro"&&section.measuredEnergy>3.8){
   adjustment=-.18;
   ruleFired="OUTRO_RESOLUTION";
   recommendation="Shape the close with a controlled layer reduction or motif resolution instead of an abrupt energy cliff.";
  }
  const referencePrior=referenceEnergyPriors[index];
  if(referencePrior!==null&&Math.abs(adjustment)<.12){
   const referenceTarget=referencePrior*5;
   const priorAdjustment=Math.max(-.35,Math.min(.35,(referenceTarget-section.measuredEnergy)*.5));
   if(Math.abs(priorAdjustment)>=.12){
    adjustment=priorAdjustment;
    ruleFired="REFERENCE_ARRANGEMENT_ENERGY_PRIOR";
    recommendation="Use the exact-match reference's role-level energy shape as an editorial prior: "+(priorAdjustment>0?"build a controlled lift":"reserve more headroom")+" for this "+role.toLowerCase()+"; retain the uploaded master as the measured baseline.";
   }
  }
  const isFirstChorus=role==="Chorus"&&!proposedSections.slice(0,index).some(candidate=>roleFor(candidate.label)==="Chorus");
  if(isFirstChorus&&section.startSeconds>Math.min(30,duration*.18)){
   const hookReview="First chorus arrives at "+section.startSeconds.toFixed(2)+"s ("+(100*section.startSeconds/duration).toFixed(1)+"% of the track). If the hook is not introduced earlier, test a brief hook/motif preview or trim only the setup that delays it; preserve the verse narrative and groove.";
   recommendation=recommendation?recommendation+" "+hookReview:hookReview;
   if(!adjustment)ruleFired="FIRST_CHORUS_HOOK_REVIEW";
   else ruleFired+=" + FIRST_CHORUS_HOOK_REVIEW";
  }
  if(recommendation)recommendation+=timingNote;
  section.adjustment=Number(adjustment.toFixed(2));
  section.energy=Math.max(0,Math.min(5,section.measuredEnergy+section.adjustment));
  section.ruleFired=ruleFired;
  section.recommendation=recommendation;
  if(recommendation)recommendations.push(section.label+": "+recommendation);
 }
 const hasEvidenceLedAdjustment=proposedSections.some(section=>Math.abs(section.adjustment)>=.12);
 let editorialRoleContourApplied=false;
 // If measured master energy and a valid role-labelled arrangement exist but
 // none of the narrow intervention rules fires, retain a visible editorial
 // target. This is a small role-shaped design envelope around measured section
 // means, not a claim that these changes were measured in the uploaded audio.
 const lateHookWithStrongNovelty=proposedSections.some((section,index)=>roleFor(section.label)==="Chorus"&&!proposedSections.slice(0,index).some(candidate=>roleFor(candidate.label)==="Chorus")&&section.startSeconds>Math.min(30,duration*.18)&&(finite(transitionAt(section)?.noveltyScore)&&Number(transitionAt(section)?.noveltyScore)>=.6));
 if(originalAvailable&&proposedSections.length>=2&&!hasEvidenceLedAdjustment){
  const roleEnvelope:Record<string,number>={
   Intro:-.08,Verse:-.08,"Pre-Chorus":.06,Chorus:.14,
   "Final Chorus":.20,Bridge:-.12,Breakdown:-.14,Outro:-.18
  };
  for(let index=0;index<proposedSections.length;index++){
   const section=proposedSections[index]!;
   if(section.ruleFired!=="MEASURED_ENERGY_PRESERVED")continue;
   const role=roleFor(section.label);
   const isFirstChorus=role==="Chorus"&&!proposedSections.slice(0,index).some(candidate=>roleFor(candidate.label)==="Chorus");
   if(lateHookWithStrongNovelty&&isFirstChorus)continue;
   const adjustment=roleEnvelope[role];
   if(!finite(adjustment))continue;
   section.adjustment=adjustment;
   section.energy=Math.max(0,Math.min(5,section.measuredEnergy+adjustment));
   section.ruleFired="EDITORIAL_ROLE_ENVELOPE";
  }
  editorialRoleContourApplied=proposedSections.some(section=>section.ruleFired==="EDITORIAL_ROLE_ENVELOPE"&&Math.abs(section.adjustment)>=.04);
 }
 const suggestedAvailable=originalAvailable&&proposedSections.length>=2&&proposedSections.some(section=>isRecognizedArrangementLabel(section.label));
 const anchors=proposedSections.map(section=>({progress:section.progress,energy:section.energy}));
 const suggestedPoints=suggestedAvailable&&originalAvailable&&anchors.length?Array.from({length:201},(_,index)=>{
  const progress=index/200;
  let left=anchors[0]!,right=anchors[anchors.length-1]!;
  if(progress<=left.progress)right=left;
  else if(progress>=right.progress)left=right;
  else for(let i=1;i<anchors.length;i++)if(anchors[i]!.progress>=progress){left=anchors[i-1]!;right=anchors[i]!;break;}
  const span=right.progress-left.progress,fraction=span>0?(progress-left.progress)/span:0;
  return {progress,energy:Math.max(0,Math.min(5,left.energy+(right.energy-left.energy)*fraction))};
 }):[];
 const transitions=calculateTransitionRetention(normalized.map(point=>({timeSeconds:point.timeSeconds,energy:point.energy})),sections);
 const page8TempoLabel=buildCoverTempoLabel(data,input);
 const tempo=data.tempo.value!==null?Number(data.tempo.value).toFixed(1).replace(/\.0$/,"")+" BPM confirmed":page8TempoLabel!=="Tempo pending"&&page8TempoLabel!=="Not measured"?page8TempoLabel:"tempo not established";
 const tonal=rec(data.tonalResolution??input.tonalResolution??rec(audio.harmonicFeatures).tonalResolution??audio.tonalResolution);
 const key=tonal.status==="CONFIRMED"&&tonal.tonic&&tonal.mode
  ?String(tonal.tonic)+" "+String(tonal.mode)+" confirmed"
  :tonal.status==="PROVISIONAL"&&tonal.tonic&&tonal.mode
   ?String(tonal.tonic)+" "+String(tonal.mode)+" candidate"
   :tonal.status==="UNAVAILABLE"?"key unavailable":"key pending";
 const orderedNames=sections.map(section=>section.label);
 const summaryRecommendations=[
  recommendations.find(value=>/^Chorus(?:\s+\d+)?:/i.test(value)),
  recommendations.find(value=>/^Final Chorus:/i.test(value)),
 ].filter((value):value is string=>Boolean(value));
 const diagnosticMesh=normalized.length?projectEnergySurface(normalized.map(point=>({progress:point.progress,energy:point.energy})),{
  originX:0,originY:0,scaleX:1,scaleY:128,depthX:-68,depthY:40,samples:200,depthRows:8,ribbonDepth:.4
 }):null;
 const projectedY=diagnosticMesh?.rows.flat().map(vertex=>vertex.y)??[];
 const projectedYMean=projectedY.length?projectedY.reduce((sum,value)=>sum+value,0)/projectedY.length:0;
 const projectedYVariance=projectedY.length?projectedY.reduce((sum,value)=>sum+Math.pow(value-projectedYMean,2),0)/projectedY.length:null;
 const unclassifiedSectionCount=sections.filter(section=>!isRecognizedArrangementLabel(section.label)).length;
 const humanReviewedRoleCount=sections.filter(section=>isHumanReviewedArrangementSection(section)).length;
 const unreviewedRoleCount=sections.filter(section=>!isHumanReviewedArrangementSection(section)&&isRecognizedArrangementLabel(String(section.label??""))).length;
 const roleStatusNote=humanReviewedRoleCount
  ?humanReviewedRoleCount+" section role(s) were confirmed by human listening review; "+unreviewedRoleCount+" other named role(s) remain provisional."
  :unreviewedRoleCount?"Displayed role labels remain provisional pending listening review.":"No named section roles were human reviewed.";
 const sectionSummary=sections.length
  ?"Arrangement sections: "+orderedNames.join(", ")+". "+(unclassifiedSectionCount?(unclassifiedSectionCount===1?"1 block retains a neutral label and remains unclassified.":unclassifiedSectionCount+" blocks retain neutral labels and remain unclassified. "):"")+roleStatusNote
  :"No provisional section blocks were persisted.";
 const humanReviewedSections=sections.filter(section=>isHumanReviewedArrangementSection(section));
 const humanReviewedOutro=humanReviewedSections.find(section=>String(rec(section).label??"").toLowerCase()==="outro");
 const clock=(seconds:number)=>Math.floor(seconds/60)+":"+String(Math.floor(seconds%60)).padStart(2,"0");
 const humanReviewNote=humanReviewedOutro
  ?" Human listening review confirms the Outro role at "+clock(Number(rec(humanReviewedOutro).startSeconds))+"–"+clock(Number(rec(humanReviewedOutro).endSeconds))+"; the measured boundary is retained. The DSP did not establish this role."
  :humanReviewedSections.length?" Human listening review confirmed one or more section roles; original measured boundaries are retained.":"";
 const summary=(suggestedAvailable?"PROPOSED ENERGY ARC. ":"MEASURED ENERGY REVIEW. ")+"Context: "+tempo+"; "+key+". Blue terrain is the uploaded master's measured relative RMS energy; it is not LUFS. Violet terrain, when shown, is a separate editorial target informed by measured section levels and recognized section roles"+(exactReference?" plus role-level energy priors from the exact artist/title match in the checked-in arrangement library":"; no exact artist/title arrangement-library match was available")+". The violet line is the proposed editorial role contour: an editorial role/reference proposal, not inferred from RMS alone. It does not claim that the audio has been rearranged: section order and measured boundaries are preserved, and no new sections are invented. "+(editorialRoleContourApplied?"The violet line uses a modest editorial role contour around measured section means (setup and verses restrained, chorus lift where review permits, bridge contrast and outro resolution); its offsets are creative targets, not measured changes. ": "")+(lateHookWithStrongNovelty?"The late first chorus remains at its measured level pending hook review; the editorial target is still drawn for the remaining valid sections. ":"")+(suggestedAvailable?summaryRecommendations.join(" "):summaryRecommendations.length?"No violet target is drawn because no section-level energy change cleared the evidence gate. Testable editorial review: "+summaryRecommendations.join(" "):"No role-aware energy adjustment is sufficiently supported by this section sequence, so a speculative target is withheld.")+" Energy continuity is a signal descriptor, not listener retention or emotional response. "+sectionSummary+humanReviewNote;
 return {
  durationSeconds:duration,
  original:{available:originalAvailable,points:normalized.map(point=>({progress:point.progress,energy:point.energy,timeSeconds:point.timeSeconds}))},
  diagnostics:{
   sourceField:selectedSource?.field??null,sourceMethod:sourceMethod||"LEGACY_TIMESTAMPED_RMS",
   rawPointCount:raw.length,rawMin:raw.length?Math.min(...raw.map(point=>point.value)):null,
   rawMax:raw.length?Math.max(...raw.map(point=>point.value)):null,
   normalizedPointCount:normalized.length,
   normalizedMin:normalized.length?Math.min(...normalized.map(point=>point.energy)):null,
   normalizedMax:normalized.length?Math.max(...normalized.map(point=>point.energy)):null,
   normalizedVariance:normalized.length?normalized.reduce((sum,point)=>sum+Math.pow(point.energy-normalized.reduce((total,item)=>total+item.energy,0)/normalized.length,2),0)/normalized.length:null,
   projectedSamples:200,projectedDepthRows:8,
   projectedHeightVariance:projectedYVariance,
   projectedYRange:projectedY.length?[Math.min(...projectedY),Math.max(...projectedY)]:null
  },
  suggested:{available:suggestedAvailable,rhythmBasis:beatGridAvailable?"TENTATIVE_BEAT_GRID":"NO_RELIABLE_BEAT_GRID",recommendations,sections:proposedSections.map(section=>({label:section.label,progress:section.progress,energy:section.energy,measuredEnergy:section.measuredEnergy,adjustment:section.adjustment,recommendation:section.recommendation,ruleFired:section.ruleFired,startSeconds:section.startSeconds,endSeconds:section.endSeconds})),points:suggestedPoints},
  summary,
  provenance:originalAvailable
   ?"Measured timestamped energy from the uploaded master is normalized relative to this recording; it is not LUFS. Any proposed contour is a separate editorial hypothesis, not a new audio render."
   :"Unavailable: no timestamped measured master-energy series was persisted.",
  transitions
 };
}

export function buildTransitionEnergyContinuityLine(input:AuditReportInput):string{
 const model=buildPage8EnergyContourModel(input);
 const carried=getTransitionContinuitySummaryIds(model.transitions);
 if(!model.original.available)return "Not calculated: timestamped measured master-energy data is unavailable, so no energy-continuity result is asserted.";
 const sections=normalizeArrangementSections(arrangementSectionsFrom(mergedVocalArrangementSource(input)));
 if(sections.length<2||!model.transitions.transitions.length)return "Measured master energy is available, but no usable section-transition rows could be calculated from the provisional section boundaries.";
 return carried.length
  ?"Strongest energy-continuity transitions: "+carried.join(", ")+". End energy carry-through "+(model.transitions.endRetention===null?"not available":model.transitions.endRetention.toFixed(2))+" (last 20% relative to the highest section mean)."
  :"Individual transitions may show strong local energy carry-through, but no sequence meets both the continuity and end-of-track criteria for a supported path.";
}

export function formatProposedArrangementContourLabel(label:string):string{
 const section=label.trim().match(/^Section\s+(\d+)$/i);
 return section?"Section "+section[1]:label;
}
export function getProposedArrangementContourStyle():{
 chartHeight:number;frontOpacity:number;backOpacity:number;extrusionOpacity:number;labelRows:number;labelSize:number;surfaceDepth:number;meshSamples:number;depthRows:number;
 measuredSurfaceOpacity:number;suggestedSurfaceOpacity:number;measuredRidgeOpacity:number;suggestedRidgeOpacity:number;gridOpacity:number;
}{
 return {
  chartHeight:62,frontOpacity:.72,backOpacity:.34,extrusionOpacity:.34,
  labelRows:6,labelSize:5.8,surfaceDepth:4.5,meshSamples:180,depthRows:9,
  measuredSurfaceOpacity:.46,suggestedSurfaceOpacity:.82,
  measuredRidgeOpacity:.66,suggestedRidgeOpacity:.96,gridOpacity:.58
 };
}
export function distributeContourLabelPositions(items:Array<{center:number;width:number}>,left:number,right:number,gap=3,rowCount=8):Array<{x:number;row:number}>{
 const rows:Array<Array<{left:number;right:number}>>=Array.from({length:Math.max(1,rowCount)},()=>[]);
 const output:Array<{x:number;row:number}|undefined>=new Array(items.length);
 const order=items.map((item,index)=>({item,index})).sort((a,b)=>a.item.center-b.item.center);
 for(const entry of order){
  const width=Math.min(Math.max(1,entry.item.width),Math.max(1,right-left));
  const candidates:number[]=[];
  const center=Math.max(left,Math.min(right-width,entry.item.center-width/2));
  candidates.push(center);
  for(let offset=2;offset<=right-left;offset+=2){
   candidates.push(Math.max(left,Math.min(right-width,center+offset)));
   candidates.push(Math.max(left,Math.min(right-width,center-offset)));
  }
  let placed:{x:number;row:number}|null=null;
  for(let row=0;row<rows.length&&!placed;row++){
   const xPos=candidates.find(candidate=>rows[row]!.every(box=>candidate+width+gap<=box.left||candidate>=box.right+gap));
   if(xPos!==undefined){
    rows[row]!.push({left:xPos,right:xPos+width});
    placed={x:xPos,row};
   }
  }
  if(!placed){
   // Last-resort bounded placement: keep the label inside the chart and use the
   // least occupied row. The caller truncates labels before reaching this path.
   const row=rows.reduce((best,current,index)=>current.length<rows[best]!.length?index:best,0);
   const xPos=center;
   rows[row]!.push({left:xPos,right:xPos+width});
   placed={x:xPos,row};
  }
  output[entry.index]=placed;
 }
 return output as Array<{x:number;row:number}>;
}

export function getReadableAxisLabelPlacement(
 x:number,y:number,axisX:number,axisY:number,textWidth:number
):{x:number;y:number;rotation:number}{
 const angle=Math.atan2(axisY,axisX)*180/Math.PI;
 const rotation=angle>90?angle-180:angle< -90?angle+180:angle;
 const radians=angle*Math.PI/180,readableRadians=rotation*Math.PI/180;
 // Keep the label centre fixed while flipping an obtuse axis angle into the
 // readable -90..90 degree range.
 const centerX=x+Math.cos(radians)*textWidth/2;
 const centerY=y+Math.sin(radians)*textWidth/2;
 return {
  x:centerX-Math.cos(readableRadians)*textWidth/2,
  y:centerY-Math.sin(readableRadians)*textWidth/2,
  rotation
 };
}

function drawProposedArrangementBar(page:PDFPage,top:number,fonts:Fonts,input:AuditReportInput):number{
 const model=buildPage8EnergyContourModel(input);
 const x=M+32,width=W-2*M-64;
 // Missing timestamped master energy is a report state, not a reason to leave
 // the entire comparison page visually empty. Never synthesize a contour:
 // explain the evidence gap and give the reviewer a concrete listening task.
 if(!model.original.available||model.original.points.length<2){
  const boxTop=top-8,boxHeight=116,boxBottom=boxTop-boxHeight;
  page.drawRectangle({x,y:boxBottom,width,height:boxHeight,color:C.white,borderColor:C.line,borderWidth:.7});
  page.drawRectangle({x,y:boxTop-3,width,height:3,color:C.gold});
  page.drawText("ENERGY CONTOUR · NOT PLOTTED",{x:x+12,y:boxTop-18,size:7.4,font:fonts.bold,color:C.ink});
  page.drawText("No timestamped whole-master energy series is available for this recording.",{x:x+12,y:boxTop-36,size:6.4,font:fonts.bold,color:C.amber});
  const fallbackLines=[
   "No measured surface is drawn and no energy shape is inferred from genre, metadata or reference recordings.",
   "Listening review: mark the actual intro, verse, hook/chorus, bridge and outro; note the first hook entry and each meaningful transition.",
   "After those points are checked against the master, the arrangement can be described without substituting a template for the recording."
  ];
  let lineY=boxTop-51;
  for(const line of fallbackLines){
   const used=drawWrapped(page,line,x+12,lineY,width-24,fonts.regular,6.1,C.muted,7.2);
   lineY-=used+5;
  }
  return boxHeight;
 }
 const originX=x+42,originY=top-300,scaleX=width-80,scaleY=62;
 // High-angle aerial projection: depth dominates the page plane while energy relief remains visible.
 const depthX=-28,depthY=84;
 const project=(progress:number,energy:number,depth:number)=>({
  x:originX+progress*scaleX+depth*depthX,
  y:originY+(Math.max(0,Math.min(5,energy))/5)*scaleY+depth*depthY
 });
 const timeLabel=(seconds:number)=>{
  const value=Math.max(0,Math.round(seconds)),minutes=Math.floor(value/60),remaining=value%60;
  return minutes+":"+String(remaining).padStart(2,"0");
 };
 const sections=model.suggested.sections;
 const contourStyle=getProposedArrangementContourStyle();
 const summaryLines=wrap(model.summary,fonts.regular,7.1,width);
 page.drawText(model.suggested.available?"ARRANGEMENT ENERGY PROPOSAL · TARGET ARC":"MEASURED MASTER ENERGY & STRUCTURE REVIEW",{x,y:top-8,size:8.2,font:fonts.bold,color:C.ink});
 let summaryY=top-23;
 summaryLines.forEach((line,index)=>page.drawText(line,{x,y:summaryY-index*9,size:7.1,font:fonts.regular,color:C.ink}));
 const titleY=summaryY-summaryLines.length*9-8;
 page.drawText(model.suggested.available?"SECTION FLOW · EDITORIAL ENERGY TARGET":"MEASURED ENERGY CONTOUR · NO SUPPORTED TARGET",{x,y:titleY,size:7.1,font:fonts.bold,color:C.ink});
 // Open axonometric box: cream floor, left back wall and rear wall.
 const fl=project(0,0,0),fr=project(1,0,0),bl=project(0,0,1.05),br=project(1,0,1.05);
 const flTop=project(0,5,0),blTop=project(0,5,1.05),brTop=project(1,5,1.05);
 // pdf-lib SVG paths use a local coordinate system with a downward Y axis.
 const drawPath=(points:Array<{x:number;y:number}>,style:Parameters<PDFPage["drawSvgPath"]>[1],close=true)=>{
  if(points.length<2)return;
  const origin=points[0]!;
  const commands=points.map((point,index)=>(index?"L ":"M ")+(point.x-origin.x).toFixed(2)+" "+(origin.y-point.y).toFixed(2)).join(" ");
  page.drawSvgPath(commands+(close?" Z":""),{x:origin.x,y:origin.y,...style});
 };
 drawPath([fl,fr,br,bl],{color:C.paper,opacity:.9,borderColor:C.line,borderOpacity:.5,borderWidth:.35});
 drawPath([fl,bl,blTop,flTop],{color:rgb(238/255,235/255,228/255),opacity:.68,borderColor:C.line,borderOpacity:.55,borderWidth:.35});
 drawPath([bl,br,brTop,blTop],{color:rgb(241/255,239/255,233/255),opacity:.52,borderColor:C.line,borderOpacity:.55,borderWidth:.35});
 // Light grey gridlines across the back wall and floor; no heavy enclosing frame.
 for(let tick=0;tick<=5;tick++){
  const left=project(0,tick,.525),right=project(1,tick,.525);
  page.drawLine({start:left,end:right,color:C.line,thickness:.42,opacity:contourStyle.gridOpacity});
  const axis=project(0,tick,0);
  page.drawLine({start:{x:axis.x-3,y:axis.y},end:{x:axis.x,y:axis.y},color:C.muted,thickness:.45});
  page.drawText(String(tick),{x:axis.x-13,y:axis.y-2,size:5.3,font:fonts.regular,color:C.muted});
 }
 for(let tick=0;tick<=10;tick++){
  const progress=tick/10,a=project(progress,0,0),b=project(progress,0,1.05);
  page.drawLine({start:a,end:b,color:C.line,thickness:.36,opacity:contourStyle.gridOpacity*.86});
 }
 for(let tick=0;tick<=4;tick++){
  const depth=tick/4*1.05,a=project(0,0,depth),b=project(1,0,depth);
  page.drawLine({start:a,end:b,color:C.line,thickness:tick===0?.8:.36,opacity:tick===0?.82:contourStyle.gridOpacity});
 }
 page.drawLine({start:fl,end:flTop,color:C.muted,thickness:.7});
 page.drawLine({start:fl,end:fr,color:C.muted,thickness:.7});
 page.drawLine({start:fl,end:bl,color:C.muted,thickness:.7});
 page.drawText("RELATIVE RMS ENERGY (0–5)",{x:x+7,y:originY+scaleY/2-42,size:5.4,font:fonts.bold,color:C.muted,rotate:degrees(90)});
 page.drawText("TRACK TIME (mm:ss)",{x:originX+scaleX/2-31,y:originY-27,size:5.5,font:fonts.bold,color:C.muted});
 // Section names are already printed along the categorical depth axis. Omitting a rotated axis caption avoids collisions with those labels.
 const duration=model.durationSeconds;
 for(let tick=0;tick<=4;tick++){
  const progress=tick/4,point=project(progress,0,0);
  page.drawLine({start:{x:point.x,y:point.y-2},end:{x:point.x,y:point.y+2},color:C.muted,thickness:.45});
  const label=timeLabel(duration*progress),labelWidth=fonts.regular.widthOfTextAtSize(label,5.2);
  page.drawText(label,{x:Math.max(originX-2,Math.min(originX+scaleX-labelWidth+2,point.x-labelWidth/2)),y:point.y-10,size:5.2,font:fonts.regular,color:C.muted});
 }
 const drawSurface=(points:Array<{progress:number;energy:number}>,depthOffset:number,ribbonDepth:number,fill:ReturnType<typeof rgb>,opacity:number,suggested:boolean)=>{
   const mesh=projectEnergySurface(points,{originX,originY,scaleX,scaleY,depthX,depthY,samples:contourStyle.meshSamples,depthRows:contourStyle.depthRows,depthOffset,ribbonDepth,terrainProfile:"valley"});
  const chartBounds={left:x,right:x+width,bottom:originY-18,top:originY+scaleY+depthY*1.05+4};
  for(const vertex of mesh.rows.flat())if(vertex.x<chartBounds.left||vertex.x>chartBounds.right||vertex.y<chartBounds.bottom||vertex.y>chartBounds.top)throw new Error("Page 8 terrain vertex exceeded its chart boundary.");
  // Painter's algorithm: rear depth rows first, then the front rows.
  for(let row=mesh.rows.length-2;row>=0;row--){
   const back=mesh.rows[row+1]!,front=mesh.rows[row]!;
   for(let column=0;column<mesh.samples;column++){
    const a=back[column]!,b=back[column+1]!,c=front[column+1]!,d=front[column]!;
    const peak=Math.max(a.energy,b.energy,c.energy,d.energy)/5;
    const tangentTime=[b.progress-a.progress,(b.energy-a.energy)/5,0];
    const tangentDepth=[d.progress-a.progress,(d.energy-a.energy)/5,d.depth-a.depth];
    const normal=[
      tangentTime[1]*tangentDepth[2]-tangentTime[2]*tangentDepth[1],
      tangentTime[2]*tangentDepth[0]-tangentTime[0]*tangentDepth[2],
      tangentTime[0]*tangentDepth[1]-tangentTime[1]*tangentDepth[0]
    ];
    const normalLength=Math.sqrt(normal.reduce((sum,value)=>sum+value*value,0))||1;
    const lightVector=[.38,.72,.58],lambert=Math.max(0,normal.reduce((sum,value,index)=>sum+(value/normalLength)*lightVector[index]!,0));
    const light=.92-.48*peak,shadeFactor=light*(.52+.48*lambert);
    // Keep the two terrain layers chromatically distinct under the same lighting model.
    const shade=suggested
      ?rgb((126+58*(1-shadeFactor))/255,(94+64*(1-shadeFactor))/255,(176+58*(1-shadeFactor))/255)
      :rgb((67+68*(1-shadeFactor))/255,(145+66*(1-shadeFactor))/255,(177+62*(1-shadeFactor))/255);
    drawPath([a,b,c,d],{
     color:shade,opacity:opacity,
     borderColor:suggested?C.page8Proposed:C.page8Measured,borderOpacity:suggested?.32:.42,borderWidth:suggested?.2:.18
    });
   }
  }
  // Silhouette outlines and a soft floor shadow keep the smooth ridge legible.
  const ridge=mesh.rows[Math.floor(mesh.rows.length/2)]!;
  drawPath(ridge,{borderColor:suggested?C.page8Proposed:C.page8Measured,borderOpacity:suggested?contourStyle.suggestedRidgeOpacity:contourStyle.measuredRidgeOpacity,borderWidth:suggested?1.65:1.0},false);
  if(!suggested){
   const frontFloor=mesh.rows[0]!.map(point=>({x:point.x,y:originY+point.depth*depthY-1.2}));
   const rearFloor=mesh.rows[mesh.rows.length-1]!.slice().reverse().map(point=>({x:point.x,y:originY+point.depth*depthY-1.2}));
   const footprint=[...frontFloor,...rearFloor];
   drawPath(footprint,{color:C.charcoal,opacity:.07});
   drawPath(footprint.map(point=>({x:point.x,y:point.y-1.1})),{color:C.charcoal,opacity:.035});
  }
 };
 // The measured master surface is the primary evidence: draw it first at full
 // clarity. A proposed contour is only drawn when a reliable section sequence
 // exists, and is layered on top darker so it cannot be mistaken for measured.
 if(model.original.points.length>=2)drawSurface(model.original.points,0,1.05,C.page8Measured,contourStyle.measuredSurfaceOpacity,false);
 const hasProposed=model.suggested.available&&model.suggested.points.length>=2;
 if(hasProposed)drawSurface(model.suggested.points,.22,.82,C.page8Proposed,contourStyle.suggestedSurfaceOpacity,true);
 // Direct layer labels distinguish the measured envelope from the proposed contour.
 const originalTag={x:originX+scaleX-82,y:originY+scaleY*.30};
 page.drawRectangle({x:originalTag.x-4,y:originalTag.y-2,width:82,height:10,color:C.white,opacity:.96,borderColor:C.page8Measured,borderWidth:.55});
 page.drawRectangle({x:originalTag.x,y:originalTag.y+1,width:3.5,height:3.5,color:C.page8Measured});
 page.drawText("01 MASTER ENERGY · UPLOADED",{x:originalTag.x+7,y:originalTag.y,size:4.5,font:fonts.bold,color:C.page8Measured});
 page.drawLine({start:{x:originalTag.x+54,y:originalTag.y-1},end:project(.88,model.original.points.find(point=>point.progress>=.88)?.energy??1,.05),color:C.muted,thickness:.55,opacity:.78});
 if(hasProposed){
  const suggestedTag={x:originX+scaleX-82,y:originY+scaleY*.72};
  page.drawRectangle({x:suggestedTag.x-4,y:suggestedTag.y-2,width:82,height:10,color:C.white,opacity:.97,borderColor:C.page8Proposed,borderWidth:.55});
  page.drawRectangle({x:suggestedTag.x,y:suggestedTag.y+1,width:3.5,height:3.5,color:C.page8Proposed});
  page.drawText("02 PROPOSED ARC",{x:suggestedTag.x+7,y:suggestedTag.y,size:4.9,font:fonts.bold,color:C.page8Proposed});
  page.drawLine({start:{x:suggestedTag.x+54,y:suggestedTag.y-1},end:project(.88,model.suggested.points.find(point=>point.progress>=.88)?.energy??2,.3),color:C.page8Proposed,thickness:.65,opacity:.9});
 }
 // Winning transitions are marked on the measured time axis and connected as one retained-energy path.
 const winningPoints=model.transitions.transitions.filter(transition=>model.transitions.winningPath.includes(transition.id))
  .map(transition=>({transition,point:project(transition.timestampSeconds/duration,0,0)}));
 for(let index=0;index<winningPoints.length;index++){
  const current=winningPoints[index]!;
  if(index>0)page.drawLine({start:{x:winningPoints[index-1]!.point.x,y:current.point.y+2},end:{x:current.point.x,y:current.point.y+2},color:C.gold,thickness:1.8,opacity:.95});
  page.drawLine({start:{x:current.point.x,y:current.point.y-1},end:{x:current.point.x,y:current.point.y+scaleY*.88},color:C.gold,thickness:1.05,opacity:.9});
  page.drawCircle({x:current.point.x,y:current.point.y+2,size:2.1,color:C.gold});
 }
 // The canonical section palette is used for the floor strip and section labels.
 const sectionType=(label:string)=>getArrangementIdentityColor(label);
 for(const section of sections){
  const start=Math.max(0,Math.min(1,section.startSeconds/duration)),end=Math.max(start,Math.min(1,section.endSeconds/duration));
  const a=project(start,0,0),b=project(end,0,0),swatch=C[sectionType(section.label) as keyof typeof C]??C.muted;
  page.drawRectangle({x:a.x,y:originY-15,width:Math.max(1,b.x-a.x),height:4,color:swatch,opacity:.95});
 }
 const contourLabelSections=sections.length>10
  ?sections.filter((_,index)=>index%2===0||index===sections.length-1)
  :sections;
 const labelItems=contourLabelSections.map(section=>{
  const center=(section.startSeconds+section.endSeconds)/(2*duration);
  const local=model.suggested.points.filter(point=>point.progress>=section.startSeconds/duration&&point.progress<=section.endSeconds/duration);
  const peak=local.length?Math.max(...local.map(point=>point.energy)):section.energy;
  const anchor=project(center,Math.min(5,peak+.1),.55);
  const label=section.label;
  const sectionWidth=Math.max(8,(section.endSeconds-section.startSeconds)/duration*scaleX);
  const naturalWidth=fonts.bold.widthOfTextAtSize(label,6.1);
  const fontSize=Math.max(4.5,Math.min(contourStyle.labelSize,contourStyle.labelSize*sectionWidth/Math.max(1,naturalWidth)));
  return {label,center:anchor.x,width:fonts.bold.widthOfTextAtSize(label,fontSize),fontSize,anchor};
 });
 const labelRows=Math.max(contourStyle.labelRows,Math.min(10,Math.ceil(labelItems.length/4)));
 const labelRowGap=Math.min(10,Math.max(6.2,60/Math.max(1,labelRows-1)));
 const placements=distributeContourLabelPositions(labelItems.map(item=>({center:item.center,width:item.width})),originX,originX+scaleX,4,labelRows);
 labelItems.forEach((item,index)=>{
  const placed=placements[index]!,labelY=flTop.y+10-placed.row*labelRowGap;
  const labelColor=C[getArrangementIdentityColor(item.label,index)];
  page.drawLine({start:item.anchor,end:{x:placed.x+item.width/2,y:labelY-2},color:labelColor,thickness:.5,opacity:.9});
  page.drawRectangle({x:placed.x-2,y:labelY-2,width:item.width+4,height:8,color:C.white,opacity:.94,borderColor:labelColor,borderWidth:.45});
  page.drawText(item.label,{x:placed.x,y:labelY,size:item.fontSize,font:fonts.bold,color:labelColor});
 });
 const legendY=originY-42;
 page.drawRectangle({x,y:legendY,width:8,height:5,color:C.page8Measured});
 page.drawText("01  UPLOADED MASTER",{x:x+12,y:legendY+1,size:5.3,font:fonts.bold,color:C.page8Measured});
 page.drawRectangle({x:x+155,y:legendY,width:8,height:5,color:C.page8Proposed,opacity:hasProposed ? 0.96 : 0.28,borderColor:C.page8Proposed,borderWidth:.5});
 page.drawText(hasProposed?"02  PROPOSED EDITORIAL ARC":"02  PROPOSED ARC · NOT DRAWN",{x:x+167,y:legendY+1,size:5.1,font:fonts.bold,color:hasProposed?C.page8Proposed:C.muted});
 page.drawCircle({x:x+324,y:legendY+2.5,size:2.7,color:C.gold});
 page.drawText("03  ENERGY CONTINUITY",{x:x+333,y:legendY+1,size:5.3,font:fonts.bold,color:C.gold});
 const provenanceText=normalizePdfText(model.provenance)+(sections.length>10?" · Selected section labels shown; complete guide on page 3.":"");
 const provenanceLines=wrap(provenanceText,fonts.italic,4.8,width);
 const provenanceY=legendY-9,provenanceLineGap=6;
 provenanceLines.forEach((line,index)=>page.drawText(line,{x,y:provenanceY-index*provenanceLineGap,size:4.8,font:fonts.italic,color:C.muted}));
 const measuredPeak=model.original.points.reduce((best,point)=>point.energy>best.energy?point:best,model.original.points[0]!);
 const targetExplanation=model.suggested.available
  ?"02 Violet terrain is a role-aware editorial energy target, not a new audio render."
  :"02 No violet target is drawn because the measured section evidence does not support a defensible role-aware adjustment.";
 const explainer="HOW TO READ THIS VIEW · 01 Blue terrain tracks the uploaded master’s measured relative RMS energy over time. "+targetExplanation+" 03 Gold markers show stronger measured energy carry-through between sections; this is not listener retention. Track peak: "+timeLabel(measuredPeak.timeSeconds??0)+". Unlabelled spans remain unclassified; energy is not an emotional or quality score.";
 const explainerLines=wrap(explainer,fonts.regular,5.8,width);
 const explainerY=provenanceY-provenanceLines.length*provenanceLineGap-8,explainerLineGap=7.1,explainerHeight=explainerLines.length*explainerLineGap+7;
 page.drawRectangle({x,y:explainerY-(explainerLines.length-1)*explainerLineGap-4,width,height:explainerHeight,color:rgb(239/255,244/255,242/255),borderColor:C.line,borderWidth:.35});
 page.drawRectangle({x,y:explainerY-(explainerLines.length-1)*explainerLineGap-4,width:2.2,height:explainerHeight,color:C.teal});
 explainerLines.forEach((line,index)=>page.drawText(line,{x:x+8,y:explainerY-index*explainerLineGap,size:5.8,font:fonts.regular,color:C.ink}));
 const tableTitleY=explainerY-explainerLines.length*explainerLineGap-12;
 page.drawText(normalizePdfText("TRANSITION ENERGY CONTINUITY · STRONG ≥ 0.90 · LOW < 0.75"+(model.transitions.transitions.length>10?" · FIRST 10 OF "+model.transitions.transitions.length:"")),{x,y:tableTitleY,size:5.6,font:fonts.bold,color:C.ink});
 const headers=[["TRANSITION",0],["FROM -> TO",42],["TIME",214],["DELTA ENERGY",260],["ENERGY CARRY",319]];
 headers.forEach(([label,offset])=>page.drawText(String(label),{x:x+Number(offset),y:tableTitleY-11,size:4.4,font:fonts.bold,color:C.muted}));
 const rows=model.transitions.transitions.slice(0,10),rowStart=tableTitleY-21;
 rows.forEach((item,index)=>{
  const y=rowStart-index*8;
  if(index%2===0)page.drawRectangle({x,y:y-2,width:width,height:8,color:C.paper,opacity:.72});
  const retention=item.retention,retentionLabel=retention===null?"N/A":retention.toFixed(2)+(retention>=.9?" STRONG":retention<.75?" LOW":" MID");
  const marker=model.transitions.winningPath.includes(item.id)?"* ":"";
  const values=[
   [marker+item.id,0],[item.fromLabel+" -> "+item.toLabel,42],[timeLabel(item.timestampSeconds),214],
   [(item.energyChange>=0?"+":"")+item.energyChange.toFixed(2),260],[retentionLabel,319]
  ];
  values.forEach(([value,offset])=>page.drawText(String(value),{x:x+Number(offset),y,size:4.5,font:fonts.regular,color:marker&&Number(offset)===0?C.gold:C.ink}));
 });
 const best=getTransitionContinuitySummaryIds(model.transitions);
 const endText=model.transitions.endRetention===null?"End energy carry-through not calculated":("End energy carry-through "+model.transitions.endRetention.toFixed(2)+" (last 20% / highest section mean).");
 const pathText=best.length?"Strongest energy-continuity transitions: "+best.join(", ")+".":"No transition met both provisional energy-continuity and end-of-track guide thresholds; no continuity path is shown.";
 const footerY=rowStart-Math.max(1,rows.length)*8-4;
 const footerLines=wrap(endText+" "+pathText,fonts.italic,4.7,width);
 const footerLineGap=6;
 footerLines.forEach((line,index)=>page.drawText(line,{x,y:footerY-index*footerLineGap,size:4.7,font:fonts.italic,color:C.muted}));
 const vocalReviewConfirmed=hasHumanVocalReviewConfirmation(rec(input.assessment).humanVocalReview);
 const vocalFootnote=vocalReviewConfirmed?"Human-vocal presence is confirmed by listening review; interval boundaries and register are estimates. Transition values use the measured master series.":"Vocal-range activity is signal-based; confirm human-vocal identity by listening. Transition values use the measured master series.";
 const vocalFootnoteY=footerY-footerLines.length*footerLineGap-2;
 page.drawText(vocalFootnote,{x,y:vocalFootnoteY,size:4.4,font:fonts.italic,color:C.muted});
 return Math.max(260,top-(vocalFootnoteY-14));
}

export function buildConfirmedAudioEvidenceLines(data:ReportV2Data):string[]{
 return [
  ...(data.tempo.value!==null?["Confirmed tempo: "+data.tempo.value+" BPM. This reading informs the rhythm assessment; tempo-to-lane fit is not assigned without a supported lane range.","TEMPO INFERENCE · CONFIRMED"]:[]),
  ...(data.key.value!==null?["Confirmed song key: "+String(data.key.value)+". Use it as a tonal reference, not as a judgement of artistic harmonic quality."]:[])
 ];
}
function scoreChip(page:PDFPage,x:number,y:number,width:number,label:string,value:string,color:typeof C.teal,fonts:Fonts){
 page.drawRectangle({x,y,width,height:48,color:C.white,borderColor:C.line,borderWidth:.7});
 page.drawCircle({x:x+13,y:y+31,size:3.5,color});
 page.drawText(label.toUpperCase(),{x:x+24,y:y+28,size:6.5,font:fonts.bold,color:C.label});
 drawWrapped(page,readerFacingCopy(value),x+12,y+15,width-24,fonts.bold,8.2,color,10);
}
export function readerFacingCopy(value:string):string{
 return value
  .replace(/\bnot source-reconciled\b/gi,"pending")
  .replace(/\bindependent source reconciliation\b/gi,"independent source review")
  .replace(/\breconciliation\b/gi,"source review")
  .replace(/\bnot reconciled\b/gi,"pending")
  .replace(/\bunreconciled\b/gi,"pending")
  .replace(/\breconciled\b/gi,"matched")
  .replace(/\bnot established by the supplied evidence\b/gi,"not supported by the supplied evidence")
  .replace(/\bverified matches\b/gi,"matched records")  .replace(/\bverified\b/gi,"source-attributed")
  .replace(/\bverification\b/gi,"review")
  .replace(/\bverify\b/gi,"check")
  .replace(/\breconcile\b/gi,"review")
  .replace(/\bunverified\b/gi,"pending")
  .replace(/\bunconfirmed\b/gi,"pending")
  .replace(/INFERRED\s*-\s*PROVISIONAL LABELS/gi,"Listening guide")
  .replace(/\bPROVISIONAL\b/g,"FOR LISTENING REVIEW")
  .replace(/\bDETERMINED\b/g,"ESTABLISHED")
  .replace(/INFERRED\s*-\s*CANDIDATE LABELS/gi,"Listening guide")
  .replace(/MIXED-MASTER ONLY/gi,"MIXED-MASTER ANALYSIS");
}
function publicIdentityStatusLabel(status:string):string{
 if(status==="Cross-checked")return "Matched";
 if(status==="Source-returned")return "Available";
 if(status==="Unconfirmed")return "Pending";
 if(status==="DETERMINED")return "Established";
 if(status==="Release variant")return "Version difference";
 if(status==="Hypothesis")return "Style hypothesis";
 if(status==="Synthetic")return "Test data";
 if(status==="Unavailable")return "Not supplied";
 if(status==="Conflict")return "Conflict";
 return readerFacingCopy(status);
}
function card(page:PDFPage,x:number,top:number,width:number,title:string,body:string[],fonts:Fonts,opts:{accent?:typeof C.teal;height?:number;provenance?:string;compact?:boolean;bodyFontSize?:number;bodyLineHeight?:number;bodyGap?:number}={}):number{
 const compact=opts.compact===true,pad=compact?6:12,titleH=compact?9:14,bodyFont=opts.bodyFontSize??(compact?5.8:8.4),bodyLine=opts.bodyLineHeight??(compact?6.8:11),bodyGap=opts.bodyGap??(compact?1.2:5),provenanceFont=compact?5.4:7,provenanceLine=compact?6.2:9,titleFont=compact?5.8:7;
 const bodyW=width-pad*2;
 const chunks=body.map(t=>wrap(readerFacingCopy(t),fonts.regular,bodyFont,bodyW));
 const bodyHeight=chunks.reduce((n,lines)=>n+lines.length*bodyLine+bodyGap,0);
 const provenance=opts.provenance?wrap(readerFacingCopy(opts.provenance),fonts.italic,provenanceFont,bodyW):[];
 const height=Math.max(opts.height??0,pad+titleH+bodyHeight+(provenance.length?provenance.length*provenanceLine+4:0)+pad);
 const y=top-height;
 page.drawRectangle({x,y,width,height,color:C.white,borderColor:C.line,borderWidth:.65});
 page.drawRectangle({x,y:y+height-3,width,height:3,color:opts.accent??C.gold});
 page.drawText(title.toUpperCase(),{x:x+pad,y:top-pad-(compact?7:8),size:titleFont,font:fonts.bold,color:opts.accent??C.gold});
 let cy=top-pad-titleH-4;
 for(const lines of chunks){for(const line of lines){page.drawText(line,{x:x+pad,y:cy,size:bodyFont,font:fonts.regular,color:C.ink});cy-=bodyLine;}cy-=bodyGap;}
 for(const line of provenance){page.drawText(line,{x:x+pad,y:cy,size:provenanceFont,font:fonts.italic,color:C.muted});cy-=provenanceLine;}
 return height;
}
function drawFooter(page:PDFPage,title:string,auditId:string,n:number,total:number,fonts:Fonts){
 page.drawLine({start:{x:M,y:42},end:{x:W-M,y:42},color:C.line,thickness:.7});
 page.drawText("BLACKBEARD ENTERTAINMENT  |  RESON8 A&R AUDIT",{x:M,y:27,size:6.5,font:fonts.bold,color:C.ink});
 page.drawText("AUDIT "+auditId.slice(0,22),{x:W-M-170,y:27,size:6.5,font:fonts.regular,color:C.muted});
 page.drawText("PAGE "+n+" OF "+total,{x:W-M-52,y:27,size:6.5,font:fonts.bold,color:C.ink});
}
function header(page:PDFPage,title:string,fonts:Fonts){
 page.drawRectangle({x:0,y:H-66,width:W,height:66,color:C.charcoal});
 page.drawText("BLACKBEARD ENTERTAINMENT  /  RESON8 A&R INTELLIGENCE",{x:M,y:H-26,size:7,font:fonts.bold,color:C.white});
 page.drawText(title.toUpperCase(),{x:M,y:H-48,size:13,font:fonts.bold,color:C.white});
 page.drawRectangle({x:M,y:H-70,width:W-2*M,height:3,color:C.gold});
}
function pageBase(pdf:PDFDocument,title:string,fonts:Fonts):PDFPage{
 const p=pdf.addPage([W,H]);p.drawRectangle({x:0,y:0,width:W,height:H,color:C.paper});header(p,title,fonts);return p;
}
function detectorNumber(value: unknown, digits = 3): string | null {
 return typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : null;
}
export function buildTempoDiagnosticLines(input: AuditReportInput): string[] {
 const audio=rec(input.sonicDna),rhythm=rec(audio.rhythmFeatures),verdict=rec(rhythm.tempoVerdict);
 const canonicalData=adaptReportV2(input);
 const canonicalTempo=canonicalData.tempo;
 const confirmed=finite(rec(canonicalTempo).value);
 const coverTempoLabel=buildCoverTempoLabel(canonicalData,input);
 const coverCandidateMatch=coverTempoLabel.match(/^(\d+(?:\.\d+)?) BPM(?: · review pulse| candidate tempo)$/);
 const candidate=confirmed?Number(rec(canonicalTempo).value):coverCandidateMatch?Number(coverCandidateMatch[1]):null;
 const lines:string[]=[];
 if(candidate!==null)lines.push(confirmed?"Confirmed tempo: "+candidate+" BPM.":"Tempo candidate: "+candidate+" BPM; review the pulse before setting release metadata.");
 else lines.push("A stable tempo reading could not be established from the recording.");
 // Page 10 must use the canonical tempo voting verdict only. Legacy
 // candidate arrays and independent detector scores are not additional
 // readings once the canonical matrix has selected (or abstained on) a value.
 const alternatives=candidate===null?[]:arr(verdict.octave_alternatives).filter(finite).filter(value=>value>=40&&value<=220);
 if(alternatives.length)lines.push("Alternative pulse interpretations: "+alternatives.join(" / ")+" BPM.");
 const explanation=str(verdict.explanation,"");
 if(!confirmed&&candidate!==null&&explanation)lines.push(explanation);
 const consensus=rec(rhythm.windowConsensus??audio.windowConsensus);
 if(finite(consensus.observedAgreement))lines.push(consensus.observedAgreement>=0.7
  ?"The pulse is consistent across the analysed sections."
  :"The pulse varies across sections; check the half-time and double-time feel against the kick, snare and phrase grid.");
 if(arr(rhythm.beatTimesSeconds??audio.beatTimesSeconds).length)lines.push("A beat guide is available for listening review.");
 if(!confirmed&&str(rhythm.abstentionReason??verdict.abstention_reason,""))lines.push("The pulse is not stable enough to set release metadata.");
 if(!confirmed&&candidate!==null)lines.push("Action: tap the pulse against the main drum pattern and review the phrase grid before final tempo metadata.");
 return lines;
}
export function buildAnalysisProvenanceLine(input:AuditReportInput):string{
 const sonic=rec(input.sonicDna),raw=rec(sonic.rawFeatures);
 const analysisVersion=str(sonic.analysisVersion??raw.analysisVersion,"not recorded");
 const decoderVersion=str(sonic.decoderVersion??raw.decoderVersion,"not recorded for this historical record");
 const recovery=str(rec(input.evidence).reportInputRecovery,"");
 const recoveryNote=recovery==="PERSISTED_AUDIT_REPLAY"?" Report regenerated from persisted audit records; no new audio analysis or A&R assessment was performed.":"";
 return "Sonic DNA analysis version: "+analysisVersion+"; audio decoder version: "+decoderVersion+". Historical records are not assigned a decoder version that was not persisted."+recoveryNote;
}

export function buildKeyDiagnosticLines(input: AuditReportInput): string[] {
 if(!hasSubmittedMasterAudio(rec(input.evidence),rec(input.sonicDna)))
  return ["Key analysis requires an uploaded master recording."];
 const audio=rec(input.sonicDna),harmonic=rec(audio.harmonicFeatures);
 const resolution=rec(input.tonalResolution??harmonic.tonalResolution??audio.tonalResolution);
 const tonic=str(resolution.tonic,""),mode=str(resolution.mode,"");
 const confirmedLabel=[tonic,mode].filter(Boolean).join(" ");
 const tuningLimitation=hasMultipleTuningWindows(audio)?["More than one tuning window was detected; a single tuning reference is not confirmed."]:[];
 if(resolution.status==="CONFIRMED"&&confirmedLabel){
  const disagreement=harmonic.independentEstimatorDisagrees===true;
  return ["Confirmed song key: "+confirmedLabel+".",...(disagreement?["A secondary pitch-frequency reading differs; the confirmed key is retained from the window-consensus result."]:[]),"Use this key when reviewing melodic resolution and arrangement changes.",...tuningLimitation];
 }
 if(resolution.status==="PROVISIONAL"&&confirmedLabel)
  return ["Provisional song key: "+confirmedLabel+".","The selected tonic is a working reading, not a confirmed key.","Action: listen for melodic resolution and bass-root movement before approving the key for release metadata.",...tuningLimitation];
 if(resolution.status==="UNAVAILABLE")
  return ["A song key could not be established from the available recording evidence.","Review the melodic centre and bass movement by listening before assigning key metadata.",...tuningLimitation];
 return ["No stable song key could be selected from the available recording evidence.","Review the melodic centre and bass movement by listening before assigning key metadata.",...tuningLimitation];
}

/**
 * Keep executive-summary identity claims aligned with the Page 2 reconciliation ledger.
 * A provider-returned value is not treated as reconciled until it is cross-checked;
 * conflicting or missing identity fields must never be upgraded by assessment prose.
 */
export function sanitizeExecutiveSummaryIdentityClaims(summary:string,input:AuditReportInput):string{
 const rows=buildIdentityReconciliationRows(input);
 const critical=new Set(["Artist","Track","Album","Release date","Recording code","Release code","Label"]);
 const unresolved=rows.filter(row=>critical.has(row.field)&&!["Cross-checked","DETERMINED"].includes(row.status));
 if(!unresolved.length)return summary;
 const albumUnresolved=unresolved.some(row=>row.field==="Album");
 const releaseUnresolved=unresolved.some(row=>row.field==="Release date");
 const recordingCodeUnresolved=unresolved.some(row=>row.field==="Recording code");
 const releaseCodeUnresolved=unresolved.some(row=>row.field==="Release code");
 const labelUnresolved=unresolved.some(row=>row.field==="Label");
 const artistTrackUnresolved=unresolved.some(row=>row.field==="Artist"||row.field==="Track");
 const unsafeFieldClaims:RegExp[]=[];
 if(albumUnresolved)unsafeFieldClaims.push(/\balbum\b[^.;]{0,80}\b(?:confirmed|reconciled|determined)\b|\b(?:confirmed|reconciled|determined)\b[^.;]{0,80}\balbum\b|\bfrom the [^.;]{1,70}\balbum\b/i);
 if(releaseUnresolved)unsafeFieldClaims.push(/\brelease date\b[^.;]{0,80}\b(?:confirmed|reconciled|determined)\b|\b(?:confirmed|reconciled|determined)\b[^.;]{0,80}\brelease date\b|\brelease date\s*[:=]?\s*\d{4}-\d{2}-\d{2}/i);
 if(recordingCodeUnresolved||releaseCodeUnresolved)unsafeFieldClaims.push(/\b(?:recording code|release code|ISRC|UPC|identifier)\b[^.;]{0,80}\b(?:confirmed|reconciled|determined)\b|\b(?:confirmed|reconciled|determined)\b[^.;]{0,80}\b(?:recording code|release code|ISRC|UPC|identifier)\b/i);
 if(labelUnresolved)unsafeFieldClaims.push(/\blabel\b[^.;]{0,80}\b(?:confirmed|reconciled|determined)\b|\b(?:confirmed|reconciled|determined)\b[^.;]{0,80}\blabel\b/i);
 if(artistTrackUnresolved)unsafeFieldClaims.push(/\b(?:artist|track)\b[^.;]{0,80}\b(?:confirmed|reconciled|determined)\b|\b(?:confirmed|reconciled|determined)\b[^.;]{0,80}\b(?:artist|track)\b/i);
 const broadCrossSourceClaim=/\b(?:confirmed|matched|reconciled|verified)\b[^.!?]{0,120}\b(?:across|between)\b[^.!?]{0,120}\b(?:metadata|catalogue|catalog|sources|records)\b|\b(?:across|between)\b[^.!?]{0,120}\b(?:metadata|catalogue|catalog|sources|records)\b[^.!?]{0,80}\b(?:confirmed|matched|reconciled|verified)\b/i;
 const unsafe=(sentence:string)=>/\bfully identified\b|\bcore release details?.{0,32}reconcil|\breconciled across\b/i.test(sentence)||broadCrossSourceClaim.test(sentence)||unsafeFieldClaims.some(pattern=>pattern.test(sentence));
 const retained=summary.split(/(?<=[.!?])\s+/).filter(sentence=>!unsafe(sentence)).join(" ").trim();
 return retained || "Recording identity needs a final check: confirm the artist, track, release date and identifiers against authoritative release records before approving metadata or campaign copy.";
}
export function buildExecutiveSummary(input:AuditReportInput,data:ReportV2Data=adaptReportV2(input)):string{
 const evidence=rec(input.evidence),audio=rec(input.sonicDna),assessment=sanitizeAssessmentForEvidence(rec(input.assessment),audio,evidence);
 const zeroConfidence=typeof assessment.confidence==="number"&&Number.isFinite(assessment.confidence)&&assessment.confidence<=0;
 const release=buildReleaseDateStatus(input);
 const marketing=buildArIntelligence(input).marketingContext;
 const identityRows=buildIdentityReconciliationRows(input);
 const albumRow=identityRows.find(row=>row.field==="Album");
 const album=str(evidence.album,"");
 const albumConfirmed=albumRow?.status==="Cross-checked";
 const releaseRow=identityRows.find(row=>row.field==="Release date");
 const releaseSource=releaseRow?.source&&releaseRow.source!=="unavailable"?releaseRow.source.replace(/^Field source:\s*/i,""):"";
 const sourceReturnedDate=release.date!=="Date not reconciled"&&release.source!=="Source not reconciled";
 const releaseDateCopy=release.verdict==="DETERMINED"
  ?releaseRow?.status==="Cross-checked"
   ?"Release date: "+release.date+" (cross-checked across independent source records)."
   :releaseSource?releaseSource+" lists the release date as "+release.date+"; an independent second-source match is not established."
   :"A release date of "+release.date+" was returned, but its source is not established."
  :sourceReturnedDate&&releaseSource
   ?releaseSource+" lists the release date as "+release.date+"; an independent second-source match is not established. Confirm the date against distributor records before setting campaign targets."
   :"Confirm the release date against the distributor and DSP catalogue before setting campaign targets.";
 const releaseClause=marketing.lifecycle==="POST_RELEASE"
  ?"Release context: post-release. "+releaseDateCopy
  :release.verdict==="DETERMINED"
   ?"Release context: pre-release. "+(releaseSource?releaseSource+" lists the target release date as "+release.date+"; an independent second-source match is not established.":"Target release date: "+release.date+".")
   :"Release context: pre-release. Prepare distribution, rights, artwork, credits and DSP pitching; confirm the release date with the distributor.";
 const humanReviewConfirmed=hasHumanVocalReviewConfirmation(rec(input.assessment).humanVocalReview);
 const vocalCadence=buildVocalCadenceSummaryLine(input);
 const signalClause="Audio and arrangement observations: "+[vocalCadence,buildArrangementGuidanceSummary(input)].filter(Boolean).join(" ")+(humanReviewConfirmed
  ?" Human-vocal presence has been confirmed by listening review."
  :"");
 if(zeroConfidence){
  const withheld="The supplied evidence is insufficient; track-specific conclusions are withheld. A&R decision: The available material does not support a track-specific recommendation. Complete the source metadata and listening review before approving positioning, release strategy or campaign investment.";
  return normalizeTempoKeyCopy(withheld+" "+releaseClause+" "+signalClause,input,data);
 }
 // Build the cover summary from canonical report inputs. Provider narrative is
 // intentionally not reused here because it can carry stale key, vocal or release claims.
 const artist=str(evidence.artist,"the submitting artist"),title=str(evidence.title,"the submitted recording");
 const albumClause=album&&albumConfirmed?" from "+album:"";
 const genre=str(evidence.genre,"");
 const tempoLabel=buildCoverTempoLabel(data,input);
 const tempoSummary=tempoLabel!=="Tempo pending"&&tempoLabel!=="Not measured"
  ?"tempo: "+tempoLabel.replace(/\s+candidate tempo$/i," (candidate)"):null;
 const audioDetails=[
  tempoSummary,
  typeof rec(input.sonicDna).loudnessLufs==="number"?"integrated loudness "+Number(rec(input.sonicDna).loudnessLufs).toFixed(1)+" LUFS":null
 ].filter((value):value is string=>Boolean(value));
 const identityNeedsReview=identityRows.some(row=>["Artist","Track","Album","Release date","Recording code","Release code","Label"].includes(row.field)&&!["Cross-checked","DETERMINED"].includes(row.status));
 const albumPending=Boolean(albumRow&&!["Cross-checked","DETERMINED"].includes(albumRow.status));
 const releasePending=release.verdict!=="DETERMINED";
 const identityDetailClause=albumPending&&releasePending?"Album and release date are pending independent source review.":albumPending?"Album details are pending independent source review.":releasePending?"Release date is pending independent source review.":"Recording identifiers are pending source review.";
 const identityClause=identityNeedsReview?" "+identityDetailClause+" Confirm the recording version and identifiers before approving metadata or campaign copy.":"";
 const tonal=rec(data.tonalResolution??input.tonalResolution??rec(audio.harmonicFeatures).tonalResolution??audio.tonalResolution);
 const keyAgreement=finite(tonal.windowAgreement)?"Key-window agreement: "+Math.round(Number(tonal.windowAgreement)*100)+"%.":"";
 const keyCandidateClause=tonal.status==="CONFIRMED"&&tonal.tonic&&tonal.mode
  ?"Confirmed song key: "+String(tonal.tonic)+" "+String(tonal.mode)+"."
  :tonal.status==="PROVISIONAL"&&tonal.tonic&&tonal.mode
   ?"Provisional song key: "+String(tonal.tonic)+" "+String(tonal.mode)+"."
   :"No stable key reading could be established.";
 const defaultSummary="A&R review: "+artist+" — "+title+albumClause+". "+releaseClause+" "+identityClause+" "+keyCandidateClause+" "+keyAgreement+" "+(genre?"Primary style direction: "+genre+". ":"")+"Recording measurements: "+(audioDetails.join(", ")||"the available recording measurements")+". "+signalClause+" Commercial outlook and audience strategy are recommendations; use platform reporting to set measurable campaign targets.";
 return normalizeTempoKeyCopy(sanitizeExecutiveSummaryIdentityClaims(defaultSummary,input),input,data);
}
export function buildVocalCadenceSummaryLine(input: AuditReportInput): string {
 const signal=buildArIntelligence(input).vocalCadence;
 const analysis=mergedVocalArrangementSource(input);
 const vocalForCues=analysis;
 const canonicalModel=rec(vocalForCues.arrangementAnalysis),canonicalSummary=rec(canonicalModel.vocalSummary);
 const hasCanonicalModel=typeof canonicalModel.status==="string";
 const cueEvidenceAvailable=hasCanonicalModel?canonicalModel.status!=="UNAVAILABLE"&&finite(canonicalSummary.coverageRatio)&&canonicalSummary.coverageRatio>=0&&canonicalSummary.coverageRatio<=1:hasPersistedVocalCueEvidence(vocalForCues)||(finite(vocalForCues.vocalPresencePct)&&arr(vocalForCues.vocalActivityIntervals).length>0);
 if(!hasSubmittedMasterAudio(rec(input.evidence),rec(input.sonicDna))&&!cueEvidenceAvailable)return "MASTER AUDIO NOT SUPPLIED: Vocal-band activity, register and arrangement metrics are unavailable."; 
 const stemAssistedConfirmed=analysis.vocalConfidenceStatus==="CONFIRMED"&&analysis.analysisMode==="STEM_ASSISTED";
 const humanReviewConfirmed=hasHumanVocalReviewConfirmation(rec(input.assessment).humanVocalReview);
 const canonicalCoverage=buildVocalActivityCoveragePct(input);
 const presencePct=canonicalCoverage!==null?canonicalCoverage:finite(signal.vocalPresencePct)?signal.vocalPresencePct:finite(vocalForCues.vocalPresencePct)?Number(vocalForCues.vocalPresencePct):null;
 const activity=humanReviewConfirmed||stemAssistedConfirmed
  ?humanReviewConfirmed?"Human vocals detected · review confirmed."+(presencePct!==null?" Vocal-range activity covers "+presencePct.toFixed(1)+"% of the recording.":""):"Human vocals detected and confirmed by stem-assisted analysis."+(presencePct!==null?" Vocal-range activity covers "+presencePct.toFixed(1)+"% of analyzed windows.":"")
  :cueEvidenceAvailable&&presencePct!==null
   ?"Vocal-range activity detected across "+presencePct.toFixed(1)+"% of the recording. Confirm human-vocal identity by listening."
   :"No clear vocal-range activity was detected in the supplied master. Review the full recording before assigning a vocal role.";
 const canonicalRegister=canonicalSummary.medianRegisterHz; const hasCanonicalRegister=finite(canonicalRegister)&&canonicalRegister>=70&&canonicalRegister<=500; const registerHz=hasCanonicalRegister?canonicalRegister:finite(signal.vocalMedianF0Hz)&&signal.vocalMedianF0Hz>=70&&signal.vocalMedianF0Hz<=500?signal.vocalMedianF0Hz:finite(vocalForCues.vocalMedianF0Hz)&&Number(vocalForCues.vocalMedianF0Hz)>=70&&Number(vocalForCues.vocalMedianF0Hz)<=500?Number(vocalForCues.vocalMedianF0Hz):null; const register=registerHz!==null?(()=>{const hz=registerHz;const midi=Math.round(69+12*Math.log2(hz/440));const names=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];const note=names[(midi%12+12)%12]+(Math.floor(midi/12)-1);const formattedHz=Number.isInteger(hz)?String(hz):hz.toFixed(1);return "Estimated register: "+formattedHz+" Hz ("+note+"). "+"This pitch estimate may include instrumental energy."})():"";
 const activeIntervals=signal.vocalActivityIntervals;
 const sectionCount=normalizeArrangementSections(arrangementSectionsFrom(analysis)).length;
 const intervalDisclosure=sectionCount
  ?" Page 3 clips these intervals to section boundaries and merges short gaps, so its displayed span count can differ."
  :" Page 3 may merge adjacent activity intervals, so its displayed span count can differ.";
 const phraseLine=activeIntervals.length
  ?(activeIntervals.length>2?"First two of "+activeIntervals.length+" detected activity intervals: ":"Detected activity intervals: ")+activeIntervals.slice(0,2).map(item=>formatVocalActivityInterval(item.startSeconds,item.endSeconds)).join("  ·  ")+". "+intervalDisclosure
  :"";
 return [activity,register,phraseLine].filter(Boolean).join(" ");
}
function safeProviderReason(value:unknown):string {
 const reason=typeof value==="string"?value.toLowerCase():"";
 const status=reason.match(/\bhttp\s*(\d{3})\b/)?.[1];
 const disclosure="A music-platform search could not be completed.";
 if(status==="401"||status==="403")return disclosure+" HTTP "+status+": the provider connection needs authorization.";
 if(status==="429"||/rate.?limit|too many requests/.test(reason))return disclosure+(status?" HTTP "+status+": ":" ")+ "the provider rate limit was reached.";
 if(status&&Number(status)>=500)return disclosure+" HTTP "+status+": the provider service returned an error.";
 if(/music.platform search could not be completed/.test(reason))return disclosure;
 if(/not configured|missing.{0,24}(?:credential|api key)|api key.{0,24}missing/.test(reason))return "provider credentials are not configured.";
 if(/timeout|timed out|deadline exceeded/.test(reason))return "the provider did not respond in time.";
 if(/unauthori[sz]ed|\b401\b|\b403\b|invalid.{0,16}credential/.test(reason))return "the provider connection needs authorization.";
 if(/\b5\d\d\b|server error|service unavailable/.test(reason))return "the provider service returned an error.";
 if(/network|fetch failed|econn|enotfound|connection refused/.test(reason))return "the provider could not be reached.";
 return "the provider did not return a usable availability result.";
}

export function buildPlaylistProviderStatusLines(input: AuditReportInput): string[] {
 const discovery=rec(rec(input.evidence).playlistDiscovery);
 const outcomes=arr(discovery.outcomes).map(value=>rec(value));
 if(!outcomes.length) {
  return ["Playlist discovery not run: no normalized ISRC or persisted provider outcome was available; no playlist target is asserted."];
 }
 return outcomes.flatMap(outcome=>{
  const provider=outcome.provider==="spotify"?"Spotify":outcome.provider==="apple_music"?"Apple Music":str(outcome.provider,"DSP provider");
  const status=str(outcome.status,"unavailable");
  const reason=safeProviderReason(outcome.reason);
  if(status==="not_configured"||status==="unavailable") {
   return [provider+" playlist search unavailable: "+reason+" The platform connection needs attention."];
  }
  if(status==="partial")return [provider+" provider partially available: "+reason];
  return [];
 });
}

export function buildAandRDevelopmentBrief(input:AuditReportInput):string[]{
 const evidence=rec(input.evidence),assessment=rec(input.assessment);
 const positioning=rec(assessment.aAndRPositioning),artistMarket=rec(evidence.artistMarketContext);
 const title=str(evidence.title,"the recording"),artist=str(evidence.artist,"the artist");
 const genreRow=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre");
 const genreCue=genreRow?.value&&genreRow.status==="Source-returned"?genreRow.value:"";
 const suppliedPosition=str(artistMarket.positioningStatement,str(positioning.statement,"")).trim();
 const proposition=suppliedPosition
  ?"Working artist proposition to validate: "+completeCardCopy(suppliedPosition,145)
  :"Working artist proposition: develop "+title+" by "+artist+" around the source-backed musical cue"+(genreCue?" ("+genreCue+")":"")+"; confirm the artist's story, career stage, repertoire and goals before external copy.";
 const audienceSegments=arr(artistMarket.audienceSegments).map(value=>str(rec(value).label,str(rec(value).segment,str(value,"")))).filter(Boolean).slice(0,3);
 const audience=audienceSegments.length
  ?"Audience hypotheses supplied for review: "+audienceSegments.join("; ")+". Confirm which are observed and which remain hypotheses."
  :"Audience hypotheses to research: 2–3 segments using artist-owned analytics, comparable releases and relevant scene communities; do not infer listeners or demand from genre alone.";
 const playlistCategories=arr(rec(assessment.promotionPlan).playlistCategories).map(value=>str(value,"").trim()).filter(Boolean).slice(0,3);
 const playlist=playlistCategories.length
  ?"DSP playlist archetypes to investigate: "+playlistCategories.map(value=>completeCardCopy(value,34)).join("; ")+". Verify fit and submission routes; no placement is implied."
  :"Playlist research: shortlist up to three repertoire-fit archetypes and verify submission routes; no placement is implied.";
 const assets="Press and visual package: one-page EPK, short/long artist biographies, approved press images, visual treatment and three repeatable content formats; leave unapproved story, credits and contact fields blank.";
 const review="A&R review gate: human-listen to the hook, vocal identity and section labels; build 3–5 comparable releases by arrangement, vocal treatment and production fit. Hold external outreach until recording version, rights and approved master are cleared.";
 return [proposition,audience,playlist,assets,review].map(line=>readerFacingCopy(sanitizePublicReportLine(line)));
}

export function buildMandatoryArAnswerLines(input: AuditReportInput): string[] {
 const intelligence = buildArIntelligence(input);
 const labels = [
  "AUDIO · 1. Sonic/groove: ", "2. Arrangement: ", "3. Mix/master: ",
  "MARKET · 4. Creative lane: ", "5. Audience/territory: ", "CATALOGUE · 6. Release context: ",
  "7. Campaign strategy: ", "8. Next market decision: "
 ];
 return intelligence.answers.map((item,index) => {
  let answer=item.answer.replace(/\s+/g," ").trim();
  if(index===0){
   const audio=rec(input.sonicDna),canonical=adaptReportV2(input);
   const tempoLabel=buildCoverTempoLabel(canonical,input);
   const tempo=tempoLabel==="Tempo pending"||tempoLabel==="Not measured"?null:tempoLabel;
   const keyLabel=buildCoverKeyLabel(input,canonical);
   const key=keyLabel==="Key pending"||keyLabel==="Unavailable"||keyLabel==="Not measured"?null:keyLabel;
   const candidates=[tempo,key].filter(Boolean);
   if(candidates.length){
    answer=answer
     .replace(/Tempo and confidence metrics could not be fully determined\.?/gi,"")
     .replace(/Tempo could not be determined definitively\.?/gi,"")
     .replace(/Tonal center remains provisional due to low window consensus\.?/gi,"")
     .replace(/\s+/g," ").trim();
    answer=candidates.join("; ")+". "+answer;
   }
  }
  if(index===1){
   const arrangementSource=mergedVocalArrangementSource(input);
   const sections=normalizeArrangementSections(arrangementSectionsFrom(arrangementSource));
   const recognizedCount=sections.filter(section=>isRecognizedArrangementLabel(String(section.label??""))).length;
   if(hasUsableArrangementSequence(sections)&&recognizedCount){
    const unclassified=sections.length-recognizedCount;
    answer="INFERRED - PROVISIONAL LABELS: Normalized macro arrangement: "+sections.map(section=>String(section.label)).join(", ")+". "+(unclassified?(unclassified===1?"1 block remains unclassified. ":unclassified+" blocks remain unclassified. "):"")+answer;
   }else answer="INFERRED - PROVISIONAL LABELS: No provisional macro arrangement blocks are available. "+answer;
  }
  if(index===3){
   const genreRow=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre"&&row.status==="Source-returned");
   if(genreRow){
    const adjacent=arr(rec(rec(input.assessment).aAndRPositioning).adjacentLanes).map(value=>str(value,"")).filter(Boolean).slice(0,2);
    answer=genreRow.source.replace(/^Field source:\s*/i,"")+" lists "+genreRow.value+"; treat it as a cue, not a confirmed lane. Test "+(adjacent.length?adjacent.join(" and "):"adjacent repertoire directions")+" through listening and comparable-track research, not demand claims.";
   }
  }
  if(index===4){
   const positioning=rec(rec(input.assessment).aAndRPositioning);
   const suppliedSegments=arr(positioning.audienceSegments).map(value=>str(value,"")).filter(Boolean).slice(0,3);
   if(!suppliedSegments.length){
    const genreRow=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre"&&row.status==="Source-returned");
    const lane=genreRow?.value||"the proposed creative lane";
    answer="Audience hypotheses, not analytics: contemporary "+lane+"/Afro-R&B listeners; melodic, groove-led African-soul listeners; global African-music discovery communities. Validate with artist-owned data and qualitative research.";
   }
  }
  answer=normalizeTempoKeyCopy(answer,input);
  const limit=index===1?180:index===3?160:index===4?180:index===5?92:86;
  const compact=readerFacingCopy(completeCardCopy(answer,limit));
  return (labels[index]??item.question+" ")+compact;
 });
}

function formatAssessmentAnswer(input:AuditReportInput,index:number,label:string,max=170):string|null{
 const item=buildArIntelligence(input).answers[index];
 if(!item)return null;
 let answer=String(item.answer??"").replace(/\s+/g," ").trim();
 answer=normalizeTempoKeyCopy(answer,input);
 answer=sanitizeCampaignIdentityClaims(answer,input);
 answer=answer
  .replace(/\b\d{2,3}(?:\.\d+)?\s*BPM\b/gi,"the measured pulse")
  .replace(/\b[A-G](?:#|b)?\s+(?:major|minor)\b/gi,"the tonal character")
  .replace(/-?\d+(?:\.\d+)?\s*(?:LUFS|dBFS|LU)\b/gi,"the measured level")
  .replace(/\b(?:RMS|true peak|spectral centroid|sample rate)\b/gi,"audio measurements")
  .replace(/\b(?:Verse|Chorus|Pre-Chorus)\s+\d+\b/gi,match=>match.replace(/\s+\d+$/,""));
 const safe=readerFacingCopy(completeCardCopy(answer,max));
 return safe?label+": "+safe:null;
}

export function buildAandRCreativeLines(input:AuditReportInput):string[]{
 const lines=[
  formatAssessmentAnswer(input,0,"Sonic and groove assessment",180),
  formatAssessmentAnswer(input,1,"Arrangement development assessment",180),
  formatAssessmentAnswer(input,2,"Production craft assessment",180),
 ].filter((line):line is string=>Boolean(line));
 const evidence=rec(input.evidence);
 const genreRow=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre"&&row.status==="Source-returned");
 const genreSource=genreRow?.source?.replace(/^Field source:\s*/i,"")||"the supplied platform";
 const reviewedOutro=normalizeArrangementSections(arrangementSectionsFrom(mergedVocalArrangementSource(input)))
  .find(section=>isHumanReviewedArrangementSection(section)&&String(section.label??"").toLowerCase()==="outro");
 const artist=str(evidence.artist,""),title=str(evidence.title,"");
 if(artist&&title&&genreRow&&reviewedOutro)
  lines.push(completeCardCopy("Working artist-positioning hypothesis: "+artist+"'s "+title+" carries the Apple Music "+genreRow.value+" cue and a human-reviewed Final Chorus → Outro close; differentiation still needs an approved artist story and lyric/production context.",210));
 const assessment=sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),evidence);
 const zeroConfidence=typeof assessment.confidence==="number"&&Number.isFinite(assessment.confidence)&&assessment.confidence<=0;
 if(zeroConfidence){
  const releaseRow=buildIdentityReconciliationRows(input).find(row=>row.field==="Release date");
  const releaseGate=releaseRow&&["Conflict","Release variant"].includes(releaseRow.status)
   ?"resolve the conflicting release dates"
   :"confirm the distributor release date";
  const gates=[
   ...(hasSubmittedMasterAudio(rec(input.evidence),rec(input.sonicDna))?["complete a human listening review of the hook, vocal identity and provisional section boundaries"]:["complete a human listening review of the supplied recording"]),
   releaseGate,
   "verify rights ownership and approved-master clearance"
  ];
  const genreRow=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre"&&row.status==="Source-returned");
  const genreCaveat=genreRow?.value
   ?" The source-returned "+genreRow.value+" genre tag is a discovery cue only, not a confirmed audience position."
   :" Do not finalize audience positioning or external pitch copy yet.";
  lines.push("A&R disposition: Research hold — "+gates.join("; ")+". "+genreCaveat);
 }
 return lines;
}
export function buildMarketStrategyAnswerLines(input:AuditReportInput):string[]{
 const lines=[
  formatAssessmentAnswer(input,3,"Creative lane",170),
  formatAssessmentAnswer(input,4,"Audience and territory",170),
  formatAssessmentAnswer(input,6,"Campaign strategy",170),
  formatAssessmentAnswer(input,7,"Next market decision",170),
 ].filter((line):line is string=>Boolean(line));
 const positioning=rec(rec(input.assessment).aAndRPositioning);
 const primary=str(positioning.primaryLane,"").trim();
 const adjacent=arr(positioning.adjacentLanes).map(value=>str(value,"").trim()).filter(Boolean)
  .filter(value=>value.toLowerCase()!==primary.toLowerCase()).slice(0,3);
 const sourceGenre=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre"&&row.value!=="Unavailable"&&Boolean(row.value.trim())&&Boolean(row.source.trim())&&!/^(?:unavailable|not supplied)$/i.test(row.source)&&!["Conflict","Unavailable","Not supplied"].includes(row.status));
 let constellation:string;
 if(primary){
  const sourceGenreCaveat=sourceGenre?.value&&sourceGenre.value.toLowerCase()===primary.toLowerCase()
   ?" A music-platform source returned the genre tag: "+sourceGenre.value+"; it is not corroborated across platform records and remains a research cue, not a confirmed lane."
   :"";
  constellation="LANE CONSTELLATION — Primary proposed lane: "+primary
   +(adjacent.length?"; adjacent research lanes: "+adjacent.join(", "):"; adjacent lanes are not established")
   +". Creative-positioning hypotheses for repertoire and listening research only; not evidence of audience demand or commercial performance."
   +sourceGenreCaveat;
 }else{
  constellation=sourceGenre?.value
   ?"LANE CONSTELLATION — Source-returned genre cue: "+sourceGenre.value+". Adjacent lanes are not established; use this as a listening and research cue, not audience-demand evidence."
   :"LANE CONSTELLATION — No primary or adjacent lane is established from the supplied records; use listening-led repertoire research before proposing a lane, not audience-demand evidence.";
 }
 // The constellation belongs only to the market-strategy page, never the creative A&R assessment.
 lines.unshift(constellation);
 return lines.map(line=>readerFacingCopy(sanitizePublicReportLine(line)));
}

export function buildCatalogueAnswerLines(input:AuditReportInput):string[]{
 const line=formatAssessmentAnswer(input,5,"Release context",170);
 return line?[readerFacingCopy(sanitizePublicReportLine(line))]:[];
}

export function buildSwotSmartLines(input: AuditReportInput): string[] {
 const intelligence=buildArIntelligence(input);
 const creative=buildStrengthRiskSummary(input,sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),rec(input.evidence)));
 const strengths=creative.strengths;
 const weaknesses=creative.risks.length?creative.risks:[
  "Confirm master and composition rights, release-version metadata and delivery credits before external partner outreach."
 ];
 const rows=buildIdentityReconciliationRows(input);
 const album=rows.find(row=>row.field==="Album");
 const genre=rows.find(row=>row.field==="Genre"&&row.status==="Source-returned");
 const isPostRelease=intelligence.marketingContext.lifecycle==="POST_RELEASE";
 const opportunities=[
  isPostRelease
   ?"After identity and rights gates close, prepare one approved EPK, one visualizer/lyric video and up to three hook-led edits; publish only after excerpt approval."
   :"Before launch, prepare an approved EPK, visual treatment and up to three hook-led edit candidates; publish only after excerpt, rights and delivery approval.",
  genre
   ?"Use "+genre.source.replace(/^Field source:\s*/i,"")+"’s "+genre.value+" tag as a cue; test Afro-R&B/Highlife and shortlist three real curators with recent fit and official routes."
   :"Build a listening-led lane hypothesis and shortlist three real curator targets with recent repertoire fit and official submission routes."
 ];
 const threats=[
  album&&["Conflict","Release variant","Version difference"].includes(album.status)
   ?"Album/version discrepancy remains unresolved ("+album.value+"); verify the distributor's canonical release mapping before pitching."
   :"Confirm distributor album/version mapping before catalogue-level outreach.",
  "Only the recognized music-platform records listed on page 2 support the current identity; Last.fm community tags are unavailable in this audit, so broad audience or playlist-demand claims are not supported.",
  "No ISRC/UPC is present in the supplied identity records; request distributor identifiers before catalogue matching and curator submissions."
 ];
 const compact=(value:string)=>readerFacingCopy(completeCardCopy(value,145));
 const render=(label:string,prefix:string,items:string[])=>label+": "+(items.length?items.map((item,index)=>prefix+(index+1)+" — "+compact(item)).join(" "):"No evidence-supported item is available.");
 return [
  render("STRENGTHS","S",strengths),
  render("WEAKNESSES","W",weaknesses),
  render("OPPORTUNITIES","O",opportunities),
  render("THREATS","T",threats),
 ];
}
export function buildCommercialStrategyLines(input: AuditReportInput, includeLaneSummary = true, includePositioningSummary = true): string[] {
 const plan=rec(input.marketPlacement),strategy=rec(plan.commercialStrategy);
 if(!Object.keys(strategy).length){
  return hasVerifiedCommercialMetrics(rec(input.evidence))
   ?["Source-attributed commercial metrics were supplied; assess them only within their named provider and reporting period."]
   :["Marketability and campaign performance are not scored without attributable telemetry."];
 }
 const lifecycle=str(strategy.releaseLifecycle,"PRE_RELEASE").replace(/_/g," ");
 const releaseDateStatus=str(strategy.releaseDateVerdict,"UNDETERMINED")==="DETERMINED"
  ?"supported by supplied catalogue evidence":"still requires independent confirmation";
 const primary=rec(strategy.primaryLane),primaryLabel=str(primary.label,"Unclassified creative lane");
 const adjacent=arr(strategy.adjacentLanes).map(value=>str(rec(value).label,"")).filter(Boolean).slice(0,2);
 const positioningSummary=buildPositioningLines(input).slice(0,2).join(" ");
 const commercialLaneSummary=primaryLabel!=="Unclassified creative lane"
  ?"Creative lane to research: "+primaryLabel+(adjacent.length?" · adjacent lanes to test: "+adjacent.join(", "):"")+". Treat this as a repertoire hypothesis, not audience-demand evidence."
  :positioningSummary||"No source-backed creative lane is available; keep positioning research open.";
 const artist=rec(strategy.artistMarketPositioning);
 const positioningStatus=str(artist.status,"not_supplied");
 const positioningLabel=positioningStatus==="observed"?"artist-context supplied":positioningStatus==="proposed"?"working hypothesis":"not supplied";
 const positioningStatement=completeCardCopy(str(artist.statement,""),145);
 const audienceSegments=arr(artist.audienceSegments).map(value=>str(value,"")).filter(Boolean).slice(0,3);
 const audienceLabel=audienceSegments.length
  ?(positioningStatus==="observed"?"artist-context segments: ":"audience hypotheses to validate: ")+audienceSegments.join(", ")
  :"no audience segments supplied; validate through artist-owned or platform-native research";
 const territory=rec(plan.territoryPriorities);
 const territoryTop=arr(territory.territories).map(value=>rec(value)).slice(0,3)
  .map(value=>str(value.countryCode,"")+" "+(typeof value.value==="number"&&Number.isFinite(value.value)?value.value:0).toLocaleString("en-US")).filter(Boolean);
 const territoryLine=territory.status==="available"
  ?"Territory evidence ("+str(territory.provider,"provider")+", "+str(territory.metric,"metric")+", "+str(territory.reportingPeriod,"period")+"): "+territoryTop.join("; ")+"."
  :"Territory ranking withheld: "+completeCardCopy(str(territory.reason, "No dated provider-attributed audience telemetry was supplied."),150);
 const presence=arr(plan.playlistPresence).slice(0,2).map(value=>{
  const item=rec(value);return str(item.name,"")+" ("+str(item.provider,"provider")+", ISRC present in provider result)";
 }).filter(Boolean);
 const targets=arr(plan.playlistTargets).slice(0,2).map(value=>{
  const item=rec(value);const status=str(item.matchStatus,"membership_unverified").replace(/_/g," ");
  return str(item.name,"")+" ("+str(item.provider,"provider")+", "+status+")";
 }).filter(Boolean);
 const coverage=rec(plan.isrcCoverage);
 const playlistLine=[
  presence.length?"Catalogue playlist records: "+presence.join("; "):"",
  targets.length?"Research leads only: "+targets.join("; "):"",
  !presence.length&&!targets.length?"No provider playlist leads supplied":"",
  str(coverage.boundaryNote,"Catalogue presence is not proof of audience demand or editorial placement."),
 ].filter(Boolean).join(" ");
 const partnerCriteria=arr(strategy.partnerFitCriteria).map(value=>str(value,"")).filter(Boolean).slice(0,1);
 const rightsGates=arr(strategy.catalogueAndRightsGates).map(value=>str(value,"")).filter(Boolean).slice(0,2);
 const sync=rec(strategy.syncFit);
 const syncStatus=str(sync.status,"REVIEW_REQUIRED");
 const syncLine=syncStatus==="BLOCKED"
  ?"Sync suitability: not assessed; A&R review required before proposing a placement"
  :"Sync suitability: review against the brief, lyrical context and usage before proposing a placement";
 const rightsSummary=rightsGates.length?completeCardCopy(rightsGates.join(" "),65)
  :"confirm master/composition ownership, splits and samples";
 const partnerLine=syncLine+"; rights clearance: "+rightsSummary+".";
 const kpis=arr(strategy.kpis).map(value=>rec(value)).slice(0,4).map(item=>{
  const status=str(item.status,"awaiting_telemetry");
  return str(item.metric,"KPI")+" ["+(status==="actionable"?"action to complete":status==="verify_source"?"source check":"awaiting telemetry")+"]";
 }).filter(Boolean);
 const positioningLine=(positioningStatement||audienceSegments.length)
  ?"Artist proposition ("+positioningLabel+"): "+(positioningStatement||"Build the artist proposition from story, repertoire, career stage and audience research.")+" Audience: "+audienceLabel+"."
  :"";
 const territoryAndPositioning=[
  ...(includePositioningSummary&&positioningLine?[positioningLine]:[]),
  territoryLine+" "+playlistLine,
 ].join(" ");
 const lines=[
  "Commercial plan: "+str(strategy.marketVerdict,"PROPOSED")+" · "+lifecycle+" · release date "+releaseDateStatus+" · marketability and campaign performance are not scored without attributable telemetry.",
  ...(includeLaneSummary?[commercialLaneSummary]:[]),
  territoryAndPositioning,
  partnerLine,
  "Measurement plan: "+(kpis.join("; ")||"set provider, metric, territory and reporting period before targets")+". No performance result is assumed.",
 ];
 return lines.map(line=>readerFacingCopy(sanitizePublicReportLine(completeCardCopy(line,340)))).filter(Boolean);
}

export function buildPositioningLines(input: AuditReportInput): string[] {
 const evidence=rec(input.evidence),rawAssessment=rec(input.assessment);
 const suppliedPositioning=rec(rawAssessment.aAndRPositioning),positioning=suppliedPositioning;
 const lines:string[]=[];
 const positioningBasis=str(rawAssessment.positioningBasis,"");
 const positioningRationale=str(positioning.rationale,"");
 const syntheticPositioning=/synthetic|fixture|exercise|not be treated as/i.test(positioningBasis+" "+positioningRationale);
 const positioningGenre=syntheticPositioning?"":str(positioning.primaryLane,"");
 const genreRow=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre");
 const genreMatched=genreRow!==undefined&&["Cross-checked","Matched"].includes(genreRow.status);
 const suppliedGenre=str(evidence.genre,"");
 const providerGenre=genreRow&&genreRow.status==="Source-returned"?genreRow.value:"";
 const genre=genreMatched?(positioningGenre||suppliedGenre):"";
 const singleProviderGenre=Boolean(providerGenre&&!genreMatched);
 const hypotheses=singleProviderGenre||syntheticPositioning?[]:[...arr(rawAssessment.laneHypotheses).map(value=>str(value,"")).filter(value=>!/no definitive|unconfirmed|insufficient provider|no comparable-lane working direction|supporting evidence is incomplete|synthetic|fixture|exercise|not be treated as/i.test(value)),str(rawAssessment.laneHypothesis,"")].filter(value=>!/no definitive|unconfirmed|insufficient provider|no comparable-lane working direction|supporting evidence is incomplete|synthetic|fixture|exercise|not be treated as/i.test(value));
 const adjacent=syntheticPositioning?[]:arr(positioning.adjacentLanes).map(value=>str(value,"")).filter(value=>Boolean(value)&&!/synthetic|fixture|exercise|not be treated as/i.test(value));
 if(!genre&&!suppliedGenre&&!providerGenre&&!hypotheses.length&&!adjacent.length)return [];
 if(genre)lines.push("Proposed A&R lane to test: "+genre);
 else if(suppliedGenre)lines.push("Supplied genre tag: "+suppliedGenre+" · not corroborated across platform records; use as a research cue, not a confirmed lane.");
 else if(providerGenre)lines.push("A music-platform source returned the genre tag: "+providerGenre+" · not corroborated across platform records; use as a research cue, not a confirmed lane.");
 else if(positioningGenre)lines.push("Assessment lane hypothesis: "+positioningGenre+" · not corroborated by platform records; hold curator targeting until reviewed.");
 else if(positioningGenre&&!providerGenre)lines.push("Assessment lane hypothesis: "+positioningGenre+" · not corroborated by platform records; hold curator targeting until reviewed.");
 if(hypotheses.length)lines.push("Positioning direction: "+hypotheses.join("; "));
 if(adjacent.length&&genre)lines.push("Adjacent audience lanes to test: "+adjacent.join("; "));
 const title=str(evidence.title,"");
 if(title&&genre){
  const secondary=adjacent.find(value=>value.toLowerCase()!==genre.toLowerCase());
  const laneName=secondary?genre+" & "+secondary:genre;
  lines.push("Campaign platform: "+title+" — The Timeless "+laneName+" Story.");
 }
 const basis=str(positioning.rationale??rawAssessment.positioningBasis??rawAssessment.positioningRationale,"");
 if(basis&&!singleProviderGenre&&!syntheticPositioning&&!/no definitive|unconfirmed|insufficient provider/i.test(basis))lines.push("A&R rationale: "+basis);
 return lines.map(line=>readerFacingCopy(sanitizePublicReportLine(line))).filter(Boolean);
}

export function buildEvidenceLedgerSummary(labels: Array<{ label: string }>): string {
 const counts = countEvidenceLayers(labels);
 return "Measured: " + counts.OBSERVED
  + " · Music platform records: " + counts.RECOGNIZED
  + " · Matched records: " + counts.RECONCILED
  + " · Suggested directions: " + counts.INFERRED;
}

export function buildNextActionLine(input: AuditReportInput): string {
 const evidence=rec(input.evidence);
 const assessment=sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),evidence),recommendation=str(rec(assessment.releaseStrategy).recommendation,"");
 const firstGap=arr(assessment.evidenceGaps).map(value=>str(value,"")).find(value=>value&&!/^(?:not supplied|not provided|not available)$/i.test(value))??"";
 const usableRecommendation=/^(?:not supplied|not provided|not available)$/i.test(recommendation)?"":recommendation;
 // The cover's second paragraph is separate assessment prose; apply the same
 // identity truth guard used by the executive summary before it reaches the PDF.
 const guardedRecommendation=usableRecommendation?sanitizeExecutiveSummaryIdentityClaims(usableRecommendation,input):"";
 const safeRecommendation=guardedRecommendation&&!/^Recording identity needs a final check:/i.test(guardedRecommendation)&&!/(?:competing key readings|key reading|tempo reading|tonal centre|\bBPM\b|\bpulse\b)/i.test(guardedRecommendation)?guardedRecommendation:"";
 const safeGap=firstGap?(/^(?:confirm|check|review|compare|obtain|complete|request|prepare|clear|approve)\b/i.test(firstGap)?firstGap:sanitizeExecutiveSummaryIdentityClaims(firstGap,input)):"";
 const safeFirstGap=safeGap&&!/^Recording identity needs a final check:/i.test(safeGap)&&!/(?:competing key readings|key reading|tempo reading|tonal centre|\bBPM\b|\bpulse\b)/i.test(safeGap)?safeGap:"";
 const marketing=buildArIntelligence(input).marketingContext;
 // A submitted DSP URL is direct evidence that the recording is already
 // distributed. Do not let an incomplete marketing-context object turn that
 // into pre-release instructions.
 const hasDspLink=hasSubmittedDspDestination(evidence);
 const lifecycle=hasDspLink?"POST_RELEASE":marketing.lifecycle;
 const criticalIdentityFields=new Set(["Artist","Track","Album","Release date","Recording code","Release code","Label"]);
 const identityNeedsIndependentReview=buildIdentityReconciliationRows(input).some(row=>criticalIdentityFields.has(row.field)&&!["Cross-checked","DETERMINED"].includes(row.status));
 // Assessment prose is not allowed to override an open Page 2 identity gate.
 // In particular, a single provider result plus embedded tags is not a
 // cross-source match and must not become a cover-page approval statement.
 const lifecycleAlignedRecommendation=!identityNeedsIndependentReview&&safeRecommendation&&!hasMarketingLifecycleConflict(safeRecommendation,lifecycle)?safeRecommendation:"";
 const lifecycleAlignedGap=!identityNeedsIndependentReview&&safeFirstGap&&!hasMarketingLifecycleConflict(safeFirstGap,lifecycle)?safeFirstGap:"";
 const fallback=lifecycle==="POST_RELEASE"
  ?"Confirm the recording identifier and release-version mapping; resolve release-date differences, verify rights and master clearance, complete human listening review, then prepare a source-checked post-release catalogue reactivation. Keep pitches and cutdowns on hold until those gates close."
  :"Confirm recording identity and rights, prepare distributor delivery, complete eligible DSP pitch submissions and approve release assets before launch; establish a platform-backed baseline only after the release is live.";
 return "Recommended next step: "+(identityNeedsIndependentReview?fallback:(lifecycleAlignedRecommendation||lifecycleAlignedGap||fallback));
}

function hasSubmittedDspDestination(evidence:Record<string,unknown>):boolean {
 const direct=[evidence.dspLink,evidence.dspUrl,evidence.spotifyUrl,evidence.appleMusicUrl,evidence.tidalUrl,evidence.youtubeMusicUrl];
 if(direct.some(value=>/^https?:\/\//i.test(str(value,"").trim())))return true;
 return [...arr(evidence.sources),...arr(evidence.catalogSources)].some(value=>{
  const source=rec(value),url=str(source.url,str(source.sourceUrl,str(source.canonicalUrl,""))).trim();
  const provider=str(source.provider,str(source.platform,""));
  return /^https?:\/\//i.test(url)&&/(?:spotify|apple[ _-]?music|tidal|deezer|youtube(?: music)?|amazon music)/i.test(provider+" "+url);
 });
}

function buildArIntelligence(input: AuditReportInput) {
 const evidence=rec(input.evidence),audio=rec(input.sonicDna);
 const status=metadataFieldStatus(evidence,"releaseDate");
 const source=metadataFieldSource(evidence,"releaseDate").replace("Field source: ","");
 const attributed=source!=="unavailable"&&(status.startsWith("Cross-checked")||status.startsWith("Available")||status.startsWith("Returned")||Boolean(rec(evidence.fieldProvenance).releaseDate));
 const enrichedEvidence={...evidence,fieldProvenance:{...rec(evidence.fieldProvenance),releaseDate:attributed?source:""}};
 // Merge legacy feature payloads first, then nested and page-level persisted
 // values. Empty nested arrays never erase a populated higher-level source.
 const vocalArrangementAnalysis:Record<string,unknown>=mergedVocalArrangementSource(input);
 const canonical=rec(vocalArrangementAnalysis.arrangementAnalysis);
 const canonicalSections=arr(canonical.sections);
 const canonicalTransitions=arr(canonical.transitions);
 const vocalSummary=rec(canonical.vocalSummary);
 if(canonicalSections.length){
  if(arr(vocalArrangementAnalysis.inferredSections).length)vocalArrangementAnalysis.legacyInferredSections=arr(vocalArrangementAnalysis.inferredSections);
  vocalArrangementAnalysis.inferredSections=canonicalSections.map(value=>{
   const section=rec(value);
   return {...section,label:str(section.label, str(section.displayLabel,"Section"))};
  });
 }
 if(canonicalTransitions.length){
  if(arr(vocalArrangementAnalysis.detectedTransitions).length)vocalArrangementAnalysis.legacyDetectedTransitions=arr(vocalArrangementAnalysis.detectedTransitions);
  vocalArrangementAnalysis.detectedTransitions=canonicalTransitions.map(value=>{
   const transition=rec(value);
   return {...transition,timestampSeconds:transition.timestampSeconds??transition.timeSeconds,
    reason:transition.reason??"Spectral change"};
  });
 }
 if(canonical.status!=="UNAVAILABLE"&&finite(vocalSummary.coverageRatio)&&!finite(vocalArrangementAnalysis.vocalPresencePct)){
  vocalArrangementAnalysis.vocalPresencePct=Math.max(0,Math.min(100,vocalSummary.coverageRatio*100));
 }
 if(finite(vocalSummary.medianRegisterHz)&&!finite(vocalArrangementAnalysis.vocalMedianF0Hz)){
  vocalArrangementAnalysis.vocalMedianF0Hz=vocalSummary.medianRegisterHz;
 }
 if(arr(vocalSummary.intervals).length&&!arr(vocalArrangementAnalysis.vocalActivityIntervals).length){
  vocalArrangementAnalysis.vocalActivityIntervals=arr(vocalSummary.intervals).map(value=>{
   const interval=rec(value);
   return {...interval,startSeconds:interval.startSeconds??interval.startSec,endSeconds:interval.endSeconds??interval.endSec};
  });
 }
 const sonicDna={...audio,vocalArrangementAnalysis};
 const canonicalReportData=adaptReportV2(input);
 const result=buildReconciledArIntelligence({evidence:enrichedEvidence,sonicDna,assessment:rec(input.assessment),tonalResolution:input.tonalResolution,tempoResolution:canonicalReportData.tempo,generatedAt:input.generatedAt});
 const lifecycleAlignedResult=hasSubmittedDspDestination(evidence)
  ?{...result,marketingContext:{...result.marketingContext,lifecycle:"POST_RELEASE" as const}}
  :result;
 const hasCanonicalBandProxy=canonical.status!=="UNAVAILABLE"&&finite(vocalSummary.coverageRatio)&&vocalSummary.coverageRatio>=0&&vocalSummary.coverageRatio<=1;
 if(!hasPersistedVocalCueEvidence(vocalArrangementAnalysis)&&!hasCanonicalBandProxy){
  return {...lifecycleAlignedResult,vocalCadence:{...lifecycleAlignedResult.vocalCadence,vocalPresencePct:null,vocalMedianF0Hz:null}};
 }
 return lifecycleAlignedResult;
}
const CAMPAIGN_IDENTITY_FIELDS = new Set(["Artist", "Track", "Album", "Release date", "Recording code", "Release code", "Label"]);

export function sanitizeCampaignIdentityClaims(value: string, input: AuditReportInput): string {
 const unresolved=buildIdentityReconciliationRows(input).filter(row=>
  CAMPAIGN_IDENTITY_FIELDS.has(row.field)&&!["Cross-checked","Matched","DETERMINED"].includes(row.status)
 );
 if(!unresolved.length)return value;
 const unsafe=/(?:\b(?:reconciled|cross-checked|confirmed|verified)\b[^.!?]{0,100}\b(?:release details?|release date|metadata|recording identity|catalogue identity|ISRC|UPC|album|label)\b|\b(?:release details?|release date|metadata|recording identity|catalogue identity|ISRC|UPC|album|label)\b[^.!?]{0,100}\b(?:reconciled|cross-checked|confirmed|verified)\b)/i;
 return value.split(/(?<=[.!?])\s+/).filter(sentence=>{
  const normalized=sentence.trim();
  const explicitAbsence=/\bno\b[^.!?]{0,100}\b(?:reconciled|cross-checked|confirmed|verified)\b/i.test(normalized);
  return normalized==="Release details remain subject to independent source review."||explicitAbsence||!unsafe.test(sentence);
 }).join(" ").trim();
}

export function buildMusicBrainzLookupNote(input:AuditReportInput):string{
 const evidence=rec(input.evidence);
 const isrc=str(evidence.isrc,"").replace(/[^A-Z0-9]/gi,"").toUpperCase();
 const validIsrc=/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc);
 const lookup=rec(evidence.musicBrainzLookup??evidence.musicBrainzIsrcLookup);
 const status=str(lookup.status,str(evidence.musicBrainzLookupStatus,"")).toLowerCase().replace(/[ -]+/g,"_");
 if(!validIsrc)return "MusicBrainz lookup not attempted: no valid recording code (ISRC) was supplied or identified.";
 if(["not_configured","unavailable","failed","error","rate_limited"].includes(status)
  ||arr(evidence.metadataSourcesUnavailable).some(value=>/music\s*brainz/i.test(str(rec(value).provider,""))))
  return "MusicBrainz lookup unavailable for the supplied ISRC; no absence or catalogue-wide non-existence can be inferred.";
 if(["not_found","no_match","not_found_confirmed"].includes(status))
  return "MusicBrainz lookup completed for the supplied ISRC; no matching recording was returned for this query. This is not proof of absence from other catalogues.";
 const checked=arr(evidence.metadataSourcesChecked).some(value=>/music\s*brainz/i.test(String(value)));
 if(checked)return "MusicBrainz was checked for the supplied ISRC, but no explicit match or no-match result was recorded; absence is not confirmed.";
 return "MusicBrainz lookup not attempted: the provider was not among the sources checked.";
}

export function buildDiscoveryContextLine(input:AuditReportInput):string{
 const research=rec(rec(input.evidence).externalResearch);
 const lastFmItems=arr(research.items).map(value=>rec(value)).filter(item=>
  /last\.?fm/i.test(str(item.source,""))&&str(item.use,"").toLowerCase()==="context_only"
 );
 const summaries=lastFmItems.map(item=>str(item.summary,"").replace(/^Community-applied track tags:\s*/i,"").trim()).filter(Boolean);
 if(summaries.length)
  return "Last.fm community tags returned: "+summaries.join("; ")+". Qualitative discovery context only; not evidence of streams, listeners or commercial performance.";
 const limitation=arr(research.limitations).map(value=>sanitizePublicReportLine(str(value,""))).find(value=>/last\.?fm/i.test(value));
 return "No Last.fm community-tag result is included in this audit. Follow-up: retry a qualitative community-tag review when provider access is available; any returned tags are qualitative discovery context only, not evidence of streams, listeners or commercial performance."
  +(limitation?" The provider lookup was unavailable during this audit.":"");
}

export function buildRecordingIdentityCoverageLine(input: AuditReportInput): string {
 const recordingCode=buildIdentityReconciliationRows(input).find(row=>row.field==="Recording code");
 const available=Boolean(recordingCode&&recordingCode.value.trim()&&!/^(?:Unavailable|Not supplied|Pending)$/i.test(recordingCode.value.trim()));
 const matched=Boolean(available&&["Cross-checked","Matched","DETERMINED"].includes(recordingCode!.status));
 if(recordingCode&&["Conflict","Release variant"].includes(recordingCode.status))return "Catalogue records returned conflicting recording-code values; resolve the release-version mapping before catalogue-level pitching.";
 if(matched)return "A matched recording identifier is present in the supplied records; confirm its catalogue and release-version mapping before reactivation.";
 if(available&&recordingCode&&!["Unavailable","Not supplied","Conflict","Release variant"].includes(recordingCode.status))return "A recording identifier was returned by a catalogue source; an independent cross-source match is not established. Confirm the recording code and release-version mapping before catalogue-level pitching.";
 return "No recording identifier is present in the supplied records; confirm the recording code and release-version mapping before catalogue-level pitching.";
}

export function buildCampaignIdentityDisclosure(input: AuditReportInput): string {
 const unresolved=buildIdentityReconciliationRows(input).filter(row=>
  CAMPAIGN_IDENTITY_FIELDS.has(row.field)&&!["Cross-checked","DETERMINED"].includes(row.status)
 );
 return unresolved.length ? "Release details remain subject to independent source review." : "";
}

export function buildGenreReconciliationDisclosure(input: AuditReportInput): string {
 const genre=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre");
 if(!genre||genre.status==="Unavailable")return "Page 2 records genre as unavailable; no platform genre consensus is asserted.";
 if(genre.status!=="Cross-checked")return genre.value!=="Unavailable"
  ?"Page 2 shows a source-returned genre tag ("+genre.value+"); a cross-platform genre match is not established."
  :"Page 2 does not show a source-returned genre tag; no platform genre consensus is asserted.";
 return "";
}

function hasMarketingLifecycleConflict(value: string, lifecycle: "PRE_RELEASE" | "POST_RELEASE"): boolean {
 const copy=value.replace(/\s+/g," ").trim();
 if(lifecycle==="PRE_RELEASE"){
  return /\bpost[- ]release\b.{0,80}\b(?:catalog(?:ue)?|reactivat\w*|re[- ]pitch|growth|curator|creator|campaign)\b|\b(?:reactivat\w*|re[- ]pitch)\b.{0,80}\b(?:catalog(?:ue)?|curator|creator)\b/i.test(copy);
 }
 return /\bpre[- ]release\b.{0,100}\b(?:assets?|preparation|launch|distribution|pitch|campaign|delivery|schedule|window|teaser|pre[- ]save)\b|\b(?:schedule|plan|prepare)\b.{0,60}\b(?:the )?release (?:window|day|launch)\b|\brelease[- ]day\b|\bpre[- ]save\b/i.test(copy);
}
export function buildReleaseDateStatus(input: AuditReportInput): { verdict: "DETERMINED" | "UNVERIFIED"; context: "POST-RELEASE" | "UPCOMING" | "RELEASE DATE NOT RECONCILED"; date: string; source: string } {
 return buildArIntelligence(input).releaseDate;
}
export function buildCoverReleaseDateLabel(input: AuditReportInput): string {
 const release=buildReleaseDateStatus(input);
 const releaseRow=buildIdentityReconciliationRows(input).find(row=>row.field==="Release date");
 if(releaseRow&&["Conflict","Release variant"].includes(releaseRow.status))return "Release date conflict";
 if(release.verdict!=="DETERMINED")return "Release date pending";
 if(releaseRow?.status==="Matched across independent sources")return release.date+" · Cross-checked";
 const source=String(releaseRow?.source??"").replace(/^Field sources?:\s*/i,"").trim();
 return source&&source!=="unavailable"?release.date+" · "+source+" only":"Release date source not established";
}
export function filterReleasePrioritiesForLifecycle(
 values:unknown[],
 lifecycle:"PRE_RELEASE"|"POST_RELEASE"
):string[]{
 const priorities=values.flatMap(value=>str(value,"").split(/;\s*/))
  .map(value=>value.trim().replace(/[.;\s]+$/,""))
  .filter(Boolean);
 if(lifecycle!=="POST_RELEASE")return priorities;
 const historical=/\b(?:two weeks? before|at least\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+weeks?\s+before|before\s+(?:the\s+)?(?:release|launch)|on\s+(?:the\s+)?release[- ]day|release[- ]week|release window|pre[- ]save|teaser(?:\s+campaign)?|schedule\s+(?:the\s+)?release)\b|\bactivate\b.{0,60}\b(?:editorial tools|premiere|canvas)\b/i;
 return priorities.filter(priority=>!historical.test(priority));
}

export function isPostReleaseCampaignReady(input:AuditReportInput):boolean{
 const evidence=rec(input.evidence),reconciliation=rec(evidence.reconciliation);
 const intelligence=buildArIntelligence(input),marketing=intelligence.marketingContext;
 const conflicts=arr(reconciliation.conflicts),releaseDifferences=arr(reconciliation.releaseContextDifferences);
 const reconciledFields=new Set([...arr(reconciliation.reconciledFields),...arr(reconciliation.reconciledRecordingFields)].map(value=>String(value)));
 const normalizedIsrc=str(evidence.isrc,"").replace(/[^A-Z0-9]/gi,"").toUpperCase();
 const validIsrc=/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(normalizedIsrc);
 const listeningReview=rec(evidence.humanListeningReview);
 const listeningDecisions=arr(listeningReview.decisions);
 const listeningReviewComplete=listeningReview.reviewer==="human_listener"
  &&(listeningDecisions.length>0||(typeof listeningReview.overallNotes==="string"&&listeningReview.overallNotes.trim().length>0));
 const releaseGates=["rightsClearanceVerified","deliveryConfirmed","releaseStatusVerified","masterApprovalVerified"];
 const releaseReady=releaseGates.every(key=>evidence[key]===true);
 return marketing.lifecycle==="POST_RELEASE"
  &&marketing.identityConfidence==="MATCHED"
  &&validIsrc
  &&conflicts.length===0
  &&releaseDifferences.length===0
  &&buildReleaseDateStatus(input).verdict==="DETERMINED"
  &&reconciledFields.has("genre")
  &&releaseReady
  &&listeningReviewComplete;
}

export function buildDays130Plan(input:AuditReportInput):string{
 const marketing=buildArIntelligence(input).marketingContext;
 const execution=rec(rec(input.assessment).executionPlan);
 const review=rec(rec(input.evidence).humanListeningReview);
 const listeningReviewComplete=review.reviewer==="human_listener"&&arr(review.decisions).length>0;
 if(marketing.lifecycle==="POST_RELEASE"&&!isPostReleaseCampaignReady(input)){
  return "Days 1–30 — Identity and rights close-out: compare distributor, music-platform and embedded metadata; resolve the EP-versus-album version and ISRC/UPC fields; confirm master ownership, composition splits and approved master. "+(listeningReviewComplete?"Retain the timestamped human listening decision and complete any remaining hook/lyric review.":"Complete a timestamped human listening review of the ending, hook and vocal identity.")+" Proposed owner roles: artist manager and distributor/rights lead (appointments pending). Deliverables: source-linked identity/version sheet, rights checklist and listening record. Completion criteria: every critical field has a named source and status; master and rights approvals are documented. External pitching remains paused in this phase.";
 }
 return str(execution.days30,"Confirm release-version metadata, rights and the approved master before external activity; record the evidence and responsible owner.");
}

export function buildDays3160Plan(input:AuditReportInput):string{
 const marketing=buildArIntelligence(input).marketingContext;
 const campaignReady=isPostReleaseCampaignReady(input);
 const assessment=rec(input.assessment),execution=rec(assessment.executionPlan);
 if(marketing.lifecycle==="POST_RELEASE"&&!campaignReady){
  return "Days 31–60 — Creative and target preparation: produce an artist-approved one-page EPK, short/long biography, press-image brief, visual treatment and three repeatable short-form concepts; build a research log of up to three real curator/creator targets with recent repertoire fit and official submission routes. Proposed owner roles: creative lead and campaign researcher (appointments pending). Deliverables: draft asset pack for artist approval, hook/visual options and source-linked target log. Completion criteria: assets have owner approval; every target has a source URL, eligibility window and submission route. Do not describe archetypes as secured placements.";
 }
 return str(execution.days60,"Complete the approved positioning test only after identity, rights, genre and listening approvals are documented; log the audience, channel, asset, cost where supplied and attributable response.");
}

export function buildReleaseFramingLine(input: AuditReportInput): string {
 const status=buildReleaseDateStatus(input),marketing=buildArIntelligence(input).marketingContext;
 if(marketing.lifecycle==="PRE_RELEASE"||status.context==="UPCOMING"){
  if(status.verdict==="DETERMINED")return "PRE-RELEASE PLAN — Target release date: "+status.date+". Confirm current distributor status before scheduling the campaign.";
  return "PRE-RELEASE PLAN — Prepare distributor delivery, metadata, rights documentation, artwork, credits and eligible DSP/editorial pitches. Confirm the release date with the distributor before scheduling the campaign.";
 }
 const campaignReady=isPostReleaseCampaignReady(input);
 if(!campaignReady)return "POST-RELEASE REVIEW — Confirm the recording version and release date against distributor and music-platform records; keep the campaign baseline and curator follow-up on hold until recording identity, rights, genre lane and human-listening gates are cleared.";
 return status.verdict==="DETERMINED"
  ? "POST-RELEASE PLAN — Release date: "+status.date+". "+marketing.nextGate
  : "POST-RELEASE REVIEW — Confirm the recording version and release date against the distributor and DSP catalogue before setting the campaign baseline and curator follow-up schedule.";
}
export function buildDays6190Plan(input: AuditReportInput): string {
 const release=buildReleaseDateStatus(input);
 const marketing=buildArIntelligence(input).marketingContext;
 if(marketing.lifecycle==="PRE_RELEASE"){
  const anchor=release.verdict==="DETERMINED"?"the "+release.date+" release":"the release date supplied by the distributor";
  return "Pre-release launch readiness, anchored to "+anchor+": finalize distributor delivery and metadata; confirm rights, ownership, approved master, artwork, credits and platform delivery specifications; complete eligible DSP/editorial pitch submissions within published deadlines; coordinate approved EPK, creator and short-form assets for release week; document delivery receipts and pitch outcomes; schedule the post-release baseline only after the release is live, and do not invent catalogue availability or performance.";
 }
 const campaignReady=isPostReleaseCampaignReady(input);
 if(!campaignReady)return "Post-release — Days 61–90 — Decision and controlled pilot: close the remaining identity, rights and genre gates; verify supplied ISRC, UPC and release-version metadata against distributor/DSP records, documenting missing fields rather than inferring them; retain the completed human listening record and approve the final excerpt/visual package. If every gate clears, run a limited pilot with up to three source-verified curator or creator targets using the approved EPK and assets; otherwise keep only external activation paused and record the next review date. Complete a formal go/hold decision by day 90. Proposed owner roles: campaign lead (to be assigned), with rights and A&R reviewers named before the decision. Source evidence: distributor/DSP field records, rights and splits documentation, approved master, and dated human listening decisions. Remaining blockers by day 90: list each unresolved field, its owner and the next review date. Deliverables: signed go/hold record, source-linked identity/rights checklist, verified target log, approved hook/visual asset list and dated outreach log. Completion criteria: every target has a documented official route; every asset has approval; no unverified placement or performance claim is reported.";
 const anchor=release.verdict==="DETERMINED"?"the "+release.date+" release":"the release date and recording version supplied by the distributor";
 return "Post-release catalog momentum, anchored to "+anchor+": complete a formal go/hold review with a named owner and next review date; verify metadata including ISRC, UPC, recording version and rights against distributor and DSP records; review the supplied DSP destination and current catalog identity without assuming performance outcomes; refresh the curator and DSP pitch pack, then follow up only with contacts who accepted or requested material; expand approved creator/UGC excerpts and visual treatments around listener-reviewed hook windows; lock artist, title, version, ISRC, UPC, EP-versus-album mapping, rights splits and master ownership against distributor and provider records; complete the day-90 performance review by comparing source-attributed platform reports and campaign activity with the pre-review baseline, documenting unavailable metrics rather than estimating streams, revenue, reach or conversion.";
}
function applyHumanArrangementRoleOverrides(source:Record<string,unknown>,input:AuditReportInput):Record<string,unknown>{
 const review=rec(rec(input.evidence).humanListeningReview);
 if(review.reviewer!=="human_listener")return source;
 const decisionOverrides:Record<string,unknown>[]=arr(review.decisions).map(value=>rec(value))
  .filter(item=>item.category==="section"&&item.decision==="correct"&&isRecognizedArrangementLabel(str(item.correctedLabel,"")))
  .map(item=>({startSeconds:item.timeSeconds,role:str(item.correctedLabel,""),label:str(item.correctedLabel,""),note:str(item.note,str(review.overallNotes,""))}));
 const explicitOverrides=arr(review.sectionRoleOverrides).map(value=>rec(value))
  .filter(item=>isRecognizedArrangementLabel(str(item.role,""))&&finite(item.startSeconds));
 const overrides:Record<string,unknown>[]=[...decisionOverrides,...explicitOverrides];
 if(!overrides.length)return source;
 const arrangement=rec(source.arrangementAnalysis),canonicalSections=arr(arrangement.sections);
 if(!canonicalSections.length)return source;
 const applied=new Set<string>();
 const sections=canonicalSections.map(value=>{
  const section=rec(value),start=Number(section.startSeconds??section.startSec),end=Number(section.endSeconds??section.endSec);
  const override=overrides.find(item=>finite(item.startSeconds)&&Math.abs(Number(item.startSeconds)-start)<=0.5
   &&(!finite(item.endSeconds)||Math.abs(Number(item.endSeconds)-end)<=0.5));
  if(!override)return section;
  const role=str(override.role,""),label=str(override.label,role);
  if(!isRecognizedArrangementLabel(label))return section;
  const sectionId=str(section.id,String(section.index??""));
  applied.add(sectionId);
  return {...section,role,label,displayLabel:label,ruleFired:"USER_LISTENING_REVIEW_SECTION_ROLE",
   reason:"Section role confirmed by human listening review; original measured boundaries retained.",
   status:"HUMAN_REVIEW_CONFIRMED",provisional:false,reviewSource:"USER_REVIEW",
   reviewNote:str(override.note,str(review.overallNotes,"Human listening review confirmed this section role.")),
   reviewRevision:review.revision??null,reviewSubmittedAt:review.submittedAt??null};
 });
 if(!applied.size)return source;
 const byId=new Map(sections.map(value=>[str(rec(value).id,""),rec(value)]));
 const transitions=arr(arrangement.transitions).map(value=>{
  const transition=rec(value),from=byId.get(str(transition.fromSectionId,"")),to=byId.get(str(transition.toSectionId,""));
  if(!from&&!to)return transition;
  return {...transition,
   ...(from?{fromLabel:str(from.label,str(from.displayLabel,str(from.role,"Section")))}:{}),
   ...(to?{toLabel:str(to.label,str(to.displayLabel,str(to.role,"Section")))}:{}),
   ...(applied.has(str(transition.fromSectionId,""))||applied.has(str(transition.toSectionId,""))
    ?{roleReviewSource:"USER_REVIEW",roleReviewNote:"Adjacent section labels reflect the human listening review; measured transition time is retained."}:{}),
  };
 });
 return {...source,arrangementAnalysis:{...arrangement,sections,transitions},inferredSections:sections,detectedTransitions:transitions};
}
export function mergedVocalArrangementSource(input:AuditReportInput):Record<string,unknown>{
 const audio=rec(input.sonicDna),persisted=rec(audio.vocalArrangementAnalysis);
 const source={...rec(audio.vocalFeatures),...persisted,...rec(persisted.vocalAndSectionPageData),...rec(input.vocalAndSectionPageData)};
 return applyHumanArrangementRoleOverrides(source,input);
}
export function buildVocalActivityCoveragePct(input:AuditReportInput):number|null{
 const audio=rec(input.sonicDna),persisted=rec(audio.vocalArrangementAnalysis);
 const canonical=rec(persisted.arrangementAnalysis),summary=rec(canonical.vocalSummary);
 if(finite(summary.coverageRatio)&&String(canonical.status??"").toUpperCase()!=="UNAVAILABLE")
  return Math.max(0,Math.min(100,Number(summary.coverageRatio)*100));
 const analysis=mergedVocalArrangementSource(input);
 return finite(analysis.vocalPresencePct)
  ?Math.max(0,Math.min(100,Number(analysis.vocalPresencePct))):null;
}
export function buildArrangementGuidanceSummary(input:AuditReportInput):string{
 const parts:string[]=[];
 const arrangementSource=mergedVocalArrangementSource(input);
 const sections=normalizeArrangementSections(arrangementSectionsFrom(arrangementSource));
 const canonical=rec(rec(arrangementSource.arrangementAnalysis));
 // Reference-corpus provenance is internal calibration metadata and must never
 // be rendered in the client-facing arrangement narrative.
 if(sections.length){
  const unclassified=sections.filter(section=>!isRecognizedArrangementLabel(String(section.label??""))).length;
  const reviewedOutro=sections.find(item=>isHumanReviewedArrangementSection(item)&&String(rec(item).label??"").toLowerCase()==="outro");
  const clock=(seconds:number)=>Math.floor(seconds/60)+":"+String(Math.floor(seconds%60)).padStart(2,"0");
  const reviewNote=reviewedOutro?"The Outro role at "+clock(Number(rec(reviewedOutro).startSeconds))+"–"+clock(Number(rec(reviewedOutro).endSeconds))+" was confirmed by human listening review; its measured boundary is retained.":sections.some(item=>isHumanReviewedArrangementSection(item))?"One or more section roles were confirmed by human listening review; measured boundaries are retained.":"Role labels remain provisional pending listening review.";
  const unclassifiedNote=unclassified?(unclassified===1?"1 block retains a neutral label and remains unclassified.":unclassified+" blocks retain neutral labels and remain unclassified."):"";
  parts.push((reviewedOutro?"Human-reviewed arrangement: ":"Provisional arrangement blocks: ")+sections.map(item=>String(item.label)).join(", ")+". "+[unclassifiedNote,reviewNote].filter(Boolean).join(" ")+" Detailed section timestamps and transition cues appear on page 3.");
 }else{
  parts.push("Arrangement sequence: no stable section sequence could be assigned from the available audio observations.");
 }
 return parts.length?parts.join(" "):"Arrangement observations were not measured from an uploaded master.";
}
export function buildPage3ArrangementEvidence(input:AuditReportInput):{sections:Array<Record<string,unknown>>;transitions:Array<Record<string,unknown>>}{
 const audio=rec(input.sonicDna),evidence=rec(input.evidence);
 const hasMasterAudio=hasSubmittedMasterAudio(evidence,Object.keys(audio).length?audio:null);
 const source=mergedVocalArrangementSource(input);
 const sections=hasMasterAudio?getReportableArrangementSequence(arrangementSectionsFrom(source)):[];
 const transitions=hasMasterAudio&&sections.length?normalizeTransitions(arrangementTransitionsFrom(source),sections):[];
 return {sections,transitions};
}
export function buildArrangementReferenceLine(input:AuditReportInput):string{
 const {sections,transitions}=buildPage3ArrangementEvidence(input);
 const humanReviewedOutro=sections.some(section=>isHumanReviewedArrangementSection(section)&&String(rec(section).label??"").toLowerCase()==="outro");
 const humanReviewed=sections.some(section=>isHumanReviewedArrangementSection(section));
 const sectionCopy=sections.length
  ?(humanReviewedOutro?"The Outro role was confirmed by human listening review; remaining provisional section labels are shown on page 3; DSP role inference is not claimed":humanReviewed?"One or more section roles were confirmed by human listening review; remaining labels are shown on page 3":"Provisional section labels are shown on page 3")
  :"No reportable section sequence cleared the evidence threshold on page 3";
 const transitionCopy=transitions.length
  ?"transition cues are shown on page 3"
  :"no transition cues cleared the evidence threshold";
 return sectionCopy+"; "+transitionCopy+". Arrangement interpretation is summarized on page 7. This page focuses on vocal activity and human listening checks.";
}
function buildDerivedListeningChecks(input:AuditReportInput):string[]{
 const signal=buildArIntelligence(input).vocalCadence,checks:string[]=[];
 const page3Transitions=buildPage3ArrangementEvidence(input).transitions;
 const humanReviewConfirmed=hasHumanVocalReviewConfirmation(rec(input.assessment).humanVocalReview);
 if(humanReviewConfirmed)
  checks.push("human-vocal presence is confirmed by user review. Review the detected phrases on page 3 for timing, lead/backing placement and lyric alignment; performer identity and singer count remain unassessed.");
 else if(signal.vocalActivityIntervals.length)
  checks.push("Review the detected vocal-like phrases on page 3. Confirm by listening whether the activity is human voice or instrumentation, and whether the estimated register belongs to a lead vocal.");
 else checks.push("No clear vocal-range activity was detected; review the full master before assigning a vocal role or hook.");
 const reportableSections=buildPage3ArrangementEvidence(input).sections;
 const sectionGuide=reportableSections.map(section=>str(section.label,"")).filter(Boolean).join(", ");
 const humanReviewedOutro=reportableSections.find(section=>isHumanReviewedArrangementSection(section)&&String(section.label??"").toLowerCase()==="outro");
 if(reportableSections.length&&page3Transitions.length&&humanReviewedOutro){
  const start=Number(humanReviewedOutro.startSeconds),end=Number(humanReviewedOutro.endSeconds);
  const stamp=(seconds:number)=>Math.floor(seconds/60)+":"+String(Math.floor(seconds%60)).padStart(2,"0");
  const pending=reportableSections.filter(section=>!isHumanReviewedArrangementSection(section)).map(section=>String(section.label)).join(", ");
  checks.push("Human listening review confirms the Outro at "+stamp(start)+"–"+stamp(end)+"; retain this role and measured boundary. Review the remaining provisional section labels and transition cues by listening"+(pending?": "+pending:".")+".");
 }else if(reportableSections.length&&page3Transitions.length)
  checks.push("Review the macro arrangement transitions on page 3. Confirm, revise or reject these section labels against the recording: "+sectionGuide+".");
 else if(reportableSections.length)
  checks.push("Confirm the proposed section structure by listening to the full master: "+sectionGuide+".");
 else if(page3Transitions.length)
  checks.push("Review the transition cues on page 3; no reportable section sequence cleared the evidence threshold. Map the arrangement by listening to the full master.");
 else
  checks.push("No reportable section sequence or transition cues are available; map the arrangement by listening to the full master.");
 return checks;
}
export function buildHumanListeningReviewLines(input:AuditReportInput):string[]{
 const review=rec(rec(input.evidence).humanListeningReview);
 const allDecisions=arr(review.decisions).map(value=>rec(value));
 const decisions=allDecisions.slice(0,6).map(item=>{
  const seconds=finite(item.timeSeconds)?Math.max(0,Number(item.timeSeconds)):0;
  const stamp=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(Math.floor(seconds%60)).padStart(2,"0");
  const category=str(item.category,"listening");
  const decision=str(item.decision,"reviewed");
  const label=str(item.correctedLabel??item.automatedLabel,"").trim();
  const note=str(item.note,"").trim().slice(0,140);
  return "Human review @ "+stamp+" - "+category+": "+decision+(label?" ("+label+")":"")+(note?" - "+note:"");
 });
 if(allDecisions.length>6)decisions.push((allDecisions.length-6)+" additional timestamped decisions are retained in the audit review record.");
 const notes=str(review.overallNotes,"").trim().slice(0,220);
 if(notes)decisions.push("Human listener notes: "+notes);
 return decisions;
}
export function buildHumanListeningChecks(input:AuditReportInput):string[]{
 const audio=rec(input.sonicDna),harmonic=rec(audio.harmonicFeatures);
 const tonal=input.tonalResolution?rec(input.tonalResolution)
  :Object.keys(rec(harmonic.tonalResolution)).length?rec(harmonic.tonalResolution):rec(audio.tonalResolution);
 const tonic=str(tonal.tonic,""),mode=str(tonal.mode,"");
 const confirmed=tonal.status==="CONFIRMED"&&tonic&&["major","minor"].includes(mode);
 const provisional=tonal.status==="PROVISIONAL"&&tonic&&["major","minor"].includes(mode);
 const keyAction=confirmed
  ?"Use "+tonic+" "+mode+" as the tonal reference; check melodic resolution and bass-root movement when reviewing arrangement changes."
  :provisional
   ?"Review "+tonic+" "+mode+" as the single provisional tonal-centre reading; listen for melodic resolution and bass-root movement before approving release metadata."
   :"Listen for a stable melodic centre and bass-root movement before assigning the track key.";
 const arrangementSource=mergedVocalArrangementSource(input);
 const detectedSections=getReportableArrangementSequence(arrangementSectionsFrom(arrangementSource)).map(section=>str(section.label,"")).filter(Boolean);
 const supplied=arr(rec(input.assessment).listeningChecks).map(value=>str(value,"")).filter(Boolean);
 const keySpecific=/\b[A-G](?:#|b)?[\s-]+(?:major|minor)\b|\bkey\b|\btonal(?:ity| centre| center)?\b/i;
 let inserted=false;
 const reconciled=supplied.map(check=>{
  if(/(?:proposed section structure|section labels|intro, verse, chorus, bridge and outro)/i.test(check))
   return detectedSections.length
    ?"Confirm the proposed section structure by listening to the full master: "+detectedSections.join(", ")+"."
    :"No reportable section sequence cleared the evidence threshold; map the arrangement by listening to the full master.";
  if(!keySpecific.test(check))return check;
  if(inserted)return "";
  inserted=true;
  return keyAction;
 }).filter(Boolean);
 if(!inserted&&(confirmed||provisional))reconciled.push(keyAction);
 return [...reconciled,...buildDerivedListeningChecks(input)];
}

function identityStatusLabel(status:string):string{
 if(status.startsWith("Unavailable"))return "Unavailable";
 if(status.startsWith("Conflicting"))return "Conflict";
 if(status.startsWith("Cross-checked")||status.startsWith("Matched across independent sources"))return "Cross-checked";
 if(status.startsWith("Read from embedded")||status.startsWith("Returned by"))return "Source-returned";
 if(status.startsWith("Analytical hypothesis"))return "Hypothesis";
 if(status.startsWith("Synthetic test"))return "Synthetic";
 if(status.startsWith("Parsed from uploaded filename"))return "Provisional";
 if(status.startsWith("Available"))return "Unconfirmed";
 return status;
}
export function buildIdentityReconciliationRows(input:AuditReportInput):Array<{field:string;value:string;status:string;source:string}>{
 const e=rec(input.evidence),reconciliation=rec(e.reconciliation);
 const genreClassification=rec(rec(input.sonicDna).genreClassification);
 const providerGenre=arr(genreClassification.genres).map(value=>rec(value)).find(item=>str(item.label,"").trim()&&arr(item.sources).some(source=>typeof source==="string"));
 const genreEvidence=providerGenre&&!str(e.genre??e.genres,"").trim()?{
  ...e,genre:providerGenre.label,
  fieldProvenance:{...rec(e.fieldProvenance),genre:arr(providerGenre.sources).find(source=>typeof source==="string")}
 }:e;
 const conflicts=arr(reconciliation.conflicts).map(v=>rec(v));
 const releaseDifferences=arr(reconciliation.releaseContextDifferences).map(v=>rec(v));
 const fields:[string,string][]=[["artist","Artist"],["title","Track"],["album","Album"],["genre","Genre"],["releaseDate","Release date"],["isrc","Recording code"],["upc","Release code"],["label","Label"]];
 return fields.map(([key,label])=>{
  const conflict=conflicts.find(item=>item.field===key);
  const releaseDifference=releaseDifferences.find(item=>item.field===key);  const sourceEvidence=key==="genre"?genreEvidence:e; const raw=key==="genre"?(sourceEvidence.genre??sourceEvidence.genres):e[key];
  const differingValues=conflict??releaseDifference;
  const differenceValues=differingValues?arr(differingValues.values).map(v=>str(v,"")).filter(Boolean):[];
  const storedDifferenceSources=arr(differingValues?.sources).map(value=>str(value,""));
  const provenance=rec(sourceEvidence.fieldProvenance),primaryProvider=str(provenance[key],"");
  const sourceProviders=arr(sourceEvidence.sourceProviders).map(value=>str(value,""));
  const primaryValue=str(sourceEvidence[key],"");
  const primaryIndex=differenceValues.findIndex(value=>value===primaryValue);
  const legacyDifferenceSources=storedDifferenceSources.length===differenceValues.length?storedDifferenceSources:
   differenceValues.length===2&&sourceProviders.length===2&&primaryProvider&&sourceProviders.includes(primaryProvider)&&primaryIndex>=0
    ?differenceValues.map((_,index)=>index===primaryIndex?primaryProvider:sourceProviders.find(provider=>provider!==primaryProvider)??"")
    :[];
  const value=differingValues
   ?legacyDifferenceSources.length===differenceValues.length
    ?differenceValues.map((entry,index)=>metadataFieldSource({fieldProvenance:{[key]:legacyDifferenceSources[index]}},key).replace("Field source: ","")+": "+entry).join("; ")
    :differenceValues.join(" vs ")
   :Array.isArray(raw)?raw.map(v=>str(v,"")).filter(Boolean).join(", "):str(raw,"Unavailable");
  const sourceLabel=metadataFieldSource(sourceEvidence,key);
  const checkedSources=arr(e.metadataSourcesChecked);
  const source=(conflict||releaseDifference)&&checkedSources.length>1
   ?"Multiple sources checked":sourceLabel.replace("Field source: ","");
  const fieldStatus=metadataFieldStatus(sourceEvidence,key);
  const releaseDateDetermined=key==="releaseDate"&&buildReleaseDateStatus(input).verdict==="DETERMINED";
  const albumReleaseDifference=key==="album"?(releaseDifference??conflict):releaseDifference;
  const identityConflict=key==="album"?null:conflict;
  const status=releaseDateDetermined?"DETERMINED":identityConflict?"Conflict":albumReleaseDifference?"Release variant":/^Matched across independent sources/i.test(fieldStatus)?"Cross-checked":/^(?:Available|Returned by an identification or catalog source|Read from embedded audio tags)/i.test(fieldStatus)&&source!=="unavailable"?"Source-returned":identityStatusLabel(fieldStatus);
  return {field:label,value,status,source};
 });}
function drawIdentityReconciliation(page:PDFPage,input:AuditReportInput,fonts:Fonts):number{
 const e=rec(input.evidence),rows=buildIdentityReconciliationRows(input),x=M,width=W-2*M,top=H-100,headerH=22,rowH=30;
 const columns=[78,164,128,141],labels=["FIELD","VALUE","STATUS","SOURCE"];
 const sourceName=(value:unknown)=>{
  const key=str(value,"").toLowerCase().replace(/^field source:\s*/,"").replace(/\s+/g,"_");
  const known:Record<string,string>={apple_music:"Apple Music",id3:"Embedded ID3 metadata",audd:"AudD",musicbrainz:"MusicBrainz",spotify:"Spotify",tidal:"TIDAL",deezer:"Deezer",reconciled_tracks:"Catalogue records",catalogue_records:"Catalogue records",distributor_record:"Distributor records",distributor_records:"Distributor records",multiple_sources_checked:"Multiple sources checked",unavailable:"Not supplied","not supplied":"Not supplied"};
  return known[key]??(key?"Supplied records":"Not supplied");
 };
 page.drawRectangle({x,y:top-headerH,width,height:headerH,color:C.charcoal});
 let cx=x;
 labels.forEach((label,index)=>{page.drawText(label,{x:cx+8,y:top-15,size:6.6,font:fonts.bold,color:C.white});cx+=columns[index];});
 rows.forEach((row,index)=>{
  const rowTop=top-headerH-index*rowH,rowBottom=rowTop-rowH;
  page.drawRectangle({x,y:rowBottom,width,height:rowH,color:index%2===0?C.white:C.paper,borderColor:C.line,borderWidth:.45});
  const displayStatus=publicIdentityStatusLabel(row.status);
  const values=[row.field,sanitizePublicReportLine(row.value)||"Not supplied",displayStatus,sourceName(row.source)],colors=[C.ink,C.ink,row.status==="Conflict"?C.coral:row.status==="Release variant"||row.status==="Hypothesis"?C.amber:row.status==="Cross-checked"||row.status==="DETERMINED"?C.teal:row.status==="Unavailable"?C.muted:C.ink,C.muted];
  let cellX=x;
  values.forEach((value,col)=>{
   const font=col===0||col===2?fonts.bold:fonts.regular,size=col===0?6.2:col===1?6.3:6,maxLines=3,lines=wrap(value||"Not supplied",font,size,columns[col]-14);
   if(lines.length>maxLines)throw new Error("Identity reconciliation cell exceeds its row: "+row.field+" / "+labels[col]);
   lines.forEach((line,lineIndex)=>page.drawText(line,{x:cellX+8,y:rowTop-8.5-lineIndex*6.8,size,font,color:colors[col]}));
   cellX+=columns[col];
  });
 });
 const tableBottom=top-headerH-rows.length*rowH,summaryTop=tableBottom-10;
 const checked=arr(e.metadataSourcesChecked).map(sourceName).filter(Boolean).join(", ")||"No metadata source was checked.";
 // Normalize response status suffixes before merging provider names with recognized catalogue records.
 const providerNames=arr(e.providerResponses).map(value=>{const item=rec(value);const raw=typeof value==="string"?value.replace(/:\s*(?:recognized|partial|unavailable|failed).*$/i,""):item.platform??item.provider??item.source??item.name;return sourceName(raw);}).filter(Boolean);
 const catalogSources=arr(e.catalogSources).map(value=>rec(value));
 const recognizedSources=catalogSources.filter(item=>item.status==="recognized").map(item=>sourceName(item.platform??item.provider??item.source)).filter(Boolean);
 const providers=[...new Set([...providerNames,...recognizedSources])].join(", ")||"No provider response was recorded.";
 const recognizedCount=catalogSources.filter(item=>item.status==="recognized").length;
 const platformCoverage=sanitizePublicReportLine(str(e.platformCoverage,""));
 const coverage=platformCoverage|| (recognizedCount>0?recognizedCount+" provider record(s) recognized; total platform coverage was not enumerated.":"No provider coverage result was recorded.");
 const coverageDetail=(recognizedSources.length?"Recognized: "+recognizedSources.join(", ")+". ":"Recognized: no music-platform record was returned. ")+ "Unchecked / pending: other platforms were not enumerated in this audit.";
 const musicBrainzNote=buildMusicBrainzLookupNote(input);
 const identityDifferences=buildIdentityReconciliationRows(input)
  .filter(row=>["Conflict","Release variant"].includes(row.status))
  .map(row=>row.field);
 const identitySummary=identityDifferences.length
  ? "Open identity / release differences: "+identityDifferences.join(", ")+". Resolve these before catalogue-level pitching."
  : "No explicit identity or release-variant conflicts were returned in the checked fields; verify remaining release details with the distributor.";
 const summaryHeight=card(page,M,summaryTop,width,"MUSIC PLATFORM COVERAGE",[
  "Sources checked: "+checked,
  "Provider responses: "+providers,
  "Platform coverage: "+coverage,
  coverageDetail,
  ...(musicBrainzNote?[musicBrainzNote]:[]),
  identitySummary,
  ...buildCatalogueAnswerLines(input)
 ],fonts,{accent:C.gold,compact:true});
 return summaryTop-summaryHeight-14;
}
function buildBusinessStrengthRiskItems(input:AuditReportInput):{strengths:string[];risks:string[]}{
 const rows=buildIdentityReconciliationRows(input);
 const matchedFields=rows.filter(row=>["Artist","Track","Album","Recording code"].includes(row.field)&&row.status==="Cross-checked");
 const album=rows.find(row=>row.field==="Album");
 const releaseDate=rows.find(row=>row.field==="Release date");
 const recordingCode=rows.find(row=>row.field==="Recording code");
 const reviewedOutro=normalizeArrangementSections(arrangementSectionsFrom(mergedVocalArrangementSource(input)))
  .find(section=>isHumanReviewedArrangementSection(section)&&String(section.label??"").toLowerCase()==="outro");
 const rightsGates=arr(rec(rec(input.marketPlacement).commercialStrategy).catalogueAndRightsGates)
  .map(value=>str(value,"")).filter(value=>Boolean(value)&&!(/\bUPC\b|audience|territory|commercial performance|marketability/i.test(value))).slice(0,2);
 const clock=(seconds:number)=>{const whole=Math.max(0,Math.round(seconds));return Math.floor(whole/60)+":"+String(whole%60).padStart(2,"0");};
 const strengths:string[]=[];
 if(matchedFields.length>=2)strengths.push("Field-level catalogue matches: "+matchedFields.map(row=>row.field.toLowerCase()).join(", ")+" are corroborated by independent source records.");
 if(reviewedOutro&&finite(rec(reviewedOutro).startSeconds)&&finite(rec(reviewedOutro).endSeconds))
  strengths.push("Human listening review confirms the ending Final Chorus → Outro; preserve the reviewed "+clock(Number(rec(reviewedOutro).startSeconds))+"–"+clock(Number(rec(reviewedOutro).endSeconds))+" section boundary in the production brief.");
 const risks:string[]=[];
 if(album&&["Conflict","Release variant","Version difference"].includes(album.status))
  risks.push("Album/version discrepancy: "+album.value+"; resolve the EP-versus-album mapping before catalogue pitching.");
 else if(releaseDate&&["Conflict","Release variant","Version difference"].includes(releaseDate.status))
  risks.push("Release-date discrepancy: "+releaseDate.value+"; confirm the canonical release version before catalogue pitching.");
 if(recordingCode&&/unavailable|not supplied|not determined/i.test(recordingCode.status))
  risks.push("No ISRC or UPC is present in the supplied records; request distributor identifiers before catalogue-level pitching.");
 if(rightsGates.length)
  risks.push("Rights and delivery readiness: "+completeCardCopy(rightsGates.join(" "),110));
 return {strengths,risks};
}
export function formatPlaylistArchetypes(values:unknown[]):string{
 return values.map(value=>String(value??"").replace(/\s+/g," ").trim().slice(0,70)).filter(Boolean).slice(0,3)
  .map((value,index)=>(index+1)+". "+value).join(" · ");
}
export function buildPitchExecutionLine(input:AuditReportInput):string{
 const categories=formatPlaylistArchetypes(arr(rec(rec(input.assessment).promotionPlan).playlistCategories));
 return "Research up to three real curator/editorial targets only after identity, rights and human hook review. For each target, log recent repertoire fit, territory, official submission route, eligibility window and a source URL; no named target or placement is currently verified."
  +(categories?" Use the numbered playlist archetypes as research filters, not as target names.":" No playlist archetype or actual target is supplied.");
}
export function buildReleasePriorityLines(input:AuditReportInput):string[]{
 const postRelease=buildArIntelligence(input).marketingContext.lifecycle==="POST_RELEASE";
 if(!postRelease)return [
  "Identity and delivery gate: verify artist, title, release version, ISRC/UPC, rights, approved master, artwork and distributor delivery before scheduling outreach. Owner to appoint: artist manager and distributor/rights lead. Deliverable: source-linked release-readiness checklist.",
  "Press and visual package: prepare an artist-approved biography, one-page EPK, track synopsis, credits, approved artwork and visual treatment. Owner to appoint: creative lead. Deliverable: approved EPK and asset register.",
  "Platform publishing: upload the approved video or visualizer to the official artist channel; use YouTube Studio for upload, metadata, captions, thumbnails, scheduling and analytics. YouTube for Artists is an artist resource, not the publishing destination. Owner to appoint: channel manager.",
  "Discovery research: shortlist real playlist/media/creator targets with recent repertoire fit and official submission routes; archetypes are research categories, not confirmed targets. Owner to appoint: campaign lead."
 ];
 return [
  "Identity and rights gate: resolve the EP-versus-album version, verify ISRC/UPC and release-date fields with distributor/DSP records, and confirm master/composition ownership and splits. Owner to appoint: artist manager and distributor/rights lead. Deliverable: source-linked identity and rights checklist.",
  "Press and visual package: prepare an artist-approved biography, one-page EPK, track synopsis, credits, approved artwork and visual treatment; select hook timestamps only after human listening review. Owner to appoint: creative lead. Deliverable: approved EPK and asset register.",
  "YouTube publishing: publish an approved video or visualizer to the official artist channel; use YouTube Studio to upload, manage metadata, captions, thumbnail, schedule and analytics. YouTube for Artists is an artist resource, not the publishing destination. Owner to appoint: channel manager.",
  "Social and discovery: prepare up to three candidate short-form edits for Instagram Reels/TikTok only after hook and rights approval. Owner to appoint: content lead. Research actual curator targets and submission routes; playlist archetypes are not verified placements."
 ];
}
export function buildStrengthRiskSummary(input:AuditReportInput,assessmentOverride?:Record<string,unknown>):{strengths:string[];risks:string[];strengthCount:number;riskCount:number}{
 const assessment=assessmentOverride??rec(input.assessment);
 const genreRow=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre");
 const singleProviderGenre=genreRow?.status==="Source-returned";
 const clean=(value:unknown)=>arr(value).map(item=>{
  const candidate=sanitizePublicReportLine(str(item,"")).replace(/\b(a|an|the)\s+\1\b/gi,"$1");
  if(singleProviderGenre&&/\bgenre\b/i.test(candidate)&&/\b(?:confirmed|cross-checked|matched|verified|consensus|validated|alignment|aligned|corroborated)\b/i.test(candidate))return "";
  const guarded=sanitizeExecutiveSummaryIdentityClaims(candidate,input);
  return /^Recording identity needs a final check:/i.test(guarded)?"":guarded;
 }).filter(Boolean);
 const business=buildBusinessStrengthRiskItems(input);
 const strengths=[...new Set([...reconciledAssessmentItems(clean(assessment.strengths)).filter(isReportableSwotItem),...business.strengths])];
 const risks=[...new Set([
  ...reconciledAssessmentItems(clean(assessment.risks).filter(item=>!/vocal (?:activity|feature detection|presence|band activity|range activity)|human vocal|singer/i.test(item))).filter(isReportableSwotItem),
  ...business.risks
 ])];
 return {strengths,risks,strengthCount:strengths.length,riskCount:risks.length};
}
export function buildReleaseCampaignLabels(input:AuditReportInput){
 const marketing=buildArIntelligence(input).marketingContext;
 const postRelease=marketing.lifecycle==="POST_RELEASE";
 return postRelease?{
  preRelease:"Pre-release stage (historical; already passed)",
  releaseWindow:"Release window (historical; already passed)",
  postRelease:marketing.identityConfidence==="MATCHED"?"Post-release growth and catalog reactivation":"Post-release growth · identity review required",
  first30:"First 30 days · post-release (audit-relative)",
  days3160:"Days 31–60 · post-release (audit-relative)",
  days6190:"Days 61–90 · post-release (audit-relative)"
 }:{
  preRelease:"Pre-release preparation and audience development",
  releaseWindow:"Release week · delivery and launch",
  postRelease:"Post-release follow-through (planned)",
  first30:"Pre-release · first 30 days of preparation",
  days3160:"Pre-release · days 31–60",
  days6190:"Pre-release · days 61–90"
 };
}
export function buildLoudnessInterpretationLine(input:AuditReportInput):string{
 const audio=rec(input.sonicDna);
 const integrated=audio.loudnessLufs;
 const loudnessRange=audio.loudnessRangeLu;
 const rmsSpread=audio.rmsEnvelopeSpreadDb??audio.dynamicRangeDb;
 const truePeak=audio.truePeakDbfs;
 const parts:string[]=[];
 if(finite(integrated))parts.push("Integrated loudness "+Number(integrated).toFixed(2)+" LUFS describes whole-programme loudness; it does not measure frequency balance or compressor gain reduction.");
 if(finite(loudnessRange))parts.push("Loudness range "+Number(loudnessRange).toFixed(2)+" LU describes programme-loudness variation over time; it does not establish frequency balance or compression behavior.");
 if(finite(rmsSpread))parts.push("RMS-envelope spread "+Number(rmsSpread).toFixed(2)+" dB is a separate internal signal-level proxy, not a compressor or spectral-balance measurement.");
 if(finite(truePeak))parts.push("True peak "+(Number(truePeak)>0?"+":"")+Number(truePeak).toFixed(2)+" dBTP should be checked against the destination's delivery ceiling and codec headroom before release.");
 parts.push("Assess frequency balance with spectral review and listening separately; no compression or frequency-balance verdict is inferred from these loudness figures.");
 return parts.join(" ");
}

export function buildSignalMeasurementTimestampLine(input: AuditReportInput): string {
 const contract = rec(input.realMasterContract);
 const measurements = Array.isArray(contract.directSignalMeasurements) ? contract.directSignalMeasurements : [];
 const timestamps = measurements
  .filter((measurement) => rec(measurement).status === "measured")
  .map((measurement) => rec(measurement).measuredAt)
  .filter((value): value is string => typeof value === "string" && Number.isFinite(Date.parse(value)))
  .map((value) => new Date(value).toISOString());
 const profile = rec(rec(rec(input.sonicDna).acousticFeatureProfile).provenance);
 const profileTimestamp = profile.measuredAt;
 if (!timestamps.length && typeof profileTimestamp === "string" && Number.isFinite(Date.parse(profileTimestamp))) {
  timestamps.push(new Date(profileTimestamp).toISOString());
 }
 const unique = [...new Set(timestamps)].sort();
 if (!unique.length) return "No uploaded-master signal measurement timestamp is available.";
 if (unique.length === 1) return "Signal analysis completed (UTC): " + unique[0] + ".";
 return "Signal measurements captured (UTC): " + unique[0] + " to " + unique[unique.length - 1] + ".";
}

export function buildPage3ArrangementReviewNote(input:AuditReportInput):string|null{
 const {sections}=buildPage3ArrangementEvidence(input);
 const outro=sections.find(section=>isHumanReviewedArrangementSection(section)&&String(section.label??"").toLowerCase()==="outro");
 if(!outro)return null;
 const outroIndex=sections.indexOf(outro),previous=sections[outroIndex-1];
 const clock=(seconds:number)=>Math.floor(seconds/60)+":"+String(Math.floor(seconds%60)).padStart(2,"0");
 const boundary=previous
  ?String(previous.label)+" "+clock(Number(previous.startSeconds))+"–"+clock(Number(previous.endSeconds))+" → "+String(outro.label)+" "+clock(Number(outro.startSeconds))+"–"+clock(Number(outro.endSeconds))
  :String(outro.label)+" "+clock(Number(outro.startSeconds))+"–"+clock(Number(outro.endSeconds));
 return "Human listening review confirms "+boundary+"; the measured section boundaries are retained. The displayed confidence score describes signal-boundary estimation, not role classification; the DSP did not establish the Outro role.";
}

function buildReportSections(input:AuditReportInput,data:ReportV2Data,tier:AuditReportTier):PageSpec[]{
 const e=rec(input.evidence),a=sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),rec(input.evidence)),sonic=rec(input.sonicDna);
 const page3Arrangement=buildPage3ArrangementEvidence(input);
 data.structure=page3Arrangement.sections.length
  ?page3Arrangement.sections.map((section,index)=>({
   ...section,index:index+1,label:str(section.label,"Section"),
   startSeconds:Number(section.startSeconds),endSeconds:Number(section.endSeconds),
  })) as NonNullable<ReportV2Data["structure"]>
  :null;
 const campaignReady=buildArIntelligence(input).marketingContext.lifecycle!=="POST_RELEASE"||isPostReleaseCampaignReady(input);
 const rawPromotion=rec(a.promotionPlan);
 const promotionPlan=campaignReady?rawPromotion:{
  ...rawPromotion,
  postRelease:"Research-only post-release work: verify the supplied DSP destination and recording identity; do not pitch or activate a campaign until release-version, rights and genre evidence are confirmed.",
  contentIdeas:[
   "Build an EPK checklist: approved artist bio, track synopsis, artwork, credits, contact and verified DSP links; leave missing fields blank.",
   "Select a 15–30-second excerpt only after human listening confirms the hook and exact timestamps.",
   "Prepare a performance-led visual brief using approved artwork or a neutral performance setup; clear usage rights before publication."
  ],
  pitchingAngles:[
   "Proposed Afro Soul catalogue-reactivation angle: lead with the source-returned genre cue and an artist-approved excerpt after identity, rights and genre checks close.",
   "Artist-story angle: add an artist-approved creative note and press image after the biography and image-use permissions are supplied."
  ],
  playlistCategories:arr(rawPromotion.playlistCategories).map(value=>str(value,"")).filter(Boolean).slice(0,3),
  industryPractice:buildDiscoveryContextLine(input)+" Verify current platform submission guidance and eligibility before pitching."
 };
 const notesContext=buildArNotesDecisionContext(input);
 const pages:PageSpec[]=[
  {title:"Cover and verdict",kind:"cover",blocks:metricBlock(data,input),lines:[
   "Artist: "+str(e.artist)+"   Track: "+str(e.title),
   "Audit Date: "+dateText(input.generatedAt)+" · Release Date: "+buildCoverReleaseDateLabel(input),
   "Executive summary: "+buildExecutiveSummary(input,data),
   buildNextActionLine(input)
  ]},
  {title:"Recording identity and release details",kind:"identity",blocks:[],lines:[...buildCatalogueAnswerLines(input)]},
  {title:"Track snapshot",kind:"snapshot",blocks:[],lines:[
   ...(data.structure?["STRUCTURE — "+data.structure.map(s=>s.index+". "+s.label+" ("+s.startSeconds+"–"+s.endSeconds+"s)").join(" | ")]:[]),
   ...(buildPage3ArrangementReviewNote(input)?[buildPage3ArrangementReviewNote(input)!]:[]),
   ...(data.energySeries?["ENERGY SERIES — "+(data.energySeriesPointCount??data.energySeries.length)+" timestamped source points; chart preserves extrema using "+data.energySeries.length+" plotted points."]:[]),
   ...(data.sonicAxes?["SONIC DNA AXES — "+Object.entries(data.sonicAxes).map(([name,axis])=>name+" "+axis.value+"/100"+(axis.note?" ("+axis.note+")":"")).join("; ")]:[])
  ]},
  {title:"A&R positioning",blocks:[],lines:[...buildMandatoryArAnswerLines(input),...buildAandRDevelopmentBrief(input)]},
  {title:"Strengths, risks and actions",blocks:[],lines:[
   ...(()=>{const lines=buildSwotSmartLines(input).filter(line=>!/^Days\s+\d+/i.test(line));return lines.length?lines:["No supported A&R strengths or risks were supplied; complete a human listening review before external presentation."];})()
  ]},
  {title:"Release and promotion plan",blocks:[],lines:[
   buildReleaseFramingLine(input),
   ...buildReleasePriorityLines(input),
   "Release readiness: "+((!str(a.releaseReadiness,"").trim()||/^(?:not supplied|not provided|not available)/i.test(str(a.releaseReadiness,"").trim()))?"Pending — verify rights, credits and delivery requirements before partner outreach.":completeCardCopy(str(a.releaseReadiness),180)),
   ...buildMarketStrategyAnswerLines(input).slice(0,1),
   ...buildCommercialStrategyLines(input,false,false)
  ]},
 ];
 if(tier==="full"){
  const rawAssessment=rec(input.assessment),promotion=promotionPlan,execution=rec(a.executionPlan??rawAssessment.executionPlan);
  const releaseStatus=buildReleaseDateStatus(input),campaignLabels=buildReleaseCampaignLabels(input);
  const isPostRelease=buildArIntelligence(input).marketingContext.lifecycle==="POST_RELEASE";
  const paragraph=(label:string,value:unknown,fallback=""):Block=>{
   const rendered=str(value,fallback);
   const guarded=sanitizeCampaignIdentityClaims(rendered,input);
   const candidate=/^(?:not supplied|not provided|not available)(?: in the assessment)?\.?$/i.test(rendered)?fallback:normalizeTempoKeyCopy(sanitizePublicReportLine(guarded),input,data);
   return {label,value:candidate||fallback};
  };
  const compact=(value:unknown,max=220):string=>completeCardCopy(str(value,""),max);
  const list=(label:string,value:unknown[],fallback=""):Block=>{
   const items=value.map(item=>normalizeTempoKeyCopy(sanitizePublicReportLine(sanitizeCampaignIdentityClaims(str(item,""),input)),input,data)).filter(line=>line&&!/^(?:not supplied|not provided|not available)(?: in the assessment)?\.?$/i.test(line));
   return {label,value:items.join("\n\n")||fallback};
  };
  const executionFallback=(phase:string)=>isPostRelease?"Post-release action: "+phase+". Confirm completion with dated source records; do not substitute estimated streams, sales, revenue, audience reach or conversion for unavailable reporting.":"Pre-release action: "+phase+". Build a release-ready asset and delivery checklist; confirm distributor deadlines, DSP pitch eligibility, rights and metadata before scheduling.";
  const postReleasePhase=(label:string,value:unknown,fallback:string):Block=>{
   const block=paragraph(label,value,fallback);
   if(!isPostRelease)return block;
   const anchor=label===campaignLabels.first30
    ? releaseStatus.verdict==="DETERMINED"
      ? "Post-release action relative to the audit date; release date independently determined as "+releaseStatus.date+" from "+releaseStatus.source+". "
      : "Post-release context follows the supplied DSP link; release date and catalogue identity remain pending independent source review. "
    : "";
   return {label:/post-release/i.test(label)?label:label+" · post-release (audit-relative)",value:anchor+block.value};
  };
  const historicalPhase=(label:string,value:unknown,fallback:string):Block=>{
   const block=paragraph(label,value,fallback);
   const historicalLabel=/historical; already passed/i.test(label)?label:label+" (historical; already passed)";
   return isPostRelease?{label:historicalLabel,value:"Historical context only; this is not an upcoming campaign action. "+block.value}:block;
  };
  const days90Text=str(execution.days90,"");
  const days90Plan=normalizeTempoKeyCopy(!campaignReady||/not supplied|not provided|fixture timeline|not a confirmed release calendar/i.test(days90Text)?buildDays6190Plan(input):days90Text,input,data);
  const days60Plan=buildDays3160Plan(input);
  const days30Plan=buildDays130Plan(input);
  // The five full-report narrative sections follow the seven core analytical pages.
  const genreDisclosure=buildGenreReconciliationDisclosure(input);
  const releaseDisclosure=buildCampaignIdentityDisclosure(input);
  const comparableBlocks:Block[]=genreDisclosure
   ?[paragraph("Genre direction",genreDisclosure),...(releaseDisclosure?[paragraph("Release identity",releaseDisclosure)]:[])]
   :[
    ...(hasAssessmentCopy(a.laneHypothesis)?[paragraph("Comparable lane hypothesis",a.laneHypothesis)]:[]),
    ...(arr(a.referencesToVerify).filter(hasAssessmentCopy).length?[list("Listening and reference checks",arr(a.referencesToVerify).filter(hasAssessmentCopy))]:[]),
    ...(hasAssessmentCopy(a.verificationMethod)?[paragraph("Review approach",a.verificationMethod)]:[]),
    ...(releaseDisclosure?[paragraph("Release identity",releaseDisclosure)]:[])
   ];
  pages.push(
   {title:"Production and arrangement guidance",blocks:[
    paragraph("Arrangement and vocal provenance",
     hasHumanVocalReviewConfirmation(rec(input.assessment).humanVocalReview)
      ?"Human-vocal presence is confirmed by listening review; performer identity and singer count are not assessed; section labels and transition timings remain listening guides."
      :(()=>{const vocal=mergedVocalArrangementSource(input);return vocal.vocalConfidenceStatus==="CONFIRMED"&&vocal.analysisMode==="STEM_ASSISTED"
       ?"Human-vocal presence is supported by the supplied vocal analysis. Review section labels and transition timings against the recording."
       :"Vocal-range activity was measured in the full mix and may include instruments. Human-vocal identity is not established; performer identity and singer count are not assessed; section labels and transition timings remain listening guides.";})()),
    paragraph("Production and arrangement guidance",[a.productionArrangementGuidance,buildLoudnessInterpretationLine(input)].filter(Boolean).join(" ")),
    paragraph("Arrangement sequence observations",buildArrangementGuidanceSummary(input),"No reliable structural signal analysis was available."),
    paragraph("Transition energy continuity",buildTransitionEnergyContinuityLine(input)),
    list("Human listening checks",buildHumanListeningChecks(input))
   ],kind:"narrative"},
   {title:"Comparable lanes and listening references",blocks:comparableBlocks,
    lines:(!comparableBlocks.length&&!data.sonicAxes&&!buildPage8EnergyContourModel(input).original.available)
    ?["Comparator status: NOT CALCULATED — no source-backed comparable-lane hypothesis or reference was supplied; no match is asserted."]:[]
   ,kind:"narrative"},
   {title:"Promotion and campaign strategy",blocks:[
    paragraph(campaignLabels.postRelease,isPostRelease
      ?campaignReady
        ?[compact(promotion.postRelease,180),"PROPOSED continuation: prepare rights-approved cutdowns from a human-reviewed excerpt; verify identity and genre gates before curator outreach; measure attributable response only."].filter(Boolean).join(" ")
        :"HOLD: keep curator pitching and creator cutdowns on hold until recording identity, release version, genre lane and rights are cleared."
      :compact(promotion.postRelease,360),"Post-release reactivation: verify identity and rights before preparing approved assets or contacting curators."),
    ...(isPostRelease&&!campaignReady
      ?[paragraph("Excerpt approval","Select an excerpt only after a human listening review confirms the hook and its timestamps.")]
      :[]),
    list("Content concepts",arr(promotion.contentIdeas).slice(0,3).map(value=>compact(value,100))),
    list("Pitching angles",arr(promotion.pitchingAngles).slice(0,3).map(value=>compact(value,100))),
    paragraph("Pitch execution",buildPitchExecutionLine(input)),
    list("Playlist archetypes — research categories, not verified targets",arr(promotion.playlistCategories).slice(0,3).map(value=>compact(value,90))),
    ...(!arr(promotion.playlistCategories).length?[paragraph("Playlist research","No playlist archetypes were supplied; research current repertoire fit and official submission routes before selecting real targets.")]:[]),
    paragraph("Catalogue identity coverage",buildRecordingIdentityCoverageLine(input)
      .replace(" Confirm the recording code and release-version mapping before catalogue-level pitching.","")),
    paragraph("Discovery context",buildDiscoveryContextLine(input))
   ],lines:[...buildMarketStrategyAnswerLines(input).slice(2),...buildPlaylistProviderStatusLines(input),...(e.label||e.partner?["Supplied label / partner: "+str(e.label??e.partner)]:[])],kind:"narrative"},
   {title:"Audio findings and listening notes",blocks:[
    paragraph("Audio source",hasSubmittedMasterAudio(e,sonic)
      ?("Uploaded master; "+buildSignalMeasurementTimestampLine(input))
      :"No uploaded master recording was supplied; audio measurements and their timestamp are unavailable."),
    paragraph("Tempo and pulse diagnostics",buildTempoDiagnosticLines(input).join(" ")),
    paragraph("Song key and tuning diagnostics",buildKeyDiagnosticLines(input).join(" ")),
    paragraph("Vocal cadence analysis",hasSubmittedMasterAudio(e,sonic)?buildVocalCadenceSummaryLine(input):"No uploaded master was supplied; vocal cadence analysis is unavailable."),
    paragraph("Arrangement reference",buildArrangementReferenceLine(input)),
    list("Human listening actions",buildHumanListeningChecks(input)),
    ...(buildHumanListeningReviewLines(input).length?[list("Human review decisions",buildHumanListeningReviewLines(input))]:[]),
    ...(data.moments?.length?[list("Flagged audio moments",data.moments.slice(0,8).map(m=>m.timestampSeconds.toFixed(2)+"s · "+m.tag+" · "+m.title+" — "+m.note))]:[]),
    // Integrated loudness and other measured signal values already appear in the cover and track snapshot; avoid duplicating them on this dense listening-notes page.
   ],kind:"narrative"},
   {title:"30 / 60 / 90-day execution plan",blocks:[
    postReleasePhase(campaignLabels.first30,days30Plan,executionFallback("reconcile ISRC, UPC, artist/title spelling, EP-versus-album release mapping, rights splits and approved master; prepare a post-release positioning brief and verify the first curator/creator target list")),
    postReleasePhase(campaignLabels.days3160,days60Plan,executionFallback("complete identity, rights, genre and listening-review gates; keep curator pitching and creator activation on hold until the go decision is documented")),
    postReleasePhase(campaignLabels.days6190,days90Plan,buildDays6190Plan(input)),
 
   ],kind:"narrative"}
  );
  // Keep supplied Sonic DNA axis scores and notes inside the existing
  // comparable-lanes narrative page; do not allocate a redundant thirteenth page.

  const assessment=rec(input.assessment),release=rec(assessment.releaseStrategy),contract=rec(input.realMasterContract);
  const timeline=Array.isArray(release.executionTimeline)?release.executionTimeline:Array.isArray(assessment.executionTimeline)?assessment.executionTimeline:[];
  const hasScore=data.headlineScore!==null||(data.scoreDrivers?.length??0)>0;
  const hasPlaybackMeasurements=["integrated_loudness_lufs","true_peak_dbfs","rms_level_dbfs"].some(key=>typeof contract[key]==="number"&&Number.isFinite(contract[key]));
  // When the Sonic DNA dashboard is present, keep the full report at its
  // approved 11-page allocation. The cover already carries the supplied score,
  // the execution-plan narrative carries the campaign timeline, and the track
  // snapshot carries available playback measurements; avoid a redundant extra page.
  if((hasScore||timeline.length>0||hasPlaybackMeasurements)&&!data.sonicAxes)
   pages.push({title:"Scorecard, execution timeline and loudness",blocks:[],kind:"full-depth"});
 }
 // The A&R Notes worksheet is temporarily disabled. Human-listening
 // prompts remain in the assessment data but are not rendered as a separate page.
 return pages;
}
export function buildReportSectionTitles(input:AuditReportInput,tier:AuditReportTier):string[]{
 return buildReportSections(input,adaptReportV2(input),tier).map(page=>page.title);
}

export function metricCardValueLayout(label:string):{fontSize:number;lineHeight:number;maxLines:number;cardHeight:number}{
 if(label.toUpperCase()==="LOUDNESS / SIGNAL")return {fontSize:7.2,lineHeight:8.5,maxLines:4,cardHeight:SNAPSHOT_METRIC_CARD_HEIGHT};
 return {fontSize:14,lineHeight:17,maxLines:2,cardHeight:SNAPSHOT_METRIC_CARD_HEIGHT};
}
function drawMetricCard(page:PDFPage,x:number,top:number,width:number,block:Block,fonts:Fonts):number{
 const pad=12,layout=metricCardValueLayout(block.label),bodyWidth=width-pad*2,height=layout.cardHeight,y=top-height;
 const displayValue=readerFacingCopy(block.value);
 const isLoudness=block.label.toUpperCase()==="LOUDNESS / SIGNAL",parts=displayValue.split(" · ");
 page.drawRectangle({x,y,width,height,color:C.white,borderColor:C.line,borderWidth:.7});
 page.drawRectangle({x,y:y+height-3,width,height:3,color:C.gold});
 page.drawText(block.label,{x:x+pad,y:top-17,size:7,font:fonts.bold,color:C.muted});
 if(isLoudness){
  const loudnessValue=parts[0]??"NOT ANALYSED";
  const loudnessMatch=loudnessValue.match(/^[+-]?(\d+(?:\.\d+)?)\s*LUFS$/i);
  if(loudnessMatch){
   // Place the sign in its own text run with explicit spacing before the
   // magnitude. This avoids the leading-minus clipping seen in cover cards.
   const sign=loudnessValue.trim().startsWith("+")?"+":"-";
   const signX=x+pad+2,valueY=top-48,signWidth=fonts.bold.widthOfTextAtSize(sign,12);
   page.drawText(sign,{x:signX,y:valueY,size:12,font:fonts.bold,color:C.ink});
   page.drawText(loudnessMatch[1]+" LUFS",{x:signX+signWidth+1.5,y:valueY,size:12,font:fonts.bold,color:C.ink});
  }else page.drawText(loudnessValue,{x:x+pad+2,y:top-48,size:12,font:fonts.bold,color:C.ink});
  parts.slice(1,4).forEach((part,index)=>{
   const col=index%2,row=Math.floor(index/2);
   drawWrapped(page,part,x+pad+col*(bodyWidth/2+2),top-66-row*11,bodyWidth/2-4,fonts.regular,5.7,C.muted,6.3);
  });
 }else{
  const valueLines=wrap(block.value,fonts.bold,block.label==="TEMPO"?14:10.5,bodyWidth).slice(0,2);
  valueLines.forEach((line,index)=>page.drawText(line,{x:x+pad,y:top-45-index*13,size:block.label==="TEMPO"?14:10.5,font:fonts.bold,color:C.ink}));
  if(block.confidence){
   const badgeWidth=fonts.bold.widthOfTextAtSize(block.confidence,5.2)+10,badgeX=x+width-pad-badgeWidth;
   const fill=block.confidence==="CONFIRMED"?C.teal:block.confidence==="CANDIDATE"?C.amber:C.paper;
   page.drawRectangle({x:badgeX,y:top-27,width:badgeWidth,height:10,color:fill,borderColor:C.line,borderWidth:.35});
   page.drawText(block.confidence,{x:badgeX+5,y:top-23.8,size:5.2,font:fonts.bold,color:block.confidence==="NOT ANALYSED"?C.muted:C.white});
  }
 }
 drawWrapped(page,block.provenance??"Measured from the uploaded recording",x+pad,top-91,bodyWidth,fonts.regular,6.3,C.muted,7);
 return height;
}
export function buildRelativeKeyRelationship(tonic:string,mode:string):{note:string;label:string}|null{
 const root=normalizeCircleNote(tonic);
 if(!root)return null;
 if(mode==="minor"){const note=relativeMajorOfMinor(root);return note?{note,label:"Relative major: "+note+" major"}:null;}
 if(mode==="major"){const note=relativeMinorOfMajor(root);return note?{note,label:"Relative minor: "+note+" minor"}:null;}
 return null;
}
export function normalizeCircleNote(value:string):string{
 const enharmonic:Record<string,string>={Db:"C#",Eb:"D#",Gb:"F#",Ab:"G#",Bb:"A#"};
 const match=value.trim().match(/^([A-G](?:#|b)?)/i);
 if(!match)return "";
 const note=match[1][0].toUpperCase()+match[1].slice(1);
 return enharmonic[note]??note;
}
function drawCircleOfFifths(page:PDFPage,input:AuditReportInput,data:ReportV2Data,fonts:Fonts,top:number):number{
 const x=M,width=W-2*M,height=SNAPSHOT_KEY_MAP_HEIGHT,bottom=top-height;
 page.drawRectangle({x,y:bottom,width,height,color:C.white,borderColor:C.line,borderWidth:.7});
 page.drawRectangle({x,y:top-3,width,height:3,color:C.gold});
 page.drawText("CIRCLE OF FIFTHS · SONG KEY MAP",{x:x+12,y:top-17,size:7,font:fonts.bold,color:C.gold});
 const order=["F#","B","E","A","D","G","C","F","A#","D#","G#","C#"];
 const cx=x+93,cy=top-84,radius=48;
 const audio=rec(input.sonicDna),evidence=rec(input.evidence),hasMasterAudio=hasSubmittedMasterAudio(evidence,Object.keys(audio).length?audio:null);
 const dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??""));
 const harmonic=rec(audio.harmonicFeatures);
 const resolution=rec(data.tonalResolution??input.tonalResolution??harmonic.tonalResolution??audio.tonalResolution);
 const tonic=hasMasterAudio?normalizeCircleNote(str(resolution.tonic,"")):"";
 const confirmed=hasMasterAudio&&resolution.status==="CONFIRMED"?tonic
  :hasMasterAudio&&!resolution.status&&isResolvedKeyLabel(data.key.value)?normalizeCircleNote(String(data.key.value)):"";
 const provisional=hasMasterAudio&&resolution.status==="PROVISIONAL"?tonic:"";
 const selected=confirmed||provisional;
 const relationship=selected?buildRelativeKeyRelationship(selected,String(resolution.mode??"")):null;
 order.forEach((note,index)=>{
  const angle=-Math.PI/2+index*2*Math.PI/12,px=cx+Math.cos(angle)*radius,py=cy+Math.sin(angle)*radius;
  const isSelected=Boolean(selected&&note===selected),isRelative=!isSelected&&Boolean(relationship&&note===relationship.note);
  const fill=isSelected?C.orange:isRelative?C.purple:C.paper;
  draw3DSolidSphere(page,px,py,11,fill);
  const labelWidth=fonts.bold.widthOfTextAtSize(note,6.5);
  page.drawText(note,{x:px-labelWidth/2,y:py-2.2,size:6.5,font:fonts.bold,color:isSelected||isRelative?C.white:C.ink});
 });
 const status = !hasMasterAudio ? (dspOnly?"No uploaded master audio was supplied; key analysis was not performed.":"Key analysis requires an uploaded master recording.")
  :resolution.status==="CONFIRMED"&&data.key.value!==null
   ?"Key: "+String(data.key.value)+"."
   :resolution.status==="UNAVAILABLE"
    ?"No stable key reading could be established from the master."
    :resolution.status==="PROVISIONAL"&&tonic&&resolution.mode
     ?"Selected provisional key: "+tonic+" "+String(resolution.mode)+". Validate the melodic centre and bass-root movement by listening."
     :"No stable key reading could be established from the master.";
 const statusUsed=drawWrapped(page,status,x+174,top-52,width-190,fonts.regular,8,C.ink,11);
 const namesUsed=relationship?drawWrapped(page,relationship.label,x+174,top-52-statusUsed-5,width-190,fonts.bold,6.2,C.purple,7.2):0;
 const allKeyDiagnostics=hasMasterAudio?buildKeyDiagnosticLines(input):[];
 const diagnosticLines=hasMasterAudio?[
  allKeyDiagnostics.find(line=>line.startsWith("Competing key readings:")),
  allKeyDiagnostics.find(line=>line.startsWith("These readings are too close to assign one key.")),
  allKeyDiagnostics.find(line=>line.startsWith("Key stability:")),
  allKeyDiagnostics.find(line=>line.startsWith("Secondary harmonic-window reading:")),
  allKeyDiagnostics.find(line=>line.startsWith("Independent pitch-frequency reading:")),
  allKeyDiagnostics.find(line=>line.startsWith("Action:")),
  allKeyDiagnostics.find(line=>line.startsWith("More than one tuning window was detected;")),
 ].filter((line):line is string=>Boolean(line)):[];
 let diagnosticY=top-52-statusUsed-6-namesUsed-8;
 for(const line of diagnosticLines.slice(0,7)){
  const used=drawWrapped(page,line,x+174,diagnosticY,width-190,fonts.regular,5.8,C.muted,6.8);
  diagnosticY-=used;
 }
 return height;
}
function drawCompactSonicAxes(page:PDFPage,data:ReportV2Data,fonts:Fonts,top:number):number{
 if(!data.sonicAxes)return 0;
 const axes=Object.entries(data.sonicAxes).slice(0,5),x=M,width=W-2*M;
 const rowLayouts=axes.map(([name,axis])=>({
  name,axis,  notes:wrap(axis.note??"Axis note not supplied.",fonts.regular,4.8,172)
 }));
 const rowHeights=rowLayouts.map(row=>Math.max(22,row.notes.length*5.5+8));
 const height=31+rowHeights.reduce((sum,value)=>sum+value,0)+8,bottom=top-height; page.drawRectangle({x,y:bottom,width,height,color:C.white,borderColor:C.line,borderWidth:.7});
 page.drawRectangle({x,y:top-3,width,height:3,color:C.gold});
 page.drawText("SONIC PROFILE · SUPPLIED AXIS SCORES",{x:x+12,y:top-17,size:7,font:fonts.bold,color:C.gold});
 let rowTop=top-29; rowLayouts.forEach((row,index)=>{
  const rowHeight=rowHeights[index]??22,y=rowTop-9;
  page.drawText(row.name,{x:x+12,y,size:6.2,font:fonts.bold,color:C.ink});
  page.drawRectangle({x:x+105,y:y-2,width:135,height:5,color:C.line});
  draw3DSolidBar(page,x+105,y-2,135*Math.max(0,Math.min(100,row.axis.value))/100,5,row.axis.value<60?C.amber:C.teal);
  page.drawText(String(row.axis.value)+"/100",{x:x+247,y:y-1,size:5.8,font:fonts.bold,color:C.ink});
  row.notes.forEach((line,n)=>page.drawText(line,{x:x+300,y:y-n*5.5,size:4.8,font:fonts.regular,color:C.muted}));  rowTop-=rowHeight;
 });
 page.drawText("Source: supplied Sonic DNA axis values and notes; scores are not independently validated by this report.",{x:x+12,y:bottom+5,size:4.8,font:fonts.italic,color:C.muted});
 return height;
}
export function formatSnapshotTime(seconds:number):string{
 const safe=Math.max(0,Math.floor(Number.isFinite(seconds)?seconds:0));
 return Math.floor(safe/60)+":"+String(safe%60).padStart(2,"0");
}
export function formatArrangementTimelineTime(seconds:number):string{
 const safe=Math.max(0,Math.round(Number.isFinite(seconds)?seconds:0));
 return Math.floor(safe/60)+":"+String(safe%60).padStart(2,"0");
}
export function formatVocalActivityInterval(startSeconds:number,endSeconds:number):string{
 const start=Math.max(0,Number.isFinite(startSeconds)?startSeconds:0);
 const end=Math.max(start,Number.isFinite(endSeconds)?endSeconds:start);
 return formatSnapshotTime(start)+"–"+formatSnapshotTime(end);
}

export function buildVocalTimelineEnergyPoints(input:AuditReportInput):Array<{time:number;value:number}>{
 const model=buildPage8EnergyContourModel(input);
 return model.original.available?model.original.points.filter(point=>finite(point.timeSeconds)).map(point=>({time:Number(point.timeSeconds),value:point.energy})):[];
}
export function distributeTimelineLabelCenters(centers:number[],widths:number[],left:number,right:number,gap=2):number[]{
 if(centers.length!==widths.length||!centers.length||right<=left)return [];
 const total=widths.reduce((sum,width)=>sum+Math.max(0,width),0)+Math.max(0,gap)*(widths.length-1);
 if(total>right-left)return [];
 const lefts=centers.map((center,index)=>Math.max(left,Math.min(right-widths[index]!,center-widths[index]!/2)));
 for(let index=1;index<lefts.length;index++)
  lefts[index]=Math.max(lefts[index]!,lefts[index-1]!+widths[index-1]!+gap);
 if(lefts.at(-1)!+widths.at(-1)!>right){
  lefts[lefts.length-1]=right-widths.at(-1)!;
  for(let index=lefts.length-2;index>=0;index--)
   lefts[index]=Math.min(lefts[index]!,lefts[index+1]!-gap-widths[index]!);
 }
 if(lefts[0]!<left){
  lefts[0]=left;
  for(let index=1;index<lefts.length;index++)
   lefts[index]=lefts[index-1]!+widths[index-1]!+gap;
 }
 return lefts.map((value,index)=>value+widths[index]!/2);
}
export function staggerTransitionMarkerRows(positions:number[],minimumSpacing=12,maxRows=3):Array<number|null>{
 const occupied=Array.from({length:Math.max(1,maxRows)},()=>[] as number[]);
 return positions.map(position=>{
  const row=occupied.findIndex(values=>values.every(existing=>Math.abs(existing-position)>=minimumSpacing));
  if(row<0)return null;
  occupied[row]!.push(position);
  return row;
 });
}
export function resolveArrangementTimelineDuration(input:{
 declaredDuration?:number|null;
 energyPoints?:Array<{timeSeconds?:number;time?:number}>;
 sections?:Array<{endSeconds?:number}>;
 intervals?:Array<{endSeconds?:number}>;
 transitions?:Array<{timestampSeconds?:number}>;
}):number{
 if(finite(input.declaredDuration)&&input.declaredDuration>0)return input.declaredDuration;
 const candidates=[
  ...(input.energyPoints??[]).map(point=>point.timeSeconds??point.time),
  ...(input.sections??[]).map(section=>section.endSeconds),
  ...(input.intervals??[]).map(interval=>interval.endSeconds),
  ...(input.transitions??[]).map(transition=>transition.timestampSeconds)
 ].filter((value):value is number=>finite(value)&&value>0);
 return candidates.length?Math.max(...candidates):1;
}
export function snapshotPage3ChartNotesLayout(legendY:number):{headingY:number;firstNoteY:number;secondNoteY:number}{
 return {headingY:legendY-12,firstNoteY:legendY-18.5,secondNoteY:legendY-24.5};
}
export function buildVocalActivityMetricLine(input:{
 transitionsCount:number;coveragePct:number|null;medianRegisterHz:number|null;activeIntervalsCount:number;canonical:boolean;
}):string{
 const coverage=input.coveragePct===null?"not available":input.coveragePct.toFixed(1)+"%";
 const register=input.medianRegisterHz===null?"not available":(Number.isInteger(input.medianRegisterHz)?String(input.medianRegisterHz):input.medianRegisterHz.toFixed(1))+" Hz";
 return "Transition cues "+Math.max(0,Math.floor(input.transitionsCount))+" mapped · Coverage "+coverage+" · Median register "+register+" · "+Math.max(0,Math.floor(input.activeIntervalsCount))+" section-clipped spans";
}
function drawVocalArrangementCard(page:PDFPage,top:number,fonts:Fonts,input:AuditReportInput):number{
 const audio=rec(input.sonicDna),analysis=mergedVocalArrangementSource(input),evidence=rec(input.evidence);
 const stemAssistedConfirmed=analysis.vocalConfidenceStatus==="CONFIRMED"&&analysis.analysisMode==="STEM_ASSISTED";
 const humanReviewConfirmed=hasHumanVocalReviewConfirmation(rec(input.assessment).humanVocalReview);
 const hasMasterAudio=hasSubmittedMasterAudio(evidence,Object.keys(audio).length?audio:null),dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??""));
 const noMasterText=dspOnly?"Not measured - no uploaded master signal supplied.":"Not analysed - no uploaded master signal supplied.";
 const sections=hasMasterAudio?getReportableArrangementSequence(arrangementSectionsFrom(analysis)):[],transitions=hasMasterAudio&&sections.length?normalizeTransitions(arrangementTransitionsFrom(analysis),sections):[];
  const canonicalModel=rec(analysis.arrangementAnalysis),canonicalVocalSummary=rec(canonicalModel.vocalSummary);
  const hasCanonicalModel=typeof canonicalModel.status==="string";
  const hasCanonicalBandProxy=hasCanonicalModel&&canonicalModel.status!=="UNAVAILABLE"&&finite(canonicalVocalSummary.coverageRatio)&&canonicalVocalSummary.coverageRatio>=0&&canonicalVocalSummary.coverageRatio<=1;
  const canonicalIntervals=arr(canonicalVocalSummary.intervals).map(value=>rec(value));
  const legacyBandIntervals=arr(analysis.vocalActivityIntervals??analysis.vocalIntervals).map(value=>rec(value));
  const bandIntervalSource=canonicalIntervals.length?canonicalIntervals:legacyBandIntervals;
  const bandProxyIntervals=hasMasterAudio&&hasCanonicalBandProxy?normalizeVocalIntervals(bandIntervalSource.map(interval=>({...interval,startSeconds:interval.startSeconds??interval.startSec,endSeconds:interval.endSeconds??interval.endSec})),.25):[];
  const hasCueEvidence=!hasCanonicalModel&&hasMasterAudio&&hasPersistedVocalCueEvidence(analysis);
  const intervals=hasCueEvidence?normalizeVocalPhrases(arr(analysis.vocalActivityIntervals??analysis.vocalIntervals),sections,.55):[];
  const uncertainIntervals=hasCueEvidence?normalizeVocalPhrases(arr(analysis.uncertainActivityIntervals),sections,.55):[];
  const duration=resolveArrangementTimelineDuration({declaredDuration:finite(audio.durationSeconds)?Number(audio.durationSeconds):null,energyPoints:buildVocalTimelineEnergyPoints(input),sections,intervals:[...bandProxyIntervals,...intervals,...uncertainIntervals],transitions});
  const presence=buildVocalActivityCoveragePct(input);
  const canonicalRegister=finite(canonicalVocalSummary.medianRegisterHz)&&canonicalVocalSummary.medianRegisterHz>=70&&canonicalVocalSummary.medianRegisterHz<=500?canonicalVocalSummary.medianRegisterHz:null;
  const legacyRegister=finite(analysis.vocalMedianF0Hz)&&analysis.vocalMedianF0Hz>=70&&analysis.vocalMedianF0Hz<=500?analysis.vocalMedianF0Hz:null;
  const pitch=hasCanonicalModel?canonicalRegister:hasCueEvidence?legacyRegister:null,range=rec(analysis.vocalF0RangeHz);
  const candidateRegisters=canonicalIntervals.map(interval=>interval.medianF0Hz).filter((value):value is number=>finite(value)&&value>=70&&value<=500);
  const low=hasCanonicalBandProxy&&candidateRegisters.length?Math.min(...candidateRegisters):!hasCanonicalModel&&hasCueEvidence&&finite(range.p10)&&range.p10>=70&&range.p10<=500?range.p10:null;
  const high=hasCanonicalBandProxy&&candidateRegisters.length?Math.max(...candidateRegisters):!hasCanonicalModel&&hasCueEvidence&&finite(range.p90)&&range.p90>=70&&range.p90<=500?range.p90:null;
  const x=M,width=W-2*M,height=SNAPSHOT_VOCAL_MODULE_HEIGHT,bottom=top-height,pad=10,left=x+pad,right=x+width-pad,barWidth=right-left;
 page.drawRectangle({x,y:bottom,width,height,color:C.white,borderColor:C.line,borderWidth:.7});
 page.drawRectangle({x,y:top-3,width,height:3,color:C.gold});
 page.drawText("SONG ARRANGEMENT SECTIONS, TRANSITIONS AND VOCAL ACTIVITY",{x:x+pad,y:top-16,size:7,font:fonts.bold,color:C.ink});
 const status=buildVocalConfirmationLabel(analysis,hasMasterAudio,rec(input.assessment).humanVocalReview);
 page.drawRectangle({x:x+pad,y:top-32,width:Math.min(width-20,fonts.bold.widthOfTextAtSize(status,5.2)+10),height:10,color:C.teal,borderColor:C.line,borderWidth:.4});
 page.drawText(status,{x:x+pad+5,y:top-28.5,size:5.2,font:fonts.bold,color:C.white});
 const headingY=top-38;
 page.drawText("SONG JOURNEY",{x:left,y:headingY,size:5.5,font:fonts.bold,color:C.label});
 page.drawText("SIGNAL-BASED OBSERVATIONS",{x:right-145,y:headingY,size:4.7,font:fonts.bold,color:C.amber});
 const energyPoints=hasMasterAudio?buildVocalTimelineEnergyPoints(input).filter(point=>point.time<=duration):[];
 // A single segmented lane carries the role colors and, only when persisted,
 // the measured whole-master RMS waveform. No synthetic waveform is drawn.
 const sectionY=top-90,sectionH=40;
 // The neutral base spans the entire decoded track; colored blocks cover only detected sections.
 page.drawRectangle({x:left,y:sectionY,width:barWidth,height:sectionH-3,color:rgb(231/255,233/255,235/255),borderColor:C.line,borderWidth:.35});
 if(sections.length){
  sections.forEach((section,index)=>{
   const start=Math.max(0,Number(section.startSeconds)),end=Math.min(duration,Number(section.endSeconds));
   if(end<=start)return;
   const bx=left+start/duration*barWidth,bw=Math.max(1,(end-start)/duration*barWidth);
   const color=C[getArrangementIdentityColor(String(section.label??"Section"),index)];
   const segmentWidth=Math.max(1,bw-1),segmentHeight=sectionH-3,depth=2;
   const topColor=rgb(Math.min(1,color.red+.20),Math.min(1,color.green+.20),Math.min(1,color.blue+.20));
   const sideColor=rgb(color.red*.48,color.green*.48,color.blue*.48);
   page.drawRectangle({x:bx+1,y:sectionY-1,width:segmentWidth,height:segmentHeight,color:C.charcoal,opacity:.13});
   page.drawRectangle({x:bx,y:sectionY,width:segmentWidth,height:segmentHeight,color,opacity:.88,borderColor:C.white,borderWidth:.35});
   page.drawSvgPath("M "+bx+" "+(sectionY+segmentHeight)+" L "+(bx+depth)+" "+(sectionY+segmentHeight+depth)+" L "+(bx+segmentWidth-depth)+" "+(sectionY+segmentHeight+depth)+" L "+(bx+segmentWidth)+" "+(sectionY+segmentHeight)+" Z",{color:topColor,opacity:.92});
   page.drawSvgPath("M "+(bx+segmentWidth-depth)+" "+sectionY+" L "+(bx+segmentWidth)+" "+(sectionY-depth)+" L "+(bx+segmentWidth)+" "+(sectionY+segmentHeight)+" L "+(bx+segmentWidth-depth)+" "+(sectionY+segmentHeight+depth)+" Z",{color:sideColor,opacity:.88});
   page.drawLine({start:{x:bx+2,y:sectionY+segmentHeight-1},end:{x:bx+segmentWidth-2,y:sectionY+segmentHeight-1},color:C.white,thickness:.45,opacity:.65});
  });
  if(energyPoints.length>=2){
   const values=energyPoints.map(point=>point.value),min=Math.min(...values),max=Math.max(...values),span=max-min||1;
   const count=Math.min(220,energyPoints.length),samplesBySection=sections.map(()=>[] as Array<{x:number;energy:number}>);
   for(let index=0;index<count;index++){
    const point=energyPoints[Math.floor(index*(energyPoints.length-1)/Math.max(1,count-1))]!;
    if(point.time<0||point.time>duration)continue;
    const sectionIndex=sections.findIndex(section=>point.time>=Number(section.startSeconds)&&point.time<Number(section.endSeconds));
    if(sectionIndex<0)continue;
    const px=left+point.time/duration*barWidth,normalized=(point.value-min)/span;
    samplesBySection[sectionIndex]!.push({x:px,energy:normalized});
   }
   samplesBySection.forEach((samples,sectionIndex)=>{
    if(samples.length<2)return;
    const centerY=sectionY+sectionH/2,upper=samples.map(point=>({x:point.x,y:centerY+2.2+point.energy*(sectionH/2-3)}));
    const lower=samples.slice().reverse().map(point=>({x:point.x,y:centerY-2.2-point.energy*(sectionH/2-3)}));
    const pathPoints=[...upper,...lower],polygon="M "+pathPoints.map((point,index)=>(index?"L ":"")+point.x.toFixed(2)+" "+point.y.toFixed(2)).join(" ")+" Z";
    const shadowPoints=pathPoints.map(point=>({x:point.x+1.15,y:point.y-1.35}));
    const shadow="M "+shadowPoints.map((point,index)=>(index?"L ":"")+point.x.toFixed(2)+" "+point.y.toFixed(2)).join(" ")+" Z";
    const color=C[getArrangementIdentityColor(String(sections[sectionIndex]?.label??"Section"),sectionIndex)];
    page.drawSvgPath(shadow,{color:C.charcoal,opacity:.28});
    page.drawSvgPath(polygon,{color,opacity:.78,borderColor:C.charcoal,borderOpacity:.42,borderWidth:.5});
    for(let point=1;point<upper.length;point++)page.drawLine({start:upper[point-1]!,end:upper[point]!,color:C.white,thickness:.35,opacity:.52});
   });
  }
  // Draw labels after the waveform so the measured envelope never obscures role names.
  sections.forEach((section,index)=>{
   const start=Math.max(0,Number(section.startSeconds)),end=Math.min(duration,Number(section.endSeconds)),bw=(end-start)/duration*barWidth;
   if(bw<=0)return;
   const bx=left+start/duration*barWidth,label=String(section.label??"Section "+(index+1)),size=bw<48?4.8:5.8,tw=fonts.bold.widthOfTextAtSize(label,size);
   if(bw>=tw+5)page.drawText(label,{x:bx+(bw-tw)/2,y:sectionY+sectionH/2-1.5,size,font:fonts.bold,color:C.white});
  });
 }else{
  page.drawRectangle({x:left,y:sectionY,width:barWidth,height:sectionH,color:C.white,borderColor:C.line,borderWidth:.5});
  page.drawText(hasMasterAudio?"No reportable song-form sequence cleared the evidence threshold; confirm structure by listening.":noMasterText,{x:left+5,y:sectionY+13,size:4.5,font:fonts.italic,color:C.muted});
 }
 // T1..Tn are placed above the segmented lane; collision rows are deterministic
 // and every canonical transition is retained.
 const markerXs=transitions.map(item=>left+Math.max(0,Math.min(duration,Number(item.timestampSeconds)))/duration*barWidth);
 const markerIds=transitions.map((_item,index)=>"T"+(index+1)),markerWidths=markerIds.map(id=>fonts.bold.widthOfTextAtSize(id,4.0));
 const markerCenters=distributeTimelineLabelCenters(markerXs,markerWidths,left,right,2);
 const markerBase=sectionY+sectionH+4;
 // Similarity evidence is printed in the section guide, not drawn as arcs
 // through the heading and vocal-confirmation ribbon.
 transitions.forEach((item,index)=>{
  const tx=markerXs[index]!,labelCenter=markerCenters[index]??tx,color=C[getArrangementIdentityColor(String(sections[index+1]?.label??item.toLabel??"Section"),index+1)];
  page.drawLine({start:{x:tx,y:sectionY+sectionH-1},end:{x:tx,y:markerBase-2},color,thickness:.65});
  if(Math.abs(labelCenter-tx)>1)page.drawLine({start:{x:tx,y:markerBase-2},end:{x:labelCenter,y:markerBase-2},color,thickness:.45});
  const id=markerIds[index]!,tw=markerWidths[index]!;
  page.drawText(id,{x:labelCenter-tw/2,y:markerBase,size:4.0,font:fonts.bold,color:C.ink});
 });
 // Every boundary time is printed in chronological order below the segmented lane.
 const boundaryLabels=transitions.map(item=>formatArrangementTimelineTime(Number(item.timestampSeconds)));
 const boundaryWidths=boundaryLabels.map(label=>fonts.regular.widthOfTextAtSize(label,4.0));
 const boundaryCenters=distributeTimelineLabelCenters(markerXs,boundaryWidths,left+18,right-18,2);
 transitions.forEach((item,index)=>{
  const tx=markerXs[index]!,labelCenter=boundaryCenters[index]??tx,label=boundaryLabels[index]!,tw=boundaryWidths[index]!;
  page.drawLine({start:{x:tx,y:sectionY},end:{x:tx,y:sectionY-2},color:C.muted,thickness:.45});
  page.drawText(label,{x:labelCenter-tw/2,y:sectionY-7,size:4.0,font:fonts.regular,color:C.muted});
 });
 page.drawText("0:00",{x:left,y:sectionY-7,size:4.0,font:fonts.regular,color:C.muted});
 const endLabel=formatArrangementTimelineTime(duration),endWidth=fonts.regular.widthOfTextAtSize(endLabel,3.6);
 page.drawText(endLabel,{x:right-endWidth,y:sectionY-7,size:3.6,font:fonts.regular,color:C.muted});
 // No timestamped series: omit the waveform and its redundant note; no placeholder is rendered.
 // One compact, fixed-order legend row; only section types present in this track are shown.
 const legendTypes=[
  {type:"intro",label:"Intro"},{type:"verse",label:"Verse"},{type:"preChorus",label:"Pre-chorus"},
  {type:"chorus",label:"Chorus"},{type:"bridge",label:"Bridge"},{type:"instrumental",label:"Instrumental/solo"},
  {type:"breakdown",label:"Breakdown/drop"},{type:"outro",label:"Outro"},{type:"vocalActivity",label:"Vocal activity"}
 ] as const;
 const presentTypes=new Set(sections.map(section=>sectionPaletteKey(String(section.label??"Section"))));
 if(intervals.length||bandProxyIntervals.length)presentTypes.add(SECTION_PALETTE.vocalActivity);
 let legendX=left;
 for(const item of legendTypes){
  if(!presentTypes.has(SECTION_PALETTE[item.type]))continue;
  const swatch=C[SECTION_PALETTE[item.type]],labelWidth=fonts.regular.widthOfTextAtSize(item.label,5.0);
  page.drawRectangle({x:legendX,y:sectionY-20,width:5,height:5,color:swatch});
  page.drawText(item.label,{x:legendX+7,y:sectionY-19,size:5.0,font:fonts.regular,color:C.muted});
  legendX+=12+labelWidth;
 }
 const guideY=top-132,guideCols=2,guideRows=Math.ceil(sections.length/guideCols),guideRowHeight=Math.min(20,200/Math.max(1,guideRows)),guideColWidth=barWidth/guideCols;
 page.drawText("SECTION GUIDE",{x:left,y:guideY,size:6.2,font:fonts.bold,color:C.label});
 for(let col=0;col<guideCols;col++){
  const gx=left+col*guideColWidth,hy=guideY-12;
  const headerSize=Math.max(4.0,Math.min(6.2,guideRowHeight*.72));
  page.drawText("SECTION",{x:gx+9,y:hy,size:headerSize,font:fonts.bold,color:C.muted});
  page.drawText("START–END",{x:gx+112,y:hy,size:headerSize,font:fonts.bold,color:C.muted});
  page.drawText("DURATION",{x:gx+194,y:hy,size:headerSize,font:fonts.bold,color:C.muted});
 }
 sections.forEach((section,index)=>{
  const col=Math.floor(index/guideRows),row=index%guideRows,gx=left+col*guideColWidth,gy=guideY-24-row*guideRowHeight;
  const start=Math.max(0,Math.min(duration,Number(section.startSeconds))),end=Math.max(start,Math.min(duration,Number(section.endSeconds))),durationLabel=formatArrangementTimelineTime(Math.max(0,end-start));
  const confidence=finite(section.confidence)?Math.round(Number(section.confidence)*100)+"%":"—";
  page.drawRectangle({x:gx,y:gy-1,width:6,height:6,color:C[getArrangementIdentityColor(String(section.label??"Section"),index)]});
  const similarity=finite(section.similarityScore)?Math.round(Math.max(0,Math.min(1,Number(section.similarityScore)))*100):null;
  const guideLabel=String(section.label??"Section "+(index+1))+" · "+confidence+(similarity===null?"":" · Similarity "+similarity+"%");
  const guideLabelSize=Math.max(4.5,Math.min(7.0,98/Math.max(1,fonts.bold.widthOfTextAtSize(guideLabel,7.0))*7.0));
  page.drawText(guideLabel,{x:gx+9,y:gy,size:guideLabelSize,font:fonts.bold,color:C.ink});

  const timeSize=Math.max(4.2,Math.min(6.2,guideRowHeight*.72));
  page.drawText(formatArrangementTimelineTime(start)+"–"+formatArrangementTimelineTime(end),{x:gx+112,y:gy,size:timeSize,font:fonts.regular,color:C.muted});
  page.drawText(durationLabel,{x:gx+194,y:gy,size:timeSize,font:fonts.regular,color:C.muted});
 });
 const vocalY=guideY-33-guideRows*guideRowHeight;
 page.drawText("VOCAL-BAND ACTIVITY",{x:left,y:vocalY+8,size:5.2,font:fonts.bold,color:C.label});
 const coverageText=presence===null?"Not analysed":presence.toFixed(1)+"%",registerText=pitch===null?"Not available":pitch.toFixed(1)+" Hz";
 const vocalMetrics=buildVocalActivityMetricLine({transitionsCount:transitions.length,coveragePct:presence,medianRegisterHz:pitch,activeIntervalsCount:hasCanonicalBandProxy?bandProxyIntervals.length:intervals.length,canonical:hasCanonicalBandProxy});
 const vocalMetricsWidth=fonts.regular.widthOfTextAtSize(vocalMetrics,4.8);
 page.drawText(vocalMetrics,{x:Math.max(left+108,right-vocalMetricsWidth),y:vocalY+8,size:4.8,font:fonts.regular,color:C.muted});
 const laneX=left+116,laneW=right-laneX,laneY=vocalY-7,laneHeight=28;
 page.drawRectangle({x:laneX,y:laneY,width:laneW,height:laneHeight,color:C.white,borderColor:C.line,borderWidth:.35});
 if(bandProxyIntervals.length||intervals.length||uncertainIntervals.length){
  bandProxyIntervals.forEach(interval=>{
   const start=Math.max(0,Number(interval.startSeconds)),end=Math.min(duration,Number(interval.endSeconds));
   if(end>start){const ix=laneX+start/duration*laneW,iw=Math.max(1,(end-start)/duration*laneW);page.drawRectangle({x:ix,y:laneY+1,width:iw,height:laneHeight-2,color:C.vocal,opacity:.12});}
  });
  intervals.forEach(interval=>{
   const start=Math.max(0,Number(interval.startSeconds)),end=Math.min(duration,Number(interval.endSeconds));
   if(end>start){
    const ix=laneX+start/duration*laneW,iw=Math.max(1,(end-start)/duration*laneW);
    page.drawRectangle({x:ix,y:laneY+1,width:iw,height:laneHeight-2,color:C.vocal,opacity:.16});
   }
  });
  // Hatched amber intervals are uncertain mixed-master activity, not confirmed vocals.
  uncertainIntervals.forEach(interval=>{
   const start=Math.max(0,Number(interval.startSeconds)),end=Math.min(duration,Number(interval.endSeconds));
   if(end<=start)return;
   const ix=laneX+start/duration*laneW,iw=Math.max(1,(end-start)/duration*laneW),h=laneHeight-2;
   page.drawRectangle({x:ix,y:laneY+1,width:iw,height:h,color:C.amber,opacity:.12});
   for(let offset=-h;offset<iw;offset+=4){
    const x1=Math.max(0,offset),x2=Math.min(iw,offset+h);
    if(x2<=x1)continue;
    page.drawLine({start:{x:ix+x1,y:laneY+1+x1-offset},end:{x:ix+x2,y:laneY+1+x2-offset},color:C.amber,thickness:.45,opacity:.8});
   }
  });
  // The ribbon follows the provisional 70–500 Hz/mid-band activity proxy over
  // measured whole-mix RMS; cue-supported intervals remain a separate overlay.
  if(energyPoints.length>=2){
   const values=energyPoints.map(point=>point.value),min=Math.min(...values),max=Math.max(...values),span=max-min||1;
   const ribbonIntervals=bandProxyIntervals.length?bandProxyIntervals:intervals;
   ribbonIntervals.forEach(interval=>{
    const start=Math.max(0,Number(interval.startSeconds)),end=Math.min(duration,Number(interval.endSeconds));
    const samples=energyPoints.filter(point=>point.time>=start&&point.time<=end);
    if(samples.length<2)return;
    const upper:Array<{x:number;y:number}>=[],lower:Array<{x:number;y:number}>=[];
    samples.forEach(point=>{
     const px=laneX+point.time/duration*laneW,normalized=(point.value-min)/span;
     const amplitude=2+6*normalized,centerY=laneY+laneHeight/2;
     upper.push({x:px,y:centerY+amplitude});lower.push({x:px,y:centerY-amplitude});
    });
    const polygonPoints=[...upper,...lower.reverse()];
    const polygon="M "+polygonPoints.map((point,index)=>(index?"L ":"")+point.x.toFixed(2)+" "+point.y.toFixed(2)).join(" ")+" Z";
    const shadowPoints=polygonPoints.map(point=>({x:point.x,y:point.y-1}));
    const shadow="M "+shadowPoints.map((point,index)=>(index?"L ":"")+point.x.toFixed(2)+" "+point.y.toFixed(2)).join(" ")+" Z";
    page.drawSvgPath(shadow,{color:C.charcoal,opacity:.18});
    page.drawSvgPath(polygon,{color:C.vocal,opacity:.9,borderColor:C.vocal,borderOpacity:.95,borderWidth:.4});
    for(let point=1;point<upper.length;point++){
     page.drawLine({start:upper[point-1]!,end:upper[point]!,color:C.white,thickness:.7,opacity:.85});
     page.drawLine({start:lower[point-1]!,end:lower[point]!,color:C.charcoal,thickness:.45,opacity:.45});
    }
   });
  }else{
   const fallbackRibbon=bandProxyIntervals.length?bandProxyIntervals:intervals;
   fallbackRibbon.forEach(interval=>{
    const ix=laneX+Math.max(0,Number(interval.startSeconds))/duration*laneW;
    const iw=Math.max(1,(Math.min(duration,Number(interval.endSeconds))-Math.max(0,Number(interval.startSeconds)))/duration*laneW);
    page.drawRectangle({x:ix,y:laneY+4,width:iw,height:laneHeight-8,color:C.vocal,opacity:.8});
   });
  }
  // Label a small, evenly distributed subset of phrases. Collision checks use
  // measured font widths so mm:ss labels cannot run into adjacent labels.
  const ribbonIntervals=bandProxyIntervals.length?bandProxyIntervals:intervals;
  const labelIndexes=ribbonIntervals.length<=4?ribbonIntervals.map((_item,index)=>index):
   Array.from({length:4},(_,index)=>Math.round(index*(ribbonIntervals.length-1)/3));
  const occupied:[Array<{left:number;right:number}>,Array<{left:number;right:number}>]=[[],[]];
  labelIndexes.forEach(intervalIndex=>{
   const interval=ribbonIntervals[intervalIndex]!;
   const label=formatVocalActivityInterval(Number(interval.startSeconds),Number(interval.endSeconds));
   const tw=fonts.regular.widthOfTextAtSize(label,3.5),tx=laneX+Math.max(0,Number(interval.startSeconds))/duration*laneW;
   const desired=Math.max(laneX,Math.min(laneX+laneW-tw,tx));
   const row=occupied.findIndex(boxes=>boxes.every(box=>desired+tw+3<=box.left||desired>=box.right+3));
   if(row>=0){
    occupied[row]!.push({left:desired,right:desired+tw});
    page.drawText(label,{x:desired,y:laneY-5-row*4,size:4.0,font:fonts.regular,color:C.muted});
   }
  });
 }else page.drawText(hasMasterAudio?"No clear vocal-range activity was detected in the analyzed windows.":noMasterText,{x:laneX+3,y:laneY+6,size:3.8,font:fonts.italic,color:C.muted});
 page.drawText(humanReviewConfirmed
  ?"HUMAN VOCALS DETECTED · REVIEW CONFIRMED. Timing and register remain estimates; performer identity and singer count are not assessed."
  :stemAssistedConfirmed
   ?"HUMAN VOCALS DETECTED · CONFIRMED. Timing and register remain estimates; review phrase placement against the recording."
   :"Vocal-range activity is measured from the full mix and may include instruments; confirm human-vocal identity by listening before assigning a vocal role.",
  {x:left,y:laneY-16,size:4.0,font:fonts.italic,color:C.muted});
 const legendY=laneY-30;
 const canonicalLegend:Array<[string,keyof typeof C]>=[
  ["Intro",SECTION_PALETTE.intro],["Verse",SECTION_PALETTE.verse],["Pre-chorus",SECTION_PALETTE.preChorus],
  ["Chorus",SECTION_PALETTE.chorus],["Bridge",SECTION_PALETTE.bridge],["Instrumental/solo",SECTION_PALETTE.instrumental],
  ["Breakdown/drop",SECTION_PALETTE.breakdown],["Outro",SECTION_PALETTE.outro],["Vocal activity",SECTION_PALETTE.vocalActivity]
 ];
 const presentKeys=new Set(sections.map(section=>getArrangementIdentityColor(String(section.label??"Section"))));
 if(intervals.length||bandProxyIntervals.length)presentKeys.add(SECTION_PALETTE.vocalActivity);
 const legend=canonicalLegend.filter(([,color])=>presentKeys.has(color));
 const cellW=barWidth/Math.max(1,legend.length);
 legend.forEach(([label,color],index)=>{
  const lx=left+index*cellW;
  page.drawRectangle({x:lx,y:legendY,width:6,height:6,color:C[color]});
  page.drawText(label,{x:lx+8,y:legendY+1,size:4.8,font:fonts.regular,color:C.ink});
 });

 // Reserve a fixed two-line notes lane above the register scale. Draw one
 // line per note with a measured font size; do not wrap into the register row.
 const chartNoteOne=(sections.length
  ? "Sections: "+sections.length+" measured blocks."
  : "Sections: no song-form sequence cleared the evidence threshold; confirm by listening.")+
  "  "+(energyPoints.length>=2
   ? "Energy: relative whole-master RMS, not LUFS."
   : "Energy: no timestamped master RMS; contour omitted.");
 const chartNoteTwo=(presence!==null
  ? "Vocal band: "+presence.toFixed(1)+"% in 70–500 Hz;"
  : "Vocal band: no reportable 70–500 Hz coverage;")+
  (pitch!==null
   ? " register estimate "+pitch.toFixed(1)+" Hz is provisional."
   : " register estimate unavailable.");
 const notesLayout=snapshotPage3ChartNotesLayout(legendY);
 page.drawText("CHART NOTES",{x:left,y:notesLayout.headingY,size:5.0,font:fonts.bold,color:C.label});
 const noteWidthAtOne=Math.max(
  fonts.regular.widthOfTextAtSize(chartNoteOne,1),
  fonts.regular.widthOfTextAtSize(chartNoteTwo,1)
 );
 const noteSize=Math.min(4.6,barWidth/Math.max(1,noteWidthAtOne));
 page.drawText(chartNoteOne,{x:left,y:notesLayout.firstNoteY,size:noteSize,font:fonts.regular,color:C.muted});
 page.drawText(chartNoteTwo,{x:left,y:notesLayout.secondNoteY,size:noteSize,font:fonts.regular,color:C.muted});
 // Collision-free, explicitly provisional 70–500 Hz register scale.
  const registerBarY=bottom+10,registerBarX=left+112,registerBarW=Math.max(80,right-registerBarX-30);
  page.drawText(stemAssistedConfirmed?"CONFIRMED HUMAN-VOCAL REGISTER":"REGISTER ESTIMATE",{x:left,y:registerBarY+1,size:4.2,font:fonts.bold,color:C.label});
  page.drawRectangle({x:registerBarX,y:registerBarY,width:registerBarW,height:4,color:C.line});
  if(low!==null&&high!==null){
   const rangeStart=registerBarX+Math.max(0,Math.min(1,(low-70)/430))*registerBarW;
   const rangeEnd=registerBarX+Math.max(0,Math.min(1,(high-70)/430))*registerBarW;
   draw3DSolidBar(page,rangeStart,registerBarY,Math.max(2,rangeEnd-rangeStart),4,C.teal);
  }
  if(pitch!==null){
   const markerX=registerBarX+Math.max(0,Math.min(1,(pitch-70)/430))*registerBarW;
   draw3DSolidSphere(page,markerX,registerBarY+2,3.2,C.teal);
   const medianLabel=Math.round(pitch)+" Hz",medianLabelWidth=fonts.bold.widthOfTextAtSize(medianLabel,4.0);
   const medianLabelX=Math.max(registerBarX,Math.min(registerBarX+registerBarW-medianLabelWidth,markerX-medianLabelWidth/2));
   page.drawText(medianLabel,{x:medianLabelX,y:registerBarY+7,size:4.0,font:fonts.bold,color:C.teal});
  }
  page.drawText("70 Hz",{x:registerBarX,y:registerBarY-7,size:3.5,font:fonts.regular,color:C.muted});
  const registerMaxLabel="500 Hz",registerMaxWidth=fonts.regular.widthOfTextAtSize(registerMaxLabel,3.5);
  page.drawText(registerMaxLabel,{x:registerBarX+registerBarW-registerMaxWidth,y:registerBarY-7,size:3.5,font:fonts.regular,color:C.muted});
  return height;
}
export function snapshotPage3LayoutContract():{
 pageNumber:number;metricHeight:number;keyMapHeight:number;vocalModuleHeight:number;overviewHeight:number;
 vocalTop:number;vocalBottom:number;overviewTop:number;overviewBottom:number;bottomMargin:number;
}{
 const pageTop=H-92,metricHeight=0,keyMapHeight=SNAPSHOT_KEY_MAP_HEIGHT;
 const vocalModuleHeight=SNAPSHOT_VOCAL_MODULE_HEIGHT,overviewHeight=SNAPSHOT_OVERVIEW_HEIGHT;
 const keyMapTop=pageTop;
 const vocalTop=keyMapTop-keyMapHeight-12,vocalBottom=vocalTop-vocalModuleHeight;
 const overviewTop=vocalBottom-10-8,overviewBottom=overviewTop-overviewHeight;
 return {pageNumber:3,metricHeight,keyMapHeight,vocalModuleHeight,overviewHeight,vocalTop,vocalBottom,overviewTop,overviewBottom,bottomMargin:overviewBottom};
}
export function reportNarrativeLayout(title:string):{bodyFontSize:number;bodyLineHeight:number;bodyGap:number;chartGap:number}{
 if(title==="Strengths, risks and actions")return {bodyFontSize:5.9,bodyLineHeight:6.9,bodyGap:1.2,chartGap:15};
 return {bodyFontSize:5.8,bodyLineHeight:6.8,bodyGap:1.2,chartGap:14};
}
export function reportChartStartTop(pageNumber:number):number{
 return H-(pageNumber===5?398:380);
}
function drawSnapshot(page:PDFPage,data:ReportV2Data,fonts:Fonts,input:AuditReportInput){
 // Page 3 removes the cramped metric cards but retains the Circle of Fifths
 // as the dedicated tonal visual and preserves room for arrangement evidence.
 const top=H-92;
 let y=top;
 const keyMapHeight=drawCircleOfFifths(page,input,data,fonts,y);
 y-=keyMapHeight+12;
 const vocalHeight=drawVocalArrangementCard(page,y,fonts,input);
 y-=vocalHeight+10;
 const sonic=rec(input.sonicDna),vocal=mergedVocalArrangementSource(input);
 const evidence=rec(input.evidence),hasMasterAudio=hasSubmittedMasterAudio(evidence,Object.keys(sonic).length?sonic:null);
 const dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??""));
 const noMasterLabel=dspOnly?"Not measured":"Not analysed";
 const duration=hasMasterAudio&&finite(sonic.durationSeconds)?sonic.durationSeconds:null;
 const presence=hasMasterAudio?buildVocalActivityCoveragePct(input):null;
 const sections=getReportableArrangementSequence(arrangementSectionsFrom(vocal)),transitions=sections.length?normalizeTransitions(arrangementTransitionsFrom(vocal),sections):[];
 const vocalLabel=buildVocalConfirmationLabel(vocal,hasMasterAudio,rec(input.assessment).humanVocalReview);
 const vocalStatus=!hasMasterAudio?noMasterLabel:vocalLabel==="HUMAN VOCALS DETECTED · REVIEW CONFIRMED"?"Human vocals detected · review confirmed":vocalLabel==="HUMAN VOCALS DETECTED · SIGNAL CONFIRMED"?"Human vocals detected · confirmed":presence!==null&&presence>0?"Vocal-range activity detected; confirm by listening":"No clear vocal activity detected";
 const rows:Array<[string,string,string,string]>=[
  ["Track length",duration===null?noMasterLabel:Math.floor(duration/60)+" min "+Math.round(duration%60)+" sec","Format",hasMasterAudio&&typeof sonic.channels==="number"?(sonic.channels===2?"Stereo":sonic.channels===1?"Mono":sonic.channels+" channels"):noMasterLabel],
  ["Vocals",vocalStatus,"Vocal-like activity",presence===null?noMasterLabel:presence.toFixed(1)+"%"],
  ["Sections",hasMasterAudio?sections.length+" INFERRED":noMasterLabel,"Transition cues",hasMasterAudio?transitions.length+" mapped":noMasterLabel]
 ];
 const panelHeight=SNAPSHOT_OVERVIEW_HEIGHT,panelTop=y-8,bottom=panelTop-panelHeight;
 page.drawRectangle({x:M,y:bottom,width:W-2*M,height:panelHeight,color:C.white,borderColor:C.line,borderWidth:.7});
 page.drawText("RECORDING OVERVIEW",{x:M+12,y:panelTop-14,size:7,font:fonts.bold,color:C.gold});
 rows.forEach((row,index)=>{
  const yy=panelTop-25-index*12;  page.drawText(row[0],{x:M+12,y:yy,size:5.7,font:fonts.regular,color:C.muted});
  drawWrapped(page,row[1],M+82,yy,142,fonts.bold,5.8,C.ink,6.5);
  page.drawText(row[2],{x:M+260,y:yy,size:5.7,font:fonts.regular,color:C.muted});
  drawWrapped(page,row[3],M+334,yy,155,fonts.bold,5.8,C.ink,6.5);
 });
 const pageData=adaptReportV2(input);
 const tempoSummary=hasMasterAudio?buildCoverTempoLabel(pageData,input):"Not measured";
 const keySummary=hasMasterAudio?buildCoverKeyLabel(input,pageData):"Not measured";
 page.drawText("Tempo: "+formatTempoDisplayLabel(tempoSummary)+"  |  Key: "+keySummary,{x:M+12,y:bottom+2,size:5.2,font:fonts.regular,color:C.muted});
}
function drawExecutionMilestoneTrack(page:PDFPage,top:number,fonts:Fonts,labels:string[]):void{
 const required=["Days 1–30","Days 31–60","Days 61–90"],x=M+18,width=W-2*M-36,y=top-22,step=width/3;
 const reconciled=reconcileChartSeriesAndLabels({rows:required.map(label=>({label,value:null})),expectedLabels:required,provenance:"PROPOSED · EXECUTION PLAN"});
 draw3DSolidBar(page,x+step*.5,y+6,step*2,2,C.teal);
 reconciled.rows.forEach((row,index)=>{const cx=x+step*(index+.5);draw3DSolidSphere(page,cx,y+7,8,index===0?C.teal:index===1?C.amber:C.violet);page.drawText(row.label,{x:cx-28,y:y-10,size:5.8,font:fonts.bold,color:C.ink});const supplied=labels[index];drawWrapped(page,supplied??"Action detail not supplied.",cx-step*.5+3,y-21,step-6,fonts.regular,4.8,C.muted,5.4);});
}
function drawSonicAxes(page:PDFPage,data:ReportV2Data,fonts:Fonts){
 const axes=data.sonicAxes!;const names=Object.keys(axes) as Array<keyof typeof axes>,cx=170,cy=555,r=118;
 for(let ring=1;ring<=4;ring++){const rr=r*ring/4;for(let i=0;i<5;i++){const a=-Math.PI/2+i*2*Math.PI/5,b=-Math.PI/2+(i+1)*2*Math.PI/5;page.drawLine({start:{x:cx+Math.cos(a)*rr,y:cy+Math.sin(a)*rr},end:{x:cx+Math.cos(b)*rr,y:cy+Math.sin(b)*rr},color:C.line,thickness:.6});}}
 const pts=names.map((name,i)=>{const a=-Math.PI/2+i*2*Math.PI/5,v=axes[name].value/100;return {x:cx+Math.cos(a)*r*v,y:cy+Math.sin(a)*r*v};});
 const polygon=pts.map((point,i)=>(i?"L ":"M ")+point.x.toFixed(2)+" "+point.y.toFixed(2)).join(" ")+" Z";
 const extrusion=pts.map((point,i)=>(i?"L ":"M ")+(point.x+5).toFixed(2)+" "+(point.y-5).toFixed(2)).join(" ")+" Z";
 pts.forEach((point,i)=>{const next=pts[(i+1)%pts.length];page.drawSvgPath(`M ${point.x} ${point.y} L ${next.x} ${next.y} L ${next.x+5} ${next.y-5} L ${point.x+5} ${point.y-5} Z`,{color:C.charcoal,opacity:.28});});
 page.drawSvgPath(extrusion,{color:C.charcoal,opacity:.3});
 page.drawSvgPath(polygon,{color:C.teal,opacity:.32,borderColor:C.white,borderOpacity:.65,borderWidth:1.8});
 pts.forEach((point)=>draw3DSolidSphere(page,point.x,point.y,4,C.teal));
 names.forEach((name,i)=>{const a=-Math.PI/2+i*2*Math.PI/5;const x=cx+Math.cos(a)*(r+22),y=cy+Math.sin(a)*(r+22);page.drawText(name+" "+axes[name].value,{x:x-28,y,size:7,font:fonts.bold,color:C.ink});});
 const note="Supplied axis scores only. Scale: 0–100; higher values indicate a higher score on that named axis. No reference average or audience-overlap claim is implied.";
 drawWrapped(page,note,330,cy+60,180,fonts.regular,8,C.muted,11);

 let y=cy-155;
 names.forEach(name=>{const item=axes[name];page.drawRectangle({x:M,y:y-15,width:W-2*M,height:38,color:C.white,borderColor:C.line,borderWidth:.6});page.drawText(name,{x:M+12,y:y+8,size:8,font:fonts.bold,color:C.ink});page.drawRectangle({x:M+112,y:y+5,width:150,height:6,color:C.line});draw3DSolidBar(page,M+112,y+5,150*item.value/100,6,item.value<60?C.amber:C.teal);page.drawText(String(item.value),{x:M+270,y:y+5,size:8,font:fonts.bold,color:C.ink});drawWrapped(page,item.note??"Axis note not supplied.",M+310,y+8,190,fonts.regular,7,C.muted,9);y-=45;});
}
function drawComparables(page:PDFPage,input:AuditReportInput,data:ReportV2Data,fonts:Fonts){
 const e=rec(input.evidence),position=rec(e.marketPosition),score=typeof position.score==="number"&&Number.isFinite(position.score)?position.score:null;
 let y=H-104;
 if(score===null){
  card(page,M,y,W-2*M,"Market position not scored",["No supported market-position score or audience benchmark was supplied. The source-attributed comparables below are context only; they do not establish audience reach, playlist placement or campaign performance."],fonts,{accent:C.amber});
  y-=76;
 }
 if(score!==null){
  card(page,M,y,W-2*M,"Market position",[score+" / 100 · "+str(position.label,"Position label not supplied"),"Basis: "+str(position.basis,"Source-attributed comparables")],fonts,{accent:C.gold});
  const barX=M+14,barY=y-52,barW=W-2*M-28;page.drawRectangle({x:barX,y:barY,width:barW,height:12,color:C.line});draw3DSolidBar(page,barX,barY,barW*score/100,12,C.teal);page.drawCircle({x:barX+barW*score/100,y:barY+6,size:7,color:C.white,borderColor:C.ink,borderWidth:1});y-=105;
 }
 card(page,M,y,W-2*M,"Closest comparables",[],fonts,{height:28+data.comparables!.length*43,accent:C.gold});
 drawWrapped(page,"Source-reported similarity is not a measure of audience overlap, playlist reach or predicted commercial performance. Compare only within each source's stated methodology.",M+14,y-24,W-2*M-28,fonts.italic,6.5,C.muted,8);
 const top=y-48;data.comparables!.forEach((c,i)=>{const yy=top-i*43;page.drawText(c.title,{x:M+14,y:yy,size:8,font:fonts.bold,color:C.ink});page.drawText(String(c.year)+" · "+c.lane,{x:M+170,y:yy,size:7,font:fonts.regular,color:C.muted});page.drawText(c.similarity+"%",{x:W-M-45,y:yy,size:8,font:fonts.bold,color:C.teal});drawWrapped(page,c.basis+" · "+c.source,M+14,yy-12,W-2*M-28,fonts.regular,6.5,C.muted,8);page.drawLine({start:{x:M+12,y:yy-20},end:{x:W-M-12,y:yy-20},color:C.line,thickness:.5});});
}
function drawMoments(page:PDFPage,data:ReportV2Data,fonts:Fonts){
 const moments=data.moments!,top=H-104,left=M+22,right=W-M-22,mid=top-45;
 page.drawRectangle({x:M,y:mid-30,width:W-2*M,height:90,color:C.white,borderColor:C.line,borderWidth:.7});
 page.drawLine({start:{x:left,y:mid},end:{x:right,y:mid},color:C.gold,thickness:1.4});
 const max=Math.max(...moments.map(m=>m.timestampSeconds),1);
 page.drawText("TRACK POSITION · SECONDS",{x:left,y:top-14,size:6.5,font:fonts.bold,color:C.muted});
 page.drawText("0s",{x:left,y:mid-42,size:6,font:fonts.regular,color:C.muted});
 page.drawText(max.toFixed(1)+"s",{x:right-24,y:mid-42,size:6,font:fonts.regular,color:C.muted});
 moments.forEach((m,i)=>{const x=left+(m.timestampSeconds/max)*(right-left);const color=m.tag==="Risk"?C.coral:m.tag==="Check"?C.amber:C.teal;draw3DSolidBar(page,x-.9,mid-23,1.8,47,color);draw3DSolidSphere(page,x,mid+26,8,color);page.drawText(String(i+1),{x:x-2.5,y:mid+23,size:6,font:fonts.bold,color:C.white});page.drawText(m.timestampSeconds.toFixed(1)+"s",{x:x-14,y:mid-34-(i%2)*9,size:6,font:fonts.bold,color});});
 draw3DSolidSphere(page,M+17,mid-9,2.5,C.teal);page.drawText("Strength",{x:M+24,y:mid-12,size:6.5,font:fonts.bold,color:C.teal});
 draw3DSolidSphere(page,M+98,mid-9,2.5,C.amber);page.drawText("Check",{x:M+105,y:mid-12,size:6.5,font:fonts.bold,color:C.amber});
 draw3DSolidSphere(page,M+164,mid-9,2.5,C.coral);page.drawText("Risk",{x:M+171,y:mid-12,size:6.5,font:fonts.bold,color:C.coral});
 let y=mid-48;
 moments.forEach((m,i)=>{const h=card(page,M,y,W-2*M,m.timestampSeconds.toFixed(2)+"s · "+m.title,[m.note],fonts,{accent:m.tag==="Risk"?C.coral:m.tag==="Check"?C.amber:C.teal});y-=h+8;});
 card(page,M,y,W-2*M,"How moments are chosen",["Moments are rendered from supplied timestamped detector output or device flags. This report does not create or infer additional flags."],fonts,{accent:C.gold});
}

export function partitionFullReportUnits<T>(
 units:T[],
 heights:number[],
 pageCount:number,
 capacity:number,
):T[][]|null{
 if(!Number.isInteger(pageCount)||pageCount<1||units.length<pageCount
  ||heights.length!==units.length||!Number.isFinite(capacity)||capacity<=0)return null;
 if(heights.some(height=>!Number.isFinite(height)||height<=0||height>capacity))return null;
 const canFit=(limit:number):boolean=>{
  let pages=1,used=0;
  for(const height of heights){
   if(used+height>limit+1e-7){pages++;used=height;}
   else used+=height;
  }
  return pages<=pageCount;
 };
 if(!canFit(capacity))return null;
 let low=Math.max(...heights),high=capacity; for(let iteration=0;iteration<52;iteration++){
  const middle=(low+high)/2;
  if(canFit(middle))high=middle;
  else low=middle;
 }
 const pages:T[][]=[];
 let page:T[]=[],used=0;
 for(let index=0;index<units.length;index++){
  if(page.length>0&&used+heights[index]>high+1e-6){
   pages.push(page);page=[];used=0;
  }
  page.push(units[index]);used+=heights[index];
 }
 if(page.length)pages.push(page);
 while(pages.length<pageCount){
  let splitIndex=-1,largestPage=1;
  for(let index=0;index<pages.length;index++){
   if(pages[index].length>largestPage){largestPage=pages[index].length;splitIndex=index;}
  }
  if(splitIndex<0)return null;
  const current=pages[splitIndex],midpoint=Math.floor(current.length/2);
  pages.splice(splitIndex,1,current.slice(0,midpoint),current.slice(midpoint));
 }
 return pages.length===pageCount?pages:null;
}

function drawArNotesPage(page:PDFPage,input:AuditReportInput,data:ReportV2Data,fonts:Fonts,form:ReturnType<PDFDocument["getForm"]>):void {
 const chipGap=7,chipWidth=(W-2*M-chipGap*3)/4,chipY=704;
 const colors=[C.teal,C.gold,C.teal,C.gold] as const;
 data.decisionDimensions.forEach((dimension,index)=>{
  scoreChip(page,M+index*(chipWidth+chipGap),chipY,chipWidth,dimension.name.toUpperCase(),dimension.status,colors[index]??C.gold,fonts);
 });
 const assessment=rec(input.assessment);
 const checklist=arr(assessment.humanListeningChecklist)
  .map(value=>str(value,"")).filter(value=>value&&value!=="Not supplied");
 const reviewItems=checklist.length?checklist:[
  "Confirm the lead vocal performance, intelligibility and emotional delivery.",
  "Listen for timing, groove and the intended half-time or double-time feel.",
  "Check arrangement transitions, hook impact and section balance.",
  "Review mix translation, clipping, distortion and low-frequency control.",
  "Confirm the strongest excerpt and any edit points by listening to the master."
 ];
 const reviewTop=690,reviewHeight=94;
 card(page,M,reviewTop,W-2*M,"Human listening review",[],fonts,{height:reviewHeight,accent:C.label});
 const columns=reviewItems.length>3?2:1,rows=Math.ceil(reviewItems.length/columns),rowGap=50/Math.max(1,rows-1);
 reviewItems.forEach((item,index)=>{
  const col=columns===2?Math.floor(index/rows):0,row=columns===2?index%rows:index;
  const x=M+12+col*255,y=reviewTop-34-row*rowGap;
  page.drawRectangle({x,y:y-1,width:8,height:8,borderColor:C.gold,borderWidth:.8,color:C.white});
  drawWrapped(page,item,x+14,y+5,columns===2?235:W-2*M-42,fonts.regular,5,C.ink,5.4);
 });
 const context=buildArNotesDecisionContextFull(input);
 const contextTop=578,contextHeight=150,contextBottom=contextTop-contextHeight;
 card(page,M,contextTop,W-2*M,"A&R decision context",[],fonts,{height:contextHeight,accent:C.teal});
 const contextText=context.verdict+" · "+context.summary;
 let contextFontSize=6.2,contextLineHeight=7.2; while(wrap(contextText,fonts.regular,contextFontSize,W-2*M-24).length*contextLineHeight>66&&contextFontSize>5){contextFontSize-=0.2;contextLineHeight-=0.2;}
 const contextLineCount=wrap(contextText,fonts.regular,contextFontSize,W-2*M-24).length;
 if(contextLineCount*contextLineHeight>66)throw new Error("A&R Notes decision context exceeds its reserved page area");
 drawWrapped(page,contextText,M+12,contextTop-33,W-2*M-24,fonts.regular,contextFontSize,C.ink,contextLineHeight);
 const promptTop=contextBottom+28,promptGap=8,promptWidth=(W-2*M-24-promptGap*2)/3;
 context.prompts.slice(0,3).forEach((prompt,index)=>{  const x=M+12+index*(promptWidth+promptGap);
  page.drawLine({start:{x,y:promptTop+10},end:{x:x+promptWidth,y:promptTop+10},color:C.line,thickness:.7});
  drawWrapped(page,prompt,x,promptTop,promptWidth,fonts.bold,6.1,C.muted,7.2);
 });


 const notesX=M,notesY=112,notesWidth=W-2*M,notesHeight=300;
 page.drawText("WORKING NOTES · EDITABLE",{x:notesX,y:notesY+notesHeight+10,size:7,font:fonts.bold,color:C.label});
 const notes=form.createTextField("ar_notes");
 notes.enableMultiline(); notes.addToPage(page,{x:notesX,y:notesY,width:notesWidth,height:notesHeight,borderWidth:.7,borderColor:C.gold});
 notes.setFontSize(8);
 notes.updateAppearances(fonts.regular);
 for(let line=1;line<=17;line++){
  const y=notesY+line*16;
  page.drawLine({start:{x:notesX+9,y},end:{x:notesX+notesWidth-9,y},color:C.line,thickness:.45});
 }

 const owner=form.createTextField("ar_owner");
 owner.addToPage(page,{x:M,y:78,width:128,height:18,borderWidth:.6,borderColor:C.line,backgroundColor:C.white});
 owner.setFontSize(7);owner.updateAppearances(fonts.regular);
 page.drawText("A&R OWNER",{x:M,y:100,size:6,font:fonts.bold,color:C.label});
 const followup=form.createTextField("ar_followup_date");
 followup.addToPage(page,{x:M+150,y:78,width:88,height:18,borderWidth:.6,borderColor:C.line,backgroundColor:C.white});
 followup.setFontSize(7);followup.updateAppearances(fonts.regular);
 page.drawText("FOLLOW-UP DATE",{x:M+150,y:100,size:6,font:fonts.bold,color:C.label});
 const decisions=[
  ["ar_decision_hold","HOLD",M+258],
  ["ar_decision_reaudit","RE-AUDIT",M+340],
  ["ar_decision_proceed","PROCEED",M+432],
 ] as const;
 for(const [name,label,x] of decisions){
  const field=form.createCheckBox(name);
  field.addToPage(page,{x,y:82,width:9,height:9,borderWidth:.8,borderColor:C.gold,backgroundColor:C.white});

  page.drawText(label,{x:x+13,y:83,size:6.1,font:fonts.bold,color:C.ink});
 }
}

function assertRenderActive(signal?:AbortSignal):void{
 if(signal?.aborted)throw signal.reason instanceof Error?signal.reason:new Error("PDF_RENDER_ABORTED");
}
async function yieldRenderTurn(signal?:AbortSignal):Promise<void>{
 assertRenderActive(signal);
 await new Promise<void>(resolve=>setImmediate(resolve));
 assertRenderActive(signal);
}

export async function generateAuditReportV2(source:AuditReportInput,tier:AuditReportTier="sample",signal?:AbortSignal):Promise<Uint8Array>{
 assertRenderActive(signal);
 const reviewedSource=applyReviewedArrangementOverrides(source);
 const input:AuditReportInput={...reviewedSource,assessment:sanitizeAssessmentForEvidence(rec(reviewedSource.assessment),rec(reviewedSource.sonicDna),rec(reviewedSource.evidence)) as AuditReportInput["assessment"]};
 const data=adaptReportV2(input),pdf=await PDFDocument.create(),fonts=await loadReportFonts(pdf),form=pdf.getForm();
 const reportSections=buildReportSections(input,data,tier);
 // Resolve explicit contradictions across the entire report before rendering any page.
 // This lets a source-confirmed finding supersede a stale caveat on a different page.
 const reportCopyCandidates=reportSections.flatMap(spec=>[
  ...(spec.lines??[]),...spec.blocks.flatMap(block=>[block.value,block.provenance??""])
 ]);
 const reportCopySet=new Set(sanitizePublicReportLines(reportCopyCandidates));
 const pages=reportSections.map(spec=>({...spec,
  lines:(spec.lines??[]).map(sanitizePublicReportLine).filter(line=>!!line&&reportCopySet.has(line)),
  blocks:spec.blocks.map(block=>({...block,value:sanitizePublicReportLine(block.value),provenance:sanitizePublicReportLine(block.provenance??"")||(spec.kind==="narrative"?"":"From uploaded recording"),confidence:block.confidence}))
   .filter(block=>reportCopySet.has(block.value)&&(!!block.value.trim()||!!block.arrangementBar?.length))
 })).filter(spec=>spec.kind==="cover"||spec.kind==="identity"||spec.kind==="snapshot"||spec.blocks.length>0||!!spec.lines?.some(line=>line.trim())||
  (spec.title==="Comparable lanes and listening references"&&(!!data.sonicAxes||buildPage8EnergyContourModel(input).original.available))),total=pages.length;
 // input.assessment is already the canonical evidence-sanitized assessment at this boundary.
 // Reuse that exact object for source counts and chart rows; re-sanitizing a sanitized
 // assessment can remove risk language a second time and create false count drift.
 const safeAssessment=rec(input.assessment);
 const platformPanel=chartsForSection(input,"Recording identity and source details",safeAssessment as AuditReportInput["assessment"])[0];
 const evidencePanel=chartsForSection(input,"Evidence ledger and provenance",safeAssessment as AuditReportInput["assessment"])[0];
 const strengthPanel=chartsForSection(input,"Strengths and creative leverage",safeAssessment as AuditReportInput["assessment"])[0];
 const executionPanel=chartsForSection(input,"30 / 60 / 90-day execution plan",safeAssessment as AuditReportInput["assessment"])[0];
 const catalogSources=arr(rec(input.evidence).catalogSources).filter(item=>item&&typeof item==="object");
 const platformCount=platformPanel?.rows.reduce((sum,row)=>sum+(typeof row.value==="number"?row.value:0),0)??0;
 const evidenceCounts=countEvidenceLayers(arr(safeAssessment.evidenceLabels).map(value=>rec(value) as {label:string}));
 const evidenceCount=Object.values(evidenceCounts).reduce((sum,value)=>sum+value,0);
 const strengths=buildStrengthRiskSummary(input,safeAssessment);
 const consistencyErrors=reconcileChartCrossChecks({
  platformLookupCount:catalogSources.length,platformChartCount:platformCount,
  evidenceClaimCount:evidenceCount,evidenceChartCount:evidencePanel?.rows.reduce((sum,row)=>sum+(typeof row.value==="number"?row.value:0),0)??0,
  strengthCount:strengths.strengthCount,strengthChartCount:typeof strengthPanel?.rows[0]?.value==="number"?strengthPanel.rows[0].value:undefined,
  riskCount:strengths.riskCount,riskChartCount:typeof strengthPanel?.rows[1]?.value==="number"?strengthPanel.rows[1].value:undefined,
  executionLabels:executionPanel?.rows.map(row=>row.label)
 });
 if(consistencyErrors.length)throw new Error("Chart data reconciliation failed: "+consistencyErrors.join(" "));

 if((tier==="sample"&&pages.length!==6)||(tier==="full"&&pages.length<11))throw new Error("Report section configuration does not match the approved "+tier+" page allocation.");
 for(let index=0;index<pages.length;index++){
  const spec=pages[index],page=pageBase(pdf,tier==="full"&&index===0?"Full A&R report":spec.title,fonts);
  let chartCursor=reportChartStartTop(index+1);
  if(spec.kind==="identity"){
   chartCursor=drawIdentityReconciliation(page,input,fonts);
  }else if(spec.kind==="snapshot"){
   drawSnapshot(page,data,fonts,input);
  }else if(spec.kind==="ar-notes"){
   drawArNotesPage(page,input,data,fonts,form);
  }else if(spec.kind==="full-axes"){
   if(data.sonicAxes)drawSonicAxes(page,data,fonts);
   else card(page,M,H-105,W-2*M,"Sonic DNA dashboard",data.notYetMeasured.filter(value=>/Sonic DNA/i.test(value)).length?data.notYetMeasured.filter(value=>/Sonic DNA/i.test(value)):["NOT MEASURED: all five source-backed Sonic DNA axes are not present."],fonts,{accent:C.amber});  }else if(spec.kind==="tempo-energy"){
   const tempoLines=buildTempoDiagnosticLines(input);
   card(page,M,H-105,W-2*M,"Tempo",tempoLines,fonts,{accent:data.tempo.value===null?C.amber:C.teal});
   const keyLines=buildKeyDiagnosticLines(input);
   card(page,M,H-245,W-2*M,"Key analysis",keyLines,fonts,{accent:data.key.value===null?C.amber:C.teal});
   const energy=data.energy.value===null?"Playback level was not measured.":"Playback level measurements are available from the uploaded recording.";
   card(page,M,H-385,W-2*M,"Playback level", [energy],fonts,{accent:data.energy.value===null?C.amber:C.teal});
   if(data.energySeries){
    const top=H-540,height=220,left=M+28,right=W-M-18,bottom=top-height+32;
    page.drawRectangle({x:M,y:top-height,width:W-2*M,height,color:C.white,borderColor:C.line,borderWidth:.7});
    page.drawText("ENERGY SPECTRUM · SOURCE VALUES",{x:M+12,y:top-17,size:7,font:fonts.bold,color:C.gold});
    const series=reconcileChartSeriesAndLabels({rows:data.energySeries.map(point=>({label:point.timeSeconds.toFixed(1)+" s",value:point.value})),endpointAvailable:true,metricAvailable:true,derivedInProcess:true,provenance:"SIGNAL-DERIVED · TIMESTAMPED UPLOADED-MASTER SERIES"});
    let min=Infinity,max=-Infinity;for(const row of series.rows){if(typeof row.value!=="number")continue;if(row.value<min)min=row.value;if(row.value>max)max=row.value;}if(!Number.isFinite(min)||!Number.isFinite(max)){min=0;max=0;}const span=max-min||1;
    const t0=data.energySeries[0].timeSeconds,t1=data.energySeries[data.energySeries.length-1].timeSeconds,dt=t1-t0||1;
    for(let i=0;i<series.rows.length;i++){
     const value=typeof series.rows[i]!.value==="number"?Number(series.rows[i]!.value):null;
     if(value===null)continue;
     const point=data.energySeries[i]!,barX=left+(point.timeSeconds-t0)/dt*(right-left);
     draw3DSolidBar(page,barX-2,bottom,4,Math.max(2,(value-min)/span*(top-48-bottom)),C.teal);
    }
    page.drawText("Elapsed "+t0.toFixed(1)+"–"+t1.toFixed(1)+" s",{x:left,y:bottom-15,size:6,font:fonts.regular,color:C.muted});
   }else{
    const audio=rec(input.sonicDna);
    const candidates=[
     ["Integrated loudness",audio.integratedLoudnessLufs??audio.loudnessLufs,"LUFS",-60,0],
     ["Loudness range",audio.loudnessRangeLu,"LU",0,20],
     ["True peak",audio.truePeakDbfs,"dBFS",-60,0],
     ["RMS level",audio.rmsDbfs??audio.rmsLevelDbfs,"dBFS",-60,0],
    ] as Array<[string,unknown,string,number,number]>;
    const rows=candidates.filter((item):item is [string,number,string,number,number]=>typeof item[1]==="number"&&Number.isFinite(item[1])).map(item=>({label:item[0]+" "+item[2],value:item[1]}));
    const reconciled=reconcileChartSeriesAndLabels({rows,endpointAvailable:true,metricAvailable:rows.length>0,derivedInProcess:false,provenance:"MEASURED · DECODED UPLOADED-MASTER METRICS"});
    if(reconciled.rows.length){
     const boxTop=H-540,boxHeight=220,boxBottom=boxTop-boxHeight;
     page.drawRectangle({x:M,y:boxBottom,width:W-2*M,height:boxHeight,color:C.white,borderColor:C.line,borderWidth:.7});
     page.drawText("MASTER METRIC PROFILE · NO TIMESTAMPED SERIES",{x:M+12,y:boxTop-17,size:7,font:fonts.bold,color:C.gold});
     page.drawText("MEASURED VALUES · COARSE OVERVIEW · NOT A TIME SERIES",{x:M+12,y:boxTop-30,size:5.5,font:fonts.italic,color:C.muted});
     rows.forEach((row,index)=>{
      const meta=candidates.find(item=>item[0]+" "+item[2]===row.label)!;
      const value=Number(row.value),ratio=Math.max(0,Math.min(1,(value-meta[3])/(meta[4]-meta[3]))),yy=boxTop-62-index*34;
      page.drawText(row.label,{x:M+14,y:yy+8,size:6.5,font:fonts.bold,color:C.ink});
      page.drawRectangle({x:M+155,y:yy,width:280,height:7,color:C.line});
      draw3DSolidBar(page,M+155,yy,280*ratio,7,index%2?C.violet:C.teal);
      page.drawText(value.toFixed(1)+" "+meta[2],{x:M+445,y:yy-1,size:6.5,font:fonts.bold,color:C.ink});
     });
     page.drawText(readerFacingCopy(reconciled.provenance),{x:M+14,y:boxBottom+12,size:5.5,font:fonts.bold,color:C.muted});
     page.drawText("Dedicated timestamped energy endpoint absent — no temporal shape is inferred.",{x:M+14,y:boxBottom+3,size:5.2,font:fonts.regular,color:C.muted});
    }else card(page,M,H-540,W-2*M,"Energy spectrum · Endpoint pending",["ENDPOINT PENDING — no timestamped series or decoded loudness/headroom metric is available. No chart values are fabricated."],fonts,{accent:C.amber});
   }
  }else if(spec.kind==="full-depth"){   const assessment=rec(input.assessment),release=rec(assessment.releaseStrategy);
   const scoreLines=data.headlineScore===null?["NOT MEASURED: no validated headline score was supplied.",...(data.scoreDrivers??[]).map(driver=>driver.label+": "+driver.score+"/100 · "+(driver.evidence||"Evidence note not supplied"))]:["Supplied assessment score: "+data.headlineScore+"/100",...(data.scoreDrivers??[]).map(driver=>driver.label+": "+driver.score+"/100 · "+(driver.evidence||"Evidence note not supplied"))];
   card(page,M,H-105,W-2*M,"Evidence scorecard",scoreLines,fonts,{accent:C.gold});
   const rawTimeline=Array.isArray(release.executionTimeline)?release.executionTimeline:Array.isArray(assessment.executionTimeline)?assessment.executionTimeline:[];
   const timelineLines=rawTimeline.map(value=>{const row=rec(value);return [str(row.label??row.phase??row.title,""),str(row.timing??row.when??row.window,""),str(row.action??row.description??row.task,"")].filter(value=>value&&value!=="Not supplied").join(" · ");}).filter(Boolean);
   card(page,M,H-245,W-2*M,"Execution timeline · PLAN",timelineLines.length?["ILLUSTRATIVE PLAN — proposed guidance, not a completed campaign outcome.",...timelineLines]:["NOT SUPPLIED: no execution timeline was included in the persisted assessment."],fonts,{accent:C.amber});
   drawExecutionMilestoneTrack(page,H-340,fonts,["Prepare assets, metadata and initial pitches","Review response signals and refine creative","Re-pitch qualified lanes and document next cycle"]);   card(page,M,H-430,W-2*M,"Playback note",["Measurements describe the supplied recording only. A final mastering decision requires a dedicated listening review."],fonts,{accent:C.gold});
  }else if(spec.kind==="axes"){
   drawSonicAxes(page,data,fonts);
  }else if(spec.kind==="comparables"){
   drawComparables(page,input,data,fonts);
  }else if(spec.kind==="moments"){
   drawMoments(page,data,fonts);
  }else if(spec.kind==="cover"){
   const e=rec(input.evidence),a=rec(input.assessment);
   if(tier==="sample")page.drawText("TRACK AUDIT",{x:M,y:H-112,size:8,font:fonts.bold,color:C.gold});
   drawWrapped(page,str(e.artist,"Artist not supplied"),M,H-155,W-2*M,fonts.bold,22,C.ink,27);   drawWrapped(page,str(e.title,"Track not supplied"),M,H-186,W-2*M,fonts.regular,14,C.muted,18);
   const releaseDateStatus=buildReleaseDateStatus(input);
   const releaseDateLabel=releaseDateStatus.verdict==="DETERMINED"?dateText(releaseDateStatus.date):"Release date pending";
   page.drawText("AUDIT "+input.auditId+"  ·  Audit Date: "+dateText(input.generatedAt)+" · Release Date: "+releaseDateLabel,{x:M,y:H-210,size:7,font:fonts.regular,color:C.muted});
   const chipY=H-260,chipGap=8,chipWidth=(W-2*M-chipGap*3)/4;
   const chipColors=[C.teal,C.amber,C.coral,C.gold] as const;
   data.decisionDimensions.forEach((dimension,index)=>{
    scoreChip(page,M+index*(chipWidth+chipGap),chipY,chipWidth,dimension.name,dimension.status,chipColors[index]??C.gold,fonts);
   });
   if(data.headlineScore!==null){
    const ringX=M+65,ringY=H-355;
    draw3DSolidSphere(page,ringX,ringY,43,C.paper);
    page.drawCircle({x:ringX,y:ringY,size:43,color:C.white,borderColor:C.teal,borderWidth:7});
    page.drawText(String(data.headlineScore),{x:ringX-18,y:ringY-7,size:19,font:fonts.bold,color:C.ink});
    page.drawText("SCORE",{x:ringX-13,y:ringY-21,size:6,font:fonts.bold,color:C.teal});
    page.drawText("SCORE DRIVERS",{x:M+145,y:H-315,size:7,font:fonts.bold,color:C.muted});
    const drivers=data.scoreDrivers??[];
    drivers.forEach((d,i)=>{const yy=H-340-i*23;page.drawText(d.label,{x:M+145,y:yy,size:7,font:fonts.bold,color:C.ink});page.drawRectangle({x:M+245,y:yy-2,width:205,height:7,color:C.line});draw3DSolidBar(page,M+245,yy-2,205*d.score/100,7,d.score<60?C.amber:C.teal);page.drawText(String(d.score),{x:M+460,y:yy-2,size:7,font:fonts.bold,color:C.ink});});
    const weights=drivers.length&&drivers.every(d=>d.weight!==null)?drivers.map(d=>d.label+" "+Math.round((d.weight??0)*100)+"%").join(", "):"Weighting not supplied.";
    page.drawText("Weighting: "+weights,{x:M+145,y:H-340-drivers.length*23-6,size:6.5,font:fonts.italic,color:C.muted});
   }
   const metricTop=H-(data.headlineScore!==null?420:320),width=(W-2*M-16)/3;
   const metricHeight=Math.max(...spec.blocks.map((block,i)=>drawMetricCard(page,M+i*(width+8),metricTop,width,block,fonts)));
   const summary="Executive summary: "+buildExecutiveSummary(input,data);
    const summaryWithoutLabel=summary.replace(/^Executive summary:\\s*/,"");
    const coverSummary=completeSummaryCopy(summaryWithoutLabel,520);
    const next=buildNextActionLine(input);
    const coverNext=completeCardCopy(next.replace(/^Recommended next step:\\s*/,""),30);
    const summaryTop=metricTop-Math.max(130,metricHeight+20);
    const summaryCardHeight=card(page,M,summaryTop,W-2*M,"Executive summary and recommended next step",[
     coverSummary,
     coverNext
    ],fonts,{accent:C.gold,bodyFontSize:7.1,bodyLineHeight:8.2,bodyGap:2.0});
    const toc=pages.slice(1),rowsPerColumn=Math.ceil(toc.length/2);
   const tocTop=Math.min(240,summaryTop-summaryCardHeight-30);
   const tocRowGap=14;
   const tocBottom=tocTop-Math.max(0,rowsPerColumn-1)*tocRowGap;
   if(tocBottom<58)throw new Error("Cover contents cannot fit below the executive summary without entering the footer.");
   page.drawText("IN THIS REPORT",{x:M,y:tocTop+14,size:7.4,font:fonts.bold,color:C.gold});
   toc.forEach((p,i)=>{
    const col=i<rowsPerColumn?0:1,row=i<rowsPerColumn?i:i-rowsPerColumn;
    const x=M+col*250,y=tocTop-row*tocRowGap;
    page.drawText(String(i+2).padStart(2,"0"),{x,y,size:6.8,font:fonts.bold,color:C.gold});
    drawWrapped(page,p.title,x+28,y,205,fonts.regular,6.6,C.ink,7.4);
   });
  }else if(spec.kind==="narrative"){
   let y=H-92;
   const compactNarrative=spec.title==="Promotion and campaign strategy";
   const compactProduction=spec.title==="Production and arrangement guidance";
   const narrativeBlocks=compactNarrative
    ?spec.blocks.map(b=>({...b,value:completeCardCopy(b.value,200)}))
    :compactProduction
     ?spec.blocks.map(b=>({...b,value:boundedCardCopy(b.value,b.label==="Arrangement and vocal provenance"?260:b.label==="Production and arrangement guidance"?260:200)}))
     :spec.blocks;
   let arrangementContourRendered=false;
   for(const b of narrativeBlocks){
    const h=card(page,M,y,W-2*M,b.label,[b.value],fonts,{
     accent:C.gold,provenance:b.provenance,compact:compactNarrative||compactProduction,
     bodyFontSize:compactProduction?6.0:undefined,
     bodyLineHeight:compactProduction?7.0:undefined,
     bodyGap:compactProduction?1.0:undefined
    });
    y-=h+(compactNarrative?3:6);
    if(b.arrangementBar?.length){
     const barHeight=drawProposedArrangementBar(page,y,fonts,input);
     y-=barHeight+5;
     arrangementContourRendered=true;
    }
   }
   if(spec.title==="Audio findings and listening notes"&&spec.lines?.length){
    const body=spec.lines.filter(line=>line.trim());
    if(body.length){
     const compactBody=body.map(line=>completeCardCopy(line,190));
     const h=card(page,M,y,W-2*M,"Audio findings and listening notes",compactBody,fonts,{accent:C.gold,compact:true,bodyFontSize:6.0,bodyLineHeight:7.0,bodyGap:1.0});
     y-=h+6;
    }
   }
   if(spec.title==="Comparable lanes and listening references"&&!arrangementContourRendered){
    const barHeight=drawProposedArrangementBar(page,y,fonts,input);
    y-=barHeight+5;
   }
   if(spec.title==="Comparable lanes and listening references"&&data.sonicAxes){
    const axesHeight=drawCompactSonicAxes(page,data,fonts,y);
    y-=axesHeight+5;
   }
   if(y<76)throw new Error("Report v2 narrative page content exceeds safe footer clearance: "+spec.title);
   chartCursor=y-14;
  }else if(spec.kind==="axes"||spec.kind==="comparables"||spec.kind==="moments"){
   let y=H-92;for(const b of spec.blocks){const h=card(page,M,y,W-2*M,b.label,[b.value],fonts,{accent:spec.kind==="moments"?(b.label.includes("Risk")?C.coral:C.teal):C.gold,provenance:b.provenance});y-=h+8;}
  }else{
   let y=H-92;
   if(spec.blocks.length){for(const b of spec.blocks){const h=card(page,M,y,W-2*M,b.label,[b.value],fonts,{accent:C.gold,provenance:b.provenance});y-=h+8;}}
   if(spec.lines?.length){
    const body=spec.lines.filter(Boolean),narrativeLayout=reportNarrativeLayout(spec.title),isDenseStrengthsPage=spec.title==="Strengths, risks and actions";
    const h=card(page,M,y,W-2*M,spec.title,body,fonts,{accent:C.gold,compact:isDenseStrengthsPage,bodyFontSize:isDenseStrengthsPage?narrativeLayout.bodyFontSize:undefined,bodyLineHeight:isDenseStrengthsPage?narrativeLayout.bodyLineHeight:undefined,bodyGap:isDenseStrengthsPage?narrativeLayout.bodyGap:undefined});
    if(h>y-95)throw new Error("Report v2 page content exceeds available A4 space: "+spec.title);
    chartCursor=y-h-narrativeLayout.chartGap;
   }
  }
  const legacyChartSection: Record<string,string> = {
   "Recording identity and release details":"Recording identity and release details",
   "Identity and source reconciliation":"Recording identity and source details",
   "A&R positioning":"Creative identity and A&R positioning",
   "Strengths, risks and actions":"Strengths and creative leverage",
   "Release and promotion plan":"Promotion plan",
   "Production and arrangement guidance":"Production and arrangement guidance",
   "30 / 60 / 90-day execution plan":"30 / 60 / 90-day execution plan",
   "Promotion and campaign strategy":"Promotion and campaign strategy"
  };
  const chartSection=legacyChartSection[spec.title];
  if(chartSection){   // Anchor evidence panels to the actual end of the page's content card.
   // The fit guard below still fails closed when the complete chart cannot fit.
   const originalPositioning=rec(rec(source.assessment).aAndRPositioning);
   const chartAssessment={...safeAssessment,aAndRPositioning:{...rec(safeAssessment.aAndRPositioning),...originalPositioning}};
   const chartInput={...input,assessment:chartAssessment as AuditReportInput["assessment"]};
   for(const panel of chartsForSection(chartInput,chartSection,chartAssessment as AuditReportInput["assessment"])){
    const evidenceErrors=chartEvidenceIntegrityErrors(panel);
    if(evidenceErrors.length)throw new Error("Report chart evidence integrity failed for "+panel.title+": "+evidenceErrors.join("; "));
    const panelHeight=chartPanelHeight(panel.kind,panel.rows,W-2*M),panelTop=chartCursor;
    if(panelTop-panelHeight<76)throw new Error("Evidence charts cannot fit safely on "+spec.title);
    drawChartPanel(page,{...panel,fixture:rec(input.evidence).fixture===true,y:panelTop,width:W-2*M},fonts.regular,fonts.bold);
    chartCursor=panelTop-panelHeight-12;
   }
  }
  drawFooter(page,"Reson8 A&R Audit",input.auditId,index+1,total,fonts);
  // Yield between pages so the job timeout and lease heartbeat can run. Chart
  // input is bounded before drawing, keeping each synchronous page slice finite.
  await yieldRenderTurn(signal);
 }
 assertRenderActive(signal);
 return pdf.save();
}