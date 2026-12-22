import { getAccountAccessToken } from "./account-auth.js?v=20261214-5";
import { normalizeReportAccessKey } from "./report-download.js?v=20261121-9";

/**
 * Connected Audit Records — data-driven orbital history.
 * Visual scene (cosmic canvas + 3D core) lives in /brain-scene.js.
 */
const AUDIT_RECORDS = [];

const STORAGE_KEY = "reson8.audit-history.v1";
const ORBIT_COUNT = 10;

const els = {
  books: document.getElementById("libraryBooks"),
  accountMessage: document.getElementById("accountMessage"),
  accountSignInLink: document.getElementById("accountSignInLink"),
  overflow: document.getElementById("historyOverflow"),
  empty: document.getElementById("auditHistoryEmpty"),
  filterBtn: document.getElementById("historyFilterButton"),
  filterMenu: document.getElementById("historyFilterMenu"),
  filterLabel: document.getElementById("historyFilterLabel"),
  prev: document.getElementById("orbitPrev"),
  next: document.getElementById("orbitNext"),
  dots: document.getElementById("orbitalDots"),
  counter: document.getElementById("orbitalCounter"),
  stage: document.getElementById("orbitalStage"),
  overlay: document.getElementById("auditReportOverlay"),
  reportId: document.getElementById("auditReportId"),
  reportTitle: document.getElementById("auditReportTitle"),
  reportSub: document.getElementById("auditReportSub"),
  reportStatus: document.getElementById("auditReportStatus"),
  reportVerdict: document.getElementById("auditReportVerdict"),
  reportEngine: document.getElementById("auditReportEngine"),
  reportClose: document.getElementById("auditReportClose"),
  metricLufs: document.getElementById("metricLufs"),
  metricPeak: document.getElementById("metricPeak"),
  metricTempo: document.getElementById("metricTempo"),
  metricParity: document.getElementById("metricParity"),
  reportKeyWrap: document.getElementById("reportAccessKeyWrap"),
  reportKey: document.getElementById("reportAccessKey"),
  reportFrame: document.getElementById("auditReportFrame"),
  reportMessage: document.getElementById("reportOpenMessage"),
  openSample: document.getElementById("openSampleReport"),
  openFull: document.getElementById("openFullReport"),
  claimAudit: document.getElementById("claimAuditButton"),
  accountMessage: document.getElementById("accountMessage"),
};

const STATUS_KEY = { "in-progress": "processing", processing: "processing", queued: "processing", completed: "completed", failed: "failed" };
const STATUS_TEXT = { processing: "In progress", completed: "Completed", failed: "Failed" };

function mod(n, m) { return ((n % m) + m) % m; }

function dateLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Date unavailable";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function readLocalEntries() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(value)) return [];
    return value
      .filter((e) => e && typeof e.jobId === "string")
      .map((e) => ({
        id: e.jobId,
        title: String(e.displayName || "Untitled audit"),
        artist: "Artist not supplied",
        date: e.submittedAt || new Date().toISOString(),
        status: STATUS_KEY[e.status] ? e.status : "in-progress",
        kind: "audit",
        local: true,
      }));
  } catch { return []; }
}

