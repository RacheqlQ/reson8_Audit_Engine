import { accountFetch, getAccountAccessToken } from "./account-auth.js?v=20261213-auth-2";

/**
 * Connected Audit Records — data-driven orbital history.
 * Visual scene (cosmic canvas + 3D core) lives in /brain-scene.js.
 */
const AUDIT_RECORDS = [];

const STORAGE_KEY = "reson8.audit-history.v1";
const ORBIT_COUNT = 10;
const OVERFLOW_COUNT = 10;

const els = {
  books: document.getElementById("libraryBooks"),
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
  reportActions: document.getElementById("auditReportActions"),
  reportMessage: document.getElementById("auditReportMessage"),
  reportAccessHint: document.getElementById("auditReportAccessHint"),
  sampleButton: document.getElementById("openSampleReport"),
  fullButton: document.getElementById("openFullReport"),
  accountStatus: document.getElementById("historyAccountStatus"),
  metricLufs: document.getElementById("metricLufs"),
  metricPeak: document.getElementById("metricPeak"),
  metricTempo: document.getElementById("metricTempo"),
  metricParity: document.getElementById("metricParity"),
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
  all.sort((a, b) => new Date(b.date) - new Date(a.date));
  return all;
}

let accountRecords = [];
let activeRecordId = null;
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
  const overflow = visible.slice(ORBIT_COUNT, ORBIT_COUNT + OVERFLOW_COUNT);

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
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function findRecord(id) { return allRecords.find((r) => r.id === id); }

function openReport(record) {
  if (!record || !els.overlay) return;
  const key = STATUS_KEY[record.status] || "processing";
  activeRecordId = record.id;
  els.reportId.textContent = `RECORD · ${record.id.slice(0, 8).toUpperCase()}`;
  els.reportTitle.textContent = record.title;
  els.reportSub.textContent = `Audited ${dateLabel(record.date)} · ${record.artist}`;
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
  if (els.reportActions) {
    const isAccountRecord = record.kind === "account-audit";
    const sampleAvailable = Boolean(record.sample?.available);
    const fullAvailable = Boolean(record.full?.available);
    els.reportActions.hidden = !isAccountRecord || (!sampleAvailable && !fullAvailable);
    if (els.sampleButton) els.sampleButton.hidden = !sampleAvailable;
    if (els.fullButton) els.fullButton.hidden = !fullAvailable;
  }
  if (els.reportMessage) els.reportMessage.textContent = "";
  if (els.reportAccessHint) {
    const localOnly = record.kind !== "account-audit";
    els.reportAccessHint.hidden = !localOnly;
    els.reportAccessHint.innerHTML = localOnly
      ? 'This record is stored only in this browser. <a href="/?returnTo=%2Faudit-history#accountAccess">Sign in and add the audit reference with its private key</a> to attach it to your account and open its PDFs.'
      : "";
  }
  els.overlay.classList.add("is-open");
}

async function openAccountPdf(tier, button) {
  const record = findRecord(activeRecordId);
  if (!record || record.kind !== "account-audit") return;
  const popup = window.open("about:blank", "_blank");
  if (!popup) {
    if (els.reportMessage) els.reportMessage.textContent = "Allow pop-ups for Reson8 to open the private PDF.";
    return;
  }
  if (button) button.disabled = true;
  if (els.reportMessage) els.reportMessage.textContent = "Retrieving your private report…";
  try {
    const reportPath = tier === "sample" ? "/reports/sample" : "/reports/full";
    const response = await accountFetch("/v1/account/audits/" + encodeURIComponent(record.id) + reportPath);
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      if (response.status === 402) throw new Error("Full-report access requires verified payment.");
      if (response.status === 401) throw new Error("Your account session has expired. Sign in again from the intake page.");
      throw new Error(payload.message || "The report is not available for this audit yet.");
    }
    const blob = await response.blob();
    if (!blob.size || (blob.type && !blob.type.includes("pdf"))) throw new Error("The report response was not a valid PDF.");
    const objectUrl = URL.createObjectURL(blob);
    popup.location.replace(objectUrl);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 120000);
    if (els.reportMessage) els.reportMessage.textContent = tier === "sample" ? "Sample report opened in a new tab." : "Full report opened in a new tab.";
  } catch (error) {
    popup.close();
    if (els.reportMessage) els.reportMessage.textContent = error instanceof Error ? error.message : "Unable to open this report.";
  } finally {
    if (button) button.disabled = false;
  }
}

