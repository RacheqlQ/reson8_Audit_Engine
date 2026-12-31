import { describe, expect, it, vi } from "vitest";
import { adaptReportV2 } from "../src/reports/v2/adapters.js";
import { DEFAULT_GROQ_MODEL, GeminiClient, GroqClient, OllamaClient, GROQ_PROMPT_VERSION, GROQ_ASSESSMENT_TIMEOUT_MS, GEMINI_ASSESSMENT_TIMEOUT_MS, OLLAMA_ASSESSMENT_TIMEOUT_MS, type ProviderAttemptDiagnostic } from "../src/providers/groq/client.js";
import { sharedGroqTokenLimiter } from "../src/providers/token-per-minute-limiter.js";
import { clearAssessmentProviderUnavailable, getAssessmentProviderReadiness } from "../src/providers/provider-policy.js";

const long=(s:string,n=65)=>{let v=s;while(v.trim().split(/\s+/).length<n)v+=" "+s;return v;};
const p=(group:string):Record<string,unknown>=>{
 const rationale=long("The supplied evidence supports this limited assessment while important source limitations remain and require verification before any external decision.");
 switch(group){
 case "narrative":return {assessmentVersion:"3.0",executiveSummary:long("This assessment separates supplied track evidence from interpretation and general industry practice. No unsupported audience or commercial claims are made."),creativeIdentity:long("This creative identity description is a provisional interpretation of the supplied evidence and requires full listening review before external use."),strengths:[long("The source record provides a traceable identity field for this assessment."),long("The supplied evidence supports a limited and clearly bounded analysis."),long("The assessment records the outstanding verification requirements.")],risks:[long("No verified audience telemetry is present to establish demand or conversion."),long("Rights and release readiness require independent source verification.")]};
 case "positioning":return {aAndRPositioning:{primaryLane:"R&B",adjacentLanes:["Alternative R&B"],rationale},commercialRead:{marketability:"high",rationale}};
 case "release":return {releaseStrategy:{recommendation:rationale,priorities:[long("Verify master and release identity fields against authoritative source records."),long("Complete a human listening review and document time-coded observations."),long("Collect platform-native performance data before making commercial claims.")] }};
 case "evidence-score":return {evidenceGaps:[long("No verified audience telemetry or conversion evidence was supplied.")],confidence:0.5,limitations:[long("The assessment is limited to the evidence fields supplied for this request.")],scorecard:Object.fromEntries(["tempoLaneFit","rhythmicConsistency","dynamicRangeLoudness","metadataCompleteness","releaseReadiness"].map(k=>[k,{score:k==="dynamicRangeLoudness"?76:k==="metadataCompleteness"?65:k==="releaseReadiness"?55:null,rationale}])),humanListeningChecklist:["Does the opening create a clear reason to continue listening?","Can the hook be recalled after one play and which phrase carries it?","Does the vocal delivery communicate a distinctive point of view?","What feels genuinely original against verified references, and what production details should be checked?","Does the arrangement create development and payoff without excess repetition?","Can a first-time listener describe the lane without prompting, and which audible details support it?"].map(x=>long(x,8)),evidenceLabels:[{label:"INDUSTRY PRACTICE",claim:long("General release craft guidance is separate from claims about this particular recording."),source:"industry_practice"}]};
 case "production":return {productionArrangementGuidance:rationale,industryPractice:rationale,listeningChecks:[long("Check the opening and section transitions against the complete approved master."),long("Review vocal and instrumental balance across dense and sparse sections."),long("Check low-end translation and the ending on multiple playback systems."),long("Record any production observation with a time-coded reference.") ]};
 case "comparables":return {laneHypothesis:rationale,referencesToVerify:[long("Search verified releases for similar arrangement and vocal treatment."),long("Compare tempo feel and sound palette using full recordings."),long("Verify release identity and context before naming a reference.")],verificationMethod:rationale};
 case "promotion":return {promotionPlan:{preRelease:rationale,releaseWindow:rationale,postRelease:rationale,contentIdeas:[long("Create an approved performance excerpt."),long("Prepare a verified artist-story clip."),long("Develop a rights-cleared production breakdown."),long("Test an approved visual motif.")],pitchingAngles:[long("Lead with the verified musical feature that distinguishes the approved recording."),long("Connect the artist story to a specific and source-checked release reason."),long("Frame the track for a relevant lane category without implying acceptance.")],playlistCategories:["Lane-specific R&B discovery","Alternative R&B programming","Mood-led independent discovery"].map(x=>long(x,4)),industryPractice:rationale}};
 case "label-fit":return {labelPartnerFit:{partnerProfile:rationale,criteriaToDemonstrate:[long("Demonstrate a clear artist proposition with approved recordings."),long("Provide complete rights and credits information."),long("Show a consistent creative direction."),long("Document a credible release plan and responsibilities.")],diligenceBeforeContact:rationale,industryPractice:rationale}};
 case "timeline":return {executionPlan:{
  days30:"Days 1–30 — Reconcile source identity and rights. Owner: A&R role. Deliverables: dated source register and rights checklist. Evidence: provider records and clearance documents. Success measure: all fields attributed. Deadline: Day 30. Dependencies: source access. Go / hold: hold pitching until cleared.",
  days60:"Days 31–60 — Prepare internal A&R materials and research categories. Owner: A&R role. Deliverables: pitch pack and research register. Evidence: approved master, credits and dated sources. Success measure: every asset and claim approved. Deadline: Day 60. Dependencies: rights clearance and artist brief. Go / hold: activate only after approval.",
  days90:"Days 61–90 — Review attributable activity and close actions. Owner: campaign lead role. Deliverables: performance review and next-cycle decision. Evidence: dated analytics and outreach records. Success measure: all outcomes trace to sources. Deadline: Day 90. Dependencies: authorised analytics. Go / hold: decide next cycle from evidence."
 }};
 default:return {executionPlan:{days30:rationale,days60:rationale,days90:rationale}};
 }
};
function requestGroup(body:Record<string,any>):string { const payload=JSON.parse(String(body.messages?.[1]?.content ?? "{}")); return String(payload.sectionGroup ?? body.response_format?.json_schema?.name?.replace(/^ar_/, "") ?? ""); }
function fetchMock(invalid?:string){const counts=new Map<string,number>();const mock=vi.fn(async (_url:RequestInfo|URL,init?:RequestInit)=>{const body=JSON.parse(String(init?.body));const payload=JSON.parse(body.messages[1].content);const name=String(payload.sectionGroup ?? body.response_format?.json_schema?.name?.replace(/^ar_/,"") ?? "");const n=(counts.get(name)??0)+1;counts.set(name,n);const value=name===invalid&&n===1?{}:p(name);return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(value)}}]}),{status:200});});return {mock,counts};}
describe("Groq organization rate-limit telemetry", () => {
  it("records the provider's live token and request limit headers without logging response content", async () => {
    const logs: string[] = [];
    const info = vi.spyOn(console, "info").mockImplementation((...args: unknown[]) => {
      logs.push(String(args[0] ?? ""));
    });
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }],
      }), {
        status: 200,
        headers: {
          "x-ratelimit-limit-tokens": "8000",
          "x-ratelimit-remaining-tokens": "7600",
          "x-ratelimit-reset-tokens": "2.5s",
          "x-ratelimit-limit-requests": "1000",
          "x-ratelimit-remaining-requests": "999",
          "x-ratelimit-reset-requests": "1h",
        },
      });
    });
    try {
      const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
        .assess({ evidence: { artist: "Rate Limit Fixture" }, sonicDna: null });
      expect(result.assessmentVersion).toBe("3.0");
      const entries = logs.map(line => JSON.parse(line) as Record<string, unknown>)
        .filter(entry => entry.event === "rate_limit_headers");
      expect(entries).toHaveLength(9);
      expect(entries[0]).toMatchObject({
        provider: "groq", model: "test-model", group: "narrative", status: 200,
        limitTokens: "8000", remainingTokens: "7600", resetTokens: "2.5s",
        limitRequests: "1000", remainingRequests: "999", resetRequests: "1h",
      });
      expect(JSON.stringify(entries)).not.toContain("Rate Limit Fixture");
    } finally {
      info.mockRestore();
    }
  });
});

describe("Groq strict-schema compatibility recovery", () => {
  it("switches to locally validated JSON-object mode when Groq rejects strict schema with HTTP 400", async () => {
    const narrativeModes: unknown[] = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative") {
        narrativeModes.push(body.response_format);
        if (narrativeModes.length === 1) {
          return new Response(JSON.stringify({ error: { code: "invalid_request_error", message: "response_format json_schema is unsupported" } }), { status: 400 });
        }
      }
      return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });
    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Strict Schema Recovery Fixture" }, sonicDna: null });
    expect(result.assessmentVersion).toBe("3.0");
    expect(narrativeModes[0]).toMatchObject({ type: "json_schema" });
    expect(narrativeModes[1]).toEqual({ type: "json_object" });
  });
});

describe("Gemini meaning-first content validation", () => {
  it("accepts a complete 24-word production sentence when the nominal target is 25", async () => {
    let productionCalls = 0;
    let correction = "";
    const completeSentence = "Industry practice recommends checking translation across playback systems, preserving headroom, documenting processing decisions, and comparing the finished master against appropriate release references before approval.";
    expect(completeSentence.trim().split(/\s+/)).toHaveLength(24);
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "production") {
        productionCalls++;
        correction = String(payload.correction ?? "");
        if (productionCalls === 1) {
          const value = p("production");
          value.industryPractice = completeSentence;
          return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }] }), { status: 200 });
        }
      }
      return okSectionResponse(payload.sectionGroup);
    });

    const result = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Gemini Meaning First Fixture" }, sonicDna: null });

    expect(productionCalls).toBe(1);
    expect(correction).toBe("");
    expect(result.industryPractice).toBe(completeSentence);
  });

  it("accepts concise complete scorecard rationales and evidence claims for both providers", async () => {
    const rationale = "The measured groove remains consistent across analyzed sections, although a full listening review is still needed to clearly confirm perceived rhythmic stability.";
    expect(rationale.trim().split(/\s+/)).toHaveLength(22);

    for (const Provider of [GroqClient, GeminiClient]) {
      let evidenceScoreCalls = 0;
      let providerRationale = "";
      const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        const payload = JSON.parse(body.messages[1].content);
        if (payload.sectionGroup === "evidence-score") {
          evidenceScoreCalls++;
          const value = p("evidence-score") as Record<string, any>;
          for (const score of Object.values(value.scorecard) as Array<Record<string, unknown>>) {
            score.rationale = rationale;
          }
          providerRationale = value.scorecard.dynamicRangeLoudness.rationale;
          value.evidenceLabels = [{ label: "RECOGNIZED", claim: "Source identity requires verification", source: "musicbrainz" }];
          return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }] }), { status: 200 });
        }
        return okSectionResponse(payload.sectionGroup);
      });
      const client = Provider === GroqClient
        ? new GroqClient("test-groq-key", "test-model", mock as typeof fetch, async () => {})
        : new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {});
      const result = await client.assess({ evidence: { artist: "Concise Evidence Fixture" }, sonicDna: null });
      expect(evidenceScoreCalls).toBe(1);
      // The evidence guardrail intentionally replaces rhythmic scoring when no confirmed beat grid is supplied.
      // The provider accepted the concise rationale without a repair; downstream report guardrails may replace unsupported score dimensions.
      expect(providerRationale).toBe(rationale);
      expect(result.scorecard.rhythmicConsistency.rationale).toContain("Not scored:");
      expect(result.evidenceLabels[0].claim).toBe("Source identity requires verification");
    }
  });

  it("still repairs content that falls materially below the flexible quality floor", async () => {
    let narrativeCalls = 0;
    let correction = "";
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative") {
        narrativeCalls++;
        if (narrativeCalls > 1) correction = String(payload.correction ?? "");
        if (narrativeCalls === 1) {
          const value = p("narrative");
          value.creativeIdentity = Array.from({ length: 27 }, (_, index) => "identity" + index).join(" ");
          return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }] }), { status: 200 });
        }
      }
      return okSectionResponse(payload.sectionGroup);
    });

    const result = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Gemini Narrative Repair Fixture" }, sonicDna: null });

    expect(narrativeCalls).toBe(2);
    expect(correction).toContain("creativeIdentity");
    expect(result.creativeIdentity.trim().split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(35);
  });
});