function mergeRecords() {
  const seen = new Set();
  const all = [...accountRecords, ...readLocalEntries(), ...AUDIT_RECORDS].filter((r) => {
    if (!r || typeof r.id !== "string" || seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
  all.sort((a, b) => new Date(b.lastActivityAt || b.date) - new Date(a.lastActivityAt || a.date));
  return all;
}

let accountRecords = [];
let activeReportRecord = null;
let activeReportUrl = null;
let allRecords = mergeRecords();
let visibleRecords = allRecords.slice();
let activeIndex = 0;
let targetAngle = 0;
let currentAngle = 0;
let isDragging = false;
let dragStartX = 0;
let dragStartAngle = 0;
let dragMoved = false;
let filter = "all";
const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
let orbitFrame = 0;

function matchesFilter(record) {
  const key = STATUS_KEY[record.status] || "processing";
  if (filter === "in-progress") return key === "processing";
  return filter === "all" || key === filter;
}

function statusEl(record) {
  const key = STATUS_KEY[record.status] || "processing";
  return `<span class="history-node-status" data-status="${key}">${STATUS_TEXT[key]}</span>`;
}

function iconMark(index) { return `R8 · ${String(index + 1).padStart(2, "0")}`; }

function renderCards() {
  if (!els.books || !els.overflow) return;
  const visible = visibleRecords;
  const orbit = visible.slice(0, ORBIT_COUNT);
  const overflow = visible.slice(ORBIT_COUNT);

  els.books.replaceChildren();
  orbit.forEach((record, index) => {
    const key = STATUS_KEY[record.status] || "processing";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "library-volume";
    btn.dataset.bookId = record.id;
    btn.dataset.bookStatus = key;
    btn.dataset.recordKind = record.kind;
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = `
      <span class="volume-spine" aria-hidden="true"></span>
      <span class="volume-cover">
        <span class="volume-top-row">
          <span class="volume-mark">${iconMark(index)}</span>
          <span class="volume-tap-hint">Tap to expand</span>
        </span>
        <span class="volume-title">${escapeHtml(record.title)}</span>
        <span class="volume-artist">${escapeHtml(record.artist)}</span>
        <span class="volume-footer">
          <time datetime="${escapeHtml(record.date)}">${dateLabel(record.date)}</time>
          ${statusEl(record)}
        </span>
      </span>`;
    els.books.appendChild(btn);
  });

  els.overflow.replaceChildren();
  overflow.forEach((record) => {
    const key = STATUS_KEY[record.status] || "processing";
    const row = document.createElement("button");
    row.type = "button";
    row.className = "history-node-list-item";
    row.dataset.bookId = record.id;
    row.dataset.listStatus = key;
    row.dataset.recordKind = record.kind;
    row.setAttribute("aria-expanded", "false");
    const progress = typeof record.progress === "number" ? record.progress : (key === "completed" ? 100 : 50);
    row.innerHTML = `
      <strong>${escapeHtml(record.title)}</strong>
      <span>${escapeHtml(record.artist)}</span>
      <time datetime="${escapeHtml(record.date)}">${dateLabel(record.date)}</time>
      ${statusEl(record)}
      <span class="history-node-list-progress" style="--node-progress:${progress}%"><span class="history-node-progress-fill"></span></span>`;
    els.overflow.appendChild(row);
  });

  if (els.empty) {
    const emptyVisible = orbit.length + overflow.length === 0;
    els.empty.hidden = !emptyVisible;
  }
  bindRecordClicks();
  if (reduceMotion) layoutOrbit();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function findRecord(id) { return allRecords.find((r) => r.id === id); }

function clearReportFrame() {
  if (activeReportUrl) URL.revokeObjectURL(activeReportUrl);
  activeReportUrl = null;
  if (els.reportFrame) {
    els.reportFrame.src = "about:blank";
    els.reportFrame.hidden = true;
  }
}
function openReport(record) {
  if (!record || !els.overlay) return;
  activeReportRecord = record;
  clearReportFrame();
  const key = STATUS_KEY[record.status] || "processing";
  els.reportId.textContent = `RECORD · ${record.id.slice(0, 8).toUpperCase()}`;
  els.reportTitle.textContent = record.title;
  els.reportSub.textContent = `${record.lastActivityAt && record.submittedAt && record.lastActivityAt !== record.submittedAt ? "Last activity" : "Audited"} ${dateLabel(record.lastActivityAt || record.date)} · ${record.artist}`;
  els.reportStatus.textContent = STATUS_TEXT[key];
  els.reportStatus.dataset.status = key;
  els.reportVerdict.dataset.status = key;

  if (record.kind === "local-report") {
    els.reportVerdict.textContent = "Locally generated report artifact. No server audit job is attached to this record; no measured metrics are available from this page.";
    els.reportEngine.textContent = "LOCAL REPORT ARTIFACT";
  } else if (key === "failed") {
    els.reportVerdict.textContent = "This audit did not complete. No reliable result is asserted. Re-submit with a valid source to obtain a measured report.";
    els.reportEngine.textContent = "RESON8 NEURAL ENGINE · AUDIT RECORD";
  } else if (key === "processing") {
    els.reportVerdict.textContent = "This audit is still in progress. Measurements are provisional until the pipeline completes and the report is issued.";
    els.reportEngine.textContent = "RESON8 NEURAL ENGINE · AUDIT RECORD";
  } else {
    els.reportVerdict.textContent = "Audit completed. Measured values are available in the issued report; this view does not reproduce metrics that have not been supplied for this record.";
    els.reportEngine.textContent = "RESON8 NEURAL ENGINE · AUDIT RECORD";
  }
  // No fabricated metric values — only what is genuinely available for this record.
  els.metricLufs.textContent = "In report";
  els.metricPeak.textContent = "In report";
  els.metricTempo.textContent = "In report";
  els.metricParity.textContent = record.kind === "local-report" ? "N/A" : "In report";
  if (els.reportKeyWrap) els.reportKeyWrap.hidden = Boolean(record.accountOwned);
  if (els.claimAudit) els.claimAudit.hidden = Boolean(record.accountOwned) || record.kind === "local-report";
  if (els.reportKey) els.reportKey.value = "";
  if (els.openSample) els.openSample.disabled = key !== "completed" || record.sample?.available === false;
  if (els.openFull) els.openFull.disabled = key !== "completed" || record.full?.available === false;
  if (els.reportMessage) {
    els.reportMessage.textContent = record.accountOwned
      ? "Account ownership confirmed. Your signed-in session is enough to open available reports."
      : "This older audit is not linked to your account yet. Enter its private key once to attach it; future report opens use your signed-in session.";
  }
  els.overlay.classList.add("is-open");
}

async function openIssuedReport(tier) {
  let record = activeReportRecord;
  if (!record || !els.reportFrame) return;
  if (record.kind === "local-report") {
    if (els.reportMessage) els.reportMessage.textContent = "This browser-only artifact is not attached to a server audit job and cannot be retrieved from the report service.";
    return;
  }
  if ((STATUS_KEY[record.status] || "processing") !== "completed") {
    if (els.reportMessage) els.reportMessage.textContent = "The report becomes available when this audit is completed.";
    return;
  }
  const button = tier === "sample" ? els.openSample : els.openFull;
  if (button) button.disabled = true;
  if (els.reportMessage) els.reportMessage.textContent = "Retrieving the issued PDF…";
  try {
    const accountToken = await getAccountAccessToken();
    const reportPath = "/v1/audits/" + encodeURIComponent(record.id) + "/reports/" + tier;
    const accountReportPath = "/v1/account/audits/" + encodeURIComponent(record.id) + "/reports/" + tier;
    let response;
    if (accountToken) {
      const headers = { Authorization: "Bearer " + accountToken };
      // Probe account ownership first even for browser-local cards. The account-history
      // sync can still be in flight when a user opens a card; a job submitted while
      // signed in must not fall through to the private-key flow during that race.
      response = await fetch(accountReportPath, { method: "GET", headers, cache: "no-store" });
      // A browser-local history card may represent an audit that is already
      // account-owned. Try the session first; only an unowned legacy audit
      // needs its private key, and that key is used once to claim ownership.
      if (response.status === 404 && !record.accountOwned) {
        const accessKey = normalizeReportAccessKey(els.reportKey?.value || "");
        if (!/^[0-9a-f]{64}$/.test(accessKey)) {
          throw new Error("This older audit is not linked to your account yet. Enter its private key once to attach it; future report opens will use your signed-in session.");
        }
        record = await claimAuditForAccount(record, accountToken, accessKey);
        activeReportRecord = record;
        response = await fetch(accountReportPath, { method: "GET", headers, cache: "no-store" });
      }
    } else {
      if (record.accountOwned) throw new Error("Your account session has expired. Sign in again to open this report.");
      const accessKey = normalizeReportAccessKey(els.reportKey?.value || "");
      if (!/^[0-9a-f]{64}$/.test(accessKey)) {
        throw new Error("Enter the private 64-character audit key issued when this audit was submitted.");
      }
      response = await fetch(reportPath, {
        method: "GET",
        headers: { "x-reson8-report-token": accessKey },
        cache: "no-store",
      });
    }
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      if (response.status === 402) throw new Error("The Full report is not unlocked for this audit.");
      if (response.status === 409 || payload.error === "REPORT_NOT_READY") {
        throw new Error(payload.message || "The audit access was accepted, but this report tier has not been generated yet.");
      }
      throw new Error(payload.message || "Report retrieval failed (HTTP " + response.status + ").");
    }
    const blob = await response.blob();
    if (await blob.slice(0, 5).text() !== "%PDF-") throw new Error("The server did not return a valid PDF.");
    clearReportFrame();
    activeReportUrl = URL.createObjectURL(blob);
    els.reportFrame.src = activeReportUrl;
    els.reportFrame.hidden = false;
    if (els.reportMessage) els.reportMessage.textContent = (tier === "sample" ? "Sample" : "Full") + " report opened below.";
    // Opening a stale report may cause the server to publish a refreshed
    // renderer version. Re-read the account library immediately so its
    // available report versions and audit status stay in sync with the PDF.
    void syncAccountHistory();
  } catch (error) {
    if (els.reportMessage) els.reportMessage.textContent = error instanceof Error ? error.message : "Unable to open this report.";
  } finally {
    if (button) button.disabled = false;
  }
}

function closeReport() {
  els.overlay?.classList.remove("is-open");
  activeReportRecord = null;
  clearReportFrame();
}

function bindRecordClicks() {
  els.books?.querySelectorAll(".library-volume").forEach((book) => {
    book.addEventListener("click", () => {
      if (dragMoved) return;
      const idx = visibleRecords.findIndex((r) => r.id === book.dataset.bookId);
      if (idx < 0 || idx >= ORBIT_COUNT) return;
      rotateToIndex(idx);
      book.setAttribute("aria-expanded", "true");
      openReport(findRecord(book.dataset.bookId));
    });
  });
  els.overflow?.querySelectorAll(".history-node-list-item").forEach((row) => {
    row.addEventListener("click", () => {
      row.setAttribute("aria-expanded", "true");
      openReport(findRecord(row.dataset.bookId));
    });
  });
}

function rebuildDots() {
  if (!els.dots) return;
  els.dots.replaceChildren();
  visibleRecords.slice(0, ORBIT_COUNT).forEach((record, idx) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "orbital-dot" + (idx === activeIndex ? " is-active" : "");
    dot.setAttribute("aria-label", `Focus audit card ${idx + 1}`);
    dot.addEventListener("click", () => rotateToIndex(idx));
    els.dots.appendChild(dot);
  });
  updateCounter();
}

function updateCounter() {
  const total = Math.min(visibleRecords.length, ORBIT_COUNT);
  if (!els.counter) return;
  if (!total) { els.counter.textContent = "00 / 00"; return; }
  els.counter.textContent = `${String(activeIndex + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  Array.from(els.dots?.children || []).forEach((dot, idx) => dot.classList.toggle("is-active", idx === activeIndex));
}

function rotateToIndex(idx) {
  const count = Math.min(visibleRecords.length, ORBIT_COUNT);
  if (!count) return;
  const step = (Math.PI * 2) / count;
  const wrapped = mod(idx, count);
  const desired = -wrapped * step;
  let delta = desired - targetAngle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  targetAngle += delta;
  activeIndex = wrapped;
  updateCounter();
  if (reduceMotion) layoutOrbit();
}

function layoutOrbit() {
  const books = els.books ? Array.from(els.books.querySelectorAll(".library-volume")) : [];
  const count = books.length;
  if (count) {
    const stageWidth = els.stage?.clientWidth || 1048;
    const isMobile = stageWidth <= 820;
    els.stage?.classList.toggle("is-mobile-orbit", isMobile);
    if (isMobile) {
      const step = (Math.PI * 2) / count;
      const mobileIndex = mod(Math.round(-targetAngle / step), count);
      if (mobileIndex !== activeIndex) {
        activeIndex = mobileIndex;
        updateCounter();
      }
      const previousIndex = (activeIndex - 1 + count) % count;
      const nextIndex = (activeIndex + 1) % count;
      const sideOffset = stageWidth * 0.25;
      books.forEach((book, i) => {
        const isActive = i === activeIndex;
        const isPrevious = i === previousIndex;
        const isNext = i === nextIndex;
        book.hidden = !(isActive || isPrevious || isNext);
        const x = isActive ? 0 : isPrevious ? -sideOffset : sideOffset;
        const y = 160;
        const scale = isActive ? 1 : 0.48;
        const opacity = isActive ? 1 : 0.42;
        const zIndex = isActive ? 20 : 3;
        const rotateY = isPrevious ? 12 : isNext ? -12 : 0;
        book.style.transform = `translate3d(${x.toFixed(1)}px, ${y}px, 0) scale(${scale.toFixed(3)}) rotateY(${rotateY}deg)`;
        book.style.opacity = opacity.toFixed(3);
        book.style.zIndex = String(zIndex);
        book.classList.toggle("is-active", isActive);
      });
    } else {
      books.forEach((book) => { book.hidden = false; });
      currentAngle = reduceMotion ? targetAngle : currentAngle + (targetAngle - currentAngle) * 0.14;
      const step = (Math.PI * 2) / count;
      const cardWidth = books[0]?.getBoundingClientRect().width || 260;
      const availableRadius = Math.max(0, (stageWidth - cardWidth * 0.82) / 2);
      const rx = Math.min(370, Math.max(0, Math.min(availableRadius, stageWidth * 0.355)));
      const ry = 148;
      books.forEach((book, i) => {
        const theta = currentAngle + i * step;
        const x = Math.sin(theta) * rx;
        const y = Math.cos(theta) * ry + 22;
        const depth = (Math.cos(theta) + 1) * 0.5;
        const scale = 0.72 + depth * 0.36;
        const opacity = 0.42 + depth * 0.58;
        const zIndex = Math.round(2 + depth * 18);
        const rotateY = -Math.sin(theta) * 18;
        book.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotateY(${rotateY.toFixed(1)}deg)`;
        book.style.opacity = opacity.toFixed(3);
        book.style.zIndex = String(zIndex);
        book.classList.toggle("is-active", i === activeIndex && depth > 0.75);
      });
    }
  }
  if (!reduceMotion) orbitFrame = requestAnimationFrame(layoutOrbit);
}