function closeReport() {
  els.overlay?.classList.remove("is-open");
  activeRecordId = null;
}

async function refreshAccountRecords() {
  if (!els.accountStatus) return;
  try {
    const token = await getAccountAccessToken();
    if (!token) {
      els.accountStatus.hidden = false;
      els.accountStatus.innerHTML = 'Your audit library is currently showing this browser only. <a href="/?returnTo=%2Faudit-history#accountAccess">Sign in or create an account</a> to load saved reports across devices.';
      return;
    }
    const response = await accountFetch("/v1/account/audits");
    if (!response.ok) throw new Error("Unable to load account audit history.");
    const payload = await response.json();
    accountRecords = (Array.isArray(payload.audits) ? payload.audits : []).map((audit) => ({
      id: audit.jobId,
      title: audit.displayName || audit.filename || "Untitled audit",
      artist: audit.artistName || "Artist not supplied",
      date: audit.submittedAt,
      status: audit.status,
      kind: "account-audit",
      sample: audit.sample || { available: false },
      full: audit.full || { available: false },
    })).filter((record) => typeof record.id === "string" && record.id.length > 0);
    allRecords = mergeRecords();
    visibleRecords = allRecords.filter(matchesFilter);
    activeIndex = 0; targetAngle = 0; currentAngle = 0;
    renderCards();
    rebuildDots();
    els.accountStatus.hidden = false;
    els.accountStatus.textContent = "Showing " + accountRecords.length + " audit record" + (accountRecords.length === 1 ? "" : "s") + " linked to your account.";
  } catch (error) {
    els.accountStatus.hidden = false;
    els.accountStatus.textContent = error instanceof Error ? error.message : "Account audit history could not be loaded.";
  }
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
    const compactViewport = window.matchMedia?.("(max-width: 560px)")?.matches ?? false;
    currentAngle = reduceMotion ? targetAngle : currentAngle + (targetAngle - currentAngle) * 0.14;
    const step = (Math.PI * 2) / count;
    const stageWidth = els.stage?.clientWidth || 1048;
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
      const isActive = i === activeIndex && depth > 0.75;
      book.classList.toggle("is-active", isActive);
      if (compactViewport) {
        book.style.pointerEvents = isActive ? "auto" : "none";
        book.tabIndex = isActive ? 0 : -1;
        book.setAttribute("aria-hidden", String(!isActive));
      } else {
        book.style.pointerEvents = "";
        book.tabIndex = 0;
        book.removeAttribute("aria-hidden");
      }
    });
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

els.prev?.addEventListener("click", () => rotateToIndex(activeIndex - 1));
els.next?.addEventListener("click", () => rotateToIndex(activeIndex + 1));
els.stage?.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") { e.preventDefault(); rotateToIndex(activeIndex - 1); }
  else if (e.key === "ArrowRight") { e.preventDefault(); rotateToIndex(activeIndex + 1); }
});

els.reportClose?.addEventListener("click", closeReport);
els.sampleButton?.addEventListener("click", () => openAccountPdf("sample", els.sampleButton));
els.fullButton?.addEventListener("click", () => openAccountPdf("full", els.fullButton));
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
});
window.addEventListener("storage", (e) => {
  if (e.key !== STORAGE_KEY) return;
  allRecords = mergeRecords();
  applyFilter(filter, els.filterLabel?.textContent || "All audits");
});

renderCards(); rebuildDots();
void refreshAccountRecords();
if (reduceMotion) layoutOrbit();
else orbitFrame = requestAnimationFrame(layoutOrbit);
