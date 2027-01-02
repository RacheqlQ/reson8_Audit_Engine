import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { PDFDocument } from "@cantoo/pdf-lib";
import { generateAuditReportV2, getReportableArrangementSequence, normalizeArrangementSections, normalizeTransitions, normalizeVocalPhrases, normalizeVocalIntervals, buildPage8EnergyContourModel, projectEnergySurface, buildPage3ArrangementEvidence, mergedVocalArrangementSource } from "../dist/reports/v2/render.js";
import { philloAuditInput } from "./fixtures/phillo-audit-input.mjs";
import { humanNaturePage8ContractInput, humanNaturePage8ExpectedSections } from "./fixtures/human-nature-page8-contract.mjs";
import { fullAudioFixture, metadataOnlyFixture } from "./fixtures/sample-report-input.mjs";

function assertNoTextOverlaps(pdfPath,pageNumber){
 const html=execFileSync("pdftotext",["-f",String(pageNumber),"-l",String(pageNumber),"-bbox",pdfPath,"-"],{encoding:"utf8"});
 const words=[...html.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)]
  .map(match=>({x1:Number(match[1]),y1:Number(match[2]),x2:Number(match[3]),y2:Number(match[4]),text:match[5]}));
 for(let i=0;i<words.length;i++)for(let j=i+1;j<words.length;j++){
  const a=words[i],b=words[j];
  if(Math.abs((a.y1+a.y2)/2-(b.y1+b.y2)/2)>3.5)continue;
  if(Math.min(a.x2,b.x2)-Math.max(a.x1,b.x1)>.5)throw new Error("Page "+pageNumber+" overlapping text boxes: "+a.text+" / "+b.text);
 }
}
function assertTextWithinPage(pdfPath,pageNumber){
 const html=execFileSync("pdftotext",["-f",String(pageNumber),"-l",String(pageNumber),"-bbox",pdfPath,"-"],{encoding:"utf8"});
 const page=html.match(/<page width="([\d.]+)"/);
 if(!page)throw new Error("Page "+pageNumber+" did not expose PDF page bounds.");
 const pageWidth=Number(page[1]);
 const words=[...html.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)];
 for(const match of words){
  const x1=Number(match[1]),x2=Number(match[3]);
  if(x1<0||x2>pageWidth-2)throw new Error("Page "+pageNumber+" text exceeds the page bounds: "+match[5]+" ("+x2.toFixed(1)+" / "+pageWidth.toFixed(1)+").");
 }
}
const out=new URL("../artifacts/",import.meta.url);
await mkdir(out,{recursive:true});
function attachFixtureEvidence(input){
 const vocal={
  ...structuredClone(input.sonicDna?.vocalArrangementAnalysis??{}),
  ...structuredClone(input.vocalAndSectionPageData??{})
 };
 const cues={stem:0,f0:.82,formant:.79,syllabic:.68,consonant:.3,stereo:.7,instrumentCounterEvidence:.12};
 vocal.analysisMode="MIXED_MASTER_ONLY";vocal.vocalConfidenceStatus="PROVISIONAL";
 vocal.frameCueContributions=vocal.frameCueContributions?.length?vocal.frameCueContributions:[{startSeconds:0,endSeconds:.5,verdict:"vocal_like",activeFamilies:["f0","formant"],cues}];
 vocal.vocalActivityIntervals=(vocal.vocalActivityIntervals??[]).map((item,index)=>({...item,cueContributions:item.cueContributions??cues,ruleFired:item.ruleFired??"FIXTURE_VOCAL_CUE_EVIDENCE_"+(index+1)}));
 vocal.inferredSections=(vocal.inferredSections??[]).map((item,index)=>({...item,ruleFired:item.ruleFired??"FIXTURE_SECTION_EVIDENCE_"+(index+1),confidence:item.confidence??.6,status:item.status??"PROVISIONAL",reason:item.reason??"Synthetic fixture evidence only."}));
 const transitions=vocal.detectedTransitions??vocal.transitions??[];
 vocal.detectedTransitions=transitions.map((item,index)=>({...item,ruleFired:item.ruleFired??"FIXTURE_TRANSITION_EVIDENCE_"+(index+1),evidenceRef:item.evidenceRef??"fixture:transition:"+(index+1),confidence:item.confidence??.6,status:"PROVISIONAL"}));
 vocal.transitions=vocal.detectedTransitions;
 input.vocalAndSectionPageData=vocal;
 input.sonicDna={...input.sonicDna,vocalArrangementAnalysis:vocal};
 return input;
}
const phillo=attachFixtureEvidence(structuredClone(philloAuditInput));
phillo.evidence={
 ...phillo.evidence,
 playlistDiscovery:{
  status:"unavailable",candidates:[],
  outcomes:[
   {provider:"apple_music",status:"limited_access",reason:"Apple Music connection is active; deeper catalogue metadata is unavailable without the required subscription."},
   {provider:"spotify",status:"not_configured",reason:"Spotify was not connected for this audit; no lookup was attempted."}
  ]
 }
};
if(phillo.vocalAndSectionPageData.energyOverTimeMethod!=="SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS"||phillo.vocalAndSectionPageData.energyOverTime?.length!==379)throw new Error("Phillo fixture did not preserve the stored 379-point master-energy series.");
const humanNature=structuredClone(humanNaturePage8ContractInput);
humanNature.evidence={
 ...humanNature.evidence,
 providerOutcomes:[
  {provider:"musicbrainz",status:"unavailable",reason:"MusicBrainz ISRC lookup failed with HTTP 503"},
 ],
 playlistDiscovery:{
  status:"unavailable",candidates:[],
  outcomes:[
   {provider:"apple_music",status:"limited_access",reason:"Apple Music connection is active; deeper catalogue metadata is unavailable without the required subscription."},
    {provider:"spotify",status:"not_configured",reason:"Spotify was not connected for this audit; no lookup was attempted."}
  ]
 },
 externalResearch:{items:[],limitations:["Last.fm track context unavailable: HTTP 403"]}
};
const complete=structuredClone(fullAudioFixture);
complete.auditId="fixture-v2-complete-synthetic-only";
complete.evidence={...complete.evidence,fixture:true,isrc:null,upc:null,externalIds:{},verifiedComparables:[]};
complete.sonicDna={...complete.sonicDna,tempoConfidence:0.92,keyConfidence:0.88,keySegmentAgreement:0.9,energyConfidence:0.85,energyMethod:"fixture-only synthetic energy measure",structure:[{label:"Intro",startSeconds:0,endSeconds:12},{label:"Verse",startSeconds:12,endSeconds:42}],energyOverTime:[{timeSeconds:0,value:20},{timeSeconds:12,value:35},{timeSeconds:42,value:68}],sonicDnaAxes:Object.fromEntries(["Rhythm","Harmony","Texture","Vocal","Space"].map(name=>[name,{score:70,note:"Synthetic test-only axis value"}])),flaggedMoments:[{timestampSeconds:42,title:"Hook entry",note:"Synthetic test-only listening flag",tag:"Strength"}]};
const minimal=structuredClone(metadataOnlyFixture);
minimal.auditId="fixture-v2-minimal-audio-only";
minimal.evidence={fixture:true,auditType:"AUDIO-ONLY TEST FIXTURE",artist:null,title:null,album:null,isrc:null,upc:null,label:null,metadataSourcesChecked:[]};
minimal.sonicDna={provenance:"fixture-only uploaded audio",bpm:null,key:null,mode:null,tempoConfidence:0,keyConfidence:0};
for(const [name,input,expected] of [
 ["v2-phillo-stunixx-reference",phillo,6],
 ["v2-human-nature-reference",humanNature,6],
 ["v2-complete-synthetic-fixture",complete,6],
 ["v2-minimal-audio-only",minimal,6],
]){
 const bytes=await generateAuditReportV2({...input,generatedAt:"2026-11-29T00:00:00.000Z"});

 const pdf=await PDFDocument.load(bytes);
 if(pdf.getPageCount()!==expected)throw new Error(name+" expected "+expected+" pages; got "+pdf.getPageCount());
 const file=new URL(name+".pdf",out);
 await writeFile(file,bytes);
 const extracted=execFileSync("pdftotext",["-layout",file.pathname,"-"],{encoding:"utf8"});
 const extractedPages=extracted.split("\f").filter(page=>page.trim().length>0);
  if(/^\s*(?:EVIDENCE AND LIMITATIONS|INSUFFICIENT EVIDENCE|NOT ESTABLISHED)\s*$/im.test(extracted))throw new Error(name+" contains a forbidden dead-end verdict or limitations section");
 if(pdf.getForm().getFields().some(field=>field.getName().startsWith("ar_")))throw new Error(name+" unexpectedly contains A&R Notes form fields");
 process.stdout.write(name+": "+pdf.getPageCount()+" pages; page-count and verdict checks passed.\n");
}