describe("GroqClient section groups",()=>{
 it("allows evidence-variable SWOT counts without triggering minimum-count retries",async()=>{
  let narrativeCalls=0;
  const narrativePayloads:Array<Record<string,any>>=[];
  let narrativeSystem="";
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body));
   const payload=JSON.parse(body.messages[1].content);
   if(payload.sectionGroup==="narrative"){
    narrativeCalls++;
    narrativeSystem=body.messages[0].content;
    narrativePayloads.push(payload);
    if(narrativeCalls===1){
     const invalid=p("narrative");
     invalid.strengths=(invalid.strengths as string[]).slice(0,2);
     return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(invalid)}}]}),{status:200});
    }
   }
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(payload.sectionGroup))}}]}),{status:200});
  });
  const client=new GeminiClient("test-gemini-key","test-model",mock as typeof fetch,async()=>{});
  const result=await client.assess({evidence:{artist:"Fixture Artist",artistMarketContext:{positioningStatement:"Independent R&B artist developing an original repertoire and live performance identity.",audienceSegments:[{label:"Independent R&B listeners",status:"hypothesis"}]},artistDevelopmentContext:{careerStage:"Independent developing artist",artistGoals:["Develop original repertoire and build a consistent live performance proposition."],repertoire:["Original R&B recordings and live vocal performances."]}},sonicDna:null});
  expect(narrativeSystem).toContain("up to 10 distinct evidence-grounded strengths");
  expect(narrativeSystem).toContain("up to 10 distinct evidence-grounded risks");
  expect(narrativeSystem).toContain("return fewer when evidence supports fewer");
  expect(narrativeSystem).toContain("Never pad");
  expect(narrativeCalls).toBe(1);
  expect(narrativePayloads[0].correction).toBeNull();
  expect(result.strengths).toHaveLength(2);
 });
 it("accepts empty SWOT arrays when no findings are supported",async()=>{
  let narrativeSystem="";
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body));
   const payload=JSON.parse(body.messages[1].content);
   const response=p(payload.sectionGroup);
   if(payload.sectionGroup==="narrative"){
    narrativeSystem=body.messages[0].content;
    response.strengths=[];
    response.risks=[];
   }
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(response)}}]}),{status:200});
  });
  const client=new GeminiClient("test-gemini-key","test-model",mock as typeof fetch,async()=>{});
  const result=await client.assess({evidence:{artist:"Fixture Artist",artistDevelopmentContext:{careerStage:"Independent developing artist",artistGoals:["Develop a distinctive original repertoire and build live performance capability."],repertoire:["Original R&B recordings and live vocal performances."]},artistMarketContext:{positioningStatement:"Independent R&B artist developing an original live-led repertoire.",audienceSegments:[{label:"Independent R&B listeners",status:"hypothesis"}]}},sonicDna:null});
  expect(narrativeSystem).toContain("return an empty list when none are supportable");
  expect(result.strengths).toEqual([]);
  expect(result.risks).toEqual([]);
 });
 it("gives Gemini a larger fallback window while the shared stage deadline remains authoritative",()=>{
  expect(GROQ_ASSESSMENT_TIMEOUT_MS).toBe(6*60_000);
  expect(GEMINI_ASSESSMENT_TIMEOUT_MS).toBe(8*60_000);
  expect(GEMINI_ASSESSMENT_TIMEOUT_MS).toBeGreaterThan(3*60_000);
  expect(OLLAMA_ASSESSMENT_TIMEOUT_MS).toBe(2*60_000);
  // Provider windows are per-provider ceilings, not additive stage allowances.
  // process-audit-job aborts the whole chain at the shared 15-minute deadline.
  expect(GROQ_ASSESSMENT_TIMEOUT_MS).toBeLessThanOrEqual(15*60_000);
  expect(GEMINI_ASSESSMENT_TIMEOUT_MS).toBeLessThanOrEqual(15*60_000);
  expect(OLLAMA_ASSESSMENT_TIMEOUT_MS).toBeLessThan(15*60_000);
 });
 it("uses the bounded provider-specific deadline defaults",async()=>{
  const groqController=new AbortController();
  const groqFetch=vi.fn(async()=>{groqController.abort();throw new Error("captured");});
  await expect(new GroqClient("groq-key",undefined,groqFetch as typeof fetch).assess({evidence:{},sonicDna:null},groqController.signal)).rejects.toThrow("captured");
  const geminiController=new AbortController();
  const geminiFetch=vi.fn(async()=>{geminiController.abort();throw new Error("captured");});
  await expect(new GeminiClient("gemini-key",undefined,geminiFetch as typeof fetch).assess({evidence:{},sonicDna:null},geminiController.signal)).rejects.toThrow("captured");
  const ollamaController=new AbortController();
  const ollamaFetch=vi.fn(async()=>{ollamaController.abort();throw new Error("captured");});
  await expect(new OllamaClient("ollama-key",undefined,ollamaFetch as typeof fetch).assess({evidence:{},sonicDna:null},ollamaController.signal)).rejects.toThrow("captured");
 });
 it("removes high-volume Sonic DNA diagnostic arrays from repeated Groq prompts while preserving useful measurements",async()=>{
  const {mock}=fetchMock();
  const sonicDna={
   provenance:"uploaded_audio_master",evidenceClass:"OBSERVED",bpm:95,tempoConfidence:0.82,
   key:"A",mode:"minor",moodTags:["Moderate Energy","Bright Timbre"],
   rhythmFeatures:{
    status:"measured",bpm:95,confidence:0.82,method:"high_frequency_transient_autocorrelation",
    candidateBpms:[95,63,76],candidateScores:[{bpm:95,score:0.35}],
    onsetEnvelope:Array.from({length:128},(_,index)=>index/128),
    beatTimesSeconds:Array.from({length:512},(_,index)=>index*0.32),
    downbeatCandidateTimesSeconds:Array.from({length:128},(_,index)=>index*1.28),
    beatGridStatus:"tentative",abstentionReason:null,
   },
   harmonicFeatures:{
    status:"measured",key:"A",mode:"minor",confidence:0.71,segmentAgreement:0.62,
    tuningCents:1.2,analysisWindows:8,fftButterflyCount:1000,
    segmentChroma:Array.from({length:8},()=>Array.from({length:12},(_,index)=>index/12)),
   },
  };
  const client=new GroqClient("test-key","test-model",mock as typeof fetch);
  await client.assess({evidence:{artist:"Fixture Artist",rawProviderPayload:{huge:Array(100).fill("provider-only payload")},catalogId:"private-id"},sonicDna});
  const payloads=mock.mock.calls.map(call=>{
   const body=JSON.parse(String(call[1]?.body));
   return JSON.parse(body.messages[1].content);
  });
  const narrative=payloads.find(payload=>payload.sectionGroup==="narrative");
  const evidenceScore=payloads.find(payload=>payload.sectionGroup==="evidence-score");
  expect(narrative.evidence).toMatchObject({artist:"Fixture Artist"});
  expect(narrative.evidence).not.toHaveProperty("rawProviderPayload");
  expect(narrative.evidence).not.toHaveProperty("catalogId");
  expect(evidenceScore.sonicDna).toMatchObject({
   provenance:"uploaded_audio_master",bpm:95,tempoConfidence:0.82,key:"A",mode:"minor",
   rhythmFeatures:{status:"measured",bpm:95,confidence:0.82,candidateBpms:[95,63,76]},
   harmonicFeatures:{status:"measured",key:"A",mode:"minor",segmentAgreement:0.62},
  });
  expect(evidenceScore.sonicDna.rhythmFeatures).not.toHaveProperty("onsetEnvelope");
  expect(evidenceScore.sonicDna.rhythmFeatures).not.toHaveProperty("beatTimesSeconds");
  expect(evidenceScore.sonicDna.rhythmFeatures).not.toHaveProperty("downbeatCandidateTimesSeconds");
  expect(evidenceScore.sonicDna.harmonicFeatures).not.toHaveProperty("segmentChroma");
  expect(JSON.stringify(evidenceScore.sonicDna).length).toBeLessThan(JSON.stringify(sonicDna).length * 0.7);
  expect(mock.mock.calls).toHaveLength(9);
  expect(narrative.sonicDna).not.toHaveProperty("rhythmFeatures");
  expect(narrative.sonicDna).not.toHaveProperty("harmonicFeatures");
  expect(payloads.find(payload=>payload.sectionGroup==="production").sonicDna).toHaveProperty("rhythmFeatures");
 });

 it("projects Sonic DNA and catalog metadata to the assessment section that can use them", async () => {
  const sonicDna = {
   provenance:"uploaded_audio_master", evidenceClass:"OBSERVED", bpm:95, tempoConfidence:0.82,
   key:"A", mode:"minor", keyConfidence:0.91, keyCandidates:[{key:"A",mode:"minor",score:0.88}],
   moodTags:["Moderate Energy"], genreContext:["Contemporary R&B"],
   limitations:["Tempo confidence is provisional pending listening review."],
   tonalResolution:{status:"CONFIRMED",tonic:"A",mode:"minor",candidates:[{tonic:"A",mode:"minor",score:0.88}]},
   vocalArrangementAnalysis:{status:"analyzed",sections:[{label:"verse",startSeconds:0,endSeconds:12}]},
   genreClassification:{primaryGenre:"R&B"},
   rhythmFeatures:{status:"measured",bpm:95,onsetEnvelope:Array(100).fill(0.1)},
   harmonicFeatures:{status:"measured",key:"A",segmentChroma:Array(100).fill(0.1)},
   acousticFeatureProfile:{predictions:{energy:{status:"provisional",score:62}}},
   vocalFeatures:{status:"analyzed",activity:0.7},
   vocalArrangementAnalysis:{status:"analyzed",sections:[{label:"verse",startSeconds:0,endSeconds:12}]},
   dynamicRangeDb:8.2, rmsLevelDbfs:-12, sampleRate:44100, channels:2,
   privateRawWaveform:Array(1000).fill(0.2),
  };
  const catalogMetadata={apple_music:{title:"Track",isrc:"USAAA2600001"},spotify:{artist:"Artist"}};
  const {mock}=fetchMock();
  const client=new GroqClient("test-key","test-model",mock as typeof fetch);
  await client.assess({evidence:{artist:"Artist",title:"Track",releaseDate:"1982-11-30",sourceProviders:["musicbrainz","tidal"],fieldProvenance:{releaseDate:{source:"tidal",status:"recognized"}},rightsStatus:{status:"unverified"},releaseStatus:{status:"released",releaseDate:"1982-11-30"}},sonicDna,catalogMetadata});
  const payloads=mock.mock.calls.map(call=>{
   const body=JSON.parse(String(call[1]?.body));
   return JSON.parse(body.messages[1].content);
  });
  const byGroup=new Map(payloads.map(payload=>[payload.sectionGroup,payload]));
  const evidence=byGroup.get("evidence-score") as Record<string,any>;
  expect(evidence.sonicDna).toMatchObject({
   rhythmFeatures:{status:"measured",bpm:95},
   harmonicFeatures:{status:"measured",key:"A"},
   keyCandidates:[{key:"A",mode:"minor",score:0.88}],
   moodTags:["Moderate Energy"], genreContext:["Contemporary R&B"],
   limitations:["Tempo confidence is provisional pending listening review."],
   tonalResolution:{status:"CONFIRMED",tonic:"A",mode:"minor"},
   vocalFeatures:{status:"analyzed",activity:0.7},
   dynamicRangeDb:8.2, sampleRate:44100,
  });
  expect(evidence.sonicDna).not.toHaveProperty("privateRawWaveform");
  // Large acoustic descriptor distributions and arrangement timelines remain in
  // canonical Sonic DNA, but are not duplicated into the evidence-score prompt.
  expect(evidence.sonicDna).not.toHaveProperty("acousticFeatureProfile");
  expect(evidence.sonicDna).not.toHaveProperty("vocalArrangementAnalysis");
  expect(evidence.sonicDna.vocalFeatures).toMatchObject({status:"analyzed",activity:0.7});
  expect(evidence.catalogMetadata).toEqual(catalogMetadata);
  const release=byGroup.get("release") as Record<string,any>;
  // Release strategy must use artist/release/rights evidence, never audio diagnostics.
  expect(release.sonicDna).toBeNull();
  expect(release.evidence).toMatchObject({artist:"Artist",title:"Track",rightsStatus:{status:"unverified"}});
  expect(release.evidence).toHaveProperty("releaseStatus");
  const timeline=byGroup.get("timeline") as Record<string,any>;
  // Timeline is a market-strategy deliverable and must not receive Sonic DNA.
  expect(timeline.sonicDna).toBeNull();
  expect(timeline.catalogMetadata).toBeNull();
  const production=byGroup.get("production") as Record<string,any>;
  expect(production.sonicDna).toHaveProperty("rhythmFeatures");
  expect(production.sonicDna).toHaveProperty("vocalFeatures");
  expect(production.catalogMetadata).toBeNull();
 });
 it("records sanitized provider attempt diagnostics without prompt or credential material",async()=>{
  const {mock}=fetchMock();
  const attempts:Array<Record<string,unknown>>=[];
  const client=new GroqClient("secret-test-key","test-model",mock as typeof fetch);
  await client.assess({evidence:{privatePrompt:"do not persist"},sonicDna:null,recordProviderAttempt:async(attempt)=>{attempts.push(attempt);}});
  expect(attempts).toHaveLength(9);
  expect(attempts[0]).toMatchObject({provider:"groq",model:"test-model",status:200,errorType:"none",retryable:false,attempt:1});
  expect(JSON.stringify(attempts)).not.toContain("secret-test-key");
  expect(JSON.stringify(attempts)).not.toContain("privatePrompt");
 });
 it("uses the current Gemini Flash Lite model and OpenAI-compatible JSON contract",async()=>{
  let capturedUrl="";
  let capturedInit:RequestInit|undefined;
  const controller=new AbortController();
  const mock=vi.fn(async (url:RequestInfo|URL,init?:RequestInit)=>{
   capturedUrl=String(url);capturedInit=init;controller.abort();throw new Error("test-stop-after-request-capture");
  });
  const client=new GeminiClient("test-gemini-key",undefined,mock as typeof fetch);
  await expect(client.assess({evidence:{},sonicDna:null},controller.signal)).rejects.toThrow("test-stop-after-request-capture");
  const body=JSON.parse(String(capturedInit?.body));
  expect(capturedUrl).toContain("/v1beta/openai/chat/completions");
  expect((capturedInit?.headers as Record<string,string>).authorization).toBe("Bearer test-gemini-key");
  expect(body.model).toBe("gemini-3.5-flash-lite");
  expect(body.response_format).toEqual({type:"json_object"});
  expect(JSON.stringify(body.messages[0].content)).toContain("outputSchema");
 });
 it("passes the completion-token budget on every Groq request",async()=>{
  const {mock}=fetchMock();
  const client=new GroqClient("test-key","test-model",mock as typeof fetch);
  await client.assess({evidence:{},sonicDna:null});
  for(const call of mock.mock.calls){
   const body=JSON.parse(String(call[1]?.body));
   const estimatedInputBytes=Math.ceil(new TextEncoder().encode(JSON.stringify({messages:body.messages,response_format:body.response_format})).length/2)+256;
   expect(body.max_completion_tokens).toBeGreaterThanOrEqual(256);
   expect(body.max_completion_tokens).toBeLessThanOrEqual(2000);
   expect(estimatedInputBytes+body.max_completion_tokens).toBeLessThanOrEqual(8000);
  }
 });
 it("keeps production-shaped assessment evidence under the Groq 8,000-token request ceiling",async()=>{
  const evidence={
   auditType:"full_a_and_r",artist:"Fixture Artist",title:"Evidence-rich single release",
   releaseDate:"2026-10-18",label:"Independent",isrc:"USAAA2600001",upc:"198765432109",
   genres:["Contemporary R&B","Alternative R&B"],
   sourceProviders:["musicbrainz","spotify","apple_music","youtube"],
   fieldProvenance:Object.fromEntries(Array.from({length:14},(_,index)=>["field"+index,{
    source:["musicbrainz","spotify","apple_music"][index%3],
    status:"recognized",confidence:0.82,detail:"Provider-returned identity and release evidence retained for reconciliation."
   }])),
   identity:{artist:"Fixture Artist",title:"Evidence-rich single release",isrc:"USAAA2600001",matchStatus:"reconciled"},
   reconciliation:{status:"partial",conflicts:["Release date differs between two provider records."],matchedFields:["artist","title","isrc"]},
   genreClassification:{genres:["Contemporary R&B"],primaryGenre:"Contemporary R&B",abstained:false},
   catalogSources:["musicbrainz","spotify","apple_music"],
   commercialEvidence:{status:"not_supplied",reason:"No authenticated platform analytics were connected."},
   commercialPerformance:{streams:null,saveRate:null,source:"not_supplied"},
   audienceTelemetry:{status:"unavailable",platformsChecked:["spotify","youtube"]},
   rightsStatus:{status:"unverified",notes:"Independent rights documentation is required."},
   releaseStatus:{status:"released",releaseDate:"2026-10-18"}
  };
  const sonicDna={
   provenance:"uploaded_audio_master",evidenceClass:"OBSERVED",analysisVersion:"sonic-dna-v1",
   sourceProviders:["essentia","musicbrainz"],confidence:0.82,warnings:["Mood descriptors remain provisional."],
   bpm:95,tempoConfidence:0.82,key:"A",mode:"minor",moodTags:["Moderate Energy"],
   genreTags:["Contemporary R&B"],genreContext:["Contemporary R&B"],
   limitations:["Tempo confidence is provisional pending human listening review."],
   keyCandidates:[{key:"A",mode:"minor",score:0.88}],
   genreClassification:{primaryGenre:"Contemporary R&B",genres:["Contemporary R&B"],abstained:false},
   tonalResolution:{status:"CONFIRMED",tonic:"A",mode:"minor",confidence:0.88},
   rhythmFeatures:{status:"measured",bpm:95,confidence:0.82,candidateBpms:[95,63,76],windowConsensus:0.78},
   harmonicFeatures:{status:"measured",key:"A",mode:"minor",confidence:0.88,segmentAgreement:0.82},
   acousticFeatureProfile:{predictions:{mood:{status:"provisional",labels:["reflective"]},energy:{status:"provisional",score:62}}},
   vocalFeatures:{status:"analyzed",activity:0.7,pitchMedianHz:184},
   dynamicRangeDb:8.2,rmsLevelDbfs:-12,sampleRate:44100,channels:2,durationSeconds:198
  };
  const catalogMetadata={
   musicbrainz:{status:"matched",artistCredit:"Fixture Artist",recordingTitle:"Evidence-rich single release",releaseDate:"2026-10-18"},
   spotify:{status:"matched",artist:"Fixture Artist",track:"Evidence-rich single release",isrc:"USAAA2600001"},
   apple_music:{status:"matched",artist:"Fixture Artist",title:"Evidence-rich single release"},
   youtube:{status:"checked",officialArtistChannel:true},
   reconciliation:{status:"partial",conflicts:["Release date requires manual verification."]}
  };
  const {mock}=fetchMock();
  const evidenceScorePayloads:Array<Record<string,any>>=[];
  mock.mockImplementation(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body));
   const payload=JSON.parse(body.messages[1].content);
   if(payload.sectionGroup==="evidence-score") evidenceScorePayloads.push(payload);
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(payload.sectionGroup))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch);
  await client.assess({evidence,sonicDna,catalogMetadata});
  expect(mock).toHaveBeenCalledTimes(9);
  expect(evidenceScorePayloads).toHaveLength(1);
  expect(evidenceScorePayloads[0].evidence).toMatchObject({
   sourceProviders:["musicbrainz","spotify","apple_music","youtube"],
   genreClassification:{primaryGenre:"Contemporary R&B",genres:["Contemporary R&B"]}
  });
  expect(evidenceScorePayloads[0].evidence).not.toHaveProperty("genres");
  expect(evidenceScorePayloads[0].evidence).not.toHaveProperty("catalogSources");
  expect(evidenceScorePayloads[0].evidence).toMatchObject({
   identity:{artist:"Fixture Artist",isrc:"USAAA2600001"},
   reconciliation:{status:"partial"},
   fieldProvenance:expect.objectContaining({field0:expect.objectContaining({source:"musicbrainz"})})
  });
  expect(evidenceScorePayloads[0].catalogMetadata).toBeNull();
  for(const call of mock.mock.calls){
   const body=JSON.parse(String(call[1]?.body));
   const estimatedInputTokens=Math.ceil(new TextEncoder().encode(JSON.stringify({messages:body.messages,response_format:body.response_format})).length/2)+256;
   expect(estimatedInputTokens).toBeGreaterThan(256);
   expect(body.max_completion_tokens).toBeGreaterThanOrEqual(256);
   expect(estimatedInputTokens+body.max_completion_tokens).toBeLessThanOrEqual(8000);
  }
 });
 it("bounds oversized catalog metadata before sending a Groq request",async()=>{
  const oversizedCatalog=Object.fromEntries(Array.from({length:40},(_,index)=>[
   "provider"+index,"catalog evidence detail ".repeat(60)
  ]));
  const {mock}=fetchMock();
  const payloads:Array<Record<string,any>>=[];
  mock.mockImplementation(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body));
   const payload=JSON.parse(body.messages[1].content);
   if(payload.sectionGroup==="narrative")payloads.push(payload);
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(payload.sectionGroup))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch,async()=>{});
  await client.assess({
   evidence:{artist:"Fixture Artist",title:"Oversized metadata fixture"},
   sonicDna:null,catalogMetadata:oversizedCatalog
  });
  expect(mock).toHaveBeenCalledTimes(9);
  expect(payloads).toHaveLength(1);
  expect(Object.keys(payloads[0].catalogMetadata)).toHaveLength(1);
  expect(payloads[0].catalogMetadata.provider0.length).toBeLessThanOrEqual(212);
 });
 it("keeps Gemini and Ollama module output budgets independent of Groq's TPM ceiling",async()=>{
  const identity=Object.fromEntries(Array.from({length:20},(_,index)=>["sourceField"+index,"verified source provenance detail ".repeat(25)]));
  for(const provider of ["gemini","ollama"] as const){
   const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
    const body=JSON.parse(String(init?.body));
    const payload=JSON.parse(body.messages[1].content);
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(payload.sectionGroup))}}]}),{status:200});
   });
   const client=provider==="gemini"
    ? new GeminiClient("test-gemini-key","test-model",mock as typeof fetch,async()=>{})
    : new OllamaClient("test-ollama-key","test-model",mock as typeof fetch,async()=>{});
   await client.assess({evidence:{identity},sonicDna:null});
   const evidenceScoreCall=mock.mock.calls.find(call=>{
    const body=JSON.parse(String(call[1]?.body));
    return JSON.parse(body.messages[1].content).sectionGroup==="evidence-score";
   });
   expect(evidenceScoreCall).toBeDefined();
   const evidenceScoreBody=JSON.parse(String(evidenceScoreCall?.[1]?.body));
   expect(evidenceScoreBody.max_tokens).toBe(1000);
  }
 });
 it("classifies exhausted Groq JSON-schema rejection as malformed output",async()=>{
  const mock=vi.fn(async()=>new Response(JSON.stringify({error:{message:"Failed to validate JSON",code:"json_validate_failed"}}),{status:400}));
  const client=new GroqClient("test-key","test-model",mock as typeof fetch,async()=>{});
  await expect(client.assess({evidence:{},sonicDna:null})).rejects.toThrow("json_validate_failed:");
  // One strict attempt, then bounded JSON-object and prompt-only recovery.
  expect(mock).toHaveBeenCalledTimes(5);
 });
 it("treats HTTP 413 as permanent and never retries the same request payload",async()=>{
  let calls=0;
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body)),group=requestGroup(body);
   if(group==="narrative"&&calls++===0)return new Response(JSON.stringify({error:{message:"Request too large for model in organization on tokens per minute (TPM): Limit 8000, Requested 8289."}}),{status:413});
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(group))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch,async()=>{});
  await expect(client.assess({evidence:{},sonicDna:null})).rejects.toThrow("GROQ_REQUEST_TOO_LARGE");
  expect(calls).toBe(1);
  expect(mock).toHaveBeenCalledTimes(1);
 });
 it("fails fast on a Groq tokens-per-day limit without sleeping or retrying",async()=>{
  let calls=0;const sleeps:number[]=[];
  const mock=vi.fn(async()=>{calls++;return new Response(JSON.stringify({error:{message:"Rate limit reached: tokens per day (TPD) limit exceeded. Try again tomorrow."}}),{status:429});});
  const client=new GroqClient("test-key","test-model",mock as typeof fetch,async(ms)=>{sleeps.push(ms);});
  await expect(client.assess({evidence:{},sonicDna:null})).rejects.toThrow("AI capacity reached for now, please try again later");
  expect(calls).toBe(1);expect(sleeps).toEqual([]);
 });
 it("resumes validated completed section groups without another provider request",async()=>{
  const saved:string[]=[];const requested:string[]=[];
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body)),group=requestGroup(body);
   requested.push(group);
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(group))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch,async()=>{});
  await client.assess({
   evidence:{},sonicDna:null,
   loadCompletedSectionGroup:async(group)=>group==="narrative"?p("narrative"):null,
   saveCompletedSectionGroup:async(group)=>{saved.push(group);},
  });
  expect(requested).not.toContain("narrative");
  expect(requested).toHaveLength(8);
  expect(saved).toHaveLength(8);
 });
 it("requests and validates all nine Zod section groups with evidence guardrails",async()=>{
  let active=0,maxActive=0;
  const {mock:baseMock}=fetchMock();
  const mock=vi.fn(async(url:RequestInfo|URL,init?:RequestInit)=>{
    active++;maxActive=Math.max(maxActive,active);
    await Promise.resolve();
    const result=await (baseMock as typeof fetch)(url,init);
    active--;return result;
  });
  const client=new GroqClient("test-key",undefined,mock as typeof fetch,async()=>{});
  const result=await client.assess({evidence:{artist:"Fixture Artist",artistDevelopmentContext:{careerStage:"Independent developing artist",artistGoals:["Develop a distinctive original repertoire and build live performance capability."],repertoire:["Original R&B recordings and live vocal performances."]},artistMarketContext:{positioningStatement:"Independent R&B artist developing an original live-led repertoire.",audienceSegments:[{label:"Independent R&B listeners",status:"hypothesis"}]}},sonicDna:null});
  expect(mock).toHaveBeenCalledTimes(9);expect(maxActive).toBe(1);expect(result.scorecard.tempoLaneFit.score).toBeNull();expect(result.scorecard.dynamicRangeLoudness.score).toBeNull();expect(result.commercialRead.marketability).toBe("undetermined");expect(result.scorecard.metadataCompleteness.score).toBeNull();expect(result.scorecard.releaseReadiness.score).toBeNull();
  expect(result.evidenceLabels[0].label).toBe("INDUSTRY PRACTICE");expect(result.humanListeningChecklist.length).toBeGreaterThanOrEqual(5);
  expect(result.productionArrangementGuidance).toBeTruthy();expect(result.promotionPlan.playlistCategories.length).toBeGreaterThanOrEqual(3);expect(result.promotionPlan.pitchingAngles.length).toBeGreaterThanOrEqual(3);
  expect(result.generationProvenance).toMatchObject({provider:"groq",model:DEFAULT_GROQ_MODEL,promptVersion:GROQ_PROMPT_VERSION});expect(result.generationProvenance.fieldGroups.executiveSummary).toBe("narrative");expect(result.generationProvenance.fieldGroups.scorecard).toBe("evidence-score");expect(result.generationProvenance.fieldGroups.executionPlan).toBe("timeline");expect(Number.isNaN(Date.parse(result.generationProvenance.generatedAt))).toBe(false);
  for(const call of mock.mock.calls){const body=JSON.parse(String(call[1]?.body));const payload=JSON.parse(body.messages[1].content);expect(body.model).toBe(DEFAULT_GROQ_MODEL);expect(body.response_format.type).toBe(["production","evidence-score"].includes(payload.sectionGroup)?"json_object":"json_schema");expect(body.messages[0].content.toLowerCase()).toContain("never invent streams");expect(body.messages[0].content).toContain("REPORT SPACE POLICY");expect(payload.reasoningContract).toContain("DETECT→RECONCILE→INTERPRET→DECIDE→REPORT");expect(body.messages[0].content).toContain("Apply the reasoningContract supplied in the assessment payload in its stated order.");expect(JSON.stringify(body.messages)).toContain("DETECT→RECONCILE→INTERPRET→DECIDE→REPORT");expect(JSON.stringify(body.messages)).toContain("Boundaries do not prove roles");expect(JSON.stringify(body.messages)).toContain("Confidence is not probability without independent rights-cleared validation");expect(body.messages[0].content).toContain("CROSS-GENRE / CROSS-CULTURAL ADAPTATION");expect(body.messages[0].content).toContain("no default Western-market bias");expect(body.messages[0].content).toContain("Never infer ethnicity, nationality, religion, gender, heritage or cultural belonging from an artist name");expect(body.messages[0].content).toContain("six-page Sample, eleven-page Full Report and 8,000-token ceiling are fixed");if(payload.sectionGroup==="release"){expect(body.messages[0].content).toContain("press and DSP pitch angles in pitchingAngles");expect(body.messages[0].content).toContain("executionPlan");expect(body.messages[0].content).toContain("Do not invent new report sections");}if(payload.sectionGroup==="promotion"){expect(body.messages[0].content).toContain("existing Promotion and campaign strategy page");expect(body.messages[0].content).toContain("visual direction");expect(body.messages[0].content).toContain("playlistCategories");}expect(body.messages[1].content).toContain(GROQ_PROMPT_VERSION);}
 });
 it("leaves metadata and release scores null when identity evidence is absent",async()=>{
  const {mock}=fetchMock();const client=new GroqClient("test-key","test-model",mock as typeof fetch);
  const result=await client.assess({evidence:{},sonicDna:null});
  expect(result.scorecard.metadataCompleteness.score).toBeNull();expect(result.scorecard.releaseReadiness.score).toBeNull();
 });
 it("withholds technical delivery-readiness scoring without destination-specific targets",async()=>{
  const {mock}=fetchMock();const client=new GroqClient("test-key","test-model",mock as typeof fetch);
  const result=await client.assess({evidence:{},sonicDna:{provenance:"uploaded_audio_master",bpm:96,dynamicRangeDb:8.4,rmsLevelDbfs:-12.0}});
  expect(result.scorecard.dynamicRangeLoudness.score).toBeNull();
  expect(result.scorecard.dynamicRangeLoudness.rationale).toContain("destination-specific");
 });
 it("retries a section once after schema validation fails",async()=>{const {mock,counts}=fetchMock("production");const client=new GroqClient("test-key","test-model",mock as typeof fetch);await client.assess({evidence:{},sonicDna:null});expect(counts.get("production")).toBe(2);expect(mock).toHaveBeenCalledTimes(10);});
 it("gives evidence-score word-count failures an explicit repair instruction",async()=>{
  let evidenceScoreCalls=0;
  const evidenceScorePrompts:string[]=[];
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body)),group=requestGroup(body);
   if(group==="evidence-score"){
    evidenceScorePrompts.push(body.messages[0].content+"\\n"+body.messages[1].content);
    evidenceScoreCalls++;
    if(evidenceScoreCalls===1){
     const invalid={...p(group),evidenceGaps:["Missing audience performance evidence from current accounts"]};
     return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(invalid)}}]}),{status:200});
    }
   }
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(group))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch);
  await client.assess({evidence:{},sonicDna:null});
  expect(evidenceScoreCalls).toBe(2);
  expect(evidenceScorePrompts[0]).toContain("evidenceGaps>=1 items, each>=8 words");
  expect(evidenceScorePrompts[1]).toContain("evidenceGaps[0] must contain at least 8 words");
 });
 it("accepts concise production guidance without a padding retry",async()=>{
  const counts=new Map<string,number>();
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body)),group=requestGroup(body);
   const n=(counts.get(group)??0)+1;counts.set(group,n);let value=p(group);
   if(group==="production"&&n===1)value={...p(group),productionArrangementGuidance:"Preserve the vocal lead above the measured low-frequency foundation, then audition the final transition on the master before committing any arrangement change."};
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(value)}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch);
  await client.assess({evidence:{},sonicDna:null});
  expect(counts.get("production")).toBe(1);
 });
 it("accepts concise rhythm rationale without a padding retry",async()=>{
  const minimum=["Rhythmic","consistency","requires","uploaded-master","timing","measurements","before","a","reliable","assessment","can","be","made","about","this","recording's","groove","stability","and","temporal"].join(" ");
  expect(minimum.trim().split(/\s+/)).toHaveLength(20);
  let evidenceScoreCalls=0;
  const prompts:string[]=[];
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body)),group=requestGroup(body);
   let value=p(group);
   if(group==="evidence-score"){
    evidenceScoreCalls++;
    prompts.push(body.messages[0].content+"\n"+body.messages[1].content);
    const rationale=evidenceScoreCalls===1?"Timing evidence is incomplete and cannot support a reliable judgment about groove stability.":minimum;
    const base=p(group) as any;
    value={...base,scorecard:{...base.scorecard,rhythmicConsistency:{...base.scorecard.rhythmicConsistency,rationale}}};
   }
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(value)}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch);
  const result=await client.assess({evidence:{},sonicDna:{provenance:"uploaded_audio_master",bpm:120,tempoConfidence:0.8}});
  expect(evidenceScoreCalls).toBe(1);
  expect(prompts[0]).toContain("scorecard.rhythmicConsistency.rationale");
  expect(prompts[0]).not.toContain(">=20 words");
  expect(prompts).toHaveLength(1);
  expect(result.scorecard.rhythmicConsistency.rationale.split(/\s+/).length).toBeGreaterThanOrEqual(20);
   expect(result.scorecard.rhythmicConsistency.rationale).toContain("Not scored:");
 });
 it("honours the provider retry delay in a 429 body and succeeds without losing the request",async()=>{
  let narrativeCalls=0;const sleeps:number[]=[];
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body)),group=requestGroup(body);
   if(group==="narrative"&&narrativeCalls++===0)return new Response(JSON.stringify({error:{message:"Rate limit reached. Please try again in 13.9725s."}}),{status:429});
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(group))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch,async(ms)=>{sleeps.push(ms);});
  const result=await client.assess({evidence:{},sonicDna:null});
  expect(result.assessmentVersion).toBe("3.0");expect(narrativeCalls).toBe(2);expect(sleeps[0]).toBeGreaterThanOrEqual(13973);expect(sleeps[0]).toBeLessThanOrEqual(16768);
 });
 it("retries Groq provider-side JSON schema validation failures with provider error details as correction context",async()=>{
  let evidenceScoreCalls=0;
  const prompts:string[]=[];
  const systemPrompts:string[]=[];
  const responseFormats:Array<string | undefined>=[];
  const payloads:Array<Record<string,unknown>>=[];
  const attempts:ProviderAttemptDiagnostic[]=[];
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body)),userPayload=JSON.parse(body.messages[1].content),group=userPayload.sectionGroup;
   if(group==="evidence-score"){
    evidenceScoreCalls++;
    prompts.push(body.messages[1].content);
    responseFormats.push(body.response_format?.type);
    payloads.push(userPayload);
    systemPrompts.push(body.messages[0].content);
    if(evidenceScoreCalls<=3) expect(body.response_format?.type).toBe("json_object");
    else expect(body.response_format?.type).toBeUndefined();
    if(evidenceScoreCalls<=2){
     return new Response(JSON.stringify({error:{
      message:"Failed to validate JSON. Please adjust your prompt.",
      type:"invalid_request_error",
      code:"json_validate_failed",
      failed_generation:""
     }}),{status:400});
    }
    if(evidenceScoreCalls===3){
     return new Response(JSON.stringify({choices:[{message:{content:"{}"}}]}),{status:200});
    }
   }
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(group))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch,async()=>{});
  const result=await client.assess({evidence:{artist:"Regression Artist",title:"Regression Track"},sonicDna:{provenance:"uploaded_audio_master",bpm:96},catalogMetadata:{apple_music:{title:"Regression Track",isrc:"USAAA2600001"}},recordProviderAttempt:async attempt=>{attempts.push(attempt);}});
  expect(evidenceScoreCalls).toBe(4);
  expect(prompts[1]).toContain("JSON-object output was rejected");
  expect(prompts[1]).toContain("evidenceLabels");
  expect(systemPrompts[0]).toContain("Always include the evidenceLabels array");
  expect(responseFormats).toEqual(["json_object","json_object", undefined, undefined]);
  expect(payloads[0].evidence).toEqual(payloads[1].evidence);
  expect(payloads[1].evidence).toEqual(payloads[2].evidence);
  expect(payloads[2].evidence).toEqual(payloads[3].evidence);
  expect(prompts[3]).toContain("evidenceGaps");
  expect(payloads[0].sonicDna).toEqual(payloads[2].sonicDna);
  expect(payloads[0].catalogMetadata).toEqual(payloads[2].catalogMetadata);
  expect(result.evidenceLabels).toHaveLength(1);
  expect(attempts.filter(attempt=>attempt.status===400)).toEqual(expect.arrayContaining([
   expect.objectContaining({providerErrorCode:"json_validate_failed",providerErrorType:"invalid_request_error",failureClass:"malformed_output",retryable:true}),
  ]));
 });
 it("does not retry unrelated non-transient Groq HTTP 400 errors",async()=>{
  let calls=0;
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body)),group=requestGroup(body);
   if(group==="narrative"&&calls++===0)return new Response(JSON.stringify({error:{message:"Invalid API key",code:"invalid_api_key"}}),{status:400});
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(group))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch,async()=>{});
  await expect(client.assess({evidence:{},sonicDna:null})).rejects.toThrow("Groq narrative assessment failed with HTTP 400");
  expect(calls).toBe(1);
 });
 it("exhausts structured-output recovery modes when a section remains invalid",async()=>{const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{const body=JSON.parse(String(init?.body));const group=JSON.parse(body.messages[1].content).sectionGroup;const value=group==="narrative"?{}:p(group);return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(value)}}]}),{status:200});});const client=new GroqClient("test-key","test-model",mock as typeof fetch);await expect(client.assess({evidence:{},sonicDna:null})).rejects.toThrow("failed validation after bounded recovery");expect(mock.mock.calls.filter(c=>JSON.parse(JSON.parse(String(c[1]?.body)).messages[1].content).sectionGroup==="narrative")).toHaveLength(8);});

 it("keeps playlist category JSON-schema constraints permissive and retries short category text locally",async()=>{
  let promotionCalls=0;
  const prompts:string[]=[];
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body)),group=requestGroup(body);
   if(group==="promotion"){
    promotionCalls++;
    const itemSchema=body.response_format.json_schema.schema.properties.promotionPlan.properties.playlistCategories.items;
    expect(itemSchema.minLength??0).toBeLessThanOrEqual(1);
    prompts.push(body.messages[1].content);
    const value=p(group) as any;
    if(promotionCalls===1)value.promotionPlan.playlistCategories=["R&B","Alternative R&B programming","Mood-led independent discovery"];
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(value)}}]}),{status:200});
   }
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(group))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch);
  const result=await client.assess({evidence:{artistMarketContext:{positioningStatement:"Independent alternative R&B artist developing a distinctive live-led repertoire.",audienceSegments:[{label:"Independent alternative R&B listeners",status:"hypothesis"}]},artistDevelopmentContext:{careerStage:"Independent developing artist",artistGoals:["Build a distinct creative identity through original repertoire and live performance."],repertoire:["Original alternative R&B recordings with live vocal performance."]}},sonicDna:null});
  expect(promotionCalls).toBe(2);
  expect(prompts[1]).toContain("playlistCategories[0]");
  expect(result.promotionPlan.playlistCategories[0].trim().split(/\s+/).length).toBeGreaterThanOrEqual(3);
 });

 it("parses Groq retry delays containing minutes and fractional seconds",async()=>{
  let narrativeCalls=0;const sleeps:number[]=[];
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body)),group=requestGroup(body);
   if(group==="narrative"&&narrativeCalls++===0){
    return new Response(JSON.stringify({error:{message:"Rate limit reached. Please try again in 10m26.4s."}}),{status:429});
   }
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(group))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch,async(ms)=>{sleeps.push(ms);});
  const result=await client.assess({evidence:{},sonicDna:null});
  expect(result.assessmentVersion).toBe("3.0");
  expect(narrativeCalls).toBe(2);
  expect(sleeps).toContain(150_000);
 });

 it("bounds strict-mode word-count recovery when evidenceGaps remains below eight words",async()=>{
  let evidenceScoreCalls=0;
  const prompts:string[]=[];
  const responseFormats:string[]=[];
  const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body)),group=JSON.parse(body.messages[1].content).sectionGroup;
   if(group==="evidence-score"){
    evidenceScoreCalls++;
    prompts.push(body.messages[1].content);
    responseFormats.push(body.response_format?.type);
    const invalid={...p(group),evidenceGaps:["Missing audience data"]};
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(invalid)}}]}),{status:200});
   }
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(group))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch,async()=>{});
  await expect(client.assess({evidence:{},sonicDna:null}))
   .rejects.toThrow("Groq evidence-score response failed validation after bounded recovery");
  // One initial request plus six bounded mode-preserving retries. Groq no
  // longer downgrades to json_object/prompt_only for a pure word-count miss.
  expect(evidenceScoreCalls).toBe(7);
  expect(responseFormats).toEqual(Array(7).fill("json_object"));
  expect(prompts[1]).toContain("evidenceGaps[0] must contain at least 8 words");
 });

 it("bounds production-sized provenance and vocal timelines without breaching Groq's 8,000-token request ceiling",async()=>{
  const detail="Provider-returned reconciliation commentary with repeated raw source context that is not needed to preserve the actual source, status, confidence or normalized field value. ".repeat(8);
  const fieldProvenance=Object.fromEntries(Array.from({length:48},(_,index)=>["field"+index,{
   source:["musicbrainz","spotify","apple_music"][index%3],status:"recognized",confidence:0.82,
   value:"normalized identity value "+index,detail,rawPayload:detail
  }]));
  const evidence={
   auditType:"full_a_and_r",artist:"Fixture Artist",title:"Production-sized evidence fixture",
   sourceProviders:["musicbrainz","spotify","apple_music","youtube"],fieldProvenance,
   identity:{artist:"Fixture Artist",title:"Production-sized evidence fixture",isrc:"USAAA2600001",matchStatus:"reconciled"},
   reconciliation:{status:"partial",matchedFields:["artist","title","isrc"],conflicts:Array.from({length:40},(_,index)=>"Conflict "+index+": "+detail)},
   genreClassification:{primaryGenre:"Contemporary R&B",genres:["Contemporary R&B"],abstained:false},
   commercialEvidence:{verified:false,reason:detail},rightsStatus:{status:"unverified",notes:detail}
  };
  const sonicDna={
   provenance:"uploaded_audio_master",evidenceClass:"OBSERVED",analysisVersion:"sonic-dna-v1",
   sourceProviders:["essentia"],confidence:0.82,warnings:[detail],limitations:[detail],
   bpm:95,tempoConfidence:0.82,key:"A",mode:"minor",moodTags:["reflective"],genreTags:["Contemporary R&B"],
   genreClassification:{primaryGenre:"Contemporary R&B",genres:["Contemporary R&B"],abstained:false},
   vocalArrangementAnalysis:{status:"analyzed",segments:Array.from({length:60},(_,index)=>({
    startSeconds:index*3,endSeconds:(index+1)*3,role:index%2?"lead":"backing",description:detail
   }))}
  };
  const catalogMetadata=Object.fromEntries(Array.from({length:32},(_,index)=>["provider"+index,{
   status:"matched",source:"catalog provider "+index,detail
  }]));
  const {mock}=fetchMock();
  const requests:Array<{group:string;payload:Record<string,any>;total:number}>=[];
  mock.mockImplementation(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body));
   const payload=JSON.parse(body.messages[1].content);
   const estimated=Math.ceil(new TextEncoder().encode(JSON.stringify({messages:body.messages,response_format:body.response_format})).length/2)+256;
   requests.push({group:payload.sectionGroup,payload,total:estimated+body.max_completion_tokens});
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(payload.sectionGroup))}}]}),{status:200});
  });
  const client=new GroqClient("test-key","test-model",mock as typeof fetch,async()=>{});
  await client.assess({evidence,sonicDna,catalogMetadata});
  expect(requests).toHaveLength(9);
  expect(requests.every(request=>request.total<=8000)).toBe(true);
  const narrative=requests.find(request=>request.group==="narrative")!;
  expect(narrative.payload.sonicDna).not.toHaveProperty("vocalArrangementAnalysis");
  expect(Object.keys(narrative.payload.evidence.fieldProvenance)).toHaveLength(12);
  expect(narrative.payload.evidence.fieldProvenance.field0).not.toHaveProperty("detail");
  const evidenceScore=requests.find(request=>request.group==="evidence-score")!;
  expect(evidenceScore.payload.sonicDna).not.toHaveProperty("vocalArrangementAnalysis");
  expect(evidenceScore.payload.sonicDna).toMatchObject({ bpm: 95, key: "A", mode: "minor" });
 });

});



