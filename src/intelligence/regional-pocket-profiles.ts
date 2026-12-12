import type { RegionalPocketProfile } from "./predictive-trend-engine.js";

/**
 * Coverage map for the first regional reference-library release.
 *
 * These entries are deliberately DRAFT: the territory/genre labels define
 * the research lanes only. No measured feature centroids or reference-audio
 * provenance have yet been approved, so they cannot produce alignment scores.
 */
export const INITIAL_REGIONAL_POCKET_COVERAGE: readonly RegionalPocketProfile[] = [
  {
    id: "ng-afrobeats-street-pop-v1",
    name: "Nigerian Afrobeats / Street-Pop",
    territory: "Nigeria",
    genreLane: "Afrobeats / Street-Pop",
    version: "1.0.0-draft",
    status: "DRAFT",
    curatedAt: "",
    provenance: [],
    features: {},
  },
  {
    id: "ng-alte-alternative-rnb-v1",
    name: "Nigerian Alté / Alternative R&B",
    territory: "Nigeria",
    genreLane: "Alté / Alternative R&B",
    version: "1.0.0-draft",
    status: "DRAFT",
    curatedAt: "",
    provenance: [],
    features: {},
  },
  {
    id: "gh-contemporary-afropop-v1",
    name: "Ghanaian Contemporary Afropop",
    territory: "Ghana",
    genreLane: "Contemporary Afropop",
    version: "1.0.0-draft",
    status: "DRAFT",
    curatedAt: "",
    provenance: [],
    features: {},
  },
  {
    id: "uk-diaspora-afro-fusion-v1",
    name: "UK / Diaspora Afro-Fusion",
    territory: "United Kingdom / Diaspora",
    genreLane: "Afro-Fusion",
    version: "1.0.0-draft",
    status: "DRAFT",
    curatedAt: "",
    provenance: [],
    features: {},
  },
  {
    id: "alternative-soul-rnb-v1",
    name: "Alternative Soul / R&B",
    territory: "Cross-Regional",
    genreLane: "Alternative Soul / R&B",
    version: "1.0.0-draft",
    status: "DRAFT",
    curatedAt: "",
    provenance: [],
    features: {},
  },
  {
    id: "electronic-crossover-v1",
    name: "Electronic Crossover",
    territory: "Cross-Regional",
    genreLane: "Electronic Crossover",
    version: "1.0.0-draft",
    status: "DRAFT",
    curatedAt: "",
    provenance: [],
    features: {},
  },
] as const;
