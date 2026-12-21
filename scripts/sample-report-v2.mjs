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
const page8Model=buildPage8EnergyContourModel(humanNature);
const page8Mesh=projectEnergySurface(page8Model.original.points,{
 originX:100,originY:200,scaleX:420,scaleY:128,depthX:-68,depthY:40,samples:200,depthRows:8,ribbonDepth:.4
});
const variance=values=>{const mean=values.reduce((sum,value)=>sum+value,0)/Math.max(1,values.length);return values.reduce((sum,value)=>sum+(value-mean)**2,0)/Math.max(1,values.length);};
const measuredEnergy=page8Model.original.points.map(point=>point.energy);
const proposedEnergy=page8Model.suggested.points.map(point=>point.energy);
const ridge=page8Mesh.rows[Math.floor(page8Mesh.rows.length/2)]??[];
const geometryVertices=page8Mesh.rows.flat();
const finalChorus=humanNaturePage8ExpectedSections.find(section=>section.label==="Final Chorus");
const measuredPeak=page8Model.original.points.reduce((best,point)=>point.energy>best.energy?point:best,page8Model.original.points[0]);
const proposedPeak=page8Model.suggested.points.reduce((best,point)=>point.energy>best.energy?point:best,page8Model.suggested.points[0]);
if(!page8Model.original.available||measuredEnergy.length<400||variance(measuredEnergy)<.5)throw new Error("Page 8 measured series is absent, flat or incorrectly normalized.");
if(!finalChorus||!proposedPeak||proposedPeak.progress*247.6<finalChorus.startSeconds||proposedPeak.progress*247.6>finalChorus.endSeconds)throw new Error("Proposed Page 8 peak is outside the fixture's Final Chorus range.");
if(page8Mesh.rows.length!==8||page8Mesh.samples!==200||geometryVertices.length!==8*201)throw new Error("Page 8 projected surface mesh collapsed or has the wrong dimensions.");
const page8GeometryBounds={
 minX:Math.min(...geometryVertices.map(point=>point.x)),maxX:Math.max(...geometryVertices.map(point=>point.x)),
 minY:Math.min(...geometryVertices.map(point=>point.y)),maxY:Math.max(...geometryVertices.map(point=>point.y)),
 minDepth:Math.min(...geometryVertices.map(point=>point.depth)),maxDepth:Math.max(...geometryVertices.map(point=>point.depth)),
 vertexCount:geometryVertices.length
};
if(page8GeometryBounds.maxX-page8GeometryBounds.minX<300||page8GeometryBounds.maxY-page8GeometryBounds.minY<80||page8GeometryBounds.maxDepth-page8GeometryBounds.minDepth<.05||page8Model.diagnostics.projectedHeightVariance===null||page8Model.diagnostics.projectedHeightVariance<100)throw new Error("Page 8 projected geometry is collapsed or has insufficient height variance.");
await writeFile(new URL("../artifacts/page8-energy-contour-diagnostics.json",import.meta.url),JSON.stringify({
 source:"sanitized Human Nature assessment fixture; no audio bytes",
 rawInputEnergyOverTime:humanNature.vocalAndSectionPageData.energyOverTime,
 sourceSelection:page8Model.diagnostics,
 mapping:"3 s loudness-normalized RMS windows, 0.5 s hop; p5 -> 0, p95 -> 5; clipped to [0,5]",
 measured:{count:measuredEnergy.length,min:Math.min(...measuredEnergy),max:Math.max(...measuredEnergy),variance:variance(measuredEnergy),points:page8Model.original.points},
 proposed:{count:proposedEnergy.length,min:Math.min(...proposedEnergy),max:Math.max(...proposedEnergy),variance:variance(proposedEnergy),points:page8Model.suggested.points},
 projectedGeometry:{samples:page8Mesh.samples,depthRows:page8Mesh.rows.length,bounds:page8GeometryBounds,centerRidge:ridge},
 sectionLabels:page8Model.suggested.sections.map(section=>({label:section.label,startSeconds:section.startSeconds,endSeconds:section.endSeconds})),
 measuredPeak:{timeSeconds:measuredPeak.timeSeconds,energy:measuredPeak.energy},
 proposedPeak:{timeSeconds:proposedPeak.progress*247.6,energy:proposedPeak.energy,expectedRange:[finalChorus.startSeconds,finalChorus.endSeconds]}
},null,2)+"\n");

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


// Inspect the actual six-page Phillo Sample PDF, not only the Full-tier fixture.
const philloSampleFile=new URL("v2-phillo-stunixx-reference.pdf",out);
const philloSampleText=execFileSync("pdftotext",["-layout",philloSampleFile.pathname,"-"],{encoding:"utf8"});
const philloSamplePages=philloSampleText.split("\f").filter(page=>page.trim().length>0);
if(philloSamplePages.length!==6)throw new Error("Phillo Sample PDF expected 6 pages; got "+philloSamplePages.length);
const samplePage1=philloSamplePages[0]??"",samplePage2=philloSamplePages[1]??"",samplePage3=philloSamplePages[2]??"",samplePage4=philloSamplePages[3]??"",samplePage5=philloSamplePages[4]??"",samplePage6=philloSamplePages[5]??"";
if(!samplePage1.includes("Audit Date: 2026-11-29")||!samplePage1.includes("Release Date: 2025-08-24")||!samplePage1.includes("-11.4 LUFS"))throw new Error("Phillo Sample cover must show its audit date, pending release date and signed loudness measurement.");
if(!samplePage2.includes("MUSIC PLATFORM COVERAGE")||
   !samplePage2.includes("Sources checked: Apple Music")||
   !samplePage2.includes("Catalogue matches: Apple Music")||
   !samplePage2.includes("broader platform coverage was not assessed")||
   !samplePage2.includes("Availability on other platforms was not assessed"))throw new Error("Phillo Sample page 2 must distinguish the recognized catalogue match from unassessed wider platform coverage.");