function applyFilter(key, label) {
  filter = key;
  if (els.filterLabel) els.filterLabel.textContent = label;
  els.filterMenu?.querySelectorAll('[role="menuitem"]').forEach((item) => {
    item.setAttribute("aria-checked", item.dataset.historyFilter === key ? "true" : "false");
  });
  visibleRecords = allRecords.filter(matchesFilter);
  activeIndex = 0; targetAngle = 0; currentAngle = 0;
  renderCards(); rebuildDots(); setMenuOpen(false);
}

function setMenuOpen(open) {
  els.filterBtn?.setAttribute("aria-expanded", open ? "true" : "false");
  if (els.filterMenu) els.filterMenu.hidden = !open;
}

// --- Event wiring -----------------------------------------------------------
els.filterBtn?.addEventListener("click", (e) => { e.stopPropagation(); setMenuOpen(els.filterMenu?.hidden); });
document.addEventListener("click", (e) => {
  if (!els.filterMenu?.hidden && !els.filterMenu?.contains(e.target) && e.target !== els.filterBtn) setMenuOpen(false);
  const btn = e.target.closest?.('[data-history-filter]');
  if (btn) applyFilter(btn.dataset.historyFilter, btn.textContent.trim());
});

els.stage?.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".orbital-controls")) return;
  isDragging = true; dragMoved = false;
  dragStartX = e.clientX; dragStartAngle = targetAngle;
  els.stage.classList.add("is-dragging");
});
window.addEventListener("pointermove", (e) => {
  if (!isDragging) return;
  const dx = e.clientX - dragStartX;
  if (Math.abs(dx) > 6) dragMoved = true;
  targetAngle = dragStartAngle + dx * 0.0065;
});
window.addEventListener("pointerup", () => {
  if (!isDragging) return;
  isDragging = false;
  els.stage?.classList.remove("is-dragging");
  const count = Math.min(visibleRecords.length, ORBIT_COUNT);
  if (!count) return;
  const step = (Math.PI * 2) / count;
  rotateToIndex(mod(Math.round(-targetAngle / step), count));
});
// A vertical page scroll can cancel a touch pointer on mobile (touch-action: pan-y).
// Clear the drag state so the next swipe never inherits stale pointer coordinates.
window.addEventListener("pointercancel", () => {
  if (!isDragging) return;
  isDragging = false;
  els.stage?.classList.remove("is-dragging");
});
window.addEventListener("blur", () => {
  isDragging = false;
  els.stage?.classList.remove("is-dragging");
});

