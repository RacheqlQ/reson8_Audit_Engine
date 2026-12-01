import { describe, expect, it } from "vitest";
import { getArrangementSectionColor } from "../src/reports/v2/render.js";

describe("Reson8 arrangement waveform palette", () => {
  it("assigns the requested semantic colors to musical roles", () => {
    expect(getArrangementSectionColor("Intro")).toBe("intro");
    expect(getArrangementSectionColor("Verse 1")).toBe("verse");
    expect(getArrangementSectionColor("Chorus 1")).toBe("chorus");
    expect(getArrangementSectionColor("Bridge")).toBe("bridge");
    expect(getArrangementSectionColor("Interlude")).toBe("bridge");
    expect(getArrangementSectionColor("Outro")).toBe("outro");
    expect(getArrangementSectionColor("Vocal activity")).toBe("vocal");
  });
});
