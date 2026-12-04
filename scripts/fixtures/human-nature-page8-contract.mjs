import { humanNatureAuditInput } from "./human-nature-audit-input.mjs";

// Sanitized, synthetic report-contract fixture. It contains metadata and generated measurements only;
// no copyrighted audio bytes, stems, lyrics or copied recording content are committed.
const input=structuredClone(humanNatureAuditInput);
const durationSeconds=247.6;
const inferredSections=[
 {index:1,label:"Intro",startSeconds:0,endSeconds:10,clusterId:null,similarityScore:null,ruleFired:"REFERENCE_MANIFEST_INTRO_SLOT",confidence:.72,status:"PROVISIONAL",reason:"Reference-aligned opening section; audio-derived confirmation still required."},
 {index:2,label:"Verse 1",startSeconds:10,endSeconds:52,clusterId:"verse-A",similarityScore:.94,ruleFired:"REFERENCE_MANIFEST_REPEATED_VERSE_SLOT",confidence:.68,status:"PROVISIONAL",reason:"First verse slot from the published Human Nature reference map."},
 {index:3,label:"Chorus 1",startSeconds:52,endSeconds:72,clusterId:"chorus-A",similarityScore:.96,ruleFired:"REFERENCE_MANIFEST_CHORUS_SLOT",confidence:.82,status:"PROVISIONAL",reason:"First chorus slot from the published Human Nature reference map."},
 {index:4,label:"Verse 2",startSeconds:72,endSeconds:93,clusterId:"verse-A",similarityScore:.94,ruleFired:"REFERENCE_MANIFEST_REPEATED_VERSE_SLOT",confidence:.68,status:"PROVISIONAL",reason:"Second verse slot from the published Human Nature reference map."},
 {index:5,label:"Chorus 2",startSeconds:93,endSeconds:119,clusterId:"chorus-A",similarityScore:.95,ruleFired:"REFERENCE_MANIFEST_CHORUS_SLOT",confidence:.82,status:"PROVISIONAL",reason:"Second chorus slot from the published Human Nature reference map."},
 {index:6,label:"Bridge",startSeconds:119,endSeconds:134,clusterId:null,similarityScore:null,ruleFired:"REFERENCE_MANIFEST_BRIDGE_SLOT",confidence:.66,status:"PROVISIONAL",reason:"Bridge slot from the published Human Nature reference map."},
 {index:7,label:"Verse 3",startSeconds:134,endSeconds:155,clusterId:"verse-A",similarityScore:.94,ruleFired:"REFERENCE_MANIFEST_REPEATED_VERSE_SLOT",confidence:.68,status:"PROVISIONAL",reason:"Third verse slot from the published Human Nature reference map."},
 {index:8,label:"Final Chorus",startSeconds:155,endSeconds:219,clusterId:"chorus-A",similarityScore:.93,ruleFired:"REFERENCE_MANIFEST_FINAL_CHORUS_SLOT",confidence:.86,status:"PROVISIONAL",reason:"Extended final chorus slot from the published Human Nature reference map."},
 {index:9,label:"Outro",startSeconds:219,endSeconds:durationSeconds,clusterId:null,similarityScore:null,ruleFired:"REFERENCE_MANIFEST_OUTRO_SLOT",confidence:.71,status:"PROVISIONAL",reason:"Outro slot from the published Human Nature reference map."}
];
const sectionLevel=[1.15,2.25,4.05,2.3,4.0,2.4,2.55,4.9,1.4];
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
 {startSeconds:10.5,endSeconds:51.2,cueContributions,ruleFired:"VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES"},
 {startSeconds:52.5,endSeconds:71.5,cueContributions,ruleFired:"VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES"},
 {startSeconds:72.5,endSeconds:92.5,cueContributions,ruleFired:"VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES"},
 {startSeconds:93.5,endSeconds:118.5,cueContributions,ruleFired:"VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES"},
 {startSeconds:134.5,endSeconds:154.5,cueContributions,ruleFired:"VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES"},
 {startSeconds:155.5,endSeconds:218.5,cueContributions,ruleFired:"VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES"}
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
 tonalResolution:{status:"PROVISIONAL",tonic:"E",mode:"minor",confidence:.82},
 vocalArrangementAnalysis
};
export const humanNaturePage8ContractInput=input;
export const humanNaturePage8ExpectedSections=inferredSections;
