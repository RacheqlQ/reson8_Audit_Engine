/**
 * Deterministic synthetic fixtures shared by the D1 baseline snapshot and the
 * baseline-equivalence harness. Signals only — no expectations live here.
 */
export const SAMPLE_RATE = 16_000;

function harmonicVoice(fundamentalHz: number, seconds: number, syllablesPerSecond = 4): Float32Array {
  const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));
  for (let i = 0; i < samples.length; i++) {
    const time = i / SAMPLE_RATE;
    const envelope = 0.55 + 0.45 * Math.sin(2 * Math.PI * syllablesPerSecond * time);
    const vowelMotion = 0.5 + 0.5 * Math.sin(2 * Math.PI * 2.6 * time);
    const harmonics = [
      0.7 + 0.25 * vowelMotion,
      0.3 + 0.5 * (1 - vowelMotion),
      0.25 + 0.3 * vowelMotion,
      0.15 + 0.35 * (1 - vowelMotion),
      0.1 + 0.2 * vowelMotion,
    ];
    samples[i] = harmonics.reduce(
      (sum, amplitude, index) => sum + amplitude * Math.sin(2 * Math.PI * fundamentalHz * (index + 1) * time),
      0,
    ) * 0.08 * envelope;
  }
  return samples;
}

function vibratoLikeInstrument(fundamentalHz: number, seconds: number): Float32Array {
  const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));
  const harmonics = [1, 0.65, 0.38, 0.2, 0.1];
  for (let i = 0; i < samples.length; i++) {
    const time = i / SAMPLE_RATE;
    const phase = 2 * Math.PI * fundamentalHz * time
      + 2 * Math.PI * 5.2 * 0.004 * Math.sin(2 * Math.PI * 5.2 * time);
    samples[i] = harmonics.reduce((sum, amplitude, index) => sum + amplitude * Math.sin((index + 1) * phase), 0) * 0.055;
  }
  return samples;
}

function mixWithDenseBacking(lead: Float32Array): Float32Array {
  const backing = new Float32Array(lead.length);
  for (let i = 0; i < backing.length; i++) {
    const time = i / SAMPLE_RATE;
    backing[i] = 0.12 * (
      Math.sin(2 * Math.PI * 110 * time)
      + 0.8 * Math.sin(2 * Math.PI * 165 * time)
      + 0.7 * Math.sin(2 * Math.PI * 277 * time)
      + 0.5 * Math.sin(2 * Math.PI * 440 * time)
    );
  }
  return Float32Array.from(lead, (value, index) => value + backing[index]!);
}

function staticInstrumental(seconds: number): Float32Array {
  const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));
  for (let i = 0; i < samples.length; i++) {
    const time = i / SAMPLE_RATE;
    samples[i] = 0.18 * (
      Math.sin(2 * Math.PI * 110 * time)
      + 0.65 * Math.sin(2 * Math.PI * 220 * time)
      + 0.35 * Math.sin(2 * Math.PI * 330 * time)
    );
  }
  return samples;
}

/** Long master with an internal silent gap, to exercise the phrase and long-master funnel. */
function longMasterWithGap(): Float32Array {
  const voiced = harmonicVoice(220, 6, 4);
  const gap = new Float32Array(Math.floor(2 * SAMPLE_RATE));
  const outro = harmonicVoice(196, 6, 3.4);
  const out = new Float32Array(voiced.length + gap.length + outro.length);
  out.set(voiced, 0);
  out.set(gap, voiced.length);
  out.set(outro, voiced.length + gap.length);
  return out;
}

export const FIXTURES: Array<{ name: string; make: () => Float32Array }> = [
  { name: "lower-register-lead", make: () => harmonicVoice(110, 4, 3.2) },
  { name: "mid-register-sustained-vowel", make: () => harmonicVoice(220, 4, 4) },
  { name: "higher-register-lead", make: () => harmonicVoice(390, 4, 4.6) },
  { name: "rhythmic-speech-like-envelope", make: () => harmonicVoice(165, 4, 5.2) },
  { name: "lead-masked-by-dense-backing", make: () => mixWithDenseBacking(harmonicVoice(220, 4, 4)) },
  { name: "static-harmonic-instrumental", make: () => staticInstrumental(4) },
  { name: "bowed-string-vibrato-instrument", make: () => vibratoLikeInstrument(220, 4) },
  { name: "long-master-with-gap", make: () => longMasterWithGap() },
];
