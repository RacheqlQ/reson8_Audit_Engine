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
      "MARKET STRATEGY PLAYBOOK — reviewed practice context unavailable. Do not invent artist facts, audience demand, commercial performance, territory demand, partner interest or campaign results.",
      "Keep artist/market strategy separate from audio measurement, recording identity and metadata reconciliation.",
      "Distinguish observed audience evidence from hypotheses; label proposed tactics and define a measurable review method.",
    ].join("\n");
  }
  const selected = library.practiceAreas.filter(area => AREAS_BY_GROUP[group].includes(area.id));
  const sourceIds = [...new Set(selected.flatMap(area => area.sourceIds))];
  const sources = sourceIds.map(id => library.sources.find(source => source.id === id)).filter((source): source is PracticeSource => Boolean(source));
  return [
    "MARKET STRATEGY PLAYBOOK — " + library.version + " (reviewed " + library.reviewedAt + "). General industry practice, not artist-specific evidence.",
    ...library.usageRules.map(rule => "- " + rule),
    ...selected.map(area => "PRACTICE AREA — " + area.name + "\n" + area.principles.map(principle => "- " + principle).join("\n")),
    "SOURCE REGISTER — " + sources.map(source => source.title + " (" + source.publisher + ")" + (source.url ? " " + source.url : "")).join("; "),
    "Use source names as industry-practice context only. Never convert a practice principle into a claim about this artist or recording.",
  ].join("\n");
}
