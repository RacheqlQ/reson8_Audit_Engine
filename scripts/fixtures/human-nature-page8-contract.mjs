import { humanNatureAuditInput } from "./human-nature-audit-input.mjs";

// Sanitized, synthetic report-contract fixture. It contains metadata and generated measurements only;
// no copyrighted audio bytes, stems, lyrics or copied recording content are committed.
const input=structuredClone(humanNatureAuditInput);
const humanReviewedKey={tonic:"D",mode:"major",relativeMajor:null,relativeMinor:"B",source:"operator_review",reviewedAt:"2026-12-16T22:00:00.000Z"};
const durationSeconds=247.6;
const inferredSections=[
 {index:1,label:"Intro",startSeconds:0,endSeconds:8,clusterId:null,similarityScore:null,ruleFired:"INTRO_BEFORE_FIRST_VOCAL_ONSET",confidence:.72,status:"PROVISIONAL",reason:"Quiet opening before first vocal-like onset."},
 {index:2,label:"Verse 1",startSeconds:8,endSeconds:42,clusterId:"verse-A",similarityScore:.94,ruleFired:"REPEATED_LOWER_ENERGY_VOCAL_CLUSTER_BEFORE_CHORUS",confidence:.68,status:"PROVISIONAL",reason:"Repeated lower-energy vocal-active cluster."},
 {index:3,label:"Pre-Chorus",startSeconds:42,endSeconds:56,clusterId:null,similarityScore:null,ruleFired:"RISING_4_TO_16S_SECTION_BEFORE_CHORUS",confidence:.63,status:"PROVISIONAL",reason:"Rising-energy section immediately before chorus."},
 {index:4,label:"Chorus 1",startSeconds:56,endSeconds:84,clusterId:"chorus-A",similarityScore:.96,ruleFired:"REPEATED_HIGH_ENERGY_VOCAL_DENSE_CLUSTER",confidence:.82,status:"PROVISIONAL",reason:"Repeated high-energy vocal-dense cluster."},
 {index:5,label:"Verse 2",startSeconds:84,endSeconds:118,clusterId:"verse-A",similarityScore:.94,ruleFired:"REPEATED_LOWER_ENERGY_VOCAL_CLUSTER_BEFORE_CHORUS",confidence:.68,status:"PROVISIONAL",reason:"Repeated lower-energy vocal-active cluster."},
 {index:6,label:"Chorus 2",startSeconds:118,endSeconds:146,clusterId:"chorus-A",similarityScore:.95,ruleFired:"REPEATED_HIGH_ENERGY_VOCAL_DENSE_CLUSTER",confidence:.82,status:"PROVISIONAL",reason:"Repeated high-energy vocal-dense cluster."},
 {index:7,label:"Bridge",startSeconds:146,endSeconds:174,clusterId:null,similarityScore:null,ruleFired:"NON_REPEATING_CONTRAST_AFTER_SECOND_CHORUS",confidence:.66,status:"PROVISIONAL",reason:"Non-repeating contrast after second chorus."},
 {index:8,label:"Final Chorus",startSeconds:174,endSeconds:226,clusterId:"chorus-A",similarityScore:.93,ruleFired:"FINAL_CHORUS_AT_CLOSING_SLOT",confidence:.86,status:"PROVISIONAL",reason:"Final chorus is no lower than the strongest earlier chorus."},
 {index:9,label:"Outro",startSeconds:226,endSeconds:durationSeconds,clusterId:null,similarityScore:null,ruleFired:"OUTRO_AFTER_LAST_CHORUS_FADING_OR_LOOPED",confidence:.71,status:"PROVISIONAL",reason:"Closing section decays after final chorus."}
];
const sectionLevel=[1.15,2.25,3.05,4.05,2.3,4.0,2.4,4.9,1.4];
const energyOverTime=[];
for(let timeSeconds=1.5;timeSeconds<=durationSeconds-1.5+1e-6;timeSeconds+=.5){
 const sectionIndex=inferredSections.findIndex(section=>timeSeconds>=section.startSeconds&&timeSeconds<section.endSeconds);
 const index=Math.max(0,sectionIndex),section=inferredSections[index];
 const local=(timeSeconds-section.startSeconds)/Math.max(1,section.endSeconds-section.startSeconds);
 let level=sectionLevel[index];
 if(index===8)level=1.7-1.25*local;
 else level+=.18*Math.sin(2*Math.PI*local*2.2)+.08*Math.sin(2*Math.PI*local*5.1);
 energyOverTime.push({timeSeconds:Number(timeSeconds.toFixed(3)),value:Number((-34+level*4.1).toFixed(3))});
}
const cueContributions={stem:0,f0:.84,formant:.81,syllabic:.72,consonant:.34,stereo:.78,instrumentCounterEvidence:.12};
const frameCueContributions=Array.from({length:Math.floor(durationSeconds/.5)},(_,index)=>({
 startSeconds:index*.5,endSeconds:(index+1)*.5,verdict:index%5===0?"ambiguous_instrument":"vocal_like",
 activeFamilies:["f0","formant","syllabic"],cues:cueContributions
}));
const vocalActivityIntervals=[
 {startSeconds:8.5,endSeconds:41.2,cueContributions,ruleFired:"VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES"},
 {startSeconds:43,endSeconds:83.5,cueContributions,ruleFired:"VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES"},
 {startSeconds:85,endSeconds:145.6,cueContributions,ruleFired:"VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES"},
 {startSeconds:175,endSeconds:225.5,cueContributions,ruleFired:"VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES"}
];
const transitions=inferredSections.slice(1).map((section,index)=>({
 id:"T"+(index+1),timestampSeconds:section.startSeconds,fromLabel:inferredSections[index].label,toLabel:section.label,
 reason:"Spectral change",ruleFired:"MULTI_SCALE_SECTION_BOUNDARY",confidence:.72,
 evidenceRef:"synthetic-fixture:section-boundary:"+section.startSeconds,status:"PROVISIONAL"
}));
const vocalArrangementAnalysis={
 analysisStatus:"MEASURED_SIGNAL",analysisReason:"MIXED_MASTER_ONLY / PROVISIONAL. Synthetic fixture cue contributions are provided for report-layout acceptance.",
 analysisMode:"MIXED_MASTER_ONLY",vocalConfidenceStatus:"PROVISIONAL",
 arrangementForm:{status:"VERSE_CHORUS",reason:"Synthetic test-only repeated verse and chorus clusters."},
 identityAssessment:{leadBacking:"NOT_ASSESSED",singerCount:"NOT_ASSESSED",delivery:"NOT_ASSESSED"},
 vocalPresencePct:78.4,vocalMedianF0Hz:220.5,vocalF0RangeHz:{p10:110,p90:440},
 vocalActivityIntervals,frameCueContributions,inferredSections,transitions,
 energyOverTime,energyOverTimeMethod:"SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS",normalizationGainDb:0,
 labelBasis:"Synthetic fixture only: persisted rule, confidence, cluster and reason fields.",
 provenance:"Synthetic test-only measurement series; no recording audio included."
};
input.vocalAndSectionPageData=vocalArrangementAnalysis;
input.sonicDna={
 ...input.sonicDna,durationSeconds,tempoCandidateBpm:93,tempoConfidence:.92,
 keyCandidates:[{key:"E",mode:"minor",confidence:.82}],
 tonalResolution:{status:"PROVISIONAL",tonic:"E",mode:"minor",confidence:.82,humanReview:humanReviewedKey},
 vocalArrangementAnalysis
};
// Keep the explicit report-level resolution aligned with the audio payload so the operator review is not shadowed by stale top-level fixture data.
input.tonalResolution=input.sonicDna.tonalResolution;
export const humanNaturePage8ContractInput=input;
export const humanNaturePage8ExpectedSections=inferredSections;