if(/\?/.test(philloSampleText)||/\w\.\.\.\w/.test(philloSampleText))throw new Error("Phillo Sample contains an unsupported-glyph fallback or mid-word ellipsis.");
if(!samplePage3.includes("CIRCLE OF FIFTHS")||!samplePage3.includes("SONG ARRANGEMENT SECTIONS, TRANSITIONS AND VOCAL ACTIVITY"))throw new Error("Phillo Sample page 3 is missing the Circle of Fifths or vocal/arrangement timeline chart.");
if(!samplePage3.includes("Final Chorus")||!samplePage3.includes("Outro")||/Final Chorus\s*(?:→|->|to)\s*Verse 3/i.test(samplePage3))throw new Error("Phillo Sample page 3 must preserve the human-reviewed Final Chorus → Outro ending.");
if(/Measured mixed-master RMS masked by inferred activity|DEPTH|WD Energy/i.test(samplePage3))throw new Error("Phillo Sample page 3 contains a legacy proxy caption or placeholder axis label.");
if(/BPM\s+CANDIDATE\s+CANDIDATE/i.test(samplePage3)||/Provider responses:\s*Apple Music:\s*recognized,\s*Apple Music/i.test(samplePage2))throw new Error("Phillo Sample contains duplicated tempo-candidate or provider-response labels.");
if(!samplePage6.includes("LANE CONSTELLATION")||!samplePage5.includes("STRENGTHS, RISKS AND ACTIONS"))throw new Error("Phillo Sample release-strategy page 6 or A&R page 5 is missing its required content.");
if(/Intro\s*\?\s*Verse 1|Final chor\s+Final chorus|Intra\/Outro/i.test(samplePage3)||/^\s*TEMPO(?:\s*[·-]\s*CONFIRMED)?\s*$/mi.test(samplePage3)||/^\s*SONG KEY(?:\s*[·-]\s*CONFIRMED)?\s*$/mi.test(samplePage3)||/LOUDNESS \/ SIGNAL/i.test(samplePage3))throw new Error("Phillo Sample page 3 contains broken timeline labels or a restored metric card.");
if(!["Afro Soul","Afro-R&B","Highlife","R&B"].every(lane=>samplePage6.includes(lane)))throw new Error("Phillo Sample page 6 is missing a proposed lane label.");
if(/\w\.\.\.\w/.test([samplePage4,samplePage5,samplePage6].join(" "))||/Not supplied|a a solid|median of 0\.(?:\s|$)/i.test(samplePage5))throw new Error("Phillo Sample contains truncated copy, duplicate articles or placeholder priorities.");
if(!samplePage6.includes("DISCOVERY PATHWAY")||!samplePage6.includes("CONTENT & HOOK CUTDOWN")||!samplePage6.includes("DISCOVERY RESEARCH")||!samplePage6.includes("LISTENER ACTION")||!samplePage6.includes("POST-RELEASE CAMPAIGN DELIVERABLES")||/NOT AVAILABLE|Not determined/i.test(samplePage6))throw new Error("Phillo Sample page 6 Discovery Pathway or deliverables table is incomplete.");


const humanNatureSampleFile=new URL("v2-human-nature-reference.pdf",out);
const humanNatureSampleText=execFileSync("pdftotext",["-layout",humanNatureSampleFile.pathname,"-"],{encoding:"utf8"});
const humanNatureSamplePages=humanNatureSampleText.split("\f").filter(page=>page.trim().length>0);
if(humanNatureSamplePages.length!==6)throw new Error("Human Nature Sample PDF expected 6 pages; got "+humanNatureSamplePages.length);
const humanNatureSamplePage3=(humanNatureSamplePages[2]??"").replace(/\s+/g," "),humanNatureSamplePage6=humanNatureSamplePages[5]??"";
if(/\uFFFD/.test(humanNatureSampleText)||/\w\.\.\.\w/.test(humanNatureSampleText))throw new Error("Human Nature Sample contains unsupported glyphs or mid-word ellipses.");
if(!/SONG ARRANGEMENT SECTIONS, TRANSITIONS AND VOCAL ACTIVITY/i.test(humanNatureSamplePage3)||!/VOCAL-RANGE ACTIVITY DETECTED/i.test(humanNatureSamplePage3)||/HUMAN VOCALS DETECTED.*REVIEW CONFIRMED/i.test(humanNatureSamplePage3)||!humanNatureSamplePage3.includes("78.4%"))throw new Error("Human Nature Sample page 3 must retain provisional vocal-band activity without claiming a human review.");
if(!humanNatureSamplePage3.includes("D major · human-reviewed")||!humanNatureSamplePage3.includes("Relative minor: B minor")||humanNatureSamplePage3.includes("Selected candidate key: E minor"))throw new Error("Human Nature Sample must show the operator-reviewed D major / B minor key without promoting the E minor signal estimate.");
if(!humanNatureSamplePage6.includes("LANE CONSTELLATION"))throw new Error("Human Nature Sample page 6 is missing the Lane Constellation chart.");
const philloFullBytes=await generateAuditReportV2({...phillo,generatedAt:"2026-11-29T00:00:00.000Z"},"full");
const philloFullPdf=await PDFDocument.load(philloFullBytes);
if(philloFullPdf.getPageCount()!==11)throw new Error("v2-phillo-stunixx-full expected 11 pages (6 core + 5 narrative; A&R Notes page disabled); got "+philloFullPdf.getPageCount());
const philloFullFile=new URL("v2-phillo-stunixx-full.pdf",out);
await writeFile(philloFullFile,philloFullBytes);

const humanNatureFullBytes=await generateAuditReportV2({...humanNature,generatedAt:humanNature.generatedAt},"full");
const humanNatureFullPdf=await PDFDocument.load(humanNatureFullBytes);
if(humanNatureFullPdf.getPageCount()!==11)throw new Error("v2-human-nature-full expected 11 pages; got "+humanNatureFullPdf.getPageCount());
const humanNatureFullFile=new URL("v2-human-nature-full.pdf",out);
await writeFile(humanNatureFullFile,humanNatureFullBytes);
const forbiddenImplementationDisclosure=/\b(?:Supabase|Groq|Gemini|FFmpeg|audiobox|Fastify|PostgreSQL|Redis|Vitest|TypeScript|Node\.js|npm|node_modules|package-lock\.json|DATABASE_URL|SUPABASE_SERVICE_ROLE_KEY|GROQ_API_KEY|GEMINI_API_KEY|service_role|localhost|audit-engine-\d|audiobox-\d|gemini-\d|openai\/gpt-|\.supabase\.co|\.onrender\.com|\.render\.com)\b/i;
const humanNatureFullText=execFileSync("pdftotext",["-layout",humanNatureFullFile.pathname,"-"],{encoding:"utf8"});
if(/\b(?:unverified|not verified|verified as|not reconciled|reconciled|cross-checked|verification status)\b/i.test(humanNatureFullText))throw new Error("Full report contains stale verification or reconciliation status wording.");
if(forbiddenImplementationDisclosure.test(humanNatureFullText))throw new Error("Human Nature Full Report exposed an implementation dependency, internal service detail or secret identifier.");