els.prev?.addEventListener("click", () => rotateToIndex(activeIndex - 1));
els.next?.addEventListener("click", () => rotateToIndex(activeIndex + 1));
els.stage?.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") { e.preventDefault(); rotateToIndex(activeIndex - 1); }
  else if (e.key === "ArrowRight") { e.preventDefault(); rotateToIndex(activeIndex + 1); }
});

async function claimAuditForAccount(record, token, accessKey) {
  const response = await fetch("/v1/account/claim", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ jobId: record.id, accessKey }),
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || "This audit could not be added to your account.");
  if (els.reportKey) els.reportKey.value = "";
  await syncAccountHistory({ throwOnError: true });
  const refreshed = findRecord(record.id);
  if (!refreshed?.accountOwned) throw new Error("The audit was accepted, but its account link could not be confirmed. Refresh Audit History and try again.");
  return refreshed;
}

async function claimCurrentAudit() {
  const record = activeReportRecord;
  if (!record || record.accountOwned || !els.claimAudit) return;
  let token;
  try {
    token = await getAccountAccessToken();
  } catch (error) {
    if (els.reportMessage) els.reportMessage.textContent = error instanceof Error ? error.message : "Unable to refresh your account session.";
    return;
  }
  if (!token) {
    if (els.reportMessage) els.reportMessage.textContent = "Sign in to your Reson8 account before saving this audit.";
    return;
  }
  const accessKey = normalizeReportAccessKey(els.reportKey?.value || "");
  if (!/^[0-9a-f]{64}$/.test(accessKey)) {
    if (els.reportMessage) els.reportMessage.textContent = "Enter the private 64-character audit key issued when this audit was submitted.";
    els.reportKey?.focus();
    return;
  }
  els.claimAudit.disabled = true;
  if (els.reportMessage) els.reportMessage.textContent = "Verifying the private key and adding this audit to your account…";
  try {
    const refreshed = await claimAuditForAccount(record, token, accessKey);
    openReport(refreshed);
    if (els.reportMessage) els.reportMessage.textContent = "Audit added to your account. You can now open its available reports without entering the private key again.";
  } catch (error) {
    if (els.reportMessage) els.reportMessage.textContent = error instanceof Error ? error.message : "Unable to add this audit to your account.";
  } finally {
    if (els.claimAudit) els.claimAudit.disabled = false;
  }
}

