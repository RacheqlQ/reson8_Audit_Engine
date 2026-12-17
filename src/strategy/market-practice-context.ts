import { readFileSync } from "node:fs";
import { resolve } from "node:path";

type PracticeArea = { id: string; name: string; principles: string[]; sourceIds: string[] };
type PracticeSource = { id: string; title: string; publisher: string; url?: string };
type PracticeLibrary = {
  version: string;
  reviewedAt: string;
  usageRules: string[];
  practiceAreas: PracticeArea[];
  sources: PracticeSource[];
};

export type MarketPracticeGroup = "positioning" | "release" | "comparables" | "promotion" | "label-fit" | "timeline";

const AREAS_BY_GROUP: Record<MarketPracticeGroup, string[]> = {
  positioning: ["artist-positioning", "audience-and-market-research"],
  release: ["release-and-campaign-planning", "measurement-and-learning"],
  comparables: ["artist-positioning", "audience-and-market-research"],
  promotion: ["release-and-campaign-planning", "dsp-and-playlist-pitching", "platform-and-content-strategy", "measurement-and-learning"],
  "label-fit": ["artist-development-and-label-readiness", "commercial-diversification-and-rights"],
  timeline: ["release-and-campaign-planning", "measurement-and-learning"],
};

const GROUP_RULES: Record<MarketPracticeGroup, string[]> = {
  positioning: [
    "POSITIONING RULE — build the artist proposition from artist story, repertoire, career stage and audience research; separate observed segments from hypotheses.",
    "Never treat BPM, key, spectral features, vocal activity or arrangement labels as proof of audience demand or commercial positioning.",
  ],
  release: [
    "RELEASE RULE — distinguish pre-release, release-window and post-release actions; state the release-date source and keep operational readiness separate from market performance.",
  ],
  comparables: [
    "COMPARABLES RULE — use public repertoire and career-stage evidence; do not claim audience overlap, market size or commercial similarity without matching data.",
  ],
  promotion: [
    "DSP and playlist strategy — treat playlist candidates as research leads, not placements or curator interest.",
    "Platform-native content should follow current Spotify for Artists and TikTok for Artists guidance, with release-window timing and measurable outcomes.",
  ],
  "label-fit": [
    "LABEL AND PARTNER READINESS — confirm master and composition ownership separately, splits, sample clearances, term, territory, exclusivity and rights reversion.",
    "Commercial readiness is a diligence status, not evidence of label or partner interest.",
  ],
  timeline: [
    "MEASUREMENT RULE — define each KPI, baseline, source, reporting window and decision threshold before launch.",
    "Do not invent streams, listeners, revenue, conversion or territory results; use explicit 30/60/90-day review gates.",
  ],
};

let cachedLibrary: PracticeLibrary | null | undefined;

function loadPracticeLibrary(): PracticeLibrary | null {
  if (cachedLibrary !== undefined) return cachedLibrary;
  try {
    const path = resolve(process.cwd(), "knowledge/music-business-ar/industry-practice-v1.json");
    const parsed = JSON.parse(readFileSync(path, "utf8")) as PracticeLibrary;
    if (!parsed.version || !Array.isArray(parsed.usageRules) || !Array.isArray(parsed.practiceAreas) || !Array.isArray(parsed.sources)) {
      cachedLibrary = null;
      return cachedLibrary;
    }
    cachedLibrary = parsed;
    return cachedLibrary;
  } catch {
    cachedLibrary = null;
    return cachedLibrary;
  }
}

/** Returns only the music-business practice areas relevant to one A&R group. */
export function buildMarketPracticeContext(group: MarketPracticeGroup): string {
  const library = loadPracticeLibrary();
  if (!library) {
    return [
      "MARKET STRATEGY PLAYBOOK — reviewed practice context unavailable.",
      "Do not invent artist facts, audience demand, commercial performance, territory demand, partner interest or campaign results.",
      "Separate artist/market strategy from audio measurements and metadata; distinguish observed audience evidence from hypotheses.",
    ].join("\n");
  }
  const selected = library.practiceAreas.filter(area => AREAS_BY_GROUP[group].includes(area.id));
  const clip = (value: string, limit = 190) =>
    value.length <= limit ? value : value.slice(0, limit - 1).trimEnd() + "…";
  const principles = selected.flatMap(area =>
    area.principles.slice(0, 2).map(principle => area.name + ": " + clip(principle))
  ).slice(0, 7);
  const sourceIds = [...new Set(selected.flatMap(area => area.sourceIds))].slice(0, 4);
  const sources = sourceIds
    .map(id => library.sources.find(source => source.id === id))
    .filter((source): source is PracticeSource => Boolean(source))
    .map(source => source.title + " (" + source.publisher + ")");
  return [
    "MARKET PRACTICE — " + library.version + "; reviewed " + library.reviewedAt + ". General industry practice, not artist-specific evidence.",
    ...GROUP_RULES[group],
    ...library.usageRules.slice(0, 2).map(rule => clip(rule, 210)),
    ...principles,
    sources.length ? "Practice references: " + sources.join("; ") + "." : "",
    "Never convert a practice principle into a claim about this artist or recording. Use a named source only when it is present in the supplied evidence.",
  ].filter(Boolean).join("\n");
}