const humanNatureFullPages=humanNatureFullText.split("\f").filter(page=>page.trim().length>0);
if(humanNatureFullPages.length!==11)throw new Error("Human Nature Full PDF expected 11 extracted pages; got "+humanNatureFullPages.length);
const humanNatureFullPage1=humanNatureFullPages[0]??"",humanNatureFullPage2=humanNatureFullPages[1]??"",humanNatureFullPage3=humanNatureFullPages[2]??"",humanNatureFullPage4=humanNatureFullPages[3]??"",humanNatureFullPage5=humanNatureFullPages[4]??"",humanNatureFullPage6=humanNatureFullPages[5]??"",humanNatureFullPage7=humanNatureFullPages[6]??"",humanNatureFullPage8=humanNatureFullPages[7]??"",humanNatureFullPage9=humanNatureFullPages[8]??"",humanNatureFullPage10=humanNatureFullPages[9]??"",humanNatureFullPage11=humanNatureFullPages[10]??"";
if(/\uFFFD/.test(humanNatureFullText)||/\w\.\.\.\w/.test(humanNatureFullText))throw new Error("Human Nature Full report contains unsupported glyphs or mid-word ellipses.");
if(!humanNatureFullPage1.includes("SONG KEY")||!humanNatureFullPage1.includes("HUMAN REVIEWED")||humanNatureFullPage1.includes("KEY CANDIDATE"))throw new Error("The cover must distinguish a human-reviewed key from an unresolved machine candidate.");
if(!humanNatureFullPage7.includes("Arrangement sequence:")||humanNatureFullPage7.includes("No reliable structural signal analysis was available.")||!humanNatureFullPage7.includes("Intro, Verse 1, Pre-Chorus")||!humanNatureFullPage7.includes("Verse 1 to Pre-Chorus"))throw new Error("Page 7 arrangement observations and transition summary must agree with the canonical Page 3/Page 8 section map.");
if(!humanNatureFullPage3.includes("SONG ARRANGEMENT SECTIONS, TRANSITIONS AND VOCAL ACTIVITY")||!humanNatureFullPage3.includes("VOCAL-RANGE ACTIVITY DETECTED")||humanNatureFullPage3.includes("HUMAN VOCALS DETECTED · REVIEW CONFIRMED")||!humanNatureFullPage3.includes("78.4%"))throw new Error("Human Nature Full page 3 must retain provisional vocal-band activity without claiming a human review.");
if(!humanNatureFullPage3.includes("D major · human-reviewed")||!humanNatureFullPage3.includes("Relative minor: B minor")||humanNatureFullPage3.includes("Selected candidate key: E minor")||!humanNatureFullPage10.includes("Human-reviewed song key: D major.")||!humanNatureFullPage10.includes("Relative minor: B minor.")||!humanNatureFullPage10.includes("signal-only estimator remains candidate"))throw new Error("Human Nature Full must preserve the D major / B minor operator review while keeping the E minor signal-only estimate provisional.");
if(!humanNatureFullPage6.includes("LANE CONSTELLATION"))throw new Error("Human Nature Full page 6 is missing the Lane Constellation chart.");
const humanNatureFullPage6Normalized=humanNatureFullPage6.replace(/\s+/g," ");
if(!humanNatureFullPage6Normalized.includes("A music-platform source returned the genre tag: Pop")||!humanNatureFullPage6Normalized.includes("not corroborated across platform records")||humanNatureFullPage6Normalized.includes("No source-backed primary genre is available")||!humanNatureFullPage6Normalized.includes("Proposed repertoire lanes: Pop")||humanNatureFullPage6Normalized.includes("Assessment lane working direction: Pop"))throw new Error("Page 6 must reflect the single-provider Pop tag without claiming genre consensus or no source evidence.");
const humanNatureFullPage5Lower=humanNatureFullPage5.toLowerCase(),humanNatureFullPage10Lower=humanNatureFullPage10.toLowerCase();
const humanNatureFullPage4Lower=humanNatureFullPage4.toLowerCase();
if(humanNatureFullPage4Lower.includes("e minor")||humanNatureFullPage4Lower.includes("competing key readings")||humanNatureFullPage4Lower.includes("too close to assign one key")||humanNatureFullPage4Lower.includes("human-reviewed key: d major")||!humanNatureFullPage4Lower.includes("human-reviewed song key: d major"))throw new Error("Page 4 creative-identity narrative must use the human-reviewed D major reference and must not repeat stale E-minor or competing-key claims.");
if(!humanNatureFullPage5.includes("Action:")||/not established from supplied evidence/i.test(humanNatureFullPage5))throw new Error("Page 5 must preserve empty unsupported SWOT categories while showing specific evidence-gap actions instead of generic placeholders.");
if(humanNatureFullPage5Lower.includes("confirm tempo:")||humanNatureFullPage5Lower.includes("confirm key:")||humanNatureFullPage5Lower.includes("competing key readings: e minor.")||!humanNatureFullPage10Lower.includes("tempo and pulse diagnostics")||!humanNatureFullPage10Lower.includes("song key and tuning diagnostics"))throw new Error("Page 5 must remain A&R-only; tempo and key diagnostics belong on the dedicated audio findings page.");
if(humanNatureFullPage5.includes("confirmed tempo")||humanNatureFullPage5.includes("confirmed key")||humanNatureFullPage5.includes("LUFS")||humanNatureFullPage5.includes("RMS"))throw new Error("Page 5 must not contain signal measurements or technical listening actions.");