els.openSample?.addEventListener("click", () => { void openIssuedReport("sample"); });
els.claimAudit?.addEventListener("click", () => { void claimCurrentAudit(); });
els.openFull?.addEventListener("click", () => { void openIssuedReport("full"); });
els.reportClose?.addEventListener("click", closeReport);
window.addEventListener("beforeunload", clearReportFrame);
els.overlay?.addEventListener("click", (e) => { if (e.target === els.overlay) closeReport(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && els.overlay?.classList.contains("is-open")) closeReport();
});

function persistAuditHistoryEntry(entry) {
  if (!entry?.jobId) return;
  try {
    const entries = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    const safeEntries = Array.isArray(entries) ? entries : [];
    const index = safeEntries.findIndex((item) => item?.jobId === entry.jobId);
    if (index >= 0) safeEntries[index] = { ...safeEntries[index], ...entry };
    else safeEntries.unshift(entry);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safeEntries.slice(0, 100)));
  } catch { /* History remains usable in memory when storage is unavailable. */ }
}

document.addEventListener("reson8:audit-status", (event) => {
  const detail = event.detail || {};
  if (!detail.jobId) return;
  const nextStatus = STATUS_KEY[detail.status] || "processing";
  const record = allRecords.find((item) => item.id === detail.jobId);
  if (!record) return;
  record.status = nextStatus;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (Array.isArray(stored)) {
      const entry = stored.find((item) => item?.jobId === detail.jobId);
      if (entry) {
        entry.status = nextStatus;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
      }
    }
  } catch { /* Keep the in-memory status update if browser storage is unavailable. */ }
  applyFilter(filter, els.filterLabel?.textContent || "All audits");
});