describe("narrative prompt budget compaction",()=>{
 it("keeps production-sized uploaded-master narrative context below the Groq TPM ceiling without dropping canonical evidence",async()=>{
  const detail="Provider-returned descriptive commentary that repeats source context while the normalized field value and provenance remain separately available. ".repeat(6);
  const evidence={
   auditType:"full_a_and_r",artist:"Fixture Artist",title:"Production-sized narrative fixture",releaseDate:"2026-10-18",
   sourceProviders:["musicbrainz","spotify","apple_music","youtube"],
   fieldProvenance:Object.fromEntries(Array.from({length:48},(_,i)=>["field"+i,{
    source:["musicbrainz","spotify","apple_music"][i%3],status:"recognized",confidence:0.82,
    value:"normalized identity value "+i,detail,rawPayload:detail
   }])),
   identity:{artist:"Fixture Artist",title:"Production-sized narrative fixture",isrc:"USAAA2600001",matchStatus:"reconciled"},
   reconciliation:{status:"partial",matchedFields:["artist","title","isrc"],conflicts:Array.from({length:40},(_,i)=>"Conflict "+i+": "+detail)},
   genreClassification:{primaryGenre:"Contemporary R&B",genres:["Contemporary R&B"],abstained:false},
   catalogSources:["musicbrainz","spotify","apple_music"].map((platform)=>({platform,status:"matched",canonicalUrl:"https://example.invalid/"+platform})),
   commercialEvidence:{verified:false,reason:detail},commercialPerformance:{status:"unavailable",reason:detail},
   commercialMetrics:{streams:null,sales:null,reason:detail},audienceTelemetry:{status:"unavailable",reason:detail},
   catalogPopularity:{status:"unavailable",reason:detail},rightsStatus:{status:"unverified",notes:detail},
   deliveryStatus:{status:"unverified",notes:detail},releaseStatus:{status:"released",releaseDate:"2026-10-18"},masterApproved:false
  };
  const descriptors=Object.fromEntries(["rmsDbfs","peakDbfs","crestFactorDb","spectralCentroidHz","spectralBandwidthHz","spectralRolloff85Hz","spectralFlatness","spectralFlux","zeroCrossingRate","lowBandEnergyRatio","midBandEnergyRatio","highBandEnergyRatio"].map((name)=>[name,{
   median:0.42,p10:0.21,p90:0.78,unit:"ratio",method:"windowed_fft_measurement"
  }]));
  const sonicDna={
   provenance:"uploaded_audio_master",evidenceClass:"OBSERVED",analysisVersion:"sonic-dna-v1",
   sourceProviders:["essentia"],confidence:0.82,warnings:[detail],limitations:[detail],
   bpm:null,tempoConfidence:0.0601,tempoCandidateBpm:null,alternateTempo:47,key:null,mode:null,
   keyConfidence:0.120995,keyTuningCents:12.486,keySegmentAgreement:0.3125,durationSeconds:210,sampleRate:48000,channels:2,
   rmsEnergy:0.16,rmsLevelDbfs:-18.7,loudnessLufs:-14.9,loudnessRangeLu:4.1,dynamicRangeDb:11.2,
   truePeakDbfs:-1.1,spectralCentroidHz:1800,spectralBandwidthHz:2400,spectralRolloffHz:7200,zeroCrossingRate:0.08,
   energyOverTime:Array.from({length:40},(_,i)=>({timeSeconds:i*5,energy:0.2+i/100})),
   audioGenreInference:{status:"provisional",primaryGenre:"Contemporary R&B",confidence:0.71,method:"audio-window-v1",rawFrames:Array(100).fill(1)},
   rhythmFeatures:{status:"measured",confidence:0.82,method:"beat-grid-v1",beatGridStatus:"provisional",candidateBpms:[95,47],onsetEnvelope:Array(100).fill(0.2)},
   harmonicFeatures:{status:"measured",confidence:0.8,method:"chroma-v1",resolutionStatus:"provisional",topCandidates:[{key:"A minor",score:0.8}],segmentChroma:Array(100).fill(0.2)},
   moodTags:["reflective","warm"],genreTags:["Contemporary R&B"],
   acousticFeatureProfile:{
    schemaVersion:"1.0.0",status:"measured",
    provenance:{featureVersion:"acoustic-profile-v1",sourceAudioSha256:"a".repeat(64),algorithm:"reson8-windowed-radix2-fft",
     sourceSampleRateHz:48000,analysisSampleRateHz:24000,analysisResampling:"block_average_antialias",channels:2,
     downmix:"arithmetic_mean",durationSeconds:210,sourceStartSeconds:0,sourceEndSeconds:210,
     windowSizeSamples:2048,hopSizeSamples:1024,windowCount:128,aggregation:"median_and_percentiles",maxWindowsApplied:true},
    descriptors,
    windowSummaries:Array.from({length:128},(_,i)=>({startSeconds:i*1.5,endSeconds:(i+1)*1.5,rmsDbfs:-18+i/10,spectralCentroidHz:1800+i,spectralFlatness:0.2})),
    predictions:{mood:{status:"provisional",labels:["warm","reflective"],scores:{bright:40,dark:60,driving:30,calm:70,tense:20,warm:80},method:"audio_feature_heuristics_v1",probability:null},
     energy:{status:"provisional",label:"moderate",score:54,method:"audio_feature_heuristics_v1",probability:null}},
    abstentionReasons:[detail]
   },
   vocalFeatures:{status:"analyzed",method:"open_unmix_umxhq_vocal_stem",
    model:{name:"Open-Unmix UMX-HQ vocals",artifactSha256:"f".repeat(64)},
    voicePresence:"likely_present",vocalStemRmsDbfs:-18.4,vocalEnergyShare:0.12,vocalActivityRatio:0.35,activeDurationSeconds:42,
    activitySegments:Array.from({length:128},(_,i)=>({startSeconds:i*1.5,endSeconds:(i+1)*1.5,meanLevelDbfs:-19.2,peakLevelDbfs:-12.4,description:detail})),
    pitchSegments:Array.from({length:128},(_,i)=>({startSeconds:i*1.5,endSeconds:(i+1)*1.5,medianHz:220+i,confidence:0.82,method:"pitch_tracking"})),
    limitations:[detail]}
  };
  const catalogMetadata=Object.fromEntries(Array.from({length:32},(_,i)=>["provider"+i,{status:"matched",source:"catalog provider "+i,detail,rawPayload:detail}]));
  const {mock}=fetchMock();
  let narrative:{payload:Record<string,any>;system:string;estimated:number;completion:number}|null=null;
  mock.mockImplementation(async(_url:RequestInfo|URL,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body));
   const payload=JSON.parse(body.messages[1].content);
   if(payload.sectionGroup==="narrative"){
    const estimated=Math.ceil(new TextEncoder().encode(JSON.stringify({messages:body.messages,response_format:body.response_format})).length/2)+256;
    narrative={payload,system:body.messages[0].content,estimated,completion:body.max_completion_tokens};
   }
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(payload.sectionGroup))}}]}),{status:200});
  });
  await new GroqClient("test-key","test-model",mock as typeof fetch,async()=>{}).assess({evidence,sonicDna,catalogMetadata});
  expect(narrative).not.toBeNull();
  expect(narrative!.estimated).toBeLessThanOrEqual(6744);
  expect(narrative!.estimated+narrative!.completion).toBeLessThanOrEqual(8000);
  expect(narrative!.completion).toBeGreaterThanOrEqual(256);
  expect(narrative!.payload.evidence.identity).toMatchObject({artist:"Fixture Artist",isrc:"USAAA2600001"});
  expect(narrative!.payload.evidence.fieldProvenance.field0).toMatchObject({source:"musicbrainz",value:"normalized identity value 0"});
  expect(narrative!.payload.sonicDna.acousticFeatureProfile.descriptors.spectralCentroidHz).toMatchObject({median:0.42,unit:"ratio"});
  expect(narrative!.payload.sonicDna.acousticFeatureProfile.descriptors.spectralCentroidHz).not.toHaveProperty("p10");
  expect(narrative!.payload.sonicDna.acousticFeatureProfile.descriptors.spectralCentroidHz).not.toHaveProperty("p90");
  expect(narrative!.payload.sonicDna.acousticFeatureProfile.provenance).toMatchObject({algorithm:"reson8-windowed-radix2-fft",durationSeconds:210});
  expect(narrative!.payload.sonicDna.vocalFeatures).toMatchObject({vocalStemRmsDbfs:-18.4,vocalEnergyShare:0.12,vocalActivityRatio:0.35,activeDurationSeconds:42});
  expect(narrative!.payload.sonicDna.vocalFeatures).not.toHaveProperty("activitySegments");
  expect(narrative!.payload.sonicDna.vocalFeatures).not.toHaveProperty("pitchSegments");
  expect(narrative!.payload.evidence.fieldProvenance.field0).not.toHaveProperty("rawPayload");
  expect(narrative!.payload.sonicDna.vocalFeatures).toMatchObject({status:"analyzed",voicePresence:"likely_present"});
  expect(narrative!.payload.sonicDna).toMatchObject({
   rmsEnergy:0.16,rmsLevelDbfs:-18.7,loudnessLufs:-14.9,dynamicRangeDb:11.2,
   bpm:null,tempoConfidence:0.0601,alternateTempo:47,key:null,keyConfidence:0.120995,
   keyTuningCents:12.486,keySegmentAgreement:0.3125,spectralCentroidHz:1800,
  });
  expect(narrative!.payload.sonicDna.rhythmFeatures).toMatchObject({status:"measured",method:"beat-grid-v1",candidateBpms:[95,47]});
  expect(narrative!.payload.sonicDna.harmonicFeatures).toMatchObject({status:"measured",method:"chroma-v1"});
  expect(narrative!.payload.sonicDna.audioGenreInference).toMatchObject({primaryGenre:"Contemporary R&B",confidence:0.71});
  expect(narrative!.payload.sonicDna.audioGenreInference).not.toHaveProperty("rawFrames");
  expect(narrative!.payload.sonicDna.rhythmFeatures).not.toHaveProperty("onsetEnvelope");
  expect(narrative!.payload.sonicDna.harmonicFeatures).not.toHaveProperty("segmentChroma");
  expect(narrative!.payload.sonicDna.energyOverTime.length).toBeLessThanOrEqual(3);
  expect(narrative!.payload.catalogMetadata).toBeNull();
  for(const invariant of ["CONFIRMED","voting/window-consensus-stabilized","DETERMINED","PRE_RELEASE versus POST_RELEASE","PROPOSED","DSP/catalog links are not audio","No external stem, separation or render workers","OBSERVED","RECONCILED","industry_practice"]){
   expect(narrative!.system).toContain(invariant);
  }
 });
});


