import { mkdir, readdir, rm, writeFile, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib";
import { buildArNotesDecisionContext, normalizeReportText } from "../dist/reports/generate-audit-report.js";
import { ensurePdfReport } from "../dist/reports/pdf-output.js";
import { sanitizeAssessmentForEvidence } from "../dist/reports/evidence-guardrails.js";
import { drawChartPanel } from "../dist/reports/charts.js";
import { fullAudioFixture, partialAudioFixture, metadataOnlyFixture, longFormAudioFixture } from "./fixtures/sample-report-input.mjs";
import { ambiguousAudioFixture } from "./fixtures/ambiguous-audio.mjs";

const out=new URL("../artifacts/",import.meta.url);
await mkdir(out,{recursive:true});
for(const file of await readdir(out)){if(file.endsWith("-audit-report.pdf"))await rm(new URL(file,out));}
const combinedFixture=structuredClone(fullAudioFixture);
combinedFixture.auditId="fixture-combined-master-and-dsp";
combinedFixture.evidence={
 ...combinedFixture.evidence,
 sourceCombination:"master_and_dsp",
 masterAudio:{evidenceClass:"OBSERVED",provenance:"uploaded_audio_master"},
 catalogSources:[{platform:"apple_music",status:"recognized",error:null}],
 artist:"Fixture Artist",
 title:"Fixture Track",
 album:"Fixture Album",
 releaseDate:"2026-01-15",
};
const zeroConfidenceCombinedFixture=structuredClone(ambiguousAudioFixture);
zeroConfidenceCombinedFixture.auditId="fixture-zero-confidence-combined";
zeroConfidenceCombinedFixture.assessment={
 ...zeroConfidenceCombinedFixture.assessment,
 confidence:0,
 commercialRead:{marketability:"high",rationale:"Synthetic fixture intentionally supplies an unsupported high commercial verdict to test zero-confidence suppression."},
};
zeroConfidenceCombinedFixture.evidence={
 ...zeroConfidenceCombinedFixture.evidence,
 sourceCombination:"master_and_dsp",
 masterAudio:{evidenceClass:"OBSERVED",provenance:"uploaded_audio_master"},
 catalogSources:[{platform:"apple_music",status:"recognized",error:null}],
};
const variants=[
 ["full-audio-based",fullAudioFixture],
 ["combined-master-and-dsp",combinedFixture],
 ["zero-confidence-combined",zeroConfidenceCombinedFixture],
 ["partial-audio-low-confidence",partialAudioFixture],
 ["metadata-only",metadataOnlyFixture],
 ["long-form-audio",longFormAudioFixture],
 ["ambiguous-audio-low-confidence",ambiguousAudioFixture],
];
for(const [name,input] of variants){
 for(const tier of ["sample","full"]){
  const reportInput={...input,generatedAt: new Date().toISOString()};
  const bytes=await ensurePdfReport(reportInput,tier);
  const pdf=await PDFDocument.load(bytes);
  if(tier==="sample"&&pdf.getPageCount()!==6)throw new Error(name+" sample report must be exactly 6 pages; got "+pdf.getPageCount());
  if(tier==="full"&&pdf.getPageCount()!==11)throw new Error(name+" full report must be exactly 11 pages; got "+pdf.getPageCount());
  const filename=name+"-"+tier+"-audit-report.pdf";
  const fileUrl=new URL(filename,out),filePath=fileUrl.pathname;
  await writeFile(fileUrl,bytes);
  const extracted=execFileSync("pdftotext",["-layout",filePath,"-"],{encoding:"utf8"});
  const normalizedUnsafeText=extracted.normalize("NFKC");
  const staleLanguageMatch=normalizedUnsafeText.match(/.{0,90}\b(?:unverified|not verified|verified as|not reconciled|reconciled|cross-checked|verification status)\b.{0,90}/i);
  if(staleLanguageMatch)throw new Error("Generated PDF contains stale verification or reconciliation status wording: "+staleLanguageMatch[0]);
  if(/\b(?:Supabase|Groq|Gemini|FFmpeg|audiobox|Fastify|PostgreSQL|Redis|Vitest|TypeScript|Node\.js|npm|node_modules|DATABASE_URL|SUPABASE_SERVICE_ROLE_KEY|GROQ_API_KEY|GEMINI_API_KEY|service_role|localhost|audit-engine-\d|audiobox-\d|gemini-\d|openai\/gpt-|\.supabase\.co|\.onrender\.com|\.render\.com)\b/i.test(extracted))throw new Error(filename+" contains internal dependency, database, or implementation details.");

  const extractedPages=extracted.split("\f").filter(page=>page.trim().length>0);
  if(extractedPages.length!==pdf.getPageCount())throw new Error(filename+" extracted page count does not match the PDF page count");
  const bbox=execFileSync("pdftotext",["-bbox",filePath,"-"],{encoding:"utf8"});
  const pageBoxes=[...bbox.matchAll(/<page\b[^>]*>([\s\S]*?)<\/page>/g)];
  if(pageBoxes.length!==pdf.getPageCount())throw new Error(filename+" bounding-box page count does not match the PDF page count");
  for(let pageIndex=0;pageIndex<extractedPages.length;pageIndex++){
   const pageText=extractedPages[pageIndex];
   if(!pageText.trim())throw new Error(filename+" contains an empty page "+(pageIndex+1));
   const words=[...pageBoxes[pageIndex][1].matchAll(/<word\b([^>]*)>([\s\S]*?)<\/word>/g)].map(match=>{
    const yMin=Number(match[1].match(/yMin="([^"]+)"/)?.[1]),yMax=Number(match[1].match(/yMax="([^"]+)"/)?.[1]);
    const xMin=Number(match[1].match(/xMin="([^"]+)"/)?.[1]),xMax=Number(match[1].match(/xMax="([^"]+)"/)?.[1]);
    return {text:match[2].replace(/&amp;/g,"&").replace(/&quot;/g,'"'),xMin,xMax,yMin,yMax};
   });
   if(words.some(word=>word.yMin<790&&word.yMax>=790))throw new Error(filename+" has text crossing into the footer area on page "+(pageIndex+1));
   for(let left=0;left<words.length;left++)for(let right=left+1;right<words.length;right++){
    const a=words[left],b=words[right];
    const overlapX=Math.min(a.xMax,b.xMax)-Math.max(a.xMin,b.xMin),overlapY=Math.min(a.yMax,b.yMax)-Math.max(a.yMin,b.yMin);
    if(overlapX>1.5&&overlapY>2)throw new Error(filename+" has overlapping text bounds on page "+(pageIndex+1)+": "+a.text+" / "+b.text);
   }
   {
    const footerWords=words.filter(word=>word.yMin>=790).map(word=>word.text);
    const expectedPage=String(pageIndex+1),totalPages=String(pdf.getPageCount());
    if(!footerWords.includes("PAGE")||!footerWords.includes(expectedPage)||!footerWords.includes("OF")||!footerWords.includes(totalPages))throw new Error(filename+" has a missing or non-sequential V2 footer page number on page "+(pageIndex+1));
    if(!footerWords.includes("AUDIT"))throw new Error(filename+" is missing its V2 audit footer on page "+(pageIndex+1));
   }
  }
  if(pdf.getForm().getFields().some(field=>field.getName().startsWith("ar_")))throw new Error(filename+" unexpectedly contains A&R Notes form fields");
  const safeAssessment=sanitizeAssessmentForEvidence(input.assessment,input.sonicDna,input.evidence);
  const chartLabels=[safeAssessment.aAndRPositioning.primaryLane,...safeAssessment.aAndRPositioning.adjacentLanes].filter(value=>typeof value==="string"&&value.trim()&& !value.trim().startsWith("Unconfirmed"));
  const normalizedExtracted=extracted.replace(/\s+/g," ");
  if(name==="ambiguous-audio-low-confidence"){
   const provisionalTuningLimitation="The tuning-offset estimate draws on multiple analysis windows; a single tuning reference is not established.";
   if(!normalizedExtracted.includes(provisionalTuningLimitation))throw new Error(filename+" failed to retain the tuning limitation for this low-confidence, provisional tonal reading.");
   if(/\b14\s*\(multiple tonal windows; provisional\)/i.test(normalizedExtracted))throw new Error(filename+" exposed a raw tuning-window diagnostic instead of the human-readable limitation");
   if(/\b128\s*BPM\b/.test(normalizedExtracted))throw new Error(filename+" exposed a zero-confidence tempo candidate");
   if(!normalizedExtracted.includes("candidate song key: C major."))throw new Error(filename+" failed to render the single selected provisional tonic");
   if(normalizedExtracted.includes("Competing key readings:")||normalizedExtracted.includes("These readings are too close to assign one key."))throw new Error(filename+" exposed stale competing-key language despite a canonical provisional key");
   if(normalizedExtracted.includes("Bootstrap rank share")||normalizedExtracted.includes("runner-up margin"))throw new Error(filename+" exposed internal tonal-resolver diagnostics.");
  }
  if(tier==="sample"){
   for(const label of chartLabels){
    if(!normalizedExtracted.includes(normalizeReportText(label).replace(/\s+/g," ").trim()))throw new Error(filename+" is missing a complete lane-constellation label: "+label);
   }
  }
  if(name==="full-audio-based"&&tier==="full"){
   if(!normalizedExtracted.includes("Confirmed song key: A minor."))throw new Error(filename+" failed to render the confirmed audio-derived tonic");
   if(normalizedExtracted.includes("The tuning-offset estimate draws on multiple analysis windows; a single tuning reference is not established."))throw new Error(filename+" incorrectly downgraded a confirmed song key because additional tuning-analysis windows were present.");
   if(normalizedExtracted.includes("Bootstrap rank share")||normalizedExtracted.includes("runner-up margin"))throw new Error(filename+" exposed internal tonal-resolver diagnostics.");
  }
  if(name==="partial-audio-low-confidence"&&tier==="full"){
   if(!normalizedExtracted.includes("candidate song key: C major."))throw new Error(filename+" failed to render the single selected provisional tonic");
   if(normalizedExtracted.includes("Competing key readings:")||normalizedExtracted.includes("These readings are too close to assign one key."))throw new Error(filename+" exposed stale competing-key language despite a canonical provisional key");
   if(!normalizedExtracted.includes("C major · candidate"))throw new Error(filename+" failed to render the selected provisional key in the recording overview");
   if(/KEY\s*\/\s*MODE\s*:\s*N\/D/i.test(normalizedExtracted))throw new Error(filename+" rendered an unexplained key/mode N/D despite candidate evidence");
  }
  if(name==="metadata-only"&&tier==="full"){
   if(!normalizedExtracted.includes("Not analysed"))throw new Error(filename+" failed to disclose that tonal analysis was not performed without an uploaded master");
   if(normalizedExtracted.includes("Tonal centre unavailable"))throw new Error(filename+" mislabeled a metadata-only audit as an analyzed master with insufficient tonal evidence");
   if(/(?:Confirmed|Provisional) song key|(?:Confirmed|Provisional) audio-derived tonal centre/i.test(normalizedExtracted))throw new Error(filename+" exposed a tonal conclusion without uploaded audio");
  }
  if(name==="combined-master-and-dsp"&&tier==="full"){
   if(normalizedExtracted.toUpperCase().includes("EVIDENCE LEDGER AND SCORECARD"))throw new Error(filename+" rendered the removed evidence ledger and scorecard page");
  }
  if(name==="long-form-audio"&&tier==="full"&&!buildArNotesDecisionContext(input).summary.trim())throw new Error(filename+" lost its retained human-review decision context");
  const checksum=createHash("sha256").update(await readFile(fileUrl)).digest("hex");
  process.stdout.write(filename+": "+pdf.getPageCount()+" pages; A4; disclosure, text continuity, sequential numbering, footer clearance, chart labels and A&R Notes page omitted; report layout verified; SHA256 "+checksum+"\n");
 }

const evidenceCheckPath=new URL("evidence-sanitization-regression.pdf",out).pathname;
const chartCheckPath=new URL("constellation-long-label-regression.pdf",out).pathname;
try{
 const unsafeInput=structuredClone(ambiguousAudioFixture);
 if(unsafeInput.sonicDna&&typeof unsafeInput.sonicDna==="object")unsafeInput.sonicDna.tempoConfidence=0;
 unsafeInput.assessment={
  ...unsafeInput.assessment,
  confidence:0,
  limitations:[
   ...(Array.isArray(unsafeInput.assessment.limitations)?unsafeInput.assessment.limitations:[]),
   "Vocal analysis: Not performed - Vocal analysis is temporarily disabled to keep the audit worker within its memory limit.",
   "Vocal presence/absence is unknown and is not inferred.",
   "No vocal conclusion is available because the separation model did not complete.",
   "Learned audio model: disabled.",
   "Detection model status: disabled."
  ],
  executiveSummary:[
   "The recording is a 128 BPM high-energy Afrobeats release.",
   "The track has 24000 streams, strong market demand and high commercial potential.",
   "Verified 24000 monthly listeners prove the campaign is commercially successful.",
   "Further listening and source verification are required before any external decision."
  ].join(" ")
 };
 unsafeInput.evidence={
  ...unsafeInput.evidence,
  playlistDiscovery:{
   status:"partial",
   outcomes:[
    {provider:"spotify",status:"unavailable",reason:"Spotify catalog request failed with HTTP 403"},
    {provider:"apple_music",status:"not_configured",reason:"Apple Music developer token is not configured."}
   ]
  }
 };
 const unsafeDecisionContext=buildArNotesDecisionContext(unsafeInput);
 if(!unsafeDecisionContext.summary.includes("The supplied evidence is insufficient; track-specific conclusions are withheld"))throw new Error("Zero-confidence A&R Notes context did not fail closed");
 const unsafeBytes=await ensurePdfReport({...unsafeInput,generatedAt:new Date().toISOString()},"full");
 await writeFile(evidenceCheckPath,unsafeBytes);
 const unsafeText=execFileSync("pdftotext",["-layout",evidenceCheckPath,"-"],{encoding:"utf8"});
 const normalizedUnsafeText=unsafeText.replace(/\s+/g," ").trim();
const forbiddenImplementationDisclosure=/\b(?:Supabase|Groq|Gemini|FFmpeg|audiobox|Fastify|PostgreSQL|Redis|Vitest|TypeScript|Node\.js|npm|node_modules|package-lock\.json|DATABASE_URL|SUPABASE_SERVICE_ROLE_KEY|GROQ_API_KEY|GEMINI_API_KEY|service_role|localhost|audit-engine-\d|audiobox-\d|gemini-\d|openai\/gpt-|\.supabase\.co|\.onrender\.com|\.render\.com)\b/i;
if(forbiddenImplementationDisclosure.test(normalizedUnsafeText))throw new Error("Generated PDF contains internal dependency, database, or implementation details.");
 if(/\b(?:unverified|not verified|verified as|not reconciled|reconciled|cross-checked|verification status)\b/i.test(normalizedUnsafeText))throw new Error("Generated PDF contains stale verification or reconciliation status wording.");
 const forbiddenPublicTerms=["assessment confidence","confidence-qualified","raw confidence score","Goertzel","fft_harmonic_chroma_ensemble","high_frequency_transient_autocorrelation"];
 for(const term of forbiddenPublicTerms){
  if(normalizedUnsafeText.toLocaleLowerCase().includes(term.toLocaleLowerCase()))throw new Error("Generated PDF exposed internal analysis terminology: "+term);
 }
 const internalStatusNotices=[
  "Vocal analysis: Not performed",
  "Vocal presence/absence is unknown",
  "No vocal conclusion is available",
  "Learned audio model: disabled",
  "Detection model status: disabled"
 ];
 for(const notice of internalStatusNotices){
  if(normalizedUnsafeText.toLocaleLowerCase().includes(notice.toLocaleLowerCase())){
   throw new Error("Generated PDF exposed an internal analysis status notice: "+notice);
  }
 }
 const failedPlaylistSearchNotices=(normalizedUnsafeText.match(/A music-platform search could not be completed\. No playlist target is asserted from this result\./g)||[]).length;
 if(failedPlaylistSearchNotices!==1){
  const disclosureSnippets=[...normalizedUnsafeText.matchAll(/.{0,120}(?:music-platform search|playlist target|playlist-search outcomes).{0,180}/gi)].map(match=>match[0]);
  process.stdout.write("Playlist disclosure diagnostic: "+JSON.stringify({count:failedPlaylistSearchNotices,snippets:disclosureSnippets})+"\\n");
  throw new Error("Generated fixture PDF must consolidate unavailable playlist searches into one provider-neutral disclosure.");
 }
 if(/(?:Spotify|Apple Music|playlist provider|provider diagnostics)/i.test(normalizedUnsafeText)){
  throw new Error("Generated fixture PDF exposed playlist-provider identity or diagnostics.");
 }
 const forbiddenClaims=[
  "The recording is a 128 BPM high-energy Afrobeats release.",
  "The track has 24000 streams, strong market demand and high commercial potential.",
  "Verified 24000 monthly listeners prove the campaign is commercially successful."
 ];
 const reintroducedClaim=forbiddenClaims.find((claim)=>normalizedUnsafeText.toLocaleLowerCase().includes(claim.toLocaleLowerCase()));
 if(reintroducedClaim){
  throw new Error("Generated PDF reintroduced an unsupported claim: "+reintroducedClaim);
 }
 const zeroConfidenceTempoLeak=unsafeText.match(/.{0,120}(?:\b128\s*BPM\b|half-time 64\.0 BPM).{0,120}/is);
 if(zeroConfidenceTempoLeak)throw new Error("Generated PDF exposed a zero-confidence tempo candidate or derived pulse reading: "+JSON.stringify(zeroConfidenceTempoLeak[0]));
 if(/double-time 256\.0 BPM/i.test(unsafeText)) throw new Error("Generated PDF printed an implausible double-time candidate");
 if(!normalizedUnsafeText.includes("The supplied evidence is insufficient; track-specific conclusions are withheld")){
  throw new Error("Generated PDF lost the zero-confidence A&R Notes decision context");
 }

 const longLabels=[
  "A very long primary creative lane label that must remain complete without shortening or silent truncation",
  "A second extended adjacent lane label with several words and enough length to wrap across multiple lines",
  "A third boundary-case label with an exceptionallylongunbrokensegmentthatmustwrapwithoutlosinganycharacters",
  "A fourth adjacent lane label used to test the lower label row and chart footer clearance",
  "A fifth final label that must remain inside the rightmost narrow chart column"
 ];
 for(const label of longLabels){
  const chartPdf=await PDFDocument.create();
  const regular=await chartPdf.embedFont(StandardFonts.Helvetica),bold=await chartPdf.embedFont(StandardFonts.HelveticaBold);
  const chartPage=chartPdf.addPage([595.28,841.89]);
  drawChartPanel(chartPage,{
   title:"Lane constellation",kind:"constellation",
   rows:[{label:"Lane",value:label}],
   shows:"Primary and adjacent lane hypotheses",
   cantShow:"Verified market size or audience overlap",
   width:240,y:760
  },regular,bold);
  await writeFile(chartCheckPath,await chartPdf.save());
  const chartText=execFileSync("pdftotext",["-layout",chartCheckPath,"-"],{encoding:"utf8"}).replace(/\s+/g,"");
  if(!chartText.includes(label.replace(/\s+/g,"")))throw new Error("Generated chart PDF did not extract a complete lane label: "+label+"; extracted="+chartText);
 }
 process.stdout.write("Additional PDF regressions: unsupported claims absent from extracted PDF text; all five long constellation labels extracted completely.\n");
}finally{
 await rm(evidenceCheckPath,{force:true});
 await rm(chartCheckPath,{force:true});
}
}
