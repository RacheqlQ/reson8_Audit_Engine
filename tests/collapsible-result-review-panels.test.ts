import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("collapsible result review panels", () => {
  it("keeps uploaded-master playback visible while all listening labels start collapsed", async () => {
    const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
    const reviewStart = html.indexOf('<section class="listening-review');
    const reviewEnd = html.indexOf("</section>", reviewStart);
    const review = html.slice(reviewStart, reviewEnd);

    const playerIndex = review.indexOf('id="reviewPlayer"');
    const detailsIndex = review.indexOf('id="listeningReviewDetails"');
    expect(reviewStart).toBeGreaterThanOrEqual(0);
    expect(playerIndex).toBeGreaterThanOrEqual(0);
    expect(detailsIndex).toBeGreaterThan(playerIndex);
    expect(review.slice(playerIndex, detailsIndex)).toContain("<audio");
    expect(review.slice(0, detailsIndex)).not.toContain("listeningReviewTitle");
    expect(review.slice(0, detailsIndex)).not.toContain("HUMAN + SYSTEM REVIEW");
    expect(review).toMatch(/<details[^>]*id="listeningReviewDetails"[^>]*>/);
    expect(review).not.toMatch(/<details[^>]*id="listeningReviewDetails"[^>]*\bopen(?:\s|>)/);
    const collapsedTools = review.slice(detailsIndex);
    expect(collapsedTools).toContain("<summary");
    expect(collapsedTools).toContain('id="listeningWaveform"');
    expect(collapsedTools).toContain('id="reviewCategory"');
    expect(collapsedTools).toContain('id="reviewDecision"');
    expect(collapsedTools).toContain('id="saveListeningReview"');
    expect(collapsedTools).toContain("</details>");
  });

  it("places assessment diagnostics in a separate details panel that is closed by default", async () => {
    const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
    const detailsStart = html.indexOf('id="assessmentDiagnosticsDetails"');
    const detailsEnd = html.indexOf("</details>", detailsStart);
    const details = html.slice(html.lastIndexOf("<details", detailsStart), detailsEnd);

    expect(detailsStart).toBeGreaterThanOrEqual(0);
    expect(details).toContain("<summary");
    expect(details).toContain('id="assessmentDiagnostics"');
    expect(details).not.toMatch(/<details[^>]*\bopen(?:\s|>)/);
  });

  it("keeps diagnostic rendering scoped to the inner content so collapsing is preserved on refresh", async () => {
    const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
    const rendererStart = app.indexOf("function renderAssessmentDiagnostics");
    const rendererEnd = app.indexOf("\nfunction stopPolling", rendererStart);
    const renderer = app.slice(rendererStart, rendererEnd);

    expect(renderer).toContain('document.querySelector("#assessmentDiagnostics")');
    expect(renderer).toContain("panel.replaceChildren()");
    expect(renderer).toContain('document.querySelector("#assessmentDiagnosticsDetails")');
    expect(renderer).toContain('disclosure?.classList.remove("hidden")');
    expect(renderer).not.toContain(".open =");
    expect(app).toContain('document.querySelector("#listeningReviewDetails")?.addEventListener("toggle"');
    expect(app).toContain("requestAnimationFrame(drawReviewWaveform)");
    const submitStart = app.indexOf("async function submitAudit");
    const submitEnd = app.indexOf("function renderAccessToken", submitStart);
    const submit = app.slice(submitStart, submitEnd);
    expect(submit).toContain('document.querySelector("#listeningReviewDetails")?.removeAttribute("open")');
    expect(submit).toContain('document.querySelector("#assessmentDiagnosticsDetails")?.removeAttribute("open")');
  });
});