describe("evidence-score prompt budget compaction", () => {
  it("admits a production-sized uploaded-master assessment without dropping score inputs", async () => {
    const detail = "Provider-returned source commentary that is intentionally verbose and must not displace canonical measurements. ".repeat(12);
    const evidence = {
      auditType: "full_a_and_r", artist: "Fixture Artist", title: "Large uploaded-master fixture",
      sourceProviders: ["musicbrainz", "spotify", "apple_music", "youtube"],
      fieldProvenance: Object.fromEntries(Array.from({ length: 48 }, (_, index) => ["field" + index, {
        source: ["musicbrainz", "spotify", "apple_music"][index % 3], provider: "catalogue",
        status: "recognized", confidence: 0.82, evidenceClass: "RECOGNIZED",
        value: ("normalized identity value " + index + " ").repeat(8),
        normalizedValue: ("canonical field value " + index + " ").repeat(8),
        detail, rawPayload: detail,
      }])),
      identity: { artist: "Fixture Artist", title: "Large uploaded-master fixture", isrc: "USAAA2600001", matchStatus: "reconciled" },
      reconciliation: { status: "partial", matchedFields: ["artist", "title", "isrc"], conflicts: Array.from({ length: 40 }, (_, index) => "Conflict " + index + ": " + detail) },
      genreClassification: { primaryGenre: "Afrobeats", genres: ["Afrobeats", "Alternative R&B"], abstained: false },
      commercialEvidence: { verified: false, reason: detail },
      rightsStatus: { status: "unverified", notes: detail },
      deliveryStatus: { status: "unverified", notes: detail },
      releaseStatus: { status: "released", releaseDate: "2026-10-18" },
    };
    const descriptors = Object.fromEntries(Array.from({ length: 48 }, (_, index) => ["descriptor" + index, {
      median: index / 100, p10: 0, p90: 1, unit: "normalized", method: "windowed_fft",
    }]));
    const sonicDna = {
      provenance: "uploaded_audio_master", evidenceClass: "OBSERVED", analysisVersion: "sonic-dna-v1",
      sourceProviders: ["essentia"], confidence: 0.82, warnings: Array(24).fill(detail), limitations: [detail],
      bpm: 96, tempoConfidence: 0.91, key: "A minor", mode: "minor", moodTags: ["warm", "reflective"],
      genreTags: ["Afrobeats"], durationSeconds: 210, sampleRate: 48000, channels: 2,
      rmsEnergy: 0.16, rmsLevelDbfs: -18.7, loudnessLufs: -14.9, loudnessRangeLu: 4.1,
      dynamicRangeDb: 11.2, truePeakDbfs: -1.1, spectralCentroidHz: 1800,
      spectralBandwidthHz: 2400, spectralRolloffHz: 7200, zeroCrossingRate: 0.08,
      tonalResolution: { status: "CONFIRMED", tonic: "A", mode: "minor", confidence: 0.88, voteConsensus: 0.82 },
      rhythmFeatures: {
        status: "measured", method: "beat-grid-v1", confidence: 0.82, beatGridStatus: "confirmed",
        candidateScores: Array.from({ length: 128 }, (_, index) => ({ bpm: 90 + index / 10, score: 0.8 })),
        onsetEnvelope: Array(4096).fill(0.2), beatTimesSeconds: Array.from({ length: 512 }, (_, index) => index * 0.5),
      },
      harmonicFeatures: {
        status: "measured", method: "chroma-v1", confidence: 0.8,
        topCandidates: Array.from({ length: 24 }, (_, index) => ({ key: "key-" + index, score: 0.8 })),
        segmentChroma: Array.from({ length: 128 }, () => Array(12).fill(0.1)),
      },
      acousticFeatureProfile: {
        status: "measured",
        provenance: { featureVersion: "acoustic-profile-v1", algorithm: "windowed-radix2-fft", windowCount: 128, sourceAudioSha256: "a".repeat(64) },
        descriptors,
        windowSummaries: Array.from({ length: 128 }, (_, index) => ({ startSeconds: index * 1.5, endSeconds: (index + 1) * 1.5, rmsDbfs: -18, spectralCentroidHz: 1800 + index, spectralFlatness: 0.2 })),
        predictions: { mood: { status: "provisional", labels: ["warm", "reflective"], scores: { warm: 80, reflective: 70 } }, energy: { status: "provisional", score: 54 } },
        abstentionReasons: [detail],
      },
      vocalFeatures: {
        status: "analyzed", method: "vocal-analysis-v1", voicePresence: "likely_present",
        vocalStemRmsDbfs: -18.4, vocalEnergyShare: 0.12, vocalActivityRatio: 0.35, activeDurationSeconds: 42,
        activitySegments: Array.from({ length: 128 }, (_, index) => ({ startSeconds: index, endSeconds: index + 1, meanLevelDbfs: -19, description: detail })),
        pitchSegments: Array.from({ length: 128 }, (_, index) => ({ startSeconds: index, endSeconds: index + 1, medianHz: 220 + index, confidence: 0.82 })),
        limitations: [detail],
      },
      vocalArrangementAnalysis: {
        status: "analyzed", method: "vocal-arrangement-v1",
        segments: Array.from({ length: 128 }, (_, index) => ({ startSeconds: index * 1.5, endSeconds: (index + 1) * 1.5, role: index % 2 ? "lead" : "backing", confidence: 0.8, description: detail })),
        sections: Array.from({ length: 24 }, (_, index) => ({ label: "section-" + index, startSeconds: index * 8, endSeconds: (index + 1) * 8 })),
      },
    };
    const requests: Array<{ payload: Record<string, any>; estimate: number; completion: number }> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "evidence-score") {
        requests.push({
          payload,
          estimate: Math.ceil(new TextEncoder().encode(JSON.stringify({ messages: body.messages, response_format: body.response_format })).length / 2) + 256,
          completion: body.max_completion_tokens ?? body.max_tokens,
        });
      }
      return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });

    await expect(new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence, sonicDna })).resolves.toBeDefined();

    expect(requests).toHaveLength(1);
    expect(requests[0].estimate).toBeLessThanOrEqual(6500);
    expect(requests[0].estimate + requests[0].completion).toBeLessThanOrEqual(8000);
    expect(requests[0].completion).toBeGreaterThanOrEqual(256);
    expect(requests[0].payload.sonicDna).toMatchObject({
      bpm: 96, tempoConfidence: 0.91, key: "A minor", dynamicRangeDb: 11.2,
      vocalFeatures: { status: "analyzed", voicePresence: "likely_present" },
      rhythmFeatures: { status: "measured", method: "beat-grid-v1" },
      harmonicFeatures: { status: "measured", method: "chroma-v1" },
    });
    expect(requests[0].payload.sonicDna).not.toHaveProperty("vocalArrangementAnalysis");
    expect(requests[0].payload.sonicDna.rhythmFeatures).not.toHaveProperty("onsetEnvelope");
    expect(requests[0].payload.sonicDna.harmonicFeatures).not.toHaveProperty("segmentChroma");
    expect(requests[0].payload.sonicDna).not.toHaveProperty("acousticFeatureProfile");
  });
  it("fits all three previously failing large-context profiles within Gemini's 8,000-token total budget", async () => {
    const profiles = [
      { name: "prior-5991", provenance: 14, conflicts: 12, segments: 24 },
      { name: "prior-6152", provenance: 32, conflicts: 28, segments: 48 },
      { name: "prior-6255", provenance: 48, conflicts: 40, segments: 60 },
    ];
    const observed: Array<{ name: string; estimated: number; completion: number; schemaBytes: number }> = [];
    for (const profile of profiles) {
      const detail = "Verbose provider commentary repeated for this fixture; source and normalized value remain independently retained. ".repeat(8);
      const evidence = {
        auditType: "full_a_and_r", artist: "Fixture Artist", title: profile.name,
        releaseDate: "2026-10-18", sourceProviders: ["musicbrainz", "spotify", "apple_music", "youtube"],
        fieldProvenance: Object.fromEntries(Array.from({ length: profile.provenance }, (_, i) => ["field" + i, {
          source: ["musicbrainz", "spotify", "apple_music"][i % 3], status: "recognized",
          confidence: 0.82, value: "normalized identity value " + i, detail, rawPayload: detail,
        }])),
        identity: { artist: "Fixture Artist", title: profile.name, isrc: "USAAA2600001", matchStatus: "reconciled" },
        reconciliation: { status: "partial", matchedFields: ["artist", "title", "isrc"],
          conflicts: Array.from({ length: profile.conflicts }, (_, i) => "Conflict " + i + ": " + detail) },
        genreClassification: { primaryGenre: "Contemporary R&B", genres: ["Contemporary R&B"], abstained: false },
        commercialEvidence: { verified: false, reason: detail },
        releaseStatus: { status: "released", releaseDate: "2026-10-18" },
      };
      const sonicDna = {
        provenance: "uploaded_audio_master", evidenceClass: "OBSERVED", analysisVersion: "sonic-dna-v1",
        sourceProviders: ["essentia"], confidence: 0.82, warnings: [detail], limitations: [detail],
        bpm: 95, tempoConfidence: 0.82, key: "A", mode: "minor",
        tonalResolution: { status: "CONFIRMED", tonic: "A", mode: "minor", confidence: 0.88, voteConsensus: 0.82 },
        rhythmFeatures: { status: "measured", candidateScores: [{ bpm: 95, score: 0.8 }], windowConsensus: 0.82 },
        harmonicFeatures: { status: "measured", topCandidates: [{ key: "A", mode: "minor" }], windowConsensus: 0.82 },
        vocalArrangementAnalysis: { status: "analyzed", segments: Array.from({ length: profile.segments }, (_, i) => ({
          startSeconds: i * 3, endSeconds: (i + 1) * 3, role: i % 2 ? "lead" : "backing", description: detail,
        })) },
      };
      const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        const payload = JSON.parse(body.messages[1].content);
        const estimated = Math.ceil(new TextEncoder().encode(JSON.stringify({
          messages: body.messages, response_format: body.response_format,
        })).length / 2) + 256;
        if (payload.sectionGroup === "evidence-score") {
          observed.push({ name: profile.name, estimated, completion: body.max_tokens ?? body.max_completion_tokens,
            schemaBytes: new TextEncoder().encode(JSON.stringify(payload.outputSchema ?? body.response_format?.json_schema?.schema ?? null)).length });
        }
        const recovered = p(payload.sectionGroup);
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(recovered) } }] }), { status: 200 });
      });
      await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
        .assess({ evidence, sonicDna });
    }
    expect(observed).toHaveLength(3);
    console.info("EVIDENCE_SCORE_BUDGET_FIXTURES", JSON.stringify(observed));
    for (const item of observed) {
      expect(item.estimated, item.name).toBeLessThanOrEqual(6000);
      expect(item.completion, item.name).toBeGreaterThanOrEqual(256);
      expect(item.estimated + item.completion, item.name).toBeLessThanOrEqual(8000);
      expect(item.schemaBytes, item.name).toBeLessThan(2200);
    }
  });

  it("retains the evidence-score verdict and provenance invariants in its compact system instructions", async () => {
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "evidence-score") {
        const system = body.messages[0].content;
        for (const invariant of ["CONFIRMED", "voting/window-consensus-stabilized", "DETERMINED",
          "PRE_RELEASE/POST_RELEASE", "PROPOSED", "DSP/catalog links are not audio",
          "No external stem, separation or render workers", "OBSERVED", "RECONCILED", "groq_assessment", "industry_practice"]) {
          expect(system).toContain(invariant);
        }
        const schema = payload.outputSchema ?? body.response_format?.json_schema?.schema;
        expect(schema.required).toEqual(expect.arrayContaining(["evidenceGaps", "confidence", "limitations", "scorecard", "humanListeningChecklist", "evidenceLabels"]));
        expect(schema.properties.scorecard.properties.rhythmicConsistency).toBeDefined();
        expect(schema.properties.evidenceLabels.items.properties.source).toBeDefined();
      }
      const recovered = p(payload.sectionGroup);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(recovered) } }] }), { status: 200 });
    });
    await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: {}, sonicDna: null });
    expect(mock).toHaveBeenCalledTimes(9);
  });
});