if(!humanNatureFullPage2.includes("Genre")||!humanNatureFullPage2.includes("Pop")||!humanNatureFullPage2.includes("Apple Music")||!humanNatureFullPage2.includes("Catalogue records"))throw new Error("Page 2 must show source-returned catalogue fields and the provider-attributed genre without claiming a cross-check.");
if(!humanNatureFullPage2.includes("MusicBrainz lookup was attempted")||!humanNatureFullPage2.includes("HTTP 503"))throw new Error("Page 2 must disclose a failed MusicBrainz lookup rather than hiding it because it was attempted.");
if(humanNatureFullPage5.includes("1982-11-29")||humanNatureFullPage5.includes("1982-11-30"))throw new Error("Page 5 must not repeat conflicting release-date claims while Page 2 leaves the date pending.");
if(humanNatureFullPage5.includes("E minor.;")||humanNatureFullPage5.includes("upc.")||humanNatureFullPage5.includes("audience demand")||humanNatureFullPage5.includes("commercial performance")||!humanNatureFullPage6.includes("Marketability and campaign performance are not scored without attributable telemetry"))throw new Error("A&R page 5 must exclude business claims; commercial evidence limits belong in the business strategy page.");
if(/Days 1-14|Days 15-30|Days 31-60|Days 61-90/i.test(humanNatureFullPage5)||!humanNatureFullPage11.includes("30 / 60 / 90-DAY EXECUTION PLAN"))throw new Error("Page 5 must stay focused on SWOT and immediate priorities; the detailed execution timeline belongs on page 11.");
if(humanNatureFullPage9.includes("timestamps.;"))throw new Error("Page 9 content concepts must use clean sentence separators.");
if(humanNatureFullPage7.includes("TRANSITION ENERGY CONTINUITY. TRANSITION ENERGY CONTINUITY"))throw new Error("Page 7 must not repeat the transition-energy-continuity heading in its body copy.");
if(humanNatureFullPage9.includes("to this proposed archetype"))throw new Error("Page 9 pitch angles must not be clipped or use stale matrix copy.");
if(humanNatureFullPage9.includes("Quincy Jones")||humanNatureFullPage9.includes("Thriller album era")||humanNatureFullPage9.includes("historical production background")||humanNatureFullPage9.includes("Approved short-form excerpt")||humanNatureFullPage9.includes("Three approved cutdowns")||!humanNatureFullPage9.includes("Select an excerpt only after a human listening review confirms the hook and its timestamps")||!humanNatureFullPage9.includes("creator cutdowns")||!humanNatureFullPage9.includes("HOLD: keep curator pitching"))throw new Error("Page 9 must keep campaign actions conditional on recording identity, rights and human listening review; it must not present track-specific historical claims or approved cutdowns.");
if(!humanNatureFullPage9.includes("Last.fm community tags")||!humanNatureFullPage9.includes("qualitative discovery context"))throw new Error("Page 9 must retain Last.fm only as qualified qualitative context, not commercial performance evidence.");
const normalizedHumanNatureFullPage9=humanNatureFullPage9.replace(/\s+/g," ");
const normalizedHumanNatureFullPage9Raw=execFileSync("pdftotext",["-f","9","-l","9","-raw",humanNatureFullFile.pathname,"-"],{encoding:"utf8"}).replace(/\s+/g," ");
if(!/Spotify was not connected; no lookup attempted(?:;|\.)/.test(normalizedHumanNatureFullPage9)||!normalizedHumanNatureFullPage9.includes("Apple Music: limited metadata access.")||!normalizedHumanNatureFullPage9.includes("No playlist category is selected")||normalizedHumanNatureFullPage9.includes("NOT GENERATED")||normalizedHumanNatureFullPage9.includes("Illustrative playlist research directions")||normalizedHumanNatureFullPage9.includes("Classic Pop Hits")||normalizedHumanNatureFullPage9.includes("Eighties Masterpieces")||normalizedHumanNatureFullPage9Raw.includes("Build a current named target list from the archetypes above; record playlist name, curator/source, fit rationale, submission route and eligibility.")||!normalizedHumanNatureFullPage9.includes("Last.fm community tags may be reviewed as qualitative discovery context only")||!normalizedHumanNatureFullPage9.includes("not evidence of streams, listeners or commercial performance")||!normalizedHumanNatureFullPage9.toLowerCase().includes("playlist platform status")||!normalizedHumanNatureFullPage9.includes("Spotify")||!normalizedHumanNatureFullPage9.includes("Spotify was not connected")||!normalizedHumanNatureFullPage9.includes("Apple Music: limited metadata access"))throw new Error("Page 9 must provide actionable category-level research steps, avoid generic placeholders and preserve qualified provider/Last.fm disclosures.");
const energyContinuityValues=[...humanNatureFullPage8.matchAll(/([0-9]+[.][0-9]{2})[ ]+(?:STRONG|LOW|MID)/g)].map(match=>Number(match[1]));
if(!energyContinuityValues.length||energyContinuityValues.some(value=>value>1))throw new Error("Page 8 energy-continuity values must remain within the 0.00–1.00 range.");
const normalizedHumanNatureFullPage10Text=humanNatureFullPage10.toLowerCase();
if(!normalizedHumanNatureFullPage10Text.includes("tempo and pulse diagnostics")||!normalizedHumanNatureFullPage10Text.includes("song key and tuning diagnostics")||!normalizedHumanNatureFullPage10Text.includes("human listening actions"))throw new Error("Page 10 must separate tempo, key, arrangement and listening actions into readable sections.");
// The report renderer normalizes en/em dashes to ASCII hyphens for glyph safety,
// so compare on that normalized form; the "source reconciliation" internal term is
// deliberately rendered as reader-facing "source review" by readerFacingCopy.
const normalizedHumanNatureFullPage11ForPlan=humanNatureFullPage11.toLowerCase().replace(/[–—]/g,"-").replace(/\s+/g," ");
if(!normalizedHumanNatureFullPage11ForPlan.includes("first 30 days")||!normalizedHumanNatureFullPage11ForPlan.includes("days 31-60")||!normalizedHumanNatureFullPage11ForPlan.includes("days 61-90")||!normalizedHumanNatureFullPage11ForPlan.includes("dated source review record")||!/(rights.{0,100}(checklist|review)|checklist.{0,100}rights)/i.test(normalizedHumanNatureFullPage11ForPlan)||!normalizedHumanNatureFullPage11ForPlan.includes("version-controlled")||!normalizedHumanNatureFullPage11ForPlan.includes("evidence register")||!normalizedHumanNatureFullPage11ForPlan.includes("dated 90-day decision log")||!normalizedHumanNatureFullPage11ForPlan.includes("final go / hold decision")||!/(do not activate|keep external activation on hold|external activation.{0,40}hold)/i.test(normalizedHumanNatureFullPage11ForPlan)||/prepare approved assets and delivery/i.test(normalizedHumanNatureFullPage11ForPlan)||/source-source review/i.test(normalizedHumanNatureFullPage11ForPlan))throw new Error("Page 11 must provide distinct 30/60/90-day deliverables, rights and listening controls, a version-controlled evidence register, and a dated final go/hold decision; external activation remains gated.");
const normalizedHumanNatureFullPage11=humanNatureFullPage11.replace(/\s+/g," ");
// The evidence-gated plan no longer uses the retired "Then corroborate" sentence;
// it states the human-listening action as its own readable clause and keeps genre
// corroboration as a separate gate. Only garbled run-on joins are disallowed.
if(!/human listening review/i.test(normalizedHumanNatureFullPage11)||normalizedHumanNatureFullPage11.includes("master; corroborate")||normalizedHumanNatureFullPage11.includes("boundaries corroborate")||normalizedHumanNatureFullPage11.includes("master. Then corroborate"))throw new Error("Page 11 must keep the listening-review and genre-corroboration actions as separate, readable sentences.");

if(humanNatureFullPage9.includes("PROPOSED continuation: re-frame the human-reviewed hook")||!humanNatureFullPage9.includes("HOLD: keep curator pitching"))throw new Error("Page 9 must hold campaign activation until identity, rights, genre and human-listening gates are cleared.");
if((humanNatureFullPage11.match(/Post-release context follows the supplied DSP link/g)||[]).length>1)throw new Error("Page 11 must state the post-release evidence caveat once, not repeat it in every phase.");

