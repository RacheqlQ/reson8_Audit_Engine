import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import {
  normalizeMeasuredEnergySeries,
  buildThreeSecondRmsSeries,
  buildPage8EnergyContourModel,
  projectEnergySurface,
  calculateTransitionRetention,
  getProposedArrangementContourStyle,
  getReadableAxisLabelPlacement,
  PAGE8_CONTOUR_PALETTE,
  PAGE8_SURFACE_LAYOUT,
} from "../src/reports/v2/render.js";
import { classifyVocalCueFamilies, estimateVibratoFrequency, refineRepeatedSectionBoundaries, computeArrangementPerturbationAgreement, smoothVocalStates, refineVocalPhrases } from "../src/audio/vocal-arrangement-analysis.js";
import { humanNaturePage8ContractInput, humanNaturePage8ExpectedSections } from "../scripts/fixtures/human-nature-page8-contract.mjs";

describe("Page 8 measured/proposed energy contract", () => {
  it("keeps the section-order axis label readable without moving its centre off the axis", () => {
    const x=100,y=200,axisX=-28,axisY=84,textWidth=60;
    const placement=getReadableAxisLabelPlacement(x,y,axisX,axisY,textWidth);
    const originalAngle=Math.atan2(axisY,axisX);
    const readableAngle=placement.rotation*Math.PI/180;
    const originalCenter={x:x+Math.cos(originalAngle)*textWidth/2,y:y+Math.sin(originalAngle)*textWidth/2};
    const readableCenter={x:placement.x+Math.cos(readableAngle)*textWidth/2,y:placement.y+Math.sin(readableAngle)*textWidth/2};
    expect(placement.rotation).toBeGreaterThan(-90);
    expect(placement.rotation).toBeLessThan(90);
    expect(readableCenter.x).toBeCloseTo(originalCenter.x,6);
    expect(readableCenter.y).toBeCloseTo(originalCenter.y,6);
  });

  it("uses distinct cool-blue measured and violet proposed terrain colors", () => {
    expect(PAGE8_CONTOUR_PALETTE.measured).not.toEqual(PAGE8_CONTOUR_PALETTE.proposed);
    expect(PAGE8_CONTOUR_PALETTE.measured[2]).toBeGreaterThan(PAGE8_CONTOUR_PALETTE.measured[0]);
    expect(PAGE8_CONTOUR_PALETTE.proposed[0]).toBeGreaterThan(PAGE8_CONTOUR_PALETTE.proposed[1]);
    expect(PAGE8_CONTOUR_PALETTE.transition).not.toEqual(PAGE8_CONTOUR_PALETTE.measured);
    expect(PAGE8_CONTOUR_PALETTE.transition).not.toEqual(PAGE8_CONTOUR_PALETTE.proposed);
  });

  it("keeps measured and proposed energy surfaces in separate projected bands", () => {
    const series=Array.from({length:201},(_,index)=>({
      progress:index/200,
      energy:1.1+3.9*Math.exp(-1*(((index/200-.68)/.16)**2)),
    }));
    const common={
      originX:100,originY:80,scaleX:400,
      scaleY:PAGE8_SURFACE_LAYOUT.scaleY,
      depthX:PAGE8_SURFACE_LAYOUT.depthX,
      depthY:PAGE8_SURFACE_LAYOUT.depthY,
      samples:200,depthRows:9,terrainProfile:"valley" as const,
      ribbonDepth:PAGE8_SURFACE_LAYOUT.ribbonDepth,
    };
    const measured=projectEnergySurface(series,{
      ...common,depthOffset:PAGE8_SURFACE_LAYOUT.measuredDepthOffset,
    });
    const proposed=projectEnergySurface(series,{
      ...common,depthOffset:PAGE8_SURFACE_LAYOUT.proposedDepthOffset,
    });
    const measuredMaxY=Math.max(...measured.rows.flat().map(vertex=>vertex.y));
    const proposedMinY=Math.min(...proposed.rows.flat().map(vertex=>vertex.y));
    expect(proposedMinY).toBeGreaterThan(measuredMaxY);
    expect(PAGE8_SURFACE_LAYOUT.proposedDepthOffset).toBeGreaterThan(
      PAGE8_SURFACE_LAYOUT.measuredDepthOffset+PAGE8_SURFACE_LAYOUT.ribbonDepth,
    );
  });

  it("uses a premium, clearly differentiated 3D surface presentation without changing the measured data contract", () => {
    const style = getProposedArrangementContourStyle();
    expect(style.meshSamples).toBeGreaterThanOrEqual(180);
    expect(style.depthRows).toBeGreaterThanOrEqual(9);
    expect(style.chartHeight).toBeGreaterThanOrEqual(60);
    expect(style.measuredSurfaceOpacity).toBeGreaterThanOrEqual(.38);
    expect(style.measuredSurfaceOpacity).toBeLessThan(style.suggestedSurfaceOpacity);
    expect(style.suggestedSurfaceOpacity).toBeGreaterThanOrEqual(.76);
    expect(style.measuredRidgeOpacity).toBeGreaterThan(.5);
    expect(style.suggestedRidgeOpacity).toBeGreaterThan(.85);
    expect(style.labelSize).toBeGreaterThanOrEqual(5.6);
    expect(style.labelRows).toBeGreaterThanOrEqual(5);
    expect(style.gridOpacity).toBeGreaterThan(.35);
  });
  it("binds smoothing provenance to the selected source instead of a stale higher-priority method flag", () => {
    const baseline=buildPage8EnergyContourModel(humanNaturePage8ContractInput);
    const input=structuredClone(humanNaturePage8ContractInput);
    input.vocalAndSectionPageData={...input.vocalAndSectionPageData,energyOverTime:[],energyOverTimeMethod:"NOT_CALCULATED"};
    const fallback=buildPage8EnergyContourModel(input);
    expect(fallback.diagnostics.sourceField).toBe("sonicDna.vocalArrangementAnalysis.energyOverTime");
    expect(fallback.diagnostics.sourceMethod).toBe("SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS");
    expect(fallback.original.points).toEqual(baseline.original.points);
    expect(fallback.diagnostics.normalizedVariance).toBeGreaterThan(.5);
    expect(fallback.diagnostics.projectedHeightVariance).toBeGreaterThan(100);
  });

  it("keeps the Page 8 time axis at the full decoded master duration after the last RMS sample", () => {
    const input=structuredClone(humanNaturePage8ContractInput);
    const lastSample=Math.max(...(input.sonicDna.vocalArrangementAnalysis.energyOverTime??[]).map(point=>point.timeSeconds));
    input.sonicDna.durationSeconds=lastSample+12.5;
    const model=buildPage8EnergyContourModel(input);
    expect(model.durationSeconds).toBe(lastSample+12.5);
    expect(model.original.points.at(-1)!.progress).toBeLessThan(1);
    expect(model.original.points.at(-1)!.timeSeconds).toBeLessThan(model.durationSeconds);
  });

  it("uses p5/p95 percentile scaling so digital-silence outliers cannot flatten the master contour", () => {
    const values = Array.from({ length: 101 }, (_, index) => ({
      timeSeconds: index * 0.5,
      value: index === 0 || index === 100 ? -240 : -30 + (index % 11),
    }));
    const normalized = normalizeMeasuredEnergySeries(values);
    expect(normalized).toHaveLength(values.length);
    expect(normalized[0]!.energy).toBe(0);
    expect(normalized.at(-1)!.energy).toBe(0);
    expect(Math.max(...normalized.map(point => point.energy))).toBe(5);
    const central = normalized.slice(10, 91).map(point => point.energy);
    const variance = central.reduce((sum, value) => sum + (value - central.reduce((a, b) => a + b, 0) / central.length) ** 2, 0) / central.length;
    expect(variance).toBeGreaterThan(0.7);
  });


  it("keeps measured sample positions on absolute track time so the curve aligns with section boundaries", () => {
    const normalized=normalizeMeasuredEnergySeries([
      {timeSeconds:1.5,value:-28},{timeSeconds:2,value:-24},{timeSeconds:2.5,value:-20},
      {timeSeconds:97.5,value:-22},{timeSeconds:98,value:-25}
    ],100);
    expect(normalized[0]!.progress).toBeCloseTo(.015,6);
    expect(normalized.at(-1)!.progress).toBeCloseTo(.98,6);
  });

  it("rebuilds legacy timestamped master RMS into a 3-second window at 0.5-second hops", () => {
    const source = Array.from({ length: 21 }, (_, index) => ({ timeSeconds: index, value: -30 + index * 0.2 }));
    const windows = buildThreeSecondRmsSeries(source);
    expect(windows.length).toBeGreaterThan(20);
    expect(windows[0]!.timeSeconds).toBe(1.5);
    expect(windows[1]!.timeSeconds - windows[0]!.timeSeconds).toBeCloseTo(0.5, 6);
    expect(windows.every(point => Number.isFinite(point.value))).toBe(true);
  });

  it("preserves the sanitized Human Nature structure without imposing a role-template peak", () => {
    const model = buildPage8EnergyContourModel(humanNaturePage8ContractInput);
    const renderedSurface = projectEnergySurface(model.original.points.map(point=>({progress:point.progress,energy:point.energy})), {
      originX:100,originY:80,scaleX:400,scaleY:128,depthX:-68,depthY:40,samples:200,depthRows:8,ribbonDepth:.4
    });
    mkdirSync("artifacts",{recursive:true});
    writeFileSync("artifacts/page8-energy-contour-diagnostics.json",JSON.stringify({
      sourceField:model.diagnostics.sourceField,sourceMethod:model.diagnostics.sourceMethod,
      rawPointCount:model.diagnostics.rawPointCount,rawMin:model.diagnostics.rawMin,rawMax:model.diagnostics.rawMax,
      normalizedVariance:model.diagnostics.normalizedVariance,projectedSamples:renderedSurface.samples,
      projectedDepthRows:renderedSurface.depthRows,projectedHeightVariance:model.diagnostics.projectedHeightVariance,
      projectedYRange:model.diagnostics.projectedYRange,inputSeries:model.original.points,
      projectedGeometry:renderedSurface.rows.map(row=>row.map(({progress,energy,depth,x,y})=>({progress,energy,depth,x,y})))
    },null,2)+"\n");
    expect(model.original.available).toBe(true);
    expect(model.original.points.length).toBeGreaterThan(400);
    expect(model.original.available).toBe(true);
    expect(model.suggested.sections.map(section => section.label)).toEqual(
      humanNaturePage8ExpectedSections.map((_section,index)=>"Section "+(index+1))
    );
    expect(model.suggested.sections.map(section => section.candidateRole)).toEqual(
      humanNaturePage8ExpectedSections.map(section=>section.label)
    );
    expect(model.suggested.sections.every(section=>!!section.ruleFired&&Number.isFinite(section.measuredEnergy)&&Math.abs(section.energy-(section.measuredEnergy+section.adjustment))<0.001)).toBe(true);
    for(const section of model.suggested.sections){
      const measured=model.original.points.filter(point=>(point.timeSeconds??-1)>=section.startSeconds&&(point.timeSeconds??Infinity)<section.endSeconds);
      expect(measured.length).toBeGreaterThan(0);
      const mean=measured.reduce((sum,point)=>sum+point.energy,0)/measured.length;
      expect(section.measuredEnergy).toBeCloseTo(mean,2);
      expect(Math.abs(section.adjustment)).toBeLessThanOrEqual(0.38);
      expect(section.energy).toBeCloseTo(section.measuredEnergy+section.adjustment,2);
    }
    expect(model.transitions.transitions).toHaveLength(8);
    expect(model.provenance).toContain("normalized relative to this recording");
    expect(model.provenance).not.toContain("3 s RMS window");
    expect(model.summary).toContain("not inferred from RMS");
  });



  it("computes a deterministic feature-perturbation agreement score for a full-length arrangement", () => {
    const windows = Array.from({length:480},(_,index)=>{
      const startSeconds=index*.1,voice=startSeconds>=8&&startSeconds<40;
      return {
        startSeconds,endSeconds:startSeconds+.1,rmsDbfs:voice?-19:-27,midBandRatio:voice ? .48 : .22,
        harmonicity:voice ? .78 : .52,spectralFlux:voice ? .16 : .08,vocalActivity:voice,
        chroma:Array.from({length:12},(_,bin)=>bin===0 ? .9 : bin===1 ? .1 : 0),
        mfcc:Array.from({length:13},(_,bin)=>bin===0?100:bin===1?20:0),
        spectralContrast:[18,16,14,12,10,8]
      };
    });
    const baseline = [
      {index:1,label:"Verse 1",startSeconds:8,endSeconds:24,ruleFired:"TEST",confidence:.7,status:"PROVISIONAL",reason:"test"},
      {index:2,label:"Chorus 1",startSeconds:24,endSeconds:40,ruleFired:"TEST",confidence:.8,status:"PROVISIONAL",reason:"test"}
    ];
    const agreement=computeArrangementPerturbationAgreement(windows,48,null,0,baseline);
    expect(agreement.score).not.toBeNull();
    expect(agreement.score).toBeGreaterThanOrEqual(0);
    expect(agreement.score).toBeLessThanOrEqual(1);
    expect(agreement.method).toContain("NOT_CODEC_VALIDATION");
  });
  it("aligns a duration-mismatched repeat using the best feature-window stripe", () => {
    const windows = [];
    for (let index = 0; index < 72; index++) {
      const startSeconds = index * 0.5;
      const inRepeat = (startSeconds >= 0 && startSeconds < 8) || (startSeconds >= 12 && startSeconds < 20);
      const mfcc = Array.from({length:13},(_,i)=>i===0?(inRepeat?100:101):i===1?(inRepeat?0:0.1):0);
      const chroma = Array.from({length:12},(_,i)=>i===0?(inRepeat?1:.98):i===1?(inRepeat?0:.02):0);
      windows.push({
        startSeconds,endSeconds:startSeconds+.5,rmsDbfs:inRepeat?-20:-21,midBandRatio:.4,harmonicity:.7,
        spectralFlux:.1,chroma,vocalActivity:true,mfcc,spectralContrast:[inRepeat?20:19,0,0,0,0,0]
      });
    }
    const intervals = [
      {startSeconds:0,endSeconds:8},
      {startSeconds:8,endSeconds:28},
      {startSeconds:28,endSeconds:36}
    ];
    refineRepeatedSectionBoundaries(intervals,windows);
    expect(intervals[1]!.startSeconds).toBe(12);
    expect(intervals[1]!.endSeconds).toBe(20);
    expect(intervals[1]!.boundaryAlignmentMethod).toBe("REPETITION_STRIPE_WINDOW_ALIGNMENT");
    expect(intervals[1]!.boundaryAlignmentScore).toBeGreaterThanOrEqual(.9);
  });
  it("detects a 4–8 Hz vibrato cycle after removing a local pitch glide", () => {
    const hopSeconds = 0.05;
    const pitch = new Map<number, number>();
    for (let index = 0; index <= 40; index++) {
      const time = index * hopSeconds;
      const glide = 0.12 * time;
      const vibrato = 0.32 * Math.sin(2 * Math.PI * 5.2 * time);
      pitch.set(index, 220 * Math.pow(2, (glide + vibrato) / 12));
    }
    const detected = estimateVibratoFrequency(pitch, 20, hopSeconds);
    expect(detected).not.toBeNull();
    expect(detected!).toBeGreaterThanOrEqual(4);
    expect(detected!).toBeLessThanOrEqual(8);
  });
  it("projects a 200 by 8 cosine-tapered ribbon in an actual oblique three-axis coordinate system", () => {
    const series = Array.from({ length: 201 }, (_, index) => ({
      progress: index / 200,
      energy: 1.2 + 2.8 * Math.exp(-1 * (((index / 200 - 0.72) / 0.12) ** 2)),
    }));
    const surface = projectEnergySurface(series, {
      originX: 100, originY: 80, scaleX: 400, scaleY: 70,
      depthX: -68, depthY: 40, samples: 200, depthRows: 8,
    });
    expect(surface.rows).toHaveLength(8);
    expect(surface.rows.every(row => row.length === 201)).toBe(true);
    expect(surface.rows[0]![100]!.energy).toBe(0);
    expect(surface.rows[7]![100]!.energy).toBe(0);
    expect(surface.rows[3]![144]!.energy).toBeGreaterThan(2);
    expect(surface.rows[3]![100]!.x).not.toBe(surface.rows[3]![100]!.progress * 400 + 100);
    expect(surface.rows[3]![100]!.y).not.toBe(80 + surface.rows[3]![100]!.energy * 14);
    const projectedRibbonDepth=Math.hypot(surface.rows[7]![100]!.x-surface.rows[0]![100]!.x,surface.rows[7]![100]!.y-surface.rows[0]![100]!.y);
    expect(projectedRibbonDepth).toBeGreaterThan(6);
  });

  it("projects the page 8 energy contour as a top-down valley with raised shoulders", () => {
    const series = Array.from({ length: 201 }, (_, index) => ({
      progress: index / 200,
      energy: 1.2 + 2.8 * Math.exp(-1 * (((index / 200 - 0.72) / 0.12) ** 2)),
    }));
    const surface = projectEnergySurface(series, {
      originX: 100, originY: 80, scaleX: 400, scaleY: 54,
      depthX: -18, depthY: 76, samples: 200, depthRows: 10,
      ribbonDepth: 1.05, terrainProfile: "valley",
    });
    expect(surface.rows).toHaveLength(10);
    const edge = surface.rows[0]![100]!.energy;
    const valleyFloor = surface.rows[4]![100]!.energy;
    const farEdge = surface.rows[9]![100]!.energy;
    expect(edge).toBeGreaterThan(valleyFloor);
    expect(farEdge).toBeGreaterThan(valleyFloor);
    expect(surface.rows[4]![144]!.energy).toBeGreaterThan(valleyFloor);
    const depthVector = {
      x: surface.rows[9]![100]!.x - surface.rows[0]![100]!.x,
      y: surface.rows[9]![100]!.y - surface.rows[0]![100]!.y,
    };
    expect(Math.abs(depthVector.y)).toBeGreaterThan(Math.abs(depthVector.x) * 2);
  });

  it("computes adjacent-section transition retention and end retention from measured energy only", () => {
    const series = Array.from({ length: 241 }, (_, index) => ({
      timeSeconds: index * 0.5,
      energy: index < 80 ? 4.2 : index < 160 ? 2.0 : index < 220 ? 4.5 : 3.8,
    }));
    const sections = [
      { label: "Verse 1", startSeconds: 0, endSeconds: 40 },
      { label: "Chorus 1", startSeconds: 40, endSeconds: 80 },
      { label: "Bridge", startSeconds: 80, endSeconds: 100 },
      { label: "Final Chorus", startSeconds: 100, endSeconds: 120 },
    ];
    const result = calculateTransitionRetention(series, sections);
    expect(result.transitions).toHaveLength(3);
    expect(result.transitions[0]!.windowSeconds).toBe(16);
    expect(result.transitions[1]!.windowSeconds).toBe(10);
    expect(result.transitions[0]!.retention).toBeLessThan(0.75);
    expect(result.transitions[2]!.toLabel).toBe("Final Chorus");
    expect(result.endRetention).toBeGreaterThan(0);
    expect(result.transitions.every(item => item.evidenceRef && item.timestampSeconds >= 0)).toBe(true);
  });
});