describe("GroqClient cancellation", () => {
  it("aborts an in-flight provider request when the audit signal is aborted", async () => {
    const controller = new AbortController();
    let requestSignal: AbortSignal | undefined;
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      requestSignal = init?.signal ?? undefined;
      if (!requestSignal) return new Response("missing abort signal", { status: 400 });
      return new Promise<Response>((_resolve, reject) => {
        requestSignal!.addEventListener("abort", () => reject(requestSignal!.reason ?? new Error("aborted")), { once: true });
      });
    });
    const client = new GroqClient("test-key", "test-model", fetchMock as typeof fetch, async () => {});
    const pending = (client.assess({ evidence: {}, sonicDna: null }, controller.signal) as Promise<unknown>);
    await Promise.resolve();
    controller.abort(new Error("AUDIT_SHUTDOWN_DRAIN_TIMEOUT"));
    await expect(pending).rejects.toThrow("AUDIT_SHUTDOWN_DRAIN_TIMEOUT");
    expect(requestSignal).toBeDefined();
    expect(requestSignal).not.toBe(controller.signal);
    expect(requestSignal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("Groq request deadlines", () => {
  it("aborts a stalled provider request at the configured per-request deadline", async () => {
    let requestSignal: AbortSignal | undefined;
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      requestSignal = init?.signal ?? undefined;
      if (!requestSignal) throw new Error("missing request signal");
      return new Promise<Response>((_resolve, reject) => {
        requestSignal!.addEventListener("abort", () => reject(requestSignal!.reason), { once: true });
      });
    });
    const client = new GroqClient("test-key", "test-model", fetchMock as typeof fetch, async () => {}, 5);
    await expect(client.assess({ evidence: {}, sonicDna: null })).rejects.toThrow(
      "Groq narrative request timed out after 5ms",
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(requestSignal?.aborted).toBe(true);
  });
});

describe("Groq release-section JSON schema recovery", () => {
  it("falls back to JSON-object mode after repeated release schema rejection and still validates locally", async () => {
    let releaseCalls = 0;
    const releaseFormats: string[] = [];
    const releasePayloads: Array<Record<string, any>> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      const group = payload.sectionGroup;
      if (group === "release") {
        releaseCalls++;
        releaseFormats.push(body.response_format.type);
        releasePayloads.push(payload);
        if (releaseCalls <= 2) {
          return new Response(JSON.stringify({ error: {
            message: "Failed to validate JSON. Please adjust your prompt.",
            type: "invalid_request_error",
            code: "json_validate_failed",
            failed_generation: ""
          }}), { status: 400 });
        }
        if (releaseCalls === 3) {
          return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }), { status: 200 });
        }
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(group)) } }] }), { status: 200 });
    });
    const client = new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {});
    const result = await client.assess({ evidence: { artist: "Regression Artist" }, sonicDna: null });
    expect(releaseCalls).toBe(4);
    expect(releaseFormats).toEqual(["json_schema", "json_object", "json_object", "json_object"]);
    expect(releasePayloads[0].outputSchema).toBeUndefined();
    expect(releasePayloads[2].outputSchema).toBeDefined();
    expect(releasePayloads[2].outputSchema).toMatchObject({
      type: "object",
      properties: { releaseStrategy: { type: "object" } }
    });
    expect(releasePayloads[3].outputSchema).toEqual(releasePayloads[2].outputSchema);
    expect(releasePayloads[3].correction).toContain("releaseStrategy");
    expect(releasePayloads[3].correction).toContain("outputSchema");
    expect(result.releaseStrategy.priorities).toHaveLength(3);
  });
});

describe("Groq JSON-object fallback schema contract", () => {
  it("supplies the exact local Zod output schema across JSON-object and prompt-only recovery", async () => {
    let evidenceScoreCalls = 0;
    const fallbackPayloads: Array<Record<string, any>> = [];
    const responseModes: Array<string | undefined> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const userPayload = JSON.parse(body.messages[1].content);
      const group = userPayload.sectionGroup;
      if (group === "evidence-score") {
        evidenceScoreCalls++;
        fallbackPayloads.push(userPayload);
        responseModes.push(body.response_format?.type);
        if (evidenceScoreCalls <= 2) {
          return new Response(JSON.stringify({ error: {
            message: "Failed to validate JSON. Please adjust your prompt.",
            code: "json_validate_failed",
            failed_generation: ""
          }}), { status: 400 });
        }
        if (evidenceScoreCalls === 3) {
          return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }), { status: 200 });
        }
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(group)) } }] }), { status: 200 });
    });
    const client = new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {});
    await client.assess({ evidence: {}, sonicDna: null });
    expect(fallbackPayloads).toHaveLength(4);
    expect(responseModes).toEqual(["json_object", "json_object", undefined, undefined]);
    expect(fallbackPayloads[0].outputSchema).toBeDefined();
    expect(fallbackPayloads[3].outputSchema).toEqual(fallbackPayloads[0].outputSchema);
    expect(fallbackPayloads[3].correction).toContain("evidenceGaps");
    const schema = fallbackPayloads[0].outputSchema;
    expect(schema).toMatchObject({ type: "object" });
    expect(schema.properties).toMatchObject({
      evidenceGaps: { type: "array" },
      confidence: { type: "number" },
      limitations: { type: "array" },
      scorecard: { type: "object" },
      humanListeningChecklist: { type: "array" },
      evidenceLabels: { type: "array" }
    });
    for (const dimension of ["tempoLaneFit", "rhythmicConsistency", "dynamicRangeLoudness", "metadataCompleteness", "releaseReadiness"]) {
      const dimensionSchema = schema.properties.scorecard.properties[dimension];
      expect(dimensionSchema.properties.score).toBeDefined();
      expect(dimensionSchema.properties.rationale).toMatchObject({ type: "string" });
    }
  });
});

describe("assessment provider billing availability", () => {
 it("marks a provider returning HTTP 402 unavailable for subsequent audit jobs", async () => {
  clearAssessmentProviderUnavailable();
  const mock = vi.fn(async () => new Response(JSON.stringify({ error: { message: "Payment required" } }), { status: 402 }));
  const client = new OllamaClient("test-ollama-key", "test-model", mock as typeof fetch, async () => {});
  await expect(client.assess({ evidence: {}, sonicDna: null })).rejects.toThrow("HTTP 402");
  expect(getAssessmentProviderReadiness({ OLLAMA_API_KEY: "test-ollama-key" })).toMatchObject([
   { provider: "groq", usable: false, reason: "not_configured" },
   { provider: "gemini", usable: false, reason: "not_configured" },
   { provider: "ollama", usable: false, reason: "billing_required" },
  ]);
  clearAssessmentProviderUnavailable();
 });
});


describe("safe assessment validation diagnostics", () => {
 it("records the failing section and Zod issue paths without persisting generated response text", async () => {
  const attempts: Array<Record<string, unknown>> = [];
  const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
   const body = JSON.parse(String(init?.body));
   const group = JSON.parse(body.messages[1].content).sectionGroup;
   const value = p(group);
   if (group === "evidence-score") {
    delete (value as Record<string, unknown>).evidenceLabels;
   }
   return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }), { status: 200 });
  });
  const client = new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {});
  await expect(client.assess({
   evidence: { privatePrompt: "must not be logged" }, sonicDna: null,
   recordProviderAttempt: async attempt => { attempts.push(attempt as unknown as Record<string, unknown>); },
  })).rejects.toThrow("failed validation after bounded recovery");
  const failed = attempts.find(attempt => attempt.failureKind === "schema_violation");
  expect(failed).toMatchObject({ provider: "gemini", group: "evidence-score", failureKind: "schema_violation" });
  expect(failed?.validationIssues).toEqual(expect.arrayContaining([
   expect.objectContaining({ path: ["evidenceLabels"] }),
  ]));
  expect(JSON.stringify(attempts)).not.toContain("must not be logged");
  expect(JSON.stringify(attempts)).not.toContain("Regression Artist");
 });

 it("records section word-count failures as threshold violations without response content", async () => {
  const attempts: Array<Record<string, unknown>> = [];
  const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
   const body = JSON.parse(String(init?.body));
   const group = JSON.parse(body.messages[1].content).sectionGroup;
   const value = p(group);
   if (group === "evidence-score") (value as Record<string, unknown>).evidenceGaps = ["Missing audience data"];
   return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }), { status: 200 });
  });
  const client = new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {});
  await expect(client.assess({
   evidence: {}, sonicDna: null,
   recordProviderAttempt: async attempt => { attempts.push(attempt as unknown as Record<string, unknown>); },
  })).rejects.toThrow("evidence-score response failed validation after bounded recovery");
  expect(attempts.some(attempt => attempt.group === "evidence-score" && attempt.failureKind === "threshold_violation")).toBe(true);
 });
});

describe("Groq narrative token projection regression", () => {
  it("keeps a production-shaped verbose evidence payload under the 8,000-token ceiling", async () => {
    const logs: string[] = [];
    const info = vi.spyOn(console, "info").mockImplementation((message?: unknown) => { if (typeof message === "string") logs.push(message); });
    try {
      const fieldProvenance = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [
        "field" + index,
        {
          source: "MusicBrainz catalogue source " + index,
          provider: "musicbrainz",
          status: "verified",
          confidence: 0.82,
          evidenceClass: "RECONCILED",
          value: "Verified source value with descriptive provenance details ".repeat(5),
          normalizedValue: "Normalized source value with matching evidence details ".repeat(5),
          matchStatus: "matched",
        },
      ]));
      const evidence = {
        auditType: "MASTER-BASED AUDIT", artist: "Fixture Artist", title: "Fixture Track",
        album: "Fixture Album", releaseDate: "2025-08-27", label: "Fixture Label",
        isrc: "NGABC2600001", upc: "123456789012", genres: ["Afrobeats", "Alternative R&B"],
        sourceProviders: ["musicbrainz", "audd", "spotify"], fieldProvenance,
        identity: { artist: "Fixture Artist", title: "Fixture Track", album: "Fixture Album", releaseDate: "2025-08-27" },
        reconciliation: { status: "reconciled", matchedFields: Array.from({ length: 20 }, (_, i) => "field-" + i), conflicts: [] },
        genreClassification: { primaryGenre: "Afrobeats", confidence: 0.82, source: "provider-reconciled" },
        catalogSources: Array.from({ length: 12 }, (_, i) => ({ platform: "catalog-" + i, provider: "provider-" + i, status: "available", description: "Catalog metadata detail ".repeat(8) })),
        commercialEvidence: { verified: false, reason: "No source-attributed commercial telemetry was supplied." },
        fixture: true,
      };
      const sonicDna = {
        provenance: "uploaded_audio_master", evidenceClass: "OBSERVED", analysisVersion: "fixture-v1",
        sourceProviders: ["essentia", "librosa"], confidence: 0.82, bpm: 95, tempoConfidence: 0.82,
        key: "A", mode: "minor", moodTags: ["Moderate Energy", "Bright Timbre"],
        warnings: Array.from({ length: 24 }, (_, i) => "Analysis warning " + i + ": " + "supporting detail ".repeat(8)),
        limitations: ["No commercial demand inference."],
        acousticFeatureProfile: {
          status: "measured", provenance: { featureVersion: "v1", algorithm: "fixture", sourceSampleRateHz: 44100, analysisSampleRateHz: 22050, windowCount: 128 },
          descriptors: Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["descriptor" + i, { median: i, p10: i - 1, p90: i + 1, unit: "normalized" }])),
          predictions: { mood: { status: "heuristic", method: "fixture", probability: 0.4 }, energy: { status: "heuristic", method: "fixture", probability: 0.5 } },
          abstentionReasons: ["Insufficient context ".repeat(8)],
        },
        vocalFeatures: { status: "analyzed", summary: "Vocal signal summary ".repeat(30), intervals: Array.from({ length: 128 }, (_, i) => ({ startSeconds: i, endSeconds: i + 1, confidence: 0.7, role: "unknown" })) },
      };
      const { mock } = fetchMock();
      await new GroqClient("test-groq-key", "test-model", mock as typeof fetch, async () => {})
        .assess({
          evidence, sonicDna,
          loadCompletedSectionGroup: async group => group === "narrative" ? null : p(group),
        });
      const narrativeBudget = logs.map(line => JSON.parse(line) as Record<string, unknown>)
        .find(line => line.event === "request_budget" && line.group === "narrative");
      expect(narrativeBudget).toMatchObject({ maxTotalTokens: 8000 });
      expect(Number(narrativeBudget?.estimatedTotalTokens)).toBeLessThanOrEqual(8000);
      expect(Number(narrativeBudget?.maxCompletionTokens)).toBeGreaterThanOrEqual(256);
    } finally {
      info.mockRestore();
    }
  });
});

describe("nine-section report-readiness integration", () => {
  it("runs every assessment section and adapts the complete report-ready data contract", async () => {
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      const recovered = p(payload.sectionGroup);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(recovered) } }] }), { status: 200 });
    });
    const assessment = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Fixture Artist", title: "Fixture Track", fixture: true, artistDevelopmentContext: { careerStage: "Independent developing artist", artistGoals: ["Build a distinctive original repertoire and strengthen live performance."], repertoire: ["Original alternative R&B songs with live vocal performance."] }, artistMarketContext: { positioningStatement: "Independent alternative R&B artist with original repertoire and a live performance focus.", audienceSegments: [{ label: "Independent alternative R&B listeners", status: "hypothesis" }] } }, sonicDna: null });
    const groups = new Set(mock.mock.calls.map(call => {
      const body = JSON.parse(String(call[1]?.body));
      return JSON.parse(body.messages[1].content).sectionGroup;
    }));
    expect(groups).toEqual(new Set(["narrative", "positioning", "release", "evidence-score", "production", "comparables", "promotion", "label-fit", "timeline"]));
    expect(Object.values(assessment.generationProvenance.fieldGroups)).toEqual(expect.arrayContaining([
      "narrative", "positioning", "release", "evidence-score", "production", "comparables", "promotion", "label-fit", "timeline",
    ]));
    expect(assessment.aAndRPositioning.rationale).toContain("The supplied evidence supports this limited assessment");
    expect(assessment.commercialRead.marketability).toBe("undetermined");
    const reportData = adaptReportV2({
      auditId: "nine-section-readiness-fixture",
      generatedAt: "2026-11-24T00:00:00.000Z",
      evidence: { artist: "Fixture Artist", title: "Fixture Track", fixture: true, artistDevelopmentContext: { careerStage: "Independent developing artist", artistGoals: ["Build a distinctive original repertoire and strengthen live performance."], repertoire: ["Original alternative R&B songs with live vocal performance."] }, artistMarketContext: { positioningStatement: "Independent alternative R&B artist with original repertoire and a live performance focus.", audienceSegments: [{ label: "Independent alternative R&B listeners", status: "hypothesis" }] } },
      sonicDna: null,
      assessment,
      executionMode: "dsp_link",
    });
    expect(reportData.decisionDimensions).toHaveLength(4);
    expect(reportData.hasVerifiedCommercialEvidence).toBe(false);
    expect(reportData.tempo.value).toBeNull();
    expect(reportData.key.value).toBeNull();
  });

  it("retains both positioning minima after zero-confidence evidence sanitization", async () => {
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      const value = p(payload.sectionGroup) as Record<string, any>;
      if (payload.sectionGroup === "evidence-score") value.confidence = 0;
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }), { status: 200 });
    });
    const assessment = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Zero Confidence Fixture", artistDevelopmentContext:{careerStage:"Independent developing artist",artistGoals:["Develop a distinctive original repertoire and build live performance capability."],repertoire:["Original R&B recordings and live vocal performances."]},artistMarketContext:{positioningStatement:"Independent R&B artist developing an original live-led repertoire.",audienceSegments:[{label:"Independent R&B listeners",status:"hypothesis"}]} }, sonicDna: null });
    expect(assessment.confidence).toBe(0);
    expect(assessment.aAndRPositioning.rationale).toBe("");
    expect(assessment.aAndRPositioning.primaryLane).toBe("");
    expect(assessment.commercialRead.marketability).toBe("undetermined");
  });
});

describe("positioning abstention and provider recovery regressions", () => {
  it.each(["aAndRPositioning.rationale", "commercialRead.rationale"])(
    "accepts concise evidence-bounded %s without padding or a repair retry",
    async (field) => {
      const attempts: Array<Record<string, unknown>> = [];
      let positioningCalls = 0;
      const concise = "No artist goals, audience research or attributable commercial telemetry were supplied.";
      const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        const payload = JSON.parse(body.messages[1].content);
        if (payload.sectionGroup === "positioning") {
          positioningCalls++;
          const value = p("positioning") as any;
          value[field === "aAndRPositioning.rationale" ? "aAndRPositioning" : "commercialRead"].rationale = concise;
          return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }), { status: 200 });
        }
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
      });
      const result = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
        .assess({
          evidence: { genre: "Pop", fieldProvenance: { genre: "apple_music" }, catalogSources: [{ platform: "apple_music", status: "recognized" }] },
          sonicDna: null,
          recordProviderAttempt: async attempt => { attempts.push(attempt as unknown as Record<string, unknown>); },
        });
      expect(positioningCalls).toBe(1);
      expect(result.commercialRead.marketability).toBe("undetermined");
      expect(attempts.some(attempt => attempt.group === "positioning" && attempt.failureKind === "threshold_violation")).toBe(false);
    },
  );

  it("fails fast on a Gemini HTTP 503 capacity response instead of retrying the unavailable service", async () => {
    const mock = vi.fn(async () =>
      new Response(JSON.stringify({ error: { message: "temporarily unavailable" } }), { status: 503 }),
    );
    const attempts: Array<Record<string, unknown>> = [];
    await expect(new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: {}, sonicDna: null, recordProviderAttempt: async attempt => { attempts.push(attempt as unknown as Record<string, unknown>); } }))
      .rejects.toThrow("Gemini narrative assessment failed with HTTP 503");
    expect(mock).toHaveBeenCalledOnce();
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({ provider: "gemini", status: 503, retryable: false, group: "narrative" });
  });
});



describe("evidence-first local A&R provider contract", () => {
  it.each(["narrative","positioning","release","production","comparables","promotion","label-fit","timeline"])(
    "allows evidence-based abstention in the %s section instead of enforcing filler minimums",
    async (group) => {
      const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        const payload = JSON.parse(body.messages[1].content);
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
      });
      await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
        .assess({ evidence: {}, sonicDna: null });
      const request = mock.mock.calls.map(call => JSON.parse(String(call[1]?.body)))
        .find(body => JSON.parse(body.messages[1].content).sectionGroup === group);
      expect(request).toBeDefined();
      expect(request.messages[0].content).toContain("provide a concise explicit limitation, the missing evidence and a practical verification action");
      expect(request.messages[0].content).toContain("Never fabricate a section, arrangement role, instrument, mix fault, key, date, anniversary");
      expect(request.messages[0].content).toContain("Do not create a generic campaign template to fill report fields");
    },
  );

  it("preserves the submitted DSP lifecycle evidence for release and promotion assessment",async()=>{
   const payloads:Array<{group:string;evidence:Record<string,unknown>}>= [];
   const mock=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
    const body=JSON.parse(String(init?.body));
    const payload=JSON.parse(body.messages[1].content);
    payloads.push({group:payload.sectionGroup,evidence:payload.evidence});
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(p(payload.sectionGroup))}}]}),{status:200});
   });
   await new GroqClient("test-key","test-model",mock as typeof fetch,async()=>{})
    .assess({evidence:{sourceCombination:"master_and_dsp"},sonicDna:null});
   for(const group of ["release","promotion"]){
    const supplied=payloads.find(item=>item.group===group)?.evidence??{};
    expect(supplied.sourceCombination).toBe("master_and_dsp");
   }
  });

  it("retries rejected network fetches with bounded backoff instead of immediately abandoning the section", async () => {
    let narrativeCalls = 0;
    const sleeps: number[] = [];
    const attempts: Array<Record<string, unknown>> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative" && narrativeCalls++ < 2) throw new TypeError("fetch failed");
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });
    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async ms => { sleeps.push(ms); })
      .assess({ evidence: {}, sonicDna: null, recordProviderAttempt: async attempt => { attempts.push(attempt as unknown as Record<string, unknown>); } });
    expect(result.assessmentVersion).toBe("3.0");
    expect(narrativeCalls).toBe(3);
    expect(sleeps).toHaveLength(2);
    expect(sleeps.every(ms => ms >= 800 && ms <= 2400)).toBe(true);
    expect(attempts.filter(attempt => attempt.group === "narrative" && attempt.status === null)).toHaveLength(2);
  });

  it("recovers when a provider returns an HTTP-success response with a malformed JSON envelope", async () => {
    let narrativeCalls = 0;
    const attempts: Array<Record<string, unknown>> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative") {
        const attempt = narrativeCalls++;
        if (attempt === 0) return new Response("not-json", { status: 200 });
        if (attempt === 1) return new Response("null", { status: 200 });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });
    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: {}, sonicDna: null, recordProviderAttempt: async attempt => { attempts.push(attempt as unknown as Record<string, unknown>); } });
    expect(result.assessmentVersion).toBe("3.0");
    expect(narrativeCalls).toBe(3);
    expect(attempts.filter(attempt => attempt.group === "narrative" && attempt.failureKind === "invalid_json")).toHaveLength(2);
  });

  it("accepts an empty null-score tonal rationale without a padding retry", async () => {
    let evidenceCalls = 0;
    const attempts: Array<Record<string, unknown>> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      const value = p(payload.sectionGroup) as Record<string, any>;
      if (payload.sectionGroup === "evidence-score") {
        evidenceCalls++;
        value.scorecard.tonalConsensus = { score: null, rationale: "" };
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }), { status: 200 });
    });
    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: {}, sonicDna: null, recordProviderAttempt: async attempt => { attempts.push(attempt as unknown as Record<string, unknown>); } });
    expect(evidenceCalls).toBe(1);
    expect(result.scorecard.tonalConsensus?.rationale).toContain("Not scored");
    expect(attempts.some(attempt => attempt.group === "evidence-score" && attempt.failureKind === "threshold_violation")).toBe(false);
  });
});