const normalizedHumanNatureFullPage7=humanNatureFullPage7.replace(/\s+/g," ");
if(!normalizedHumanNatureFullPage7.includes("Vocal-range activity was measured in the full mix")||!normalizedHumanNatureFullPage7.includes("section labels and transition timings remain listening guides")||!normalizedHumanNatureFullPage7.includes("performer identity and singer count are not assessed"))throw new Error("Page 7 must explicitly qualify arrangement and vocal-band estimates as inferred and provisional.");
if(!humanNatureFullPage7.includes("Vocal-band energy")||!humanNatureFullPage7.includes("Not determined"))throw new Error("Page 7 must not invent a dBFS energy value when only vocal-band activity coverage is available.");
const normalizedHumanNatureFullPage1=humanNatureFullPage1.replace(/\s+/g," ");
if(!normalizedHumanNatureFullPage1.includes("album listed as Thriller")||normalizedHumanNatureFullPage1.includes("Album details are pending independent source review.")||!normalizedHumanNatureFullPage1.includes("Release date: 1982-11-30.")||normalizedHumanNatureFullPage1.includes("Release date is pending independent source review.")||normalizedHumanNatureFullPage1.includes("release-date release details"))throw new Error("Page 1 must show the source-returned Thriller album without calling it independently cross-checked, and retain the source-backed release date.");
if(!humanNatureFullPage3.includes("VOCAL-RANGE ACTIVITY DETECTED")||humanNatureFullPage3.includes("HUMAN VOCALS DETECTED · REVIEW CONFIRMED")||!humanNatureFullPage3.includes("Vocal-range activity detected; confirm by listening")||humanNatureFullPage3.includes("No clear vocal activity detected")||!humanNatureFullPage3.includes("Transition cues 8 mapped")||!humanNatureFullPage3.includes("Coverage ")||!humanNatureFullPage3.includes("Median register")||!humanNatureFullPage3.includes("section-clipped spans"))throw new Error("Page 3 must show canonical provisional vocal coverage, register, active intervals and transition count without claiming human review.");
const normalizedHumanNatureFullPage3=humanNatureFullPage3.replace(/\s+/g," ");
if(!normalizedHumanNatureFullPage3.includes("Sections: 9 blocks.")||!/Vocal band: 78\.4% in 70[–-]500 Hz; register estimate 220\.5 Hz is candidate/.test(normalizedHumanNatureFullPage3)||!normalizedHumanNatureFullPage3.includes("REGISTER ESTIMATE"))throw new Error("Page 3 must preserve compact two-line section, vocal-band and register evidence disclosures.");
if(humanNatureFullPage8.includes("MATCHED release details")||!humanNatureFullPage8.includes("Release details remain subject to independent source review.")||!humanNatureFullPage8.includes("Page 2 shows a source-returned genre tag (Pop); a cross-platform genre match is not established"))throw new Error("Page 8 must not claim reconciled release identity or platform genre consensus while independent matching remains open.");
if(humanNatureFullPage8.includes("strong platform consensus")||humanNatureFullPage8.includes("MATCHED evidence")||!humanNatureFullPage8.includes("Page 2 shows a source-returned genre tag (Pop); a cross-platform genre match is not established"))throw new Error("Page 8 must not claim a reconciled platform genre consensus when only one provider genre record is available.");
const normalizedHumanNatureFullPage10=humanNatureFullPage10.toLowerCase();
if(!normalizedHumanNatureFullPage10.includes("audio findings and listening notes")||!normalizedHumanNatureFullPage10.includes("audio source"))throw new Error("Page 10 must render measurement provenance and source-limit content rather than a blank narrative page.");
if(!humanNatureFullPage2.includes("Recording code")||!humanNatureFullPage2.includes("USSM19902992")||!humanNatureFullPage2.includes("Available")||!humanNatureFullPage9.includes("CATALOGUE IDENTITY COVERAGE")||!humanNatureFullPage9.includes("A recording identifier was returned by a catalogue source")||!humanNatureFullPage9.includes("independent cross-source match is not established")||humanNatureFullPage9.includes("No matched recording identifier is present")||humanNatureFullPage9.includes("A matched recording identifier is present")||humanNatureFullPage9.includes("ISRC-ANCHORED"))throw new Error("Pages 2 and 9 must consistently distinguish a source-returned recording code from an independent cross-source match.");
const page8ChartText=[...humanNatureFullPage8].filter(char=>char.charCodeAt(0)>=32).join("").replace(/\s+/g," ");
const page8ChartRequired=["TRACK TIME","RELATIVE RMS","MASTER ENERGY","UPLOADED MASTER","ENERGY CONTINUITY"];
const page8ChartMissing=page8ChartRequired.filter(label=>!page8ChartText.includes(label));
if(page8ChartMissing.length||(!page8ChartText.includes("ARRANGEMENT ENERGY PROPOSAL · TARGET ARC")&&!page8ChartText.includes("MEASURED MASTER ENERGY & STRUCTURE REVIEW"))||(!page8ChartText.includes("SECTION FLOW · EDITORIAL ENERGY TARGET")&&!page8ChartText.includes("MEASURED ENERGY CONTOUR · NO SUPPORTED TARGET")))throw new Error("Human Nature Full page 8 is missing its measured/proposed chart contract: "+page8ChartMissing.join(", ")+"; extracted chart text: "+page8ChartText.slice(0,2200));
const philloFullText=execFileSync("pdftotext",["-layout",philloFullFile.pathname,"-"],{encoding:"utf8"});
if(forbiddenImplementationDisclosure.test(philloFullText))throw new Error("Phillo Full Report exposed an implementation dependency, internal service detail or secret identifier.");

