const STORAGE_KEY = "reson8.audit-history.v1";
const MAX_ENTRIES = 40;
const list = document.querySelector("#libraryBooks");
const historyOverflow = document.querySelector("#historyOverflow");
const MAX_ORBIT_NODES = 8;
const empty = document.querySelector("#auditHistoryEmpty");
const filterLabel = document.querySelector("#historyFilterLabel");
const count = document.querySelector("#libraryCount");
const detail = document.querySelector("#auditDetail");
const detailTitle = document.querySelector("#detailTitle");
const detailMeta = document.querySelector("#detailMeta");
const closeDetail = document.querySelector("#closeAuditDetail");
const storageNote = document.querySelector("#detailAccessNote");
const privateKeyInput = document.querySelector("#auditPrivateKey");
const sampleButton = document.querySelector("#loadSampleReport");
const fullButton = document.querySelector("#loadFullReport");
const reportMessage = document.querySelector("#detailReportMessage");
const reportViewer = document.querySelector("#detailReportViewer");
const marketTelemetryFile = document.querySelector("#marketTelemetryFile");
const marketTelemetryFormat = document.querySelector("#marketTelemetryFormat");
const marketTelemetrySource = document.querySelector("#marketTelemetrySource");
const marketTelemetryContent = document.querySelector("#marketTelemetryContent");
const marketImportButton = document.querySelector("#importMarketObservations");
const marketTelemetryMessage = document.querySelector("#marketTelemetryMessage");
let reportObjectUrl = null;

let filter = "all";
let selectedId = null;
let entries = readEntries();

function readEntries() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((entry) => entry && typeof entry.jobId === "string" && typeof entry.submittedAt === "string").slice(0, MAX_ENTRIES);
  } catch {
    if (storageNote) storageNote.textContent = "Browser storage is unavailable. This collection will only remain visible while this page is open.";
    return [];
  }
}

function saveEntries() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch {
    if (storageNote) storageNote.textContent = "Browser storage is unavailable. This collection will only remain visible while this page is open.";
  }
}

function normalizedStatus(status) {
  return ["queued", "processing", "completed", "failed"].includes(status) ? status : "queued";
}