// Validate generated PDFs against the current executive A&R page architecture.
const expectedSampleHeadings = [
 "Recording identity and release details",
 "Sonic identity and track snapshot",
 "A&R positioning and regional market",
 "A&R positioning and artist development",
 "Production and release recommendations",
];
const expectedFullHeadings = [
 "Recording identity and release details",
 "Sonic identity and track snapshot",
 "A&R positioning and regional market",
 "Creative strengths, risks and SWOT",
 "Production and technical recommendations",
 "Comparable recordings and competitive positioning",
 "Original master and proposed arrangement comparison",
 "Commercial opportunity and campaign strategy",
 "Release recommendation and evidence summary",
 "30 / 60 / 90-day execution plan",
];
const forbiddenReportText = /NOT GENERATED|Predictive A&R|Regional Micro-Trend Outlook|MUSIC PLATFORM COVERAGE|Spotify was not connected|Apple Music: limited metadata access|MusicBrainz lookup was attempted|HTTP 503|HTTP 403|developer token is not configured/i;
function readPdfPages(file) {
 const text = execFileSync("pdftotext", ["-layout", file.pathname, "-"], {encoding:"utf8"});
 return {text, pages:text.split("\f").filter(page=>page.trim().length>0)};
}
function assertPageHeadings(pages, headings, label) {
 if (pages.length !== headings.length + 1) {
  throw new Error(label+" page allocation mismatch: "+pages.length);
 }
 for (let index=0; index<headings.length; index++) {
  if (!pages[index+1]?.toLowerCase().includes(headings[index].toLowerCase())) {
   throw new Error(label+" page "+(index+2)+" is missing current section heading: "+headings[index]);
  }
 }
}
function assertNoDeadEnds(text, label) {
 if (forbiddenReportText.test(text)) throw new Error(label+" contains retired report language, provider diagnostics or placeholder content.");
 if (/\b(?:Supabase|Groq|Gemini|FFmpeg|audiobox|Fastify|PostgreSQL|Redis|Vitest|TypeScript|Node\.js|npm|node_modules|DATABASE_URL|SUPABASE_SERVICE_ROLE_KEY|GROQ_API_KEY|GEMINI_API_KEY|service_role|localhost|audit-engine-\d|audiobox-\d|gemini-\d|openai\/gpt-|\.supabase\.co|\.onrender\.com|\.render\.com)\b/i.test(text)) {
  throw new Error(label+" exposed internal implementation details.");
 }
}
function assertCoverBrief(page,label) {
 const normalizedPage=page.replace(/\s+/g," ");
 const expectedTitle=label.toLowerCase().includes("full")?"full a&r report":"executive a&r assessment";
 if(!normalizedPage.toLowerCase().includes(expectedTitle))throw new Error(label+" cover title does not match the expected "+expectedTitle+".");
 const required=["Executive verdict: PROPOSED","Primary creative opportunity:","Strongest evidence-backed strength:","Priority creative or delivery risk:","Release readiness:","Assessment status:","Evidence:","Executive summary and recommended next step"];
 for(const phrase of required){
  if(!normalizedPage.toLowerCase().includes(phrase.toLowerCase()))throw new Error(label+" cover is missing executive decision content: "+phrase);
 }
 if(!/no audience or commercial outcomes inferred/i.test(normalizedPage)){
  throw new Error(label+" cover is missing its market non-inference qualification.");
 }
 if(label.includes("v2-phillo")&&!page.replace(/\s+/g," ").toLowerCase().includes("not established; complete a human listening review")){
  throw new Error(label+" cover silently omitted the evidence gap for creative strengths.");
 }
}
for (const name of ["v2-phillo-stunixx-reference","v2-human-nature-reference"]) {
 const file=new URL(name+".pdf",out);
 const {text,pages}=readPdfPages(file);
 if (pages.length!==6) throw new Error(name+" must remain exactly six pages.");
 assertNoDeadEnds(text,name);
 assertCoverBrief(pages[0]??"",name+" Sample");
 assertPageHeadings(pages,expectedSampleHeadings,name+" Sample");
 if(!pages[3]?.includes("GLOBAL CULTURAL & REGIONAL ATLAS"))throw new Error(name+" Sample page 4 is missing the rendered regional map panel.");
  if(!pages[3]?.includes("North America")||!pages[3]?.includes("United Kingdom"))throw new Error(name+" Sample"+" page 4 must expose North American and UK research coverage.");
}
const philloFullBytes=await generateAuditReportV2({...phillo,generatedAt:"2026-11-29T00:00:00.000Z"},"full");
const philloFullPdf=await PDFDocument.load(philloFullBytes);
if(philloFullPdf.getPageCount()!==11)throw new Error("Phillo Full report must remain exactly eleven pages.");
const philloFullFile=new URL("v2-phillo-stunixx-full.pdf",out);
await writeFile(philloFullFile,philloFullBytes);
const humanNatureFullBytes=await generateAuditReportV2({...humanNature,generatedAt:humanNature.generatedAt},"full");
const humanNatureFullPdf=await PDFDocument.load(humanNatureFullBytes);
if(humanNatureFullPdf.getPageCount()!==11)throw new Error("Human Nature Full report must remain exactly eleven pages.");
const humanNatureFullFile=new URL("v2-human-nature-full.pdf",out);
await writeFile(humanNatureFullFile,humanNatureFullBytes);
const completeFullBytes=await generateAuditReportV2({...complete,generatedAt:"2026-11-29T00:00:00.000Z"},"full");
const completeFullPdf=await PDFDocument.load(completeFullBytes);
if(completeFullPdf.getPageCount()!==11)throw new Error("Complete synthetic Full report must remain exactly eleven pages.");
const completeFullFile=new URL("v2-complete-synthetic-full.pdf",out);
await writeFile(completeFullFile,completeFullBytes);
for (const [label,file] of [["Phillo Full",philloFullFile],["Human Nature Full",humanNatureFullFile],["Complete synthetic Full",completeFullFile]]) {
 const {text,pages}=readPdfPages(file);
 if(pages.length!==11)throw new Error(label+" extracted page count does not match its PDF.");
 assertNoDeadEnds(text,label);
 assertCoverBrief(pages[0]??"",label);
 assertPageHeadings(pages,expectedFullHeadings,label);
 if(!pages[3]?.includes("GLOBAL CULTURAL & REGIONAL ATLAS"))throw new Error(label+" page 4 is missing the rendered regional map panel.");
  if(label!=="Complete synthetic Full"&&(!pages[3]?.includes("North America")||!pages[3]?.includes("United Kingdom")))throw new Error(label+" page 4 must expose North American and UK research coverage.");
 const swotPage=pages[4]??"";
 if(swotPage.includes("EVIDENCE GAPS TO INVESTIGATE")||!["STRENGTHS","WEAKNESSES","OPPORTUNITIES","THREATS"].every(section=>swotPage.includes(section))){
  throw new Error(label+" page 5 must render four distinct SWOT quadrants, not a single generic evidence-gap paragraph.");
 }
 const pageEight=pages[7]??"";
 const hasMeasuredComparison=pageEight.includes("ARRANGEMENT ENERGY PROPOSAL")
  && pageEight.includes("ORIGINAL MASTER") && pageEight.includes("PROPOSED ARRANGEMENT");
 const hasEvidenceBasedAbstention=pageEight.toLowerCase().includes("proposed contour is unavailable")
  || (pageEight.includes("ENERGY CONTOUR") && pageEight.includes("NOT PLOTTED")
   && pageEight.includes("No timestamped whole-master energy series is available"));
 if(!pageEight.includes("ORIGINAL MASTER AND PROPOSED ARRANGEMENT COMPARISON")
  || (!hasMeasuredComparison && !hasEvidenceBasedAbstention)){
  throw new Error(label+" page 8 must show the measured original/proposed comparison or explicitly abstain when timestamped master measurements are unavailable.");
 }
 for(let page=1;page<=11;page++){
  assertTextWithinPage(file.pathname,page);
  assertNoTextOverlaps(file.pathname,page);
 }
}
const philloText=readPdfPages(philloFullFile).text;
if(!philloText.includes("Final Chorus")||!philloText.includes("Outro")||/Final Chorus\s*(?:→|->|to)\s*Verse 3/i.test(philloText)) {
 throw new Error("Phillo Full report lost its human-reviewed Final Chorus-to-Outro ending or introduced an unsupported transition.");
}
if (/upcoming\s+(?:August\s+24,?\s+2025|2025-08-24)\s+release/i.test(philloText) || /upcoming release.{0,80}2025-08-24/i.test(philloText)) {
 throw new Error("Phillo Full report still describes its independently verified 2025 release as upcoming.");
}
if (/pre-release campaign.{0,120}August\s+24,?\s+2025/i.test(philloText)) {
 throw new Error("Phillo Full report contains stale pre-release campaign instructions for an already released recording.");
}
const humanNatureText=readPdfPages(humanNatureFullFile).text;
if(!/D major.{0,30}human-reviewed/i.test(humanNatureText)||/E minor.{0,30}CONFIRMED/i.test(humanNatureText)) {
 throw new Error("Human Nature Full report must preserve its reviewed D major result and must not promote the competing E minor estimate.");
}
if(/Vocal-range activity detected.{0,80}human vocals detected.{0,30}review confirmed/i.test(humanNatureText)) {
 throw new Error("Human Nature Full report promoted mixed-master vocal activity to confirmed human vocals.");
}
const completeText=readPdfPages(completeFullFile).text;
if(!/96 BPM/i.test(completeText)||!/A minor/i.test(completeText)) {
 throw new Error("Complete synthetic report lost its source-confirmed tempo/key evidence.");
}
const renderedDir=new URL("../artifacts/rendered-pages/",import.meta.url);
await mkdir(renderedDir,{recursive:true});
for(let pageNumber=1;pageNumber<=11;pageNumber++){
 execFileSync("pdftoppm",["-f",String(pageNumber),"-l",String(pageNumber),"-png","-r","130","-singlefile",humanNatureFullFile.pathname,new URL("page-"+pageNumber,renderedDir).pathname]);
}
process.stdout.write("Executive A&R PDF acceptance: Sample 6 pages; Full 11 pages; all required section headings, evidence boundaries, key/tempo consistency, reviewed arrangement ending, text bounds and overlap checks passed. Human Nature pages rasterised at 130 dpi.\n");
