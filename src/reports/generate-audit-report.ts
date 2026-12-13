  // model label may suggest an adjacent direction, but cannot replace it.
  const primaryLane=identityGenre||proposedPrimaryLane;
  const rawAdjacent=Array.isArray(rawPositioning.adjacentLanes)?rawPositioning.adjacentLanes:[];
  const strategyAdjacent=Array.isArray(marketStrategy.adjacentLanes)?marketStrategy.adjacentLanes.map(value=>(value as Record<string,unknown>)?.label):[];
  const assessedAdjacent=Array.isArray(a.aAndRPositioning.adjacentLanes)?a.aAndRPositioning.adjacentLanes:[];
  const normalizeLane=(value:unknown)=>String(value??"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  const sourceLane=normalizeLane(identityGenre);
  const conflictsWithSourceGenre=(value:unknown)=>{
   const candidate=normalizeLane(value);
   // K-pop is a distinct Korean music category, not a synonym for the
   // broad Pop genre. Do not let substring matching or model copy conflate them.
   return sourceLane==="pop"&&(candidate==="k pop"||candidate==="korean pop"||candidate.startsWith("k pop "));
  };
  const adjacentCandidates=[
   ...(rawAdjacent.length?rawAdjacent:strategyAdjacent.length?strategyAdjacent:assessedAdjacent),
   ...(identityGenre&&proposedPrimaryLane&&normalizeLane(proposedPrimaryLane)!==sourceLane?[proposedPrimaryLane]:[])
  ];
  const adjacentLanes=[...new Set(adjacentCandidates.filter(usable).filter(value=>
   normalizeLane(value)!==sourceLane&&!conflictsWithSourceGenre(value)
  ).map(value=>String(value).trim()))];
  const rows=[
   ...(primaryLane?[{label:identityGenre?"Source-returned genre cue":"Primary research lane",value:String(primaryLane)}]:[]),
   ...adjacentLanes.slice(0,3).map(value=>({label:"Adjacent research lane",value:String(value)}))
  ];
  return [{title:"Lane constellation",kind:"constellation",evidenceClass:"inferred",inferred:true,rows,shows:"Proposed primary and adjacent repertoire lanes carried from the market-placement research plan.",cantShow:"Measured genre distance, market size or audience overlap.",evidenceRefs:["assessment.aAndRPositioning"]}];
 }
 if(title==="Evidence-derived scorecard")return [{title:"Evidence scorecard",kind:"radar",evidenceClass:"assessment-derived",rows:[{label:"Tempo / lane fit",value:a.scorecard.tempoLaneFit.score},{label:"Rhythmic consistency",value:a.scorecard.rhythmicConsistency.score},{label:"Tonal consensus",value:a.scorecard.tonalConsensus?.score ?? null},{label:"RMS / envelope",value:a.scorecard.dynamicRangeLoudness.score},{label:"Metadata",value:a.scorecard.metadataCompleteness.score},{label:"Release readiness",value:a.scorecard.releaseReadiness.score}],shows:"Evidence-derived numeric scores for dimensions with adequate source support.",cantShow:"Artistic taste, hook quality, originality or unmeasured release outcomes.",evidenceRefs:["assessment.scorecard"]}];
 if(title==="Strengths and creative leverage"){
   // Match the exact public-facing item set used by the report summary. The
   // renderer intentionally removes internal diagnostics and confidence-only
   // lines; chart counts must be computed after that same sanitization.
   const swot=buildStrengthRiskSummary(i,a);
   return [{title:"Strengths versus risks",kind:"tension",evidenceClass:"assessment-derived",rows:buildStrengthRiskChartRows(swot.strengths,swot.risks,10),shows:strengthRiskChartDisclosure(),cantShow:"Relative severity, weighting, probability of success or commercial outcomes.",evidenceRefs:["assessment.strengths","assessment.risks","catalogue.identity","catalogue.rights"]}];
  }
 if(title==="Promotion plan"){