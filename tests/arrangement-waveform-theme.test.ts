import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getArrangementIdentityColor } from "../src/reports/v2/render.js";

describe("Reson8 arrangement waveform palette", () => {
  it("maps provisional musical roles to the requested semantic palette", () => {
    expect(getArrangementIdentityColor("Intro")).toBe("intro");
    expect(getArrangementIdentityColor("Verse 1")).toBe("verse");
    expect(getArrangementIdentityColor("Pre-Chorus")).toBe("preChorus");
    expect(getArrangementIdentityColor("Chorus 1")).toBe("chorus");
    expect(getArrangementIdentityColor("Final Chorus")).toBe("finalChorus");
    expect(getArrangementIdentityColor("Bridge")).toBe("bridge");
    expect(getArrangementIdentityColor("Interlude")).toBe("bridge");
    expect(getArrangementIdentityColor("Breakdown")).toBe("instrumental");
    expect(getArrangementIdentityColor("Outro")).toBe("outro");
    expect(getArrangementIdentityColor("Final Chorus")).not.toBe(getArrangementIdentityColor("Chorus"));
  });
});

describe("commercial DSP runtime boundary", () => {
  it("does not declare Essentia or essentia.js in runtime or test dependencies", () => {
    const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const declared = [
      ...Object.keys(packageJson.dependencies ?? {}),
      ...Object.keys(packageJson.devDependencies ?? {}),
    ];
    expect(declared.some(name => /essentia/i.test(name))).toBe(false);
  });
});
