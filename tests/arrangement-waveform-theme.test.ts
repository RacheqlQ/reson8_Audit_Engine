import { describe, expect, it } from "vitest";
import { getArrangementSectionColor } from "../src/reports/v2/render.js";

describe("Reson8 arrangement waveform palette", () => {
  it("maps provisional musical roles to the requested semantic palette", () => {
    expect(getArrangementSectionColor("Intro")).toBe("intro");
    expect(getArrangementSectionColor("Verse 1")).toBe("verse");
    expect(getArrangementSectionColor("Pre-Chorus")).toBe("preChorus");
    expect(getArrangementSectionColor("Chorus 1")).toBe("chorus");
    expect(getArrangementSectionColor("Final Chorus")).toBe("finalChorus");
    expect(getArrangementSectionColor("Bridge")).toBe("bridge");
    expect(getArrangementSectionColor("Interlude")).toBe("bridge");
    expect(getArrangementSectionColor("Breakdown")).toBe("instrumental");
    expect(getArrangementSectionColor("Outro")).toBe("outro");
  });
});
