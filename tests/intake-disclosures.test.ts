import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");

describe("intake result disclosures", () => {
  it("keeps the audio player visible while review labels and decisions are collapsed by default", () => {
    const review = html.match(/<section class="listening-review[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(review).toContain('<audio id="reviewPlayer"');
    expect(review).toMatch(/<details[^>]*class="[^"]*review-controls-disclosure[^"]*"[^>]*>/);
    expect(review).toMatch(/<details[^>]*class="[^"]*review-controls-disclosure[^"]*"[^>]*>[\s\S]*?<summary[^>]*>[\s\S]*?<\/summary>[\s\S]*?listening-review-form[\s\S]*?<\/details>/);
    expect(review).not.toMatch(/<details[^>]*open(?:[ =>])/);
    expect(review.indexOf('<audio id="reviewPlayer"')).toBeLessThan(review.indexOf('<details'));
    expect(review).toContain('id="saveListeningReview"');
  });

  it("exposes full-song navigation, range capture, speed, looping and edit history", () => {
    const start = html.indexOf('<section class="listening-review');
    const review = html.slice(start, html.indexOf("</section>", start) + "</section>".length);
    for (const id of ["reviewZoom","reviewLaneFilter","reviewImpactPreview","reviewReviewSummary","reviewBackLarge","reviewBack","reviewForward","reviewForwardLarge","reviewPreviousMarker","reviewNextMarker","reviewPlaybackRate","reviewLoopToggle","reviewRangeStart","reviewRangeEnd","setRangeStart","setRangeEnd","reviewUndo","reviewRedo","reviewClearRange"]) expect(review).toContain(`id="${id}"`);
  });

  it("clears listening annotations and consent when a new audit is accepted", () => {
    const resetStart = app.indexOf("function resetListeningReviewDraft()");
    const resetEnd = app.indexOf("\nfunction seekReview", resetStart);
    const reset = app.slice(resetStart, resetEnd);
    expect(reset).toContain("listeningDecisions=[]");
    expect(reset).toMatch(/reviewOverallNotes\.value=""/);
    expect(reset).toMatch(/lastSavedReviewSignature=""/);
    expect(reset).toContain("learningConsent.checked=false");
    const submitStart = app.indexOf("async function submitAudit()");
    const submitEnd = app.indexOf("\nfunction renderAccessToken", submitStart);
    expect(app.slice(submitStart, submitEnd)).toContain("resetListeningReviewDraft();");
  });

  it("only marks a listening review saved after report-version readback succeeds", () => {
    const start = app.indexOf("async function saveListeningReview()");
    const end = app.indexOf("\nfunction ", start);
    const save = app.slice(start, end);
    expect(save).toContain("if(!statusResponse.ok)throw new Error");
    expect(save.indexOf("applyAuditPayload(statusPayload)")).toBeLessThan(save.indexOf("lastSavedReviewSignature=listeningReviewSignature()"));
  });

  it("keeps technical diagnostics inside a closed disclosure without changing its render target", () => {
    expect(html).toMatch(/<details[^>]*class="[^"]*diagnostics-disclosure[^"]*"[^>]*>[\s\S]*?<summary[^>]*>[\s\S]*?<\/summary>[\s\S]*?<div class="assessment-diagnostics hidden" id="assessmentDiagnostics"/);
    expect(html).not.toMatch(/<details[^>]*class="[^"]*diagnostics-disclosure[^"]*"[^>]*open/);
  });

  it("replaces an edited annotation in place instead of adding a duplicate", () => {
    const start = app.indexOf("function addListeningDecision()");
    const end = app.indexOf("\nasync function saveListeningReview()", start);
    const edit = app.slice(start, end);
    expect(edit).toContain("const index=Number(addReviewDecision.dataset.editIndex)");
    expect(edit).toContain("listeningDecisions[index]=item");
    expect(edit).toContain("else listeningDecisions.push(item)");
    expect(edit).toContain('delete addReviewDecision.dataset.editIndex');
    expect(edit).toContain("renderListeningDecisions()");
  });

  it("posts the complete corrected draft and verifies both regenerated report versions before marking it saved", () => {
    const start = app.indexOf("async function saveListeningReview()");
    const end = app.indexOf("\nasync function sha256", start);
    const save = app.slice(start, end);
    expect(save).toContain('"/listening-review"');
    expect(save).toContain("decisions:listeningDecisions");
    expect(save).toContain("overallNotes:reviewOverallNotes.value");
    expect(save).toContain('cache:"no-store"');
    expect(save).toContain("statusPayload.sample?.version!==payload.sampleVersion");
    expect(save).toContain("statusPayload.full?.version!==payload.fullVersion");
    expect(save.indexOf("applyAuditPayload(statusPayload)")).toBeLessThan(save.indexOf("lastSavedReviewSignature=listeningReviewSignature()"));
    expect(save).toContain("New Sample v");
    expect(save).toContain("and Full v");
  });

  it("keeps a failed or mismatched save eligible for correction and retry", () => {
    const start = app.indexOf("async function saveListeningReview()");
    const end = app.indexOf("\nasync function sha256", start);
    const save = app.slice(start, end);
    const catchStart = save.indexOf("}catch(error){");
    expect(catchStart).toBeGreaterThan(-1);
    const failurePath = save.slice(catchStart);
    expect(failurePath).toContain("updateListeningReviewControls()");
    expect(failurePath).not.toContain("lastSavedReviewSignature=listeningReviewSignature()");
  });

});