describe("conservative vocal cue-family fusion", () => {
  it("never promotes the stem cue alone to VOICE", () => {
    const result = classifyVocalCueFamilies({
      stemEnergyRatio: 0.95, instrumentalLeakageRatio: 0.1,
      f0Track: 0, formantMotion: 0, syllabicModulation: 0,
      consonantBursts: 0, stereoCentering: 0,
      quantizedPitch: true, instrumentCounterEvidence: 0,
    }, true);
    expect(result.verdict).not.toBe("VOICE");
    expect(result.verdict).toBe("VOICE_LIKE");
  });

  it("keeps F0/formant-only evidence voice-like without independent articulation", () => {
    const result = classifyVocalCueFamilies({
      stemEnergyRatio: null, instrumentalLeakageRatio: null,
      f0Track: 0.9, formantMotion: 0.85, syllabicModulation: 0.1,
      consonantBursts: 0.1, stereoCentering: 0.1,
      quantizedPitch: false, instrumentCounterEvidence: 0.05,
    }, false);
    expect(result.verdict).toBe("VOICE_LIKE");
    expect(result.status).toBe("PROVISIONAL");
    expect(result.activeFamilies).toContain("f0");
    expect(result.activeFamilies).toContain("formant");
  });

  it("retains F0/formant overlap as voice-like when strong instrument counter-evidence lacks articulation support", () => {
    const result=classifyVocalCueFamilies({
      stemEnergyRatio:null,instrumentalLeakageRatio:null,
      f0Track:.7,formantMotion:.7,syllabicModulation:.1,consonantBursts:.1,
      stereoCentering:.1,quantizedPitch:false,instrumentCounterEvidence:.9
    },false);
    expect(result.verdict).toBe("VOICE_LIKE");
    expect(result.activeFamilies).toEqual(expect.arrayContaining(["f0","formant"]));
    expect(result.status).toBe("PROVISIONAL");
  });

  it("keeps stable F0 as an independent cue when syllabic modulation corroborates it", () => {
    const result=classifyVocalCueFamilies({
      stemEnergyRatio:null,instrumentalLeakageRatio:null,
      f0Track:.85,formantMotion:.1,syllabicModulation:.9,consonantBursts:.1,
      stereoCentering:.1,quantizedPitch:true,instrumentCounterEvidence:.05
    },false);
    expect(result.verdict).toBe("VOICE");
    expect(result.activeFamilies).toContain("f0");
    expect(result.activeFamilies).toContain("syllabic");
    expect(result.status).toBe("PROVISIONAL");
  });

  it("keeps F0/formant-only windows ambiguous through Viterbi when instrument counter-evidence is strong", () => {
    const windows = Array.from({ length: 12 }, (_, index) => ({
      index, startSec: index * 0.1, endSec: (index + 1) * 0.1,
      vocalScore: 0.9, score: 0.9,
      verdict: "voice_like" as const, classification: "voice_like" as const,
      instrumentOverlapRisk: true,
      activeCueFamilies: ["f0", "formant"],
      cueContributions: {
        f0: 0.72, formant: 0.59, syllabic: 0.2, consonant: 0,
        stem: 0, stereo: 0.8, instrumentCounterEvidence: 0.9,
      },
      confidenceStatus: "PROVISIONAL" as const,
      components: {
        bandAndHarmonic: 0.8, syllabicModulation: 0.2, pitchContourMotion: 0.8,
        spectralShape: 0.7, spectralShapeMotion: 0.7, spectralBandMotion: 0.2,
        instrumentPenalty: 0.9, f0Smoothness: 0.8, harmonicFormantScore: 0.7,
      },
      evidence: {
        f0InRegister: true, f0Smoothness: 0.8, syllabicScore: 0.2,
        harmonicFormantScore: 0.7, instrumentPenalty: 0.9,
        silencePenalty: 0, vibratoHz: 5.2,
      },
    }));
    const smoothed = smoothVocalStates(windows);
    expect(smoothed.every(item => item.verdict === "ambiguous_instrument")).toBe(true);
    expect(refineVocalPhrases(smoothed, 1.2)).toEqual([]);
  });

  it("does not preserve an F0-only run as voice-like without independent articulation evidence", () => {
    const windows=Array.from({length:12},(_,index)=>({
      index,startSec:index*.1,endSec:(index+1)*.1,vocalScore:.45,score:.45,
      verdict:"voice_like" as const,classification:"voice_like" as const,instrumentOverlapRisk:false,
      activeCueFamilies:["f0"],cueContributions:{f0:.62,formant:0,syllabic:0,consonant:0,stem:0,stereo:0,instrumentCounterEvidence:0},
      confidenceStatus:"PROVISIONAL" as const,
      components:{bandAndHarmonic:.4,syllabicModulation:0,pitchContourMotion:.62,spectralShape:.4,spectralShapeMotion:0,spectralBandMotion:0,instrumentPenalty:0,f0Smoothness:.62,harmonicFormantScore:.4},
      evidence:{f0InRegister:true,f0Smoothness:.62,syllabicScore:0,harmonicFormantScore:.4,instrumentPenalty:0,silencePenalty:0,vibratoHz:5.2}
    }));
    const smoothed=smoothVocalStates(windows);
    const intervals=refineVocalPhrases(smoothed,1.2,{mergeGapSeconds:.4,minimumPhraseSeconds:.5});
    expect(smoothed.every(item => item.verdict !== "voice_like" && item.verdict !== "vocal_like")).toBe(true);
    expect(intervals).toEqual([]);
  });

  it("returns NON_VOCAL when no independent cue family fires", () => {
    const result = classifyVocalCueFamilies({
      stemEnergyRatio: null, instrumentalLeakageRatio: null,
      f0Track: 0.1, formantMotion: 0.05, syllabicModulation: 0.1,
      consonantBursts: 0.05, stereoCentering: 0.8,
      quantizedPitch: true, instrumentCounterEvidence: 0.9,
    }, false);
    expect(result.verdict).toBe("NON_VOCAL");
    expect(result.status).toBe("PROVISIONAL");
  });
});