function statusLabel(status) {
  if (status === "processing") return "In progress";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function sourceLabel(source) {
  return source === "combined" ? "Master + DSP" : source === "catalog" ? "DSP catalog" : "Master recording";
}

function matchesFilter(entry) {
  if (filter === "in-progress") return entry.status === "queued" || entry.status === "processing";
  return filter === "all" || entry.status === filter;
}

function progressForStatus(status) {
  return status === "completed" ? 100 : status === "processing" ? 68 : status === "queued" ? 24 : 100;
}

function createHistoryNode(entry, index) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "history-node";
  button.dataset.bookId = entry.jobId;
  button.dataset.orbitIndex = String(index);
  button.setAttribute("aria-expanded", String(selectedId === entry.jobId));
  button.setAttribute("aria-label", `Open ${entry.displayName || "Untitled audit"} by ${entry.artistName || "artist not supplied"}, ${statusLabel(normalizedStatus(entry.status))}, submitted ${new Date(entry.submittedAt).toLocaleDateString()}`);

  const angle = -Math.PI / 2 + (index * Math.PI * 2 / MAX_ORBIT_NODES);
  const x = 50 + Math.cos(angle) * 37;
  const y = 50 + Math.sin(angle) * 39;
  button.style.setProperty("--node-x", x.toFixed(2) + "%");
  button.style.setProperty("--node-y", y.toFixed(2) + "%");
  button.style.setProperty("--node-progress", progressForStatus(entry.status) + "%");

  const title = document.createElement("span");
  title.className = "history-node-title";
  title.textContent = entry.displayName || "Untitled audit";
  const artist = document.createElement("span");
  artist.className = "history-node-artist";
  artist.textContent = entry.artistName || "Artist not supplied";
  const meta = document.createElement("span");
  meta.className = "history-node-meta";
  meta.textContent = new Date(entry.submittedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const status = document.createElement("span");
  status.className = "history-node-status";
  status.dataset.status = normalizedStatus(entry.status);
  status.textContent = statusLabel(status.dataset.status);
  const progress = document.createElement("span");
  progress.className = "history-node-progress";
  progress.setAttribute("aria-hidden", "true");
  const progressFill = document.createElement("span");
  progressFill.className = "history-node-progress-fill";
  progress.append(progressFill);
  button.append(title, artist, meta, status, progress);
  button.addEventListener("click", () => selectAudit(entry.jobId));
  return button;
}

function createHistoryListItem(entry) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "history-node-list-item";
  button.dataset.bookId = entry.jobId;
  button.setAttribute("aria-expanded", String(selectedId === entry.jobId));
  const title = document.createElement("strong");
  title.textContent = entry.displayName || "Untitled audit";
  const artist = document.createElement("span");
  artist.textContent = entry.artistName || "Artist not supplied";
  const date = document.createElement("time");
  date.dateTime = entry.submittedAt;
  date.textContent = new Date(entry.submittedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const status = document.createElement("span");
  status.className = "history-node-status";
  status.dataset.status = normalizedStatus(entry.status);
  status.textContent = statusLabel(status.dataset.status);
  const progress = document.createElement("span");
  progress.className = "history-node-list-progress";
  progress.style.setProperty("--node-progress", progressForStatus(entry.status) + "%");
  const progressFill = document.createElement("span");
  progressFill.className = "history-node-progress-fill";
  progress.append(progressFill);
  button.append(title, artist, date, status, progress);
  button.addEventListener("click", () => selectAudit(entry.jobId));
  return button;
}

function render() {
  if (!list || !empty) return;
  list.replaceChildren();
  historyOverflow?.replaceChildren();
  const visible = entries.filter(matchesFilter);
  if (count) count.textContent = String(entries.length).padStart(2, "0");
  empty.hidden = visible.length > 0;
  if (!entries.length) empty.textContent = "Your history is waiting for its first audit. Complete an audit and it will appear here.";
  else if (!visible.length) empty.textContent = "No audits match this filter.";

  visible.slice(0, MAX_ORBIT_NODES).forEach((entry, index) => list.append(createHistoryNode(entry, index)));
  visible.slice(MAX_ORBIT_NODES).forEach((entry) => historyOverflow?.append(createHistoryListItem(entry)));
  if (historyOverflow) historyOverflow.hidden = visible.length <= MAX_ORBIT_NODES;
  if (selectedId && !visible.some((entry) => entry.jobId === selectedId)) closeAudit();
  else if (selectedId) updateSelectedBook();
}

function updateSelectedBook() {
  document.querySelectorAll("[data-book-id]").forEach((book) => {
    book.setAttribute("aria-expanded", String(book.dataset.bookId === selectedId));
  });
}

function addMeta(label, value) {
  const wrapper = document.createElement("div");
  wrapper.className = "detail-meta-item";
  const heading = document.createElement("span");
  heading.textContent = label;
  const content = document.createElement("strong");
  content.textContent = value;
  wrapper.append(heading, content);
  detailMeta.append(wrapper);
}

function selectAudit(jobId) {
  const entry = entries.find((item) => item.jobId === jobId);
  if (!entry || !detail || !detailMeta) return;
  selectedId = jobId;
  detailTitle.textContent = entry.displayName || "Untitled audit";
  detailMeta.replaceChildren();
  addMeta("Submitted", new Date(entry.submittedAt).toLocaleString());
  addMeta("Source", sourceLabel(entry.sourceType));
  addMeta("Status", statusLabel(normalizedStatus(entry.status)));
  addMeta("Audit reference", entry.jobId);
  clearReportViewer();
  if (privateKeyInput) privateKeyInput.value = "";
  if (reportMessage) reportMessage.textContent = "";
  detail.hidden = false;
  detail.classList.remove("is-open");
  requestAnimationFrame(() => detail.classList.add("is-open"));
  updateSelectedBook();
  detail.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
}

function clearReportViewer() {
  if (reportObjectUrl) URL.revokeObjectURL(reportObjectUrl);
  reportObjectUrl = null;
  if (reportViewer) {
    reportViewer.replaceChildren();
    reportViewer.hidden = true;
  }
}

async function loadAuditReport(tier) {
  const entry = entries.find((item) => item.jobId === selectedId);
  const token = privateKeyInput?.value.trim().replace(/\s+/g, "").toLowerCase();
  if (!entry) return;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) {
    if (reportMessage) reportMessage.textContent = "Enter the 64-character private key issued for this audit.";
    return;
  }
  if (reportMessage) reportMessage.textContent = "Retrieving " + tier + " report…";
  if (sampleButton) sampleButton.disabled = true;
  if (fullButton) fullButton.disabled = true;
  try {
    const response = await fetch("/v1/audits/" + encodeURIComponent(entry.jobId) + "/reports/" + tier, {
      cache: "no-store",
      headers: { "x-reson8-report-token": token }
    });
    if (!response.ok) {
      let message = "This key could not open the " + tier + " report for this audit.";
      try {
        const payload = await response.json();
        if (typeof payload.message === "string") message = payload.message;
      } catch {}
      throw new Error(message);
    }
    const blob = await response.blob();
    if (blob.type && !blob.type.includes("pdf")) throw new Error("The report response was not a PDF.");
    clearReportViewer();
    reportObjectUrl = URL.createObjectURL(blob);
    const frame = document.createElement("iframe");
    frame.className = "audit-report-frame";
    frame.title = (tier === "sample" ? "Sample" : "Full") + " audit report";
    frame.src = reportObjectUrl;
    reportViewer.append(frame);
    reportViewer.hidden = false;
    if (reportMessage) reportMessage.textContent = tier.charAt(0).toUpperCase() + tier.slice(1) + " report loaded. The private key was used only for this request.";
  } catch (error) {
    if (reportMessage) reportMessage.textContent = error instanceof Error ? error.message : "Report retrieval failed.";
  } finally {
    if (sampleButton) sampleButton.disabled = false;
    if (fullButton) fullButton.disabled = false;
  }
}