describe("Groq narrative prompt budget recovery", () => {
  it("compacts an HTTP 400 correction prompt under the 8,000-token ceiling without losing canonical evidence", async () => {
    const provenance = Object.fromEntries(Array.from({ length: 24 }, (_, index) => ["field" + index, {
      source: "musicbrainz_catalog_provider_" + index,
      provider: "musicbrainz",
      status: "recognized",
      confidence: 0.91,
      evidenceClass: "RECOGNIZED",
      value: ("source-attributed identity value " + index + " with supporting catalog detail ").repeat(3),
      normalizedValue: ("normalized identity value " + index + " with reconciled catalog detail ").repeat(3),
    }]));
    const evidence = {
      auditType: "MASTER-BASED AUDIT", sourceType: "master", artist: "Budget Fixture",
      title: "Budget Recovery Track", isrc: "NGABC2600001",
      sourceProviders: ["musicbrainz", "audD", "lastfm"],
      fieldProvenance: provenance,
      identity: { artist: "Budget Fixture", title: "Budget Recovery Track", isrc: "NGABC2600001" },
      reconciliation: { status: "RECONCILED", conflicts: [], matchedFields: ["artist", "title", "isrc"] },
      catalogSources: Array.from({ length: 12 }, (_, index) => ({ platform: "provider-" + index, status: "matched", provider: "provider-" + index, source: "catalog" })),
    };
    const sonicDna = {
      provenance: "uploaded_audio_master", evidenceClass: "OBSERVED", bpm: 112, tempoConfidence: 0.86,
      key: "A", mode: "minor", genreTags: ["Alternative R&B"],
      acousticFeatureProfile: {
        status: "measured",
        provenance: { featureVersion: "1.0", algorithm: "fixture", sourceSampleRateHz: 44100, analysisSampleRateHz: 22050, windowCount: 128 },
        descriptors: { spectralCentroid: { median: 1200, p10: 900, p90: 1800, unit: "Hz" } },
        predictions: Object.fromEntries(Array.from({ length: 16 }, (_, index) => ["prediction" + index, {
          label: "optional interpretation " + index,
          detail: ("non-mandatory model interpretation context " + index + " ").repeat(8),
          probability: 0.4,
          method: "optional-model-prediction",
        }])),
      },
      vocalFeatures: {
        status: "analyzed", provenance: "uploaded_audio_master", confidence: 0.8, method: "fixture",
        activitySegments: Array.from({ length: 30 }, (_, index) => ({
          startSeconds: index * 2, endSeconds: index * 2 + 1, meanLevelDbfs: -18, peakLevelDbfs: -4,
          commentary: ("optional vocal timeline commentary " + index + " ").repeat(8),
        })),
        pitchSegments: Array.from({ length: 30 }, (_, index) => ({
          startSeconds: index * 2, endSeconds: index * 2 + 1, medianHz: 220, confidence: 0.8,
          method: "optional pitch timeline",
        })),
      },
    };
    const requests: Array<{ body: any; estimatedInputTokens: number }> = [];
    let narrativeCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      // Match the production preflight estimator exactly; /3 understated
      // token usage and could let the regression pass while production rejects it.
      const estimatedInputTokens = Math.ceil(new TextEncoder().encode(JSON.stringify({
        messages: body.messages, response_format: body.response_format,
      })).length / 2) + 256;
      requests.push({ body, estimatedInputTokens });
      if (payload.sectionGroup === "narrative" && narrativeCalls++ === 0) {
        return new Response(JSON.stringify({ error: { code: "json_validate_failed", message: "Structured output validation failed" } }), { status: 400 });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });
    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({
        evidence, sonicDna,
        loadCompletedSectionGroup: async group => group === "narrative" ? null : p(group),
      });

    const narrativeRequests = requests.filter(request =>
      JSON.parse(request.body.messages[1].content).sectionGroup === "narrative");
    expect(narrativeRequests).toHaveLength(2);
    expect(narrativeRequests[0].estimatedInputTokens).toBeLessThanOrEqual(8000 - 500 - 850);
    expect(narrativeRequests[1].estimatedInputTokens + narrativeRequests[1].body.max_completion_tokens).toBeLessThanOrEqual(8000);
    expect(narrativeRequests[1].body.max_completion_tokens).toBeGreaterThanOrEqual(256);
    const correctedPayload = JSON.parse(narrativeRequests[1].body.messages[1].content);
    expect(correctedPayload.evidence).toMatchObject({
      artist: "Budget Fixture", title: "Budget Recovery Track", isrc: "NGABC2600001",
      sourceProviders: ["musicbrainz", "audD", "lastfm"],
    });
    expect(correctedPayload.evidence.fieldProvenance).toHaveProperty("field0");
    expect(correctedPayload.evidence.identity).toBeDefined();
    expect(result.assessmentVersion).toBe("3.0");
  });
});

describe("nine-section master and DSP-link execution modes", () => {
  it.each([
    {
      mode: "master",
      sonicDna: { provenance: "uploaded_audio_master", evidenceClass: "OBSERVED", bpm: 112, tempoConfidence: 0.86, key: "A", mode: "minor", tonalResolution: { status: "CONFIRMED", tonic: "A", mode: "minor", confidence: 0.9, voteConsensus: 0.84 } },
      evidence: { auditType: "MASTER-BASED AUDIT", sourceType: "master", artist: "Master Fixture", title: "Master Fixture Track", artistDevelopmentContext: { careerStage: "Independent developing artist", artistGoals: ["Develop a distinctive original repertoire and build live performance capability."], repertoire: ["Original R&B recordings and live vocal performances."] }, artistMarketContext: { positioningStatement: "Independent R&B artist developing an original live-led repertoire.", audienceSegments: [{ label: "Independent R&B listeners", status: "hypothesis" }] } },
    },
    {
      mode: "dsp_link",
      sonicDna: null,
      evidence: { auditType: "DSP-LINK AUDIT", sourceType: "dsp_link", sourceCombination: "dsp_link", artist: "DSP Fixture", title: "DSP Fixture Track", catalogUrl: "https://music.example/track/123", artistDevelopmentContext: { careerStage: "Independent developing artist", artistGoals: ["Develop a distinctive original repertoire and build live performance capability."], repertoire: ["Original R&B recordings and live vocal performances."] }, artistMarketContext: { positioningStatement: "Independent R&B artist developing an original live-led repertoire.", audienceSegments: [{ label: "Independent R&B listeners", status: "hypothesis" }] } },
    },
  ])("completes all nine assessment groups and report adaptation for $mode input", async ({ mode, sonicDna, evidence }) => {
    let narrativeAttempts = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative" && narrativeAttempts++ === 0) {
        return new Response(JSON.stringify({ error: { code: "json_validate_failed", message: "Structured output rejected" } }), { status: 400 });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });
    const assessment = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence, sonicDna });
    const groups = mock.mock.calls.map(call => {
      const body = JSON.parse(String(call[1]?.body));
      return JSON.parse(body.messages[1].content).sectionGroup;
    });
    expect(new Set(groups)).toEqual(new Set(["narrative", "positioning", "release", "evidence-score", "production", "comparables", "promotion", "label-fit", "timeline"]));
    expect(groups).toHaveLength(10);
    expect(groups.filter(group => group === "narrative")).toHaveLength(2);
    expect(assessment.aAndRPositioning.rationale.trim().split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(40);
    expect(assessment.commercialRead.rationale.trim().split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(40);
    if (mode === "dsp_link") {
      expect(assessment.scorecard.rhythmicConsistency.score).toBeNull();
      expect(assessment.scorecard.tempoLaneFit.score).toBeNull();
    }
    const report = adaptReportV2({
      auditId: "nine-section-" + mode,
      generatedAt: "2026-11-25T00:00:00.000Z",
      evidence,
      sonicDna,
      assessment,
      executionMode: mode,
    });
    expect(report.decisionDimensions).toHaveLength(4);
    if (mode === "dsp_link") {
      expect(report.tempo.value).toBeNull();
      expect(report.key.value).toBeNull();
      expect(report.hasVerifiedCommercialEvidence).toBe(false);
    }
  });

  it("keys completed section caching and persistence by the actual provider and model", async () => {
    const loaded: Array<{ group: string; provider: string; model: string }> = [];
    const saved: Array<{ group: string; provider: string; model: string }> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });
    await new GroqClient("test-key", "cache-model", mock as typeof fetch, async () => {})
      .assess({
        evidence: {}, sonicDna: null,
        loadCompletedSectionGroup: async (group, provider, model) => { loaded.push({ group, provider, model }); return null; },
        saveCompletedSectionGroup: async (group, _result, provider, model) => { saved.push({ group, provider, model }); },
      });
    expect(loaded).toHaveLength(9);
    expect(saved).toHaveLength(9);
    expect(loaded.every(item => item.provider === "groq" && item.model === "cache-model")).toBe(true);
    expect(saved.every(item => item.provider === "groq" && item.model === "cache-model")).toBe(true);
  });
});


describe("Groq rolling TPM retry accounting", () => {
  it("reserves the full estimated request cost again for every network retry", async () => {
    const acquire = vi.spyOn(sharedGroqTokenLimiter, "acquire").mockResolvedValue();
    vi.stubEnv("NODE_ENV", "production");
    let narrativeCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative" && narrativeCalls++ < 2) throw new TypeError("fetch failed");
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });
    try {
      await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
        .assess({ evidence: {}, sonicDna: null });
      expect(narrativeCalls).toBe(3);
      expect(acquire).toHaveBeenCalledTimes(11);
    } finally {
      vi.unstubAllEnvs();
      acquire.mockRestore();
    }
  });
});


describe("Gemini section cache provenance", () => {
  it("loads and saves fallback sections under Gemini identity rather than Groq identity", async () => {
    const loaded: Array<{ group: string; provider: string; model: string }> = [];
    const saved: Array<{ group: string; provider: string; model: string }> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });
    await new GeminiClient("test-gemini-key", "gemini-cache-model", mock as typeof fetch, async () => {})
      .assess({
        evidence: {}, sonicDna: null,
        loadCompletedSectionGroup: async (group, provider, model) => { loaded.push({ group, provider, model }); return null; },
        saveCompletedSectionGroup: async (group, _result, provider, model) => { saved.push({ group, provider, model }); },
      });
    expect(loaded).toHaveLength(9);
    expect(saved).toHaveLength(9);
    expect(loaded.every(item => item.provider === "gemini" && item.model === "gemini-cache-model")).toBe(true);
    expect(saved.every(item => item.provider === "gemini" && item.model === "gemini-cache-model")).toBe(true);
  });
});


describe("assessment section cache resilience", () => {
  it("does not fail a valid nine-section assessment when cache persistence is temporarily unavailable", async () => {
    let loadCalls = 0;
    let saveCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });
    const assessment = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({
        evidence: {}, sonicDna: null,
        loadCompletedSectionGroup: async () => { loadCalls++; throw new Error("temporary cache read failure"); },
        saveCompletedSectionGroup: async () => { saveCalls++; throw new Error("temporary cache write failure"); },
      });
    expect(assessment.assessmentVersion).toBe("3.0");
    expect(loadCalls).toBe(9);
    expect(saveCalls).toBe(9);
  });
});


describe("assessment section cache lease fencing", () => {
  it("does not swallow a lost worker lease while persisting a completed section", async () => {
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });
    await expect(new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({
        evidence: {}, sonicDna: null,
        saveCompletedSectionGroup: async () => { throw new Error("AUDIT_LEASE_LOST"); },
      })).rejects.toThrow("AUDIT_LEASE_LOST");
    expect(mock).toHaveBeenCalledTimes(1);
  });
});


describe("Groq narrative completion recovery", () => {
  it.each(["length", null])("retries concisely without raising the bounded completion allowance when finish_reason is %s", async finishReason => {
    const narrativeBudgets: number[] = [];
    const attempts: ProviderAttemptDiagnostic[] = [];
    let narrativeAttempts = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative") {
        narrativeBudgets.push(body.max_completion_tokens);
        narrativeAttempts++;
        if (narrativeAttempts === 1) {
          return new Response(JSON.stringify({
            choices: [{ finish_reason: finishReason, message: { content: '{"assessmentVersion":"3.0","executiveSummary":' } }],
            usage: { prompt_tokens: 2500, completion_tokens: 850, total_tokens: 3350 },
          }), { status: 200 });
        }
      }
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }],
        usage: { prompt_tokens: 2500, completion_tokens: 500, total_tokens: 3000 },
      }), { status: 200 });
    });

    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Completion Fixture" }, sonicDna: null, recordProviderAttempt: async attempt => { attempts.push(attempt); } });

    expect(result.assessmentVersion).toBe("3.0");
    expect(narrativeBudgets).toHaveLength(2);
    expect(narrativeBudgets[0]).toBe(850);
    expect(narrativeBudgets[1]).toBeGreaterThan(narrativeBudgets[0]);
    expect(narrativeBudgets[1]).toBe(1275);
    expect(attempts).toContainEqual(expect.objectContaining({ failureKind: "completion_truncated", failureClass: "completion_truncated", finishReason, completionTokenBudget: 850, actualUsage: { status: "reported", promptTokens: 2500, completionTokens: 850, totalTokens: 3350 } }));
    expect(mock.mock.calls.every(call => {
      const body = JSON.parse(String(call[1]?.body));
      const estimate = Math.ceil(new TextEncoder().encode(JSON.stringify({
        messages: body.messages, response_format: body.response_format,
      })).length / 3) + 256;
      return estimate + body.max_completion_tokens <= 8000;
    })).toBe(true);
  });
});


describe("production A&R provider capacity regressions", () => {
  it("continues concise Groq narrative recovery without escalating completion tokens or crossing the 8,000-token ceiling", async () => {
    const budgets: number[] = [];
    let narrativeCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative") {
        budgets.push(body.max_completion_tokens);
        narrativeCalls++;
        if (narrativeCalls <= 3) {
          const completion = budgets[budgets.length - 1];
          return new Response(JSON.stringify({
            choices: [{ finish_reason: "length", message: { content: '{"assessmentVersion":"3.0","executiveSummary":' } }],
            usage: { prompt_tokens: 2500, completion_tokens: completion, total_tokens: 2500 + completion },
          }), { status: 200 });
        }
      }
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }],
        usage: { prompt_tokens: 2500, completion_tokens: 500, total_tokens: 3000 },
      }), { status: 200 });
    });
    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Long Narrative Fixture" }, sonicDna: null });
    expect(result.assessmentVersion).toBe("3.0");
    expect(budgets).toHaveLength(4);
    expect(budgets[0]).toBe(850);
    expect(budgets[1]).toBe(1275);
    expect(budgets[2]).toBe(1913);
    expect(budgets[3]).toBe(2000);
    expect(mock.mock.calls.every(call => {
      const body = JSON.parse(String(call[1]?.body));
      const estimate = Math.ceil(new TextEncoder().encode(JSON.stringify({
        messages: body.messages, response_format: body.response_format,
      })).length / 3) + 256;
      return estimate + body.max_completion_tokens <= 8000;
    })).toBe(true);
  });


});


describe("Groq retry prompt-usage calibration", () => {
  it("uses reported prompt usage without escalating the completion allowance on a truncated narrative retry", async () => {
    const provenance = Object.fromEntries(Array.from({ length: 60 }, (_, index) => ["field" + index, {
      source: "musicbrainz_catalog_provider_" + index,
      provider: "musicbrainz",
      status: "recognized",
      confidence: 0.91,
      evidenceClass: "RECOGNIZED",
      value: ("source-attributed identity value " + index + " with supporting catalog detail ").repeat(3),
      normalizedValue: ("normalized identity value " + index + " with reconciled catalog detail ").repeat(3),
    }]));
    const evidence = {
      auditType: "MASTER-BASED AUDIT", sourceType: "master", artist: "Usage Calibration Fixture",
      title: "Long Evidence Track", isrc: "NGABC2600001",
      sourceProviders: ["musicbrainz", "audD", "lastfm"],
      fieldProvenance: provenance,
      identity: { artist: "Usage Calibration Fixture", title: "Long Evidence Track", isrc: "NGABC2600001" },
      reconciliation: { status: "RECONCILED", conflicts: [], matchedFields: ["artist", "title", "isrc"] },
    };
    const narrativeBudgets: number[] = [];
    let narrativeAttempts = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative") {
        narrativeBudgets.push(body.max_completion_tokens);
        narrativeAttempts++;
        if (narrativeAttempts === 1) {
          return new Response(JSON.stringify({
            choices: [{ finish_reason: "length", message: { content: '{"assessmentVersion":"3.0","executiveSummary":' } }],
            usage: { prompt_tokens: 2517, completion_tokens: body.max_completion_tokens, total_tokens: 2517 + body.max_completion_tokens },
          }), { status: 200 });
        }
      }
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }],
        usage: { prompt_tokens: 2517, completion_tokens: 500, total_tokens: 3017 },
      }), { status: 200 });
    });
    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence, sonicDna: null });
    expect(result.assessmentVersion).toBe("3.0");
    expect(narrativeBudgets.length).toBeGreaterThanOrEqual(2);
    expect(narrativeBudgets[0]).toBe(850);
    expect(narrativeBudgets[1]).toBe(1275);
  });
});


describe("provider completion finish-reason precedence", () => {
  it("does not treat a complete stop response as truncated merely because usage reaches its token allowance", async () => {
    const attempts: ProviderAttemptDiagnostic[] = [];
    const calls = new Map<string, number>();
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      calls.set(payload.sectionGroup, (calls.get(payload.sectionGroup) ?? 0) + 1);
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }],
        usage: { prompt_tokens: 2500, completion_tokens: body.max_completion_tokens, total_tokens: 2500 + body.max_completion_tokens },
      }), { status: 200 });
    });
    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Stop Finish Fixture" }, sonicDna: null,
        recordProviderAttempt: async attempt => { attempts.push(attempt); } });
    expect(result.assessmentVersion).toBe("3.0");
    expect(calls.get("narrative")).toBe(1);
    expect(attempts.some(attempt => attempt.failureKind === "completion_truncated")).toBe(false);
  });
});


