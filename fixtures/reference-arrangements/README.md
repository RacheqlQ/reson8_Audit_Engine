# Reference arrangement corpus

This directory contains structured, text-only arrangement priors for ten reference recordings. No commercial audio, stems, waveforms, lyrics, or transcriptions are stored here.

## Manifest contract

Each JSON file contains:
- identity and broad genre / structure type;
- normalized section boundaries in `[0, 1]`;
- qualitative relative-energy and slope priors;
- recurrence-group identifiers;
- groove and transition notes;
- source URLs and a short description of the evidence.

`relativeEnergy` and `energySlope` are editorial priors, not measured RMS values. `timingConfidence` and `timingBasis` distinguish timestamp-backed section maps from order-only maps whose ratios are estimates. The corpus is not a replacement for uploaded-master analysis and must never populate artist identifiers, release metadata, commercial telemetry, or measured audio fields.

## Runtime use

`src/audio/energy-arrangement-analysis.ts` loads only valid JSON manifests from this directory. When a DSP genre is available from the provider-genre fusion, that genre is passed into the arrangement analyzer before section-role scoring; only matching genre references are considered, with no silent fallback to unrelated genres. ID3 tags are not treated as a reconciled DSP genre. Without a DSP genre, all references contribute only a deliberately reduced, genre-neutral structural prior; the system does not pretend to have inferred a genre from the current acoustic feature model. Uploaded-master energy, spectral novelty and recurrence determine the measured boundaries in either mode. A future audio-only genre lane must be backed by a validated classifier trained/evaluated on acoustic descriptors, not inferred from tempo or key alone.

## Local audio

Place locally licensed reference WAVs under `fixtures/reference-wavs/` for local feature extraction. Run `npm run evaluate:reference-wavs` to decode PCM/IEEE-float WAV data in-process and emit provisional section/transition diagnostics. The WAV reader supports PCM 8/16/24/32-bit and IEEE-float 32/64-bit without spawning FFmpeg or another worker. Uploaded masters in supported formats use the same pinned `audiobox` in-process TypeScript decoder. MP3, FLAC, WAV, AIFF/AIFF-C, CAF and AU are decoded without FFmpeg, subprocesses, WASM or external workers. AAC, M4A/MP4, OGG/Vorbis and Opus are rejected explicitly until a permissively licensed in-process codec is added. WAV files in that directory are ignored by Git. Never commit unlicensed commercial audio.
