# Vocal-band and arrangement analysis — signal evidence boundaries

## In-process PCM path

The production audit pipeline derives time-resolved arrangement descriptors from the complete decoded uploaded master and runs pinned Open-Unmix UMX-HQ vocal separation in a dedicated in-process Node worker thread. This is full-track batch analysis during an audit, not live microphone monitoring. It does not add a separate Render service, external inference API, or external PDF-render worker.

The mixed-master structural path is implemented in `src/audio/vocal-arrangement-analysis.ts` and is called by the existing Sonic DNA PCM analysis after tempo estimation. The separated-stem vocal path is implemented in `src/audio/vocal-separation.ts` and invoked after core Sonic DNA has been persisted:

- Bounded mono PCM is processed in overlapping 2,048-sample Hann windows with a 1,024-sample hop.
- A radix-2 FFT computes a median-filter harmonic/percussive mask from three-frame temporal medians and within-frame frequency medians, then estimates harmonic-band salience, 13 MFCC coefficients, six-band spectral contrast, chroma, centroid, rolloff and RMS descriptors.
- When Open-Unmix completes, vocal activity intervals, stem RMS, energy share and F0 candidates are measured from the separated vocal stem. The model artifact is pinned by SHA-256, size-limited to 40 MiB, cached under the existing audio model cache, and run with bounded 20-second chunks and 2-second overlap. Stem-based voice presence is a conservative rule using energy share, active-frame ratio and periodic pitch evidence; it is not a trained human-voice classifier or calibrated probability. If separation is unavailable, the prior mixed-master signal proxy remains available and is explicitly labelled as such.
- Stem F0 candidates are estimated with autocorrelation over 70–1,000 Hz using 40 ms frames, with a maximum of 512 sampled frames. The median, 10th–90th percentile range and bounded pitch track are retained as stem diagnostics; only the compact summary is passed into A&R evidence.
- Vocal stem activity is grouped into timestamped intervals at 100 ms frame resolution, merging only short gaps. The mixed-master proxy remains the fallback when the stem is unavailable.
- Structural phrase descriptors combine MFCC, chroma, spectral contrast, RMS, harmonicity, spectral flux and vocal activity. A cosine self-similarity matrix and checkerboard novelty peaks propose boundaries. A four-bar grid is used only when the tempo estimate is confirmed; otherwise the analyzer uses coarse 8-second acoustic blocks and does not pretend those blocks are musical bars. Accepted beat-grid boundaries are separated by at least two phrases (eight bars). Repeated section signatures are clustered to propose recurring chorus/verse labels. Vocal-stem intervals replace mixed-master vocal cues for transition reasoning when separation succeeds.
- Section labels use deterministic repeated-cluster, energy and vocal-activity heuristics. They are always marked provisional. Intro/Outro now require a short edge section plus a measured energy contrast and low vocal-activity share; track position alone is not enough. If repeated signatures or edge evidence are weak, generic section labels are retained.
- `sectionEnergyProfile` stores the mean measured RMS level for each inferred section and a normalized within-track energy value. The proposed arrangement uses this profile when no time-indexed energy chart is available, so its lift/pullback/peak contour follows the analyzed master rather than a fixed emotional template.
- Mixed-master structural analysis remains bounded by the existing PCM sample cap and 96 sampled F0 frames. Vocal separation runs in a separate worker thread with a 150-second bound and memory diagnostics. A separation timeout, model-download failure or inference error does not fail the audit: the persisted core Sonic DNA remains intact and the report explicitly falls back to mixed-master proxy cues.

The persisted Sonic DNA fields are `vocalArrangementAnalysis` and the compatible `vocalFeatures` projection. The report uses the same data in the Executive Summary, A&R questions, SWOT, SMART actions, arrangement guidance and human listening checks.

## What the measurements mean

- `vocalPresencePct` is the separated-stem active-frame ratio expressed as a percentage when Open-Unmix succeeds; otherwise it is the mixed-master proxy-window ratio. Neither is a calibrated probability of human vocals. `vocalSource` and `vocalSeparationStatus` identify which path supplied the report.
- `vocalBandEnergyDbfs` is the separated-stem RMS when available, or the estimated whole-master vocal-band RMS on fallback.
- `vocalMedianF0Hz` and `vocalF0RangeHz` are periodicity-derived candidates from the separated stem when available; they are not validated singer pitches.
- `vocalActivityIntervals` are stem-derived timestamps when separation succeeds and mixed-master proxy timestamps otherwise.
- `inferredSections` and `detectedTransitions` are structural hypotheses, not verified musical form.

Periodic instruments, synths, guitars, bass harmonics and resonant percussion can satisfy similar thresholds. The system therefore does not assert that every active interval contains a human voice.

The report explicitly does not determine:

- Exact section labels or whether a section is a verse, pre-chorus, chorus, bridge or outro.
- Singing versus speech/rap; lead versus backing; singer/speaker count; doubles or choir count.
- Lyrics, language, intelligibility, delivery quality or emotional intent.
- Mix/master readiness, audience response or commercial performance.

Human listening is required to confirm or revise each timestamp, F0 candidate and section label. The report does not claim singing versus rap, lead versus backing, singer count, lyrics, delivery quality or emotional intent. Source separation can leak instruments or suppress difficult vocal material.

## Runtime and deployment boundary

The queue worker calls in-process Sonic DNA analysis, persists that core result, then invokes the existing vocal-separation worker thread and persists its compact vocal/arrangement summary before A&R assessment and PDF generation. The 35.6 MB Open-Unmix model is downloaded only when the worker cache misses, verified against its pinned SHA-256, and stored in the existing model cache. No additional Render service, external inference API, database migration, or new dependency is introduced.

The report continues to use the existing PDF renderer and the existing Full/Sample page allocations. No additional page, external render service, database migration, Render configuration change or secret change is required by this implementation.

## Verification

Unit tests cover the Open-Unmix separator adapter, bounded worker PCM transfer, stem-derived vocal presence/pitch/intervals, explicit fallback on separation failure, evidence-gated Intro/Outro, tempo abstention, four-bar alignment when confirmed, repeated-section segmentation and report layout/page-count preservation. CI must also run the full suite, TypeScript build, sample report generation and the five acceptance passes.

A real uploaded master is required for final signal-quality review. The recorded Phillo master is:
- Audit: `503069b9-3f2c-40c0-af8b-8c0540a7e4ab`
- File: `Phillo - Stunixx.mp3`
- Duration: 192.048 seconds
- SHA-256: `fdc5d99c701e44063b31d512dbab29929a24ca9f1044dc1484f91d16715c89a4`

The source object remains in the private `audit-audio` bucket. This document does not claim that the new code has already been run against that object. Production deployment remains separate and requires explicit authorization.

## Evidence status

- In-process vocal-band and F0 candidate extraction: implemented; CI and synthetic signal tests pending for this revision.
- In-process arrangement boundary/transition hypotheses: implemented; CI and synthetic signal tests pending for this revision.
- Human voice/singing classification, lead/backing separation, lyric recognition and calibrated vocal-presence accuracy: not implemented.
- Human review of Phillo timestamps/labels: pending.
- Production deployment: not performed.