const philloFullPages=philloFullText.split("\f").filter(page=>page.trim().length>0);
if(/^\s*(?:EVIDENCE AND LIMITATIONS|INSUFFICIENT EVIDENCE)\s*$/im.test(philloFullText))throw new Error("Phillo full fixture contains a forbidden dead-end verdict or limitations section");
if(/No definitive platform-backed primary genre|Keep lane positioning unconfirmed/i.test(philloFullText))throw new Error("Phillo full fixture contains dead-end lane positioning copy");
if(philloFullPdf.getForm().getFields().some(field=>field.getName().startsWith("ar_")))throw new Error("Phillo full fixture unexpectedly contains A&R Notes form fields");
const normalizedPhilloText=philloFullText.replace(/\s+/g," ").toUpperCase().replace(/[–—]/g,"-");
if(/Confirm this item against source records before external outreach|Commercial thesis:|Commercial sync\/partner gate|Commercial partner fit criteria|Commercial verification gates|No source-backed audience metrics|No approved content concept/i.test(philloFullText))throw new Error("Report contains an unsupported positioning card or placeholder fallback.");
if(phillo.sonicDna.tempoCandidateBpm!==100||phillo.tonalResolution?.status!=="PROVISIONAL"||phillo.tonalResolution?.tonic!=="F#"||phillo.tonalResolution?.windowAgreement!==0.5)throw new Error("Phillo fixture must use the persisted 100 BPM candidate and provisional F# major evidence.");
if(phillo.vocalAndSectionPageData?.vocalActivityIntervals?.length!==272||phillo.vocalAndSectionPageData?.inferredSections?.length!==24||phillo.vocalAndSectionPageData?.detectedTransitions?.length!==23)throw new Error("Phillo fixture must retain the persisted vocal and arrangement source windows.");
const samplePages=philloFullPages;const page1=samplePages[0]??"",page2=samplePages[1]??"",page3=samplePages[2]??"",page4=samplePages[3]??"",page5=samplePages[4]??"",page6=samplePages[5]??"",page7=samplePages[6]??"",page8=samplePages[7]??"",page9=samplePages[8]??"",page10=samplePages[9]??"",page11=samplePages[10]??"";
if(!page3.includes("Final Chorus")||!page3.includes("Outro")||/Final Chorus\s*(?:→|->|to)\s*Verse 3/i.test(page3)||/Final Chorus\s*(?:→|->|to)\s*Verse 3/i.test(page4+page7+page8+page10))throw new Error("Phillo Full report must carry the reviewed Final Chorus → Outro ending across all dependent pages.");
if(!page3.includes("HUMAN REVIEWED")||!page7.toLowerCase().includes("user listening review")||!(page10.includes("Final Chorus → Outro")||/Final Chorus\s*(?:->|to)\s*Outro/i.test(page10)))throw new Error("Phillo Full report must preserve explicit human-review provenance in the section guide and listening notes (page3="+page3.includes("HUMAN REVIEWED")+", page7="+page7.toLowerCase().includes("user listening review")+", page10="+(page10.includes("Final Chorus → Outro")||/Final Chorus\s*(?:->|to)\s*Outro/i.test(page10))+").");
if(!page8.includes("PROPOSED ENERGY ARC")||page8.includes("PROPOSED ARC · NOT DRAWN")||page8.includes("ENERGY CONTOUR · NOT PLOTTED")||!/01\s+MEASURED MASTER ENERGY/.test(page8)||!/02\s+PROPOSED EDITORIAL ARC/.test(page8))throw new Error("Phillo Full Page 8 must draw both the measured master-energy contour and the proposed editorial arc.");
const missingCoverFields=[["Audit Date",page1.includes("Audit Date: 2026-11-29")],["Release Date",page1.includes("Release Date: 2025-08-24")],["negative LUFS",/-\s*11\.4 LUFS/.test(page1)],["RMS",page1.includes("RMS -13.2 dBFS")],["provisional key",page1.includes("F# major")]].filter(([,present])=>!present).map(([label])=>label);
if(missingCoverFields.length)throw new Error("Page 1 missing cover fields: "+missingCoverFields.join(", ")+"; extracted: "+page1.slice(0,900));
if(!page2.includes("MUSIC PLATFORM COVERAGE")||!page2.includes("Catalogue matches: Apple Music")||!page2.includes("broader platform coverage was not assessed")||!page2.includes("Availability on other platforms was not assessed"))throw new Error("Page 2 must distinguish source-returned catalogue matches from unassessed platform coverage.");
if(/\?/.test(philloFullText)||/\w\.\.\.\w/.test(philloFullText))throw new Error("Phillo Full Report contains an unsupported-glyph fallback or mid-word ellipsis.");
if(!page3.includes("CIRCLE OF FIFTHS")||!page3.includes("SONG ARRANGEMENT SECTIONS, TRANSITIONS AND VOCAL ACTIVITY"))throw new Error("Page 3 is missing the Circle of Fifths or vocal/arrangement timeline chart.");
if(!page6.includes("LANE CONSTELLATION")||!/(?:STRENGTHS, RISKS AND ACTIONS|STRENGTHS, RISKS, AND ACTIONS|STRENGTHS VERSUS RISKS)/i.test(page5))throw new Error("Page 6 market strategy or Page 5 A&R SWOT is missing its required content.");
if(/Intro\s*\?\s*Verse 1|Final chor\s+Final chorus|Intra\/Outro/i.test(page3))throw new Error("Page 3 contains a broken transition glyph, duplicate timeline label or Intro/Outro typo.");
if(/Feature perturbation agreement|NOT CALCULATED/i.test(page3))throw new Error("Page 3 must not expose internal perturbation diagnostics.");
if(/FIXTURE SECTION BOUNDARY|NO_RULE_MET|NO RULE MET/i.test(page3))throw new Error("Page 3 must not expose internal section-rule diagnostics.");
if(!page3.includes("Vocal-range activity is measured from the full mix"))throw new Error("Page 3 must explain that full-mix vocal-range activity can include instruments.");
const page3Evidence=buildPage3ArrangementEvidence(phillo);
const reportableSections=page3Evidence.sections;
const arrangementSource=mergedVocalArrangementSource(phillo);
const canonicalArrangement=arrangementSource.arrangementAnalysis??phillo.sonicDna?.vocalArrangementAnalysis?.arrangementAnalysis;
const canonicalVocalSummary=canonicalArrangement?.vocalSummary;
const hasCanonicalBandProxy=typeof canonicalArrangement?.status==="string"&&canonicalArrangement.status!=="UNAVAILABLE"&&Number.isFinite(canonicalVocalSummary?.coverageRatio)&&canonicalVocalSummary.coverageRatio>=0&&canonicalVocalSummary.coverageRatio<=1;
const canonicalVocalIntervals=canonicalVocalSummary?.intervals;
const bandIntervalSource=Array.isArray(canonicalVocalIntervals)&&canonicalVocalIntervals.length
 ?canonicalVocalIntervals
 :arrangementSource.vocalActivityIntervals??arrangementSource.vocalIntervals??[];
const expectedIntervals=hasCanonicalBandProxy
 ?normalizeVocalIntervals(bandIntervalSource.map(interval=>({...interval,startSeconds:interval.startSeconds??interval.startSec,endSeconds:interval.endSeconds??interval.endSec})),0.25)
 :normalizeVocalPhrases(arrangementSource.vocalActivityIntervals??arrangementSource.vocalIntervals??[],reportableSections,0.55);
const expectedTransitions=page3Evidence.transitions;
const sectionGuide=page3.split("SECTION GUIDE")[1]?.split("VOCAL-BAND ACTIVITY")[0]??"";
const macroCount=reportableSections.filter(section=>sectionGuide.includes(String(section.label))).length;
const activityIntervalCount=Number(page3.match(/(\d+)\s+(?:active intervals|activity interval\(s\)|section-clipped spans)/i)?.[1]??0);
const everySectionPrinted=reportableSections.every(section=>sectionGuide.includes(String(section.label)));
const expectedTransitionCount=reportableSections.length>1?reportableSections.length-1:0;
const expectedLastTransition=expectedTransitionCount?"T"+expectedTransitionCount:null;
const neutralLabels=reportableSections.filter(section=>/^Section \d+$/i.test(String(section.label))).map(section=>String(section.label));
const hasNeutralSectionLabels=neutralLabels.length>=20&&neutralLabels.every(label=>sectionGuide.includes(label));
if(macroCount!==reportableSections.length||!everySectionPrinted||!hasNeutralSectionLabels||activityIntervalCount!==expectedIntervals.length||expectedTransitions.length!==expectedTransitionCount||(expectedLastTransition&&!page3.includes(expectedLastTransition))||(!expectedLastTransition&&/\bT\d+\b/.test(page3))||!page3.includes("100 BPM")||!page3.includes("F# major"))throw new Error("Page 3 fixture mismatch: reportableSections="+reportableSections.length+", macroCount="+macroCount+", neutralLabels="+hasNeutralSectionLabels+", activityIntervals="+activityIntervalCount+"/"+expectedIntervals.length+", transitions="+expectedTransitions.length+"/"+expectedTransitionCount+", tempo="+page3.includes("100 BPM")+", key="+page3.includes("F# major")+".");
const renderedTransitionMarkers=[...page3.matchAll(/\bT(\d+)\b/g)].map(match=>Number(match[1])).sort((a,b)=>a-b);
if(renderedTransitionMarkers.length!==expectedTransitions.length||renderedTransitionMarkers.some((marker,index)=>marker!==index+1))throw new Error("Page 3 must render only transitions belonging to a reportable song-form sequence.");
const numericOnlyTimelineRows=page3.split(/\r?\n/).map(line=>line.trim()).filter(line=>/^(?:\d+\s+){1,}\d+$/.test(line));
if(numericOnlyTimelineRows.length)throw new Error("Page 3 timeline must not use numeric-only section placeholders in place of role labels.");
if(/\d:\d{2}[–-]\d:\d{2}\d:\d{2}[–-]\d:\d{2}/.test(page3))throw new Error("Page 3 vocal interval labels are concatenated without collision-safe spacing.");
const expectedMedianRegisterHz=Number(phillo.vocalAndSectionPageData?.vocalMedianF0Hz);if(!Number.isFinite(expectedMedianRegisterHz))throw new Error("Phillo fixture is missing its persisted median register estimate.");const expectedMedianRegisterLabel=expectedMedianRegisterHz.toFixed(1)+" Hz";const expectedSectionLabels=[...new Set(reportableSections.map(section=>String(section.label)))];const requiredPage3Labels=[...expectedSectionLabels,"70 Hz","500 Hz","REGISTER ESTIMATE","Vocal-range activity",expectedMedianRegisterLabel];const missingPage3Labels=requiredPage3Labels.filter(label=>!page3.includes(label));if(missingPage3Labels.length)throw new Error("Page 3 is missing source-derived section/register labels: "+missingPage3Labels.join(", ")+".");

