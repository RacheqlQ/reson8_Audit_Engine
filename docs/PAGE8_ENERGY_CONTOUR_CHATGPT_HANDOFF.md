# Reson8 — Replace the Page 8 "SECTION FLOW CREATIVE ENERGY CONTOUR" chart

This file contains **(A)** a ready-to-paste prompt for ChatGPT and **(B)** the mathematical
specification + implementation code it needs. Give ChatGPT both parts.

---

## A. Paste this prompt into ChatGPT

```text
You are a TypeScript engineer working on Reson8 (RacheqlQ/reson8_Audit_Engine), an
evidence-first A&R audit engine that generates 6-page sample and 11-page full PDF reports.

TASK
Replace the current Page 8 chart titled "SECTION FLOW CREATIVE ENERGY CONTOUR PROPOSED"
with a two-layer sculpted 3D energy contour, following the exact specification below.
Do NOT change page counts, the 8,000-token ceiling, the zero-external-worker /
zero-paid-API constraint, or any provisional/inferred framing. Keep PR #193 unmerged
until its own verification passes.

WHAT THE CHART MUST SHOW
- A true 3D shaded mesh/surface contour — not a flat 2D line. Use Lambert shading from
  the surface normal, a subtle ground grid, and perspective projection.
- TWO overlaid surfaces:
  1. SUGGESTED ARC — the primary waveform. Dark/charcoal, high opacity (alpha ~0.82),
     dense cross-hatch texture, bold crest line. Drawn SECOND (on top).
  2. ORIGINAL DETECTED ARC — the observed energy. Pale slate, more transparent
     (alpha ~0.34), lighter texture, thin crest line. Drawn FIRST (beneath), so it
     shows through in valleys and shoulders.
- Direct on-chart labels "SUGGESTED" and "ORIGINAL" with short leader lines pointing
  to each surface, placed away from the section callouts.
- Section peak callouts: Intro, Verse 1, Chorus 1, Verse 2, Bridge, Final Chorus, Outro.
  Each must sit above its own peak, never split across words, never clipped.
- Axes: "WD Energy" (vertical, 0–5), "Axis" (horizontal progression), and
  "Creative Exits Labels" (depth). All inside the plot, with generous margins.
- Caption above the chart: "SECTION FLOW CREATIVE ENERGY CONTOUR PROPOSED".
- Prose above the caption stays: "PROPOSED ARRANGEMENT & EMOTIONAL ARC ...".
- Badge: "INFERRED · PROVISIONAL". Footer: "Reson8 A&R Audit" and "PAGE 8 OF 11".
- Palette: header chrome #0f172a, canvas #f6f4ef, paper #fffdf8, gold #c08a2e,
  ink #172033, muted #6b7686. Fonts Inter + JetBrains Mono.

DATA / MATH
Use the persisted features already produced by the audit engine — do not call any
external API and do not spawn a worker. Apply the eight steps in SECTION B below:
STFT features -> change-point boundaries -> industry-template role assignment ->
suggested arc S(u) = Gaussian mixture + linear build -> original arc O(u) =
Gaussian-smoothed observed envelope -> 3D surface z(u,v) with depth envelope and
sinusoid texture -> weighted compositing -> uncertainty band.

ACCEPTANCE
- Write regression tests FIRST for: two distinct surfaces rendered; suggested darker
  than original; all seven section labels present and non-overlapping; no clipped words;
  axes inside the plot; page count unchanged; all claims framed inferred/provisional.
- Run the full unit suite and TypeScript build. Keep all mixed-master vocal/arrangement
  claims framed as inferred/provisional. Do not assert confirmed vocals or stem separation.
- Return the changed files and the test output.
```

---

## B. Mathematical specification + implementation code

### B1. Equations (give this to ChatGPT verbatim)