describe("shared Groq and Gemini request token budget", () => {
  it("enforces the 8,000-token total ceiling and 256-token completion floor on every Gemini section", async () => {
    const requestBodies: Array<{ body: Record<string, any>; payload: Record<string, any> }> = [];
    const evidenceScorePromptPayloads: Array<Record<string, any>> = [];
    const releasePromptPayloads: Array<Record<string, any>> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      requestBodies.push({ body, payload });
      if (payload.sectionGroup === "evidence-score") evidenceScorePromptPayloads.push(payload);
      if (payload.sectionGroup === "release") releasePromptPayloads.push(payload);
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }],
      }), { status: 200 });
    });

    const evidence = {
      artist: "Budget Fixture",
      identity: { artist: "Budget Fixture", isrc: "USAAA2600001" },
      sourceProviders: ["musicbrainz", "audd", "lastfm"],
      fieldProvenance: Object.fromEntries(Array.from({ length: 80 }, (_, index) => ["field" + index, {
        source: "musicbrainz", provider: "musicbrainz", status: "recognized", confidence: 0.9,
        evidenceClass: "RECOGNIZED", value: ("verified source fact " + index + " ").repeat(12),
        normalizedValue: ("normalized source fact " + index + " ").repeat(12),
      }])),
    };
    const sonicDna = {
      provenance: "uploaded_audio_master", evidenceClass: "OBSERVED", analysisVersion: "fixture-v1",
      sourceProviders: ["essentia"], confidence: 0.91, bpm: 96, tempoConfidence: 0.92,
      key: "A minor", mode: "minor", moodTags: ["warm", "reflective"], genreTags: ["Afro R&B"],
      rhythmFeatures: { stability: 0.8, beatTimesSeconds: Array.from({ length: 128 }, (_, i) => i * 0.6) },
      harmonicFeatures: { tonalClarity: 0.7, segmentChroma: Array.from({ length: 128 }, () => Array(12).fill(0.1)) },
      acousticFeatureProfile: { status: "analyzed", descriptors: Object.fromEntries(Array.from({ length: 48 }, (_, i) => ["descriptor" + i, { median: i, p10: i - 1, p90: i + 1, unit: "fixture" }])) },
      vocalFeatures: { status: "analyzed", provenance: "fixture", confidence: 0.8, activitySegments: Array.from({ length: 128 }, (_, i) => ({ startSeconds: i, endSeconds: i + 1, meanLevelDbfs: -20 })) },
      vocalArrangementAnalysis: { status: "analyzed", segments: Array.from({ length: 128 }, (_, i) => ({ startSeconds: i, endSeconds: i + 1, role: "unknown", confidence: 0.7 })) },
      dynamicRangeDb: 8.2, rmsLevelDbfs: -18, rmsEnergy: 0.1, loudnessLufs: null, loudnessRangeLu: null, truePeakDbfs: -1,
      spectralCentroidHz: 1900, spectralBandwidthHz: 1200, spectralRolloffHz: 7000, zeroCrossingRate: 0.04,
      sampleRate: 44100, channels: 2, durationSeconds: 180,
      audioProperties: Object.fromEntries(Array.from({ length: 48 }, (_, i) => ["property" + i, "fixture-value-" + i])),
    };
    const catalogMetadata = Object.fromEntries(Array.from({ length: 4 }, (_, provider) => [
      "catalog-provider-" + provider,
      Object.fromEntries(Array.from({ length: 32 }, (_, field) => [
        "field-" + field, ("provider-returned supporting catalog detail " + provider + "-" + field + " ").repeat(12),
      ])),
    ]));

    const result = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence, sonicDna, catalogMetadata });

    expect(result.assessmentVersion).toBe("3.0");
    expect(requestBodies).toHaveLength(9);
    expect(new Set(requestBodies.map(({ payload }) => payload.sectionGroup)).size).toBe(9);
    expect(evidenceScorePromptPayloads).toHaveLength(1);
    expect(releasePromptPayloads).toHaveLength(1);

    // Assert on the requests made by this test, not process-global console logs
    // that can be intercepted from concurrently running provider tests.
    for (const { body } of requestBodies) {
      const estimatedInputTokens = Math.ceil(new TextEncoder().encode(JSON.stringify({
        messages: body.messages,
        response_format: body.response_format,
      })).length / 2) + 256;
      expect(estimatedInputTokens + body.max_tokens).toBeLessThanOrEqual(8000);
      expect(body.max_tokens).toBeGreaterThanOrEqual(256);
    }

    const evidenceScorePayload = evidenceScorePromptPayloads[0];
    expect(Object.keys(evidenceScorePayload.evidence.fieldProvenance)).toHaveLength(12);
    expect(evidenceScorePayload.evidence.fieldProvenance.field0).toMatchObject({
      source: "musicbrainz", status: "recognized", confidence: 0.9, evidenceClass: "RECOGNIZED",
    });
    // Full raw/normalized values remain in the persisted canonical evidence;
    // the score prompt uses source/status provenance and the compact identity record.
    expect(evidenceScorePayload.evidence.fieldProvenance.field0).not.toHaveProperty("value");
    expect(evidenceScorePayload.evidence.fieldProvenance.field0).not.toHaveProperty("normalizedValue");
    expect(evidenceScorePayload.evidence.identity).toMatchObject({ artist: "Budget Fixture", isrc: "USAAA2600001" });
    expect(evidenceScorePayload.evidence.fieldProvenance.field79).toBeUndefined();
    expect(evidenceScorePayload.catalogMetadata).toBeNull();
    expect(evidenceScorePayload.sonicDna).not.toHaveProperty("acousticFeatureProfile");
    expect(evidenceScorePayload.sonicDna).not.toHaveProperty("vocalArrangementAnalysis");
    expect(evidenceScorePayload.sonicDna.rhythmFeatures.stability).toBe(0.8);
    expect(evidenceScorePayload.sonicDna.rhythmFeatures.beatTimesSeconds).toBeUndefined();
    expect(evidenceScorePayload.sonicDna.harmonicFeatures.tonalClarity).toBe(0.7);
    expect(evidenceScorePayload.sonicDna.harmonicFeatures.segmentChroma).toBeUndefined();
    expect(releasePromptPayloads[0].sonicDna).toBeNull();
    const evidenceScoreRequest = requestBodies.find(({ payload }) => payload.sectionGroup === "evidence-score")?.body;
    expect(evidenceScoreRequest?.max_tokens).toBe(1000);
  });
});

const ALL_SECTION_GROUPS = [
  "narrative", "positioning", "release", "evidence-score", "production",
  "comparables", "promotion", "label-fit", "timeline",
];

function okSectionResponse(group: string): Response {
  return new Response(JSON.stringify({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(group)) } }],
    usage: { prompt_tokens: 2500, completion_tokens: 500, total_tokens: 3000 },
  }), { status: 200 });
}

function truncatedResponse(maxCompletionTokens: number): Response {
  return new Response(JSON.stringify({
    choices: [{ finish_reason: "length", message: { content: '{"assessmentVersion":"3.0","executiveSummary":' } }],
    usage: { prompt_tokens: 2500, completion_tokens: maxCompletionTokens, total_tokens: 2500 + maxCompletionTokens },
  }), { status: 200 });
}

/** Production estimator: bytes / 2 + 256 framing tokens. */
function assertSharedBudgetRespected(mock: ReturnType<typeof vi.fn>): void {
  for (const call of mock.mock.calls) {
    const body = JSON.parse(String(call[1]?.body));
    const estimate = Math.ceil(new TextEncoder().encode(JSON.stringify({
      messages: body.messages, response_format: body.response_format,
    })).length / 2) + 256;
    expect(estimate + body.max_completion_tokens).toBeLessThanOrEqual(8000);
    expect(body.max_completion_tokens).toBeGreaterThanOrEqual(256);
  }
}

describe("Groq mode-preserving recovery (production truncation regression)", () => {
  it("starts evidence-score in locally validated JSON-object mode to avoid Groq strict-schema HTTP 400", async () => {
    const scoreFormats: string[] = [];
    const groupsSeen = new Set<string>();
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      groupsSeen.add(payload.sectionGroup);
      if (payload.sectionGroup === "evidence-score") scoreFormats.push(body.response_format?.type);
      return okSectionResponse(payload.sectionGroup);
    });

    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Evidence Score Compatibility Fixture" }, sonicDna: null });

    expect(result.evidenceLabels).toHaveLength(1);
    expect(scoreFormats).toEqual(["json_object"]);
    expect([...groupsSeen].sort()).toEqual([...ALL_SECTION_GROUPS].sort());
    assertSharedBudgetRespected(mock);
  });


  it("keeps strict JSON-schema mode across repeated narrative truncation and completes all nine sections", async () => {
    const narrativeFormats: string[] = [];
    const narrativeBudgets: number[] = [];
    const narrativePayloads: Array<Record<string, any>> = [];
    const groupsSeen = new Set<string>();
    const attempts: ProviderAttemptDiagnostic[] = [];
    let narrativeCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      groupsSeen.add(payload.sectionGroup);
      if (payload.sectionGroup === "narrative") {
        narrativeCalls++;
        narrativeFormats.push(body.response_format?.type);
        narrativeBudgets.push(body.max_completion_tokens);
        narrativePayloads.push(payload);
        if (narrativeCalls <= 3) return truncatedResponse(body.max_completion_tokens);
      }
      return okSectionResponse(payload.sectionGroup);
    });

    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Truncation Fixture" }, sonicDna: null, recordProviderAttempt: async attempt => { attempts.push(attempt); } });

    expect(result.assessmentVersion).toBe("3.0");
    expect(narrativeFormats).toEqual(["json_schema", "json_schema", "json_schema", "json_schema"]);
    expect(narrativeBudgets).toEqual([850, 1275, 1913, 2000]);
    // Strict mode never injects a duplicate outputSchema into the user payload.
    expect(narrativePayloads.every(item => item.outputSchema === undefined)).toBe(true);
    expect([...groupsSeen].sort()).toEqual([...ALL_SECTION_GROUPS].sort());
    expect(attempts.filter(attempt => attempt.failureKind === "completion_truncated")).toHaveLength(3);
    assertSharedBudgetRespected(mock);
  });

  it("keeps locally validated JSON-object mode when evidence-score truncates, without dropping later sections", async () => {
    const scoreFormats: string[] = [];
    const scoreBudgets: number[] = [];
    const groupsSeen = new Set<string>();
    let scoreCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      groupsSeen.add(payload.sectionGroup);
      if (payload.sectionGroup === "evidence-score") {
        scoreCalls++;
        scoreFormats.push(body.response_format?.type);
        scoreBudgets.push(body.max_completion_tokens);
        if (scoreCalls === 1) return truncatedResponse(body.max_completion_tokens);
      }
      return okSectionResponse(payload.sectionGroup);
    });

    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Score Truncation Fixture" }, sonicDna: null });

    expect(result.evidenceLabels).toHaveLength(1);
    expect(scoreFormats).toEqual(["json_object", "json_object"]);
    expect(scoreBudgets[1]).toBeGreaterThan(scoreBudgets[0]);
    expect([...groupsSeen].sort()).toEqual([...ALL_SECTION_GROUPS].sort());
    assertSharedBudgetRespected(mock);
  });

  it("retains exact field-level word minima on narrative repair within the 8,000-token budget", async () => {
    const verbose = (label: string, index: number) => (label + " " + index
      + " with source-attributed supporting catalog detail ").repeat(12);
    // The production projection bounds provenance to twelve canonical fields.
    // At the 8,000-token budget this fixture should not need an extra compaction pass.
    const provenance = Object.fromEntries(Array.from({ length: 12 }, (_, index) => ["field" + index, {
      source: verbose("source", index),
      provider: verbose("provider", index),
      status: verbose("status", index),
      confidence: 0.91,
      evidenceClass: verbose("evidenceClass", index),
      value: verbose("value", index),
      normalizedValue: verbose("normalizedValue", index),
      matchStatus: verbose("matchStatus", index),
    }]));
    const evidence = {
      auditType: "MASTER-BASED AUDIT", sourceType: "master", artist: "Compacted Repair Fixture",
      title: "Long Evidence Track", isrc: "NGABC2600001",
      artistDevelopmentContext: { careerStage: "Independent developing artist", artistGoals: ["Develop a distinctive original repertoire and build live performance capability."], repertoire: ["Original R&B recordings and live vocal performances."] },
      sourceProviders: ["musicbrainz", "audD", "lastfm"],
      fieldProvenance: provenance,
      identity: { artist: "Compacted Repair Fixture", title: "Long Evidence Track", isrc: "NGABC2600001" },
      reconciliation: { status: "RECONCILED", conflicts: [], matchedFields: ["artist", "title", "isrc"] },
    };
    let narrativeCalls = 0;
    const retryFormats: string[] = [];
    const retryCorrections: string[] = [];
    const recoveryEvents: Array<Record<string, unknown>> = [];
    const info = vi.spyOn(console, "info").mockImplementation((...args: unknown[]) => {
      const text = String(args[0] ?? "");
      if (!text.includes("prompt_budget_recovery")) return;
      try {
        const event = JSON.parse(text) as Record<string, unknown>;
        if (event.group === "narrative") recoveryEvents.push(event);
      } catch { /* non-JSON diagnostics are irrelevant here */ }
    });
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative") {
        narrativeCalls++;
        if (narrativeCalls > 1) {
          retryFormats.push(body.response_format?.type);
          retryCorrections.push(String(payload.correction ?? ""));
        }
        if (narrativeCalls === 1) {
          const value = p("narrative");
          // 27 words is below the flexible floor (28) for the 35-word target.
          value.creativeIdentity = Array.from({ length: 27 }, (_, index) => "identity" + index).join(" ");
          return new Response(JSON.stringify({
            choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }],
            usage: { prompt_tokens: 2500, completion_tokens: 500, total_tokens: 3000 },
          }), { status: 200 });
        }
      }
      return okSectionResponse(payload.sectionGroup);
    });

    let result: Awaited<ReturnType<GroqClient["assess"]>>;
    try {
      result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
        .assess({ evidence, sonicDna: null });
    } finally {
      info.mockRestore();
    }

    expect(result.assessmentVersion).toBe("3.0");
    // The 8,000-token budget leaves enough room for this already-projected repair prompt.
    // Compaction is only expected when the actual prompt exceeds its completion reserve.
    expect(recoveryEvents.every(event => event.group === "narrative" && Number(event.estimatedInputTokensAfter) <= Number(event.estimatedInputTokensBefore))).toBe(true);
    expect(retryCorrections.length).toBeGreaterThan(0);
    // Compaction must never discard the exact field/minimum repair guidance.
    expect(retryCorrections[0]).toContain("creativeIdentity must contain at least 35 words");
    expect(retryFormats[0]).toBe("json_schema");
    expect(result.creativeIdentity.trim().split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(35);
    assertSharedBudgetRespected(mock);
  });
});


describe("Groq usage-calibrated retry headroom", () => {
  it("uses verified prompt usage to increase completion headroom after a truncated evidence-score response", async () => {
    const provenance = Object.fromEntries(Array.from({ length: 60 }, (_, index) => ["field" + index, {
      source: "musicbrainz_catalog_provider_" + index,
      provider: "musicbrainz",
      status: "recognized",
      confidence: 0.91,
      evidenceClass: "RECOGNIZED",
      value: ("source-attributed identity value " + index + " with supporting catalog detail ").repeat(3),
      normalizedValue: ("normalized identity value " + index + " with reconciled catalog detail ").repeat(3),
    }]));
    const evidence = {
      auditType: "MASTER-BASED AUDIT", sourceType: "master", artist: "Usage Calibration Evidence Fixture",
      title: "Long Evidence Track", isrc: "NGABC2600001",
      sourceProviders: ["musicbrainz", "audD", "lastfm"],
      fieldProvenance: provenance,
      identity: { artist: "Usage Calibration Evidence Fixture", title: "Long Evidence Track", isrc: "NGABC2600001" },
      reconciliation: { status: "RECONCILED", conflicts: [], matchedFields: ["artist", "title", "isrc"] },
    };
    const scoreBudgets: number[] = [];
    let scoreAttempts = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "evidence-score") {
        scoreBudgets.push(body.max_completion_tokens);
        scoreAttempts++;
        if (scoreAttempts === 1) {
          return new Response(JSON.stringify({
            choices: [{ finish_reason: "length", message: { content: '{"evidenceGaps":[' } }],
            usage: { prompt_tokens: 3204, completion_tokens: body.max_completion_tokens, total_tokens: 3204 + body.max_completion_tokens },
          }), { status: 200 });
        }
      }
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }],
        usage: { prompt_tokens: 3204, completion_tokens: 500, total_tokens: 3704 },
      }), { status: 200 });
    });
    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence, sonicDna: null });
    expect(result.assessmentVersion).toBe("3.0");
    expect(scoreBudgets.length).toBeGreaterThanOrEqual(2);
    expect(scoreBudgets[0]).toBeGreaterThanOrEqual(256);
    expect(scoreBudgets[1]).toBeGreaterThan(scoreBudgets[0]);
    expect(scoreBudgets[1]).toBeLessThanOrEqual(2000);
  });
});


describe("Groq JSON-object response-format recovery", () => {
  it("retries evidence-score without response_format when Groq rejects JSON-object mode", async () => {
    const scoreFormats: Array<string | undefined> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "evidence-score") {
        scoreFormats.push(body.response_format?.type);
        if (body.response_format?.type === "json_object") {
          return new Response(JSON.stringify({
            error: {
              code: "invalid_request_error",
              type: "invalid_request_error",
              message: "response_format json_object is not supported for this model",
            },
          }), { status: 400 });
        }
      }
      return okSectionResponse(payload.sectionGroup);
    });

    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "JSON-object response-format fixture" }, sonicDna: null });

    expect(result.evidenceLabels).toHaveLength(1);
    expect(scoreFormats).toEqual(["json_object", undefined]);
  });
});


describe("Gemini evidence-score JSON-mode recovery", () => {
  it("keeps provider-enforced JSON mode across repeated malformed evidence-score responses", async () => {
    const formats: Array<string | undefined> = [];
    let evidenceCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "evidence-score") {
        evidenceCalls++;
        formats.push(body.response_format?.type);
        if (evidenceCalls <= 3) {
          return new Response(JSON.stringify({
            choices: [{ finish_reason: "stop", message: { content: '{"evidenceGaps":' } }],
            usage: { prompt_tokens: 3300, completion_tokens: 700, total_tokens: 4000 },
          }), { status: 200 });
        }
      }
      return okSectionResponse(payload.sectionGroup);
    });

    const result = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Gemini malformed JSON fixture" }, sonicDna: null });

    expect(result.evidenceLabels).toHaveLength(1);
    expect(evidenceCalls).toBe(4);
    expect(formats).toEqual(["json_object", "json_object", "json_object", "json_object"]);
  });
});

describe("Groq evidence-score rate-limit recovery", () => {
  it("honors a 125-second Retry-After instead of retrying inside the provider's cooldown", async () => {
    let narrativeCalls = 0;
    const delays: number[] = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative" && narrativeCalls++ === 0) {
        return new Response(JSON.stringify({ error: { code: "rate_limit_exceeded", message: "try again later" } }), {
          status: 429,
          headers: { "retry-after": "125" },
        });
      }
      return okSectionResponse(payload.sectionGroup);
    });

    const result = await new GroqClient("test-groq-key", "test-model", mock as typeof fetch, async ms => { delays.push(ms); })
      .assess({ evidence: { artist: "Groq retry-after fixture" }, sonicDna: null });

    expect(result.assessmentVersion).toBe("3.0");
    expect(delays[0]).toBeGreaterThanOrEqual(125_000);
    expect(delays[0]).toBeLessThanOrEqual(150_000);
  });
});