if(!["Afro Soul","Afro-R&B","Highlife","R&B"].every(lane=>page6.includes(lane)))throw new Error("Page 6 lane constellation must label all four proposed lanes.");
if(!page3.includes("Vocal-range activity is measured from the full mix")||!page3.includes("Vocal-range activity detected; confirm by listening")||!page3.includes("may include instruments"))throw new Error("Page 3 must preserve the mixed-master vocal-activity provenance, provisional listening cue and instrumental-energy caveat.");
if(/HEURISTIC_SIGNAL_DERIVED|Vocal-band activity proxy|periodicity candidate|F0 candidate range/i.test(philloFullText))throw new Error("The generated report exposed raw vocal-analysis diagnostics.");
const vocalProvenanceCaption="Vocal-range activity is measured from the full mix and may include instruments; confirm human-vocal identity by listening before assigning a vocal role.";
const normalizedVocalProvenanceText=philloFullText.replace(/\s+/g," ");
const normalizedVocalProvenanceCaption=vocalProvenanceCaption.replace(/\s+/g," ");
const vocalProvenanceCount=normalizedVocalProvenanceText.split(normalizedVocalProvenanceCaption).length-1;
if(vocalProvenanceCount<1)throw new Error("The report must state the mixed-master-only provisional analysis mode.");
if(/Tempo and confidence metrics could not be fully determined|Tempo could not be determined definitively|Tonal center remains provisional due to low window consensus|possible F# major tonal centre/i.test(philloFullText))throw new Error("The generated report contains a tempo/key contradiction or unnormalized provisional wording.");
if(/\w\.\.\.\w/.test([page4,page5,page6,page9].join(" ")))throw new Error("A report card contains a mid-word ellipsis truncation.");
if(/Not supplied|a a solid/i.test(page5))throw new Error("Page 5 contains an unhelpful placeholder or duplicated article.");
if(/\bNOT AVAILABLE\b/i.test(page9)||/(?:^|\n)\s*(?:NOT SUPPLIED|NOT AVAILABLE)\s*(?:\n|$)/i.test(page11))throw new Error("Page 9 or Page 11 contains a standalone unavailable-status placeholder despite populated proposal content.");
if(!page6.includes("DISCOVERY PATHWAY")||!page6.includes("CONTENT & HOOK CUTDOWN")||!page6.includes("DISCOVERY RESEARCH")||!page6.includes("LISTENER ACTION")||!page6.includes("POST-RELEASE CAMPAIGN DELIVERABLES")||/NOT AVAILABLE|Not determined/i.test(page6))throw new Error("Page 6 discovery pathway or deliverables table is incomplete.");
if(!page7.includes("MASTER SIGNAL & DELIVERY HEADROOM"))throw new Error("Page 7 is missing the Master Signal & Delivery Headroom chart.");
if(!page8.includes("ARRANGEMENT ENERGY PROPOSAL · TARGET ARC")||!page8.includes("SECTION FLOW · EDITORIAL ENERGY TARGET"))throw new Error("Phillo Page 8 must show its measured-master and proposed editorial contours because the fixture contains timestamped master-energy data.");
for(const metric of ["-11.4 LUFS","+0.8 dBTP","-13.2 dBFS","5.0 LU","-20.1 dBFS"])if(!page7.includes(metric))throw new Error("Page 7 is missing the measured signal headroom value: "+metric);
if(page7.includes("+0.8 dBFS"))throw new Error("Page 7 must label the true-peak measurement in dBTP, not dBFS.");
if(!page9.includes("POST-RELEASE")||!page9.includes("PLAYLIST ARCHETYPES TO INVESTIGATE"))throw new Error("Page 9 is missing its post-release strategy heading or playlist archetype research section.");
if(!page9.includes("No named playlist shortlist: Spotify was not connected; no lookup attempted; Apple Music: limited metadata access.")||!page9.includes("No target territory is proposed")||!page9.includes("PLAYLIST ARCHETYPES TO INVESTIGATE")||!page9.includes("No playlist category is selected")||page9.includes("NOT GENERATED"))throw new Error("Page 9 must preserve provider-access disclosures, provide actionable category/territory research steps and contain no generic missing-result placeholders.");
if(["Late Night R and B Essentials","Global African Soundscapes","Regional fit working direction:"].some(value=>page9.includes(value)))throw new Error("Page 9 leaked playlist archetypes or a regional-fit hypothesis despite missing qualifying artist-market context.");
// The retired verification-gates table's "partner outreach" row was replaced by
// the three evidence-gated phases, which now carry the outreach/external-activation gate.
if(!page11.includes("30 / 60 / 90-DAY EXECUTION PLAN")||!/(external activation|external outreach).{0,120}(hold|gate|clear|authoris)/i.test(page11.replace(/\s+/g," ")))throw new Error("Page 11 is missing the execution plan and its external-activation gate.");
// The retired verification-gates table ("ISRC", "DO NOT REPORT CAMPAIGN OUTCOMES...")
// was replaced by the three evidence-gated phases. Assert the equivalent guarantees
// in their current wording: curator/creator activation is held behind identity/rights
// gates, and campaign outcomes are not inferred without platform-native data.
if(!normalizedPhilloText.includes("DAYS 61")||normalizedPhilloText.includes("DAYS 61-90 NOT SUPPLIED")||!normalizedPhilloText.includes("CURATOR")||!normalizedPhilloText.includes("CREATOR")||!normalizedPhilloText.includes("REVIEW ONLY DOCUMENTED OUTCOMES")||!/(?:do not infer|without).{0,120}(?:audience growth|commercial performance|platform-native)/i.test(normalizedPhilloText)||!normalizedPhilloText.includes("RECORDING IDENTITY, RELEASE VERSION, RIGHTS"))throw new Error("Phillo full fixture must preserve its Days 61-90 identity/rights gates and prohibit unsupported campaign-outcome reporting before approval.");
if(!normalizedPhilloText.includes("2025-08-24")||!normalizedPhilloText.includes("POST-RELEASE")||!normalizedPhilloText.includes("AUDIT-RELATIVE")||!normalizedPhilloText.includes("DAYS 31")||!normalizedPhilloText.includes("DAYS 61")||!normalizedPhilloText.includes("FINAL GO / HOLD DECISION"))throw new Error("Phillo fixture must distinguish audit-relative post-release context from the established release date and keep activation gated by a recorded go/hold decision.");
if(normalizedPhilloText.includes("LOW- AUDIO EVIDENCE")||normalizedPhilloText.includes("HISTORICAL; ALREADY PASSED) (HISTORICAL")||normalizedPhilloText.includes("AUDIT-RELATIVE) · POST-RELEASE")||normalizedPhilloText.includes("KEEP LANE POSITIONING UNCONFIRMED"))throw new Error("Phillo fixture contains duplicated labels, dead-end lane wording or garbled confidence text");
process.stdout.write("v2-phillo-stunixx-full: "+philloFullPdf.getPageCount()+" pages; post-release execution and A&R Notes page omission verified.\n");

const fullBytes=await generateAuditReportV2({...complete,generatedAt:"2026-11-29T00:00:00.000Z"},"full");
const fullPdf=await PDFDocument.load(fullBytes);
if(fullPdf.getPageCount()!==11)throw new Error("v2-complete-synthetic-full expected 11 pages (6 core + 5 narrative; A&R Notes page disabled); got "+fullPdf.getPageCount());
await writeFile(new URL("v2-complete-synthetic-full.pdf",out),fullBytes);
const fullText=execFileSync("pdftotext",["-layout",new URL("v2-complete-synthetic-full.pdf",out).pathname,"-"],{encoding:"utf8"});
const completePages=fullText.split("\f").filter(page=>page.trim().length>0);
if(!fullText.includes("SONIC PROFILE")||!["Rhythm","Harmony","Texture","Vocal","Space"].every(axis=>fullText.includes(axis))||!fullText.includes("Synthetic test-only axis value"))throw new Error("Full-report sonic profile must retain all five supplied axis labels and their notes.");
const cover=completePages[0]??"";
const normalizedCover=cover.replace(/\s+/g," ");
const confirmedCount=(normalizedCover.match(/\bCONFIRMED\b/g)??[]).length;
if(!normalizedCover.includes("96 BPM")||confirmedCount<2)throw new Error("Full-report cover must label voting-stabilized tempo and key CONFIRMED.");
if(!normalizedCover.includes("Confirmed: A minor"))throw new Error("Full-report cover must show the confirmed consensus-stabilized key.");
if(fullText.toUpperCase().includes("EVIDENCE LEDGER AND SCORECARD"))throw new Error("The removed evidence ledger and scorecard page must not be rendered.");
process.stdout.write("v2-complete-synthetic-full: "+fullPdf.getPageCount()+" pages; cover tempo/key confirmations and removed-page contract verified.\n");

// Rasterise and inspect the accepted Human Nature page 3 and page 8 layouts.
const renderedDir=new URL("../artifacts/rendered-pages/",import.meta.url);
assertTextWithinPage(philloFullFile.pathname,8);
assertTextWithinPage(humanNatureFullFile.pathname,8);
await mkdir(renderedDir,{recursive:true});
for(const pageNumber of Array.from({length:11},(_,index)=>index+1)){
 assertTextWithinPage(humanNatureFullFile.pathname,pageNumber);
 assertNoTextOverlaps(humanNatureFullFile.pathname,pageNumber);
 execFileSync("pdftoppm",["-f",String(pageNumber),"-l",String(pageNumber),"-png","-r","130","-singlefile",humanNatureFullFile.pathname,new URL("page-"+pageNumber,renderedDir).pathname]);
}
const page8ContractText=humanNatureFullPage8;
const requiredLabels=humanNaturePage8ExpectedSections.map(section=>section.label);
if(!requiredLabels.every(label=>humanNatureFullPage3.includes(label)&&page8ContractText.includes(label)))throw new Error("The Human Nature page 3/page 8 report text is missing a persisted section label.");
if(!humanNatureFullPage3.includes("4:08"))throw new Error("Page 3 arrangement timeline does not end at the full decoded master duration.");
if(!page8ContractText.includes("TRANSITION ENERGY CONTINUITY")||!page8ContractText.includes("Measured transition energy continuity:"))throw new Error("Page 8 is missing the measured transition energy-continuity summary.");
if(/Confirm this item against source records before external outreach|\bCREATIVE ENERGY\b|S1…S9/i.test(page8ContractText)||/^\s*DEPTH\s*$/im.test(page8ContractText))throw new Error("Page 8 contains a placeholder or legacy axis/label.");
const page8Normalized=page8ContractText.replace(/\s+/g," ").replace(/[–—]/g,"-");
const page8Required=["01 UPLOADED MASTER","RELATIVE RMS","TRACK TIME","SECTION FLOW","MASTER ENERGY","ENERGY CONTINUITY"];
const page8Missing=page8Required.filter(label=>!page8Normalized.includes(label));
if(page8Missing.length)throw new Error("Page 8 missing labels: "+page8Missing.join(", ")+"; extracted text: "+page8Normalized.slice(0,2600));
const page8ExplainerText=page8ContractText.replace(/\s+/g," ");
const hasVioletTarget=page8ExplainerText.includes("Violet terrain is a role-aware editorial energy target")&&page8ExplainerText.includes("not a new audio render");
const hasWithheldTarget=page8ExplainerText.includes("No violet target is drawn because the measured section evidence does not support a defensible role-aware adjustment");
if(!page8ExplainerText.includes("Blue terrain tracks the uploaded master")||!page8ExplainerText.includes("measured relative RMS energy over time")||!page8ExplainerText.includes("Gold markers show stronger measured energy carry-through between sections")||!page8ExplainerText.includes("not listener retention")||hasVioletTarget===hasWithheldTarget)throw new Error("Page 8 must accurately explain either the evidence-backed violet target or why that target was withheld, while distinguishing signal energy continuity from audience retention.");
if(hasVioletTarget&&!page8Normalized.includes("EDITORIAL ENERGY TARGET"))throw new Error("Page 8 describes a violet target that is not present in the chart.");
if(hasWithheldTarget&&page8Normalized.includes("EDITORIAL ENERGY TARGET"))throw new Error("Page 8 shows a violet target despite withholding the proposal.");
if(!page8ExplainerText.includes("HOW TO READ THIS VIEW")||!page8ExplainerText.includes("Unlabelled spans remain unclassified")||!page8ContractText.includes("4:08"))throw new Error("Page 8 explanation/duration check failed (heading="+page8ExplainerText.includes("HOW TO READ THIS VIEW")+", unlabelled="+page8ExplainerText.includes("Unlabelled spans remain unclassified")+", fullDuration="+page8ContractText.includes("4:08")+"); extracted page text: "+page8ContractText.replace(/\s+/g," ").slice(0,2600));
process.stdout.write("Human Nature page 3 and page 8: rasterised at 130 dpi; text-box overlap and section-label checks passed.\n");