```
1. STFT features (frame τ, hop H, window w length N)
   Xτ(ω) = Σ_{n=0}^{N−1} x(τH+n)·w(n)·e^{−jωn}
   Eτ     = Σ_ω |Xτ(ω)|²
   Cτ     = Σ_ω ω|Xτ(ω)|² / Σ_ω |Xτ(ω)|²
   Lτ     = 20·log10 √( (1/N) Σ_n x(τH+n)² )
   fτ     = minmax( z( [Eτ, Cτ, Lτ] ) ) ∈ [0,1]³

2. Change points / boundaries
   dτ = ‖ f̄_{τ+k} − f̄_{τ−k} ‖₂
   B  = { τ : dτ > θ ∧ dτ ≥ dⱼ ∀ⱼ∈[τ−Δ, τ+Δ] }
   êᵢ = mean( Eτ | τ ∈ section i )
   μᵢ = centre of section i in normalised time; σᵢ = ½·|μ_{i+1} − μᵢ|

3. Industry-standard energy template (roles ordered)
   a = [0.25, 0.50, 0.82, 0.55, 0.42, 1.00, 0.30]
       Intro, Verse1, Chorus1, Verse2, Bridge, FinalChorus, Outro
   rᵢ = argmin_k (êᵢ − aₖ)²   subject to a_{FinalChorus} ≥ a_{Verse}
   P(rᵢ=k) ∝ exp(−λ(êᵢ − aₖ)²)      (posterior confidence)

4. SUGGESTED arc (primary waveform)
   S(u) = Σ_{i=1}^{7} a_{rᵢ}·exp[ −(u−μᵢ)² / (2σᵢ²) ] + β·u

5. ORIGINAL detected arc (overlay waveform)
   O(u) = (E * G_λ)(u)
        = ∫ E(v)·(1/√(2πλ))·exp[ −(u−v)²/(2λ) ] dv

6. 3D sculpted surface
   κ(v) = 0.55 + 0.45·sin(πv)
   ε(u,v) = Σ_m γ_m·sin(α_m u + δ_m)·cos(β_m v)
   z_S(u,v) = S(u)·κ(v) + ε_S(u,v)
   z_O(u,v) = O(u)·κ(v) + ε_O(u,v)
   Projection: x = x₀ + u·A + v·B ;  y = y₀ + v·C − z·D
   Normal:     n = (−∂z/∂u, −∂z/∂v, 1)
   Light:      L = (−0.48, −0.62, 0.62) ;  lambert = clamp(n·L / |n|, 0, 1)
   shade = 0.22 + 0.78·lambert

7. Compositing (suggested over original)
   α_S = 0.82 (charcoal) ; α_O = 0.34 (pale slate)
   I(x,y) = α_S·C_S·T_S + (1−α_S)·[ α_O·C_O·T_O + (1−α_O)·C_bg ]

8. 95% uncertainty band
   σ̂(u) = √( Σᵢ Pᵢ(1−Pᵢ)·aᵢ²·Kᵢ(u) )
   band  = S(u) ± 1.96·σ̂(u)
```

### B2. Reference implementation (canvas 2D, no dependencies)

The working version lives at `proposed_arrangement_emotional_arc.html` in this
workspace. Paste the following core module into the report's chart renderer:

