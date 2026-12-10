import { PDFDocument, rgb, type PDFFont, type PDFPage } from "@cantoo/pdf-lib";
import { buildArNotesDecisionContext, buildArNotesDecisionContextFull, chartsForSection, metadataFieldStatus, metadataFieldSource, reconciledAssessmentItems, type AuditReportInput, type AuditReportTier } from "../generate-audit-report.js";
import { loadReportFonts } from "../fonts.js";
import { chartEvidenceIntegrityErrors, chartPanelHeight, countEvidenceLayers, drawChartPanel, draw3DSolidBar, draw3DSolidSphere } from "../charts.js";
import { reconcileChartCrossChecks, reconcileChartSeriesAndLabels } from "../chart-reconciliation.js";
import { adaptReportV2, type ReportV2Data, type TimedPoint } from "./adapters.js";
import { hasSubmittedMasterAudio } from "../../audio/master-audio-evidence.js";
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
function arrangementSectionsFrom(value:unknown):unknown[]{
 const record=rec(value),arrangement=rec(record.arrangementAnalysis),canonical=arr(arrangement.sections);
 if(!canonical.length)return arr(record.inferredSections);
 const normalized=canonical.map((value,index)=>{
  const section=rec(value),abstained=section.abstained===true||String(section.status??"").toUpperCase()==="ABSTAINED";
  return {...section,
   label:str(section.label,str(section.displayLabel,str(section.role,"Section "+(index+1)))),
   startSeconds:section.startSeconds??section.startSec,
   endSeconds:section.endSeconds??section.endSec,
   provisional:true,
   ruleFired:str(section.ruleFired,"ENERGY_FIRST_SECTION_ANALYSIS"),
   reason:str(section.reason,abstained?"Energy-first analyzer abstained on this section.":"Energy, spectral novelty and recurrence support a provisional section boundary."),
   confidence:finite(section.confidence)?section.confidence:0.25,
   status:abstained?"ABSTAINED":"PROVISIONAL",
  };
 });
 const canonicalStatus=String(arrangement.status??"").toUpperCase();
 if(canonicalStatus==="ABSTAINED"||canonicalStatus==="UNAVAILABLE")return normalized;
 // Canonical measured boundaries win even when their role is neutral. Falling back to legacy Verse/Chorus guesses can resurrect labels the canonical analyzer intentionally withheld.
 return normalized;
}
function arrangementTransitionsFrom(value:unknown):unknown[]{
 const record=rec(value),canonical=arr(rec(record.arrangementAnalysis).transitions);
 if(!canonical.length)return arr(record.detectedTransitions);
 return canonical.map((value,index)=>{
  const transition=rec(value);
  return {...transition,
   id:str(transition.id,"T"+(index+1)),
   timestampSeconds:transition.timestampSeconds??transition.timeSec,
   fromLabel:str(transition.fromLabel,"Section"),
   toLabel:str(transition.toLabel,"Section"),
   reason:str(transition.reason,"Spectral change"),
   ruleFired:str(transition.ruleFired,"ENERGY_FIRST_TRANSITION"),
   evidenceRef:str(transition.evidenceRef,"arrangementAnalysis.transitions."+(index+1)),
   confidence:finite(transition.confidence)?transition.confidence:0.5,
   status:"PROVISIONAL",
  };
 });
}
function normalizeVocalIntervals(values:unknown[],mergeGapSeconds=0.55):Array<{startSeconds:number;endSeconds:number}>{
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
export function normalizeArrangementSections(values:unknown[]):Array<Record<string,unknown>>{
 const sorted:Array<Record<string,unknown>>=values.map(value=>rec(value)).filter(item=>{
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
  confidence:finite(item.confidence)?Number(item.confidence):0.35,
  status:str(item.status,"PROVISIONAL"),
 })).sort((a,b)=>Number(a.startSeconds)-Number(b.startSeconds));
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
 if(isResolvedKeyLabel(data.key.value))return String(data.key.value).replace(/\s*·\s*candidate\b/gi,"").replace(/\s*·\s*provisional\b/gi,"");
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
export function buildCoverTempoLabel(data:ReportV2Data,input:AuditReportInput):string {
 const audio=rec(input.sonicDna),rhythm=rec(audio.rhythmFeatures),verdict=rec(rhythm.tempoVerdict),evidence=rec(input.evidence);
 const dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??""));
 if(dspOnly&&!hasSubmittedMasterAudio(evidence,audio))return "Not measured";
 if(data.tempo.value!==null)return data.tempo.value+" BPM";
 const candidate=finite(verdict.primary_candidate_bpm)?verdict.primary_candidate_bpm:finite(audio.tempoCandidateBpm)?audio.tempoCandidateBpm:null;
 const explicitZeroConfidence=verdict.confirmation_status!=="CONFIRMED"&&[audio.tempoConfidence,rhythm.confidence,verdict.prominence_score].some(value=>finite(value)&&value<=0);
 if(!explicitZeroConfidence&&candidate!==null&&candidate>=40&&candidate<=220&&verdict.confirmation_status!=="UNDETERMINED")return (Number.isInteger(candidate)?String(candidate):candidate.toFixed(1))+" BPM · review pulse";
 return "Tempo pending";
}
export function normalizeTempoKeyCopy(value:string,input:AuditReportInput,data:ReportV2Data=adaptReportV2(input)):string{
 const evidence=rec(input.evidence),audio=rec(input.sonicDna),hasAudio=hasSubmittedMasterAudio(evidence,audio);
 const dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??""));
 const tempo=buildCoverTempoLabel(data,input),key=buildCoverKeyLabel(input,data);
 const resolution=rec(data.tonalResolution??input.tonalResolution??audio.tonalResolution);
 const agreement=finite(resolution.windowAgreement)?" ("+(Number(resolution.windowAgreement)*100).toFixed(0)+"% window agreement)":"";
 if(!hasAudio&&!dspOnly)return value;
 if(!hasAudio&&dspOnly)return value
  .replace(/tempo (?:is )?(?:not confirmed|unconfirmed|could not be determined|unavailable)/gi,"tempo not measured (DSP link only; no uploaded master audio)")
  .replace(/(?:song )?key (?:is )?(?:not confirmed|unconfirmed|unavailable)/gi,"key not measured (DSP link only; no uploaded master audio)")
  .replace(/tonal centre (?:is )?(?:unconfirmed|unavailable)/gi,"tonal centre not measured (DSP link only; no uploaded master audio)")
  .replace(/\b\d+(?:\.\d+)?\s*BPM(?:\s+candidate tempo)?\b/gi,"tempo not measured (DSP link only; no uploaded master audio)")
  .replace(/\b(?:possible|provisional)\s+[A-G](?:#|b)?\s+(?:major|minor)(?:\s+tonal cent(?:er|re))?(?:\s*\(\d+% window agreement\))?/gi,"key not measured (DSP link only; no uploaded master audio)");
 let result=value;
 if(/review pulse/i.test(tempo)){
  const bpm=tempo.replace(/\\s*·\\s*review pulse/i,"");
  result=result.replace(/\\btempo(?: and confidence)? (?:is )?(?:not confirmed|unconfirmed|could not be determined|unavailable)[^.]*\\.?/gi,"Tempo reading: "+bpm+".");
  result=result.replace(/\\b\\d+(?:\\.\\d+)?\\s*BPM\\s+(?:candidate tempo|candidate)\\b/gi,bpm);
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
  result=result.replace(/Leading key candidate:\s*[A-G](?:#|b)?\s+(?:major|minor)\s*;\s*close alternative:\s*[A-G](?:#|b)?\s+(?:major|minor)\.?\s*No single key is assigned\.?/gi,
   selected?"Selected provisional key: "+selected+"; no confirmation is claimed.":"Key pending; no single key is assigned.");
  result=result.replace(/close alternative:\s*[A-G](?:#|b)?\s+(?:major|minor)\.?/gi,"");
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
 return result;
}
export function metricBlock(data:ReportV2Data,input:AuditReportInput):Block[]{
 const audio=rec(input.sonicDna),evidence=rec(input.evidence),hasMasterAudio=hasSubmittedMasterAudio(evidence,audio); const dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??"")); const provenance=hasMasterAudio?"Measured from the uploaded recording":dspOnly?"Not measured — no uploaded master":"Not analysed",rhythm=rec(audio.rhythmFeatures),verdict=rec(rhythm.tempoVerdict);
 const tempoLabel=buildCoverTempoLabel(data,input); const tempoStatus=tempoLabel==="Not measured"?"NOT MEASURED":data.tempo.value!==null?"CONFIRMED":/(?:CANDIDATE|review pulse)/i.test(tempoLabel)?"CANDIDATE":"NOT ANALYSED";
 const tempoDisplayBase=tempoLabel==="Not determined"?(hasSubmittedMasterAudio(rec(input.evidence),audio)?"Not analysed":"Not measured"):tempoLabel;
 const tempoDisplay=tempoStatus==="CONFIRMED"?tempoDisplayBase+" · CONFIRMED":tempoDisplayBase; const resolution=rec(data.tonalResolution??input.tonalResolution??rec(audio.harmonicFeatures).tonalResolution??audio.tonalResolution);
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
 const vocal=rec(input.vocalAndSectionPageData??audio.vocalArrangementAnalysis),normalizedSections=normalizeArrangementSections(arrangementSectionsFrom(vocal)),sections=hasUsableArrangementSequence(normalizedSections)?normalizedSections:[],arrangementLabels=sections.map(section=>String(section.label)),arrangementWeights=sections.map(section=>Math.max(0,Number(section.endSeconds)-Number(section.startSeconds))),total=arrangementWeights.reduce((sum,value)=>sum+value,0),intervals=hasMasterAudio?normalizeVocalPhrases(arr(vocal.vocalActivityIntervals??vocal.vocalIntervals),sections,0.55):[],uncertainIntervals=hasMasterAudio?normalizeVocalPhrases(arr(vocal.uncertainActivityIntervals),sections,0.55):[];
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
 const presence=hasMasterAudio&&hasPersistedVocalCueEvidence(vocal)&&finite(vocal.vocalPresencePct)?vocal.vocalPresencePct:null;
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
 const vocalPage=rec(input.vocalAndSectionPageData),nested=rec(audio.vocalArrangementAnalysis),legacy=rec(audio.vocalFeatures);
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
 const selectedSource=hasSubmittedMasterAudio(evidence,audio)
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
 const sectionSource=arrangementSectionsFrom(vocalPage).length?arrangementSectionsFrom(vocalPage):arrangementSectionsFrom(nested).length?arrangementSectionsFrom(nested):arrangementSectionsFrom(legacy);
 const normalizedSections=normalizeArrangementSections(sectionSource);
 const sections=normalizedSections.map(section=>({
  label:String(section.label??"Section"),
  startSeconds:Math.max(0,Number(section.startSeconds)),
  endSeconds:Math.min(duration,Number(section.endSeconds)),
  referenceEnergy:null as number|null
 })).filter(section=>section.endSeconds>section.startSeconds);
 const sonicDna={...audio,vocalArrangementAnalysis};
 const result=buildReconciledArIntelligence({evidence:enrichedEvidence,sonicDna,assessment:rec(input.assessment),tonalResolution:input.tonalResolution,tempoResolution:canonicalReportData.tempo,generatedAt:input.generatedAt});
 const hasCanonicalBandProxy=canonical.status!=="UNAVAILABLE"&&finite(vocalSummary.coverageRatio)&&vocalSummary.coverageRatio>=0&&vocalSummary.coverageRatio<=1;
 if(!hasPersistedVocalCueEvidence(vocalArrangementAnalysis)&&!hasCanonicalBandProxy){
  return {...result,vocalCadence:{...result.vocalCadence,vocalPresencePct:null,vocalMedianF0Hz:null}};
 }
 return result;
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
 return release.verdict==="DETERMINED" ? release.date : "Release date pending";
}
export function buildReleaseFramingLine(input: AuditReportInput): string {
 const status=buildReleaseDateStatus(input),marketing=buildArIntelligence(input).marketingContext;
 if(marketing.lifecycle==="PRE_RELEASE"||status.context==="UPCOMING"){
  if(status.verdict==="DETERMINED")return "PRE-RELEASE PLAN — Target release date: "+status.date+". Confirm current distributor status before scheduling the campaign.";
  return "PRE-RELEASE PLAN — Prepare distributor delivery, metadata, rights documentation, artwork, credits and eligible DSP/editorial pitches. Confirm the release date with the distributor before scheduling the campaign.";
 }
 const campaignActions=buildArIntelligence(input).smartActions;
 const campaignReady=Boolean(campaignActions[2]?.specific.startsWith("Select the strongest human-reviewed hook"));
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
 const campaignActions=buildArIntelligence(input).smartActions;
 const campaignReady=Boolean(campaignActions[2]?.specific.startsWith("Select the strongest human-reviewed hook"));
 if(!campaignReady)return "Post-release hold: resolve the ISRC, UPC and source-backed metadata fields; keep curator pitching, creator cutdowns, hook-led content and campaign activation in research/preparation until recording identity, release-version mapping, rights, genre/curator-lane corroboration and human listening review are complete. Record the go/hold decision, owner, source evidence and remaining blockers by day 90; do not report campaign outcomes before approval.";
 const anchor=release.verdict==="DETERMINED"?"the "+release.date+" release":"the release date and recording version supplied by the distributor";
 return "Post-release catalog momentum, anchored to "+anchor+": review the supplied DSP destination and current catalog identity without assuming performance outcomes; refresh the curator and DSP pitch pack, then follow up only with contacts who accepted or requested material; expand approved creator/UGC excerpts and visual treatments around listener-reviewed hook windows; lock artist, title, version, ISRC, UPC, EP-versus-album mapping, rights splits and master ownership against distributor and provider records; complete the day-90 performance review by comparing source-attributed platform reports and campaign activity with the pre-review baseline, documenting unavailable metrics rather than estimating streams, revenue, reach or conversion.";
}
export function mergedVocalArrangementSource(input:AuditReportInput):Record<string,unknown>{
 const audio=rec(input.sonicDna),persisted=rec(audio.vocalArrangementAnalysis);
 return {...rec(audio.vocalFeatures),...persisted,...rec(persisted.vocalAndSectionPageData),...rec(input.vocalAndSectionPageData)};
}
export function buildArrangementGuidanceSummary(input:AuditReportInput):string{
 const data=adaptReportV2(input);
 const sections=data.structure??[];
 const evidence=rec(input.evidence);
 const artist=str(evidence.artist,"").trim().toLowerCase(),title=str(evidence.title,"").trim().toLowerCase();
 const reference=artist&&title?loadReferenceArrangementCorpus().find(item=>
  String(item.artist??"").trim().toLowerCase()===artist&&String(item.title??"").trim().toLowerCase()===title
 ):undefined;
 if(sections.length){
  const unclassified=sections.filter(section=>!isRecognizedArrangementLabel(String(section.label??""))).length;
  const labels=sections.map(item=>String(item.label)).join(", ");
  return (reference?"Reference-aligned arrangement guide: ":"Provisional arrangement blocks: ")+labels+". "+
   (reference?"Section roles follow a matched source-documented arrangement map; the scaled timestamps are a listening guide, not independent acoustic boundary measurements. ":"")+
   (unclassified?(unclassified===1?"1 block retains a neutral label and remains unclassified.":unclassified+" blocks retain neutral labels and remain unclassified."):"Role labels remain provisional pending listening review.")+
   " Detailed section timestamps and transition cues appear on page 3.";
 }
 return "Arrangement sequence: no stable section sequence could be assigned from the available audio observations.";
}
function buildDerivedListeningChecks(input:AuditReportInput):string[]{
 const signal=buildArIntelligence(input).vocalCadence,checks:string[]=[];
 const humanReviewConfirmed=hasHumanVocalReviewConfirmation(rec(input.assessment).humanVocalReview);
 if(humanReviewConfirmed)
  checks.push("human-vocal presence is confirmed by user review. Review the detected phrases on page 3 for timing, lead/backing placement and lyric alignment; performer attribution follows the identified song artist; singer count was not assessed.");
 else if(signal.vocalActivityIntervals.length)
  checks.push("Review the detected vocal-like phrases on page 3. Confirm by listening whether the activity is human voice or instrumentation, and whether the estimated register belongs to a lead vocal.");
 else checks.push("No clear vocal-range activity was detected; review the full master before assigning a vocal role or hook.");
 if(signal.detectedTransitions.length)checks.push("Review the macro arrangement transitions on page 3. Confirm, revise or reject the Intro, Verse, Chorus, Bridge and Outro labels against the recording.");
 else checks.push("Confirm the proposed Intro, Verse, Chorus, Bridge and Outro structure by listening to the full master.");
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
 const supplied=arr(rec(input.assessment).listeningChecks).map(value=>str(value,"")).filter(Boolean);
 const keySpecific=/\b[A-G](?:#|b)?[\s-]+(?:major|minor)\b|\bkey\b|\btonal(?:ity| centre| center)?\b/i;
 let inserted=false;
 const reconciled=supplied.map(check=>{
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
  const differingValues=conflict??releaseDifference;  const value=differingValues?arr(differingValues.values).map(v=>str(v,"")).filter(Boolean).join(" vs "):Array.isArray(raw)?raw.map(v=>str(v,"")).filter(Boolean).join(", "):str(raw,"Unavailable");
  const sourceLabel=metadataFieldSource(sourceEvidence,key),source=sourceLabel.replace("Field source: ","");  const fieldStatus=metadataFieldStatus(sourceEvidence,key);
  const releaseDateDetermined=key==="releaseDate"&&buildReleaseDateStatus(input).verdict==="DETERMINED";
  const status=releaseDateDetermined?"DETERMINED":conflict?"Conflict":releaseDifference?"Release variant":fieldStatus.startsWith("Available")&&source!=="unavailable"?"Source-returned":identityStatusLabel(fieldStatus);
  return {field:label,value,status,source};
 });}
function drawIdentityReconciliation(page:PDFPage,input:AuditReportInput,fonts:Fonts):number{
 const e=rec(input.evidence),rows=buildIdentityReconciliationRows(input),x=M,width=W-2*M,top=H-100,headerH=22,rowH=30;
 const columns=[78,164,128,141],labels=["FIELD","VALUE","STATUS","SOURCE"];
 const sourceName=(value:unknown)=>{
  const key=str(value,"").toLowerCase().replace(/^field source:\s*/,"").replace(/\s+/g,"_");
  const known:Record<string,string>={apple_music:"Apple Music",id3:"Audio file tags",audd:"AudD",musicbrainz:"MusicBrainz",spotify:"Spotify",tidal:"TIDAL",deezer:"Deezer",reconciled_tracks:"Catalogue records",catalogue_records:"Catalogue records",distributor_record:"Distributor records",distributor_records:"Distributor records",unavailable:"Not supplied","not supplied":"Not supplied"};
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
  identitySummary,
  ...buildCatalogueAnswerLines(input)
 ],fonts,{accent:C.gold,compact:true});
 return summaryTop-summaryHeight-14;
}
export function buildStrengthRiskSummary(input:AuditReportInput,assessmentOverride?:Record<string,unknown>):{strengths:string[];risks:string[];strengthCount:number;riskCount:number}{
 const assessment=assessmentOverride??rec(input.assessment);
 const clean=(value:unknown)=>arr(value).map(item=>sanitizePublicReportLine(str(item,"")).replace(/\b(a|an|the)\s+\1\b/gi,"$1")).filter(Boolean);
 const strengths=reconciledAssessmentItems(clean(assessment.strengths)).filter(isReportableSwotItem);
 const risks=reconciledAssessmentItems(clean(assessment.risks).filter(item=>
  !/vocal (?:feature detection|presence|band activity)|human vocal|singer/i.test(item)
 )).filter(isReportableSwotItem);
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

function buildReportSections(input:AuditReportInput,data:ReportV2Data,tier:AuditReportTier):PageSpec[]{
 const e=rec(input.evidence),a=sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),rec(input.evidence)),sonic=rec(input.sonicDna);
 const campaignIntelligence=buildArIntelligence(input),campaignActions=campaignIntelligence.smartActions;
 const campaignReady=Boolean(campaignActions[2]?.specific.startsWith("Select the strongest human-reviewed hook"));
 const rawPromotion=rec(a.promotionPlan);
 const promotionPlan=campaignReady?rawPromotion:{
  ...rawPromotion,
  postRelease:"Research-only post-release work: verify the supplied DSP destination and recording identity; do not pitch or activate a campaign until release-version, rights and genre evidence are confirmed.",
  contentIdeas:[
   "Prepare an asset and rights checklist; do not publish track-specific history, lyrics or archival imagery until recording identity and usage rights are confirmed.",
   "Select an excerpt only after a human listening review confirms the hook and its timestamps.",
   "Document source-backed artwork, credits and release metadata before proposing catalogue presentation changes."
  ],
  pitchingAngles:["After identity and hook review, adapt verified artist/title context to this playlist archetype."],
  playlistCategories:arr(rawPromotion.playlistCategories).map(value=>str(value,"")).filter(Boolean).slice(0,3),
  industryPractice:"Last.fm community tags may be reviewed as qualitative discovery context only after the recording identity is matched; they are not evidence of streams, listeners or commercial performance. Verify current platform submission guidance and eligibility before pitching."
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
   ...(data.energySeries?["ENERGY SERIES — "+(data.energySeriesPointCount??data.energySeries.length)+" timestamped source points; chart preserves extrema using "+data.energySeries.length+" plotted points."]:[]),
   ...(data.sonicAxes?["SONIC DNA AXES — "+Object.entries(data.sonicAxes).map(([name,axis])=>name+" "+axis.value+"/100"+(axis.note?" ("+axis.note+")":"")).join("; ")]:[])
  ]},
  {title:"A&R positioning",blocks:[],lines:[...buildMandatoryArAnswerLines(input)]},
  {title:"Strengths, risks and actions",blocks:[],lines:[
   ...(()=>{const lines=buildSwotSmartLines(input).filter(line=>!/^Days\s+\d+/i.test(line));return lines.length?lines:["No supported A&R strengths or risks were supplied; complete a human listening review before external presentation."];})()
  ]},
  {title:"Release and promotion plan",blocks:[],lines:[
   buildReleaseFramingLine(input),
   "Release priorities: "+(()=>{const release=buildReleaseDateStatus(input),lifecycle=buildArIntelligence(input).marketingContext.lifecycle;const items=arr(rec(a.releaseStrategy).priorities).filter(v=>!/(?:competing key readings|key reading|tonal centre|BPM|tempo candidate)/i.test(str(v,""))).map(v=>sanitizeCampaignIdentityClaims(completeCardCopy(str(v,""),160),input).replace(/[.;\s]+$/,"")).filter(v=>v&&!/^(?:not supplied|not provided|not available)\.?$/i.test(v)).filter(v=>lifecycle!=="POST_RELEASE"||!/(?:pre-release|release-day|release window|teaser campaign|schedule the release)/i.test(v));if(lifecycle==="POST_RELEASE"&&!items.length)items.push("Complete human listening, resolve release-version and rights checks, then prepare approved catalogue-reactivation assets.");if(release.verdict!=="DETERMINED"&&!items.some(v=>/confirm the release date/i.test(v)))items.push("Confirm the release date against the distributor and a matching music-platform record before finalizing release metadata.");return completeCardCopy(items.join("; ")||"Confirm distributor delivery, rights, metadata and approved campaign assets before outreach.",220);})(),
   "Release readiness: "+((!str(a.releaseReadiness,"").trim()||/^(?:not supplied|not provided|not available)/i.test(str(a.releaseReadiness,"").trim()))?"Pending — verify rights, credits and delivery requirements before partner outreach.":completeCardCopy(str(a.releaseReadiness),180)),
   ...buildMarketStrategyAnswerLines(input).slice(0,2),
   ...buildCommercialStrategyLines(input)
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
  const days60Plan=campaignReady?execution.days60:[campaignActions[2]?.specific,campaignActions[2]?.measurable].filter(Boolean).join(" ");
  const days30Plan=isPostRelease&&!campaignReady
   ? "Post-release hold: reconcile the recording identity, release version, rights and source-backed genre; keep asset preparation, curator pitching, creator cutdowns and campaign activation in research/preparation until the human listening review and all evidence gates are complete. Record the go/hold decision and remaining blockers. Do not activate or scale campaign activity until these gates are closed."
   : execution.days30;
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
      ?"Human-vocal presence is confirmed by listening review; performer attribution follows the identified song artist; singer count was not assessed; section labels and transition timings remain listening guides."
      :(()=>{const vocal=mergedVocalArrangementSource(input);return vocal.vocalConfidenceStatus==="CONFIRMED"&&vocal.analysisMode==="STEM_ASSISTED"
       ?"Human-vocal presence is supported by the supplied vocal analysis. Review section labels and transition timings against the recording."
       :"Vocal-range activity was measured in the full mix and may include instruments. Human-vocal identity is not established; performer attribution follows the identified song artist; singer count was not assessed; section labels and transition timings remain listening guides.";})()),
    paragraph("Production and arrangement guidance",a.productionArrangementGuidance),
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
      ?[compact(promotion.postRelease,360),campaignReady
        ?"PROPOSED continuation: prepare rights-approved cutdowns from a human-reviewed excerpt; verify identity and genre gates before curator outreach; measure attributable response only."
        :"HOLD: keep curator pitching, creator cutdowns and hook-led activation in research/preparation until recording identity, release version, genre lane, rights and human listening review are cleared."]
         .filter(Boolean).join(" ")
      :compact(promotion.postRelease,360),"Post-release reactivation: verify identity and rights before preparing approved assets or contacting curators."),
    list("Content concepts",arr(promotion.contentIdeas).slice(0,3).map(value=>compact(value,100))),
    list("Pitching angles",arr(promotion.pitchingAngles).slice(0,3).map(value=>compact(value,100))),
    list("DSP playlist archetypes to investigate",arr(promotion.playlistCategories).slice(0,3).map(value=>compact(value,70))),
    paragraph("Catalogue identity coverage",buildRecordingIdentityCoverageLine(input)
      .replace(" Confirm the recording code and release-version mapping before catalogue-level pitching.","")),
    paragraph("Discovery context","Last.fm community tags may be reviewed as qualitative discovery context only; they are not evidence of streams, listeners or commercial performance.")
   ],lines:[...buildMarketStrategyAnswerLines(input).slice(2),...buildPlaylistProviderStatusLines(input),...(e.label||e.partner?["Supplied label / partner: "+str(e.label??e.partner)]:[])],kind:"narrative"},
   {title:"Audio findings and listening notes",blocks:[
    paragraph("Audio source",hasSubmittedMasterAudio(e,sonic)
      ?("Uploaded master; "+buildSignalMeasurementTimestampLine(input))
      :"No uploaded master recording was supplied; audio measurements and their timestamp are unavailable."),
    paragraph("Tempo and pulse diagnostics",buildTempoDiagnosticLines(input).join(" ")),
    paragraph("Song key and tuning diagnostics",buildKeyDiagnosticLines(input).join(" ")),
    paragraph("Vocal cadence analysis",hasSubmittedMasterAudio(e,sonic)?buildVocalCadenceSummaryLine(input):"No uploaded master was supplied; vocal cadence analysis is unavailable."),
    paragraph("Arrangement reference","Provisional section labels and transition cues are shown on page 3; arrangement interpretation is summarized on page 7. This page focuses on vocal activity and human listening checks."),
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
 if(mode==="minor"){
  const note=relativeMajorOfMinor(root);
  return note?{note,label:"Relative major: "+note+" major"}:null;
 }
 if(mode==="major"){
  const note=relativeMinorOfMajor(root);
  return note?{note,label:"Relative minor: "+note+" minor"}:null;
 }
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
 const sections=hasMasterAudio?normalizeArrangementSections(arrangementSectionsFrom(analysis)):[],transitions=hasMasterAudio?normalizeTransitions(arrangementTransitionsFrom(analysis),sections):[];
  const canonicalModel=rec(analysis.arrangementAnalysis),canonicalVocalSummary=rec(canonicalModel.vocalSummary);
  const hasCanonicalModel=typeof canonicalModel.status==="string";
  const hasCanonicalBandProxy=hasCanonicalModel&&canonicalModel.status!=="UNAVAILABLE"&&finite(canonicalVocalSummary.coverageRatio)&&canonicalVocalSummary.coverageRatio>=0&&canonicalVocalSummary.coverageRatio<=1;
  const canonicalIntervals=arr(canonicalVocalSummary.intervals).map(value=>rec(value));
  const bandProxyIntervals=hasMasterAudio&&hasCanonicalBandProxy?normalizeVocalIntervals(canonicalIntervals.map(interval=>({...interval,startSeconds:interval.startSeconds??interval.startSec,endSeconds:interval.endSeconds??interval.endSec})),.25):[];
  const hasCueEvidence=!hasCanonicalModel&&hasMasterAudio&&hasPersistedVocalCueEvidence(analysis);
  const intervals=hasCueEvidence?normalizeVocalPhrases(arr(analysis.vocalActivityIntervals??analysis.vocalIntervals),sections,.55):[];
  const uncertainIntervals=hasCueEvidence?normalizeVocalPhrases(arr(analysis.uncertainActivityIntervals),sections,.55):[];
  const duration=resolveArrangementTimelineDuration({declaredDuration:finite(audio.durationSeconds)?Number(audio.durationSeconds):null,energyPoints:buildVocalTimelineEnergyPoints(input),sections,intervals:[...bandProxyIntervals,...intervals,...uncertainIntervals],transitions});
  const presence=hasCanonicalBandProxy?Math.max(0,Math.min(100,Number(canonicalVocalSummary.coverageRatio)*100)):hasCueEvidence&&finite(analysis.vocalPresencePct)?Math.max(0,Math.min(100,analysis.vocalPresencePct)):null;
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
  page.drawText(hasMasterAudio?"No reliable section boundaries inferred; no fixed structure substituted.":noMasterText,{x:left+5,y:sectionY+13,size:4.5,font:fonts.italic,color:C.muted});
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
 const boundaryLabels=transitions.map(item=>formatSnapshotTime(Number(item.timestampSeconds)));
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
  ?"HUMAN VOCALS DETECTED · REVIEW CONFIRMED. Timing and register remain estimates; performer attribution follows the identified song artist; singer count was not assessed."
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

 // Reclaimed space is used for concise, chart-specific explanations so the
 // reader can interpret the measured and inferred layers without guessing.
 let explanationY=legendY-10;
 page.drawText("CHART NOTES",{x:left,y:explanationY,size:5.2,font:fonts.bold,color:C.label});
 explanationY-=7.5;
 const chartNotes=[
  sections.length
   ? "Sections: "+sections.length+" inferred blocks; markers denote detected boundaries."
   : "Sections: no reliable boundaries were inferred; no fixed structure was substituted.",
  energyPoints.length>=2
   ? "Energy: whole-master RMS is relative to this recording, not LUFS, perceived emotion or quality."
   : "Energy: no timestamped whole-master RMS series was available for this chart.",
  presence!==null
   ? "Vocal band: "+presence.toFixed(1)+"% activity in 70–500 Hz; mixed-master harmonics may be instrumental."
   : "Vocal band: no reportable 70–500 Hz activity coverage was available.",
  pitch!==null
   ? "Register: "+pitch.toFixed(1)+" Hz is a candidate pitch estimate, not proof of singer identity."
   : "Register: no reportable median pitch estimate was available."
 ];
 for(const note of chartNotes){
  const used=drawWrapped(page,note,left,explanationY,barWidth,fonts.regular,6.0,C.muted,7.0);
  explanationY-=used+.5;
 }

 // Collision-free, explicitly provisional 70–500 Hz register scale.
  const registerBarY=bottom+10,registerBarX=left+112,registerBarW=Math.max(80,right-registerBarX-30);
  page.drawText(stemAssistedConfirmed?"CONFIRMED HUMAN-VOCAL REGISTER":"REGISTER ESTIMATE · SIGNAL-BASED OBSERVATIONS",{x:left,y:registerBarY+1,size:4.2,font:fonts.bold,color:C.label});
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
 const sonic=rec(input.sonicDna),vocal=rec(input.vocalAndSectionPageData??sonic.vocalArrangementAnalysis??sonic.vocalFeatures);
 const evidence=rec(input.evidence),hasMasterAudio=hasSubmittedMasterAudio(evidence,Object.keys(sonic).length?sonic:null);
 const dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??""));
 const noMasterLabel=dspOnly?"Not measured":"Not analysed";
 const duration=hasMasterAudio&&finite(sonic.durationSeconds)?sonic.durationSeconds:null;
 const presence=hasMasterAudio&&hasPersistedVocalCueEvidence(vocal)&&finite(vocal.vocalPresencePct)?vocal.vocalPresencePct:null;
 const sections=normalizeArrangementSections(arrangementSectionsFrom(vocal)),transitions=normalizeTransitions(arrangementTransitionsFrom(vocal),sections);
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
 page.drawText("Tempo: "+tempoSummary+"  |  Key: "+keySummary,{x:M+12,y:bottom+2,size:5.2,font:fonts.regular,color:C.muted});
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
 const input:AuditReportInput={...source,assessment:sanitizeAssessmentForEvidence(rec(source.assessment),rec(source.sonicDna),rec(source.evidence)) as AuditReportInput["assessment"]};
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