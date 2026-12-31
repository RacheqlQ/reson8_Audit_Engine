import { PDFDocument, PDFString, degrees, rgb, type PDFFont, type PDFImage, type PDFPage } from "@cantoo/pdf-lib";
import { buildArNotesDecisionContext, buildArNotesDecisionContextFull, chartsForSection, metadataFieldStatus, metadataFieldSource, reconciledAssessmentItems, type AuditReportInput, type AuditReportTier } from "../generate-audit-report.js";
import { loadReportFonts } from "../fonts.js";
import { chartEvidenceIntegrityErrors, chartPanelHeight, countEvidenceLayers, drawChartPanel, draw3DSolidBar, draw3DSolidSphere } from "../charts.js";
import { reconcileChartCrossChecks, reconcileChartSeriesAndLabels } from "../chart-reconciliation.js";
import { adaptReportV2, type ReportV2Data, type TimedPoint } from "./adapters.js";
import { hasSubmittedMasterAudio } from "../../audio/master-audio-evidence.js";
import { renumberArrangementSectionLabels, separateUnreviewedArrangementRoles } from "../../audio/arrangement-labels.js";
import { hasMultipleTuningWindows, hasReportableKeyCandidates, hasVerifiedCommercialMetrics, isReliableKey, isReliableTempo, isReportableSwotItem } from "../evidence-guardrails.js";
import { sanitizeAssessmentForEvidence } from "../evidence-guardrails.js";
import { sanitizePublicReportLines, sanitizePublicReportLine, sanitizePublicReportText } from "./public-language.js";
import { buildReconciledArIntelligence, hasExecutableCampaignBrief } from "./reconciled-ar-intelligence.js";
import { BLACKBEARD_BRANDMARK_PNG } from "./brandmark-asset.js";
import { WORLD_COUNTRY_OUTLINES } from "./world-map-data.js";
import { buildPredictiveOutlookBlocks, ensurePredictiveOutlookBlocks, type RegionalMarketVisual } from "./predictive-outlook.js";
import { relativeMajorOfMinor, relativeMinorOfMajor } from "../../audio/tonal-resolution.js";
import { legacyHumanArrangementReviewForAudit } from "./human-arrangement-reviews.js";
import type { VocalArrangementAnalysis } from "../../audio/vocal-arrangement-analysis.js";