```ts
type Section = { name: string; mu: number; sigma: number; sug: number; ori: number };

const SECTIONS: Section[] = [
  { name: 'Intro',        mu: 0.075, sigma: 0.055, sug: 0.26, ori: 0.30 },
  { name: 'Verse 1',      mu: 0.225, sigma: 0.070, sug: 0.52, ori: 0.42 },
  { name: 'Chorus 1',     mu: 0.385, sigma: 0.062, sug: 0.86, ori: 0.55 },
  { name: 'Verse 2',      mu: 0.535, sigma: 0.070, sug: 0.57, ori: 0.48 },
  { name: 'Bridge',       mu: 0.665, sigma: 0.052, sug: 0.44, ori: 0.50 },
  { name: 'Final Chorus', mu: 0.805, sigma: 0.062, sug: 1.00, ori: 0.62 },
  { name: 'Outro',        mu: 0.945, sigma: 0.055, sug: 0.31, ori: 0.38 },
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp  = (a: number, b: number, t: number) => a + (b - a) * t;

// Step 4 — suggested arc S(u) = Gaussian mixture + linear build.
function suggested(u: number): number {
  let s = 0;
  for (const q of SECTIONS) {
    const d = (u - q.mu) / q.sigma;
    s += q.sug * Math.exp(-0.5 * d * d);
  }
  return clamp(s + 0.045 * u, 0, 1.08);   // β = 0.045
}

// Step 5 — original detected arc O(u) (Gaussian-smoothed observed envelope).
// Replace the internal mixture with the persisted smoothed energy E(u) in production.
function original(u: number): number {
  let s = 0;
  for (const q of SECTIONS) {
    const d = (u - q.mu) / (q.sigma * 1.28);
    s += q.ori * Math.exp(-0.5 * d * d);
  }
  const noise = 0.032 * Math.sin(u * 41.3) + 0.019 * Math.sin(u * 73.7 + 1.4);
  return clamp(s + noise, 0, 1.08);
}

// Step 6 — depth envelope + deterministic texture.
const kappa = (v: number) => 0.55 + 0.45 * Math.sin(Math.PI * v);
function texture(u: number, v: number, seed: number): number {
  return 0.018 * Math.sin(u * 29.1 + seed) * Math.cos(v * 11.3)
       + 0.011 * Math.sin(u * 57.7 + seed * 1.7) * Math.cos(v * 19.9)
       + 0.007 * Math.sin(u * 91.3 + seed * 0.6) * Math.cos(v * 27.1);
}
function height(u: number, v: number, kind: 'S' | 'O'): number {
  const base = kind === 'S' ? suggested(u) : original(u);
  return base * kappa(v) + texture(u, v, kind === 'S' ? 0.4 : 2.1);
}

// Step 6 — projection and Lambert shading.
const LX = -0.48, LY = -0.62, LZ = 0.62;
function project(u: number, v: number, z: number, W: number, H: number) {
  const x0 = W * 0.14, y0 = H * 0.72;
  const A = W * 0.72, B = W * 0.10;
  const C = H * 0.30, D = H * 0.52;
  return { x: x0 + u * A + v * B, y: y0 + v * C - z * D };
}
function lambert(dzdu: number, dzdv: number): number {
  const nx = -dzdu * 0.010, ny = -dzdv * 0.010, nz = 1;
  const nl = Math.hypot(nx, ny, nz);
  return clamp((nx * LX + ny * LY + nz * LZ) / nl, 0, 1);
}

// Step 7 — two quad meshes. Draw ORIGINAL first, then SUGGESTED on top.
// suggestedLayer ? fill rgba(lerp(30,96,shade), lerp(41,109,shade), lerp(59,124,shade), 0.82)
//                : fill rgba(lerp(150,214,shade), lerp(163,222,shade), lerp(160,217,shade), 0.34)
// suggestedLayer ? hatch step 3, stroke rgba(15,23,42,0.10..0.20)
//                : hatch step 5, stroke rgba(90,105,115,0.05..0.10)
// Crest line: suggested rgba(15,23,42,0.72) width 1.5 ; original rgba(110,126,134,0.42) width 1.0

// Direct labels: tag('SUGGESTED', 0.80, 'S', 'right', '#8a6410', 48)
//                tag('ORIGINAL',  0.10, 'O', 'left',  '#6b7686', 30)
// Section callouts: SECTIONS.forEach(s => place s.name above project(s.mu, 0, height(s.mu,0,'S')))
```

### B3. Regression tests ChatGPT should write first

```ts
describe('Page 8 energy contour', () => {
  it('renders two distinct surfaces (suggested and original)', () => { /* ... */ });
  it('suggested surface is darker and higher opacity than original', () => { /* ... */ });
  it('emits all seven section names and no split words', () => { /* ... */ });
  it('section callouts do not overlap each other', () => { /* ... */ });
  it('axis labels WD Energy / Axis / Creative Exits Labels stay inside the plot', () => { /* ... */ });
  it('keeps the 6-page sample and 11-page full page counts', () => { /* ... */ });
  it('frames every arrangement claim as inferred/provisional', () => { /* ... */ });
});
```

---

## C. Reference files in this repository

- `docs/page8_energy_contour_reference.html` — cleaned, labelled, working visualization
  (self-contained HTML; the mathematical model is documented in the page itself).
- `docs/page8_energy_contour_preview.png` — verified render of that visualization.
- `docs/mastersource_3d_venus_earth_wave_reference.html` — the original Mastersource
  Venus–Earth wave-mesh intake component, kept here as the visual source of truth for
  the dropzone animation (independent of the Page 8 chart).
- This document — `docs/PAGE8_ENERGY_CONTOUR_CHATGPT_HANDOFF.md`.

Give ChatGPT the raw URL of this file, or paste sections A and B directly into the chat.