async function importMarketObservations() {
  const entry = entries.find((item) => item.jobId === selectedId);
  const token = privateKeyInput?.value.trim().replace(/\\s+/g, "").toLowerCase();
  const format = marketTelemetryFormat?.value;
  const sourceLabel = marketTelemetrySource?.value.trim();
  const content = marketTelemetryContent?.value ?? "";
  if (!entry) return;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) {
    if (marketTelemetryMessage) marketTelemetryMessage.textContent = "Enter the private audit key above before importing market data.";
    return;
  }
  if (format !== "csv" && format !== "json") {
    if (marketTelemetryMessage) marketTelemetryMessage.textContent = "Choose CSV or JSON format.";
    return;
  }
  if (!sourceLabel) {
    if (marketTelemetryMessage) marketTelemetryMessage.textContent = "Add the name of the source that supplied these observations.";
    return;
  }
  if (!content.trim()) {
    if (marketTelemetryMessage) marketTelemetryMessage.textContent = "Choose a file or paste CSV/JSON observation data.";
    return;
  }
  if (new TextEncoder().encode(content).length > 1_000_000) {
    if (marketTelemetryMessage) marketTelemetryMessage.textContent = "This import exceeds the 1 MB limit.";
    return;
  }
  if (marketImportButton) marketImportButton.disabled = true;
  if (marketTelemetryMessage) marketTelemetryMessage.textContent = "Validating observations and regenerating both report tiers…";
  try {
    const response = await fetch("/v1/audits/" + encodeURIComponent(entry.jobId) + "/market-observations", {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "x-reson8-report-token": token,
      },
      body: JSON.stringify({ format, sourceLabel, content }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || "Market observations could not be imported.");
    if (marketTelemetryMessage) {
      marketTelemetryMessage.textContent = payload.observationCount + " validated observations are now included. Sample v" +
        payload.sampleVersion + " and Full v" + payload.fullVersion + " reports have been regenerated.";
    }
    await loadAuditReport("sample");
  } catch (error) {
    if (marketTelemetryMessage) marketTelemetryMessage.textContent =
      error instanceof Error ? error.message : "Market observation import failed.";
  } finally {
    if (marketImportButton) marketImportButton.disabled = false;
  }
}

