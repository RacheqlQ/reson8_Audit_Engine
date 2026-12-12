import { describe, expect, it } from "vitest";
import { canResearchArtistContext } from "../src/jobs/process-audit-job.js";

describe("external research identity gate", () => {
  it("allows context-only research from source-backed artist and title when only album metadata conflicts", () => {
    const identity = {
      artist: "Stunixx",
      title: "Phillo",
      sourceProviders: ["apple_music"],
      fieldProvenance: { artist: "apple_music", title: "apple_music" },
    } as any;
    expect(canResearchArtistContext(identity, new Set(["album"]))).toBe(true);
  });

  it("withholds context research when artist or title conflicts or comes only from a filename", () => {
    const base = {
      artist: "Stunixx",
      title: "Phillo",
      sourceProviders: ["apple_music"],
      fieldProvenance: { artist: "apple_music", title: "apple_music" },
    } as any;
    expect(canResearchArtistContext(base, new Set(["artist"]))).toBe(false);
    expect(canResearchArtistContext(base, new Set(["title"]))).toBe(false);
    expect(canResearchArtistContext({
      ...base,
      fieldProvenance: { artist: "filename", title: "apple_music" },
    }, new Set())).toBe(false);
    expect(canResearchArtistContext({
      ...base,
      fieldProvenance: { artist: null, title: null },
    }, new Set())).toBe(false);
  });
});