let accountHistorySyncInFlight = null;
let accountHistorySyncPending = false;
async function syncAccountHistory({ throwOnError = false } = {}) {
  if (accountHistorySyncInFlight) {
    // Do not drop a refresh requested by a just-submitted audit while the
    // initial page-load request is still in flight. Queue one immediate pass
    // after the current response so the newest job cannot be missed until the
    // next 30-second poll.
    accountHistorySyncPending = true;
    return accountHistorySyncInFlight;
  }
  accountHistorySyncInFlight = syncAccountHistoryRequest({ throwOnError });
  try { return await accountHistorySyncInFlight; }
  finally {
    accountHistorySyncInFlight = null;
    if (accountHistorySyncPending) {
      accountHistorySyncPending = false;
      void Promise.resolve().then(() => syncAccountHistory());
    }
  }
}
async function syncAccountHistoryRequest({ throwOnError = false } = {}) {
  if (!els.books) return false;
  try {
    const token = await getAccountAccessToken();
    if (!token) {
      accountRecords = [];
      allRecords = mergeRecords();
      applyFilter(filter, els.filterLabel?.textContent || "All audits");
      if (els.accountMessage) {
        els.accountMessage.textContent = "Sign in on this device to sync your account audit history.";
        els.accountMessage.hidden = false;
      }
      if (els.accountSignInLink) els.accountSignInLink.hidden = false;
      if (throwOnError) throw new Error("Sign in again before loading your account audit history.");
      return false;
    }
    const response = await fetch("/v1/account/audits", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
    });
    if (!response.ok) {
      if (response.status === 401) throw new Error("Your account session expired. Sign in again to sync your reports.");
      throw new Error("Unable to load your account audit history.");
    }
    const payload = await response.json();
    accountRecords = (Array.isArray(payload.audits) ? payload.audits : []).map((audit) => ({
      id: audit.jobId,
      title: String(audit.displayName || audit.filename || "Untitled audit"),
      artist: String(audit.artistName || "Artist not supplied"),
      date: audit.lastActivityAt || audit.submittedAt || new Date().toISOString(),
      submittedAt: audit.submittedAt || null,
      lastActivityAt: audit.lastActivityAt || audit.submittedAt || new Date().toISOString(),
      status: STATUS_KEY[audit.status] ? audit.status : "in-progress",
      kind: "account",
      accountOwned: true,
      sample: audit.sample || { available: false },
      full: audit.full || { available: false },
      sourceType: audit.sourceType || null,
    }));
    allRecords = mergeRecords();
    applyFilter(filter, els.filterLabel?.textContent || "All audits");
    if (els.accountMessage) {
      els.accountMessage.textContent = accountRecords.length
        ? accountRecords.length + " account-owned audit record(s) synced."
        : "Your account is signed in. No account-owned audits are available yet.";
      els.accountMessage.hidden = false;
    }
    if (els.accountSignInLink) els.accountSignInLink.hidden = true;
    return true;
  } catch (error) {
    if (els.accountMessage) {
      els.accountMessage.textContent = error instanceof Error ? error.message : "Unable to sync account history.";
      els.accountMessage.hidden = false;
    }
    if (els.accountSignInLink && error instanceof Error && /session|sign in/i.test(error.message)) els.accountSignInLink.hidden = false;
    if (throwOnError) throw error;
    return false;
  }
}
window.addEventListener("reson8:accountchange", () => {
  void syncAccountHistory();
});
// The account API is the cross-device source of truth. Refresh an open desktop
// library periodically and when the user returns to the tab; localStorage only
// contributes same-browser anonymous/legacy entries and cannot sync devices.
const ACCOUNT_HISTORY_REFRESH_MS = 30_000;
window.setInterval(() => {
  if (document.visibilityState === "visible") void syncAccountHistory();
}, ACCOUNT_HISTORY_REFRESH_MS);
window.addEventListener("focus", () => { void syncAccountHistory(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void syncAccountHistory();
});

document.addEventListener("reson8:audit-submitted", (event) => {
  const d = event.detail || {};
  if (!d.jobId) return;
  allRecords.unshift({
    id: d.jobId,
    title: String(d.displayName || "Untitled audit"),
    artist: "Artist not supplied",
    date: d.submittedAt || new Date().toISOString(),
    status: "processing", kind: "audit", local: true,
  });
  persistAuditHistoryEntry({
    jobId: d.jobId,
    displayName: String(d.displayName || "Untitled audit"),
    status: "queued",
    submittedAt: d.submittedAt || new Date().toISOString(),
  });
  applyFilter("all", "All audits");
  void syncAccountHistory();
});
window.addEventListener("storage", (e) => {
  if (e.key !== STORAGE_KEY) return;
  allRecords = mergeRecords();
  applyFilter(filter, els.filterLabel?.textContent || "All audits");
});

renderCards(); rebuildDots();
void syncAccountHistory();
if (reduceMotion) layoutOrbit();
else orbitFrame = requestAnimationFrame(layoutOrbit);
window.addEventListener("resize", () => { if (reduceMotion) layoutOrbit(); });