function closeAudit() {
  selectedId = null;
  clearReportViewer();
  if (privateKeyInput) privateKeyInput.value = "";
  if (reportMessage) reportMessage.textContent = "";
  if (marketTelemetryMessage) marketTelemetryMessage.textContent = "";
  if (detail) detail.hidden = true;
  updateSelectedBook();
}

function upsert(detailEvent, statusOverride) {
  if (!detailEvent || typeof detailEvent.jobId !== "string" || !detailEvent.jobId) return;
  const index = entries.findIndex((entry) => entry.jobId === detailEvent.jobId);
  const current = index >= 0 ? entries[index] : {};
  const nextStatus = normalizedStatus(statusOverride || detailEvent.status || current.status);
  const next = {
    jobId: detailEvent.jobId,
    displayName: String(detailEvent.displayName || detailEvent.trackTitle || current.displayName || "Untitled audit").slice(0, 100),
    artistName: String(detailEvent.artistName || detailEvent.artist || current.artistName || "").slice(0, 100),
    sourceType: ["master", "catalog", "combined"].includes(detailEvent.sourceType) ? detailEvent.sourceType : current.sourceType || "master",
    submittedAt: detailEvent.submittedAt || current.submittedAt || new Date().toISOString(),
    status: nextStatus,
  };
  if (index >= 0) entries.splice(index, 1);
  entries.unshift(next);
  entries = entries.slice(0, MAX_ENTRIES);
  saveEntries();
  render();
}

document.addEventListener("reson8:audit-submitted", (event) => upsert(event.detail));
document.addEventListener("reson8:audit-status", (event) => upsert(event.detail, event.detail?.status));

document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-history-filter]");
  if (!button) return;
  filter = button.dataset.historyFilter || "all";
  if (filterLabel) filterLabel.textContent = button.textContent.trim();
  render();
});

closeDetail?.addEventListener("click", closeAudit);
sampleButton?.addEventListener("click", () => loadAuditReport("sample"));
fullButton?.addEventListener("click", () => loadAuditReport("full"));
marketImportButton?.addEventListener("click", importMarketObservations);
marketTelemetryFile?.addEventListener("change", async () => {
  const file = marketTelemetryFile.files?.[0];
  if (!file) return;
  if (file.size > 1_000_000) {
    if (marketTelemetryMessage) marketTelemetryMessage.textContent = "Choose a file no larger than 1 MB.";
    marketTelemetryFile.value = "";
    return;
  }
  try {
    const content = await file.text();
    if (marketTelemetryContent) marketTelemetryContent.value = content;
    if (marketTelemetryFormat) marketTelemetryFormat.value = /\\.json$/i.test(file.name) ? "json" : "csv";
    if (marketTelemetrySource && !marketTelemetrySource.value.trim()) marketTelemetrySource.value = file.name.slice(0, 160);
    if (marketTelemetryMessage) marketTelemetryMessage.textContent = "File loaded locally. Nothing is sent until you select Validate and update reports.";
  } catch {
    if (marketTelemetryMessage) marketTelemetryMessage.textContent = "Unable to read the selected file.";
  }
});

window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY) return;
  entries = readEntries();
  render();
});

render();