describe("external research prompt routing", () => {
  it("gives sourced research to strategic sections but not production/audio analysis", async () => {
    const prompts: Array<{ group: string; evidence: Record<string, unknown> }> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      prompts.push({ group: payload.sectionGroup, evidence: payload.evidence });
      return okSectionResponse(payload.sectionGroup);
    });
    const externalResearch = {
      status: "available",
      query: { artist: "Test Artist", title: "Test Track" },
      items: [{
        source: "wikipedia", sourceName: "Wikipedia",
        sourceUrl: "https://en.wikipedia.org/wiki/Test_Artist",
        title: "Test Artist", summary: "A dated secondary-source biography describing the artist background, documented career milestones, earlier releases, and cultural context that can inform positioning without proving this track sound or audience demand.",
        sourceQuality: "secondary", confidence: 0.62,
        retrievedAt: "2026-11-30T12:00:00.000Z", use: "context_only",
      }],
      limitations: [],
    };
    await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Test Artist", title: "Test Track", externalResearch }, sonicDna: null });
    const assertSourcedResearch = (group: string, minSummaryLength: number) => {
      const research = prompts.find(item => item.group === group)?.evidence.externalResearch as {
        items?: Array<{ summary?: string; sourceUrl?: string; retrievedAt?: string; sourceName?: string }>;
      };
      expect(research?.items?.[0]).toMatchObject({
        sourceName: "Wikipedia",
        sourceUrl: "https://en.wikipedia.org/wiki/Test_Artist",
        retrievedAt: "2026-11-30T12:00:00.000Z",
      });
      expect(research?.items?.[0]?.summary?.length).toBeGreaterThan(minSummaryLength);
    };
    assertSourcedResearch("narrative", 100);
    assertSourcedResearch("comparables", 100);
    for (const group of ["positioning", "release", "promotion", "label-fit", "timeline"]) {
      assertSourcedResearch(group, 100);
    }
    expect(prompts.find(item => item.group === "evidence-score")?.evidence.externalResearch).toBeUndefined();

    expect(prompts.find(item => item.group === "production")?.evidence.externalResearch).toBeUndefined();
  });
});


describe("Gemini narrative abstention acceptance", () => {
  it("accepts concise narrative output without padding or retrying", async () => {
    const narrativeBudgets: number[] = [];
    let narrativeCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative") {
        narrativeBudgets.push(Number(body.max_tokens));
        narrativeCalls++;
        if (narrativeCalls === 1) {
          const value = p("narrative");
          value.executiveSummary = Array.from({ length: 40 }, (_, index) => "summary" + index).join(" ");
          value.creativeIdentity = Array.from({ length: 16 }, (_, index) => "identity" + index).join(" ");
          return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }] }), { status: 200 });
        }
      }
      return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });

    const result = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Gemini Narrative Budget Fixture" }, sonicDna: null });

    expect(result.executiveSummary).toBe(Array.from({ length: 40 }, (_, index) => "summary" + index).join(" "));
    expect(result.creativeIdentity).toBe(Array.from({ length: 16 }, (_, index) => "identity" + index).join(" "));
    expect(narrativeCalls).toBe(1);
    expect(narrativeBudgets).toHaveLength(1);
  });
});

describe("Gemini concise-field acceptance across assessment groups", () => {
  it.each([
    { group: "release", path: "releaseStrategy.recommendation", words: 22 },
    { group: "production", path: "industryPractice", words: 19 },
    { group: "comparables", path: "laneHypothesis", words: 10 },
    { group: "promotion", path: "promotionPlan.preRelease", words: 10 },
    { group: "label-fit", path: "labelPartnerFit.partnerProfile", words: 19 },
   ])("accepts concise $group fields without a padding retry", async ({ group, path, words }) => {
    const budgets: number[] = [];
    let calls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === group) {
        budgets.push(Number(body.max_tokens));
        calls++;
        if (calls === 1) {
          const value = p(group);
          const parts = path.split(".");
          let target = value as Record<string, any>;
          for (const part of parts.slice(0, -1)) target = target[part] as Record<string, any>;
          target[parts[parts.length - 1]] = Array.from({ length: words }, (_, index) => "short" + index).join(" ");
          return new Response(JSON.stringify({
            choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }],
          }), { status: 200 });
        }
      }
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }],
      }), { status: 200 });
    });

    const result = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Gemini Section Recovery Fixture" }, sonicDna: null });

    expect(result.assessmentVersion).toBe("3.0");
    expect(calls).toBe(1);
    expect(budgets).toHaveLength(1);
  });

  it("accepts a concise timeline phase only when every execution gate is present", async () => {
    let calls = 0;
    const budgets: number[] = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      const value = p(payload.sectionGroup) as any;
      if (payload.sectionGroup === "timeline") {
        calls++;
        budgets.push(Number(body.max_tokens));
        value.executionPlan.days30 = "Days 1–30 — Reconcile source records. Owner: A&R role. Deliverables: identity register. Evidence: provider records. Success measure: fields attributed. Deadline: Day 30. Dependencies: source access. Go / hold: hold until cleared.";
      }
      return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }] }), { status: 200 });
    });

    const result = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Gemini concise timeline fixture" }, sonicDna: null });

    expect(result.assessmentVersion).toBe("3.0");
    expect(calls).toBe(1);
    expect(budgets).toHaveLength(1);
    expect(result.executionPlan.days30).toContain("Success measure:");
  });
});

it("requires post-release promotion actions when the canonical lifecycle is POST_RELEASE", async () => {
  const attempts: Array<Record<string, unknown>> = [];
  let promotionCalls = 0;
  const postReleasePromotion = {
    preRelease: "Not applicable: the recording has already been released; this phase is closed and should not be scheduled.",
    releaseWindow: "Retrospective audit only: verify actual distributor delivery, platform availability and source-attributed release dates; no upcoming release-window activation is proposed.",
    postRelease: "Run a post-release content refresh and audience-development test using artist-approved assets, then qualify media and curator re-pitch opportunities. Record dates, permissions, sources and attributable outcomes; do not imply placements or results.",
    contentIdeas: [], pitchingAngles: [], playlistCategories: [],
    industryPractice: "Industry practice only: use approved assets and rights-cleared excerpts, and report only attributable activity.",
  };
  const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const payload = JSON.parse(body.messages[1].content);
    const group = payload.sectionGroup as string;
    const value = p(group) as any;
    if (group === "promotion") {
      promotionCalls += 1;
      value.promotionPlan = promotionCalls === 1
        ? {
            preRelease: "Prepare a pre-release campaign and schedule teasers before launch.",
            releaseWindow: "Schedule the upcoming release window and coordinate release-day launch activity.",
            postRelease: "No post-release activity is required.",
            contentIdeas: [], pitchingAngles: [], playlistCategories: [], industryPractice: "",
          }
        : postReleasePromotion;
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }), { status: 200 });
  });
  const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
    .assess({
      evidence: { releaseLifecycle: "POST_RELEASE", releaseLifecycleReason: "A DSP link was supplied.", sourceCombination: "master_and_dsp" },
      sonicDna: null,
      recordProviderAttempt: async attempt => { attempts.push(attempt as unknown as Record<string, unknown>); },
    });
  expect(promotionCalls).toBeGreaterThan(1);
  expect(result.promotionPlan.preRelease).toMatch(/not applicable/i);
  expect(result.promotionPlan.releaseWindow).toMatch(/retrospective audit/i);
  expect(result.promotionPlan.postRelease).toMatch(/post-release content refresh/i);
  expect(attempts.some(attempt => attempt.group === "promotion" && attempt.validationIssues?.[0]?.code === "promotion_lifecycle_misaligned")).toBe(true);
});

it("rejects a pre-release 30/60/90 plan when the canonical lifecycle is POST_RELEASE", async () => {
  const attempts: Array<Record<string, unknown>> = [];
  let timelineCalls = 0;
  const postReleasePlan = {
    days30: "Days 1–30 — Complete a catalogue audit of the existing release and exact uploaded-master version, then close rights and metadata gaps. Owner: A&R lead. Deliverables: version audit and rights register. Evidence: source records and contracts. Success measure: every mismatch has an owner and next action. Deadline: Day 30. Dependencies: provider access. Go / hold: hold re-pitching until identity is matched.",
    days60: "Days 31–60 — Run a post-release content refresh and artist-approved excerpt tests, then qualify relevant media and curator re-pitch opportunities. Owner: Campaign lead. Deliverables: approved content pack and outreach shortlist. Evidence: artist approval and dated research. Success measure: assets approved and leads qualified. Deadline: Day 60. Dependencies: rights clearance. Go / hold: activate only approved, eligible pitches.",
    days90: "Days 61–90 — Complete a post-release engagement review using authenticated platform analytics and documented partner responses, then decide the next catalogue growth cycle. Owner: A&R lead. Deliverables: dated performance review and next-cycle plan. Evidence: provider reports and outreach log. Success measure: every result source-attributed. Deadline: Day 90. Dependencies: analytics access. Go / hold: scale only where evidence supports.",
  };
  const preReleasePlan = {
    days30: "Days 1–30 — Complete a pre-release readiness review and prepare the release package. Owner: A&R lead. Deliverables: readiness checklist. Evidence: supplied records. Success measure: checklist completed. Deadline: Day 30. Dependencies: artist approval. Go / hold: hold until ready.",
    days60: "Days 31–60 — Prepare a pre-release campaign and schedule the upcoming release window. Owner: Campaign lead. Deliverables: launch plan. Evidence: release brief. Success measure: plan approved. Deadline: Day 60. Dependencies: assets. Go / hold: launch when approved.",
    days90: "Days 61–90 — Execute the release-day rollout and monitor the launch. Owner: Campaign lead. Deliverables: launch report. Evidence: platform reporting. Success measure: launch completed. Deadline: Day 90. Dependencies: distribution. Go / hold: proceed when delivered.",
  };
  const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const payload = JSON.parse(body.messages[1].content);
    const group = payload.sectionGroup as string;
    const value = p(group) as any;
    if (group === "timeline") {
      timelineCalls += 1;
      value.executionPlan = timelineCalls === 1 ? preReleasePlan : postReleasePlan;
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }), { status: 200 });
  });
  const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
    .assess({
      evidence: { releaseLifecycle: "POST_RELEASE", releaseLifecycleReason: "A DSP link was supplied.", sourceCombination: "master_and_dsp" },
      sonicDna: null,
      recordProviderAttempt: async attempt => { attempts.push(attempt as unknown as Record<string, unknown>); },
    });
  expect(timelineCalls).toBeGreaterThan(1);
  expect(result.executionPlan.days30).toContain("catalogue audit");
  expect(result.executionPlan.days60).toContain("post-release content refresh");
  expect(result.executionPlan.days90).toContain("post-release engagement review");
  expect(attempts.some(attempt => attempt.group === "timeline" && attempt.failureKind === "schema_violation")).toBe(true);
});

it("does not let an earlier negated sentence hide later pre-release or release-window actions", async () => {
  let promotionCalls = 0;
  const validPostRelease = {
    preRelease: "Not applicable: the release already exists; do not schedule pre-release activity.",
    releaseWindow: "Retrospective audit only: review delivery history; no new release-window rollout is proposed.",
    postRelease: "Post-release catalogue and content refresh, qualified partner research and attributable audience-development tests.",
    contentIdeas: [], pitchingAngles: [], playlistCategories: [], industryPractice: "",
  };
  const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const payload = JSON.parse(body.messages[1].content);
    const group = payload.sectionGroup as string;
    const value = p(group) as any;
    if (group === "promotion") {
      promotionCalls += 1;
      value.promotionPlan = promotionCalls === 1 ? {
        preRelease: "Not applicable. Prepare a pre-release campaign for the upcoming launch.",
        releaseWindow: "Retrospective audit only. Schedule the upcoming release window and launch activity.",
        postRelease: "Post-release catalogue refresh and audience development.",
        contentIdeas: [], pitchingAngles: [], playlistCategories: [], industryPractice: "",
      } : validPostRelease;
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }), { status: 200 });
  });
  const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
    .assess({ evidence: { releaseLifecycle: "POST_RELEASE" }, sonicDna: null });
  expect(promotionCalls).toBeGreaterThan(1);
  expect(result.promotionPlan.preRelease).toMatch(/Not applicable/i);
  expect(result.promotionPlan.releaseWindow).toMatch(/Retrospective audit only/i);
});

it("accepts valid post-release phases that do not repeat lifecycle keywords", async () => {
  let timelineCalls = 0;
  const plan = {
    days30: "Days 1–30 — Reconcile the existing catalogue entry against the uploaded master and document unresolved version and rights questions. Owner: A&R lead. Deliverables: comparison register. Evidence: source records and rights documents. Success measure: each discrepancy has a documented decision. Deadline: Day 30. Dependencies: catalogue access. Go / hold: hold external pitching until identity and permissions are clear.",
    days60: "Days 31–60 — Review artist-approved content assets and select two measurable audience-development tests based on the available creative brief. Owner: Campaign lead. Deliverables: approved test brief. Evidence: artist approvals and dated research. Success measure: tests have owners and attributable measures. Deadline: Day 60. Dependencies: rights clearance. Go / hold: proceed only with approved assets.",
    days90: "Days 61–90 — Review attributable engagement and documented partner responses, then decide which activities merit another cycle. Owner: A&R lead. Deliverables: outcome review and next-cycle decision. Evidence: authenticated analytics and outreach log. Success measure: every outcome is source-attributed. Deadline: Day 90. Dependencies: analytics access. Go / hold: scale only where evidence supports.",
  };
  const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const payload = JSON.parse(body.messages[1].content);
    const group = payload.sectionGroup as string;
    const value = p(group) as any;
    if (group === "timeline") {
      timelineCalls += 1;
      value.executionPlan = plan;
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }), { status: 200 });
  });
  const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
    .assess({ evidence: { releaseLifecycle: "POST_RELEASE" }, sonicDna: null });
  expect(timelineCalls).toBe(1);
  expect(result.executionPlan.days90).toContain("Review attributable engagement");
});

it("repairs empty essential A&R fields with explicit evidence-bounded narratives", async () => {
  const attempts: Array<Record<string, unknown>> = [];
  const seen = new Map<string, number>();
  const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const payload = JSON.parse(body.messages[1].content);
    const group = payload.sectionGroup as string;
    const count = (seen.get(group) ?? 0) + 1;
    seen.set(group, count);
    const value = p(group) as any;
    if (count === 1 && group === "narrative") {
      value.executiveSummary = "";
      value.creativeIdentity = "";
      value.strengths = [];
      value.risks = [];
    }
    if (count === 1 && group === "production") {
      value.productionArrangementGuidance = "";
      value.industryPractice = "";
      value.listeningChecks = [];
    }
    if (count === 1 && group === "promotion") {
      value.promotionPlan = {
        preRelease: "", releaseWindow: "", postRelease: "",
        contentIdeas: [], pitchingAngles: [], playlistCategories: [], industryPractice: "",
      };
    }
    if (count === 1 && group === "timeline") {
      value.executionPlan = { days30: "", days60: "", days90: "" };
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }), { status: 200 });
  });
  const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
    .assess({ evidence: {}, sonicDna: null, recordProviderAttempt: async attempt => { attempts.push(attempt as unknown as Record<string, unknown>); } });

  expect(result.executiveSummary.trim().length).toBeGreaterThan(0);
  expect(result.creativeIdentity.trim().length).toBeGreaterThan(0);
  expect(result.productionArrangementGuidance.trim().length).toBeGreaterThan(0);
  expect(result.promotionPlan.preRelease.trim().length).toBeGreaterThan(0);
  expect(result.promotionPlan.releaseWindow.trim().length).toBeGreaterThan(0);
  expect(result.promotionPlan.postRelease.trim().length).toBeGreaterThan(0);
  expect(result.executionPlan.days30.length).toBeGreaterThan(24);
  expect(result.executionPlan.days60.length).toBeGreaterThan(24);
  expect(result.executionPlan.days90.length).toBeGreaterThan(24);
  expect(new Set([result.executionPlan.days30, result.executionPlan.days60, result.executionPlan.days90]).size).toBe(3);
  for (const group of ["narrative", "production", "promotion", "timeline"]) {
    expect(seen.get(group)).toBeGreaterThan(1);
    if (group === "timeline") {
      expect(attempts.some(attempt => attempt.group === group
        && attempt.failureKind === "schema_violation"
        && attempt.validationIssues?.some(issue => issue.code === "timeline_semantic_incomplete"))).toBe(true);
    } else {
      expect(attempts.some(attempt => attempt.group === group && attempt.failureKind === "threshold_violation")).toBe(true);
    }
  }
});

describe("Groq daily-cap retry reset", () => {
  it("uses a finite provider Retry-After as the daily-cap expiry instead of blocking Groq until UTC midnight", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T14:00:00.000Z"));
    vi.stubEnv("NODE_ENV", "production");
    clearAssessmentProviderUnavailable();
    const limiterReservation = vi.spyOn(sharedGroqTokenLimiter, "acquire").mockResolvedValue({ at: Date.now(), tokens: 1 });
    let narrativeCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative" && narrativeCalls++ === 0) {
        return new Response(JSON.stringify({ error: { message: "Rate limit reached: tokens per day (TPD) limit exceeded. Try again shortly." } }), {
          status: 429,
          headers: { "retry-after": "164" },
        });
      }
      return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(p(payload.sectionGroup)) } }] }), { status: 200 });
    });
    const client = new GroqClient("test-groq-key", "test-model", mock as typeof fetch, async () => {});
    try {
      await expect(client.assess({ evidence: {}, sonicDna: null })).rejects.toThrow("AI capacity reached for now");
      expect(getAssessmentProviderReadiness({ GROQ_API_KEY: "test-groq-key" }).find(item => item.provider === "groq"))
        .toMatchObject({ usable: false, reason: "daily_capacity" });

      await vi.advanceTimersByTimeAsync(165_000);
      const result = await client.assess({ evidence: {}, sonicDna: null });
      expect(result.assessmentVersion).toBe("3.0");
      expect(getAssessmentProviderReadiness({ GROQ_API_KEY: "test-groq-key" }).find(item => item.provider === "groq"))
        .toMatchObject({ usable: true, reason: null });
    } finally {
      limiterReservation.mockRestore();
      vi.useRealTimers();
      vi.unstubAllEnvs();
      clearAssessmentProviderUnavailable();
    }
  });
});


describe("Groq evidence-score completion headroom", () => {
  it("reserves 1,500 completion tokens up front and accepts concise complete rationales without a correction call", async () => {
    const budgets: number[] = [];
    let evidenceScoreCalls = 0;
    const conciseRationale = "Measured evidence supports this limited finding, while source gaps remain and should be checked during a complete listening review before final approval.";
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "evidence-score") {
        evidenceScoreCalls++;
        budgets.push(Number(body.max_completion_tokens));
        const value = p("evidence-score") as Record<string, any>;
        for (const score of Object.values(value.scorecard) as Array<Record<string, unknown>>) {
          score.rationale = conciseRationale;
        }
        return new Response(JSON.stringify({
          choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }],
          usage: { prompt_tokens: 2800, completion_tokens: 1100, total_tokens: 3900 },
        }), { status: 200 });
      }
      return okSectionResponse(payload.sectionGroup);
    });

    const result = await new GroqClient("test-groq-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Groq Evidence Score Budget Fixture" }, sonicDna: null });

    expect(result.assessmentVersion).toBe("3.0");
    expect(evidenceScoreCalls).toBe(1);
    expect(budgets).toEqual([1500]);
  });
});


describe("evidence-adaptive assessment policy", () => {
  it("avoids universal tempo weights and permits provisional structural evidence without forced role labels", async () => {
    let systemPrompt = "";
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative" && !systemPrompt) systemPrompt = String(body.messages[0].content);
      return okSectionResponse(payload.sectionGroup);
    });
    await new GroqClient("test-groq-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Evidence-adaptive policy fixture" }, sonicDna: null });
    expect(systemPrompt).toContain("never impose a fixed tempo weight");
    expect(systemPrompt).toContain("retain neutral/provisional labels");
    expect(systemPrompt).toContain("abstain only on unsupported roles");
    expect(systemPrompt).toContain("Do not force a fixed number of strengths, risks, campaign actions");
    expect(systemPrompt).toContain("planning horizons, not mandatory milestones or equal workloads");
    expect(systemPrompt).toContain("Separate evidence confidence from business priority");
    expect(systemPrompt).toContain("note counter-evidence");
    expect(systemPrompt).not.toContain("at most 15%");
    expect(systemPrompt).not.toContain("confidence >=0.5");
  });
});

describe("A&R narrative prompt budget", () => {
  it("keeps the narrative system instructions compact enough to leave room for evidence and completion", async () => {
    let narrativeSystemBytes = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "narrative" && narrativeSystemBytes === 0) {
        narrativeSystemBytes = new TextEncoder().encode(body.messages[0].content).length;
      }
      return okSectionResponse(payload.sectionGroup);
    });
    await new GroqClient("test-groq-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Prompt budget fixture" }, sonicDna: null });
    expect(narrativeSystemBytes).toBeLessThanOrEqual(4800);
  });
});