const W=595.28,H=841.89,M=42;
const SNAPSHOT_METRIC_CARD_HEIGHT=104,SNAPSHOT_KEY_MAP_HEIGHT=124,SNAPSHOT_VOCAL_MODULE_HEIGHT=435,SNAPSHOT_OVERVIEW_HEIGHT=58;
export const PAGE4_REGIONAL_MAP_HEIGHT=240;
export const PAGE8_CONTOUR_PALETTE={
 measured:[67,145,177] as const,
 proposed:[126,94,176] as const,
 transition:[176,141,87] as const
};
export const PAGE8_SURFACE_LAYOUT={
 scaleY:40,depthX:-11.5,depthY:22,
 measuredDepthOffset:0,proposedDepthOffset:2.85,ribbonDepth:.82,totalDepth:3.67,
 measuredLabelDepth:.4,proposedLabelDepth:3.3,sectionLabelDepth:3.3
} as const;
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
 instrumental:"instrumental",breakdown:"breakdown",outro:"outro",vocalActivity:"vocal",unclassified:"muted"
} as const;
function sectionPaletteKey(label:string,_index=0):keyof typeof C{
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
 return SECTION_PALETTE.unclassified;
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
  .replace(/1\.33\?\s*kHz/gi,"1.33 kHz")
  .replace(/\bNov\?\s*(?=\d)/gi,"Nov ")
  .replace(/\bdistri\s+distribution\b/gi,"distribution")
  .replace(/\bemotional tum\b/gi,"emotional turn")
  .replace(/\bcat catalog fragmentation\b/gi,"catalog fragmentation")
  .replace(/\brelease release details fields\b/gi,"release details fields")
  .replace(/\bsupported\.5\b,?/gi,"supported,")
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
  .replace(/True peak violation of ([+-]?\d+(?:\.\d+)?) dBFS/gi,"True peak measures +$1 dBTP; compare against the -1.0 dBTP delivery target")
  .replace(/safe ceiling of -1\.0 dBFS/gi,"delivery target of -1.0 dBTP")
  .replace(/\u2022/g,"-")
  .replace(/\u00a0/g," ")
  .replace(/\u20a6/g,"NGN ")
  .replace(/Vocal-band activity proxy:\s*([\d.]+)% of analy[sz]ed windows; inferred from [^.]+/gi,"Vocal-like activity spans $1% of the arrangement.")
  .replace(/F0 median\s*([\d.]+)\s*Hz\s*is a periodicity candidate, not a validated singer pitch/gi,"Median register estimate: $1 Hz; confirm vocal identity by listening.")
  .replace(/HEURISTIC_SIGNAL_DERIVED/gi,"Signal-derived estimate")
  .replace(/F0 candidate range/gi,"register estimate range")
  .replace(/periodicity candidate/gi,"register estimate")
  .replace(/[–—]/g,"-")
  .replace(/[‘’]/g,"\'")
  .replace(/[“”]/g,'"')
  .replace(/[^\u0000-\u00ff]/gu,"?");
}
export function normalizePublicPdfText(value:string):string {
 const repaired=value
  .replace(/\bg\.\s*(?=Vocal presence\b)/gi,"")
  .replace(/1\.33\?\s*kHz/gi,"1.33 kHz")
  .replace(/\bNov\?\s*(?=\d)/gi,"Nov ")
  .replace(/\bsupported\.5\b,?/gi,"supported,")
  .replace(/([A-Za-z])\?([A-Za-z])/g,"$1-$2")
  .replace(/\?(?=\s+[A-Z])/g,".");
 return normalizePdfText(sanitizePublicReportText(repaired));
}
function drawPublicText(page:PDFPage,value:string,options:Parameters<PDFPage["drawText"]>[1]):void {
 const safe=normalizePublicPdfText(value);
 if(safe)page.drawText(safe,options);
}
const str=(v:unknown,fallback="Not supplied")=>typeof v==="string"&&v.trim()?normalizePdfText(v.trim()):typeof v==="number"&&Number.isFinite(v)?String(v):fallback;
const arr=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
function applyHumanArrangementReview(record:Record<string,unknown>,sections:unknown[]):unknown[]{
 const review=rec(record.humanArrangementReview);
 if(review.source!=="USER_REVIEW"||review.status!=="CONFIRMED"||
  !["terminal_sections","section_intervals"].includes(String(review.scope??"")))return sections;
 const reviewed=arr(review.sections).map(value=>rec(value)).filter(section=>
  typeof section.label==="string"&&finite(section.startSeconds)&&finite(section.endSeconds)&&Number(section.endSeconds)>Number(section.startSeconds)
 );
 if(!reviewed.length)return sections;
 const reason=str(review.reason,"Terminal section roles supplied by human listening review; not inferred by DSP.");
 const orderedReview=[...reviewed].sort((left,right)=>Number(left.startSeconds)-Number(right.startSeconds));
 const sectionEnd=Math.max(0,...sections.map(value=>Number(rec(value).endSeconds??rec(value).endSec)).filter(Number.isFinite));
 const lastReviewed=orderedReview[orderedReview.length-1];
 const priorReviewed=orderedReview[orderedReview.length-2];
 const isReviewedEnding=review.scope==="terminal_sections"&&orderedReview.length>=2&&
  String(priorReviewed?.label??"").toLowerCase()==="final chorus"&&
  String(lastReviewed?.label??"").toLowerCase()==="outro"&&
  Number(lastReviewed?.endSeconds)>=sectionEnd-3;
 if(!isReviewedEnding){
  return sections.map(value=>{
   const section=rec(value),start=Number(section.startSeconds??section.startSec),end=Number(section.endSeconds??section.endSec);
   const match=orderedReview.map(candidate=>{
    const candidateStart=Number(candidate.startSeconds),candidateEnd=Number(candidate.endSeconds);
    const overlap=Math.max(0,Math.min(end,candidateEnd)-Math.max(start,candidateStart));
    const coverage=overlap/Math.max(end-start,candidateEnd-candidateStart);
    return {candidate,coverage,exact:Math.abs(start-candidateStart)<=3&&Math.abs(end-candidateEnd)<=3};
   }).filter(item=>item.exact||item.coverage>=0.7).sort((a,b)=>Number(b.exact)-Number(a.exact)||b.coverage-a.coverage)[0]?.candidate;
   if(!match)return value;
   const rejected=String(match.decision??"").toLowerCase()==="reject";
   const reviewedLabel=rejected?"Section":String(match.label);
   return {...section,label:reviewedLabel,displayLabel:reviewedLabel,role:reviewedLabel,
    provisional:rejected,abstained:rejected,confidence:rejected?0.25:1,status:"HUMAN_REVIEWED",
    ruleFired:"USER_LISTENING_REVIEW",reason:str(match.note,reason),
    humanReviewSource:"USER_REVIEW",humanReviewAuditId:review.auditId,
    ...(match.decisionId?{humanReviewDecisionId:match.decisionId}:{})};
  });
 }
 const terminalStart=Math.min(...orderedReview.map(section=>Number(section.startSeconds)));
 const retained=sections.flatMap(value=>{
  const section=rec(value),start=Number(section.startSeconds??section.startSec),end=Number(section.endSeconds??section.endSec);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=terminalStart)return [];
  // A near-boundary inferred terminal role can duplicate and then merge with the
  // reviewed role (e.g. inferred Final Chorus at 159.000 vs reviewed 159.289).
  // Drop that short overlap instead of moving the human-reviewed onset.
  if(start>=terminalStart-0.75)return [];
  if(end<=terminalStart)return [value];
  // Earlier measured material is retained, but clipped at the reviewed boundary.
  return [{...section,endSeconds:terminalStart,endSec:terminalStart}];
 });
 const reviewedSections=orderedReview.map(section=>({
  ...section,label:String(section.label),displayLabel:String(section.label),role:String(section.label),
  provisional:false,abstained:false,confidence:1,status:"HUMAN_REVIEWED",
  ruleFired:"USER_LISTENING_REVIEW",reason,humanReviewSource:"USER_REVIEW",humanReviewAuditId:review.auditId
 }));
 return [...retained,...reviewedSections].sort((left,right)=>
  Number(rec(left).startSeconds??rec(left).startSec)-Number(rec(right).startSeconds??rec(right).startSec)
 );
}
function arrangementSectionsFrom(value:unknown):unknown[]{
 const record=rec(value),arrangement=rec(record.arrangementAnalysis),canonical=arr(arrangement.sections);
 const hasCanonicalSectionMap=Array.isArray(arrangement.sections);
 const source=hasCanonicalSectionMap?canonical:arr(record.inferredSections);
 if(!source.length)return [];
 const normalized=canonical.length?canonical.map((value,index)=>{
  const section=rec(value),humanReviewed=String(section.status??"").toUpperCase()==="HUMAN_REVIEWED"&&
   section.humanReviewSource==="USER_REVIEW"&&!!str(section.humanReviewAuditId,"");
  const abstained=section.abstained===true||String(section.status??"").toUpperCase()==="ABSTAINED";
  const humanLabel=str(section.label,str(section.displayLabel,"")).trim();
  const humanRejected=humanReviewed&&section.abstained===true&&/^(?:Section(?:\s+\d+)?|Unknown(?:\s+\d+)?)$/i.test(humanLabel);
  return {...section,
   label:str(section.label,str(section.displayLabel,str(section.role,"Section "+(index+1)))),
   startSeconds:section.startSeconds??section.startSec,
   endSeconds:section.endSeconds??section.endSec,
   provisional:humanReviewed?humanRejected:true,
   ruleFired:str(section.ruleFired,humanReviewed?"USER_LISTENING_REVIEW":"ENERGY_FIRST_SECTION_ANALYSIS"),
   reason:str(section.reason,abstained?"Energy-first analyzer abstained on this section.":humanReviewed?"Section role supplied by human listening review.":"Energy, spectral novelty and recurrence support a provisional section boundary."),
   confidence:finite(section.confidence)?section.confidence:humanReviewed?1:0.25,
   status:humanReviewed?"HUMAN_REVIEWED":abstained?"ABSTAINED":"PROVISIONAL",
   abstained:humanReviewed?humanRejected:abstained,
  };
 }):source.map(value=>{
  const section=rec(value);
  const humanReviewed=String(section.status??"").toUpperCase()==="HUMAN_REVIEWED"&&
   section.humanReviewSource==="USER_REVIEW"&&!!str(section.humanReviewAuditId,"");
  const humanLabel=str(section.label,str(section.displayLabel,"")).trim();
  const humanRejected=humanReviewed&&section.abstained===true&&/^(?:Section(?:\s+\d+)?|Unknown(?:\s+\d+)?)$/i.test(humanLabel);
  return {...section,startSeconds:section.startSeconds??section.startSec,endSeconds:section.endSeconds??section.endSec,
   ...(humanReviewed?{status:"HUMAN_REVIEWED",provisional:humanRejected,abstained:humanRejected}: {})};
 });
 // Keep signal-derived role hypotheses separate from canonical boundary
 // labels. Only a user review tied to this audit may publish a musical role.
 return applyHumanArrangementReview(record,normalized).filter((value): value is object => value !== null && typeof value === "object");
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
 if(analysis.vocalConfidenceStatus==="CONFIRMED")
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
 if(/^pre[ -]?chorus$/i.test(label))return "Pre-Chorus";
 if(/^chorus$/i.test(label))return "Chorus";
 if(/^bridge$/i.test(label))return "Bridge";
 return label.replace(/^final chorus$/i,"Final Chorus");
}
function isRecognizedArrangementLabel(label:string):boolean{
 return /^(?:intro|opening|verse(?:\s+\d+)?|pre[ -]?chorus|pre[ -]?hook|chorus(?:\s+\d+)?|post[ -]?(?:chorus|hook)|final chorus|hook|refrain|bridge|middle[ -]?eight|instrumental|interlude|ostinato|solo|breakdown|build|drop|break|outro|ending|closing|coda|unclassified)$/i.test(label.trim());
}
function hasHumanReviewedFinalChorusOutro(sections:Array<Record<string,unknown>>,reviewValue?:unknown):boolean{
 const review=rec(reviewValue),reviewed=arr(review.sections).map(value=>rec(value));
 const reviewedEnding=reviewed.slice(-2);
 // The merged review is identity/duration-checked before it reaches this helper.
 // Keep its terminal correction visible even when earlier machine labels abstain.
 const explicitReview=review.source==="USER_REVIEW"&&review.status==="CONFIRMED"&&review.scope==="terminal_sections"&&
  !!str(review.auditId,"")&&reviewedEnding.length===2&&
  String(reviewedEnding[0]?.label??"")==="Final Chorus"&&String(reviewedEnding[1]?.label??"")==="Outro"&&
  finite(reviewedEnding[0]?.startSeconds)&&finite(reviewedEnding[0]?.endSeconds)&&
  finite(reviewedEnding[1]?.startSeconds)&&finite(reviewedEnding[1]?.endSeconds)&&
  Number(reviewedEnding[1]?.endSeconds)>Number(reviewedEnding[1]?.startSeconds);
 if(explicitReview)return true;
 if(sections.length<2)return false;
 const ending=sections.slice(-2);
 // Trust persisted review provenance rather than a hard-coded allow-list of
 // historical audit IDs, so new uploads receive the same review treatment.
 return ending[0]?.label==="Final Chorus"&&ending[1]?.label==="Outro"&&
  ending.every(section=>String(section.status??"").toUpperCase()==="HUMAN_REVIEWED"&&String(section.humanReviewAuditId??"").trim().length>0);
}
function hasUsableArrangementSequence(sections:Array<Record<string,unknown>>):boolean{
 // A reportable arrangement is first a measured timeline, not a set of
 // confident semantic role names. Preserve multiple measured intervals even
 // when roles abstain. Also preserve the detector's explicit full-track
 // abstention as one neutral interval so the report can state what was measured
 // and why no internal section boundary was asserted.
 const measuredIntervals=sections.every(section=>
  finite(section.startSeconds)&&finite(section.endSeconds)&&Number(section.endSeconds)>Number(section.startSeconds)
 );
 if(!measuredIntervals)return false;
 if(sections.length>=2)return true;
 const only=sections[0];
 return Boolean(only && Number(only.startSeconds)===0 && only.abstained===true
  && only.status==="ABSTAINED"
  && ["SECTION_BOUNDARY_EVIDENCE_INSUFFICIENT","ENERGY_CONTRAST_BELOW_MINIMUM"].includes(str(only.ruleFired,"")));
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
  const rawLabel=String(item.label??item.displayLabel??"").trim();
  const displayLabel=str(item.displayLabel,"").trim();
  const neutralSection=/^\d+$/.test(rawLabel)||/^section(?:\s+\d+)?$/i.test(rawLabel);
  const candidateLabel=str(item.candidateRole,"").trim();
  const effectiveLabel=neutralSection?(candidateLabel||displayLabel||rawLabel):rawLabel;
  const recognized=isRecognizedArrangementLabel(effectiveLabel)||neutralSection;
  const localExtension=!!effectiveLabel&&!recognized;
  const evidenceComplete=!!str(item.ruleFired,"")&&!!str(item.reason,"")&&finite(item.confidence)&&!!str(item.status,"");
  // Keep unknown local song-form terms as extensions, but require a human
  // listening review before treating them as established musical roles.
  return validInterval&&(recognized||localExtension)&&(evidenceComplete||item.provisional===true||localExtension);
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
  const humanReviewed=String(item.status??"").toUpperCase()==="HUMAN_REVIEWED"&&
   item.humanReviewSource==="USER_REVIEW"&&!!str(item.humanReviewAuditId,"");
  const sourceLabel=str(item.label,str(item.displayLabel,"")).trim();
  const humanRejected=humanReviewed&&item.abstained===true&&/^(?:Section(?:\s+\d+)?|Unknown(?:\s+\d+)?)$/i.test(sourceLabel);
  const neutralSection=/^\d+$/.test(sourceLabel)||/^section(?:\s+\d+)?$/i.test(sourceLabel);
  const localExtensionLabel=neutralSection?str(item.candidateRole,str(item.displayLabel,sourceLabel)).trim():sourceLabel;
  const localNeutralLabel=/^\d+$/.test(localExtensionLabel)||/^section(?:\s+\d+)?$/i.test(localExtensionLabel)||/^unknown(?:\s+\d+)?$/i.test(localExtensionLabel);
  const localSongFormExtension=!!localExtensionLabel&&!localNeutralLabel&&!isRecognizedArrangementLabel(localExtensionLabel);
  const localExtensionReviewRequired=localSongFormExtension&&!humanReviewed;
  if(localSongFormExtension&&humanReviewed){
   return {...item,label:localExtensionLabel,displayLabel:localExtensionLabel,localSongFormExtension:true,
    localExtensionReviewRequired:false,abstained:false,provisional:false};
  }
  if(localExtensionReviewRequired){
   const boundaryLabel=neutralSection?sourceLabel:"Section "+(index+1);
   return {...item,label:boundaryLabel,displayLabel:boundaryLabel,candidateRole:localExtensionLabel,status:"REVIEW_REQUIRED",
    localSongFormExtension:true,localExtensionReviewRequired:true,provisional:true,abstained:false,
    ruleFired:str(item.ruleFired,"LOCAL_SONG_FORM_EXTENSION"),
    reason:"Unrecognized local song-form term retained as a listening-review hypothesis; the displayed section label identifies its boundary only."};
  }
  if(humanReviewed)return {
   ...item,
   status:"HUMAN_REVIEWED",
   // Accepted corrections supersede stale machine flags; explicit human
   // rejections remain neutral and abstained rather than becoming role claims.
   abstained:humanRejected,
   provisional:humanRejected,
  };
  const abstained=item.abstained===true||
   String(item.status??"").toUpperCase()==="ABSTAINED"||
   (finite(item.confidence)&&Number(item.confidence)<0.63);
  const suppliedBoundary=[item.label,item.displayLabel].find(value=>{
   if(typeof value!=="string")return false;
   const match=value.trim().match(/^section\s+(\d+)$/i);
   return !!match&&Number(match[1])===index+1;
  });
  const neutralLabel=typeof suppliedBoundary==="string"?suppliedBoundary.trim():"Section "+(index+1);
  const roleHypothesis=[item.candidateRole,item.role,neutralSection?item.displayLabel:item.label,sourceLabel]
   .find(value=>typeof value==="string"&&!!value.trim()&&!/^\d+$/.test(value.trim())
    &&!/^(?:\d+|section(?:\s+\d+)?|unknown(?:\s+\d+)?|unclassified)$/i.test(value.trim()));
  const workingRole=typeof roleHypothesis==="string"?roleHypothesis.trim():"";
  // Boundaries remain neutral regardless of machine role confidence. Keep the
  // model's hypothesis and its status in separate fields for listening review.
  if(abstained)return {
   ...item,
   label:neutralLabel,
   displayLabel:neutralLabel,
   ...(workingRole?{candidateRole:workingRole,candidateRoleStatus:"ABSTAINED"}:{}),
   status:"ABSTAINED",
   abstained:true,
   provisional:true,
  };
  return {
   ...item,
   label:neutralLabel,
   displayLabel:neutralLabel,
   ...(workingRole?{candidateRole:workingRole,candidateRoleStatus:"PROVISIONAL"}:{}),
   status:"PROVISIONAL",
   abstained:false,
   provisional:true,
  };
 });
 const merged:Array<Record<string,unknown>>=[];
 for(const item of sorted){
  const rawLabel=str(item.label,""),displayLabel=str(item.displayLabel,"");
  const genericLabel=!rawLabel||/^section(?:\s+\d+)?$/i.test(rawLabel)||/^unknown(?:\s+\d+)?$/i.test(rawLabel);
  const suppliedNeutral=genericLabel?(displayLabel||rawLabel):"";
  const label=genericLabel&&/^section\s+\d+$/i.test(suppliedNeutral.trim())
   ?suppliedNeutral.trim()
   :normalizeArrangementLabel(genericLabel?(displayLabel||rawLabel):rawLabel,merged.length),previous=merged[merged.length-1];
  const start=Math.max(0,Number(item.startSeconds)),end=Number(item.endSeconds);
  // Preserve source timestamps. The annotation contract requires overlaps to be
  // visible as review conflicts, never silently clipped into false precision.
  if(end<=start)continue;
  const boundaryConflict=Boolean(previous&&start<Number(previous.endSeconds)-0.001);
  if(previous&&boundaryConflict){
   previous.boundaryConflict=true;
   previous.boundaryReviewRequired=true;
  }
  const previousRole=previous?str(previous.candidateRole,"").trim():"";
  const currentRole=str(item.candidateRole,"").trim();
  const roleFamily=(value:string)=>value.toLowerCase().replace(/\s+\d+$/,"").trim();
  const sameRoleFamily=Boolean(previousRole&&currentRole&&roleFamily(previousRole)===roleFamily(currentRole));
  const sameRoleLabel=Boolean(previousRole&&currentRole&&
   normalizeArrangementLabel(previousRole).toLowerCase()===normalizeArrangementLabel(currentRole).toLowerCase());
  const previousIsVerse=/^Verse(?:\s+\d+)?$/i.test(previousRole);
  const currentIsVerse=/^Verse(?:\s+\d+)?$/i.test(currentRole);
  const previousRepeatIndex=previous?.repeatIndex??previous?.repeat_index;
  const currentRepeatIndex=item.repeatIndex??item.repeat_index;
  const explicitRepeatedOccurrence=Boolean(previous&&sameRoleFamily&&
   previousRepeatIndex!==undefined&&currentRepeatIndex!==undefined&&
   Number(previousRepeatIndex)!==Number(currentRepeatIndex));
  const adjacentVerseContinuation=Boolean(previous&&previousIsVerse&&currentIsVerse&&
   start-Number(previous.endSeconds)<=1.5&&!explicitRepeatedOccurrence);
  const adjacentDuplicateRole=Boolean(previous&&sameRoleLabel&&!explicitRepeatedOccurrence&&
   start-Number(previous.endSeconds)<=1.5);
  // Merge using the internal role hypothesis, never the neutral public label.
  // Otherwise unrelated Section N boundaries can collapse together, while
  // split adjacent Verse blocks remain duplicated after role separation.
  if(previous&&(adjacentDuplicateRole||adjacentVerseContinuation)){
   previous.endSeconds=Math.max(Number(previous.endSeconds),end);
   if(adjacentVerseContinuation){
    previous.mergedSubsectionCount=(finite(previous.mergedSubsectionCount)?Number(previous.mergedSubsectionCount):1)+1;
    previous.reason="Adjacent verse-like blocks were merged into one continuous verse; confirm the boundary by listening.";
   }
  }else merged.push({...item,...(boundaryConflict?{boundaryConflict:true,boundaryReviewRequired:true}:{}),index:merged.length+1,startSeconds:start,endSeconds:end,label});
 }
 // A machine Pre-Chorus must hand directly into a Chorus. Human-reviewed
 // annotations retain authority and are not rewritten by this structural guard.
 for(let index=0;index<merged.length;index++){
  const item=merged[index]!;
  const humanReviewed=item.status==="HUMAN_REVIEWED"&&item.humanReviewSource==="USER_REVIEW"&&!!str(item.humanReviewAuditId,"");
  const roleLabel=str(item.candidateRole,str(item.label,""));
  if(/^pre[ -]?chorus$/i.test(roleLabel)&&!humanReviewed){
   const nextItem=merged[index+1];
   const nextLabel=nextItem?str(nextItem.candidateRole,str(nextItem.label,"")):"";
   if(!/^Chorus(?:\s+\d+)?$/i.test(nextLabel)&&!/^Final Chorus$/i.test(nextLabel)){
    const neutralLabel="Section "+(index+1);
    item.candidateRole="Pre-Chorus";item.candidateRoleStatus="ABSTAINED";
    item.label=neutralLabel;
    item.displayLabel=neutralLabel;
    item.status="ABSTAINED";
    item.abstained=true;
    item.provisional=true;
    item.confidence=0.25;
    item.ruleFired="PRE_CHORUS_HANDOFF_NOT_CONFIRMED";
    item.reason="A Pre-Chorus label requires a direct hand-off into a Chorus; this sequence does not support that role.";
   }
  }
 }
 // "Final Chorus" is a singular terminal designation. Assessment prose or
 // upstream classifiers can occasionally repeat it on earlier refrain-like
 // sections; preserve the last occurrence and demote earlier ones to numbered
 // Chorus sections so the timeline and A&R arrangement arc share one canonical role.
 const finalChorusIndexes=merged.map((item,index)=>str(item.candidateRole,str(item.label,""))==="Final Chorus"?index:-1).filter(index=>index>=0);
 const finalChorusIndex=finalChorusIndexes.at(-1)??-1;
 const finalCandidateIsTerminal=finalChorusIndex>=0&&finalChorusIndex>=merged.length-2&&
  (finalChorusIndex===merged.length-1||/^(?:Outro|Ending|Coda)$/i.test(str(merged[finalChorusIndex+1]?.candidateRole,str(merged[finalChorusIndex+1]?.label,""))));
 const hasEarlierChorus=finalChorusIndex>=0&&merged.slice(0,finalChorusIndex)
  .some(item=>/^Chorus(?:\s+\d+)?$/i.test(str(item.candidateRole,str(item.label,""))));
 for(let index=0;index<merged.length;index++){
  const item=merged[index]!;
  const humanReviewedFinal=item.status==="HUMAN_REVIEWED"&&item.humanReviewSource==="USER_REVIEW"&&!!str(item.humanReviewAuditId,"");
  if(str(item.candidateRole,str(item.label,""))==="Final Chorus"&&!humanReviewedFinal&&!(index===finalChorusIndex&&finalCandidateIsTerminal&&hasEarlierChorus)){
   item.candidateRole="Chorus";item.candidateRoleStatus="PROVISIONAL";
  }
 }
 // Enforce conservative role limits after the measured timeline has been normalized.
 // Human-reviewed labels retain authority; machine hypotheses must not multiply song-form roles.
 const totalDuration=Math.max(0,...merged.map(item=>Number(item.endSeconds)).filter(Number.isFinite));
 const maxTerminalRoleDuration=Math.min(45,totalDuration*.4),maxIntroRoleDuration=45;
 const isHumanReviewed=(item:Record<string,unknown>)=>{
  const label=str(item.label,""),roleStatus=String(item.roleStatus??"").toUpperCase(),candidateStatus=String(item.candidateRoleStatus??"").toUpperCase();
  const neutralRole=roleStatus==="UNASSIGNED"||candidateStatus==="PROVISIONAL"||candidateStatus==="ABSTAINED"||/^(?:unassigned|unknown|neutral|unclassified|section(?:\s+\d+)?)$/i.test(label);
  return !neutralRole&&item.status==="HUMAN_REVIEWED"&&item.humanReviewSource==="USER_REVIEW"&&!!str(item.humanReviewAuditId,"");
 };
 const demoteRole=(item:Record<string,unknown>,index:number,ruleFired:string,reason:string)=>{
  const neutralLabel="Section "+(index+1),rejectedRole=str(item.candidateRole,str(item.label,"")).trim();
  item.label=neutralLabel;item.displayLabel=neutralLabel;
  if(rejectedRole&&!/^section(?:\s+\d+)?$/i.test(rejectedRole)){item.candidateRole=rejectedRole;item.candidateRoleStatus="ABSTAINED";}
  item.status="ABSTAINED";item.abstained=true;
  item.provisional=true;item.confidence=0.25;item.ruleFired=ruleFired;item.reason=reason;
 };
 for(let index=0;index<merged.length;index++){
  const item=merged[index]!;
  if(!/^(?:Intro|Opening)$/i.test(str(item.candidateRole,str(item.label,"")))||isHumanReviewed(item))continue;
  const introDuration=Number(item.endSeconds)-Number(item.startSeconds);
  if(index!==0||Number(item.startSeconds)>1.5||introDuration>maxIntroRoleDuration){
   demoteRole(item,index,"INTRO_ROLE_NOT_SUPPORTED","An Intro must be a supported opening interval within the conservative opening-duration limit; unsupported opening-role hypotheses remain measured neutral sections.");
  }
 }
 let verseOccurrences=0;
 for(let index=0;index<merged.length;index++){
  const item=merged[index]!;
  if(/^Verse(?:\s+\d+)?$/i.test(str(item.candidateRole,str(item.label,"")))){
   verseOccurrences++;
   if(verseOccurrences>3&&!isHumanReviewed(item)){
    demoteRole(item,index,"VERSE_OCCURRENCE_CAP_REACHED","Additional verse-like intervals are retained as measured sections; a fourth or later Verse role requires independent listening confirmation.");
   }
  }
 }
 for(let index=0;index<merged.length;index++){
  const item=merged[index]!,label=str(item.candidateRole,str(item.label,""));
  if(!/^(?:Outro|Ending|Closing|Coda)$/i.test(label)||isHumanReviewed(item))continue;
  const previous=merged[index-1];
  const followsChorus=!!previous&&/^(?:Chorus(?:\s+\d+)?|Final Chorus)$/i.test(str(previous.candidateRole,str(previous.label,"")))
   &&Math.abs(Number(item.startSeconds)-Number(previous.endSeconds))<=1.5;
  const terminal=index===merged.length-1;
  const duration=Number(item.endSeconds)-Number(item.startSeconds);
  if(!terminal||!followsChorus||duration>maxTerminalRoleDuration){
   demoteRole(item,index,"OUTRO_HANDOFF_NOT_SUPPORTED","A machine Outro requires a short terminal interval immediately following a supported Chorus or Final Chorus; the measured interval is retained without an unsupported song-form label.");
  }
 }
 // Rebuild both the internal role sequence and the public boundary sequence
 // chronologically. candidateRole must not retain stale source suffixes after
 // the displayed role has been normalized (Verse 7 -> Verse 2, Chorus 8 -> Chorus 2).
 const canonical=renumberArrangementSectionLabels(merged);
 const canonicalRoleCandidates=renumberArrangementSectionLabels(merged.map(item=>{
  const humanReviewed=item.status==="HUMAN_REVIEWED"&&item.humanReviewSource==="USER_REVIEW"&&!!str(item.humanReviewAuditId,"");
  const candidate=humanReviewed?"":str(item.candidateRole,str(item.label,""));
  return {label:candidate,displayLabel:candidate};
 }));
 const withCanonicalCandidates=canonical.map((item,index)=>{
  const humanReviewed=item.status==="HUMAN_REVIEWED"&&item.humanReviewSource==="USER_REVIEW"&&!!str(item.humanReviewAuditId,"");
  return !humanReviewed&&typeof item.candidateRole==="string"
   ?{...item,candidateRole:canonicalRoleCandidates[index]?.label??item.candidateRole}
   :item;
 });
 // Apply the public boundary/role split only after role-sequence validation.
 // This keeps Intro, Pre-Chorus, Final Chorus and Outro guardrails effective.
 return separateUnreviewedArrangementRoles(withCanonicalCandidates).map((item,index)=>({...item,index:index+1}));
}
export function buildArrangementSectionStatusLabel(value:unknown):string{
 const section=rec(value),status=String(section.status??"").toUpperCase();
 const label=str(section.label,"");
 const candidateStatus=String(section.candidateRoleStatus??"").toUpperCase();
 const neutralRole=section.roleStatus==="UNASSIGNED"||candidateStatus==="PROVISIONAL"||candidateStatus==="ABSTAINED"||/^(?:Section(?:\s+\d+)?|Unknown(?:\s+\d+)?|Unclassified)$/i.test(label);
 const humanReviewed=status==="HUMAN_REVIEWED"&&section.humanReviewSource==="USER_REVIEW"&&!!str(section.humanReviewAuditId,"");
 if(humanReviewed&&(section.abstained===true||neutralRole))return "REVIEWED · ROLE UNASSIGNED";
 if(humanReviewed)return "HUMAN REVIEWED";
 if(section.localExtensionReviewRequired===true||status==="REVIEW_REQUIRED")return "LOCAL REVIEW";
 if(neutralRole)return "ROLE UNASSIGNED";
 if(status==="ABSTAINED"||section.abstained===true)return "ROLE UNASSIGNED";
 if(status==="PROVISIONAL"||candidateStatus==="PROVISIONAL")return "PENDING HUMAN REVIEW";
 return "ROLE UNASSIGNED";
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
   const humanReviewedBoundary=[sections[index],section].every(item=>String(item?.status??"").toUpperCase()==="HUMAN_REVIEWED"&&item?.humanReviewSource==="USER_REVIEW"&&!!str(item?.humanReviewAuditId,""));
   const humanReviewProvenance=humanReviewedBoundary?{
    ruleFired:"USER_LISTENING_REVIEW",evidenceRef:"user-review:terminal-sections",status:"HUMAN_REVIEWED",
    reason:"The section roles and this boundary reflect human listening review; measured energy values remain separate signal evidence."
   }:{};
   return matched?{...matched,...humanReviewProvenance,id:"T"+(index+1),timestampSeconds:boundary,fromLabel,toLabel}
    :{id:"T"+(index+1),timestampSeconds:boundary,fromLabel,toLabel,
      reason:"Provisional section boundary; transition novelty was not separately persisted.",
      ruleFired:"SECTION_BOUNDARY_DERIVED",status:"PROVISIONAL",...humanReviewProvenance};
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
 const sentences=clean.match(/(?:[^.!?…]|\.(?=\d))+[.!?…]+/g)??[clean];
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
 const lines=wrap(value,font,size,width);lines.forEach((line,i)=>drawPublicText(page,line,{x,y:y-i*lineHeight,size,font,color}));return lines.length*lineHeight;
}
function isResolvedKeyLabel(value:unknown):boolean{
 if(typeof value!=="string"||!value.trim())return false;
 return !/^(?:n\s*\/\s*d|not determined|unavailable|unknown|possible|provisional|candidate)\b/i.test(value.trim());
}
export function buildRecordingOverviewKeyLabel(data:ReportV2Data):string{
 const resolution=rec(data.tonalResolution);
 const review=rec(resolution.humanReview);
 if(review.source==="operator_review"&&review.tonic&&(review.mode==="major"||review.mode==="minor"))
  return String(review.tonic)+" "+String(review.mode)+" · human-reviewed"+(review.relativeMinor?" · relative minor "+String(review.relativeMinor)+" minor":"");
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
 if(!hasSubmittedMasterAudio(evidence,audio))return dspOnly?"Not measured":"Not analysed";
 const harmonic=rec(audio.harmonicFeatures);
 const resolution=rec(data.tonalResolution??input.tonalResolution??harmonic.tonalResolution??audio.tonalResolution);
 const review=rec(resolution.humanReview);
 if(review.source==="operator_review"&&str(review.tonic,"")&&(review.mode==="major"||review.mode==="minor"))
  return str(review.tonic,"")+" "+String(review.mode)+" · human-reviewed";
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
  .replace(/\b(?:possible|provisional|candidate)\s+[A-G](?:#|b)?\s+(?:major|minor)(?:\s+tonal cent(?:er|re))?(?:\s*\(\d+% window agreement\))?/gi,"key not measured (DSP link only; no uploaded master audio)");
 let result=value;
 if(/review pulse/i.test(tempo)){
  const bpm=tempo.replace(/\s*·\s*review pulse/i,"");
  result=result.replace(/\btempo(?: and confidence)? (?:is )?(?:not confirmed|unconfirmed|could not be determined|unavailable)[^.]*\.?/gi,"Measured tempo signal: "+tempo+".");
  result=result.replace(/\b\d+(?:\.\d+)?\s*BPM\s+(?:candidate tempo|candidate)\b/gi,bpm);
 }
 if(key!=="Not measured"&&key!=="Key pending"&&!/·\s*provisional$/i.test(key)){
  const keyPattern=/\b(?:possible|provisional)\s+([A-G](?:#|b)?\s+(?:major|minor))(?:\s+tonal cent(?:er|re))?(?:\s*\(\d+% window agreement\))?/gi;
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
  const candidateSentence="The measured "+phrase+" remains provisional; it is not a confirmed tempo.";
  result=result.replace(/(?:tempo(?: and (?:confidence|reliability))? metrics?|tempo)\s+(?:is\s+)?(?:not confirmed|unconfirmed|undetermined|not determined|not established|could not be fully determined|could not be determined(?: definitively)?|unavailable)[^.]*\.?/gi,candidateSentence);
  result=result.replace(new RegExp(escaped+"\s+remains possible","gi"),phrase+" remains provisional");
  result=result.replace(/without confirmed tempo markers/gi,"with the measured "+phrase);
  result=result.replace(/rhythm-based curation parameters temporarily unverified/gi,"rhythm-based curation should treat "+phrase+" as provisional");
  result=result.replace(/unstable provisional tempos|provisional tempo ambiguities/gi,phrase);
 }
 if(resolution.status==="PROVISIONAL"){
  const selected=resolution.tonic&&resolution.mode?String(resolution.tonic)+" "+String(resolution.mode):"";
  if(selected){
   const provisionalPhrase="provisional "+selected+" tonal centre"+agreement;
   result=result.split("possible "+selected+" tonal centre"+agreement).join(provisionalPhrase);
   result=result.split("provisional "+selected+" tonal centre"+agreement).join(provisionalPhrase);
   result=result.split("possible "+selected).join("provisional "+selected);
   result=result.split("provisional "+selected).join("provisional "+selected);
   result=result.split(selected+" · provisional").join(provisionalPhrase);
  }
  const leadStart=result.indexOf("Leading key candidate:");
  const noKeyEnd=leadStart>=0?result.indexOf("No single key is assigned",leadStart):-1;
  if(leadStart>=0&&noKeyEnd>=0){
   const end=noKeyEnd+"No single key is assigned".length;
   result=result.slice(0,leadStart)+(selected?"Selected provisional key: "+selected+"; no confirmation is claimed.":"Key pending; no single key is assigned.")+result.slice(end);
  }
  result=result.replace(/close alternative:\s*[A-G](?:#|b)?\s+(?:major|minor)\.?/gi,"");
 }
 if(/^(?:Possible|Provisional):/i.test(key)){
  const keyName=key.replace(/^(?:Possible|Provisional):\s*/i,"").trim();
  const escapedKey=escapeRegex(keyName);
  const phrase="provisional "+keyName+" tonal centre"+agreement;
  const keySentence="The "+phrase+" remains a candidate, not a confirmed key.";
  result=result.replace(new RegExp("(?:possible|provisional)\s+"+escapedKey+"(?:\s+tonal cent(?:er|re))?(?:\s*\\(\\d+% window agreement\\))?","gi"),phrase);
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
 const keyReview=rec(resolution.humanReview);
 const keyHumanReviewed=keyReview.source==="operator_review"&&Boolean(str(keyReview.tonic,""))
  &&(keyReview.mode==="major"||keyReview.mode==="minor");
 const keyStatus=keyRaw==="Not measured"?"NOT MEASURED":keyHumanReviewed?"HUMAN REVIEWED":resolution.status==="CONFIRMED"?"CONFIRMED":resolution.status==="PROVISIONAL"||hasReportableKeyCandidates({...audio,tonalResolution:resolution})?"CANDIDATE":isResolvedKeyLabel(data.key.value)?"CONFIRMED":"NOT ANALYSED";
 const keyDisplay=!hasMasterAudio?(dspOnly?"Not measured":"Not analysed"):keyRaw==="Not measured"||keyRaw==="Unavailable"||keyRaw==="Not determined"?keyRaw:keyStatus==="HUMAN REVIEWED"?keyBase:keyStatus==="CONFIRMED"?"Confirmed: "+keyBase:keyStatus==="CANDIDATE"?keyBase.replace(/\s*·\s*(?:candidate|provisional)$/i,"")+" · provisional":"Not analysed";
 const signed=(value:unknown)=>finite(value)?(value>0?"+":"")+value.toFixed(1):null;
 const energyLufs=String(data.energy.value??"").match(/Integrated loudness\s+([+-]?\d+(?:\.\d+)?)\s*LUFS/i)?.[1];
 const measuredLufs=hasMasterAudio?(energyLufs!==undefined?Number(energyLufs):audio.loudnessLufs):null;
 const lufs=hasMasterAudio&&finite(measuredLufs)?(measuredLufs===0?"0.0":"-"+Math.abs(measuredLufs).toFixed(1))+" LUFS":null;
 const signalMetrics=[
  hasMasterAudio&&finite(audio.rmsLevelDbfs)?"RMS "+signed(audio.rmsLevelDbfs)+" dBFS":null,
  hasMasterAudio&&finite(audio.truePeakDbfs)?"True peak "+signed(audio.truePeakDbfs)+" dBTP":null,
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
 const evidence=rec(input.evidence),audio=rec(input.sonicDna),hasMasterAudio=hasSubmittedMasterAudio(evidence,audio),dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??"")),data=adaptReportV2(input);
 const suppliedGenre=str(evidence.genre,"").trim();
 const genreSource=str(rec(evidence.fieldProvenance).genre,str(evidence.genreSource,"")).trim();
 const lane=suppliedGenre&&/^(?:user|user_supplied|operator|artist_supplied|spotify|apple_music|tidal|deezer|musicbrainz)$/i.test(genreSource)?suppliedGenre:"";
 const laneContext=lane?" Supplied recording genre cue: "+lane+".":"";
 let cursor=0;
 const duration=hasMasterAudio&&finite(audio.durationSeconds)&&audio.durationSeconds>0?audio.durationSeconds:null;
 const vocalPageData=rec(input.vocalAndSectionPageData),persistedVocal=rec(audio.vocalArrangementAnalysis),legacyVocal=rec(audio.vocalFeatures);
 const measuredModel=buildPage8EnergyContourModel(input);
 const measuredSeries:TimedPoint[]=measuredModel.original.points.filter(point=>finite(point.timeSeconds)).map(point=>({timeSeconds:Number(point.timeSeconds),value:point.energy}));
 // An optional caller-provided chart projection is usable only when the
 // persisted uploaded-master evidence independently contains a valid measured
 // timestamped series. A projection alone cannot establish measurement provenance.
 const energySeries:TimedPoint[]=!hasMasterAudio||!measuredModel.original.available?[]:chartSeries!==undefined&&chartSeries!==null?chartSeries:measuredSeries;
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
 const cue=intervals.length?intervals.length+" cue-supported vocal-like interval(s) were detected; timestamps remain provisional pending listening.":uncertainPresence!==null&&uncertainPresence>0?"Vocal presence is uncertain in "+uncertainPresence.toFixed(1)+"% of windows; vocal-led section assignments are withheld pending listening.":presence===null?"Vocal entry and hook timing were not assessed because no uploaded master was available.":"No vocal-like windows passed the mixed-master cue threshold; vocal presence is not confirmed.";
 const energyCue=energySeries.length?"Section intensity follows the measured energy pattern across the recording; it is relative to this master, not LUFS, and is not automated emotion recognition or a quality score.":"The intensity arc is not calculated because no timestamped measured master-energy series was supplied.";
 const moodCue=mood.length?"Provisional mood tags for human review only: "+mood.join(", ")+".":"Emotional intent remains a human-listening decision.";
 const sequence=segments.map(segment=>segment.label+" "+segment.startSeconds.toFixed(1)+"–"+segment.endSeconds.toFixed(1)+"s").join(" → ");
 const summary=segments.length
  ?"PROPOSED · Audio-derived section sequence: "+sequence+". Context: "+tempo+"; "+key+"; "+tonalContext+"."+laneContext+" "+cue+" "+energyCue+" "+moodCue+" Section roles remain provisional until human listening review; measured energy does not establish emotional intent."
  :energySeries.length&&hasMasterAudio
   ?"PROPOSED · Measured energy contour supports an editorial arc proposal, but no reportable section sequence passed the evidence threshold; no Verse, Chorus, Bridge, Intro, Outro or Final Chorus is assigned. Context: "+tempo+"; "+key+"; "+tonalContext+"."+laneContext+" "+cue+" "+energyCue+" "+moodCue
   : "No section sequence passed the role-evidence threshold. No Verse, Chorus, Bridge, Intro, Outro or Final Chorus is assigned. "+cue+" "+energyCue+" "+moodCue;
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
 suggested:{available:boolean;rhythmBasis:"TENTATIVE_BEAT_GRID"|"NO_RELIABLE_BEAT_GRID";recommendations:string[];sections:Array<{label:string;candidateRole?:string;candidateRoleStatus?:string;progress:number;energy:number;measuredEnergy:number;adjustment:number;recommendation:string;ruleFired:string;startSeconds:number;endSeconds:number}>;points:Array<{progress:number;energy:number}>};
 summary:string;provenance:string;
 transitions:{transitions:TransitionRetentionRow[];endRetention:number|null;winningPath:string[]};
}{
 const evidence=rec(input.evidence),audio=rec(input.sonicDna);
 const vocalPage=mergedVocalArrangementSource(input),nested=rec(audio.vocalArrangementAnalysis),legacy=rec(audio.vocalFeatures);
 const pageData=rec(input.vocalAndSectionPageData),persistedPageData=rec(nested.vocalAndSectionPageData);
 const canonicalModel=rec(vocalPage.arrangementAnalysis??nested.arrangementAnalysis);
 const canonicalContour=arr(canonicalModel.contourPoints).map(value=>{const point=rec(value);return {timeSeconds:point.timeSeconds??point.timeSec,value:point.normalizedEnergy};});
 const sourceCandidates=[
  {field:"canonicalArrangement.contourPoints",value:canonicalContour,method:"CANONICAL_1S_NORMALIZED_RMS_CONTOUR"},
  {field:"vocalAndSectionPageData.energyOverTime",value:pageData.energyOverTime,method:pageData.energyOverTimeMethod},
  {field:"sonicDna.vocalArrangementAnalysis.vocalAndSectionPageData.energyOverTime",value:persistedPageData.energyOverTime,method:persistedPageData.energyOverTimeMethod},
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
 // Pages 3 and 8 consume the same canonical boundary model. Machine role
 // hypotheses remain separate; only user-reviewed roles are displayed.
 const page3Arrangement=buildPage3ArrangementEvidence(input);
 const normalizedSections=page3Arrangement.sections;
 type Page8Section=Record<string,unknown>&{
  label:string;candidateRole?:string;candidateRoleStatus?:string;
  startSeconds:number;endSeconds:number;status:string;
  humanReviewSource?:string;humanReviewAuditId?:string;abstained?:boolean;
 };
 const sections:Page8Section[]=normalizedSections.map((section):Page8Section=>({
  ...section,
  label:String(section.label??"Section"),
  ...(typeof section.candidateRole==="string"&&section.candidateRole.trim()?{candidateRole:section.candidateRole}:{}),
  ...(typeof section.candidateRoleStatus==="string"?{candidateRoleStatus:section.candidateRoleStatus}:{}),
  startSeconds:Math.max(0,Number(section.startSeconds)),
  endSeconds:Math.min(duration,Number(section.endSeconds)),
  status:String(section.status??""),
  ...(typeof section.humanReviewSource==="string"?{humanReviewSource:section.humanReviewSource}:{}),
  ...(typeof section.humanReviewAuditId==="string"?{humanReviewAuditId:section.humanReviewAuditId}:{}),
  ...(typeof section.abstained==="boolean"?{abstained:section.abstained}:{})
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
 type ProposedPage8Section=Page8Section&{
  progress:number;measuredEnergy:number;energy:number;adjustment:number;ruleFired:string;recommendation:string;
 };
 const proposedSections:ProposedPage8Section[]=sections.map((section):ProposedPage8Section=>({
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
 const canonicalTransitions=page3Arrangement.transitions.map(value=>rec(value));
 const transitionAt=(section:{startSeconds:number})=>canonicalTransitions.find(transition=>
  finite(transition.timestampSeconds)&&Math.abs(Number(transition.timestampSeconds)-section.startSeconds)<=1.5
 );
 const humanReviewedEnding=hasHumanReviewedFinalChorusOutro(sections,mergedVocalArrangementSource(input).humanArrangementReview);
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
  }else if(role==="Final Chorus"&&humanReviewedEnding){
   adjustment=Math.min(.18,Math.max(0,5-section.measuredEnergy));
   ruleFired="HUMAN_REVIEWED_FINAL_CHORUS_EDITORIAL_PAYOFF";
   recommendation="Human-reviewed final chorus: test a +0.18 normalized target lift, clamped to the 0–5 range; this is an editorial proposal, not a measured change.";
  }else if(role==="Outro"&&humanReviewedEnding){
   adjustment=-Math.min(.14,Math.max(0,section.measuredEnergy));
   ruleFired="HUMAN_REVIEWED_OUTRO_EDITORIAL_RESOLUTION";
   recommendation="Human-reviewed outro: test a −0.14 normalized target taper, clamped to the 0–5 range; this is an editorial proposal, not a measured change.";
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
 const suggestedAvailable=originalAvailable&&hasUsableArrangementSequence(normalizedSections)&&proposedSections.length>=2;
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
 const tempoVerdict=rec(rec(audio.rhythmFeatures).tempoVerdict);
 const tempoStatus=tempoVerdict.confirmation_status==="CONFIRMED"||isReliableTempo({bpm:audio.bpm,tempoConfidence:audio.tempoConfidence,rhythmFeatures:audio.rhythmFeatures,abstentionReason:audio.abstentionReason})?"CONFIRMED":"PROVISIONAL";
 const tempo=data.tempo.value!==null?Number(data.tempo.value).toFixed(1).replace(/\.0$/,"")+" BPM "+(tempoStatus==="CONFIRMED"?"confirmed":"candidate"):page8TempoLabel!=="Tempo pending"&&page8TempoLabel!=="Not measured"?page8TempoLabel:"tempo not established";
 const tonal=rec(data.tonalResolution??input.tonalResolution??rec(audio.harmonicFeatures).tonalResolution??audio.tonalResolution);
 const key=tonal.status==="CONFIRMED"&&tonal.tonic&&tonal.mode
  ?String(tonal.tonic)+" "+String(tonal.mode)+" confirmed"
  :tonal.status==="PROVISIONAL"&&tonal.tonic&&tonal.mode
   ?String(tonal.tonic)+" "+String(tonal.mode)+" candidate"
   :tonal.status==="UNAVAILABLE"?"key unavailable":"key pending";
 const orderedNames=sections.map(section=>section.label);
 const isNeutralSectionLabel=(value:unknown)=>/^(?:unassigned|unknown|neutral|unclassified|section(?:\s+\d+)?)$/i.test(String(value??"").trim());
 const humanReviewedRoleSections=sections.filter(section=>
  !isNeutralSectionLabel(section.label)&&!["PROVISIONAL","ABSTAINED"].includes(String(section.candidateRoleStatus??"").toUpperCase())
  &&String(section.status??"").toUpperCase()==="HUMAN_REVIEWED"
  &&section.humanReviewSource==="USER_REVIEW"&&Boolean(str(section.humanReviewAuditId,"").trim())&&section.abstained!==true
 );
 const hasHumanReviewedVerseOrChorus=humanReviewedRoleSections.some(section=>
  /^(?:Verse(?:\s+\d+)?|Chorus(?:\s+\d+)?|Final Chorus)$/i.test(String(section.label??""))
 );
 const allDisplayedRolesHumanReviewed=sections.length>0&&humanReviewedRoleSections.length===sections.length;
 const summaryRecommendations=hasHumanReviewedVerseOrChorus?[
  recommendations.find(value=>/^Chorus(?:\s+\d+)?:/i.test(value)),
  recommendations.find(value=>/^Final Chorus:/i.test(value)),
 ].filter((value):value is string=>Boolean(value)):[];

 const diagnosticMesh=normalized.length?projectEnergySurface(normalized.map(point=>({progress:point.progress,energy:point.energy})),{
  originX:0,originY:0,scaleX:1,scaleY:128,depthX:-68,depthY:40,samples:200,depthRows:8,ribbonDepth:.4
 }):null;
 const projectedY=diagnosticMesh?.rows.flat().map(vertex=>vertex.y)??[];
 const projectedYMean=projectedY.length?projectedY.reduce((sum,value)=>sum+value,0)/projectedY.length:0;
 const projectedYVariance=projectedY.length?projectedY.reduce((sum,value)=>sum+Math.pow(value-projectedYMean,2),0)/projectedY.length:null;
 const unclassifiedSectionCount=sections.filter(section=>!isRecognizedArrangementLabel(section.label)).length;

 const sectionSummary=sections.length
  ?"Measured section map: "+orderedNames.join(", ")+". "+(unclassifiedSectionCount
    ?(unclassifiedSectionCount===1?"1 section retains a neutral label; its musical role is unassigned.":unclassifiedSectionCount+" sections retain neutral labels; their musical roles are unassigned.")
    :allDisplayedRolesHumanReviewed?"All displayed musical roles are confirmed by user listening review."
    :"Section numbers identify boundaries only; musical roles remain unassigned pending human listening review.")
  :hasSubmittedMasterAudio(evidence,audio)
   ?"No defensible timestamped section boundaries were persisted; musical role labels are withheld pending human listening review."
   :"No section-boundary evidence was persisted; musical role labels are withheld.";
 const contourExplanation=suggestedAvailable
  ?"Violet terrain is a proposed section-aware editorial energy target interpolated from measured section means; it is not measured audio or a new render. Role-specific adjustments are withheld unless the corresponding role is confirmed by user listening review. Where a human-reviewed ending exists, final chorus and outro may receive modest payoff/resolution targets (+0.18 and −0.14 on the normalized 0–5 scale). These are editorial proposals, not measured changes."
  :"No violet target is drawn because the measured section evidence does not support a defensible section-level editorial target.";
 const roleReviewNote=hasHumanReviewedVerseOrChorus?"":" No human-reviewed Verse or Chorus role is available; complete a human listening review before assigning role-specific changes. No role-specific adjustment was applied; the editorial target preserves measured section means and smooths between their boundaries.";
 const summary=(suggestedAvailable?"PROPOSED ENERGY ARC. ":"MEASURED ENERGY REVIEW. ")+"Context: "+tempo+"; "+key+". Blue terrain is the uploaded master's measured relative RMS energy; it is not LUFS, and the proposed contour is not inferred from RMS alone. "+contourExplanation+". The target does not claim that the audio has been rearranged: uploaded-master section boundaries are preserved, and no new sections are invented. "+(summaryRecommendations.length?summaryRecommendations.join(" "):"The editorial target preserves measured section means and smooths between their boundaries.")+roleReviewNote+" Energy continuity is a signal descriptor, not listener retention or emotional response. "+sectionSummary+(humanReviewedEnding?" The terminal section roles reflect a human listening review; they are not DSP-derived.":"");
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
  suggested:{available:suggestedAvailable,rhythmBasis:beatGridAvailable?"TENTATIVE_BEAT_GRID":"NO_RELIABLE_BEAT_GRID",recommendations,sections:proposedSections.map(section=>({label:section.label,...(typeof section.candidateRole==="string"&&section.candidateRole.trim()?{candidateRole:section.candidateRole}:{}),...(typeof section.candidateRoleStatus==="string"?{candidateRoleStatus:section.candidateRoleStatus}:{}),progress:section.progress,energy:section.energy,measuredEnergy:section.measuredEnergy,adjustment:section.adjustment,recommendation:section.recommendation,ruleFired:section.ruleFired,startSeconds:section.startSeconds,endSeconds:section.endSeconds})),points:suggestedPoints},
  summary,
  provenance:originalAvailable
   ?"Measured timestamped energy from the uploaded master is normalized relative to this recording; it is not LUFS. Any proposed contour is a separate editorial hypothesis, not a new audio render."
   :"Unavailable: no timestamped measured master-energy series was persisted.",
  transitions
 };
}

export function buildTransitionEnergyContinuityLine(input:AuditReportInput):string{
  const model=buildPage8EnergyContourModel(input);
  if(!model.original.available)return "Measured transition energy continuity was not calculated because timestamped master-energy data is unavailable.";
  const rows=model.transitions.transitions;
  if(!rows.length)return "Measured master energy is available, but transition continuity cannot be calculated without at least two usable section boundaries and timestamped energy samples.";
  const summary=rows.slice(0,2).map(row=>{
    const retention=row.retention===null?"not available":Math.round(row.retention*100)+"%";
    const change=(row.energyChange>=0?"+":"")+row.energyChange.toFixed(3);
    return row.fromLabel+" to "+row.toLabel+": "+retention+" carry-through (change "+change+")";
  }).join("; ");
  const remaining=rows.length>2?"; "+(rows.length-2)+" further transitions are detailed on Page 8":"";
  const ending=model.transitions.endRetention===null?"not available":Math.round(model.transitions.endRetention*100)+"%";
  return "Measured transition energy continuity: "+summary+remaining+". End-of-track energy carry-through: "+ending+" (final 20% relative to the strongest section mean).";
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

export function calculatePage8TransitionTableLayout(tableTitleY:number,rowCount:number):{rowStart:number;rowGap:number;fontSize:number;footerY:number}{
 const rowGap=16;
 const safeRows=Math.max(1,Math.min(10,Math.floor(rowCount)));
 const rowStart=tableTitleY-29;
 return {rowStart,rowGap,fontSize:8,footerY:rowStart-(safeRows-1)*rowGap-11};
}

export function calculatePage8ContourLayout(top:number,summaryLineCount:number):{summaryY:number;summaryLineGap:number;titleY:number;originY:number;chartTopY:number}{
 const summaryY=top-23;
 const summaryLineGap=8.2;
 const titleY=summaryY-Math.max(0,summaryLineCount-1)*summaryLineGap-16;
 // Keep the chart within its original page allocation. The separated
 // surface bands are compressed into the reserved 150-point chart zone.
 const originY=Math.min(top-205,titleY-166);
 return {summaryY,summaryLineGap,titleY,originY,chartTopY:originY+150};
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
  drawPublicText(page,"ENERGY CONTOUR · NOT PLOTTED",{x:x+12,y:boxTop-18,size:7.4,font:fonts.bold,color:C.ink});
  drawPublicText(page,"No timestamped whole-master energy series is available for this recording.",{x:x+12,y:boxTop-36,size:6.4,font:fonts.bold,color:C.amber});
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
 const summaryCopy=completeCardCopy(model.summary,220);
  const summaryLines=wrap(summaryCopy,fonts.regular,6.2,width);
 const layout=calculatePage8ContourLayout(top,summaryLines.length);
 const originX=x+48,originY=layout.originY,scaleX=width-80,scaleY=PAGE8_SURFACE_LAYOUT.scaleY;
 // High-angle aerial projection: depth dominates the page plane while energy relief remains visible.
 const depthX=PAGE8_SURFACE_LAYOUT.depthX,depthY=PAGE8_SURFACE_LAYOUT.depthY;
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
 drawPublicText(page,model.suggested.available?"ARRANGEMENT ENERGY PROPOSAL · TARGET ARC":"MEASURED MASTER ENERGY & STRUCTURE REVIEW",{x,y:top-8,size:8.2,font:fonts.bold,color:C.ink});
 const {summaryY,summaryLineGap,titleY}=layout;
 summaryLines.forEach((line,index)=>drawPublicText(page,line,{x,y:summaryY-index*summaryLineGap,size:6.2,font:fonts.regular,color:C.ink}));
 drawPublicText(page,model.suggested.available?"SECTION FLOW · EDITORIAL ENERGY TARGET":"MEASURED ENERGY CONTOUR · NO SUPPORTED TARGET",{x,y:titleY,size:7.1,font:fonts.bold,color:C.ink});
 // Open axonometric box: cream floor, left back wall and rear wall.
 const fl=project(0,0,0),fr=project(1,0,0),bl=project(0,0,PAGE8_SURFACE_LAYOUT.totalDepth),br=project(1,0,PAGE8_SURFACE_LAYOUT.totalDepth);
 const flTop=project(0,5,0),blTop=project(0,5,PAGE8_SURFACE_LAYOUT.totalDepth),brTop=project(1,5,PAGE8_SURFACE_LAYOUT.totalDepth);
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
  const left=project(0,tick,PAGE8_SURFACE_LAYOUT.sectionLabelDepth),right=project(1,tick,PAGE8_SURFACE_LAYOUT.sectionLabelDepth);
  page.drawLine({start:left,end:right,color:C.line,thickness:.42,opacity:contourStyle.gridOpacity});
  const axis=project(0,tick,0);
  page.drawLine({start:{x:axis.x-3,y:axis.y},end:{x:axis.x,y:axis.y},color:C.muted,thickness:.45});
  drawPublicText(page,String(tick),{x:axis.x-13,y:axis.y-2,size:5.7,font:fonts.regular,color:C.muted});
 }
 for(let tick=0;tick<=10;tick++){
  const progress=tick/10,a=project(progress,0,0),b=project(progress,0,PAGE8_SURFACE_LAYOUT.totalDepth);
  page.drawLine({start:a,end:b,color:C.line,thickness:.36,opacity:contourStyle.gridOpacity*.86});
 }
 for(let tick=0;tick<=4;tick++){
  const depth=tick/4*PAGE8_SURFACE_LAYOUT.totalDepth,a=project(0,0,depth),b=project(1,0,depth);
  page.drawLine({start:a,end:b,color:C.line,thickness:tick===0?.8:.36,opacity:tick===0?.82:contourStyle.gridOpacity});
 }
 page.drawLine({start:fl,end:flTop,color:C.muted,thickness:.7});
 page.drawLine({start:fl,end:fr,color:C.muted,thickness:.7});
 page.drawLine({start:fl,end:bl,color:C.muted,thickness:.7});
 drawPublicText(page,"RELATIVE RMS ENERGY (0–5)",{x:x+7,y:originY+scaleY/2-42,size:6.2,font:fonts.bold,color:C.muted,rotate:degrees(90)});
 drawPublicText(page,"TRACK TIME (mm:ss)",{x:originX+scaleX/2-31,y:originY-27,size:5.9,font:fonts.bold,color:C.muted});
 // Section names are already printed along the categorical depth axis. Omitting a rotated axis caption avoids collisions with those labels.
 const duration=model.durationSeconds;
 for(let tick=0;tick<=4;tick++){
  const progress=tick/4,point=project(progress,0,0);
  page.drawLine({start:{x:point.x,y:point.y-2},end:{x:point.x,y:point.y+2},color:C.muted,thickness:.45});
  const label=timeLabel(duration*progress),labelWidth=fonts.regular.widthOfTextAtSize(label,5.2);
  drawPublicText(page,label,{x:Math.max(originX-2,Math.min(originX+scaleX-labelWidth+2,point.x-labelWidth/2)),y:point.y-10,size:5.6,font:fonts.regular,color:C.muted});
 }
 const drawSurface=(points:Array<{progress:number;energy:number}>,depthOffset:number,ribbonDepth:number,fill:ReturnType<typeof rgb>,opacity:number,suggested:boolean)=>{
   const mesh=projectEnergySurface(points,{originX,originY,scaleX,scaleY,depthX,depthY,samples:contourStyle.meshSamples,depthRows:contourStyle.depthRows,depthOffset,ribbonDepth,terrainProfile:"valley"});
  const chartBounds={left:x,right:x+width,bottom:originY-18,top:originY+scaleY+depthY*(depthOffset+ribbonDepth)+4};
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
 // The measured master and proposed editorial target occupy separate, non-overlapping
 // depth bands in the same time/energy coordinate system. The target is never drawn
 // over the measured surface, and remains explicitly editorial rather than measured.
 if(model.original.points.length>=2)drawSurface(model.original.points,PAGE8_SURFACE_LAYOUT.measuredDepthOffset,PAGE8_SURFACE_LAYOUT.ribbonDepth,C.page8Measured,contourStyle.measuredSurfaceOpacity,false);
 const hasProposed=model.suggested.available&&model.suggested.points.length>=2;
 if(hasProposed)drawSurface(model.suggested.points,PAGE8_SURFACE_LAYOUT.proposedDepthOffset,PAGE8_SURFACE_LAYOUT.ribbonDepth,C.page8Proposed,contourStyle.suggestedSurfaceOpacity,true);
 // Direct layer labels distinguish the measured envelope from the proposed contour.
 const originalTag={x:originX+scaleX-82,y:originY+scaleY*.30+depthY*PAGE8_SURFACE_LAYOUT.measuredLabelDepth};
 page.drawRectangle({x:originalTag.x-4,y:originalTag.y-2,width:82,height:10,color:C.white,opacity:.96,borderColor:C.page8Measured,borderWidth:.55});
 page.drawRectangle({x:originalTag.x,y:originalTag.y+1,width:3.5,height:3.5,color:C.page8Measured});
 drawPublicText(page,"01 ORIGINAL MASTER ENERGY",{x:originalTag.x+7,y:originalTag.y,size:5.9,font:fonts.bold,color:C.page8Measured});
 page.drawLine({start:{x:originalTag.x+54,y:originalTag.y-1},end:project(.88,model.original.points.find(point=>point.progress>=.88)?.energy??1,PAGE8_SURFACE_LAYOUT.measuredLabelDepth),color:C.muted,thickness:.55,opacity:.78});
 if(hasProposed){
  const suggestedTag={x:originX+scaleX-82,y:originY+scaleY*.72+depthY*PAGE8_SURFACE_LAYOUT.proposedLabelDepth};
  page.drawRectangle({x:suggestedTag.x-4,y:suggestedTag.y-2,width:82,height:10,color:C.white,opacity:.97,borderColor:C.page8Proposed,borderWidth:.55});
  page.drawRectangle({x:suggestedTag.x,y:suggestedTag.y+1,width:3.5,height:3.5,color:C.page8Proposed});
  drawPublicText(page,"02 PROPOSED ARRANGEMENT",{x:suggestedTag.x+7,y:suggestedTag.y,size:6.2,font:fonts.bold,color:C.page8Proposed});
  page.drawLine({start:{x:suggestedTag.x+54,y:suggestedTag.y-1},end:project(.88,model.suggested.points.find(point=>point.progress>=.88)?.energy??2,PAGE8_SURFACE_LAYOUT.proposedLabelDepth),color:C.page8Proposed,thickness:.65,opacity:.9});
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
 const labelTopY=originY+scaleY+depthY*(PAGE8_SURFACE_LAYOUT.proposedDepthOffset+PAGE8_SURFACE_LAYOUT.ribbonDepth)+22;
 const labelItems=contourLabelSections.map(section=>{
  const center=(section.startSeconds+section.endSeconds)/(2*duration);
  const local=model.suggested.points.filter(point=>point.progress>=section.startSeconds/duration&&point.progress<=section.endSeconds/duration);
  const peak=local.length?Math.max(...local.map(point=>point.energy)):section.energy;
  const anchor=project(center,Math.min(5,peak+.1),PAGE8_SURFACE_LAYOUT.sectionLabelDepth);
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
  const placed=placements[index]!,labelY=labelTopY-placed.row*labelRowGap;
  const labelColor=C[getArrangementIdentityColor(item.label,index)];
  page.drawLine({start:item.anchor,end:{x:placed.x+item.width/2,y:labelY-2},color:labelColor,thickness:.5,opacity:.9});
  page.drawRectangle({x:placed.x-2,y:labelY-2,width:item.width+4,height:8,color:C.white,opacity:.94,borderColor:labelColor,borderWidth:.45});
  drawPublicText(page,normalizePdfText(item.label),{x:placed.x,y:labelY,size:item.fontSize,font:fonts.bold,color:labelColor});
 });
 const legendY=originY-42;
 page.drawRectangle({x,y:legendY,width:8,height:5,color:C.page8Measured});
 drawPublicText(page,"01  UPLOADED MASTER",{x:x+12,y:legendY+1,size:5.7,font:fonts.bold,color:C.page8Measured});
 page.drawRectangle({x:x+155,y:legendY,width:8,height:5,color:C.page8Proposed,opacity:hasProposed ? 0.96 : 0.28,borderColor:C.page8Proposed,borderWidth:.5});
 drawPublicText(page,hasProposed?"02  PROPOSED EDITORIAL ARC":"02  PROPOSED ARC · NOT DRAWN",{x:x+167,y:legendY+1,size:5.9,font:fonts.bold,color:hasProposed?C.page8Proposed:C.muted});
 page.drawCircle({x:x+324,y:legendY+2.5,size:2.7,color:C.gold});
 drawPublicText(page,"03  ENERGY CONTINUITY",{x:x+333,y:legendY+1,size:5.7,font:fonts.bold,color:C.gold});
 const provenanceText=normalizePdfText(model.provenance)+(sections.length>10?" · Selected section labels shown; complete guide on page 3.":"");
 const provenanceLines=wrap(provenanceText,fonts.italic,5.7,width);
 const provenanceY=legendY-9,provenanceLineGap=6;
 provenanceLines.forEach((line,index)=>drawPublicText(page,line,{x,y:provenanceY-index*provenanceLineGap,size:5.7,font:fonts.italic,color:C.muted}));
 const measuredPeak=model.original.points.reduce((best,point)=>point.energy>best.energy?point:best,model.original.points[0]!);
 const targetExplanation=model.suggested.available
  ?"02 Violet terrain is a section-aware editorial energy target interpolated from measured section means; role-specific adjustments are used only when the corresponding roles are confirmed by human listening review. It is not measured audio or a new audio render."
  :"02 The proposed contour is unavailable because a valid arrangement and measured master-energy series are not both available.";
 const explainer="HOW TO READ THIS VIEW · 01 Blue terrain tracks the uploaded master’s measured relative RMS energy over time. "+targetExplanation+" 03 Gold markers show stronger measured energy carry-through between sections; this is not listener retention. Track peak: "+timeLabel(measuredPeak.timeSeconds??0)+". Unlabelled spans remain unclassified; energy is not an emotional or quality score.";
 const explainerLines=wrap(explainer,fonts.regular,6.2,width);
 const explainerY=provenanceY-provenanceLines.length*provenanceLineGap-8,explainerLineGap=7.1,explainerHeight=explainerLines.length*explainerLineGap+7;
 page.drawRectangle({x,y:explainerY-(explainerLines.length-1)*explainerLineGap-4,width,height:explainerHeight,color:rgb(239/255,244/255,242/255),borderColor:C.line,borderWidth:.35});
 page.drawRectangle({x,y:explainerY-(explainerLines.length-1)*explainerLineGap-4,width:2.2,height:explainerHeight,color:C.teal});
 explainerLines.forEach((line,index)=>drawPublicText(page,line,{x:x+8,y:explainerY-index*explainerLineGap,size:6.2,font:fonts.regular,color:C.ink}));
 const tableTitleY=explainerY-explainerLines.length*explainerLineGap-12;
 drawPublicText(page,normalizePdfText("TRANSITION ENERGY CONTINUITY · STRONG ≥ 0.90 · LOW < 0.75"+(model.transitions.transitions.length>10?" · FIRST 10 OF "+model.transitions.transitions.length:"")),{x,y:tableTitleY,size:6.2,font:fonts.bold,color:C.ink});
 const headers=[["TRANSITION / SECTIONS",0],["TIME",230],["ENERGY CHANGE",282],["CARRY",350]];
 headers.forEach(([label,offset])=>drawPublicText(page,String(label),{x:x+Number(offset),y:tableTitleY-14,size:6.2,font:fonts.bold,color:C.muted}));
 const tableLayout=calculatePage8TransitionTableLayout(tableTitleY,model.transitions.transitions.length);
 const rows=model.transitions.transitions.slice(0,10),rowStart=tableLayout.rowStart;
 rows.forEach((item,index)=>{
  const y=rowStart-index*tableLayout.rowGap;
  if(index%2===0)page.drawRectangle({x,y:y-3,width:width,height:13.5,color:C.paper,opacity:.72});
  const retention=item.retention,retentionLabel=retention===null?"N/A":retention.toFixed(2)+(retention>=.9?" STRONG":retention<.75?" LOW":" MID");
  const marker=model.transitions.winningPath.includes(item.id)?"* ":"";
  const transitionLabel=marker+item.id+"  "+item.fromLabel+" -> "+item.toLabel;
  const values=[
   [transitionLabel,0],[timeLabel(item.timestampSeconds),230],
   [(item.energyChange>=0?"+":"")+item.energyChange.toFixed(2),282],[retentionLabel,350]
  ];
  values.forEach(([value,offset])=>drawPublicText(page,String(value),{x:x+Number(offset),y,size:tableLayout.fontSize,font:fonts.regular,color:marker&&Number(offset)===0?C.gold:C.ink}));
 });
 const endText=model.transitions.endRetention===null?"End-of-track energy carry-through: not calculated":("End-of-track energy carry-through: "+Math.round(model.transitions.endRetention*100)+"% (final 20% relative to the strongest section mean).");
 const continuityRows=rows.slice(0,3).map(item=>item.fromLabel+" to "+item.toLabel+": "+(item.retention===null?"not available":Math.round(item.retention*100)+"% carry-through")).join("; ");
 const pathText=continuityRows?"Measured transition energy continuity: "+continuityRows+".":"Measured transition energy continuity could not be calculated from the available section boundaries.";
 const footerY=tableLayout.footerY;
 const footerLines=wrap(endText+" "+pathText,fonts.italic,5.6,width);
 const footerLineGap=6;
 footerLines.forEach((line,index)=>drawPublicText(page,line,{x,y:footerY-index*footerLineGap,size:5.6,font:fonts.italic,color:C.muted}));
 const vocalReviewConfirmed=hasHumanVocalReviewConfirmation(rec(input.assessment).humanVocalReview);
 const vocalFootnote=vocalReviewConfirmed?"Human-vocal presence is confirmed by listening review; interval boundaries and register are estimates. Transition values use the measured master series.":"Vocal-range activity is signal-based; confirm human-vocal identity by listening. Transition values use the measured master series.";
 const vocalFootnoteY=footerY-footerLines.length*footerLineGap-2;
 drawPublicText(page,normalizePdfText(vocalFootnote),{x,y:vocalFootnoteY,size:5.0,font:fonts.italic,color:C.muted});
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
 drawPublicText(page,label.toUpperCase(),{x:x+24,y:y+28,size:6.5,font:fonts.bold,color:C.label});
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
export type SwotPageRect = { x:number; y:number; width:number; height:number };
export function calculateSwotPageLayout(
 cardHeights: readonly [number,number,number,number],
 actionHeight=44
): { cards:SwotPageRect[]; actions:SwotPageRect; fits:boolean } {
 const width=W-2*M,gutter=12,columnWidth=(width-gutter)/2,top=H-92,rowGap=16,actionGap=14;
 const firstRowHeight=Math.max(cardHeights[0],cardHeights[1]);
 const secondRowTop=top-firstRowHeight-rowGap;
 const secondRowHeight=Math.max(cardHeights[2],cardHeights[3]);
 const actionsTop=secondRowTop-secondRowHeight-actionGap;
 const actions={x:M,y:actionsTop-actionHeight,width,height:actionHeight};
 const cards:SwotPageRect[]=[
  {x:M,y:top-cardHeights[0],width:columnWidth,height:cardHeights[0]},
  {x:M+columnWidth+gutter,y:top-cardHeights[1],width:columnWidth,height:cardHeights[1]},
  {x:M,y:secondRowTop-cardHeights[2],width:columnWidth,height:cardHeights[2]},
  {x:M+columnWidth+gutter,y:secondRowTop-cardHeights[3],width:columnWidth,height:cardHeights[3]}
 ];
 return {cards,actions,fits:actions.y>=76};
}

function cardHeightFor(width:number,body:string[],fonts:Fonts,opts:{compact?:boolean;bodyFontSize?:number;bodyLineHeight?:number;bodyGap?:number;provenance?:string}={}):number{
 const compact=opts.compact===true,pad=compact?6:12,titleH=compact?9:14,bodyFont=opts.bodyFontSize??(compact?5.8:8.4),bodyLine=opts.bodyLineHeight??(compact?6.8:11),bodyGap=opts.bodyGap??(compact?1.2:5),provenanceFont=compact?6.0:7,provenanceLine=compact?6.2:9;
 const bodyW=width-pad*2,chunks=body.map(t=>wrap(readerFacingCopy(t),fonts.regular,bodyFont,bodyW));
 const bodyHeight=chunks.reduce((n,lines)=>n+lines.length*bodyLine+bodyGap,0);
 const provenance=opts.provenance?wrap(readerFacingCopy(opts.provenance),fonts.italic,provenanceFont,bodyW):[];
 return pad+titleH+bodyHeight+(provenance.length?provenance.length*provenanceLine+4:0)+pad;
}
function card(page:PDFPage,x:number,top:number,width:number,title:string,body:string[],fonts:Fonts,opts:{accent?:typeof C.teal;height?:number;provenance?:string;compact?:boolean;bodyFontSize?:number;bodyLineHeight?:number;bodyGap?:number}={}):number{
 const compact=opts.compact===true,pad=compact?6:12,titleH=compact?9:14,bodyFont=opts.bodyFontSize??(compact?5.8:8.4),bodyLine=opts.bodyLineHeight??(compact?6.8:11),bodyGap=opts.bodyGap??(compact?1.2:5),provenanceFont=compact?6.0:7,provenanceLine=compact?6.2:9,titleFont=compact?6.5:7;
 const bodyW=width-pad*2;
 const chunks=body.map(t=>wrap(readerFacingCopy(t),fonts.regular,bodyFont,bodyW));
 const bodyHeight=chunks.reduce((n,lines)=>n+lines.length*bodyLine+bodyGap,0);
 const provenance=opts.provenance?wrap(readerFacingCopy(opts.provenance),fonts.italic,provenanceFont,bodyW):[];
 const height=Math.max(opts.height??0,pad+titleH+bodyHeight+(provenance.length?provenance.length*provenanceLine+4:0)+pad);
 const y=top-height;
 page.drawRectangle({x,y,width,height,color:C.white,borderColor:C.line,borderWidth:.65});
 page.drawRectangle({x,y:y+height-3,width,height:3,color:opts.accent??C.gold});
 drawPublicText(page,title.toUpperCase(),{x:x+pad,y:top-pad-(compact?7:8),size:titleFont,font:fonts.bold,color:opts.accent??C.gold});
 let cy=top-pad-titleH-4;
 for(const lines of chunks){for(const line of lines){drawPublicText(page,line,{x:x+pad,y:cy,size:bodyFont,font:fonts.regular,color:C.ink});cy-=bodyLine;}cy-=bodyGap;}
 for(const line of provenance){drawPublicText(page,line,{x:x+pad,y:cy,size:provenanceFont,font:fonts.italic,color:C.muted});cy-=provenanceLine;}
 return height;
}
function drawCulturalArc(page:PDFPage, from:[number,number], to:[number,number], mapX:number, mapY:number, mapW:number, mapH:number, index:number, clipCenter?:[number,number], clipRadius?:number):void {
 const sx=mapX+mapW*from[0],sy=mapY+mapH*(1-from[1]);
 const ex=mapX+mapW*to[0],ey=mapY+mapH*(1-to[1]);
 const dx=ex-sx,dy=ey-sy;
 const lift=Math.min(25,Math.max(9,Math.abs(dx)*.13));
 const direction=(index%2===0?-1:1);
 const c1:[number,number]=[sx+dx*.32,sy+dy*.32+lift*direction];
 const c2:[number,number]=[sx+dx*.68,sy+dy*.68+lift*direction];
 const point=(t:number):[number,number]=>{
  const u=1-t;
  return [u*u*u*sx+3*u*u*t*c1[0]+3*u*t*t*c2[0]+t*t*t*ex,
   u*u*u*sy+3*u*u*t*c1[1]+3*u*t*t*c2[1]+t*t*t*ey];
 };
 let previous=point(0);
 for(let step=1;step<=22;step++){
  const next=point(step/22);
  const inside=(value:[number,number])=>!clipCenter||!clipRadius||((value[0]-clipCenter[0])**2+(value[1]-clipCenter[1])**2<=clipRadius**2);
  if(inside(previous)&&inside(next)){
   page.drawLine({start:{x:previous[0],y:previous[1]},end:{x:next[0],y:next[1]},color:rgb(58/255,207/255,221/255),thickness:2.2,opacity:.11});
   page.drawLine({start:{x:previous[0],y:previous[1]},end:{x:next[0],y:next[1]},color:rgb(75/255,215/255,225/255),thickness:.95,opacity:.32});
   page.drawLine({start:{x:previous[0],y:previous[1]},end:{x:next[0],y:next[1]},color:rgb(160/255,245/255,244/255),thickness:.42,opacity:.78});
   if(step%6===0)page.drawCircle({x:next[0],y:next[1],size:.8,color:rgb(198/255,248/255,231/255),opacity:.7});
  }
  previous=next;
 }
}
/** Orthographic globe projection, centred on the North Atlantic so North America, the UK, West Africa and Latin America can be seen together. */
export function projectAtlasCoordinate(longitude: number, latitude: number): [number, number] {
 if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
  throw new RangeError("Atlas coordinates must be valid longitude and latitude values");
 }
 const radians=Math.PI/180,lat=latitude*radians,delta=(longitude+30)*radians;
 const x=Math.cos(lat)*Math.sin(delta),y=Math.sin(lat),visible=Math.cos(lat)*Math.cos(delta);
 if(visible < -0.015)return [Number.NaN,Number.NaN];
 // The x scale compensates for the wide PDF panel so the rendered globe remains circular.
 return [.5+x/2,.5-y/2];
}
function addPdfUriLink(doc:PDFDocument,page:PDFPage,rect:{x:number;y:number;width:number;height:number},url:string):void{
 if (!/^https?:\/\//i.test(url)) return;
 const annotation=doc.context.obj({Type:"Annot",Subtype:"Link",Rect:[rect.x,rect.y,rect.x+rect.width,rect.y+rect.height],Border:[0,0,0],A:{Type:"Action",S:"URI",URI:PDFString.of(url)}});
 page.node.addAnnot(doc.context.register(annotation));
}
export function regionalAtlasSubtitle(counts: { coverage: number; proposed: number; observed: number }): string {
 const {coverage,proposed,observed}=counts;
 if(proposed>0&&observed>0)return coverage>0?"SOURCE-BACKED TEST-MARKET HYPOTHESES · OBSERVED ACTIVITY SHOWN SEPARATELY · RESEARCH COVERAGE":"SOURCE-BACKED TEST-MARKET HYPOTHESES · OBSERVED ACTIVITY SHOWN SEPARATELY";
 if(proposed>0)return coverage>0?"SOURCE-BACKED TEST-MARKET HYPOTHESES + GLOBAL RESEARCH COVERAGE · NOT OBSERVED AUDIENCE ACTIVITY":"SOURCE-BACKED TEST-MARKET HYPOTHESES · NOT OBSERVED AUDIENCE ACTIVITY";
 if(observed>0)return "OBSERVED MARKET RECORDS · SCHEMATIC GEOGRAPHY";
 return "NO TRACK-SPECIFIC TARGET MARKETS ESTABLISHED · GLOBAL RESEARCH COVERAGE ONLY";
}
function drawRegionalMarketPanel(doc:PDFDocument,page:PDFPage, visuals:RegionalMarketVisual[], disclosure:string, x:number, top:number, width:number, height:number, fonts:Fonts):void {
 const bottom=top-height;
 const predicted=visuals.filter(v=>v.kind==="PREDICTED_CULTURAL_FIT");
 const observed=visuals.filter(v=>v.kind==="OBSERVED"||!v.kind);
 const coverage=visuals.filter(v=>v.kind==="RESEARCH_COVERAGE");
 page.drawRectangle({x,y:bottom,width,height,color:C.charcoal,borderColor:C.gold,borderWidth:.7});
 drawPublicText(page,"GLOBAL CULTURAL & REGIONAL ATLAS",{x:x+15,y:top-19,size:9.2,font:fonts.bold,color:C.white});
 const subtitle=regionalAtlasSubtitle({coverage:coverage.length,proposed:predicted.length,observed:observed.filter(v=>v.status==="OBSERVED").length});
 drawPublicText(page,normalizePdfText(subtitle),{x:x+15,y:top-33,size:5.2,font:fonts.bold,color:C.gold});
 const disclosureText=disclosure.replace(/\s+/g," ").trim();
 const disclosureLimit=180;
 const disclosureEnd=disclosureText.length>disclosureLimit?disclosureText.lastIndexOf(" ",disclosureLimit):disclosureText.length;
 const disclosureCopy=disclosureText.length>disclosureLimit?disclosureText.slice(0,Math.max(1,disclosureEnd)).trimEnd()+"…":disclosureText;
 drawWrapped(page,disclosureCopy,x+15,top-43,width-30,fonts.regular,5.0,C.muted,5.8);
 const mapX=x+12,mapY=bottom+34,mapW=width-24,mapH=height-90;
 const ocean=rgb(8/255,24/255,39/255);
 // Raised, shaded globe with a dark atmospheric rim and dimensional shadow.
 const globeSize=Math.min(mapH,mapW),globeX=mapX+(mapW-globeSize)/2,globeY=mapY+(mapH-globeSize)/2;
 const cx=globeX+globeSize/2,cy=globeY+globeSize/2,r=globeSize*.485;
 page.drawRectangle({x:mapX,y:mapY,width:mapW,height:mapH,color:rgb(5/255,15/255,27/255)});
 page.drawEllipse({x:cx+2,y:cy-3,xScale:r+2,yScale:r+2,color:rgb(2/255,8/255,16/255),opacity:.8});
 page.drawEllipse({x:cx,y:cy,xScale:r+4,yScale:r+4,color:rgb(21/255,69/255,91/255),borderColor:rgb(95/255,177/255,202/255),borderWidth:1.4,opacity:.95});
 page.drawEllipse({x:cx,y:cy,xScale:r,yScale:r,color:rgb(15/255,52/255,76/255),borderColor:rgb(83/255,150/255,176/255),borderWidth:.7});
 for(let layer=8;layer>=1;layer--){
  const scale=layer/8;
  page.drawEllipse({x:cx-r*.12,y:cy+r*.10,xScale:r*scale,yScale:r*scale,color:rgb((12+layer*1.2)/255,(57+layer*2)/255,(82+layer*2.2)/255),opacity:.12});
 }
 // Curved latitude/longitude graticule is sampled onto the visible hemisphere.
 const drawGraticule=(coordinates:Array<[number,number]>)=>{
  let previous:{x:number;y:number}|null=null;
  for(const [longitude,latitude] of coordinates){
   const projected=projectAtlasCoordinate(longitude,latitude);
   if(!Number.isFinite(projected[0])||!Number.isFinite(projected[1])){previous=null;continue;}
   const current={x:globeX+projected[0]*globeSize,y:cy+(0.5-projected[1])*globeSize};
   if(previous)page.drawLine({start:previous,end:current,color:rgb(108/255,171/255,192/255),thickness:.38,opacity:.34});
   previous=current;
  }
 };
 for(const latitude of [-60,-30,0,30,60]){
  const coordinates:Array<[number,number]>=[];
  for(let longitude=-180;longitude<=180;longitude+=4)coordinates.push([longitude,latitude]);
  drawGraticule(coordinates);
 }
 for(const longitude of [-80,-60,-40,-20,0,20,40,60,80,100]){
  const coordinates:Array<[number,number]>=[];
  for(let latitude=-88;latitude<=88;latitude+=4)coordinates.push([longitude,latitude]);
  drawGraticule(coordinates);
 }
 // Natural Earth country boundaries are projected onto the visible hemisphere.
 const countryBoundary=rgb(186/255,216/255,220/255);
 for(const country of WORLD_COUNTRY_OUTLINES){
  for(const ring of country.polygons){
   const pts=ring.map(([longitude,latitude])=>{const p=projectAtlasCoordinate(longitude,latitude);return Number.isFinite(p[0])?{x:globeX+p[0]*globeSize,y:cy+(0.5-p[1])*globeSize}:null;});
   for(let i=0;i<pts.length;i++){
    const a=pts[i]!,b=pts[(i+1)%pts.length]!;
    if(!a||!b)continue;
    const ax=(a.x-cx)/r,ay=(a.y-cy)/r,bx=(b.x-cx)/r,by=(b.y-cy)/r;
    if(ax*ax+ay*ay>1.01||bx*bx+by*by>1.01)continue;
    page.drawLine({start:a,end:b,color:countryBoundary,thickness:.66,opacity:.94});
   }
  }
 }
 const positions:Record<string,[number,number,string]> = {
  "Nigeria":[.49,.57,"NIGERIA"],"Nigeria and relevant West African / diaspora contexts":[.49,.57,"NIGERIA"],"Western Nigeria":[.49,.57,"W. NIGERIA"],
  "Ghana":[.46,.59,"GHANA"],"Senegal":[.42,.52,"SENEGAL"],"Côte d’Ivoire":[.45,.61,"CÔTE D’IVOIRE"],
  "Côte d’Ivoire and relevant Ivorian diaspora contexts":[.45,.61,"CÔTE D’IVOIRE"],"Ghana and neighbouring West African markets":[.46,.57,"WEST AFRICA"],
  "West Africa":[.46,.57,"WEST AFRICA"],"South Africa":[.56,.84,"SOUTH AFRICA"],"Kenya":[.63,.64,"KENYA"],"Tanzania":[.64,.70,"TANZANIA"],
  "East Africa":[.64,.66,"EAST AFRICA"],"Uganda":[.62,.63,"UGANDA"],"DR Congo":[.56,.65,"DR CONGO"],
  "Democratic Republic of the Congo and Central African diaspora contexts":[.56,.65,"DR CONGO"],"Cameroon":[.53,.61,"CAMEROON"],
  "Zimbabwe":[.58,.78,"ZIMBABWE"],"North Africa":[.54,.40,"N. AFRICA"],"North Africa, with particular attention to Algeria":[.54,.40,"ALGERIA"],
  "United Kingdom":[.51,.29,"UNITED KINGDOM"],"UK":[.51,.29,"UK"],"Europe":[.55,.30,"EUROPE"],
  "North America":[.17,.34,"N. AMERICA"],"United States":[.17,.34,"UNITED STATES"],"United States — New Orleans and wider American jazz lineage":[.18,.42,"NEW ORLEANS"],"United States — The Bronx, New York":[.18,.34,"THE BRONX"],"United States — Deep South and Mississippi Delta":[.17,.43,"MISSISSIPPI DELTA"],"Jamaica":[.30,.50,"JAMAICA"],"Latin America":[.29,.65,"LATIN AMERICA"],
  "Latin America and the Spanish-speaking Caribbean":[.29,.65,"LATIN AMERICA"],"Caribbean":[.31,.50,"CARIBBEAN"],
  "MENA":[.61,.43,"MENA"],"South Asia":[.72,.52,"S. ASIA"],"East Asia":[.84,.42,"E. ASIA"],
  "South Korea, with wider East Asian and global K-pop discovery contexts":[.84,.42,"S. KOREA"],
  "Southeast Asia":[.81,.61,"SE ASIA"],"Australia & Pacific":[.91,.82,"AUSTRALIA"],
  "Cross-Regional":[.50,.15,"CROSS-REGIONAL"],"Africa":[.52,.63,"AFRICA"],"Asia-Pacific":[.80,.55,"ASIA-PACIFIC"]
 };
 const atlasTerritoryCoordinates:Record<string,[number,number]> = {
  "Nigeria":[8.6753,9.0820],"Nigeria and relevant West African / diaspora contexts":[8.6753,9.0820],"Western Nigeria":[3.3792,7.3775],
  "Ghana":[-1.0232,7.9465],"Senegal":[-14.4524,14.4974],"Côte d’Ivoire":[-5.5471,7.5400],"Côte d’Ivoire and relevant Ivorian diaspora contexts":[-5.5471,7.5400],
  "Ghana and neighbouring West African markets":[-1.0232,7.9465],"West Africa":[-3.0,10.0],"South Africa":[24.0,-29.0],"Kenya":[37.9062,-0.0236],"Tanzania":[34.8888,-6.3690],
  "East Africa":[37.0,-2.0],"Uganda":[32.2903,1.3733],"DR Congo":[21.7587,-4.0383],"Democratic Republic of the Congo and Central African diaspora contexts":[21.7587,-4.0383],
  "Cameroon":[12.3547,5.9631],"Zimbabwe":[29.1549,-19.0154],"North Africa":[20.0,28.0],"North Africa, with particular attention to Algeria":[1.6596,28.0339],
  "United Kingdom":[-3.4360,55.3781],"UK":[-3.4360,55.3781],"Europe":[15.0,50.0],"North America":[-100.0,40.0],"United States":[-98.5795,39.8283],"United States — New Orleans and wider American jazz lineage":[-90.0715,29.9511],"United States — The Bronx, New York":[-73.7949,40.8448],"United States — Deep South and Mississippi Delta":[-90.0,33.0],"Jamaica":[-77.2975,18.1096],
  "Latin America":[-65.0,-15.0],"Latin America and the Spanish-speaking Caribbean":[-65.0,-15.0],"Caribbean":[-74.0,18.0],"MENA":[35.0,29.0],
  "South Asia":[78.0,22.0],"East Asia":[115.0,35.0],"South Korea, with wider East Asian and global K-pop discovery contexts":[127.7669,35.9078],
  "Southeast Asia":[105.0,12.0],"Australia & Pacific":[134.0,-25.0],"Cross-Regional":[0.0,0.0],"Africa":[20.0,0.0],"Asia-Pacific":[120.0,5.0]
 };
 const atlasCityCoordinates:Record<string,[number,number]> = {
  "Lagos":[3.3792,6.5244],"Accra":[-0.1870,5.6037],"Dar es Salaam":[39.2083,-6.7924],
  "Johannesburg":[28.0473,-26.2041],"Pretoria":[28.2293,-25.7479],"London":[-0.1276,51.5072],"New York":[-74.0060,40.7128]
 };
 const shown=[...predicted.slice(0,7),...observed.filter(v=>v.status==="OBSERVED").slice(0,3),...coverage.slice(0,16)];
 const mapped=shown.flatMap(item=>{
  const match=positions[item.territory];
  if(!match)return [];
  const territoryCoordinates=atlasTerritoryCoordinates[item.territory];
  if(!territoryCoordinates)return [];
  const cityCoordinates=item.city?atlasCityCoordinates[item.city]:undefined;
  const territoryPoint=projectAtlasCoordinate(territoryCoordinates[0],territoryCoordinates[1]);
  if(!Number.isFinite(territoryPoint[0])||!Number.isFinite(territoryPoint[1]))return [];
  const cityPoint=cityCoordinates?projectAtlasCoordinate(cityCoordinates[0],cityCoordinates[1]):territoryPoint;
  const point=Number.isFinite(cityPoint[0])&&Number.isFinite(cityPoint[1])?cityPoint:territoryPoint;
  return [{item,territoryPoint,point,label:cityCoordinates&&Number.isFinite(cityPoint[0])&&item.city?item.city.toUpperCase():match[2]}];
 });
 // Build a quiet, curved network between proposed markets before drawing the luminous country nodes.
 const proposed=mapped.filter(entry=>entry.item.kind==="PREDICTED_CULTURAL_FIT");
 if(proposed.length>1){
  const root=proposed[0]!;
  proposed.slice(1).forEach((entry,index)=>drawCulturalArc(page,root.point,entry.point,globeX,globeY,globeSize,globeSize,index,[cx,cy],r));
  if(proposed.length>2)proposed.slice(1,-1).forEach((entry,index)=>{
   if(index%2===0)drawCulturalArc(page,entry.point,proposed[index+2]!.point,globeX,globeY,globeSize,globeSize,index+1,[cx,cy],r);
  });
 }
 // Place labels with collision checks; compact fallbacks preserve clean typography at print size.
 const occupied:Array<{x:number;y:number;w:number;h:number}>=[];
 const offsets:[[number,number],[number,number],[number,number],[number,number],[number,number],[number,number],[number,number],[number,number]]=[
  [7,7],[-7,7],[7,-10],[-7,-10],[0,12],[0,-15],[11,0],[-11,0]
 ];
 for(const entry of mapped){
  const {item,point,territoryPoint,label}=entry;
  if(!Number.isFinite(point[0])||!Number.isFinite(point[1]))continue;
  const pxv=globeX+point[0]*globeSize,pyv=cy+(0.5-point[1])*globeSize;
  const normalizedX=(pxv-cx)/r,normalizedY=(pyv-cy)/r;
  if(normalizedX*normalizedX+normalizedY*normalizedY>1.015)continue;
  const isPrediction=item.kind==="PREDICTED_CULTURAL_FIT";
  const isCoverage=item.kind==="RESEARCH_COVERAGE";
  const isCityAnchor=Boolean(item.city&&atlasCityCoordinates[item.city]);
  if(isCityAnchor){
   const tx=globeX+territoryPoint[0]*globeSize,ty=cy+(0.5-territoryPoint[1])*globeSize;
   page.drawLine({start:{x:tx,y:ty},end:{x:pxv,y:pyv},color:rgb(91/255,202/255,210/255),thickness:.55,opacity:.32});
   page.drawCircle({x:pxv,y:pyv,size:6.8,color:rgb(53/255,207/255,218/255),opacity:.08});
  }
  if(isPrediction){
   for(const [radius,opacity] of [[isCityAnchor?8.5:11,isCityAnchor?.06:.045],[isCityAnchor?6:8,isCityAnchor?.10:.075],[isCityAnchor?4.3:5.5,isCityAnchor?.18:.12]] as const)
    page.drawCircle({x:pxv,y:pyv,size:radius,color:rgb(53/255,207/255,218/255),opacity});
   page.drawCircle({x:pxv,y:pyv,size:isCityAnchor?2.7:3.15,color:rgb(72/255,218/255,223/255),borderColor:C.white,borderWidth:.55});
   page.drawCircle({x:pxv,y:pyv,size:1.15,color:rgb(255/255,227/255,157/255)});
  }else if(isCoverage){
   page.drawCircle({x:pxv,y:pyv,size:7.2,color:rgb(143/255,160/255,174/255),opacity:.07});
   page.drawCircle({x:pxv,y:pyv,size:3.4,color:rgb(143/255,160/255,174/255),borderColor:rgb(207/255,217/255,224/255),borderWidth:.45,opacity:.78});
   page.drawCircle({x:pxv,y:pyv,size:1.0,color:rgb(224/255,231/255,235/255)});
  }else{
   page.drawCircle({x:pxv,y:pyv,size:7.5,color:C.teal,opacity:.12});
   page.drawRectangle({x:pxv-2.5,y:pyv-2.5,width:5,height:5,color:C.teal,borderColor:C.white,borderWidth:.6});
  }
  const labelW=Math.min(57,fonts.bold.widthOfTextAtSize(label,4.35)+5),labelH=8;
  let chosen:{x:number;y:number;w:number;h:number}|null=null;
  for(const [ox,oy] of offsets){
   const anchorX=ox<0?pxv+ox-labelW:pxv+ox;
   const anchorY=pyv+oy;
   const candidate={x:Math.max(mapX+2,Math.min(mapX+mapW-labelW-2,anchorX)),y:Math.max(mapY+2,Math.min(mapY+mapH-labelH-2,anchorY)),w:labelW,h:labelH};
   if(occupied.every(box=>candidate.x+candidate.w+2<box.x||box.x+box.w+2<candidate.x||candidate.y+candidate.h+1<box.y||box.y+box.h+1<candidate.y)){chosen=candidate;break;}
  }
  // If every candidate label position is occupied, retain the marker and omit its label rather than create an overlap.
  if(!chosen)continue;
  occupied.push(chosen);
  page.drawRectangle({x:chosen.x,y:chosen.y,width:chosen.w,height:chosen.h,color:ocean,opacity:.88});
  drawPublicText(page,label,{x:chosen.x+2.5,y:chosen.y+2.05,size:4.35,font:fonts.bold,color:isPrediction?rgb(185/255,244/255,241/255):isCoverage?rgb(190/255,202/255,211/255):rgb(156/255,232/255,197/255)});
  if(item.sourceUrl)addPdfUriLink(doc,page,{x:chosen.x,y:chosen.y,width:chosen.w,height:chosen.h},item.sourceUrl);
 }
 if(mapped.length){
  if(predicted.length){
   page.drawCircle({x:x+17,y:bottom+17,size:3.1,color:rgb(72/255,218/255,223/255)});
   drawPublicText(page,"Proposed test-market hypothesis",{x:x+24,y:bottom+15,size:5.2,font:fonts.regular,color:C.white});
  }
  if(observed.some(v=>v.status==="OBSERVED")){
   page.drawRectangle({x:x+175,y:bottom+14,width:6,height:6,color:C.teal});
   drawPublicText(page,"Observed activity",{x:x+185,y:bottom+15,size:5.2,font:fonts.regular,color:C.white});
  }
  if(coverage.length){
   page.drawCircle({x:x+330,y:bottom+17,size:3.1,color:rgb(143/255,160/255,174/255)});
   drawPublicText(page,"Research coverage only",{x:x+337,y:bottom+15,size:5.2,font:fonts.regular,color:rgb(190/255,202/255,211/255)});
  }
  const coverageTerritories=new Set(coverage.map(item=>item.territory));
  const coverageGroups:Array<{label:string;territories:string[]}>= [
   {label:"North America",territories:["North America","United States"]},
   {label:"United Kingdom",territories:["United Kingdom","UK"]},
   {label:"West Africa",territories:["Nigeria","Ghana","Senegal","Côte d’Ivoire","Côte d'Ivoire","West Africa","Ghana and neighbouring West African markets","Nigeria and relevant West African / diaspora contexts","Côte d’Ivoire and relevant Ivorian diaspora contexts"]},
   {label:"Southern / East Africa",territories:["South Africa","Kenya","Tanzania","Uganda","East Africa","DR Congo","Democratic Republic of the Congo and Central African diaspora contexts","Cameroon","Zimbabwe"]},
   {label:"Latin America / Caribbean",territories:["Latin America","Latin America and the Spanish-speaking Caribbean","Caribbean","Jamaica"]},
   {label:"East Asia",territories:["East Asia","South Korea","South Korea, with wider East Asian and global K-pop discovery contexts"]},
   {label:"South Asia",territories:["South Asia"]},
   {label:"Australia / Pacific",territories:["Australia & Pacific","Australia"]}
  ];
  const coverageRegions=coverageGroups.filter(group=>group.territories.some(territory=>coverageTerritories.has(territory))).map(group=>group.label);
  const footer=String(predicted.length)+" test-market hypotheses  ·  "+String(observed.filter(v=>v.status==="OBSERVED").length)+" observed  ·  "+String(coverage.length)+" coverage-only  ·  Coverage: "+coverageRegions.join(" / ");
  const footerSize=Math.min(4.4,(width-24)/Math.max(1,fonts.italic.widthOfTextAtSize(footer,4.4))*4.4);
  drawPublicText(page,footer,{x:x+12,y:bottom+5,size:footerSize,font:fonts.italic,color:rgb(.72,.81,.84)});
 }else{
  page.drawCircle({x:x+18,y:bottom+17,size:3.0,color:rgb(232/255,196/255,119/255)});
  drawPublicText(page,"No territory markers could be mapped from the supplied location labels.",{x:x+27,y:bottom+15,size:5.1,font:fonts.bold,color:rgb(242/255,215/255,158/255)});
  drawPublicText(page,"No geographic coordinates are fabricated for unknown territory names.",{x:x+12,y:bottom+5,size:4.6,font:fonts.italic,color:rgb(.78,.84,.85)});
 }
}
function drawRegionalTelemetryPanel(page:PDFPage, visuals:RegionalMarketVisual[], x:number, top:number, width:number, height:number, fonts:Fonts):void {
 const bottom=top-height;
 page.drawRectangle({x,y:bottom,width,height,color:C.white,borderColor:C.line,borderWidth:.7});
 page.drawRectangle({x,y:top-3,width,height:3,color:C.teal});
 drawPublicText(page,"MARKET TELEMETRY",{x:x+11,y:top-17,size:7,font:fonts.bold,color:C.teal});
 const rows=visuals.filter(item=>item.kind==="OBSERVED"||!item.kind).slice(0,6);
 if(!rows.length){
  drawWrapped(page,"Awaiting streams, listeners, saves per listener, completion / skip, playlist additions, Shazam and creator-adoption observations.",x+11,top-35,width-22,fonts.regular,6.2,C.ink,8);
  drawPublicText(page,"VELOCITY: UNSCORED",{x:x+11,y:bottom+12,size:6,font:fonts.bold,color:C.amber});
  return;
 }
 let y=top-34;
 for(const item of rows){
  const title=item.territory+(item.city?" / "+item.city:"")+" · "+item.metric.replace(/_/g," ");
  drawPublicText(page,normalizePdfText(title.slice(0,56)),{x:x+11,y,size:5.5,font:fonts.bold,color:C.ink});
  y-=9;
  if(item.status==="OBSERVED"&&item.growthRate!==null&&item.acceleration!==null){
   const label="Growth "+(item.growthRate*100).toFixed(1)+"%  ·  acceleration "+(item.acceleration*100).toFixed(1)+" pp";
   drawPublicText(page,normalizePdfText(label),{x:x+11,y,size:5.1,font:fonts.regular,color:C.teal});
  }else{
   const share=item.concentrationShare===null?"":"  ·  snapshot share "+(item.concentrationShare*100).toFixed(1)+"%";
   drawPublicText(page,normalizePdfText("Velocity unscored · "+item.observationCount+" observation(s)"+share),{x:x+11,y,size:5.1,font:fonts.regular,color:C.amber});
  }
  y-=12;
  if(y<bottom+24)break;
 }
 drawPublicText(page,"No forecast or audience size is inferred from sonic fit.",{x:x+11,y:bottom+10,size:4.7,font:fonts.italic,color:C.muted});
}
function drawAandRRecommendationsPanel(page:PDFPage, block:Block, x:number, top:number, width:number, height:number, fonts:Fonts):void {
 const bottom=top-height;
 page.drawRectangle({x,y:bottom,width,height,color:C.white,borderColor:C.line,borderWidth:.75});
 page.drawRectangle({x,y:top-3,width,height:3,color:C.gold});
 drawPublicText(page,"DETAILED A&R RECOMMENDATIONS",{x:x+12,y:top-19,size:8.2,font:fonts.bold,color:C.charcoal});
 drawPublicText(page,"CREATIVE DEVELOPMENT  ·  DISCOVERY  ·  CAMPAIGN EXECUTION",{x:x+12,y:top-31,size:5.0,font:fonts.bold,color:C.teal});
 const paragraphs=normalizePdfText(block.value).split(/\r?\n/).filter(Boolean).map(paragraph=>{
  const colon=paragraph.indexOf(":");
  const hasHeading=colon>2&&colon<52;
  return {heading:hasHeading?paragraph.slice(0,colon+1):"",body:hasHeading?paragraph.slice(colon+1).trim():paragraph};
 });
 const availableHeight=top-43-(bottom+17);
 let bodySize=8.0;
 let lineStep=bodySize*1.12;
 let textWidth=width-24;
 let laidOut=paragraphs.map(item=>({...item,lines:wrap(item.body,fonts.regular,bodySize,textWidth)}));
 const requiredHeight=()=>laidOut.reduce((sum,item)=>sum+(item.heading?bodySize*1.18:0)+item.lines.length*lineStep+bodySize*.18,0);
 // Preserve every evidence-gated workstream. Use the panel width and compact
 // but readable leading before reducing type; never clip or silently omit copy.
 while(requiredHeight()>availableHeight&&bodySize>5.8){
  bodySize=Math.max(5.8,bodySize-.2);
  lineStep=bodySize*1.12;
  laidOut=paragraphs.map(item=>({...item,lines:wrap(item.body,fonts.regular,bodySize,textWidth)}));
 }
 if(requiredHeight()>availableHeight){
  throw new Error(`Page 4 A&R recommendations exceed the available panel height (${requiredHeight().toFixed(1)}pt required, ${availableHeight.toFixed(1)}pt available at ${bodySize.toFixed(1)}pt); preserve the complete recommendation set instead of truncating it.`);
 }
 let y=top-43;
 for(const item of laidOut){
  if(item.heading){
   drawPublicText(page,normalizePdfText(item.heading).toUpperCase(),{x:x+12,y,size:bodySize,font:fonts.bold,color:C.gold});
   y-=bodySize*1.18;
  }
  for(const line of item.lines){
   drawPublicText(page,line,{x:x+12,y,size:bodySize,font:fonts.regular,color:C.ink});
   y-=lineStep;
  }
  y-=bodySize*.18;
 }
 if(block.provenance&&y>bottom+10){
  drawPublicText(page,normalizePdfText(block.provenance),{x:x+14,y:bottom+8,size:4.35,font:fonts.italic,color:C.muted});
 }
}
function drawFooter(page:PDFPage,brandmark:PDFImage,title:string,auditId:string,n:number,total:number,fonts:Fonts){
 page.drawLine({start:{x:M,y:42},end:{x:W-M,y:42},color:C.line,thickness:.7});
 // Owner branding: the Blackbeard brandmark replaces the printed name. The
 // transparent oval core shows the paper through it. Sized to sit on the
 // footer text baseline without crossing the separator rule at y=42.
 const markSize=11.5;
 page.drawImage(brandmark,{x:M,y:22,width:markSize,height:markSize});
 drawPublicText(page,"|  RESON8 A&R AUDIT",{x:M+markSize+6,y:27,size:6.5,font:fonts.bold,color:C.ink});
 drawPublicText(page,"AUDIT "+auditId.slice(0,22),{x:W-M-170,y:27,size:6.5,font:fonts.regular,color:C.muted});
 drawPublicText(page,"PAGE "+n+" OF "+total,{x:W-M-52,y:27,size:6.5,font:fonts.bold,color:C.ink});
}
function header(page:PDFPage,title:string,fonts:Fonts){
 page.drawRectangle({x:0,y:H-66,width:W,height:66,color:C.charcoal});
 drawPublicText(page,"BLACKBEARD ENTERTAINMENT  /  RESON8 A&R INTELLIGENCE",{x:M,y:H-26,size:7,font:fonts.bold,color:C.white});
 drawPublicText(page,title.toUpperCase(),{x:M,y:H-48,size:13,font:fonts.bold,color:C.white});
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
  const recovery=str(rec(input.evidence).reportInputRecovery,"");
  const recoveryNote=recovery==="PERSISTED_AUDIT_REPLAY"?" Report regenerated from persisted audit records; no new audio analysis or A&R assessment was performed.":"";
  return "Audio analysis details are retained with this audit record."+recoveryNote;
}
export function buildKeyDiagnosticLines(input: AuditReportInput): string[] {
 if(!hasSubmittedMasterAudio(rec(input.evidence),rec(input.sonicDna)))
  return ["Not analysed — no uploaded master recording was supplied."];
 const audio=rec(input.sonicDna),harmonic=rec(audio.harmonicFeatures);
 const canonical=adaptReportV2(input);
 // Preserve the original operator-review subrecord when an adapter projection is partial.
 const resolution=rec(canonical.tonalResolution);
 const review=rec(resolution.humanReview);
 const humanReviewed=review.source==="operator_review"&&Boolean(str(review.tonic,""))&&(review.mode==="major"||review.mode==="minor");
 const tonic=str(resolution.tonic,""),mode=str(resolution.mode,"");
 const confirmedLabel=[tonic,mode].filter(Boolean).join(" ");
 const tuningLimitation=resolution.status!=="CONFIRMED"&&!humanReviewed&&hasMultipleTuningWindows(audio)
  ?["The tuning-offset estimate draws on multiple analysis windows; a single tuning reference is not established. Song-key confirmation is assessed separately."]
  :[];
 if(humanReviewed){
  const relativeMinor=str(review.relativeMinor,"");
  return ["Human-reviewed song key: "+str(review.tonic,"")+" "+String(review.mode)+".",...(relativeMinor?["Relative minor: "+relativeMinor+" minor."]:[]),"The signal-only estimator remains provisional; the reviewed key is the report's human-approved reference, not a direct machine confirmation.","Use this key when reviewing melodic resolution and arrangement changes."];
 }
 if(resolution.status==="CONFIRMED"&&confirmedLabel){
  const disagreement=harmonic.independentEstimatorDisagrees===true;
  return ["Confirmed song key: "+confirmedLabel+".",...(disagreement?["A secondary pitch-frequency reading differs; the confirmed key is retained from the window-consensus result."]:[]),...(hasMultipleTuningWindows(audio)?["The selected tuning reference supports this confirmed song key; the reading remains consistent across the available tuning checks."]:[]),"Use this key when reviewing melodic resolution and arrangement changes.",...tuningLimitation];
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
 const releaseDateRow=rows.find(row=>row.field==="Release date");
 const canonicalReleaseDate=releaseDateRow?.status==="DETERMINED"&&/Apple Music(?: \(canonical\)| canonical)/i.test(releaseDateRow.source)
  &&/^\d{4}-\d{2}-\d{2}$/.test(releaseDateRow.value)?releaseDateRow.value:"";
 const attributedSummary=canonicalReleaseDate
  ?summary.replace(/\bThe\s+release\s+date\s+is\s+determined\./gi,"Apple Music lists the canonical release date as "+canonicalReleaseDate+".")
  :summary;
 if(!unresolved.length)return attributedSummary;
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
 const unsafe=(sentence:string)=>/\bfully identified\b|\bfully matched metadata\b|\bcore release details?.{0,32}reconcil|\breconciled across\b/i.test(sentence)||unsafeFieldClaims.some(pattern=>pattern.test(sentence));
  const retained=attributedSummary.split(/(?<=[.!?])\s+/).filter(sentence=>!unsafe(sentence)).join(" ").trim();
  // Apply the Apple Music attribution after sentence filtering as well: later
  // evidence-guardrail edits must never restore an unattributed "determined"
  // release-date claim once the canonical source has been selected.
  const safeRetained=canonicalReleaseDate
    ? retained.replace(/\bThe\s+release\s+date\s+is\s+determined\./gi,"Apple Music lists the canonical release date as "+canonicalReleaseDate+".")
    : retained;
  const identityNote="Recording identity needs a final check: confirm the remaining artist, release-version and identifier details against authoritative release records before approving catalogue-level claims or campaign copy.";
  if (!safeRetained) return identityNote;
  return /recording identity needs a final check/i.test(safeRetained) ? safeRetained : safeRetained + " " + identityNote;
}
export function buildExecutiveSummary(input:AuditReportInput,data:ReportV2Data=adaptReportV2(input)):string{
 const evidence=rec(input.evidence),audio=rec(input.sonicDna),assessment=sanitizeAssessmentForEvidence(rec(input.assessment),audio,evidence);
 const zeroConfidence=typeof assessment.confidence==="number"&&Number.isFinite(assessment.confidence)&&assessment.confidence<=0;
 const release=buildReleaseDateStatus(input);
 const marketing=buildArIntelligence(input).marketingContext;
 const identityRows=buildIdentityReconciliationRows(input);
 const releaseDateIdentityRow=identityRows.find(row=>row.field==="Release date");
 const releasePlatformDifferenceClause=releaseDateIdentityRow&&/platform date:/i.test(releaseDateIdentityRow.source)
  ? " Platform date context: "+releaseDateIdentityRow.source+". Apple Music is the canonical release-date source."
  : "";
 const albumRow=identityRows.find(row=>row.field==="Album");
 const album=str(evidence.album,"");
 const albumSourceAvailable=Boolean(album&&albumRow&&["Source-returned","Cross-checked","Matched","DETERMINED","Release variant"].includes(albumRow.status));
 const postRelease=marketing.lifecycle==="POST_RELEASE";
 const releaseSource=release.source.replace(/\b(\d{4})[\s\u2010-\u2015](\d{2})[\s\u2010-\u2015](\d{2})\b/g,"$1-$2-$3");
 const releaseDateDisclosure=release.context==="RELEASE DATE NOT RECONCILED"&&release.source
  ?"Release-date conflict: "+releaseSource+". The canonical date remains unresolved."
  :release.context==="SOURCE-REPORTED RELEASE DATE"&&release.date
   ?"Source-reported release date: "+release.date+" ("+releaseSource+"); independent reconciliation remains pending."
   :"The release date is not independently established in the supplied catalogue records.";
 const appleCanonicalSuffix=/Apple Music(?: \(canonical\)| canonical)/i.test(releaseDateIdentityRow?.source??"")?" (Apple Music canonical)":"";
 const releaseClause=(postRelease
  ?release.verdict==="DETERMINED"
   ?"Release context: post-release. Release date: "+release.date+appleCanonicalSuffix+"."
   :"Release context: post-release. "+releaseDateDisclosure
  :release.verdict==="DETERMINED"
   ?"Release context: pre-release (no DSP link supplied). Release date: "+release.date+appleCanonicalSuffix+"."
   :"Release context: pre-release. "+releaseDateDisclosure)+releasePlatformDifferenceClause;
 const humanReviewConfirmed=hasHumanVocalReviewConfirmation(rec(input.assessment).humanVocalReview);
 const vocalCadence=buildVocalCadenceSummaryLine(input);
 const signalClause="Audio and arrangement observations: "+[vocalCadence,buildArrangementGuidanceSummary(input)].filter(Boolean).join(" ")+(humanReviewConfirmed
  ?" Human-vocal presence has been confirmed by listening review."
  :"");
 if(zeroConfidence){
  const withheld="The supplied evidence is insufficient; track-specific conclusions are withheld. A&R decision: The available material does not support a track-specific recommendation. Complete the source metadata and listening review before approving positioning, release strategy or campaign investment.";
  const unresolvedIdentity=identityRows.filter(row=>["Artist","Track","Album","Release date","Recording code","Release code","Label"].includes(row.field)&&!["Cross-checked","DETERMINED"].includes(row.status));
  const identityReview=unresolvedIdentity.length?" Recording identity needs a final check: confirm "+unresolvedIdentity.map(row=>row.field).join(", ")+" against the source records before approving metadata or campaign copy.":"";
  return normalizeTempoKeyCopy(withheld+" "+releaseClause+" "+identityReview+" "+signalClause,input,data);
 }
 // Build the cover summary from canonical report inputs. Provider narrative is
 // intentionally not reused here because it can carry stale key, vocal or release claims.
 const artist=str(evidence.artist,"the submitting artist"),title=str(evidence.title,"the submitted recording");
 const albumClause=albumSourceAvailable?" — album listed as "+album:"";
 const genre=str(evidence.genre,"");
 const tempoLabel=buildCoverTempoLabel(data,input);
 const tempoSummary=tempoLabel!=="Tempo pending"&&tempoLabel!=="Not measured"
  ?"tempo: "+tempoLabel.replace(/\s+candidate tempo$/i," (candidate)"):null;
 const audioDetails=[
  tempoSummary,
  typeof rec(input.sonicDna).loudnessLufs==="number"?"integrated loudness "+Number(rec(input.sonicDna).loudnessLufs).toFixed(1)+" LUFS":null
 ].filter((value):value is string=>Boolean(value));
 const identityNeedsReview=identityRows.some(row=>["Artist","Track","Album","Recording code","Release code","Label"].includes(row.field)&&!["Cross-checked","DETERMINED"].includes(row.status));
 const albumPending=Boolean(albumRow&&!albumSourceAvailable);
 const releaseDateRow=identityRows.find(row=>row.field==="Release date");
 const releaseDatePending=Boolean(releaseDateRow&&!["Cross-checked","DETERMINED"].includes(releaseDateRow.status));
 const identityDetailClause=albumPending&&releaseDatePending
  ?"Album and release date are pending independent source review."
  :albumPending?"Album details are pending independent source review.":"Some identity fields still need independent source review.";
 const identityClause=identityNeedsReview?" "+identityDetailClause+" Confirm the recording version and identifiers before approving metadata or campaign copy.":"";
 const tonal=rec(data.tonalResolution??input.tonalResolution??rec(audio.harmonicFeatures).tonalResolution??audio.tonalResolution);
 const humanKeyReview=rec(tonal.humanReview);
 const humanReviewedKey=humanKeyReview.source==="operator_review"&&Boolean(str(humanKeyReview.tonic,""))&&
  (humanKeyReview.mode==="major"||humanKeyReview.mode==="minor");
 const keyAgreement=finite(tonal.windowAgreement)
  ?(humanReviewedKey?"Signal-only key-window agreement: ":"Key-window agreement: ")+Math.round(Number(tonal.windowAgreement)*100)+"%."+(humanReviewedKey?" This does not override the human-reviewed reference.":"")
  :"";
 const keyCandidateClause=humanReviewedKey
  ?"Human-reviewed song key: "+String(humanKeyReview.tonic)+" "+String(humanKeyReview.mode)+". The signal-only estimate remains provisional."
  :tonal.status==="CONFIRMED"&&tonal.tonic&&tonal.mode
   ?"Confirmed song key: "+String(tonal.tonic)+" "+String(tonal.mode)+"."
   :tonal.status==="PROVISIONAL"&&tonal.tonic&&tonal.mode
    ?"Provisional song key: "+String(tonal.tonic)+" "+String(tonal.mode)+"."
    :"No stable key reading could be established.";
 const defaultSummary="A&R review: "+artist+" — "+title+albumClause+". "+releaseClause+" "+identityClause+" "+keyCandidateClause+" "+keyAgreement+" "+(genre?"Primary style direction: "+genre+". ":"")+(audioDetails.length?"Recording measurements: "+audioDetails.join(", ")+". ":"Recording measurements: no reportable master-signal measurements were available; complete signal analysis before making recording-level claims. ")+signalClause+" Commercial performance, audience demand and campaign outcomes are not inferred from audio or metadata.";
 return normalizeTempoKeyCopy(sanitizeExecutiveSummaryIdentityClaims(defaultSummary,input),input,data);
}
export function buildComparableRecordingLines(
  input: AuditReportInput,
  data: ReportV2Data = adaptReportV2(input),
): string[] {
  const comparables = data.comparables ?? [];
  return comparables.map(item =>
    item.title + " (" + item.year + ") — " + item.lane
      + "; source-supplied similarity " + item.similarity + "/100"
      + ". Basis: " + item.basis + ". Source: " + item.source + ".",
  );
}

export function buildExecutiveCoverBrief(input:AuditReportInput,data:ReportV2Data=adaptReportV2(input)):string{
 const evidence=rec(input.evidence),assessment=sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),evidence,rec(input.tonalResolution));
 const confidence=finite(assessment.confidence)?Math.max(0,Math.min(1,Number(assessment.confidence))):null;
 const readiness=data.decisionDimensions.find(dimension=>dimension.name.toLowerCase()==="release");
 if(confidence!==null&&confidence<=0){
  const fields=[
   "Executive verdict: PROPOSED.",
   "Primary creative opportunity: Not established; complete a human listening review.",
   "Strongest evidence-backed strength: Not established; complete a human listening review.",
   "Priority creative or delivery risk: No specific risk is evidenced; check rights and identity.",
   "Release readiness: "+(readiness?.status??"NOT ASSESSED")+".",
   "Assessment status: evidence-limited.",
   "Evidence: The supplied evidence is insufficient; track-specific conclusions are withheld. Supplied records only; no audience or commercial outcomes inferred."
  ];
  return completeSummaryCopy(fields.join(" "),760);
 }
 const creative=buildStrengthRiskSummary(input,assessment);
 const creativeLines=buildAandRCreativeLines(input);
 const suppliedCreativeIdentity=str(assessment.creativeIdentity,"").trim();
 const arrangementOpportunity=creativeLines.find(line=>/^Arrangement development assessment:/i.test(line))?.replace(/^Arrangement development assessment:\s*/i,"")??"";
 const opportunityCandidate=/(?:competing key|key readings?|candidate key|tempo|\bBPM\b|tonal|tuning|pulse|key analysis)/i.test(suppliedCreativeIdentity)
  ?arrangementOpportunity
  :suppliedCreativeIdentity||arrangementOpportunity;
 const opportunity=/^(?:no track-specific|no section-specific|not supplied|not provided|not available|insufficient evidence|unable to determine)/i.test(opportunityCandidate)
  ?"No supported creative opportunity; complete a listening review."
  :opportunityCandidate||"No supported creative opportunity; complete a listening review.";
 const strength=creative.strengths[0]??"Not established; complete a human listening review.";
 const priorityRisk=creative.risks[0]??creative.businessRisks[0]??"No specific risk is evidenced; verify rights and identity.";
 const coverPhrase=(value:string,max:number,fallback:string)=>{
  const clean=readerFacingCopy(sanitizePublicReportLine(value));
  const complete=completeCardCopy(clean,max);
  // The executive cover is a decision summary, not a place to truncate a
  // long narrative sentence. Use a complete concise fallback when no full
  // sentence fits the available copy budget.
  const lastWord=complete.replace(/[.!?]+$/,"").trim().split(/\s+/).at(-1)??"";
  const incompleteEnding=/^(?:a|an|the|to|of|for|with|across|in|on|at|by|from|and|or|but|as|which|that|because|through|between|into|over|under|during|within|without|than|if|while|when|where|who|whose)$/i.test(lastWord);
  return complete.length>0&&complete.length<=max&&!incompleteEnding?complete:fallback;
 };
 const evidenceBasis=hasSubmittedMasterAudio(evidence,rec(input.sonicDna))
  ?"master measurements and source records"
  :"supplied records only; audio conclusions withheld";
 const fields=[
  "Executive verdict: PROPOSED.",
  opportunity?"Primary creative opportunity: "+coverPhrase(opportunity,60,"Confirm the hook and section arc by listening."): "",
  "Strongest evidence-backed strength: "+coverPhrase(strength,60,"Not established; complete a human listening review."),
  "Priority creative or delivery risk: "+coverPhrase(priorityRisk,60,"Verify rights, identity and master approval."),
  "Release readiness: "+(readiness?.status??"NOT ASSESSED")+".",
  "Assessment status: "+(confidence===null?"not supplied":"proposed; evidence-led")+".",
  "Evidence: "+evidenceBasis+"; no audience or commercial outcomes inferred."
 ].filter(Boolean);
 // Preserve every decision field on the executive cover; the card measures and
 // wraps this complete brief rather than silently dropping later fields.
 return completeSummaryCopy(fields.join(" "),760);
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
 const unavailable=outcomes.some(outcome=>{
  const status=str(outcome.status,"unavailable").toLowerCase();
  // A successful no-match response is a completed search, not a provider failure.
  return !["no_matches","no_match","empty","success","succeeded","complete","completed","available"].includes(status);
 });
 // Provider names and diagnostics are operational details, not report content.
 // Collapse multiple unavailable providers into one neutral disclosure.
 return unavailable
  ?["Playlist search unavailable; no target is asserted."]
  :[];
}

export function buildPlaylistArchetypesDisclosureLine(input:AuditReportInput):string{
 // Keep playlist ideas and provider availability as separate report elements.
 return buildPlaylistArchetypesLine(input);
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
   const tonal=rec(canonical.tonalResolution??input.tonalResolution??rec(rec(input.sonicDna).harmonicFeatures).tonalResolution??rec(input.sonicDna).tonalResolution);
   const humanReview=rec(tonal.humanReview);
   const humanReviewed=humanReview.source==="operator_review"&&Boolean(str(humanReview.tonic,""))
    &&(humanReview.mode==="major"||humanReview.mode==="minor");
   const key=humanReviewed
    ?"Human-reviewed song key: "+str(humanReview.tonic,"")+" "+String(humanReview.mode)
    :keyLabel==="Key pending"||keyLabel==="Unavailable"||keyLabel==="Not measured"?null:keyLabel;
   const candidates=[tempo,key].filter(Boolean);
   if(candidates.length){
    answer=answer
     .replace(/Tempo and confidence metrics could not be fully determined\.?/gi,"")
     .replace(/Tempo could not be determined definitively\.?/gi,"")
     .replace(/Tonal center remains provisional due to low window consensus\.?/gi,"")
     .replace(/\s+/g," ").trim();
    answer=candidates.join("; ")+". "+answer;
    if(!humanReviewed&&tonal.status==="PROVISIONAL"&&tonal.tonic&&tonal.mode){
     const selected=String(tonal.tonic)+" "+String(tonal.mode);
     const agreement=finite(tonal.windowAgreement)?" ("+(Number(tonal.windowAgreement)*100).toFixed(0)+"% window agreement)":"";
     const candidatePhrase="candidate "+selected+" tonal centre"+agreement;
     answer=answer.split("possible "+selected+" tonal centre"+agreement).join(candidatePhrase);
     answer=answer.split("provisional "+selected+" tonal centre"+agreement).join(candidatePhrase);
    }
   }
  }
  if(index===1){
   const source=mergedVocalArrangementSource(input);
   const sections=buildPage3ArrangementEvidence(input).sections;
   const isHumanReviewed=(section:Record<string,unknown>)=>{
    const label=str(section.label,""),roleStatus=String(section.roleStatus??"").toUpperCase(),candidateStatus=String(section.candidateRoleStatus??"").toUpperCase();
    const neutralRole=roleStatus==="UNASSIGNED"||candidateStatus==="PROVISIONAL"||candidateStatus==="ABSTAINED"||/^(?:unassigned|unknown|neutral|unclassified|section(?:\s+\d+)?)$/i.test(label);
    return !neutralRole&&String(section.status??"").toUpperCase()==="HUMAN_REVIEWED"&&
     section.humanReviewSource==="USER_REVIEW"&&!!str(section.humanReviewAuditId,"");
   };
   const recognizedCount=sections.filter(section=>isRecognizedArrangementLabel(String(section.label??""))).length;
   const humanReviewedCount=sections.filter(isHumanReviewed).length;
   const humanReviewedEnding=hasHumanReviewedFinalChorusOutro(sections,source.humanArrangementReview);
   // The editorial sequence intentionally omits neutral/abstained blocks when
   // no role has cleared the evidence threshold. Keep those measured intervals
   // in the uncertainty count so the report does not imply they disappeared.
   // Count the complete canonical measured source, including neutral and
   // abstained intervals omitted from the editorial display sequence.
   // Count the detector's raw measured intervals before applying the
   // separate human-review overlay. This keeps the automatic abstention
   // count intact while the reviewed ending is presented independently.
   const rawPage=rec(input.vocalAndSectionPageData);
   const persistedArrangement=rec(rec(input.sonicDna).vocalArrangementAnalysis);
   const legacyVocal=rec(rec(input.sonicDna).vocalFeatures);
   // Read raw detector intervals from their owning evidence object first.
   // The merged display object may carry a reviewed arrangement without the
   // original abstained interval collection alongside it.
   const pageCanonical=rec(rawPage.arrangementAnalysis);
   const pageHasCanonicalMap=Array.isArray(pageCanonical.sections);
   const measuredSource=pageHasCanonicalMap
    ?arr(pageCanonical.sections)
    :[
      // The canonical section map is the report's source of truth. Prefer it
      // over stale legacy inferredSections arrays when both are persisted.
      arr(pageCanonical.sections),
      arr(rawPage.inferredSections),
      arr(rec(persistedArrangement.arrangementAnalysis).sections),
      arr(rec(legacyVocal.arrangementAnalysis).sections),
      arr(persistedArrangement.inferredSections),
      arr(legacyVocal.inferredSections),
      arr(source.inferredSections)
     ].find(candidate=>candidate.length>0)??[];
   const measuredSections=measuredSource.map(value=>rec(value));
   // A terminal listening review supersedes detector intervals from its
   // reviewed onset onward. Exclude only those overlapping terminal intervals;
   // earlier abstentions remain visible as unresolved evidence.
   const review=rec(source.humanArrangementReview);
   const reviewedSections=arr(review.sections).map(value=>rec(value)).filter(section=>
    finite(section.startSeconds)&&finite(section.endSeconds)&&Number(section.endSeconds)>Number(section.startSeconds)
   );
   const reviewedTerminalStart=review.source==="USER_REVIEW"&&review.status==="CONFIRMED"&&review.scope==="terminal_sections"&&reviewedSections.length
    ?Math.min(...reviewedSections.map(section=>Number(section.startSeconds))):null;

   const unclassified=measuredSections.filter(section=>{
    // Only audit-scoped user review assigns a public musical role. Machine
    // labels remain hypotheses, even when their wording resembles a known role.
    if(isHumanReviewed(section))return false;
    const start=Number(section.startSeconds??section.startSec),end=Number(section.endSeconds??section.endSec);
    // A terminal listening review supersedes detector intervals from its
    // reviewed onset onward; earlier measured intervals remain unclassified.
    if(reviewedTerminalStart!==null&&Number.isFinite(start)&&Number.isFinite(end)&&start>=reviewedTerminalStart-0.75)return false;
    return true;
   }).length;
   if(sections.length>0&&(recognizedCount>0||humanReviewedCount>0)){
    const unclassifiedNote=unclassified?(unclassified+" blocks remain unclassified"):"";
    if(humanReviewedEnding){
     // Keep all key findings in one sentence. completeCardCopy selects a
     // single sentence for compact cards; separate sentences silently dropped
     // the measured abstention count from the reader-facing summary.
     answer=[
      "Human-reviewed ending: Final Chorus → Outro",
      "human listening review confirms these terminal roles",
      unclassifiedNote,
      "confirm remaining section roles by listening"
     ].filter(Boolean).join("; ")+".";

    }else{
     const named=sections.filter(section=>isRecognizedArrangementLabel(String(section.label??""))).map(section=>String(section.label));
     answer=[
      "Normalized macro arrangement: "+named.join(", "),
      unclassifiedNote,
      "section labels remain provisional; confirm by human listening review"
     ].filter(Boolean).join("; ")+".";

    }
   }else answer=unclassified>0
    ?unclassified+" blocks remain unclassified; complete a human listening review before assigning macro song-form roles."
    :"No provisional macro arrangement blocks are available; complete a human listening review.";

  }
  if(index===3){
   const genre=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre");
   const positioning=rec(rec(input.assessment).aAndRPositioning);
   const genreValue=genre&&!/^(?:unavailable|not supplied|not provided)$/i.test(genre.value)?genre.value:"";
   const lane=genreValue||str(positioning.primaryLane,"the proposed repertoire lane");
   const adjacent=arr(positioning.adjacentLanes).map(value=>str(value,"").trim()).filter(Boolean).slice(0,3);
   const sourceCue=genre?.status==="Source-returned"?"a source-returned genre cue":"a proposed repertoire lane";
   answer="Working track position: "+lane+" is "+sourceCue+"; test "+(adjacent.join(" / ")||"adjacent lanes not yet established")+" as repertoire neighbours; use this as a starting point for track discovery, not an established artist identity or cross-platform genre match; validate against artist-approved positioning, vocal delivery, groove and arrangement before final pitch copy.";
  }
  if(index===4){
   const sourceAnswer=intelligence.answers[4]?.answer??answer;
   const regionalFitMatches=[...sourceAnswer.matchAll(/Regional (?:scene )?fit hypothesis[^.]*\./g)];
   const regionalFit=regionalFitMatches[regionalFitMatches.length-1]?.[0]
    ??sourceAnswer.match(/Regional fit cannot yet be assigned responsibly:[\s\S]*?\./)?.[0];
   if(regionalFit&&!/NOT GENERATED/i.test(regionalFit)){
    answer="Audience hypotheses, not analytics; proposed groups are research hypotheses, not observed listener groups; "+regionalFit.replace(/[.]$/,"")+"; this is not audience-demand evidence.";
   }else{
    answer="Audience and territory: No audience groups or target territory are assigned. Request artist-approved positioning, language, origin and goals; then collect attributable audience data or conduct documented listener research before proposing segments.";
   }
  }
  if(index===6&&!hasExecutableCampaignBriefForReport(input)){
   answer="No external campaign activation is proposed. Request an approved campaign brief with objective, target audience, resources and owner roles; prepare internal research only until approvals are recorded.";
  }
  if(index===7){
   const nextAction=buildNextActionLine(input);
   answer=nextAction.startsWith("Recommended next step:")
    ?"Next market decision: "+nextAction.slice("Recommended next step:".length).trim()
     :"Request artist-approved objectives, audience context and territory preferences; complete dated research before considering market activation.";
  }
  answer=normalizeTempoKeyCopy(answer,input);
  if(index===0){
   const audio=rec(input.sonicDna),canonical=adaptReportV2(input);
   const tonal=rec(canonical.tonalResolution??input.tonalResolution??rec(audio.harmonicFeatures).tonalResolution??audio.tonalResolution);
   if(tonal.status==="PROVISIONAL"&&tonal.tonic&&tonal.mode){
    const selected=String(tonal.tonic)+" "+String(tonal.mode);
    const agreement=finite(tonal.windowAgreement)?" ("+(Number(tonal.windowAgreement)*100).toFixed(0)+"% window agreement)":"";
    answer=answer.split("provisional "+selected+" tonal centre"+agreement).join("candidate "+selected+" tonal centre"+agreement);
   }
  }
  const limit=index===1?180:index===3||index===4?320:index===5?92:index===6||index===7?300:86;
  const compact=readerFacingCopy(completeCardCopy(answer,limit));
  return (labels[index]??item.question+" ")+compact;
 });
}

export function buildRegionalFitHypothesisLine(input:AuditReportInput):string{
 const sourceAnswer=buildArIntelligence(input).answers[4]?.answer??"";
 const matches=[...sourceAnswer.matchAll(/Regional (?:scene )?fit hypothesis[^.]*\./g)];
 const sourceLine=matches[matches.length-1]?.[0]??"";
 const evidence=rec(input.evidence);
 const context=rec(evidence.artistMarketContext);
 const profile=rec(evidence.artistDevelopmentContext??evidence.artistProfile);
 const origins=[str(context.artistOrigin,""),str(context.baseCity,""),str(context.homeTerritory,""),str(profile.nationality,""),str(profile.countryOfOrigin,""),str(profile.artistOrigin,"")].filter(Boolean);
 const languages=arr(context.languages??context.language??profile.languages??profile.language??evidence.language).map(value=>str(value,"")).filter(Boolean).slice(0,2);
 const cultures=arr(context.culturalContext??context.culturalReferences??profile.culturalBackground??profile.heritage).map(value=>str(value,"")).filter(Boolean).slice(0,1);
 const scenes=arr(context.sceneAffiliations??context.localScenes).map(value=>str(value,"")).filter(Boolean).slice(0,1);
 const anchors=[...origins,...scenes,...languages,...cultures].filter(Boolean).slice(0,2).map(value=>value.slice(0,36));
 if(anchors.length){
  return "Regional fit hypothesis: test "+anchors.join(" / ")+" through local tastemakers and comparable releases; scene relevance, not evidence of demand.";
 }
 const genreCue=sourceLine.match(/Regional scene fit hypothesis:\s*the\s+[^()]+\(([^)]+)\)/i)?.[1]?.trim();
 if(genreCue){
  const cue=genreCue.slice(0,48);
  return "Regional scene-fit hypothesis: research "+cue+" scenes, local media, radio and live circuits; validate with dated independent sources and artist strategy. No audience demand is inferred.";
 }
 if(sourceLine&&sourceLine.length<=200)return sourceLine;
 return "No target territory is proposed. Request artist-approved origin, language and scene context, then research local scenes and comparable releases; do not infer demand from genre alone.";
}

function formatAssessmentAnswer(input:AuditReportInput,index:number,label:string,max=170):string|null{
 const item=buildArIntelligence(input).answers[index];
 if(!item)return null;
 let answer=String(item.answer??"").replace(/\s+/g," ").trim();
 if(index===7)answer=answer.replace(/^Next market decision:\s*/i,"");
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
 if(!lines.some(line=>/^Arrangement development assessment:/i.test(line))){
  const arrangementSummary=buildArrangementGuidanceSummary(input);
  if(arrangementSummary)lines.push("Arrangement development assessment: "+arrangementSummary);
 }
 const assessment=sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),rec(input.evidence),rec(input.tonalResolution));
 const zeroConfidence=typeof assessment.confidence==="number"&&Number.isFinite(assessment.confidence)&&assessment.confidence<=0;
 if(zeroConfidence){
  const releaseRow=buildIdentityReconciliationRows(input).find(row=>row.field==="Release date");
  const releaseGate=hasReleaseDateConflict(input)||(releaseRow&&["Conflict","Release variant"].includes(releaseRow.status))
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
 // Preserve an explicit operator-approved key in the Page 4 creative narrative.
 // Assessment prose is deliberately stripped of uncorroborated machine key names;
 // the separately recorded human review is authoritative and must remain visible.
 // Use the adapter's merged canonical record: the persisted top-level resolver
 // may omit the separately stored operator review that remains in Sonic DNA.
 const canonicalTonal = rec(adaptReportV2(input).tonalResolution);
 const reviewedKey = rec(canonicalTonal.humanReview);
 if (reviewedKey.source === "operator_review" && str(reviewedKey.tonic, "") && (reviewedKey.mode === "major" || reviewedKey.mode === "minor")) {
  const keyLabel = str(reviewedKey.tonic, "") + " " + String(reviewedKey.mode);
  // Model-authored key commentary is superseded by the explicit human review.
  // Keep one concise, canonical statement instead of duplicating the same key
  // caveat in both the creative read and development points.
  for(let index=lines.length-1;index>=0;index--){
   if(/signal-only estimator|reviewed (?:value|key)|tonal reference|key candidate|competing key readings/i.test(lines[index]??""))lines.splice(index,1);
  }
  lines.push("Human-reviewed song key: " + keyLabel + ". The signal-only estimator remains provisional; use the reviewed key as the approved tonal reference.");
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
 const audienceLine=buildMandatoryArAnswerLines(input)[4];
 const audienceIndex=lines.findIndex(line=>line.startsWith("Audience and territory:"));
 if(audienceLine&&audienceIndex>=0)lines[audienceIndex]="Audience and territory: "+audienceLine.replace(/^5\. Audience\/territory:\s*/,"");
 const positioning=rec(rec(input.assessment).aAndRPositioning);
 const primary=str(positioning.primaryLane,"").trim();
 const adjacent=arr(positioning.adjacentLanes).map(value=>str(value,"").trim()).filter(Boolean)
  .filter(value=>value.toLowerCase()!==primary.toLowerCase()).slice(0,3);
 const sourceGenre=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre"&&row.status==="Source-returned");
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

export function buildLaneConstellationSummaryLine(input:AuditReportInput):string{
 const positioning=rec(rec(input.assessment).aAndRPositioning);
 const primary=str(positioning.primaryLane,"").trim();
 const adjacent=arr(positioning.adjacentLanes).map(value=>str(value,"").trim())
  .filter(Boolean).filter(value=>value.toLowerCase()!==primary.toLowerCase()).slice(0,3);
 const sourceGenre=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre"&&row.status==="Source-returned");
 const lanes=[primary,...adjacent].filter(Boolean);
 if(lanes.length){
  return readerFacingCopy(sanitizePublicReportLine(
   "LANE CONSTELLATION — Proposed repertoire lanes: "+lanes.join(" / ")+
   ". These are listening and research hypotheses, not audience analytics or commercial-performance evidence."+
   (sourceGenre?.value&&sourceGenre.value.toLowerCase()===primary.toLowerCase()
    ?" A music-platform source returned the genre tag: "+sourceGenre.value+"; it is not corroborated across platform records and remains a research cue, not a confirmed lane.":"")
  ));
 }
 return sourceGenre?.value
  ?"LANE CONSTELLATION — Source-returned genre cue: "+sourceGenre.value+"; adjacent research lanes are not established."
  :"LANE CONSTELLATION — Primary and adjacent repertoire lanes are not established from the supplied evidence.";
}

export function buildCatalogueAnswerLines(input:AuditReportInput):string[]{
 const line=formatAssessmentAnswer(input,5,"Release context",170);
 return line?[readerFacingCopy(sanitizePublicReportLine(line))]:[];
}

function sanitizeCrossSourceIdentityClaim(value:string,input:AuditReportInput):string{
 const albumConflict=buildIdentityReconciliationRows(input).some(row=>row.field==="Album"&&["Conflict","Release variant"].includes(row.status));
 if(!albumConflict)return value;
 return value.replace(/(?:the )?release date[^.]*?and title[^.]*?(?:matched|confirmed|cross-checked)[^.]*?(?:Apple Music|ID3)[^.]*\.?/i,
  "Apple Music supplies the release date and track title; the album/version difference remains unresolved, and this report does not establish a field-level Apple Music/ID3 match for those fields");
}
function sanitizeSingleSourceGenreClaim(value:string,input:AuditReportInput):string{
 const genre=buildIdentityReconciliationRows(input).find(row=>row.field==="Genre");
 if(!genre||genre.status!=="Source-returned"||!genre.value||!genre.source||!genre.value.trim())return value;
 const overstatesGenre=/\b(?:strong|primary|confirmed|validated|corroborated|consensus|established)\b.{0,70}\bgenre\b|\bgenre\b.{0,70}\b(?:strong|primary|confirmed|validated|corroborated|consensus|established)\b/i;
 const sentences=value.match(/[^.!?]+[.!?]?/g)??[value];
 let changed=false;
 const safe=sentences.map(sentence=>{
  if(!sentence.toLowerCase().includes(genre.value.toLowerCase())||!overstatesGenre.test(sentence))return sentence;
  changed=true;
  return genre.source+" returns "+genre.value+" as a source-returned genre cue; cross-platform genre consensus is not established.";
 }).join(" ").trim();
 return changed?safe:value;
}
export type SwotReviewerSection = { label: "STRENGTHS" | "WEAKNESSES" | "OPPORTUNITIES" | "THREATS"; items: string[]; inferenceCount: number; disclosure: string };
 
function uniqueFindingLines(items:string[]):string[]{
 const seen=new Set<string>();
 return items.filter(item=>{
  const key=item.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  if(!key||seen.has(key))return false;seen.add(key);return true;
 });
}

export function buildSwotEvidenceGapAction(label:string,input:AuditReportInput):string{
 const evidence=rec(input.evidence);
 const identity=buildIdentityReconciliationRows(input);
 const unresolvedIdentity=identity.filter(row=>["Artist","Track","Album","Recording code","Release code","Label"].includes(row.field)&&!["Cross-checked","Matched","DETERMINED"].includes(row.status)).map(row=>row.field);
 const rightsCleared=evidence.rightsClearanceVerified===true&&evidence.masterApprovalVerified===true;
 if(label==="STRENGTHS")return "Creative strength is not asserted without a human listening finding; the supplied evidence does not establish one. Action: complete a time-coded human review of the hook, performance, arrangement and production.";
 if(label==="WEAKNESSES")return "Creative weakness is not inferred from spectral measurements or catalogue discrepancies alone; the supplied evidence does not establish one. Action: complete a time-coded review of mix translation, dynamics and transitions before documenting a specific issue.";
 if(label==="OPPORTUNITIES")return "Opportunity is not inferred from an evidence gap; no track-specific opportunity is established from the supplied artist and market evidence. Action: request a documented artist brief, audience context and asset permissions, then research relevant scenes from dated sources without inferring demand.";
 if(label==="THREATS"){
  const risks:string[]=[];
  if(unresolvedIdentity.length)risks.push("recording/release fields still need source checks ("+unresolvedIdentity.join(", ")+")");
  if(!rightsCleared)risks.push("master/composition ownership, splits, sample clearance or master approval need documentary confirmation");
  if(!hasVerifiedCommercialMetrics(evidence))risks.push("no attributable audience or campaign-performance baseline was supplied");
  return risks.length
   ?"Threats are not asserted from missing metadata or telemetry alone; no track-specific threat is established. Outstanding business/delivery diligence: "+risks.join("; ")+". Action: assign a responsible role, retain source documents and hold external activation until applicable gates are cleared."
   :"No additional business threat is established by the supplied record. Maintain a dated rights, delivery and first-party measurement register before expanding activity.";
 }
 return "No track-specific finding is supported by the current evidence. Complete a time-coded human review and retain source references before making a decision.";
}

function isBusinessDeliveryRiskLine(value:string):boolean{
 return /\b(?:rights?|credits?|distributor|release[- ]date|release version|version identity|ownership|sample clearance|master approval|delivery|catalogue identity|recording identity|publishing splits|business\/delivery risks|source metadata|metadata gaps|identifier gaps?|ISRC|UPC)\b/i.test(value);
}

function isEvidenceGapOnlySwotLine(value:string):boolean{
 return /\b(?:undetermined|unknown|unavailable|unresolved|unreconciled|undocumented|not supplied|not provided|not established|not assessed|not measured|not confirmed|not verified|unverified|unconfirmed|cannot be scored|requires? (?:a )?human listening review|requires? (?:a )?review|pending)\b/i.test(value);
}

function supportedCreativeWeaknesses(items:string[]):string[]{
 return uniqueFindingLines(items.filter(item=>!isBusinessDeliveryRiskLine(item)&&!isEvidenceGapOnlySwotLine(item)));
}

function isIdentifierAvailabilityGap(value:string):boolean{
 return /\b(?:ISRC|UPC|recording code|release code|identifier)\b/i.test(value)
  && /\b(?:not supplied|not provided|unavailable|missing|undetermined|unconfirmed|unverified)\b/i.test(value);
}

export function buildSwotSmartSections(input: AuditReportInput, assessmentOverride?: Record<string,unknown>): SwotReviewerSection[] {
 const intelligence=buildArIntelligence(input);
 const canonicalAssessment=assessmentOverride??sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),rec(input.evidence),rec(input.tonalResolution));
 const creative=buildStrengthRiskSummary(input,canonicalAssessment);
 const strengths=uniqueFindingLines(creative.strengths.filter(value=>!isEvidenceGapOnlySwotLine(value)).map(value=>sanitizeSingleSourceGenreClaim(sanitizeCrossSourceIdentityClaim(value,input),input)));
 const weaknesses=supportedCreativeWeaknesses(creative.risks);
 const existingOpportunities=uniqueFindingLines((intelligence.swot.find(group=>group.category.toLowerCase()==="opportunities")?.items??[]).filter(isReportableSwotItem).filter(item=>!/(?:artist-approved|target audience|no target territory|no audience segment|not established|not supplied)/i.test(item)));
 const opportunities=existingOpportunities;
 const existingThreats=uniqueFindingLines((intelligence.swot.find(group=>group.category.toLowerCase()==="threats")?.items??[])
  .filter(isReportableSwotItem)
  .filter(item=>!/(audience|territory|marketability|commercial performance|telemetry|demand forecast)/i.test(item)));
 const explicitlyDocumentedBusinessRisks=uniqueFindingLines(arr(canonicalAssessment.risks)
  .map(value=>str(value,"").trim())
  .filter(value=>value&&isBusinessDeliveryRiskLine(value)&&!isIdentifierAvailabilityGap(value)));
 const threats=uniqueFindingLines([...existingThreats,...explicitlyDocumentedBusinessRisks]);
 const readable=(items:string[])=>items.map(item=>readerFacingCopy(sanitizePublicReportLine(item))).filter(Boolean);
 const countNonProposed=(items:string[])=>items.filter(item=>!/^\s*\[PROPOSED\]/i.test(item)).length;
 const section=(label:SwotReviewerSection["label"],items:string[]):SwotReviewerSection=>{
  const findings=readable(items);
  const disclosure=findings.length?"":readerFacingCopy(sanitizePublicReportLine(buildSwotEvidenceGapAction(label,input)));
  return {label,items:findings,inferenceCount:countNonProposed(findings),disclosure};
 };
 return [
  section("STRENGTHS",strengths),
  section("WEAKNESSES",weaknesses),
  section("OPPORTUNITIES",opportunities),
  section("THREATS",threats)
 ];
}

export function buildSwotSmartLines(input: AuditReportInput): string[] {
 const intelligence=buildArIntelligence(input);
 const creative=buildStrengthRiskSummary(input,sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),rec(input.evidence),rec(input.tonalResolution)));
 const strengths=uniqueFindingLines(creative.strengths.filter(value=>!isEvidenceGapOnlySwotLine(value)).map(value=>sanitizeSingleSourceGenreClaim(sanitizeCrossSourceIdentityClaim(value,input),input)));
 const weaknesses=supportedCreativeWeaknesses(creative.risks);
 const businessRisks=uniqueFindingLines(creative.businessRisks.filter(value=>!isIdentifierAvailabilityGap(value)));
 const existingOpportunities=uniqueFindingLines((intelligence.swot.find(group=>group.category.toLowerCase()==="opportunities")?.items??[]).filter(isReportableSwotItem).filter(item=>!/(?:artist-approved|target audience|no target territory|no audience segment|not established|not supplied)/i.test(item)));
 const opportunities=existingOpportunities;
 const existingThreats=uniqueFindingLines((intelligence.swot.find(group=>group.category.toLowerCase()==="threats")?.items??[])
  .filter(isReportableSwotItem)
  .filter(item=>!/(audience|territory|marketability|commercial performance|telemetry|demand forecast)/i.test(item)));
 const threats=uniqueFindingLines([...existingThreats,...businessRisks]);
 const compact=(value:string)=>readerFacingCopy(completeCardCopy(value,145));
 const render=(label:string,prefix:string,items:string[])=>{
  if(!items.length)return label+": "+readerFacingCopy(sanitizePublicReportLine(buildSwotEvidenceGapAction(label,input)));
  return label+": "+items.map((item,index)=>prefix+(index+1)+" — "+compact(item)).join(" ");
 };
 return [
  render("STRENGTHS","S",strengths),
  render("WEAKNESSES","W",weaknesses),
  render("OPPORTUNITIES","O",opportunities),
  render("THREATS","T",threats),
  (()=>{ 
   const actions:string[]=[];
   const conflicts=buildIdentityReconciliationRows(input).filter(row=>["Conflict","Release variant"].includes(row.status)).map(row=>row.field);
   if(conflicts.length)actions.push("Resolve the "+conflicts.join(" and ").toLowerCase()+" difference against distributor/catalogue records.");
   const arrangement=mergedVocalArrangementSource(input);
   const reportableArrangement=buildPage3ArrangementEvidence(input);
   if(reportableArrangement.sections.length&&!hasHumanReviewedFinalChorusOutro(normalizeArrangementSections(arrangementSectionsFrom(arrangement)),arrangement.humanArrangementReview))
    actions.push("Complete a human listening review of the hook, section labels and transition map.");
   const rightsGates=arr(rec(rec(input.marketPlacement).commercialStrategy).catalogueAndRightsGates)
    .map(value=>str(value,"").trim()).filter(Boolean).slice(0,2);
   const specificRightsRisks=creative.businessRisks.filter(value=>/(rights|credit|version|release|sample|ownership|delivery)/i.test(value)).slice(0,1);
   actions.push(...rightsGates,...specificRightsRisks.map(value=>"Confirm master/composition ownership, composition splits, sample clearance and master approval before external pitching. Track-specific rights/delivery finding: "+value));
   const evidence=rec(input.evidence);
   const rightsCleared=evidence.rightsClearanceVerified===true&&evidence.masterApprovalVerified===true;
   if(!rightsCleared&&!rightsGates.length&&!specificRightsRisks.length)
    actions.push("Confirm master/composition ownership, composition splits, sample clearance and master approval before external pitching.");
   return actions.length?"NEXT ACTIONS: "+actions.map((action,index)=>"A"+(index+1)+" — "+action).join(" ")
    :"NEXT ACTIONS: A1 — Request artist-approved objectives and positioning. A2 — Complete source-backed rights and identity checks. A3 — Record human listening decisions before external activation.";
  })(),
 ];
}
function normalizePlatformPublishingLanguage(value:string):string{
 return value
  .replace(/schedule releases on YouTube for Artists and Instagram Reels/gi,"publish official videos, visualizers and Shorts on YouTube; schedule Instagram Reels separately; manage uploads, metadata and analytics in YouTube Studio; use YouTube for Artists resources for artist-channel guidance")
  .replace(/assign a social-media manager/gi,"appoint a social-media manager (appointment pending)")
  .replace(/social-media manager to monitor engagement rates/gi,"social-media manager (appointment pending) to report attributable engagement");
}
export function buildReleasePrioritiesLine(input:AuditReportInput):string{
 const raw=rec(input.assessment),rawStrategy=rec(raw.releaseStrategy);
 const suppliedPriorities=arr(raw.releasePriorities);
 const candidate:Record<string,any>={...raw,releaseStrategy:{...rawStrategy,priorities:suppliedPriorities.length?suppliedPriorities:arr(rawStrategy.priorities)}};
 const assessment=sanitizeAssessmentForEvidence(candidate,rec(input.sonicDna),rec(input.evidence));
 const strategy=rec(assessment.releaseStrategy),promotion=rec(assessment.promotionPlan);
 const priorities=arr(strategy.priorities??promotion.releasePriorities)
  .map(value=>str(value,"").trim()).filter(value=>value&&!/^(?:not supplied|not provided|not available)$/i.test(value)).slice(0,5);
 const identityRows=buildIdentityReconciliationRows(input);
 const albumConflict=identityRows.some(row=>/album/i.test(String(row.field??""))&&/Conflict|Release variant|Unconfirmed/i.test(String(row.status??"")));
 const identifiersUnresolved=identityRows.some(row=>/ISRC|UPC|recording code|release code/i.test(String(row.field??""))&&!/^(?:Cross-checked|DETERMINED)$/i.test(String(row.status??"")));
 if(identifiersUnresolved)priorities.unshift("Confirm the missing ISRC/UPC recording identifiers with the distributor before approving catalogue metadata or external campaign copy.");
 if(albumConflict)priorities.unshift("Resolve the EP/album version difference with the distributor before approving catalogue metadata or external campaign copy.");
 const evidence=rec(input.evidence);
 if(evidence.rightsClearanceVerified!==true||evidence.masterApprovalVerified!==true)
  priorities.unshift("Confirm rights, credits and master delivery approvals, including master/composition ownership, composition splits and sample clearance, before external use.");
 return priorities.length?priorities.slice(0,5).join(" "):"No additional release blocker is supported by the supplied record. Confirm artist-approved objectives, rights clearance and delivery requirements before committing campaign resources.";
}
export function buildPublishingRolesLine(input:AuditReportInput):string{
 if(!hasExecutableCampaignBriefForReport(input))return "No campaign or publishing owner assignments were supplied. Confirm writer/publisher splits and publishing administration; assign an accountable campaign lead before external activity, then name the A&R and rights role-holders. Do not invent named owners.";
 const assessment=rec(input.assessment),strategy=rec(assessment.releaseStrategy);
 const roles=arr(assessment.publishingRoles??strategy.publishingRoles)
  .map(value=>{
   if(typeof value==="string")return value.trim();
   const item=rec(value);
   return [str(item.role,""),str(item.owner,""),str(item.responsibility,"")].filter(Boolean).join(": ");
  }).filter(Boolean).slice(0,5);
 return roles.length?roles.join(" | "):"No publishing or campaign role assignments were supplied. Request the rights/credit contact and assign an accountable campaign lead before external activity.";
}
export function buildPlaylistArchetypesLine(input:AuditReportInput):string{
 if(!hasExecutableCampaignBrief(rec(input.evidence)))return "No playlist category is selected. After artist objectives, audience and resources are approved, research official/curator categories; log source, date, eligibility and route. No placement is claimed.";
 const assessment=sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),rec(input.evidence),rec(input.tonalResolution));
 const promotion=rec(assessment.promotionPlan);
 const archetypes=arr(promotion.playlistCategories).map(value=>str(value,"").trim()).filter(Boolean).slice(0,3);
 const prefix="Illustrative playlist research directions (not verified targets): ";
 const fallback="";
 const selected:string[]=[];
 for(const archetype of archetypes){
  const candidate=[...selected,archetype].join("; ");
  if(candidate.length<=200-prefix.length){selected.push(archetype);continue;}
  if(!selected.length){
   const budget=200-prefix.length;
   const shortened=archetype.slice(0,budget).replace(/\s+\S*$/,"").trim();
   if(shortened)selected.push(shortened);
  }
  break;
 }
 const categories=selected.length?selected.join("; "):"";
 return categories?prefix+categories:"No playlist category is selected. Research current categories from official platform/curator sources; log source, date, eligibility and submission route. No placement is claimed.";
}
export function buildCommercialStrategyLines(input: AuditReportInput): string[] {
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
  :positioningSummary||"No primary creative lane is selected. Complete a human listening review, corroborate genre descriptors across sources and compare verified repertoire references before proposing a lane.";
 const artist=rec(strategy.artistMarketPositioning);
 const positioningStatus=str(artist.status,"not_supplied");
 const positioningLabel=positioningStatus==="observed"?"artist-context supplied":positioningStatus==="proposed"?"working hypothesis":"artist context not supplied";
 const positioningStatement=completeCardCopy(str(artist.statement,"No artist-approved positioning statement is available. Request an approved bio, creative point of view, goals and repertoire before drafting."),145);
 const audienceSegments=arr(artist.audienceSegments).map(value=>str(value,"")).filter(Boolean).slice(0,3);
 const audienceLabel=audienceSegments.length
  ?(positioningStatus==="observed"?"artist-context segments: ":"audience hypotheses to validate: ")+audienceSegments.join(", ")
  :"No audience segment is established. Collect platform-native analytics or conduct documented qualitative listener research; do not infer segments from audio alone.";
 const territory=rec(plan.territoryPriorities);
 const territoryTop=arr(territory.territories).map(value=>rec(value)).slice(0,3)
  .map(value=>str(value.countryCode,"")+" "+(typeof value.value==="number"&&Number.isFinite(value.value)?value.value:0).toLocaleString("en-US")).filter(Boolean);
 const territoryLine=territory.status==="available"
  ?"Territory evidence ("+str(territory.provider,"provider")+", "+str(territory.metric,"metric")+", "+str(territory.reportingPeriod,"period")+"): "+territoryTop.join("; ")+"."
  :"Territory ranking withheld: "+completeCardCopy(str(territory.reason, "No dated provider-attributed territory data was supplied. Research artist-approved origin, language and scene context from current sources; do not infer demand."),150);
 const presence=arr(plan.playlistPresence).slice(0,2).map(value=>{
  const item=rec(value);return str(item.name,"")+" ("+str(item.provider,"provider")+", ISRC present in provider result)";
 }).filter(Boolean);
 const targets=arr(plan.playlistTargets).slice(0,2).map(value=>{
  const item=rec(value);const status=str(item.matchStatus,"membership_unverified").replace(/_/g," ");
  return str(item.name,"")+" ("+str(item.provider,"provider")+", "+status+")";
 }).filter(Boolean);
 const coverage=rec(plan.isrcCoverage);
 const artistIntelligence=rec(rec(input.evidence).artistIntelligence);
 const community=rec(artistIntelligence.communityMetrics);
 const trackCommunity=rec(artistIntelligence.trackCommunityMetrics);
 const listenBrainz=rec(artistIntelligence.listenBrainzMetrics);
 const mixcloudProfile=rec(artistIntelligence.mixcloudProfileMetrics);
 const mixcloudShow=rec(artistIntelligence.mixcloudCloudcastMetrics);
 const chartmetricProfile=rec(artistIntelligence.chartmetricProfile);
 const artistProjection=rec(artistIntelligence.projection);
 const artistEvidenceConflicts=arr(artistIntelligence.evidenceConflicts);
 const chartmetricCandidate=rec(artistIntelligence.chartmetricCandidate);
 const chartmetricPlatformParts=Object.entries(rec(chartmetricProfile.platformStatistics)).flatMap(([platform,value])=>{
  const fields=Object.entries(rec(value)).filter((entry):entry is [string,number]=>typeof entry[1]==="number"&&Number.isFinite(entry[1])).slice(0,2);
  return fields.map(([field,metricValue])=>platform+" "+field.replace(/_/g," ")+" "+metricValue.toLocaleString("en-US"));
 }).slice(0,4);
 const chartmetricSummary=[
  typeof chartmetricCandidate.spotifyMonthlyListeners==="number"?"Spotify monthly listeners "+chartmetricCandidate.spotifyMonthlyListeners.toLocaleString("en-US"):null,
  typeof chartmetricCandidate.spotifyFollowers==="number"?"Spotify followers "+chartmetricCandidate.spotifyFollowers.toLocaleString("en-US"):null,
  typeof chartmetricProfile.chartmetricScore==="number"?"cross-platform score "+chartmetricProfile.chartmetricScore.toLocaleString("en-US"):null,
  typeof chartmetricProfile.chartmetricRank==="number"?"cross-platform rank "+chartmetricProfile.chartmetricRank.toLocaleString("en-US"):null,
  chartmetricPlatformParts.length?"platform counters/ranks "+chartmetricPlatformParts.join(", "):null,
 ].filter((value):value is string=>Boolean(value));
 const communityParts=[
  typeof community.listeners==="number"?"Last.fm listeners "+community.listeners.toLocaleString("en-US"):null,
  typeof community.playcount==="number"?"Last.fm artist plays "+community.playcount.toLocaleString("en-US"):null,
  typeof listenBrainz.totalListenCount==="number"?"ListenBrainz community listens "+listenBrainz.totalListenCount.toLocaleString("en-US"):null,
  typeof mixcloudProfile.followerCount==="number"?"Mixcloud uploader followers "+mixcloudProfile.followerCount.toLocaleString("en-US"):null,
  typeof mixcloudProfile.listenCount==="number"?"Mixcloud uploader listens "+mixcloudProfile.listenCount.toLocaleString("en-US"):null,
  chartmetricSummary.length?"Chartmetric vendor indicators: "+chartmetricSummary.join("; "):null,
  typeof trackCommunity.listeners==="number"?"Last.fm track listeners "+trackCommunity.listeners.toLocaleString("en-US"):null,
  typeof trackCommunity.playcount==="number"?"Last.fm track plays "+trackCommunity.playcount.toLocaleString("en-US"):null,
 ].filter((value):value is string=>Boolean(value));
 const mixcloudShowParts=[
  typeof mixcloudShow.playCount==="number"?"show plays "+mixcloudShow.playCount.toLocaleString("en-US"):null,
  typeof mixcloudShow.listenerCount==="number"?"show listeners "+mixcloudShow.listenerCount.toLocaleString("en-US"):null,
  typeof mixcloudShow.favoriteCount==="number"?"show favourites "+mixcloudShow.favoriteCount.toLocaleString("en-US"):null,
 ].filter((value):value is string=>Boolean(value));
 const creditStatus=str(artistIntelligence.contributorCreditStatus,"");
 const creditLine=arr(artistIntelligence.contributorCredits).slice(0,1).map(value=>{
  const credit=rec(value);return str(credit.name,"")+" — "+str(credit.role,"").replace(/_/g," ");
 }).filter(value=>!value.startsWith(" — "));
 const rankedLeads=arr(rec(artistIntelligence.placement).opportunities).slice(0,2).map(value=>{
  const item=rec(value),candidate=rec(item.candidate);
  return str(candidate.name,"")+" ("+(typeof item.relevanceScore==="number"?item.relevanceScore:"n/a")+"/100 relevance; not a placement)";
 }).filter(value=>!value.startsWith(" ("));
 const artistEvidenceLine=[
  territory.status==="available"?completeCardCopy(territoryLine,65):"Territory ranking withheld: no dated provider-attributed data.",
  creditLine.length?"Source-returned contributor credits: "+creditLine.join("; "):creditStatus==="withheld_pending_commercial_permission"?"Contributor credits withheld pending commercial-use permission for the source.":"Contributor credits not returned by the configured source.",
  communityParts.length?"Community and platform indicators: "+communityParts.join("; ")+". Community counters are not DSP stream totals; Chartmetric values are vendor-aggregated platform metrics, not first-party account exports or verified engagement rates.":"",
  mixcloudShowParts.length?"Mixcloud cloudcast-level indicators: "+mixcloudShowParts.join("; ")+". These describe the submitted show only, not artist-wide performance or DSP totals.":"",
  typeof artistProjection.score==="number"?"Commercial performance evidence score: "+artistProjection.score+"/100 (licensed or artist-authorised measures only).":"Commercial performance score withheld: qualifying multi-source licensed or artist-authorised performance evidence is not available.",
  artistEvidenceConflicts.length?"Source measurements conflict for "+artistEvidenceConflicts.length+" metric group(s); no provider value was silently preferred.":"",
  "Confirmed DSP streams, verified engagement and audience geography: unavailable unless separately supplied by an authorised source.",
  rankedLeads.length?"Playlist relevance lead: "+rankedLeads[0]+".": "",
 ].filter(Boolean).join(" ");
 const playlistLine=[
  presence.length?"Catalogue playlist records: "+presence.join("; "):"",
  targets.length?"Research leads only: "+targets.join("; "):"",
  !presence.length&&!targets.length?"No provider playlist leads were returned. Action: prepare category-level research from official platform and curator sources; record source, date, eligibility and submission route.":"",
  str(coverage.boundaryNote,"Catalogue presence is not proof of audience demand or editorial placement."),
  artistEvidenceLine,
 ].filter(Boolean).join(" ");

 const partnerCriteria=arr(strategy.partnerFitCriteria).map(value=>str(value,"")).filter(Boolean).slice(0,1);
 const rightsGates=arr(strategy.catalogueAndRightsGates).map(value=>str(value,"")).filter(Boolean).slice(0,2);
 const sync=rec(strategy.syncFit);
 const syncStatus=str(sync.status,"REVIEW_REQUIRED");
 const syncLine=syncStatus==="BLOCKED"
  ?"Sync suitability: blocked; A&R review required before proposing a placement"
  :Object.keys(sync).length?"Sync suitability: "+syncStatus.replace(/_/g," ").toLowerCase()+".":"Sync suitability has not been assessed. Review rights, metadata, intended use and approved master materials before proposing a placement.";
 const rightsSummary=rightsGates.length?completeCardCopy(rightsGates.join(" "),65)
  :"Rights clearance is not documented. Confirm master/composition ownership, splits, sample clearance, credits and master approval before external use.";
 const partnerLine=syncLine+" Rights clearance: "+rightsSummary+"; partner fit: "+(partnerCriteria[0]??"No partner-fit criteria were supplied. Define objectives, catalogue fit, required capabilities and diligence checks before outreach.")+".";
 const kpis=arr(strategy.kpis).map(value=>rec(value)).slice(0,4).map(item=>{
  const status=str(item.status,"awaiting_telemetry");
  return str(item.metric,"KPI")+" ["+(status==="actionable"?"action to complete":status==="verify_source"?"source check":"awaiting telemetry")+"]";
 }).filter(Boolean);
 const lines=[
  "Commercial plan: "+str(strategy.marketVerdict,"PROPOSED")+" · "+lifecycle+" · "+(syncStatus==="BLOCKED"?"SYNC BLOCKED":syncStatus==="READY"?"SYNC REVIEWED":"SYNC REVIEW REQUIRED")+" · release date "+releaseDateStatus+" · marketability and campaign performance are not scored without attributable telemetry.",
  commercialLaneSummary,
   "Audience: "+audienceLabel+". Artist proposition ("+positioningLabel+"): "+positioningStatement,
  completeCardCopy(territoryLine + " " + (artistEvidenceLine || "Credits and audience evidence are not available from configured sources."),230),
  partnerLine+" Measurement plan: "+(kpis.join("; ")||"Define a baseline and KPI plan with source, metric, reporting period and decision trigger after artist objectives are approved; do not invent targets.")+". No stream, listener, revenue or conversion result is assumed.",
 ];
 return lines.map(line=>readerFacingCopy(sanitizePublicReportLine(completeCardCopy(line,230)))).filter(Boolean);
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

function plainAandRNowCopy(value:string):string {
 return readerFacingCopy(value)
  .replace(/\bsource-attributed\b/gi,"from the distributor or music platform")
  .replace(/\brelease-version mapping\b/gi,"correct release version")
  .replace(/\bcatalogue reactivation\b/gi,"bring the track back to listeners")
  .replace(/\bhuman listening review\b/gi,"listen through the full track")
  .replace(/\bplatform-backed baseline\b/gi,"current platform performance")
  .replace(/\boperational readiness\b/gi,"release preparation")
  .replace(/\bcommercial telemetry\b/gi,"music-platform performance")
  .replace(/\bevidence gaps?\b/gi,"details to confirm")
  .replace(/\bdependencies\b/gi,"prerequisites")
  .replace(/\bprovenance\b/gi,"source information")
  .replace(/\bpost-release catalogue reactivation\b/gi,"post-release campaign to bring the track back to listeners")
  .replace(/\bpre-release campaign\b/gi,"launch campaign")
  .replace(/\bsource-attributed\b/gi,"listed by the distributor or music platform")
  .replace(/\bmatched records?\b/gi,"records listed by the music platform")
  .replace(/\bmatched source\b/gi,"distributor details")
  .replace(/\bmatched\b/gi,"listed")
  .replace(/\bsource information\b/gi,"source details")
  .replace(/\bdetails to confirm\b/gi,"next steps")
  .replace(/\bdependency\b/gi,"required step")
  .replace(/\bdependencies\b/gi,"required steps")
  .replace(/\bprovenance\b/gi,"source")
  .replace(/\btelemetry\b/gi,"platform results")
  .replace(/\bcommercial viability\b/gi,"commercial potential")
  .replace(/\boperational gate\b/gi,"practical check")
  .replace(/\bevidence(?:-based)?\b/gi,"supporting information")
  .replace(/\bconfidence score\b/gi,"assessment score")
  .replace(/\bpost-release catalogue reactivation\b/gi,"campaign to bring the released track back to listeners")
  .replace(/\bcatalogue reactivation\b/gi,"campaign to bring the released track back to listeners");
}

function buildNextActionFromEvidenceGap(gap:string,postRelease:boolean):string{
 const cleanGap=gap.trim();
 if(/recording ident|recording code|identifier|\\bISRC\\b|\\bUPC\\b|album|release version|track version|catalog(?:ue)?/i.test(cleanGap))
  return postRelease
   ?"Confirm the correct released track version and recording identifiers with the distributor before approving catalogue metadata or external campaign copy."
   :"Confirm the correct master version and recording identifiers with the distributor before delivery or DSP pitching.";
 if(/rights|clearance|ownership|sample|publishing split/i.test(cleanGap))
  return "Confirm master and composition ownership, sample clearance and delivery permissions before external pitching or distribution.";
 if(/human listening|vocal|arrangement|section label|mix|mastering/i.test(cleanGap))
  return "Complete the outstanding human listening review against the submitted master and approve only cues that are audible in the recording.";
 if(/genre|lane|playlist/i.test(cleanGap))
  return "Corroborate the supplied genre cue against independent catalogue sources and artist-approved repertoire before using it in external pitch copy.";
 if(/tempo|key|tonal|pulse/i.test(cleanGap))
  return "Review the candidate tempo and tonal readings against the master before using them in metadata or production decisions.";
 return plainAandRNowCopy(cleanGap);
}

export function buildNextActionLine(input: AuditReportInput): string {
 const evidence=rec(input.evidence);
 const assessment=sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),evidence),recommendation=str(rec(assessment.releaseStrategy).recommendation,"");
 const usableRecommendation=/^(?:not supplied|not provided|not available)$/i.test(recommendation)?"":recommendation;
 // The cover's second paragraph is separate assessment prose; apply the same
 // identity truth guard used by the executive summary before it reaches the PDF.
 const guardedRecommendation=usableRecommendation?plainAandRNowCopy(sanitizeExecutiveSummaryIdentityClaims(usableRecommendation,input)):"";
 const albumIdentityConflict=buildIdentityReconciliationRows(input).some(row=>row.field==="Album"&&["Conflict","Release variant"].includes(row.status));
 const unsupportedCrossSourceClaim=/\b(?:confirmed|matched|verified)\b.{0,90}\b(?:Apple Music|ID3|audio file tags)\b|\b(?:Apple Music|ID3|audio file tags)\b.{0,90}\b(?:confirmed|matched|verified)\b/i.test(guardedRecommendation);
 const identityRows=buildIdentityReconciliationRows(input);
 const albumRow=identityRows.find(row=>row.field==="Album");
 const criticalIdentityPending=identityRows.some(row=>
  ["Artist","Track","Album","Release date","Recording code","Release code","Label"].includes(row.field)
  && !/^(?:Cross-checked|DETERMINED)$/i.test(String(row.status??"")));
 const conflictingAlbumValues=albumIdentityConflict?str(albumRow?.value,"").split(/\s+vs\s+/i).map(value=>value.trim()).filter(value=>value.length>2):[];
 const namesUnresolvedAlbum=conflictingAlbumValues.some(value=>guardedRecommendation.toLowerCase().includes(value.toLowerCase()));
 const unsupportedAlbumStatement=albumIdentityConflict&&(/\b(?:as part of|from)\b[^.!?]{0,100}\b(?:EP|album)\b/i.test(guardedRecommendation)||namesUnresolvedAlbum);
 const safeRecommendation=guardedRecommendation&&!criticalIdentityPending&&!/^Recording identity needs a final check:/i.test(guardedRecommendation)&&!/(?:competing key readings|key reading|tempo reading|tonal centre|\bBPM\b|\bpulse\b)/i.test(guardedRecommendation)&&!(albumIdentityConflict&&(unsupportedCrossSourceClaim||unsupportedAlbumStatement))?guardedRecommendation:"";
 const marketing=buildArIntelligence(input).marketingContext;
 // A submitted DSP URL is direct evidence that the recording is already
 // distributed. Do not let an incomplete marketing-context object turn that
 // into pre-release instructions.
 const hasDspLink=hasSubmittedDspDestination(evidence);
 const lifecycle=hasDspLink||buildReleaseDateStatus(input).context==="POST-RELEASE"?"POST_RELEASE":marketing.lifecycle;
 const postRelease=lifecycle==="POST_RELEASE";
 const candidateGaps=arr(assessment.evidenceGaps).map(value=>str(value,"").trim()).filter(Boolean);
 const firstGap=candidateGaps.find(gap=>!(postRelease&&/pre-release|pre-save|cover-art delivery|pre-release asset/i.test(gap)))??"";
 const gapAction=!safeRecommendation&&firstGap?buildNextActionFromEvidenceGap(firstGap,postRelease):"";
 const unresolvedIdentity=identityRows.filter(row=>["Artist","Track","Album","Release date","Recording code","Release code","Label"].includes(row.field)&&!/^(?:Cross-checked|DETERMINED)$/i.test(String(row.status??"")));
 const identityAction=!safeRecommendation&&unresolvedIdentity.length
  ?(postRelease
    ?"Confirm the recording identity and correct released track version and identifiers with the distributor before approving catalogue metadata, reactivation or external campaign copy."
    :"Pre-release: confirm the recording identity and correct master version and identifiers with the distributor before delivery or DSP pitch submission.")
  :"";
 const rightsPending=evidence.rightsClearanceVerified!==true||evidence.masterApprovalVerified!==true;
 const rightsAction=!safeRecommendation&&!identityAction&&rightsPending
  ?(postRelease
    ?"Confirm master/composition ownership, composition rights and sample clearance, and document master approval before any catalogue reactivation or external pitch."
    :"Pre-release: confirm master/composition ownership, composition rights and sample clearance, and document master approval before distributor delivery or DSP pitch submission.")
  :"";
 const selected=safeRecommendation&&!hasMarketingLifecycleConflict(safeRecommendation,lifecycle)?safeRecommendation:identityAction||rightsAction||gapAction;
 return selected
  ?"Recommended next step: "+selected
  :"Request artist-approved objectives and positioning, complete source-backed identity and rights checks, and record a human listening review before external activation.";
}

function hasSubmittedDspDestination(evidence:Record<string,unknown>):boolean {
 const direct=[evidence.dspLink,evidence.dspUrl,evidence.spotifyUrl,evidence.appleMusicUrl,evidence.tidalUrl,evidence.youtubeMusicUrl];
 const submitted=[...arr(evidence.dspLinks),...arr(evidence.catalogLinks),...arr(evidence.submittedLinks)];
 if(direct.some(value=>/^https?:\/\//i.test(str(value,"").trim()))
   ||submitted.some(value=>/^https?:\/\//i.test(str(value,"").trim())))return true;
 return [...arr(evidence.sources),...arr(evidence.catalogSources)].some(value=>{
  const source=rec(value),url=str(source.url,str(source.sourceUrl,str(source.canonicalUrl,""))).trim();
  const provider=str(source.provider,str(source.platform,""));
  return /^https?:\/\//i.test(url)&&/(?:spotify|apple[ _-]?music|tidal|deezer|youtube(?: music)?|amazon music)/i.test(provider+" "+url);
 });
}

function buildArIntelligence(input: AuditReportInput) {
 const evidence=rec(input.evidence),audio=rec(input.sonicDna);
 const status=metadataFieldStatus(evidence,"releaseDate");
 const provenanceValue=rec(evidence.fieldProvenance).releaseDate;
 const provenanceSource=typeof provenanceValue==="string"?provenanceValue:str(rec(provenanceValue).source,str(rec(provenanceValue).provider,""));
 const source=metadataFieldSource(evidence,"releaseDate").replace("Field source: ","");
 const usableProvenance=Boolean(provenanceSource&&!/^(?:unknown|unavailable|unverified|not[_ ]supplied)$/i.test(provenanceSource));
 const attributed=(source!=="unavailable"&&(status.startsWith("Cross-checked")||status.startsWith("Available")||status.startsWith("Returned")))||usableProvenance;
 const humanizeSource=(value:string)=>value
  .replace(/^apple_music$/i,"Apple Music")
  .replace(/^distributor_record$/i,"Distributor record")
  .replace(/^musicbrainz$/i,"MusicBrainz")
  .replace(/^id3$/i,"ID3")
  .replace(/[_-]+/g," ")
  .replace(/(^|[ _-])([a-z])/g,(_match,prefix,letter)=>prefix+letter.toUpperCase());
 const resolvedSource=source!=="unavailable"?humanizeSource(source):humanizeSource(provenanceSource);
 const enrichedEvidence={...evidence,releaseDateSource:attributed?resolvedSource:"",fieldProvenance:{...rec(evidence.fieldProvenance),releaseDate:attributed?resolvedSource:""}};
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
 const humanListeningReview=rec(vocalArrangementAnalysis.humanArrangementReview);
 const evidenceForArIntelligence={...enrichedEvidence,humanListeningReview};
 const canonicalReportData=adaptReportV2(input);
 const result=buildReconciledArIntelligence({evidence:evidenceForArIntelligence,sonicDna,assessment:rec(input.assessment),tonalResolution:rec(input.tonalResolution),tempoResolution:canonicalReportData.tempo as unknown as Record<string,unknown>,generatedAt:input.generatedAt});
 const sourceAlignedResult={...result,releaseDate:{...result.releaseDate,source:humanizeSource(str(result.releaseDate?.source,resolvedSource))}};
 const lifecycleAlignedResult=hasSubmittedDspDestination(evidence)
  ?{...sourceAlignedResult,marketingContext:{...sourceAlignedResult.marketingContext,lifecycle:"POST_RELEASE" as const}}
  :sourceAlignedResult;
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
 const checked=arr(evidence.metadataSourcesChecked).some(value=>/music\s*brainz/i.test(String(value)));
 const outcomes=[...arr(evidence.metadataSources),...arr(evidence.catalogSources),...arr(evidence.providerOutcomes)].map(value=>rec(value))
   .filter(source=>/music\s*brainz/i.test([source.platform,source.provider,source.source,source.service,source.name].map(value=>str(value,"")).join(" ")));
 const failedOutcome=[...outcomes].reverse().find(source=>/^(?:unavailable|failed|error)$/i.test(str(source.status,"")));
 if(failedOutcome){
  const reason=str(failedOutcome.reason,str(failedOutcome.error,str(failedOutcome.message,"The provider did not return a recording match.")));
  const status=reason.match(/\bHTTP\s*(\d{3})\b/i)?.[1];
  // Keep provider identity, attempted status and HTTP result in one public sentence.
  // Splitting the old multi-sentence diagnostic during PDF sanitisation detached
  // the HTTP code from the provider name and erased the actionable disclosure.
  if(status)return "MusicBrainz lookup was attempted but the request failed (HTTP "+status+").";
  return "MusicBrainz lookup was attempted but did not return a recording match. "+safeProviderReason(reason);
 }
 const successfulOutcome=outcomes.find(source=>/^(?:recognized|matched|cross_checked)$/i.test(str(source.status,"")));
 if(successfulOutcome)return "";
 if(checked)return "MusicBrainz was marked as checked, but no provider result was retained in this audit; a no-match result cannot be distinguished from an interrupted or unavailable request.";
 const isrc=str(evidence.isrc,"").replace(/[^A-Z0-9]/gi,"").toUpperCase();
 const validIsrc=/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc);
 return validIsrc
  ?"No MusicBrainz lookup result was recorded for the available ISRC."
  :"MusicBrainz ISRC lookup was not attempted because no valid recording code (ISRC) was supplied or identified.";
}

export function buildSpotifyCatalogLookupNote(input:AuditReportInput):string{
 const evidence=rec(input.evidence);
 const outcomes=[...arr(evidence.metadataSources),...arr(evidence.catalogSources),...arr(evidence.providerOutcomes)].map(value=>rec(value))
  .filter(source=>/spotify/i.test(str(source.platform,"")||str(source.provider,"")||str(source.source,"")));
 const failed=[...outcomes].reverse().find(source=>/^(?:unavailable|failed|error)$/i.test(str(source.status,"")));
 if(failed)return "Spotify track lookup was attempted but did not return a catalogue match. "+safeProviderReason(str(failed.reason,"The provider did not return a track."));
 if(outcomes.some(source=>/^(?:recognized|matched|cross_checked)$/i.test(str(source.status,""))))return "";
 if(outcomes.some(source=>/^not_configured$/i.test(str(source.status,""))))return "Spotify was not connected; no lookup attempted.";
 const catalogMetadata=rec(evidence.catalogMetadata);
 if (/not_configured/i.test(str(catalogMetadata.providerStatus,"")) && /spotify/i.test(str(catalogMetadata.reason,""))) {
  return "Spotify was not connected; no lookup attempted.";
 }
 return "";
}

export function buildPlaylistDiscoveryAvailabilityLine(input:AuditReportInput):string{
 const evidence=rec(input.evidence),discovery=rec(evidence.playlistDiscovery);
 const candidates=arr(discovery.candidates);
 if(candidates.length)return "Playlist discovery returned "+candidates.length+" candidate(s); verify current availability, fit and eligibility before outreach.";
 const outcomes=arr(discovery.outcomes).map(value=>rec(value));
 const unavailable=outcomes.filter(outcome=>/^(?:unavailable|failed|error)$/i.test(str(outcome.status,"")));
 const notConfigured=outcomes.filter(outcome=>/^not_configured$/i.test(str(outcome.status,"")));
 const limitedAccess=outcomes.filter(outcome=>/^limited_access$/i.test(str(outcome.status,"")));
 const details=[...unavailable,...notConfigured,...limitedAccess].map(outcome=>{
  const provider=str(outcome.provider,"A playlist provider");
  const label=/^apple[_ -]?music$/i.test(provider)?"Apple Music":provider.toLowerCase()==="spotify"?"Spotify":provider.toLowerCase()==="musicbrainz"?"MusicBrainz":provider;
  const reason=str(outcome.reason,"No result was returned.");
  const httpStatus=reason.match(/HTTP\s*(\d{3})/i)?.[1];
  const detail=notConfigured.includes(outcome)?"not connected; no lookup attempted"
   :limitedAccess.includes(outcome)?"limited metadata access"
   :httpStatus==="403"?"access denied (HTTP 403)"
   :httpStatus==="503"?"service unavailable (HTTP 503)"
   :safeProviderReason(reason).replace(/\.\s+/g,"; ").replace(/\.$/,"");
  return label==="Spotify"&&notConfigured.includes(outcome)?"Spotify was not connected; no lookup attempted":label+": "+detail;
 });
 if(details.length)return "No named playlist shortlist: "+[...new Set(details)].sort((a,b)=>/^Spotify/i.test(a)?-1:/^Spotify/i.test(b)?1:0).join("; ")+".";
 return Object.keys(discovery).length
  ?"No named playlist shortlist was returned for this audit; no playlist placement is claimed."
  :"";
}

export function buildDiscoveryContextLine(input:AuditReportInput):string{
 const research=rec(rec(input.evidence).externalResearch);
 const lastFmItems=arr(research.items).map(value=>rec(value)).filter(item=>
  /last\.?fm/i.test(str(item.source,""))&&str(item.use,"").toLowerCase()==="context_only"
 );
 const summaries=lastFmItems.map(item=>str(item.summary,"").replace(/^Community-applied track tags:\s*/i,"").trim()).filter(Boolean);
 if(summaries.length)
  return "Last.fm community tags returned: "+summaries.join("; ")+ "; qualitative discovery context only, not evidence of streams, listeners or commercial performance.";
 const limitation=arr(research.limitations).map(value=>sanitizePublicReportLine(str(value,""))).find(value=>/last\.?fm/i.test(value));
 return "No Last.fm community-tag result is included in this audit; Last.fm community tags may be reviewed as qualitative discovery context only, not evidence of streams, listeners or commercial performance."
  +(limitation?" "+limitation:"");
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

/** Keep a determined Apple Music date separate from unresolved recording-identity fields. */
export function buildCampaignIdentityDisclosure(input: AuditReportInput): string {
 const rows=buildIdentityReconciliationRows(input);
 const unresolved=rows.filter(row=>
  CAMPAIGN_IDENTITY_FIELDS.has(row.field)&&!["Cross-checked","DETERMINED"].includes(row.status)
 );
 if(!unresolved.length)return "";
 const releaseDate=rows.find(row=>row.field==="Release date");
 const appleCanonicalDate=releaseDate&&/Apple Music(?: \(canonical\)| canonical)/i.test(releaseDate.source)
  &&/^\d{4}-\d{2}-\d{2}$/.test(releaseDate.value)?releaseDate.value:"";
 return appleCanonicalDate
  ?"Apple Music lists the canonical release date as "+appleCanonicalDate+". Other release identity fields remain subject to independent source review."
  :"Release details remain subject to independent source review.";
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
export function buildReleaseDateStatus(input: AuditReportInput): { verdict: "DETERMINED" | "UNVERIFIED"; context: "POST-RELEASE" | "UPCOMING" | "SOURCE-REPORTED RELEASE DATE" | "RELEASE DATE NOT RECONCILED"; date: string; source: string } {
 return buildArIntelligence(input).releaseDate;
}
function hasReleaseDateConflict(input:AuditReportInput):boolean{
 // Platform date differences do not override the designated Apple Music
 // canonical date. The lifecycle resolver preserves explicit hard conflicts.
 return buildReleaseDateStatus(input).context==="RELEASE DATE NOT RECONCILED";
}
export function buildCoverReleaseDateLabel(input: AuditReportInput): string {
 const release=buildReleaseDateStatus(input);
 const releaseRow=buildIdentityReconciliationRows(input).find(row=>row.field==="Release date");
 if(hasReleaseDateConflict(input)||(releaseRow&&["Conflict","Release variant"].includes(releaseRow.status)))return "Release date conflict";
 return release.verdict==="DETERMINED" ? release.date : "Release date pending";
}
export function sanitizeCampaignPhaseCopy(
 value:string,
 lifecycle:"PRE_RELEASE"|"POST_RELEASE",
 fallback:string,
 releaseDateDetermined=true,
):string{
 const postReleaseConflict=/\bpre[- ]release\b|\bpre[- ]save\b|\bbefore (?:the )?(?:release|launch)\b|\brelease[- ]day\b|\blaunch (?:the )?release\b/i;
 const preReleaseConflict=/\bpost[- ]release\b|\bcatalog(?:ue)? reactivation\b|\bre[- ]pitch\b/i;
 if(lifecycle==="POST_RELEASE"&&(postReleaseConflict.test(value)||(!releaseDateDetermined&&/\banniversary\b/i.test(value))))return fallback;
 if(lifecycle==="PRE_RELEASE"&&preReleaseConflict.test(value))return fallback;
 return value;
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
 const listeningReview=rec(evidence.humanListeningReview??mergedVocalArrangementSource(input).humanArrangementReview);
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

function hasExecutableCampaignBriefForReport(input:AuditReportInput):boolean{
 return hasExecutableCampaignBrief(rec(input.evidence));
}
export function assessmentExecutionPhase(input:AuditReportInput,phase:"days30"|"days60"|"days90"):string{
 const assessment=rec(input.assessment),execution=rec(assessment.executionPlan),provenance=rec(assessment.generationProvenance);
 let storedValue=str(execution[phase]??rec(assessment.releaseStrategy)[phase]??assessment[phase],"").trim();
 const completePhase=(value:string)=>/owner:/i.test(value)&&/deliverables?:/i.test(value)&&/evidence:/i.test(value)&&/success measure:/i.test(value)&&/deadline:/i.test(value)&&/dependencies:/i.test(value)&&/go\s*\/\s*hold:/i.test(value);
 const evidence=rec(input.evidence);
 const postRelease=hasSubmittedDspDestination(evidence)||buildReleaseDateStatus(input).context==="POST-RELEASE";
 const campaignReady=isPostReleaseCampaignReady(input);
 if(completePhase(storedValue)){
  if(phase==="days60"&&postRelease&&!campaignReady&&!/(?:hold.*pitches|pitches.*on hold|cutdown approvals)/i.test(storedValue)){
   storedValue=storedValue.replace(/Go \/ hold:[^.!?]*(?:[.!?]|$)/i,"Go / hold: hold external activation, curator and creator outreach until recording identity, release version, rights, human-listening and asset-approval gates are documented.");
  }
  if(phase==="days90"&&!/For this (?:post-release review|pre-release readiness review)/i.test(storedValue)){
   const prefix=postRelease?"For this post-release review, ":"For this pre-release readiness review, ";
   storedValue=storedValue.replace(/^Days 61[–-]90\s*[—:-]\s*/i,"Days 61–90 — "+prefix);
  }
 }
 if(provenance.executionPlanSource==="deterministic_fallback"&&completePhase(storedValue))return storedValue;
 if(!hasExecutableCampaignBriefForReport(input)){
  const identityRows=buildIdentityReconciliationRows(input);
  const conflicts=identityRows.filter(row=>["Conflict","Release variant"].includes(row.status)).map(row=>row.field.toLowerCase());
  const unresolved=identityRows.filter(row=>["Artist","Track","Album","Release date","Recording code","Release code","Label"].includes(row.field)&&!["Cross-checked","DETERMINED"].includes(row.status)).map(row=>row.field.toLowerCase());
  const rightsCleared=evidence.rightsClearanceVerified===true&&evidence.masterApprovalVerified===true;
  const arrangement=buildPage3ArrangementEvidence(input),source=mergedVocalArrangementSource(input);
  const reviewNeeded=arrangement.sections.length>0&&!hasHumanReviewedFinalChorusOutro(normalizeArrangementSections(arrangementSectionsFrom(source)),source.humanArrangementReview);
  const identityTask=conflicts.length
   ?"Resolve conflicting "+conflicts.join(", ")+" records against the distributor's source of truth."
   :unresolved.length
    ?"Complete source checks for "+unresolved.join(", ")+"; retain unknown values as unresolved rather than filling gaps."
    :"Archive source-backed recording identity and release metadata with the approved master.";
  const rightsTask=rightsCleared
   ?"Archive the existing rights and master-approval evidence with the release pack."
   :"Obtain written master/composition ownership, split, sample-clearance and master-approval evidence before external pitching.";
  const listeningTask=reviewNeeded
   ?"Complete a human listening review of the mapped section labels, hook boundaries and transitions; correct or reject unsupported roles."
   :arrangement.sections.length
    ?"Record a human listening sign-off for the selected excerpt and arrangement map."
    :"Complete a human listening review of the full master and establish the strongest excerpt and section map without assigning unsupported song-form labels.";
  if(phase==="days30")return "Days 1–30 — "+identityTask+" "+rightsTask+" "+listeningTask+" Owner: A&R / catalogue lead and rights role, to be assigned by the release lead. Deliverables: dated source-reconciliation record, rights checklist and time-coded listening notes. Evidence: provider records, ownership/split/sample documents and reviewer notes. Success measure: each supplied identity field is source-backed or explicitly unresolved; each rights and listening gate has a documented decision. Deadline: Day 30. Dependencies: approved master, source-record access and reviewer availability. Go / hold: hold external pitching until identity and rights gates are closed.";
  if(phase==="days60")return "Days 31–60 — Prepare an internal release-readiness pack and research current curator, playlist, media and territory categories from attributable sources; draft creative assets only after artist approval and rights clearance. Creator cutdowns remain on hold until the excerpt, rights and asset approvals are confirmed. Owner: A&R / campaign roles, to be assigned. Deliverables: version-controlled internal pitch pack and evidence register, dated research register and approved-asset checklist. Evidence: confirmed recording details, verified credits, human-reviewed excerpt, dated source links and asset permissions. Success measure: every pitch claim and proposed asset is traceable and approved for its intended use. Deadline: Day 60. Dependencies: identity/rights register, artist-approved objectives and approved assets. Go / hold: hold external activation, curator and creator outreach until recording identity, release version, rights, human-listening and asset-approval gates are documented.";
  return "Days 61–90 — "+(postRelease?"For this post-release review, ":"For this pre-release readiness review, ")+"review only documented outcomes that are attributable to authorised activity; if analytics or outreach records are unavailable, document the gap rather than estimating audience or demand. Close rights and delivery actions and record the next-cycle decision against artist-approved objectives. Do not activate or scale next-cycle activity until recording identity, rights and artist-approved objectives are closed. Owner: campaign lead / A&R reporting role, to be assigned. Deliverables: dated performance and outreach review, outstanding-rights register and dated 90-day decision log with next-cycle recommendation. Evidence: provider analytics with reporting period, dated submissions/responses, partner records and rights/delivery documents. Success measure: every reported outcome traces to a source; unresolved actions have an owner and next step. Deadline: Day 90. Dependencies: approved activation records, authorised analytics access and artist-approved objectives. Go / hold: record the final go / hold decision from the evidence; do not claim unmeasured outcomes.";
 }
 const development=rec(evidence.artistDevelopmentContext);
 const brief=rec(evidence.currentCampaignBrief??evidence.campaignBrief??development.currentCampaignBrief??development.campaignBrief);
 const objective=str(brief.objective??brief.goal??arr(brief.objectives??brief.goals)[0],"");
 const audience=str(brief.targetAudience??brief.audience??arr(brief.audienceSegments)[0],"");
 const resources=str(brief.resources??brief.teamCapacity??brief.owner??brief.budget,arr(brief.assets).map(item=>str(item,"")).filter(Boolean).join("; "));
 const release=rec(assessment.releaseStrategy);
 if(!storedValue)return "No phase-specific action is recorded. Define an owner role, deliverable, evidence requirement, success measure, deadline, dependency and go/hold gate against the approved campaign brief before authorising this phase.";
 if(!completePhase(storedValue))return "Complete this phase against the approved campaign brief. Owner: campaign lead role. Deliverables: revised phase plan. Evidence: approved brief, objectives and source data. Success measure: each action maps to an objective and measurable exit gate. Deadline: before phase activation. Dependencies: approved resources and rights-cleared assets. Go / hold: hold activation until all fields are documented.";
 const stop=new Set(["about","after","against","artist","campaign","complete","create","from","into","music","release","supplied","that","their","these","this","with"]);
 const objectiveTerms=(objective+" "+audience).toLowerCase().match(/[a-z]{5,}/g)?.filter(term=>!stop.has(term))??[];
 const valueLower=storedValue.toLowerCase();
 if(!objectiveTerms.some(term=>valueLower.includes(term)))return "Revise this phase so its actions explicitly connect to the approved campaign objective and target audience. Owner: campaign lead role. Deliverable: objective-linked phase plan. Evidence: approved campaign brief. Success measure: each action maps to an objective and source. Deadline: before phase activation. Dependencies: artist approval and assigned resources. Go / hold: hold activation until the link is documented.";
 return storedValue+" Campaign objective: "+objective+". Target audience: "+audience+". Confirmed resources: "+resources+".";
}
export function buildDays130Plan(input:AuditReportInput):string{
 return assessmentExecutionPhase(input,"days30");
}
export function buildDays3160Plan(input:AuditReportInput):string{
 return assessmentExecutionPhase(input,"days60");
}

export function buildReleaseFramingLine(input: AuditReportInput): string {
 const status=buildReleaseDateStatus(input),marketing=buildArIntelligence(input).marketingContext;
 if(marketing.lifecycle==="PRE_RELEASE"||status.context==="UPCOMING"){
  if(status.verdict==="DETERMINED")return "PRE-RELEASE CONTEXT — Target release date: "+status.date+"; no campaign recommendation is inferred beyond the supplied assessment.";
  return "PRE-RELEASE CONTEXT — no independently supported target release date is available; time-bound campaign activation remains provisional until distributor confirmation.";
 }
 const campaignReady=isPostReleaseCampaignReady(input);
 if(!campaignReady)return "POST-RELEASE REVIEW — "+(status.verdict==="DETERMINED"?"Release date: "+status.date+". ":"")+"Confirm the recording version and release date against distributor and music-platform records; keep the campaign baseline and curator follow-up on hold until recording identity, rights, genre lane and human-listening gates are cleared.";
 return status.verdict==="DETERMINED"
  ? "POST-RELEASE PLAN — Release date: "+status.date+". "+marketing.nextGate
  : "POST-RELEASE REVIEW — Confirm the recording version and release date against the distributor and DSP catalogue before setting the campaign baseline and curator follow-up schedule.";
}
export function buildDays6190Plan(input:AuditReportInput):string{
 return assessmentExecutionPhase(input,"days90");
}
export function mergedVocalArrangementSource(input:AuditReportInput):Record<string,unknown>{
 const audio=rec(input.sonicDna),persisted=rec(audio.vocalArrangementAnalysis),page=rec(input.vocalAndSectionPageData);
 const suppliedReview=rec(page.humanArrangementReview);
 const evidence=rec(input.evidence);
 const legacy=rec(audio.vocalFeatures);
 const listeningReview=rec(evidence.humanListeningReview);
 const listeningReviewBelongsToAudit=Boolean(input.auditId&&str(listeningReview.auditId,"")===input.auditId);
 const listeningSectionCorrections=(listeningReviewBelongsToAudit?arr(listeningReview.decisions):[]).map(value=>rec(value))
  .filter(item=>item.category==="section"&&["confirm","correct","reject"].includes(String(item.decision??"").toLowerCase())
   &&finite(item.startSeconds)&&finite(item.endSeconds)&&Number(item.endSeconds)>Number(item.startSeconds))
  .map(item=>({
   label:String(item.decision).toLowerCase()==="reject"?"Section":
    String(item.decision).toLowerCase()==="correct"?str(item.correctedLabel,"").trim():str(item.automatedLabel,"").trim(),
   startSeconds:Number(item.startSeconds),endSeconds:Number(item.endSeconds),
   decision:String(item.decision).toLowerCase(),decisionId:str(item.id,str(item.decisionId,str(item.markerId,""))),note:str(item.note,""),
   automatedLabel:str(item.automatedLabel,""),correctedLabel:str(item.correctedLabel,""),
  })).filter(section=>section.decision==="reject"||!!section.label);
 const eventReview=listeningSectionCorrections.length?{
  auditId:input.auditId,
  source:"USER_REVIEW" as const,status:"CONFIRMED" as const,scope:"section_intervals" as const,
  reviewer:str(listeningReview.reviewer,"human_listener"),
  submittedAt:str(listeningReview.submittedAt,""),
  revision:finite(listeningReview.revision)?Number(listeningReview.revision):null,
  reason:"Human listening decisions apply only to their recorded time ranges; all other measured intervals remain unchanged.",
  sections:listeningSectionCorrections,
 }:null;
 const suppliedReviewMatchesAudit=Object.keys(suppliedReview).length>0
  &&Boolean(input.auditId)&&str(suppliedReview.auditId,"")===input.auditId;
 const durationValue=finite(audio.durationSeconds)?Number(audio.durationSeconds):rec(evidence.masterAudio).durationSeconds;
 const durationSeconds=finite(durationValue)?Number(durationValue):null;
 const legacyReview=eventReview||suppliedReviewMatchesAudit?null:legacyHumanArrangementReviewForAudit(
  input.auditId,str(evidence.artist,str(evidence.artistName,"")),str(evidence.title,str(evidence.trackTitle,"")),durationSeconds,
 );
 const review=eventReview??(suppliedReviewMatchesAudit?suppliedReview:legacyReview);
 const pageArrangement=rec(page.arrangementAnalysis);
 const persistedAnalysis=rec(persisted.arrangementAnalysis);
 const hasPageCanonicalMap=Array.isArray(pageArrangement.sections);
 const pageCanonicalSections=arr(pageArrangement.sections);
 const pageInferredSections=arr(page.inferredSections);
 const pageSectionProjection=hasPageCanonicalMap?pageCanonicalSections:pageInferredSections;
 const hasPageSectionProjection=hasPageCanonicalMap||pageInferredSections.length>0;
 const pageTransitions=hasPageCanonicalMap
  ?(Array.isArray(pageArrangement.transitions)?pageArrangement.transitions:[])
  :pageInferredSections.length>0
   ?(Array.isArray(page.detectedTransitions)?page.detectedTransitions:[])
   :(Array.isArray(pageArrangement.transitions)?pageArrangement.transitions:[]);
 const mergedAnalysis:Record<string,unknown>={
  ...persistedAnalysis,
  ...pageArrangement,
  ...(hasPageSectionProjection?{sections:pageSectionProjection,transitions:pageTransitions}:{})
 };
 const merged:Record<string,unknown>={
  ...legacy,...persisted,...rec(persisted.vocalAndSectionPageData),...page,
  ...(Object.keys(mergedAnalysis).length?{arrangementAnalysis:mergedAnalysis}:{})
 };
 delete merged.humanArrangementReview;
 if(review)merged.humanArrangementReview=review;
 return merged;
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
export function buildProductionArrangementGuidance(input:AuditReportInput):string{
 const assessment=rec(input.assessment),audio=rec(input.sonicDna);
 const rawSource=typeof assessment.productionArrangementGuidance==="string"
  ?assessment.productionArrangementGuidance.replace(/\s+/g," ").trim():"";
 const raw=normalizePdfText(rawSource);
 const measuredTruePeakNeedsGainCorrection=finite(audio.truePeakDbfs)&&Number(audio.truePeakDbfs)>-1.0;
 // Inspect the original assessment wording before PDF text normalization rewrites
 // "true peak violation" into a neutral measurement sentence.
 const unsupportedTruePeakLimiterAdvice=measuredTruePeakNeedsGainCorrection||
  (/true[- ]peak/i.test(rawSource)&&/\b(?:reduce|reducing|lower|lowering|decrease|decreasing)\b[\s\S]{0,180}\blimit(?:er|ing)\b/i.test(rawSource));
 // Detect unsupported measurement claims before sanitizing them; otherwise the
 // sentence removal can erase the evidence that a corrective explanation is due.
 const rawSentences=raw.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);
 const unsupportedLoudnessInference=rawSentences.some(sentence=>
  /(?:integrated loudness|LUFS|loudness range|\bLRA\b|dynamic range)/i.test(sentence)&&
  /(?:compression|frequency spectrum|frequency balance|spectral balance)/i.test(sentence)
 );
 // Channel count and zero-crossing rate do not establish stereo placement,
 // width, phase coherence or mono compatibility. No validated stereo-specific
 // measurement is currently part of this report input contract, so remove
 // prescriptive claims in these areas rather than presenting them as findings.
 const unsupportedStereoAdvice=rawSentences.some(sentence=>
  /\b(?:pan|panning|stereo placement|stereo width|phase coherence|phase cancellation|mono compatibility)\b/i.test(sentence)
 );
 const withoutUnsupportedMasterClaim=raw
  .replace(/The observed master exhibits[\s\S]*?frequency spectrum[^.]*\.?/i,"");
 const sentences=withoutUnsupportedMasterClaim.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);
 const isUnsupportedTruePeakLimiterSentence=(sentence:string)=>unsupportedTruePeakLimiterAdvice&&/true[- ]peak/i.test(sentence)&&/\blimit(?:er|ing)\b/i.test(sentence)&&
  /\b(?:reduce|reducing|lower|lowering|decrease|decreasing)\b/i.test(sentence);
 const sanitizedRaw=sentences.filter(sentence=>!isUnsupportedTruePeakLimiterSentence(sentence)).join(" ").trim();
 const unsupported=sanitizedRaw!==raw||unsupportedLoudnessInference||unsupportedTruePeakLimiterAdvice||unsupportedStereoAdvice;
 if(!unsupported)return raw?readerFacingCopy(raw):"No track-specific production guidance is supported. Review mix translation, vocal/instrument balance, dynamics, true peak, loudness and ending against the delivery specification, then obtain engineering sign-off; measurements alone do not certify quality.";
 const retained=sentences.filter(sentence=>
  !isUnsupportedTruePeakLimiterSentence(sentence)&&
  !(/(?:integrated loudness|LUFS|loudness range|\bLRA\b|dynamic range)/i.test(sentence)&&
    /(?:compression|frequency spectrum|frequency balance|spectral balance)/i.test(sentence))&&
  !/\b(?:pan|panning|stereo placement|stereo width|phase coherence|phase cancellation|mono compatibility)\b/i.test(sentence)
 ).join(" ").trim();
 const loudness=finite(audio.loudnessLufs)?"Integrated loudness "+Number(audio.loudnessLufs).toFixed(2)+" LUFS":"Integrated loudness";
 const range=finite(audio.loudnessRangeLu)?"; loudness range "+Number(audio.loudnessRangeLu).toFixed(2)+" LU":"";
 const correction=loudness+range+" describes programme loudness and variation over time; these measurements do not establish frequency balance or compression settings, or certify mastering quality. Assess tonal balance separately through critical listening and reference comparison.";
 const signedReading=(value:number)=>(value>0?"+":"")+value.toFixed(1);
 const truePeakCorrection=unsupportedTruePeakLimiterAdvice
  ?(finite(audio.truePeakDbfs)
    ?"The reported true-peak reading is "+signedReading(Number(audio.truePeakDbfs))+" dBTP; reduce output gain and remeasure against the delivery ceiling. Do not infer a limiter setting from this reading alone."
    :"Compare the true-peak reading with the delivery ceiling; adjust output gain and remeasure rather than reducing limiting by assumption.")
  :"";
 const stereoCorrection=unsupportedStereoAdvice
  ?"Stereo placement, width, phase coherence and mono compatibility are not established by channel count or zero-crossing rate; assess these separately through stereo-specific measurement and critical listening."
  :"";
 return readerFacingCopy([retained,unsupportedLoudnessInference?correction:"",truePeakCorrection,stereoCorrection].filter(Boolean).join(" "));
}
export function buildArrangementGuidanceSummary(input:AuditReportInput):string{
 const parts:string[]=[];
 // Page 7 must use the same evidence threshold and section sequence as
 // Page 3. Rendering raw normalized candidates here created a contradiction:
 // Page 3 could abstain while Page 7 still presented an arrangement sequence.
 const sections=buildPage3ArrangementEvidence(input).sections;
 // Reference-corpus provenance is internal calibration metadata and must never
 // be rendered in the client-facing arrangement narrative.
 if(sections.length){
  const localExtensions=sections.filter(section=>section.localSongFormExtension===true).length;
  const localExtensionReviews=sections.filter(section=>section.localExtensionReviewRequired===true).length;
  const unclassified=sections.filter(section=>(!isRecognizedArrangementLabel(String(section.label??""))&&section.localSongFormExtension!==true)||/^unclassified$/i.test(String(section.label??""))).length;
  const boundaryConflicts=sections.filter(section=>section.boundaryReviewRequired===true).length;
  const humanReviewedEnding=hasHumanReviewedFinalChorusOutro(sections,mergedVocalArrangementSource(input).humanArrangementReview);
  const unclassifiedNote=unclassified?(unclassified===1?"1 boundary has a neutral label; its musical role is unassigned.":unclassified+" boundaries have neutral labels; their musical roles are unassigned."):"";
  const localExtensionNote=localExtensionReviews?(localExtensionReviews===1?"1 local song-form term is retained for listening review.":localExtensionReviews+" local song-form terms are retained for listening review."):localExtensions?(localExtensions===1?"1 human-reviewed local song-form term is retained.":localExtensions+" human-reviewed local song-form terms are retained."):"";
  const boundaryNote=boundaryConflicts?"overlapping section boundaries are retained for listening review; confirm the affected timestamps before section-specific edits. ":"";
  const reviewNote=humanReviewedEnding?"Only the terminal Final Chorus → Outro roles reflect user listening review; all other musical roles remain unassigned.":"Musical role labels are withheld until human listening review confirms them; section numbers identify boundaries only.";
  parts.push("Arrangement sequence: "+sections.map(item=>String(item.label)).join(", ")+". "+unclassifiedNote+" "+localExtensionNote+" "+boundaryNote+reviewNote+" Detailed section timestamps and transition cues appear on page 3.");
 }else{
  parts.push("Arrangement sequence: no stable section sequence could be assigned from the available audio observations.");
 }
 return parts.length?parts.join(" "):"Arrangement observations were not measured from an uploaded master.";
}
export function buildSectionArrangementRecommendations(input:AuditReportInput):string[]{
 const evidence=rec(input.evidence),audio=rec(input.sonicDna);
 if(!hasSubmittedMasterAudio(evidence,Object.keys(audio).length?audio:null))
  return ["No uploaded master was available; a section-level arrangement proposal cannot be grounded in this audit."];
 const source=mergedVocalArrangementSource(input);
 // Page 7 consumes the exact canonical boundary sequence shown on Page 3.
 // Re-reading raw persisted candidates here can reintroduce stale or rejected roles.
 const sections=buildPage3ArrangementEvidence(input).sections;
 if(!sections.length)
  return ["No section-specific edit is proposed because no sequence cleared the role-evidence threshold. Action: complete a human listening review of the full master, confirm measured boundaries and only then propose edits; do not infer Verse, Chorus, Bridge, Intro or Outro labels."];
 const clock=(seconds:number)=>{
  const safe=Math.max(0,Math.round(seconds));
  return Math.floor(safe/60)+":"+String(safe%60).padStart(2,"0");
 };
 const unclassified=sections.filter(section=>/^Section(?:\s+\d+)?$/i.test(String(section.label??"").trim()));
 const reviewedEditorialSections=sections.filter(section=>{
  const role=String(section.label??section.role??"").trim();
  const neutralRole=!role||/^(?:unassigned|unknown|neutral|unclassified|section(?:\s+\d+)?)$/i.test(role);
  const candidateStatus=String(section.candidateRoleStatus??"").toUpperCase();
  return !neutralRole&&candidateStatus!=="PROVISIONAL"&&candidateStatus!=="ABSTAINED"
   &&String(section.status??"").toUpperCase()==="HUMAN_REVIEWED"
   &&section.humanReviewSource==="USER_REVIEW"&&Boolean(str(section.humanReviewAuditId,"").trim());
 });
 const lines:string[]=[];
 if(reviewedEditorialSections.length){
  const reviewedLabels=reviewedEditorialSections.map(section=>String(section.label??"Section")).join(" → ");
  lines.push("EDITORIAL PROPOSAL — USER LISTENING REVIEW PRIORITY: preserve the user-reviewed sequence "+reviewedLabels+" in the original section order; audition the hand-off first. Basis: explicit user listening review and measured section timing.");
 }
 lines.push("MEASURED ARRANGEMENT OBSERVATIONS — section boundaries, recurrence cues and signal-derived metrics are reported below. Musical roles remain unassigned unless explicitly confirmed by human listening review.");
 lines.push("These observations describe the supplied stereo master; they do not identify individual instruments, stems or performers.");
 if(unclassified.length)
  lines.push(unclassified.length+" measured interval(s) retain neutral Section labels; no verse, chorus or bridge role is confirmed. Listen through and assign a musical role only where the recording supports it.");
 for(const section of sections){
  const label=String(section.label??"Section");
  const start=Number(section.startSeconds),end=Number(section.endSeconds);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)continue;
  if(section.localExtensionReviewRequired===true){
   lines.push(label+" ("+clock(start)+"–"+clock(end)+"): local song-form term retained for review; confirm the intended musical function by listening before making section-specific edits. [Local label review required; see page 3.]");
   continue;
  }
  if(section.localSongFormExtension===true){
   lines.push(label+" ("+clock(start)+"–"+clock(end)+"): human-reviewed local song-form term retained; keep its supplied meaning and do not substitute a conventional section label. [Human listening review; see page 3.]");
   continue;
  }
  if(section.boundaryReviewRequired===true){
   lines.push(label+" ("+clock(start)+"–"+clock(end)+"): overlapping section boundaries are retained for listening review; confirm the exact hand-off before making section-specific edits. [Boundary review required; see page 3.]");
   continue;
  }
  const role=String(section.label??section.role??"").trim();
  const candidateStatus=String(section.candidateRoleStatus??"").toUpperCase();
  const roleHumanReviewed=Boolean(role)&&! /^(?:unassigned|unknown|neutral|unclassified|section(?:\s+\d+)?)$/i.test(role)
   &&candidateStatus!=="PROVISIONAL"&&candidateStatus!=="ABSTAINED"
   &&section.status==="HUMAN_REVIEWED"&&section.humanReviewSource==="USER_REVIEW"&&Boolean(str(section.humanReviewAuditId,"").trim());
  const basis=roleHumanReviewed?"user listening review":"measured audio boundaries and structural changes; musical role remains unassigned";
  const observations:string[]=[];
  if(finite(section.meanRmsDbfs))observations.push("mean RMS "+Number(section.meanRmsDbfs).toFixed(1)+" dBFS");
  if(finite(section.relativeEnergy))observations.push("relative energy "+Number(section.relativeEnergy).toFixed(2));
  if(finite(section.energySlope))observations.push("energy slope "+Number(section.energySlope).toFixed(3));
  if(finite(section.vocalLikeCoverage))observations.push("vocal-like band activity "+(Number(section.vocalLikeCoverage)*100).toFixed(1)+"% (not proof of human vocals)");
  if(finite(section.confidence))observations.push("label confidence "+Math.round(Number(section.confidence)*100)+"%");
  const structuralReason=str(section.reason,"");
  lines.push(label+" ("+clock(start)+"–"+clock(end)+"): "+(observations.length?observations.join("; "):"No section-level measurements were returned.")+(structuralReason?" Evidence: "+structuralReason:"")+" [Basis: "+basis+"; timing is mapped on page 3.]");
 }
 return lines;
}
export function buildPage3ArrangementEvidence(input:AuditReportInput):{sections:Array<Record<string,unknown>>;transitions:Array<Record<string,unknown>>}{
 const audio=rec(input.sonicDna),evidence=rec(input.evidence);
 const hasMasterAudio=hasSubmittedMasterAudio(evidence,Object.keys(audio).length?audio:null);
 const source=mergedVocalArrangementSource(input);
 const sections=hasMasterAudio?getReportableArrangementSequence(arrangementSectionsFrom(source)):[];
 const transitions=hasMasterAudio&&sections.length?normalizeTransitions(arrangementTransitionsFrom(source),sections):[];
 return {sections,transitions};
}
export function buildVocalEvidenceDisclosureLine(input:AuditReportInput):string{
 const audio=rec(input.sonicDna),evidence=rec(input.evidence),assessment=rec(input.assessment);
 const source=mergedVocalArrangementSource(input);
 const hasMasterAudio=hasSubmittedMasterAudio(evidence,Object.keys(audio).length?audio:null);
 const status=buildVocalConfirmationLabel(source,hasMasterAudio,assessment.humanVocalReview);
 if(status==="HUMAN VOCALS DETECTED · REVIEW CONFIRMED")
  return "Vocal-range activity was measured in the full mix; human-vocal presence is confirmed by listening review, while performer identity and singer count are not assessed; section labels and transition timings remain listening guides.";
 if(status==="HUMAN VOCALS DETECTED · SIGNAL CONFIRMED")
  return "Vocal-range activity was measured in the full mix; human-vocal presence is supported by the supplied vocal analysis, while performer identity and singer count are not assessed; section labels and transition timings remain listening guides.";
 if(status==="VOCAL-RANGE ACTIVITY DETECTED")
  return "Vocal-range activity was measured in the full mix and may include instruments. Human-vocal identity is not established; performer identity and singer count are not assessed; section labels and transition timings remain listening guides.";
 return "Vocal-range activity was measured in the full mix, but human-vocal presence is not established because usable vocal evidence is unavailable or did not clear the confirmation threshold; performer identity and singer count are not assessed; section labels and transition timings remain listening guides.";
}
export function buildVocalBandEnergyDisclosure(input:AuditReportInput):string{
 const audio=rec(input.sonicDna);
 // Only the dedicated Sonic DNA measurement is a reportable dBFS value. Activity-analysis
 // fields are not interchangeable with energy measurements and must not be promoted.
 const value=audio.vocalBandEnergyDbfs;
 return typeof value==="number"&&Number.isFinite(value)
  ?value.toFixed(1)+" dBFS"
  :"Not determined — no dedicated vocal-band energy measurement is available."; 
}
export function buildArrangementReferenceLine(input:AuditReportInput):string{
 const {sections,transitions}=buildPage3ArrangementEvidence(input);
 const reviewedEnding=hasHumanReviewedFinalChorusOutro(sections,mergedVocalArrangementSource(input).humanArrangementReview);
 const neutralOnly=sections.length>0&&sections.every(section=>/^Section(?:\s+\d+)?$/i.test(String(section.label??"").trim()));
 const sectionCopy=sections.length
  ?reviewedEnding?"Section labels and the user-reviewed Final Chorus → Outro ending are shown on page 3"
   :sections.length===2?"Only 2 measured intervals are available; segmentation coverage is limited and does not establish a complete arrangement map on page 3"
   :neutralOnly&&sections.length===1?"Only the full-track interval is measured on page 3; no internal boundary cleared the evidence threshold, and musical roles remain unclassified"
   :neutralOnly?"Measured section intervals are shown on page 3; musical roles remain unclassified"
   :"Provisional section labels are shown on page 3"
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
  checks.push("human-vocal presence is confirmed by user review. Review the detected phrases on page 3 for timing and lead/backing placement; performer identity and singer count remain unassessed.");
 else if(signal.vocalActivityIntervals.length)
  checks.push("Review the detected vocal-like phrases on page 3. Confirm by listening whether the activity is human voice or instrumentation, and whether the estimated register belongs to a lead vocal.");
 else checks.push("No clear vocal-range activity was detected; review the full master before assigning a vocal role or hook.");
 const reportableSections=buildPage3ArrangementEvidence(input).sections;
 const sectionGuide=reportableSections.map(section=>str(section.label,"")).filter(Boolean).join(", ");
 if(reportableSections.length&&page3Transitions.length)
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
  const seconds=finite(item.startSeconds??item.timeSeconds)?Math.max(0,Number(item.startSeconds??item.timeSeconds)):0;
  const endSeconds=finite(item.endSeconds)?Math.max(seconds,Number(item.endSeconds)):null;
  const stamp=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(Math.floor(seconds%60)).padStart(2,"0");
  const endStamp=endSeconds===null?"": "–"+String(Math.floor(endSeconds/60)).padStart(2,"0")+":"+String(Math.floor(endSeconds%60)).padStart(2,"0");
  const category=str(item.category,"listening");
  const decision=str(item.decision,"reviewed");
  const label=str(item.correctedLabel??item.automatedLabel,"").trim();
  const note=str(item.note,"").trim().slice(0,140);
  return "Human review @ "+stamp+endStamp+" - "+category+": "+decision+(label?" ("+label+")":"")+(note?" - "+note:"");
 });
 if(allDecisions.length>6)decisions.push((allDecisions.length-6)+" additional timestamped decisions are retained in the audit review record.");
 const notes=str(review.overallNotes,"").trim().slice(0,220);
 if(notes)decisions.push("Human listener notes: "+notes);
 return decisions;
}
export function buildHumanListeningChecks(input:AuditReportInput):string[]{
 const evidence=rec(input.evidence),hasMaster=hasSubmittedMasterAudio(evidence,input.sonicDna);
 const signal=hasMaster?buildArIntelligence(input).vocalCadence:{vocalActivityIntervals:[]};
 const arrangement=hasMaster?buildPage3ArrangementEvidence(input):{sections:[],transitions:[]};
 const formatTime=(seconds:number)=>String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(Math.floor(seconds%60)).padStart(2,"0");
 const formatCueTime=(seconds:number)=>String(Math.floor(seconds/60)).padStart(2,"0")+":"+(seconds%60).toFixed(2).padStart(5,"0");
 const checks:string[]=[];
 const suppliedChecks=arr(rec(input.assessment).listeningChecks).map(value=>str(value,"").trim()).filter(Boolean);
 if(hasMaster&&suppliedChecks.some(value=>/masking/i.test(value))){
  checks.push("If masking is confirmed by listening, review competing elements around 1–2 kHz; the supplied measurements do not establish a masking defect or justify EQ changes.");
 }
 if(!hasMaster){
  const unresolved=buildIdentityReconciliationRows(input).filter(row=>["Artist","Track","Album","Release date","Recording code","Release code","Label"].includes(row.field)&&!["Cross-checked","DETERMINED"].includes(row.status));
  if(unresolved.length)checks.push("Confirm the recording identity and release version against the supplied source records before approving metadata or external pitching. Fields requiring review: "+unresolved.map(row=>row.field).join(", ")+".");
 }
 const humanReviewConfirmed=hasHumanVocalReviewConfirmation(rec(input.assessment).humanVocalReview);
 if(humanReviewConfirmed){
  checks.push("human-vocal presence is confirmed by user review; performer identity and singer count remain unassessed.");
 }else if(signal.vocalActivityIntervals.length){
  const intervals=signal.vocalActivityIntervals.slice(0,5).map(item=>formatCueTime(item.startSeconds)+"–"+formatCueTime(item.endSeconds)).join(", ");
  checks.push("Review the cue-supported vocal-like intervals at "+intervals+" against the master; these cues do not independently confirm human voice.");
 }
 if(arrangement.sections.length){
  const sections=arrangement.sections.slice(0,8).map(item=>String(item.label??"Section")+" "+formatTime(Number(item.startSeconds))+"–"+formatTime(Number(item.endSeconds))).join("; ");
  checks.push("Confirm or correct the provisional section labels against the master: "+sections+" in the human listening review.");
 }
 if(arrangement.transitions.length){
  const transitions=arrangement.transitions.slice(0,6).map(item=>formatTime(Number(item.timestampSeconds))+" ("+String(item.fromLabel??"")+ " → "+String(item.toLabel??"")+")").join("; ");
  checks.push("Review the detected transition cues at "+transitions+"; retain only boundaries audible in the master.");
 }
 const arrangementSource=mergedVocalArrangementSource(input);
 const arrangementReview=rec(arrangementSource.humanArrangementReview);
 const reviewedSections=arr(arrangementReview.sections).map(value=>rec(value));
 if(hasHumanReviewedFinalChorusOutro(reviewedSections,arrangementReview)){
  const reviewed=reviewedSections.slice(-2);
  const ending=reviewed.map(item=>String(item.label??"Section")+" "+formatTime(Number(item.startSeconds))+"–"+formatTime(Number(item.endSeconds))).join(" → ");
  checks.unshift("Closing sequence: "+ending+"; confirmed by user listening review. Preserve the reviewed boundaries rather than replacing them with inferred labels.");
 }
 const canonical=adaptReportV2(input);
 const tonal=rec(canonical.tonalResolution??input.tonalResolution??rec(rec(input.sonicDna).harmonicFeatures).tonalResolution??rec(input.sonicDna).tonalResolution);
 const humanKeyReview=rec(tonal.humanReview);
 const tonic=str(humanKeyReview.tonic??tonal.tonic,"").trim();
 const mode=str(humanKeyReview.mode??tonal.mode,"").trim();
 if(humanKeyReview.source==="operator_review"&&tonic&&(mode==="major"||mode==="minor")){
  checks.push("Use the human-reviewed song key "+tonic+" "+mode+" as the approved tonal reference; the signal-only estimate remains provisional.");
 }else if(tonal.status==="PROVISIONAL"&&tonic&&(mode==="major"||mode==="minor")){
  const selected=tonic+" "+mode;
  const alternatives=[...new Set(arr(tonal.candidates).map(value=>{
   const item=rec(value),candidateTonic=str(item.tonic??item.key,"").trim(),candidateMode=str(item.mode,"").trim();
   return candidateTonic&&(candidateMode==="major"||candidateMode==="minor")?candidateTonic+" "+candidateMode:"";
  }).filter(value=>value&&value!==selected))];
  checks.push(alternatives.length
   ?"Review the provisional "+selected+" reading alongside alternative candidate readings "+alternatives.join(", ")+". No key is confirmed; listen for melodic resolution and bass-root movement before approving key metadata."
   :"Review "+selected+" as the provisional tonal-centre reading; it is not a confirmed key. Listen for melodic resolution and bass-root movement before approving key metadata.");
 }
 if(!hasMaster&&!checks.length)return ["Obtain the approved master and complete a time-coded listening review of the opening, hook, transitions, vocal-like intervals and ending before making arrangement or campaign decisions."];
 if(hasMaster&&!checks.length)return ["Review the full master for hook recall, section boundaries, vocal/instrument distinction and ending; record each decision with timestamps and retain uncertain observations as provisional."];
 return checks;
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
  const conflict=key==="releaseDate"?undefined:conflicts.find(item=>item.field===key);
  const releaseDifference=releaseDifferences.find(item=>item.field===key);  const sourceEvidence=key==="genre"?genreEvidence:e; const raw=key==="genre"?(sourceEvidence.genre??sourceEvidence.genres):e[key];
  const differingValues=conflict??releaseDifference;
  const releaseDateRecords=(key==="releaseDate"?[...arr(e.metadataSources),...arr(e.catalogSources)]:[]).map(value=>rec(value));
  const releaseDateClaims=[...new Set(releaseDateRecords.flatMap(item=>{
   const rawProvider=str(item.platform??item.provider??item.source,"");
   const provider=/^tidal$/i.test(rawProvider)?"Tidal":/^apple_music$/i.test(rawProvider)?"Apple Music":rawProvider.replace(/_/g," ").replace(/\b\w/g,letter=>letter.toUpperCase());
   const date=str(item.releaseDate??rec(item.fields).releaseDate??rec(item.metadata).releaseDate??rec(item.catalogMetadata).releaseDate,"").slice(0,10);
   return provider&&/^\d{4}-\d{2}-\d{2}$/.test(date)?[provider+": "+date]:[];
  }))];
  const distinctReleaseDateValues=[...new Set(releaseDateClaims.map(claim=>claim.slice(claim.lastIndexOf(": ")+2)))];
  const releaseDateDetermined=key==="releaseDate"&&buildReleaseDateStatus(input).verdict==="DETERMINED";
  const appleDateClaim=releaseDateClaims.find(claim=>/^Apple Music: /i.test(claim));
  const canonicalAppleDate=appleDateClaim?.slice(appleDateClaim.lastIndexOf(": ")+2)??"";
  // The VALUE column shows the canonical Apple Music date. Other platform
  // dates remain attributed in SOURCE so they cannot be mistaken for the
  // canonical release date.
  const value=key==="releaseDate"&&releaseDateDetermined&&canonicalAppleDate
   ?canonicalAppleDate
   :releaseDateClaims.length&&distinctReleaseDateValues.length===1
    ?distinctReleaseDateValues[0]
    :releaseDateClaims.length?releaseDateClaims.join("  ·  "):differingValues?arr(differingValues.values).map(v=>str(v,"")).filter(Boolean).join(" vs "):Array.isArray(raw)?raw.map(v=>str(v,"")).filter(Boolean).join(", "):str(raw,"Unavailable");
  const sourceLabel=metadataFieldSource(sourceEvidence,key);
  const checkedSources=arr(e.metadataSourcesChecked).map(value=>str(value,"")).filter(Boolean);
  const reconciledFields=arr(rec(e.reconciliation).reconciledFields).map(value=>str(value,"").toLowerCase());
  const fieldCrossChecked=reconciledFields.includes(key.toLowerCase())||reconciledFields.includes(label.toLowerCase());
  const source=key==="releaseDate"&&releaseDateDetermined&&canonicalAppleDate
   ?distinctReleaseDateValues.length>1
    ?["Apple Music (canonical)",...releaseDateClaims.filter(claim=>!/^Apple Music: /i.test(claim)).map(claim=>claim.replace(/^Tidal: /,"TIDAL: ").replace(/^([^:]+): (.+)$/,"$1 (platform date: $2)"))].join("  ·  ")
    :releaseDateClaims.length>1
     ?"Apple Music (canonical) + "+releaseDateClaims.filter(claim=>!/^Apple Music: /i.test(claim)).map(claim=>claim.split(":")[0]).join(" + ")+" (same date)"
     :"Apple Music (canonical)"
   :releaseDateClaims.length
    ?releaseDateClaims.map(claim=>claim.split(":")[0]).join(" + ")+" (platform-reported dates)"
    :(conflict||releaseDifference)&&checkedSources.length>1
     ?checkedSources.every(value=>/^(?:apple_music|id3)$/i.test(value))?"Multiple sources checked":checkedSources.join(" + ")+" (value-level attribution unavailable)"
     :fieldCrossChecked&&checkedSources.length>1
      ?checkedSources.join(" + ")+" (field-level match)"
      :sourceLabel.replace("Field source: ","");
  const fieldStatus=metadataFieldStatus(sourceEvidence,key);

  const releaseDateUnverified=key==="releaseDate"&&!releaseDateDetermined
    &&(releaseDateClaims.length>1||Boolean(releaseDifference)||conflicts.some(item=>item.field==="releaseDate"));
  const status=releaseDateDetermined?"DETERMINED":releaseDateUnverified?"UNVERIFIED":conflict?"Conflict":releaseDifference&&key!=="releaseDate"?"Release variant":fieldStatus.startsWith("Available")&&source!=="unavailable"?"Source-returned":identityStatusLabel(fieldStatus);
  return {field:label,value,status,source};
 });}
function drawIdentityReconciliation(page:PDFPage,input:AuditReportInput,fonts:Fonts):number{
 const e=rec(input.evidence),rows=buildIdentityReconciliationRows(input),x=M,width=W-2*M,top=H-100,headerH=22,rowH=30;
 const columns=[78,164,128,141],labels=["FIELD","VALUE","STATUS","SOURCE"];
 const sourceName=(value:unknown)=>{
  const sourceText=str(value,"");
  if(/Apple Music(?: \(canonical\)| canonical)/i.test(sourceText)&&/platform date:/i.test(sourceText))
   return "Apple Music canonical; Tidal context";
  if(/Apple Music/i.test(sourceText)&&/canonical/i.test(sourceText))
   return /Tidal/i.test(sourceText)?"Apple Music canonical; Tidal agrees":"Apple Music canonical";
  if(/Apple Music/i.test(sourceText)&&/(?:Audio file tags|ID3)/i.test(sourceText))
   return /value-level attribution unavailable/i.test(sourceText)?"Apple Music + ID3/audio tags; value mapping unavailable":"Apple Music + ID3/audio tags; field-level match";
  const key=sourceText.toLowerCase().replace(/^field source:\s*/,"").replace(/\s+/g,"_");
  const known:Record<string,string>={apple_music:"Apple Music",id3:"Audio file tags",audd:"AudD",musicbrainz:"MusicBrainz",spotify:"Spotify",tidal:"TIDAL",deezer:"Deezer",reconciled_tracks:"Catalogue records",catalogue_records:"Catalogue records",distributor_record:"Distributor records",distributor_records:"Distributor records",multiple_sources_checked:"Multiple sources checked",unavailable:"Not supplied","not supplied":"Not supplied"};
  return known[key]??(key?"Supplied records":"Not supplied");
 };
 page.drawRectangle({x,y:top-headerH,width,height:headerH,color:C.charcoal});
 let cx=x;
 labels.forEach((label,index)=>{drawPublicText(page,label,{x:cx+8,y:top-15,size:6.6,font:fonts.bold,color:C.white});cx+=columns[index];});
 rows.forEach((row,index)=>{
  const rowTop=top-headerH-index*rowH,rowBottom=rowTop-rowH;
  page.drawRectangle({x,y:rowBottom,width,height:rowH,color:index%2===0?C.white:C.paper,borderColor:C.line,borderWidth:.45});
  const displayStatus=publicIdentityStatusLabel(row.status);
  const values=[row.field,sanitizePublicReportLine(row.value)||"Not supplied",displayStatus,sourceName(row.source)],colors=[C.ink,C.ink,row.status==="Conflict"?C.coral:row.status==="Release variant"||row.status==="Hypothesis"?C.amber:row.status==="Cross-checked"||row.status==="DETERMINED"?C.teal:row.status==="Unavailable"?C.muted:C.ink,C.muted];
  let cellX=x;
  values.forEach((value,col)=>{
   const font=col===0||col===2?fonts.bold:fonts.regular,size=col===0?6.2:col===1?6.3:6,maxLines=3,lines=wrap(value||"Not supplied",font,size,columns[col]-14);
   if(lines.length>maxLines)throw new Error("Identity reconciliation cell exceeds its row: "+row.field+" / "+labels[col]);
   lines.forEach((line,lineIndex)=>drawPublicText(page,line,{x:cellX+8,y:rowTop-8.5-lineIndex*6.8,size,font,color:colors[col]}));
   cellX+=columns[col];
  });
 });
 const tableBottom=top-headerH-rows.length*rowH,summaryTop=tableBottom-10;
  const identityDifferences=buildIdentityReconciliationRows(input)
   .filter(row=>["Conflict","Release variant"].includes(row.status))
   .map(row=>row.field);
  const identitySummary=identityDifferences.length
   ? "Open identity / release differences: "+identityDifferences.join(", ")+". Resolve these before catalogue-level pitching."
   : "No explicit identity or release-variant conflicts were returned in the checked fields; verify remaining release details with the distributor.";
  const summaryHeight=card(page,M,summaryTop,width,"IDENTITY AND RELEASE REVIEW",[
   identitySummary,
   "The table above preserves field-level source attribution. A source-returned value is not the same as independent cross-source confirmation.",
   "Resolve conflicting values with the responsible distributor or rights holder before external catalogue or campaign use."
  ],fonts,{accent:C.gold,compact:true});
 return summaryTop-summaryHeight-14;
}
function buildBusinessStrengthRiskItems(input:AuditReportInput):{strengths:string[];risks:string[]}{
 const rows=buildIdentityReconciliationRows(input);
 const releaseDate=rows.find(row=>row.field==="Release date");
 const rightsGates=arr(rec(rec(input.marketPlacement).commercialStrategy).catalogueAndRightsGates)
  .map(value=>str(value,"")).filter(value=>Boolean(value)&&!(/\bUPC\b|audience|territory|commercial performance|marketability/i.test(value)));
 // Catalogue source coverage belongs on the identity page, not in creative SWOT strengths.
 const strengths:string[]=[];
 const risks:string[]=[];
 const coverage=buildVocalActivityCoveragePct(input);
 if(coverage!==null&&!hasHumanVocalReviewConfirmation(rec(input.assessment).humanVocalReview))
  risks.push("Mixed-master vocal-range activity is detected across "+coverage.toFixed(1)+"% of analysis windows, but this does not confirm human vocals; review voice versus instrumentation before vocal-led promotion.");
 if(releaseDate&&["Conflict","Release variant","Version difference"].includes(releaseDate.status))
  risks.push("Release-date discrepancy: "+releaseDate.value+"; confirm the canonical release version before catalogue pitching.");
 if(rightsGates.length)
  risks.push("Rights and delivery readiness: "+completeCardCopy(rightsGates.join(" "),110));
 return {strengths,risks};
}
export function buildStrengthRiskSummary(input:AuditReportInput,assessmentOverride?:Record<string,unknown>):{strengths:string[];risks:string[];businessRisks:string[];strengthCount:number;riskCount:number;businessRiskCount:number}{
 const assessment=assessmentOverride??rec(input.assessment);
 const clean=(value:unknown)=>arr(value).map(item=>sanitizePublicReportLine(str(item,"")).replace(/\b(a|an|the)\s+\1\b/gi,"$1")).filter(Boolean);
 const business=buildBusinessStrengthRiskItems(input);
 const unsupportedIdentityStrength=/release date[^.]*title[^.]*matched across Apple Music and ID3|catalogue identity:\s*artist,?\s*track[^.]*matched to source records/i;
 const sourceBackedStrengths=clean(assessment.strengths).filter(item=>
  !unsupportedIdentityStrength.test(item)
  // Narrative placeholders are evidence gaps, not positive creative findings.
  && !/^(?:not established(?: from current evidence)?|not supplied|not provided|not available)\b/i.test(item)
  && !/complete a human listening review/i.test(item)
  && !(/\b(?:measured|median|mean|ratio|percentile|confidence score|RMS|LUFS|spectral centroid|spectral rolloff|zero[- ]crossing rate|dynamic range|crest factor|BPM|Hz|kHz|dB)\b/i.test(item)&&/\d/.test(item)));
 const unsupportedVocalRisk=/vocal activity is undetermined due to signal-diagnostic limitations|mixed-master vocal-range activity|vocal (?:feature detection|presence|band activity)|human vocal|singer/i;
 const sourceBackedRisks=clean(assessment.risks).filter(item=>
  !unsupportedVocalRisk.test(item)
  && !/vocal (?:feature detection|presence|band activity)|human vocal|singer/i.test(item)
  // Tonal reference statements are not creative or delivery risks.
  && !/\b(?:human-reviewed song key|song key|key candidate|competing key readings)\b/i.test(item));
 const strengths=[...new Set([...reconciledAssessmentItems(sourceBackedStrengths).filter(isReportableSwotItem),...business.strengths])].slice(0,10);
 const allRisks=[...new Set([
  ...reconciledAssessmentItems(sourceBackedRisks).filter(isReportableSwotItem),
  ...business.risks.filter(item=>!/(?:vocal|singer)/i.test(item))
 ])].slice(0,10);
 const risks=allRisks.filter(item=>!isBusinessDeliveryRiskLine(item));
 const businessRisks=allRisks.filter(isBusinessDeliveryRiskLine);
 return {strengths,risks,businessRisks,strengthCount:strengths.length,riskCount:risks.length,businessRiskCount:businessRisks.length};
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
  postRelease:"Post-release stage (future phase)",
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


function buildStructureEditorialBlocks(input:AuditReportInput):Block[]{
 const evidence=buildPage3ArrangementEvidence(input);
 const sectionText=evidence.sections.length
  ?evidence.sections.map((section,index)=>{
   const start=Number(section.startSeconds??section.startSec),end=Number(section.endSeconds??section.endSec);
   const range=Number.isFinite(start)&&Number.isFinite(end)
    ?formatArrangementTimelineTime(start)+"–"+formatArrangementTimelineTime(end):"time range unavailable";
   const roleStatus=String(section.status??"").toUpperCase();
   const status=section.humanReviewSource==="USER_REVIEW"||roleStatus==="HUMAN_REVIEWED"
    ?"Human-reviewed":section.provisional===true||section.abstained===true||["PROVISIONAL","CANDIDATE","INFERRED","PREDICTED"].includes(roleStatus)
     ?"Provisional role":["CONFIRMED","DETECTED","EVIDENCE_SUPPORTED"].includes(roleStatus)
      ?"Evidence-supported role":"Role unconfirmed";
   return (index+1)+". "+str(section.label,"Unclassified passage")+" · "+range+" · "+status;
  }).join("\n")
  :"No section role cleared the reporting threshold. Review the recording and retain neutral section boundaries until roles are supported.";
 const arrangementLines=buildAandRCreativeLines(input).filter(line=>/^Arrangement development assessment:/i.test(line));
 return [
  {label:"Canonical song structure",value:sectionText},
  {label:"Structure and creative development",value:buildArrangementGuidanceSummary(input)},
  {label:"Transitions and variation",value:buildTransitionEnergyContinuityLine(input)},
  {label:"Creative arrangement assessment",value:arrangementLines.join("\n")||"No section-specific creative conclusion is supported yet. Action: review the hook, transitions, repetition and ending against the approved master, then record time-coded decisions."}
 ];
}
function buildAandRPositioningBlocks(input:AuditReportInput):Block[]{
 const creative=buildAandRCreativeLines(input).filter(line=>!/^Arrangement development assessment:/i.test(line));
 const positioning=buildPositioningLines(input);
 const regional=buildRegionalFitHypothesisLine(input);
 const evidence=rec(input.evidence),artistContext=rec(evidence.artistDevelopmentContext??evidence.artistProfile);
 const artistDevelopment=Object.keys(artistContext).length
  ?"Artist context is supplied for review; treat biography, goals and wider repertoire as external context, not conclusions inferred from this recording."
  :"Artist-development conclusions are limited to this recording. Request an approved biography, creative goals and wider repertoire before drawing career-level conclusions.";
 const comparable=arr(rec(input.assessment).referencesToVerify).map(value=>str(value,"")).filter(Boolean).slice(0,3);
 return [
  {label:"Sonic identity and differentiation",value:creative.filter(line=>/^Sonic and groove assessment:|^Production craft assessment:/i.test(line)).join("\n")||"Describe the recording's audible identity after human listening; do not infer artist-wide identity from a single track."},
  {label:"Genre and repertoire positioning",value:positioning.join("\n")||"No genre or repertoire lane is sufficiently supported. Action: compare the approved master with verified references and corroborate any genre cue before selecting a lane."},
  {label:"Audience and territory hypotheses",value:regional},
  {label:"Artist development",value:artistDevelopment},
  ...(comparable.length?[{label:"Reference recordings to assess",value:comparable.join("\n")}]:[])
 ];
}
function buildSampleActionBlocks(input:AuditReportInput):Block[]{
 const assessment=rec(input.assessment),readiness=str(assessment.releaseReadiness,"");
 return [
  {label:"Creative and production priorities",value:buildProductionArrangementGuidance(input)},
  {label:"Release context",value:buildReleaseFramingLine(input)},
  {label:"Delivery, rights and metadata actions",value:buildReleasePrioritiesLine(input)},
  {label:"Recommended next decision",value:buildNextActionLine(input)},
  {label:"Readiness qualification",value:readiness&&!/^(?:not supplied|not provided|not available)/i.test(readiness)
   ?completeCardCopy(readiness,220)
   :"Do not infer release readiness from audio measurements alone. Confirm the approved master, recording identity, rights, credits and distributor delivery requirements before release."}
 ];
}
function buildReportSections(input:AuditReportInput,data:ReportV2Data,tier:AuditReportTier):PageSpec[]{
 const e=rec(input.evidence),a=sanitizeAssessmentForEvidence(rec(input.assessment),rec(input.sonicDna),rec(input.evidence),rec(input.tonalResolution)),sonic=rec(input.sonicDna);
 // Page 4 receives the exact Page 3 canonical arrangement projection. This
 // prevents nested persisted maps and legacy inferred labels from creating a
 // second, contradictory section sequence in A&R recommendations.
 const page3Arrangement=buildPage3ArrangementEvidence(input);
 const page3Source=mergedVocalArrangementSource(input);
 const page4ArrangementAnalysis={
  ...rec(page3Source.arrangementAnalysis),
  sections:page3Arrangement.sections as unknown as NonNullable<VocalArrangementAnalysis["arrangementAnalysis"]>["sections"],
  transitions:page3Arrangement.transitions as unknown as NonNullable<VocalArrangementAnalysis["arrangementAnalysis"]>["transitions"],
 } as NonNullable<VocalArrangementAnalysis["arrangementAnalysis"]>;
 const page4Input:AuditReportInput={
  ...input,
  vocalAndSectionPageData:{
   ...page3Source,
   arrangementAnalysis:page4ArrangementAnalysis,
   inferredSections:page3Arrangement.sections as unknown as VocalArrangementAnalysis["inferredSections"],
   detectedTransitions:page3Arrangement.transitions as unknown as VocalArrangementAnalysis["detectedTransitions"],
  } as VocalArrangementAnalysis,
 };
 const campaignReady=buildArIntelligence(input).marketingContext.lifecycle!=="POST_RELEASE"||isPostReleaseCampaignReady(input);
 const rawPromotion=rec(a.promotionPlan);
 const promotionPlan=rawPromotion;
 const notesContext=buildArNotesDecisionContext(input);
 const pages:PageSpec[]=[
  {title:"Executive A&R assessment",kind:"cover",blocks:metricBlock(data,input),lines:[
   "Artist: "+str(e.artist)+"   Track: "+str(e.title),
   "Audit Date: "+dateText(input.generatedAt)+" · Release Date: "+buildCoverReleaseDateLabel(input),
   "Executive summary: "+buildExecutiveSummary(input,data),
   buildNextActionLine(input)
  ]},
  {title:"Recording identity and release details",kind:"identity",blocks:[],lines:[...buildCatalogueAnswerLines(input)]},

  {title:"Sonic identity and track snapshot",kind:"snapshot",blocks:[],lines:[
   ...(data.structure?["STRUCTURE — "+data.structure.map(s=>s.index+". "+s.label+" ("+s.startSeconds+"–"+s.endSeconds+"s)").join(" | ")]:[]),
   ...(data.energySeries?["ENERGY SERIES — "+(data.energySeriesPointCount??data.energySeries.length)+" timestamped source points; chart preserves extrema using "+data.energySeries.length+" plotted points."]:[]),
   ...(data.sonicAxes?["SONIC DNA AXES — "+Object.entries(data.sonicAxes).map(([name,axis])=>name+" "+axis.value+"/100"+(axis.note?" ("+axis.note+")":"")).join("; ")]:[])
  ]},
  {title:"A&R positioning and regional market",kind:"predictive-outlook",blocks:buildPredictiveOutlookBlocks(page4Input)},
  ...(tier==="full"
   ?[(()=>{
     const sections=buildSwotSmartSections(input);
     const blocks:Block[]=sections.map(section=>({
      label:section.label,
      value:(section.items.length?section.items:[section.disclosure]).filter(Boolean).join(" ||| ")
     }));
     return {title:"Creative strengths, risks and SWOT",kind:undefined,blocks,
      lines:[buildSwotSmartLines(input).find(line=>line.startsWith("NEXT ACTIONS:"))??"NEXT ACTIONS: Complete the supported listening, rights and identity checks before external activation."]};
    })()]
   :[
    {title:"A&R positioning and artist development",kind:"narrative",blocks:buildAandRPositioningBlocks(input)},
    {title:"Production and release recommendations",kind:"narrative",blocks:buildSampleActionBlocks(input)}
   ])

 ];
 if(tier==="full"){
  const rawAssessment=rec(input.assessment),promotion=promotionPlan,execution=rec(a.executionPlan??rawAssessment.executionPlan);
  const releaseStatus=buildReleaseDateStatus(input),campaignLabels=buildReleaseCampaignLabels(input);
  const isPostRelease=buildArIntelligence(input).marketingContext.lifecycle==="POST_RELEASE";
  const missingSpecificResult="No track-specific assessment was supplied for this field. Action: request the relevant source or artist approval and complete the appropriate review before making a recommendation.";
   const paragraph=(label:string,value:unknown,fallback=missingSpecificResult):Block=>{
    const rendered=str(value,"");
    const guarded=sanitizeCampaignIdentityClaims(rendered,input);
    const fallbackCopy=normalizeTempoKeyCopy(sanitizePublicReportLine(sanitizeCampaignIdentityClaims(fallback,input)),input,data);
    const candidate=!rendered.trim()||/^(?:not supplied|not provided|not available)(?: in the assessment)?\.?$/i.test(rendered)
     ?fallbackCopy
     :normalizeTempoKeyCopy(sanitizePublicReportLine(guarded),input,data);
    return {label,value:candidate||fallbackCopy};
   };
   const compact=(value:unknown,max=220):string=>completeCardCopy(str(value,""),max);
   const list=(label:string,value:unknown[],fallback=missingSpecificResult):Block=>{
    const items=value.map(item=>normalizeTempoKeyCopy(sanitizePublicReportLine(sanitizeCampaignIdentityClaims(str(item,""),input)),input,data)).filter(line=>line&&!/^(?:not supplied|not provided|not available)(?: in the assessment)?\.?$/i.test(line));
    const fallbackCopy=normalizeTempoKeyCopy(sanitizePublicReportLine(sanitizeCampaignIdentityClaims(fallback,input)),input,data);
    return {label,value:items.join("\n\n")||fallbackCopy};
   };
   const postReleasePhase=(label:string,value:unknown):Block=>{
    const safeFallback=missingSpecificResult;
    const block=paragraph(label,value,safeFallback);
    const lifecycleSafe=sanitizeCampaignPhaseCopy(block.value,isPostRelease?"POST_RELEASE":"PRE_RELEASE",safeFallback,releaseStatus.verdict==="DETERMINED");
   if(!isPostRelease)return {...block,value:lifecycleSafe};
   const anchor=label===campaignLabels.first30
    ? releaseStatus.verdict==="DETERMINED"
      ?"Post-release action relative to the audit date; release date independently determined as "+releaseStatus.date+" from "+releaseStatus.source+". "
      :"Post-release context follows the supplied DSP link; release date and catalogue identity remain pending independent source review. "
    : "";
   return {label:/post-release/i.test(label)?label:label+" · post-release (audit-relative)",value:anchor+lifecycleSafe};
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
  const userListeningReviewLines=buildHumanListeningReviewLines(input);
  // The five full-report narrative sections follow the seven core analytical pages.
  const genreDisclosure=buildGenreReconciliationDisclosure(input);
  const releaseDisclosure=buildCampaignIdentityDisclosure(input);
  const comparableRecordingLines=buildComparableRecordingLines(input,data);
  const comparableBlocks:Block[]=[
   ...(genreDisclosure?[paragraph("Genre direction",genreDisclosure)]:[]),
   ...(hasAssessmentCopy(a.laneHypothesis)?[paragraph("Comparable lane hypothesis",a.laneHypothesis)]:[]),
   ...(comparableRecordingLines.length
     ?[list("Verified comparable recordings",comparableRecordingLines)]
     :[paragraph("Comparable recordings","No verified, source-attributed comparable recordings were supplied for this audit. The genre and lane are working hypotheses only; no named recording comparisons, similarity scores, stream totals or playlist placements are asserted. Next step: after recording identity is confirmed, source reference recordings and document time-coded listening comparisons.")]),
   ...(arr(a.referencesToVerify).filter(hasAssessmentCopy).length
     ?[list("Reference recordings to source and verify",arr(a.referencesToVerify).filter(hasAssessmentCopy),"These are research tasks, not confirmed comparable records. Source each candidate, verify its release identity and document time-coded listening comparisons before using it as a reference.")]
     :[]),
   ...(hasAssessmentCopy(a.verificationMethod)?[paragraph("Comparison method",a.verificationMethod)]:[]),
   ...(releaseDisclosure?[paragraph("Release identity",releaseDisclosure)]:[])
  ];
  pages.push(

   {title:"Production and technical recommendations",blocks:[
    paragraph("Audio source and measurement basis",hasSubmittedMasterAudio(e,sonic)
      ?("Uploaded master; "+buildSignalMeasurementTimestampLine(input))
      :"No uploaded master recording was supplied; audio measurements are unavailable."),
    paragraph("Vocal presentation",buildVocalEvidenceDisclosureLine(input)),
    paragraph("Tempo and pulse",buildTempoDiagnosticLines(input).slice(0,3).join(" ")||"No tempo conclusion is available from the supplied evidence."),
    paragraph("Tonal identity and tuning",buildKeyDiagnosticLines(input).slice(0,3).join(" ")||"No stable tonal conclusion is available from the supplied evidence."),
    paragraph("Production and mix recommendations",buildProductionArrangementGuidance(input)),
    paragraph("Arrangement and edit opportunities",buildArrangementGuidanceSummary(input)),
    paragraph("Transition continuity",buildTransitionEnergyContinuityLine(input)),
    list("Priority listening checks",buildHumanListeningChecks(input),"Review vocal identity, section roles, hook boundaries, transitions and the ending against the approved master.")
   ],kind:"narrative"},
   {title:"Comparable recordings and competitive positioning",blocks:comparableBlocks,
    lines:(!comparableBlocks.length&&!data.sonicAxes&&!buildPage8EnergyContourModel(input).original.available)
    ?["No source-backed comparable lane is supplied. Action: select verified reference recordings after human listening and recording-identity review; compare audible arrangement, performance and production features without claiming similarity scores."]:[]
   ,kind:"narrative"},
   {title:"Original master and proposed arrangement comparison",blocks:[],kind:"arrangement-comparison"},

   {title:"Commercial opportunity and campaign strategy",blocks:[
    paragraph("Campaign position",isPostRelease
      ?(campaignReady?compact(promotion.postRelease,320):"External campaign activation remains gated by the identity, rights and human-listening checks stated in this report.")
      :compact(promotion.postRelease,320)),
    list("Recording-specific content concepts",arr(promotion.contentIdeas).slice(0,3).map(value=>compact(value,130)),
      "No visual concept is approved. Request the artist's visual direction, campaign brief and rights-cleared assets before commissioning content."),
    list("Editorial and pitching angles",arr(promotion.pitchingAngles).slice(0,3).map(value=>compact(value,130)),
      "Develop a pitch only after confirming recording identity, rights, artist positioning and a human-reviewed excerpt."),
    paragraph("Playlist and repertoire research",buildPlaylistArchetypesDisclosureLine(input)),
    paragraph("Audience and territory tests",buildRegionalFitHypothesisLine(input)),
    ...(buildCommercialStrategyLines(input).filter(line=>/sync|catalog|repertoire|collaborat|licens/i.test(line)).slice(0,2).length
      ?[paragraph("Commercial use and catalogue opportunities",buildCommercialStrategyLines(input).filter(line=>/sync|catalog|repertoire|collaborat|licens/i.test(line)).slice(0,2).join(" "))]
      :[]),
    paragraph("Execution and approval gates",str(promotion.pitchExecution,"")||"Assign an accountable A&R owner, approve the master and excerpt, confirm rights and assets, and record eligibility before external outreach.")
   ],lines:[...(e.label||e.partner?["Supplied label / partner: "+str(e.label??e.partner)]:[])],kind:"narrative"},
   {title:"Release recommendation and evidence summary",blocks:[
    paragraph("Release lifecycle",buildReleaseFramingLine(input)),
    paragraph("Release readiness",(!str(a.releaseReadiness,"").trim()||/^(?:not supplied|not provided|not available)/i.test(str(a.releaseReadiness,"").trim()))
      ?"No unconditional release-readiness conclusion is supported. Confirm the approved master, rights, credits, identity and distributor delivery requirements."
      :completeCardCopy(str(a.releaseReadiness,""),240)),
    paragraph("Priority release actions",buildReleasePrioritiesLine(input)),
    paragraph("Identity and evidence limitations",(()=>{
      const rows=buildIdentityReconciliationRows(input).filter(row=>["Conflict","Release variant","Unavailable","Unconfirmed"].includes(row.status));
      return rows.length?rows.map(row=>row.field+": "+row.value+" ("+row.status+").").join(" ")
       :"No explicit conflict was returned in the checked identity fields; confirm any remaining rights and delivery requirements with the responsible parties.";
    })()),
    paragraph("Recommended decision",buildNextActionLine(input))
   ],kind:"narrative"},
   {title:"30 / 60 / 90-day execution plan",blocks:[
    postReleasePhase(campaignLabels.first30,days30Plan),
    postReleasePhase(campaignLabels.days3160,days60Plan),
    postReleasePhase(campaignLabels.days6190,days90Plan),
 
   ],kind:"narrative"}
  );
  // Supplied Sonic DNA axes remain attached to the comparable-recordings page.

  // Score, execution timeline and playback measurements are integrated into the cover, track snapshot and roadmap; no extra page is allocated.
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
 drawPublicText(page,normalizePdfText(block.label),{x:x+pad,y:top-17,size:7,font:fonts.bold,color:C.muted});
 if(isLoudness){
  const loudnessValue=parts[0]??"NOT ANALYSED";
  const loudnessMatch=loudnessValue.match(/^[+-]?(\d+(?:\.\d+)?)\s*LUFS$/i);
  if(loudnessMatch){
   // Place the sign in its own text run with explicit spacing before the
   // magnitude. This avoids the leading-minus clipping seen in cover cards.
   // Preserve the measured signed value in one text run. A standalone sign
   // is treated as empty public copy by the final report-language filter.
   drawPublicText(page,loudnessValue.trim(),{x:x+pad+2,y:top-48,size:12,font:fonts.bold,color:C.ink});
  }else drawPublicText(page,loudnessValue,{x:x+pad+2,y:top-48,size:12,font:fonts.bold,color:C.ink});
  parts.slice(1,4).forEach((part,index)=>{
   const col=index%2,row=Math.floor(index/2);
   drawWrapped(page,part,x+pad+col*(bodyWidth/2+2),top-66-row*11,bodyWidth/2-4,fonts.regular,5.7,C.muted,6.3);
  });
 }else{
  const valueLines=wrap(block.value,fonts.bold,block.label==="TEMPO"?14:10.5,bodyWidth).slice(0,2);
  valueLines.forEach((line,index)=>drawPublicText(page,line,{x:x+pad,y:top-45-index*13,size:block.label==="TEMPO"?14:10.5,font:fonts.bold,color:C.ink}));
  if(block.confidence){
   const badgeWidth=fonts.bold.widthOfTextAtSize(block.confidence,5.2)+10,badgeX=x+width-pad-badgeWidth;
   const fill=block.confidence==="CONFIRMED"?C.teal:block.confidence==="CANDIDATE"?C.amber:block.confidence==="HUMAN REVIEWED"?C.violet:C.paper;
   page.drawRectangle({x:badgeX,y:top-27,width:badgeWidth,height:10,color:fill,borderColor:C.line,borderWidth:.35});
   drawPublicText(page,normalizePdfText(block.confidence),{x:badgeX+5,y:top-23.8,size:5.2,font:fonts.bold,color:block.confidence==="NOT ANALYSED"?C.muted:C.white});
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
 drawPublicText(page,"TONAL SUMMARY · CIRCLE OF FIFTHS",{x:x+12,y:top-16,size:6.8,font:fonts.bold,color:C.gold});
 const order=["F#","B","E","A","D","G","C","F","A#","D#","G#","C#"];
 const cx=x+76,cy=top-68,radius=35;
 const audio=rec(input.sonicDna),evidence=rec(input.evidence),hasMasterAudio=hasSubmittedMasterAudio(evidence,Object.keys(audio).length?audio:null);
 const dspOnly=input.executionMode==="dsp_link"||evidence.sourceCombination==="dsp_only"||/dsp[_ -]?link/i.test(String(evidence.auditType??""));
 const harmonic=rec(audio.harmonicFeatures);
 const resolution=rec(data.tonalResolution??input.tonalResolution??harmonic.tonalResolution??audio.tonalResolution);
 const humanReview=rec(resolution.humanReview);
 const humanReviewed=humanReview.source==="operator_review"&&Boolean(str(humanReview.tonic,""))
  &&(humanReview.mode==="major"||humanReview.mode==="minor");
 const reviewedTonic=humanReviewed?normalizeCircleNote(str(humanReview.tonic,"")):"";
 const tonic=hasMasterAudio?(reviewedTonic||normalizeCircleNote(str(resolution.tonic,""))):"";
 const confirmed=hasMasterAudio&&humanReviewed?reviewedTonic
  :hasMasterAudio&&resolution.status==="CONFIRMED"?tonic
   :hasMasterAudio&&!resolution.status&&isResolvedKeyLabel(data.key.value)?normalizeCircleNote(String(data.key.value)):"";
 const provisional=hasMasterAudio&&!humanReviewed&&resolution.status==="PROVISIONAL"?tonic:"";
 const selected=confirmed||provisional;
 const relationship=selected?buildRelativeKeyRelationship(selected,String(humanReviewed?humanReview.mode:resolution.mode??"")):null;
 order.forEach((note,index)=>{
  const angle=-Math.PI/2+index*2*Math.PI/12,px=cx+Math.cos(angle)*radius,py=cy+Math.sin(angle)*radius;
  const isSelected=Boolean(selected&&note===selected),isRelative=!isSelected&&Boolean(relationship&&note===relationship.note);
  const fill=isSelected?C.orange:isRelative?C.purple:C.paper;
  draw3DSolidSphere(page,px,py,8,fill);
  const labelWidth=fonts.bold.widthOfTextAtSize(note,5.8);
  drawPublicText(page,note,{x:px-labelWidth/2,y:py-2,size:5.8,font:fonts.bold,color:isSelected||isRelative?C.white:C.ink});
 });
 const status = !hasMasterAudio ? "Not analysed — no uploaded master recording was supplied."
  :humanReviewed
   ?"Human-reviewed song key: "+str(humanReview.tonic,"")+" "+String(humanReview.mode)+". "+(humanReview.relativeMinor?"Relative minor: "+String(humanReview.relativeMinor)+" minor. ":"")+"The signal-only estimator remains provisional."
   :resolution.status==="CONFIRMED"&&data.key.value!==null
    ?"Key: "+String(data.key.value)+"."
    :resolution.status==="UNAVAILABLE"
     ?"No stable key reading could be established from the master."
     :resolution.status==="PROVISIONAL"&&tonic&&resolution.mode
      ?"Selected provisional key: "+tonic+" "+String(resolution.mode)+". Validate the melodic centre and bass-root movement by listening."
      :"No stable key reading could be established from the master.";
 const statusUsed=drawWrapped(page,status,x+140,top-42,width-154,fonts.regular,7.2,C.ink,9);
 const namesUsed=relationship?drawWrapped(page,relationship.label,x+140,top-42-statusUsed-4,width-154,fonts.bold,5.8,C.purple,6.6):0;
 const allKeyDiagnostics=hasMasterAudio?buildKeyDiagnosticLines(input):[];
 const diagnosticLines=hasMasterAudio?[
  allKeyDiagnostics.find(line=>line.startsWith("Competing key readings:")),
  allKeyDiagnostics.find(line=>line.startsWith("These readings are too close to assign one key.")),
  allKeyDiagnostics.find(line=>line.startsWith("Key stability:")),
  allKeyDiagnostics.find(line=>line.startsWith("Secondary harmonic-window reading:")),
  allKeyDiagnostics.find(line=>line.startsWith("Independent pitch-frequency reading:")),
  allKeyDiagnostics.find(line=>line.startsWith("Action:")),
  allKeyDiagnostics.find(line=>line.startsWith("The tuning-offset estimate draws on multiple analysis windows;")),
 ].filter((line):line is string=>Boolean(line)):[];
 let diagnosticY=top-42-statusUsed-5-namesUsed-6;
 for(const line of diagnosticLines.slice(0,4)){
  const used=drawWrapped(page,line,x+140,diagnosticY,width-154,fonts.regular,5.3,C.muted,6.1);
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
 drawPublicText(page,"SONIC PROFILE · SUPPLIED AXIS SCORES",{x:x+12,y:top-17,size:7,font:fonts.bold,color:C.gold});
 let rowTop=top-29; rowLayouts.forEach((row,index)=>{
  const rowHeight=rowHeights[index]??22,y=rowTop-9;
  drawPublicText(page,normalizePdfText(row.name),{x:x+12,y,size:6.2,font:fonts.bold,color:C.ink});
  page.drawRectangle({x:x+105,y:y-2,width:135,height:5,color:C.line});
  draw3DSolidBar(page,x+105,y-2,135*Math.max(0,Math.min(100,row.axis.value))/100,5,row.axis.value<60?C.amber:C.teal);
  drawPublicText(page,String(row.axis.value)+"/100",{x:x+247,y:y-1,size:5.8,font:fonts.bold,color:C.ink});
  row.notes.forEach((line,n)=>drawPublicText(page,normalizePdfText(line),{x:x+300,y:y-n*5.5,size:4.8,font:fonts.regular,color:C.muted}));  rowTop-=rowHeight;
 });
 drawPublicText(page,"Source: supplied Sonic DNA axis values and notes; scores are not independently validated by this report.",{x:x+12,y:bottom+5,size:4.8,font:fonts.italic,color:C.muted});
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
export function snapshotPage3StatusBadgeLayout(textWidthAtOne:number,maxWidth:number,preferredFontSize=5.8):{fontSize:number;textWidth:number;badgeWidth:number}{
 const safeWidth=Math.max(10,maxWidth),safeTextWidth=Math.max(1,textWidthAtOne);
 const fontSize=Math.min(preferredFontSize,(safeWidth-10)/safeTextWidth);
 const textWidth=safeTextWidth*fontSize;
 return {fontSize,textWidth,badgeWidth:Math.min(safeWidth,textWidth+10)};
}
export function snapshotPage3VocalMetricLayout(textWidthAtOne:number,left:number,right:number,preferredFontSize=5.1,minLeftOffset=108):{x:number;width:number;fontSize:number}{
 const minX=left+minLeftOffset,available=Math.max(1,right-minX),safeTextWidth=Math.max(1,textWidthAtOne);
 const fontSize=Math.min(preferredFontSize,available/safeTextWidth),width=safeTextWidth*fontSize;
 return {x:right-width,width,fontSize};
}
export function snapshotPage3ChartNotesLayout(legendY:number,bottom:number=0):{headingY:number;firstNoteY:number;secondNoteY:number;registerBarY:number}{
 return {headingY:legendY-9,firstNoteY:legendY-14.5,secondNoteY:legendY-20.5,registerBarY:bottom+10};
}
export function buildVocalActivityMetricLine(input:{
 transitionsCount:number;coveragePct:number|null;medianRegisterHz:number|null;activeIntervalsCount:number;canonical:boolean;
}):string{
 const coverage=input.coveragePct===null?"not available":input.coveragePct.toFixed(1)+"%";
 const register=input.medianRegisterHz===null?"not available":(Number.isInteger(input.medianRegisterHz)?String(input.medianRegisterHz):input.medianRegisterHz.toFixed(1))+" Hz";
 return "Transition cues "+Math.max(0,Math.floor(input.transitionsCount))+" mapped · Coverage "+coverage+" · Median register "+register+" · "+Math.max(0,Math.floor(input.activeIntervalsCount))+" section-clipped spans";
}
export function buildPage3GuideLabelContent(section:Record<string,unknown>):{label:string;detail:string}{
 const label=String(section.label??"Section");
 const confidence=buildArrangementSectionStatusLabel(section);
 const boundary=section.boundaryReviewRequired?"BOUNDARY REVIEW":"";
 return {label,detail:[confidence,boundary].filter(Boolean).join(" · ")};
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
  const pitch=canonicalRegister??(hasMasterAudio&&hasPersistedVocalCueEvidence(analysis)?legacyRegister:null),range=rec(analysis.vocalF0RangeHz);
  const candidateRegisters=canonicalIntervals.map(interval=>interval.medianF0Hz).filter((value):value is number=>finite(value)&&value>=70&&value<=500);
  const low=hasCanonicalBandProxy&&candidateRegisters.length?Math.min(...candidateRegisters):!hasCanonicalModel&&hasCueEvidence&&finite(range.p10)&&range.p10>=70&&range.p10<=500?range.p10:null;
  const high=hasCanonicalBandProxy&&candidateRegisters.length?Math.max(...candidateRegisters):!hasCanonicalModel&&hasCueEvidence&&finite(range.p90)&&range.p90>=70&&range.p90<=500?range.p90:null;
  const x=M,width=W-2*M,height=SNAPSHOT_VOCAL_MODULE_HEIGHT,bottom=top-height,pad=10,left=x+pad,right=x+width-pad,barWidth=right-left;
 page.drawRectangle({x,y:bottom,width,height,color:C.white,borderColor:C.line,borderWidth:.7});
 page.drawRectangle({x,y:top-3,width,height:3,color:C.gold});
 drawPublicText(page,"SONG ARRANGEMENT SECTIONS, TRANSITIONS AND VOCAL ACTIVITY",{x:x+pad,y:top-16,size:7,font:fonts.bold,color:C.ink});
 const status=buildVocalConfirmationLabel(analysis,hasMasterAudio,rec(input.assessment).humanVocalReview);
 const statusBadge=snapshotPage3StatusBadgeLayout(fonts.bold.widthOfTextAtSize(normalizePdfText(status),1),width-20,5.8);
 page.drawRectangle({x:x+pad,y:top-32,width:statusBadge.badgeWidth,height:10,color:C.teal,borderColor:C.line,borderWidth:.4});
 drawPublicText(page,normalizePdfText(status),{x:x+pad+5,y:top-28.5,size:statusBadge.fontSize,font:fonts.bold,color:C.white});
 const headingY=top-38;
 drawPublicText(page,"SONG JOURNEY",{x:left,y:headingY,size:5.8,font:fonts.bold,color:C.label});
 drawPublicText(page,"SIGNAL-BASED OBSERVATIONS",{x:right-145,y:headingY,size:5.3,font:fonts.bold,color:C.amber});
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
   page.drawRectangle({x:bx,y:sectionY,width:segmentWidth,height:segmentHeight,color,opacity:.88,borderColor:section.boundaryConflict||section.localExtensionReviewRequired?C.amber:C.white,borderWidth:section.boundaryConflict||section.localExtensionReviewRequired?1.2:.35});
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
   if(bw>=tw+5)drawPublicText(page,label,{x:bx+(bw-tw)/2,y:sectionY+sectionH/2-1.5,size,font:fonts.bold,color:C.white});
  });
 }else{
  page.drawRectangle({x:left,y:sectionY,width:barWidth,height:sectionH,color:C.white,borderColor:C.line,borderWidth:.5});
  drawPublicText(page,hasMasterAudio?"No reportable song-form sequence cleared the evidence threshold; confirm structure by listening.":noMasterText,{x:left+5,y:sectionY+13,size:4.9,font:fonts.italic,color:C.muted});
 }
 // T1..Tn are placed above the segmented lane; collision rows are deterministic
 // and every canonical transition is retained.
 const markerXs=transitions.map(item=>left+Math.max(0,Math.min(duration,Number(item.timestampSeconds)))/duration*barWidth);
 const markerIds=transitions.map((_item,index)=>"T"+(index+1)),markerWidths=markerIds.map(id=>fonts.bold.widthOfTextAtSize(id,4.8));
 const markerCenters=distributeTimelineLabelCenters(markerXs,markerWidths,left,right,2);
 const markerBase=sectionY+sectionH+4;
 // Similarity evidence is printed in the section guide, not drawn as arcs
 // through the heading and vocal-confirmation ribbon.
 transitions.forEach((item,index)=>{
  const tx=markerXs[index]!,labelCenter=markerCenters[index]??tx,color=C[getArrangementIdentityColor(String(sections[index+1]?.label??item.toLabel??"Section"),index+1)];
  page.drawLine({start:{x:tx,y:sectionY+sectionH-1},end:{x:tx,y:markerBase-2},color,thickness:.65});
  if(Math.abs(labelCenter-tx)>1)page.drawLine({start:{x:tx,y:markerBase-2},end:{x:labelCenter,y:markerBase-2},color,thickness:.45});
  const id=markerIds[index]!,tw=markerWidths[index]!;
  drawPublicText(page,id,{x:labelCenter-tw/2,y:markerBase,size:5.0,font:fonts.bold,color:C.ink});
 });
 // Every boundary time is printed in chronological order below the segmented lane.
 const boundaryLabels=transitions.map(item=>formatArrangementTimelineTime(Number(item.timestampSeconds)));
 const boundaryWidths=boundaryLabels.map(label=>fonts.regular.widthOfTextAtSize(label,4.8));
 const boundaryCenters=distributeTimelineLabelCenters(markerXs,boundaryWidths,left+18,right-18,2);
 transitions.forEach((item,index)=>{
  const tx=markerXs[index]!,labelCenter=boundaryCenters[index]??tx,label=boundaryLabels[index]!,tw=boundaryWidths[index]!;
  page.drawLine({start:{x:tx,y:sectionY},end:{x:tx,y:sectionY-2},color:C.muted,thickness:.45});
  drawPublicText(page,label,{x:labelCenter-tw/2,y:sectionY-7,size:5.0,font:fonts.regular,color:C.muted});
 });
 drawPublicText(page,"0:00",{x:left,y:sectionY-7,size:4.6,font:fonts.regular,color:C.muted});
 const endLabel=formatArrangementTimelineTime(duration),endWidth=fonts.regular.widthOfTextAtSize(endLabel,3.6);
 drawPublicText(page,endLabel,{x:right-endWidth,y:sectionY-7,size:4.8,font:fonts.regular,color:C.muted});
 // No timestamped series: omit the waveform and its redundant note; no placeholder is rendered.
 // One compact, fixed-order legend row; only section types present in this track are shown.
 const legendTypes=[
  {type:"intro",label:"Intro"},{type:"verse",label:"Verse"},{type:"preChorus",label:"Pre-Chorus"},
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
  drawPublicText(page,item.label,{x:legendX+7,y:sectionY-19,size:5.8,font:fonts.regular,color:C.muted});
  legendX+=12+labelWidth;
 }
 const guideY=top-124,guideCols=2,guideRows=Math.ceil(sections.length/guideCols),guideRowHeight=calculatePage3GuideRowHeight(sections.length),guideColWidth=barWidth/guideCols;
 drawPublicText(page,"SECTION GUIDE",{x:left,y:guideY,size:6.2,font:fonts.bold,color:C.label});
 if(sections.length){
  for(let col=0;col<guideCols;col++){
   const gx=left+col*guideColWidth,hy=guideY-12;
   const headerSize=Math.max(6.0,Math.min(7.0,guideRowHeight*.82));
   drawPublicText(page,"SECTION",{x:gx+9,y:hy,size:headerSize,font:fonts.bold,color:C.muted});
   drawPublicText(page,"START–END",{x:gx+112,y:hy,size:headerSize,font:fonts.bold,color:C.muted});
   drawPublicText(page,"DURATION",{x:gx+194,y:hy,size:headerSize,font:fonts.bold,color:C.muted});
  }
  sections.forEach((section,index)=>{
   const col=Math.floor(index/guideRows),row=index%guideRows,gx=left+col*guideColWidth,gy=guideY-24-row*guideRowHeight;
   const start=Math.max(0,Math.min(duration,Number(section.startSeconds))),end=Math.max(start,Math.min(duration,Number(section.endSeconds))),durationLabel=formatArrangementTimelineTime(Math.max(0,end-start));
   page.drawRectangle({x:gx,y:gy-1,width:6,height:6,color:C[getArrangementIdentityColor(String(section.label??"Section"),index)]});
   const {label:guideLabel,detail:guideDetail}=buildPage3GuideLabelContent(section);
   const guideLabelWidth=fonts.bold.widthOfTextAtSize(guideLabel,8.0);
   const guideLabelSize=Math.max(5.8,Math.min(8.0,8.0*98/Math.max(1,guideLabelWidth)));
   drawPublicText(page,guideLabel,{x:gx+9,y:gy,size:guideLabelSize,font:fonts.bold,color:C.ink});
   if(guideDetail)drawWrapped(page,guideDetail,gx+9,gy-7,98,fonts.regular,4.6,C.muted,5.0);
   const timeSize=Math.max(5.8,Math.min(7.0,guideRowHeight*.82));
   drawPublicText(page,formatArrangementTimelineTime(start)+"–"+formatArrangementTimelineTime(end),{x:gx+112,y:gy,size:timeSize,font:fonts.regular,color:C.muted});
   drawPublicText(page,durationLabel,{x:gx+194,y:gy,size:timeSize,font:fonts.regular,color:C.muted});
  });
 }else{
  drawPublicText(page,"No section roles passed the evidence threshold; retain measured boundaries as unclassified pending listening review.",{x:left+9,y:guideY-15,size:6.0,font:fonts.regular,color:C.muted});
 }
 const vocalY=guideY-33-guideRows*guideRowHeight-(sections.length?0:8);
 drawPublicText(page,"VOCAL-BAND ACTIVITY",{x:left,y:vocalY+8,size:5.8,font:fonts.bold,color:C.label});
 const coverageText=presence===null?"Not analysed":presence.toFixed(1)+"%",registerText=pitch===null?"Not available":pitch.toFixed(1)+" Hz";
 const vocalMetrics=buildVocalActivityMetricLine({transitionsCount:transitions.length,coveragePct:presence,medianRegisterHz:pitch,activeIntervalsCount:hasCanonicalBandProxy?bandProxyIntervals.length:intervals.length,canonical:hasCanonicalBandProxy});
 const vocalMetricLayout=snapshotPage3VocalMetricLayout(fonts.regular.widthOfTextAtSize(vocalMetrics,1),left,right,5.1,108);
 drawPublicText(page,vocalMetrics,{x:vocalMetricLayout.x,y:vocalY+8,size:vocalMetricLayout.fontSize,font:fonts.regular,color:C.muted});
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
    drawPublicText(page,label,{x:desired,y:laneY-5-row*4,size:4.6,font:fonts.regular,color:C.muted});
   }
  });
 }else drawPublicText(page,hasMasterAudio?"No clear vocal-range activity was detected in the analyzed windows.":noMasterText,{x:laneX+3,y:laneY+6,size:4.9,font:fonts.italic,color:C.muted});
 drawPublicText(page,humanReviewConfirmed
  ?"HUMAN VOCALS DETECTED · REVIEW CONFIRMED. Timing and register remain estimates; performer identity and singer count are not assessed."
  :stemAssistedConfirmed
   ?"HUMAN VOCALS DETECTED · CONFIRMED. Timing and register remain estimates; review phrase placement against the recording."
   :"Vocal-range activity is measured from the full mix and may include instruments; confirm human-vocal identity by listening before assigning a vocal role.",
  {x:left,y:laneY-16,size:5.0,font:fonts.italic,color:C.muted});
 const legendY=laneY-26;
 const canonicalLegend:Array<[string,keyof typeof C]>=[
  ["Intro",SECTION_PALETTE.intro],["Verse",SECTION_PALETTE.verse],["Pre-Chorus",SECTION_PALETTE.preChorus],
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
  drawPublicText(page,label,{x:lx+8,y:legendY+1,size:5.1,font:fonts.regular,color:C.ink});
 });

 // Reserve a fixed two-line notes lane above the register scale. Lift the
 // legend and notes lane together so the second note clears the register title,
 // median marker label and 70–500 Hz axis without entering the section guide.
 const humanReviewedEnding=hasHumanReviewedFinalChorusOutro(sections,mergedVocalArrangementSource(input).humanArrangementReview);
 const humanReviewedCount=sections.filter(section=>String(section.status??"").toUpperCase()==="HUMAN_REVIEWED").length;
 const chartNoteOne=(sections.length
  ? "Sections: "+sections.length+" blocks."+(humanReviewedCount?" "+humanReviewedCount+" terminal roles human-reviewed; remaining labels candidate.":" Roles are candidate labels pending listening review.")
  : "Sections: no reportable song-form sequence; no roles assigned.")+
  "  "+(energyPoints.length>=2
   ? "Energy: relative whole-master RMS, not LUFS."
   : "Energy contour: no timestamped master-energy series is available; no contour is plotted.");
 const chartNoteTwo=(presence!==null
  ? "Vocal band: "+presence.toFixed(1)+"% in 70–500 Hz;"
  : "Vocal band: no reliable 70–500 Hz coverage;")+
  (pitch!==null
   ? " register estimate "+pitch.toFixed(1)+" Hz is candidate."
   : " register estimate: no reliable F0/register candidate is available.");
 const notesLayout=snapshotPage3ChartNotesLayout(legendY,bottom);
 drawPublicText(page,"CHART NOTES",{x:left,y:notesLayout.headingY,size:6.3,font:fonts.bold,color:C.label});
 const noteWidthAtOne=Math.max(
  fonts.regular.widthOfTextAtSize(chartNoteOne,1),
  fonts.regular.widthOfTextAtSize(chartNoteTwo,1)
 );
 const noteSize=Math.min(5.8,barWidth/Math.max(1,noteWidthAtOne));
 drawPublicText(page,chartNoteOne,{x:left,y:notesLayout.firstNoteY,size:noteSize,font:fonts.regular,color:C.muted});
 drawPublicText(page,chartNoteTwo,{x:left,y:notesLayout.secondNoteY,size:noteSize,font:fonts.regular,color:C.muted});
 // Draw a register scale only when a supported estimate exists.
  const registerBarY=notesLayout.registerBarY,registerBarX=left+112,registerBarW=Math.max(80,right-registerBarX-30);
  if(low!==null&&high!==null||pitch!==null){
   drawPublicText(page,stemAssistedConfirmed?"CONFIRMED HUMAN-VOCAL REGISTER":"REGISTER ESTIMATE",{x:left,y:registerBarY+1,size:6.5,font:fonts.bold,color:C.label});
   page.drawRectangle({x:registerBarX,y:registerBarY,width:registerBarW,height:4,color:C.line});
   if(low!==null&&high!==null){
    const rangeStart=registerBarX+Math.max(0,Math.min(1,(low-70)/430))*registerBarW;
    const rangeEnd=registerBarX+Math.max(0,Math.min(1,(high-70)/430))*registerBarW;
    draw3DSolidBar(page,rangeStart,registerBarY,Math.max(2,rangeEnd-rangeStart),4,C.teal);
   }
   if(pitch!==null){
    const markerX=registerBarX+Math.max(0,Math.min(1,(pitch-70)/430))*registerBarW;
    draw3DSolidSphere(page,markerX,registerBarY+2,3.2,C.teal);
   }
   drawPublicText(page,"70 Hz",{x:registerBarX,y:registerBarY-7,size:5.5,font:fonts.regular,color:C.muted});
   const registerMaxLabel="500 Hz",registerMaxWidth=fonts.regular.widthOfTextAtSize(registerMaxLabel,3.5);
   drawPublicText(page,registerMaxLabel,{x:registerBarX+registerBarW-registerMaxWidth,y:registerBarY-7,size:5.5,font:fonts.regular,color:C.muted});
  }else{
   drawPublicText(page,"REGISTER ESTIMATE: no reliable F0/register candidate; confirm vocal register by listening.",{x:left,y:registerBarY+1,size:6.5,font:fonts.bold,color:C.label});
  }
  return height;
}
export function calculatePage3GuideRowHeight(sectionCount:number):number{
 const guideRows=Math.ceil(Math.max(0,sectionCount)/2);
 if(guideRows===0)return 20;
 // Sparse arrangements can use more of the reserved guide lane, while dense
 // arrangements retain the existing 200pt total-height ceiling and row spacing.
 return Math.min(30,200/guideRows);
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
 if(title==="Creative strengths, risks and SWOT")return {bodyFontSize:7,bodyLineHeight:8.2,bodyGap:1.5,chartGap:0};
 if(title==="Comparable recordings and competitive positioning")return {bodyFontSize:5.7,bodyLineHeight:6.5,bodyGap:.8,chartGap:14};
 return {bodyFontSize:6.7,bodyLineHeight:7.9,bodyGap:1.5,chartGap:14};
}
export function reportChartStartTop(pageNumber:number):number{
 return H-(pageNumber===6?398:380);
}
function drawSnapshot(page:PDFPage,data:ReportV2Data,fonts:Fonts,input:AuditReportInput){
 // Page 3 keeps a compact tonal reference while prioritizing vocal and arrangement evidence.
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
  ["Sections",hasMasterAudio?(sections.filter(section=>String(section.status??"").toUpperCase()==="HUMAN_REVIEWED").length?sections.length+" blocks · "+sections.filter(section=>String(section.status??"").toUpperCase()==="HUMAN_REVIEWED").length+" human-reviewed":sections.length+" inferred"):noMasterLabel,"Transition cues",hasMasterAudio?transitions.length+" mapped":noMasterLabel]
 ];
 const panelHeight=SNAPSHOT_OVERVIEW_HEIGHT,panelTop=y-8,bottom=panelTop-panelHeight;
 page.drawRectangle({x:M,y:bottom,width:W-2*M,height:panelHeight,color:C.white,borderColor:C.line,borderWidth:.7});
 drawPublicText(page,"RECORDING OVERVIEW",{x:M+12,y:panelTop-14,size:7,font:fonts.bold,color:C.gold});
 rows.forEach((row,index)=>{
  const yy=panelTop-25-index*12;  drawPublicText(page,row[0],{x:M+12,y:yy,size:6.1,font:fonts.regular,color:C.muted});
  drawWrapped(page,row[1],M+82,yy,142,fonts.bold,5.8,C.ink,6.5);
  drawPublicText(page,row[2],{x:M+260,y:yy,size:6.1,font:fonts.regular,color:C.muted});
  drawWrapped(page,row[3],M+334,yy,155,fonts.bold,5.8,C.ink,6.5);
 });
 const pageData=adaptReportV2(input);
 const tempoSummary=hasMasterAudio?buildCoverTempoLabel(pageData,input):"Not measured";
 const keySummary=hasMasterAudio?buildCoverKeyLabel(input,pageData):"Not measured";
 drawPublicText(page,"Tempo: "+formatTempoDisplayLabel(tempoSummary)+"  |  Key: "+keySummary,{x:M+12,y:bottom+2,size:5.8,font:fonts.regular,color:C.muted});
}
function drawExecutionMilestoneTrack(page:PDFPage,top:number,fonts:Fonts,labels:string[]):void{
 const required=["Days 1–30","Days 31–60","Days 61–90"],x=M+18,width=W-2*M-36,y=top-22,step=width/3;
 const reconciled=reconcileChartSeriesAndLabels({rows:required.map(label=>({label,value:null})),expectedLabels:required,provenance:"PROPOSED · EXECUTION PLAN"});
 draw3DSolidBar(page,x+step*.5,y+6,step*2,2,C.teal);
 reconciled.rows.forEach((row,index)=>{const cx=x+step*(index+.5);draw3DSolidSphere(page,cx,y+7,8,index===0?C.teal:index===1?C.amber:C.violet);drawPublicText(page,row.label,{x:cx-28,y:y-10,size:5.8,font:fonts.bold,color:C.ink});const supplied=labels[index];drawWrapped(page,supplied??"Action detail not supplied.",cx-step*.5+3,y-21,step-6,fonts.regular,4.8,C.muted,5.4);});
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
 names.forEach((name,i)=>{const a=-Math.PI/2+i*2*Math.PI/5;const x=cx+Math.cos(a)*(r+22),y=cy+Math.sin(a)*(r+22);drawPublicText(page,name+" "+axes[name].value,{x:x-28,y,size:7,font:fonts.bold,color:C.ink});});
 const note="Supplied axis scores only. Scale: 0–100; higher values indicate a higher score on that named axis. No reference average or audience-overlap claim is implied.";
 drawWrapped(page,note,330,cy+60,180,fonts.regular,8,C.muted,11);

 let y=cy-155;
 names.forEach(name=>{const item=axes[name];page.drawRectangle({x:M,y:y-15,width:W-2*M,height:38,color:C.white,borderColor:C.line,borderWidth:.6});drawPublicText(page,name,{x:M+12,y:y+8,size:8,font:fonts.bold,color:C.ink});page.drawRectangle({x:M+112,y:y+5,width:150,height:6,color:C.line});draw3DSolidBar(page,M+112,y+5,150*item.value/100,6,item.value<60?C.amber:C.teal);drawPublicText(page,String(item.value),{x:M+270,y:y+5,size:8,font:fonts.bold,color:C.ink});drawWrapped(page,item.note??"Axis note not supplied.",M+310,y+8,190,fonts.regular,7,C.muted,9);y-=45;});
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
 const top=y-48;data.comparables!.forEach((c,i)=>{const yy=top-i*43;drawPublicText(page,c.title,{x:M+14,y:yy,size:8,font:fonts.bold,color:C.ink});drawPublicText(page,String(c.year)+" · "+c.lane,{x:M+170,y:yy,size:7,font:fonts.regular,color:C.muted});drawPublicText(page,c.similarity+"%",{x:W-M-45,y:yy,size:8,font:fonts.bold,color:C.teal});drawWrapped(page,c.basis+" · "+c.source,M+14,yy-12,W-2*M-28,fonts.regular,6.5,C.muted,8);page.drawLine({start:{x:M+12,y:yy-20},end:{x:W-M-12,y:yy-20},color:C.line,thickness:.5});});
}
function drawMoments(page:PDFPage,data:ReportV2Data,fonts:Fonts){
 const moments=data.moments!,top=H-104,left=M+22,right=W-M-22,mid=top-45;
 page.drawRectangle({x:M,y:mid-30,width:W-2*M,height:90,color:C.white,borderColor:C.line,borderWidth:.7});
 page.drawLine({start:{x:left,y:mid},end:{x:right,y:mid},color:C.gold,thickness:1.4});
 const max=Math.max(...moments.map(m=>m.timestampSeconds),1);
 drawPublicText(page,"TRACK POSITION · SECONDS",{x:left,y:top-14,size:6.5,font:fonts.bold,color:C.muted});
 drawPublicText(page,"0s",{x:left,y:mid-42,size:6,font:fonts.regular,color:C.muted});
 drawPublicText(page,max.toFixed(1)+"s",{x:right-24,y:mid-42,size:6,font:fonts.regular,color:C.muted});
 moments.forEach((m,i)=>{const x=left+(m.timestampSeconds/max)*(right-left);const color=m.tag==="Risk"?C.coral:m.tag==="Check"?C.amber:C.teal;draw3DSolidBar(page,x-.9,mid-23,1.8,47,color);draw3DSolidSphere(page,x,mid+26,8,color);drawPublicText(page,String(i+1),{x:x-2.5,y:mid+23,size:6,font:fonts.bold,color:C.white});drawPublicText(page,m.timestampSeconds.toFixed(1)+"s",{x:x-14,y:mid-34-(i%2)*9,size:6,font:fonts.bold,color});});
 draw3DSolidSphere(page,M+17,mid-9,2.5,C.teal);drawPublicText(page,"Strength",{x:M+24,y:mid-12,size:6.5,font:fonts.bold,color:C.teal});
 draw3DSolidSphere(page,M+98,mid-9,2.5,C.amber);drawPublicText(page,"Check",{x:M+105,y:mid-12,size:6.5,font:fonts.bold,color:C.amber});
 draw3DSolidSphere(page,M+164,mid-9,2.5,C.coral);drawPublicText(page,"Risk",{x:M+171,y:mid-12,size:6.5,font:fonts.bold,color:C.coral});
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
 drawPublicText(page,"WORKING NOTES · EDITABLE",{x:notesX,y:notesY+notesHeight+10,size:7,font:fonts.bold,color:C.label});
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
 drawPublicText(page,"A&R OWNER",{x:M,y:100,size:6,font:fonts.bold,color:C.label});
 const followup=form.createTextField("ar_followup_date");
 followup.addToPage(page,{x:M+150,y:78,width:88,height:18,borderWidth:.6,borderColor:C.line,backgroundColor:C.white});
 followup.setFontSize(7);followup.updateAppearances(fonts.regular);
 drawPublicText(page,"FOLLOW-UP DATE",{x:M+150,y:100,size:6,font:fonts.bold,color:C.label});
 const decisions=[
  ["ar_decision_hold","HOLD",M+258],
  ["ar_decision_reaudit","RE-AUDIT",M+340],
  ["ar_decision_proceed","PROCEED",M+432],
 ] as const;
 for(const [name,label,x] of decisions){
  const field=form.createCheckBox(name);
  field.addToPage(page,{x,y:82,width:9,height:9,borderWidth:.8,borderColor:C.gold,backgroundColor:C.white});

  drawPublicText(page,label,{x:x+13,y:83,size:6.1,font:fonts.bold,color:C.ink});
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
 // Embed the owner-supplied Blackbeard brandmark once per document; every page
 // footer reuses this single PDFImage so all audit reports carry the branding.
 const brandmark=await pdf.embedPng(BLACKBEARD_BRANDMARK_PNG);
 const reportSections=buildReportSections(input,data,tier);
 // Resolve explicit contradictions across the entire report before rendering any page.
 // This lets a source-confirmed finding supersede a stale caveat on a different page.
 const reportCopyCandidates=reportSections.flatMap(spec=>[
  ...(spec.lines??[]),...spec.blocks.flatMap(block=>[block.value,block.provenance??""])
 ]);
 const reportCopySet=new Set(sanitizePublicReportLines(reportCopyCandidates));
 const emptyNarrativeFallback=(title:string):string=>{
  if(title==="A&R positioning and artist development")return "No additional artist-development finding is supported by the supplied assessment. Action: complete a focused listening review of the creative direction, performance and recording identity before setting development priorities.";
  if(title==="Production and release recommendations")return "No additional production fault is established by the supplied evidence. Action: complete a human listening and translation review against the approved master before making mix or arrangement changes.";
  if(title==="Comparable recordings and competitive positioning")return "No source-backed comparable recording is available for this section. Action: select verified references after human listening and recording-identity review; do not infer similarity or market fit.";
  return "No additional track-specific finding is established for this section. Action: obtain the relevant source evidence and complete the appropriate human review before making a recommendation.";
 };
 const pages=reportSections.map(spec=>{
  const lines=(spec.lines??[]).map(sanitizePublicReportLine).filter(line=>!!line&&reportCopySet.has(line));
  const blocks=spec.blocks.map(block=>({...block,value:sanitizePublicReportLine(block.value),provenance:sanitizePublicReportLine(block.provenance??"")||(spec.kind==="narrative"?"":"From uploaded recording"),confidence:block.confidence}))
   .filter(block=>reportCopySet.has(block.value)&&(!!block.value.trim()||!!block.arrangementBar?.length));
  // Fixed report tiers have reserved page slots. Optional AI/research copy may
  // be absent after evidence sanitisation; it must not silently remove a page.
  // Narrative pages render blocks (not their auxiliary lines), so retain a
  // meaningful fallback action when the only surviving copy is in lines.
  if(spec.kind==="narrative"&&!blocks.length){
   const lineCopy=lines.filter(line=>line.trim()).join(" ");
   blocks.push({label:"Evidence-led next step",value:lineCopy||emptyNarrativeFallback(spec.title),provenance:"Strategic synthesis — evidence-led next step; not a measured or externally verified finding.",confidence:undefined});
  }
  return {...spec,lines,blocks};
 }),total=pages.length;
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
 const swotCounts=buildSwotSmartSections(input,safeAssessment);
 const consistencyErrors=reconcileChartCrossChecks({
  platformLookupCount:catalogSources.length,platformChartCount:platformCount,
  evidenceClaimCount:evidenceCount,evidenceChartCount:evidencePanel?.rows.reduce((sum,row)=>sum+(typeof row.value==="number"?row.value:0),0)??0,
  strengthCount:swotCounts[0]?.inferenceCount,strengthChartCount:typeof strengthPanel?.rows[0]?.value==="number"?strengthPanel.rows[0].value:undefined,
  riskCount:swotCounts[1]?.inferenceCount,riskChartCount:typeof strengthPanel?.rows[1]?.value==="number"?strengthPanel.rows[1].value:undefined,
  executionLabels:executionPanel?.rows.map(row=>row.label)
 });
 if(consistencyErrors.length)throw new Error("Chart data reconciliation failed: "+consistencyErrors.join(" "));

 if((tier==="sample"&&pages.length!==6)||(tier==="full"&&pages.length!==11))throw new Error("Report section configuration does not match the approved "+tier+" page allocation.");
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
    drawPublicText(page,"ENERGY SPECTRUM · SOURCE VALUES",{x:M+12,y:top-17,size:7,font:fonts.bold,color:C.gold});
    const series=reconcileChartSeriesAndLabels({rows:data.energySeries.map(point=>({label:point.timeSeconds.toFixed(1)+" s",value:point.value})),endpointAvailable:true,metricAvailable:true,derivedInProcess:true,provenance:"SIGNAL-DERIVED · TIMESTAMPED UPLOADED-MASTER SERIES"});
    let min=Infinity,max=-Infinity;for(const row of series.rows){if(typeof row.value!=="number")continue;if(row.value<min)min=row.value;if(row.value>max)max=row.value;}if(!Number.isFinite(min)||!Number.isFinite(max)){min=0;max=0;}const span=max-min||1;
    const t0=data.energySeries[0].timeSeconds,t1=data.energySeries[data.energySeries.length-1].timeSeconds,dt=t1-t0||1;
    for(let i=0;i<series.rows.length;i++){
     const value=typeof series.rows[i]!.value==="number"?Number(series.rows[i]!.value):null;
     if(value===null)continue;
     const point=data.energySeries[i]!,barX=left+(point.timeSeconds-t0)/dt*(right-left);
     draw3DSolidBar(page,barX-2,bottom,4,Math.max(2,(value-min)/span*(top-48-bottom)),C.teal);
    }
    drawPublicText(page,"Elapsed "+t0.toFixed(1)+"–"+t1.toFixed(1)+" s",{x:left,y:bottom-15,size:6,font:fonts.regular,color:C.muted});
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
     drawPublicText(page,"MASTER METRIC PROFILE · NO TIMESTAMPED SERIES",{x:M+12,y:boxTop-17,size:7,font:fonts.bold,color:C.gold});
     drawPublicText(page,"MEASURED VALUES · COARSE OVERVIEW · NOT A TIME SERIES",{x:M+12,y:boxTop-30,size:5.5,font:fonts.italic,color:C.muted});
     rows.forEach((row,index)=>{
      const meta=candidates.find(item=>item[0]+" "+item[2]===row.label)!;
      const value=Number(row.value),ratio=Math.max(0,Math.min(1,(value-meta[3])/(meta[4]-meta[3]))),yy=boxTop-62-index*34;
      drawPublicText(page,normalizePdfText(row.label),{x:M+14,y:yy+8,size:6.5,font:fonts.bold,color:C.ink});
      page.drawRectangle({x:M+155,y:yy,width:280,height:7,color:C.line});
      draw3DSolidBar(page,M+155,yy,280*ratio,7,index%2?C.violet:C.teal);
      drawPublicText(page,value.toFixed(1)+" "+meta[2],{x:M+445,y:yy-1,size:6.5,font:fonts.bold,color:C.ink});
     });
     drawPublicText(page,readerFacingCopy(reconciled.provenance),{x:M+14,y:boxBottom+12,size:5.5,font:fonts.bold,color:C.muted});
     drawPublicText(page,"Dedicated timestamped energy endpoint absent — no temporal shape is inferred.",{x:M+14,y:boxBottom+3,size:5.2,font:fonts.regular,color:C.muted});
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
   drawPublicText(page,tier==="sample"?"TRACK AUDIT":"EXECUTIVE A&R ASSESSMENT",{x:M,y:H-112,size:8,font:fonts.bold,color:C.gold});
   drawWrapped(page,str(e.artist,"Artist not supplied"),M,H-155,W-2*M,fonts.bold,22,C.ink,27);   drawWrapped(page,str(e.title,"Track not supplied"),M,H-186,W-2*M,fonts.regular,14,C.muted,18);
   const releaseDateStatus=buildReleaseDateStatus(input);
   const releaseDateLabel=releaseDateStatus.verdict==="DETERMINED"?dateText(releaseDateStatus.date):"Release date pending";
   drawPublicText(page,"Audit Date: "+dateText(input.generatedAt)+" · Release Date: "+releaseDateLabel,{x:M,y:H-210,size:7,font:fonts.regular,color:C.muted});
   const chipY=H-260,chipGap=8,chipWidth=(W-2*M-chipGap*3)/4;
   const chipColors=[C.teal,C.amber,C.coral,C.gold] as const;
   data.decisionDimensions.forEach((dimension,index)=>{
    scoreChip(page,M+index*(chipWidth+chipGap),chipY,chipWidth,dimension.name,dimension.status,chipColors[index]??C.gold,fonts);
   });
   if(data.headlineScore!==null){
    const ringX=M+65,ringY=H-355;
    draw3DSolidSphere(page,ringX,ringY,43,C.paper);
    page.drawCircle({x:ringX,y:ringY,size:43,color:C.white,borderColor:C.teal,borderWidth:7});
    drawPublicText(page,String(data.headlineScore),{x:ringX-18,y:ringY-7,size:19,font:fonts.bold,color:C.ink});
    drawPublicText(page,"SCORE",{x:ringX-13,y:ringY-21,size:6,font:fonts.bold,color:C.teal});
    drawPublicText(page,"SCORE DRIVERS",{x:M+145,y:H-315,size:7,font:fonts.bold,color:C.muted});
    const drivers=data.scoreDrivers??[];
    drivers.forEach((d,i)=>{const yy=H-340-i*23;drawPublicText(page,d.label,{x:M+145,y:yy,size:7,font:fonts.bold,color:C.ink});page.drawRectangle({x:M+245,y:yy-2,width:205,height:7,color:C.line});draw3DSolidBar(page,M+245,yy-2,205*d.score/100,7,d.score<60?C.amber:C.teal);drawPublicText(page,String(d.score),{x:M+460,y:yy-2,size:7,font:fonts.bold,color:C.ink});});
    const weights=drivers.length&&drivers.every(d=>d.weight!==null)?drivers.map(d=>d.label+" "+Math.round((d.weight??0)*100)+"%").join(", "):"Weighting not supplied.";
    drawPublicText(page,"Weighting: "+weights,{x:M+145,y:H-340-drivers.length*23-6,size:6.5,font:fonts.italic,color:C.muted});
   }
   const metricTop=H-(data.headlineScore!==null?420:320),width=(W-2*M-16)/3;
   const metricHeight=Math.max(...spec.blocks.map((block,i)=>drawMetricCard(page,M+i*(width+8),metricTop,width,block,fonts)));
   const coverSummary=buildExecutiveCoverBrief(input,data);
    const next=buildNextActionLine(input);
    const coverNext=completeCardCopy(next.replace(/^Recommended next step:\s*/,""),160);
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
   drawPublicText(page,"IN THIS REPORT",{x:M,y:tocTop+14,size:7.4,font:fonts.bold,color:C.gold});
   toc.forEach((p,i)=>{
    const col=i<rowsPerColumn?0:1,row=i<rowsPerColumn?i:i-rowsPerColumn;
    const x=M+col*250,y=tocTop-row*tocRowGap;
    drawPublicText(page,String(i+2).padStart(2,"0"),{x,y,size:6.8,font:fonts.bold,color:C.gold});
    drawWrapped(page,p.title,x+28,y,205,fonts.regular,6.6,C.ink,7.4);
   });
  }else if(spec.kind==="predictive-outlook"){
   const top=H-92;
   const gap=12;
   const page4Blocks=ensurePredictiveOutlookBlocks(spec.blocks,input);
   const regional=page4Blocks.find(block=>block.label==="REGIONAL MARKET MAP")!;
   const recommendations=page4Blocks.find(block=>block.label==="A&R RECOMMENDATIONS")!;
   const visuals=(regional as Block & {marketVisuals?:RegionalMarketVisual[]}).marketVisuals??[];
   // The regional map and recommendations share a fixed page. Give the
   // recommendations more vertical room when source-rich copy is present;
   // the map remains visible and scales within its reserved panel.
   const recommendationLength=recommendations.value.length;
   const mapHeight=recommendationLength>3600?190:recommendationLength>2400?210:PAGE4_REGIONAL_MAP_HEIGHT;
   drawRegionalMarketPanel(pdf,page,visuals,regional.value,M,top,W-2*M,mapHeight,fonts);
   const recommendationTop=top-mapHeight-gap;
   const recommendationHeight=recommendationTop-76;
   drawAandRRecommendationsPanel(page,recommendations,M,recommendationTop,W-2*M,recommendationHeight,fonts);
   chartCursor=74;
  }else if(spec.kind==="arrangement-comparison"){
   const top=H-92;
   const graphHeight=drawProposedArrangementBar(page,top,fonts,input);
   if(top-graphHeight<76)throw new Error("The original-master versus proposed-arrangement graph exceeds the safe Page 8 layout.");
   chartCursor=74;
  }else if(spec.kind==="narrative"){
   let y=H-92;
   const compactNarrative=spec.title==="Commercial opportunity and campaign strategy";
   const compactProduction=spec.title==="Production and technical recommendations";
   const compactComparables=spec.title==="Comparable recordings and competitive positioning";
   const compactPage=compactNarrative||compactProduction||compactComparables;
   const narrativeBlocks=compactNarrative
    ?spec.blocks.map(b=>({...b,value:completeCardCopy(b.value,200)}))
    :compactProduction
     ?spec.blocks.map(b=>({...b,value:boundedCardCopy(b.value,b.label==="Vocal evidence limits"?320:b.label==="Arrangement and vocal provenance"?260:b.label==="Production and arrangement guidance"?260:200)}))
     :spec.blocks;
   for(const b of narrativeBlocks){
    const h=card(page,M,y,W-2*M,b.label,[b.value],fonts,{
     accent:C.gold,provenance:b.provenance,compact:compactPage,
     bodyFontSize:compactComparables?5.7:compactProduction?6.0:undefined,
     bodyLineHeight:compactComparables?6.5:compactProduction?7.0:undefined,
     bodyGap:compactComparables?0.8:compactProduction?1.0:undefined
    });
    y-=h+(compactNarrative||compactComparables?3:6);
    if(b.arrangementBar?.length){
     const barHeight=drawProposedArrangementBar(page,y,fonts,input);
     y-=barHeight+5;
    }
   }
   if(spec.title==="Comparable recordings and competitive positioning"&&data.sonicAxes){
    const axesHeight=drawCompactSonicAxes(page,data,fonts,y);
    y-=axesHeight+5;
   }
   if(y<76)throw new Error("Report v2 narrative page content exceeds safe footer clearance: "+spec.title);
   chartCursor=y-14;
  }else if(spec.kind==="axes"||spec.kind==="comparables"||spec.kind==="moments"){
   let y=H-92;for(const b of spec.blocks){const h=card(page,M,y,W-2*M,b.label,[b.value],fonts,{accent:spec.kind==="moments"?(b.label.includes("Risk")?C.coral:C.teal):C.gold,provenance:b.provenance});y-=h+8;}
  }else if(spec.title==="Creative strengths, risks and SWOT"){
   const sections=spec.blocks.slice(0,4),width=(W-2*M-12)/2;
   if(sections.length!==4)throw new Error("The reviewer-facing SWOT page requires four distinct categories.");
   const bodies=sections.map(block=>block.value.split(/\s*\|\|\|\s*/g).filter(Boolean));
   const actionBody=(spec.lines??[]).filter(Boolean);
   // Preserve every evidence-backed finding while adapting typography to the
   // actual content. The count graph is intentionally omitted: it adds no
   // decision value and previously crowded the written SWOT findings.
   let compactOptions={compact:true,bodyFontSize:7.1,bodyLineHeight:8.8,bodyGap:1.4};
   let actionOptions={compact:true,bodyFontSize:6.2,bodyLineHeight:7.4,bodyGap:1.2};
   let layout:ReturnType<typeof calculateSwotPageLayout>|null=null;
   for(const bodyFontSize of [7.1,6.8,6.5,6.2]){
    const candidateOptions={compact:true,bodyFontSize,bodyLineHeight:Number((bodyFontSize*1.24).toFixed(2)),bodyGap:1.2};
    const candidateActionOptions={compact:true,bodyFontSize:Math.max(5.6,bodyFontSize-.7),bodyLineHeight:Number((Math.max(5.6,bodyFontSize-.7)*1.2).toFixed(2)),bodyGap:1.1};
    const heights=sections.map((block,index)=>cardHeightFor(width,bodies[index]!,fonts,candidateOptions));
    const actionHeight=cardHeightFor(W-2*M,actionBody,fonts,candidateActionOptions);
    const candidateLayout=calculateSwotPageLayout(heights as [number,number,number,number],actionHeight);
    if(candidateLayout.fits){compactOptions=candidateOptions;actionOptions=candidateActionOptions;layout=candidateLayout;break;}
   }
   if(!layout)throw new Error("The complete SWOT findings and next actions cannot fit safely on the A&R page.");
   const accents=[C.teal,C.coral,C.gold,C.violet];
   sections.forEach((block,index)=>{
    const rect=layout.cards[index]!;
    card(page,rect.x,rect.y+rect.height,rect.width,block.label,bodies[index]!,fonts,{...compactOptions,accent:accents[index]});
   });
   card(page,layout.actions.x,layout.actions.y+layout.actions.height,layout.actions.width,"NEXT ACTIONS",actionBody,fonts,{...actionOptions,accent:C.gold});
   chartCursor=74;
  }else{
   let y=H-92;
   if(spec.blocks.length){for(const b of spec.blocks){const h=card(page,M,y,W-2*M,b.label,[b.value],fonts,{accent:C.gold,provenance:b.provenance});y-=h+8;}}
   if(spec.lines?.length){
    const body=spec.lines.filter(Boolean),narrativeLayout=reportNarrativeLayout(spec.title),isDenseStrengthsPage=spec.title==="Creative strengths, risks and SWOT";
    const h=card(page,M,y,W-2*M,spec.title,body,fonts,{accent:C.gold,compact:isDenseStrengthsPage,bodyFontSize:isDenseStrengthsPage?narrativeLayout.bodyFontSize:undefined,bodyLineHeight:isDenseStrengthsPage?narrativeLayout.bodyLineHeight:undefined,bodyGap:isDenseStrengthsPage?narrativeLayout.bodyGap:undefined});
    if(h>y-95)throw new Error("Report v2 page content exceeds available A4 space: "+spec.title);
    chartCursor=y-h-narrativeLayout.chartGap;
   }
  }
  const legacyChartSection: Record<string,string> = {
   "Recording identity and release details":"Recording identity and release details",
   "Identity and source reconciliation":"Recording identity and source details",
   "A&R positioning":"Creative identity and A&R positioning",
   "Release recommendation and evidence summary":"Release recommendation",
   "Production and technical recommendations":"Production and arrangement guidance",
   "30 / 60 / 90-day execution plan":"30 / 60 / 90-day execution plan",
   "Commercial opportunity and campaign strategy":"Promotion and campaign strategy"
  };
  const chartSection=legacyChartSection[spec.title];
  // Page 11 already carries the complete phase-by-phase execution plan in text.
  // Its duplicate evidence chart cannot fit without crowding the final page, so
  // retain its data reconciliation above but omit that redundant visual panel.
  if(chartSection&&spec.title!=="30 / 60 / 90-day execution plan"){   // Anchor evidence panels to the actual end of the page's content card.
   // The fit guard below still fails closed when the complete chart cannot fit.
   const originalPositioning=rec(rec(source.assessment).aAndRPositioning);
   const chartAssessment={...safeAssessment,aAndRPositioning:{...rec(safeAssessment.aAndRPositioning),...originalPositioning}};
   const chartInput={...input,assessment:chartAssessment as AuditReportInput["assessment"]};
   const sectionPanels=chartsForSection(chartInput,chartSection,chartAssessment as AuditReportInput["assessment"]);
   for(const panel of sectionPanels){
    const evidenceErrors=chartEvidenceIntegrityErrors(panel);
    if(evidenceErrors.length)throw new Error("Report chart evidence integrity failed for "+panel.title+": "+evidenceErrors.join("; "));
    const panelHeight=chartPanelHeight(panel.kind,panel.rows,W-2*M),panelTop=chartCursor;
    if(panelTop-panelHeight<76)throw new Error("Evidence charts cannot fit safely on "+spec.title);
    drawChartPanel(page,{...panel,fixture:rec(input.evidence).fixture===true,y:panelTop,width:W-2*M},fonts.regular,fonts.bold);
    chartCursor=panelTop-panelHeight-12;
   }
  }
  drawFooter(page,brandmark,"Reson8 A&R Audit",input.auditId,index+1,total,fonts);
  // Yield between pages so the job timeout and lease heartbeat can run. Chart
  // input is bounded before drawing, keeping each synchronous page slice finite.
  await yieldRenderTurn(signal);
 }
 assertRenderActive(signal);
 return pdf.save();
}