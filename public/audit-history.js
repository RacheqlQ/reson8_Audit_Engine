const STORAGE_KEY = "reson8.audit-history.v1";
const MAX_ENTRIES = 40;
const ORBIT_PAGE_SIZE = 8;
const list = document.querySelector("#libraryBooks");
const empty = document.querySelector("#auditHistoryEmpty");
const filterLabel = document.querySelector("#historyFilterLabel");
const count = document.querySelector("#libraryCount");
const orbitPrevious = document.querySelector("#orbitPrevious");
const orbitNext = document.querySelector("#orbitNext");
const orbitPageLabel = document.querySelector("#orbitPageLabel");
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
let reportObjectUrl = null;

let filter = "all";
let selectedId = null;
let orbitPage = 0;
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

function createAuditNode(entry, index) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "audit-node";
  if (index < 2) button.classList.add("audit-node-recent");
  button.dataset.auditNode = entry.jobId;
  button.setAttribute("aria-expanded", String(selectedId === entry.jobId));
  const statusValue = normalizedStatus(entry.status);
  const submitted = new Date(entry.submittedAt);
  const dateLabel = Number.isNaN(submitted.getTime())
    ? "Date unavailable"
    : submitted.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const title = entry.trackTitle || entry.displayName || "Untitled audit";
  const artist = entry.artistName || "Artist not yet identified";
  button.setAttribute("aria-label", `Open audit ${title} by ${artist}, ${statusLabel(statusValue)}, ${dateLabel}`);
  button.title = title + " · " + artist + " · " + statusLabel(statusValue) + " · " + dateLabel;

  const marker = document.createElement("span");
  marker.className = "audit-node-marker";
  marker.dataset.status = statusValue;
  marker.setAttribute("aria-hidden", "true");

  const copy = document.createElement("span");
  copy.className = "audit-node-copy";
  const heading = document.createElement("strong");
  heading.className = "audit-node-title";
  heading.textContent = title;
  const artistLine = document.createElement("span");
  artistLine.className = "audit-node-artist";
  artistLine.textContent = artist;
  const meta = document.createElement("span");
  meta.className = "audit-node-meta";
  meta.textContent = statusLabel(statusValue) + " · " + dateLabel;
  copy.append(heading, artistLine, meta);
  button.append(marker, copy);
  button.style.setProperty("--node-angle", String(-90 + index * (360 / ORBIT_PAGE_SIZE)) + "deg");
  button.style.setProperty("--node-order", String(index));
  button.addEventListener("click", () => selectAudit(entry.jobId));
  return button;
}

function render() {
  if (!list || !empty) return;
  list.replaceChildren();
  const visible = entries.filter(matchesFilter);
  const pageCount = Math.max(1, Math.ceil(visible.length / ORBIT_PAGE_SIZE));
  orbitPage = Math.min(Math.max(0, orbitPage), pageCount - 1);
  const startIndex = orbitPage * ORBIT_PAGE_SIZE;
  const pageEntries = visible.slice(startIndex, startIndex + ORBIT_PAGE_SIZE);
  if (count) count.textContent = String(entries.length).padStart(2, "0");
  empty.hidden = visible.length > 0;
  if (!entries.length) empty.textContent = "The Reson8 brain is ready. Complete an audit to create its first memory node.";
  else if (!visible.length) empty.textContent = "No audits match this filter.";

  pageEntries.forEach((entry, index) => list.append(createAuditNode(entry, index)));
  if (orbitPageLabel) {
    orbitPageLabel.textContent = visible.length
      ? `MEMORY ORBIT ${String(orbitPage + 1).padStart(2, "0")} / ${String(pageCount).padStart(2, "0")} · ${startIndex + 1}-${Math.min(startIndex + pageEntries.length, visible.length)} OF ${visible.length}`
      : "NO AUDIT NODES";
  }
  if (orbitPrevious) orbitPrevious.disabled = orbitPage >= pageCount - 1 || visible.length === 0;
  if (orbitNext) orbitNext.disabled = orbitPage <= 0 || visible.length === 0;
  if (selectedId && !pageEntries.some((entry) => entry.jobId === selectedId)) closeAudit();
  else if (selectedId) updateSelectedBook();
}

function updateSelectedBook() {
  list?.querySelectorAll("[data-audit-node]").forEach((node) => {
    node.setAttribute("aria-expanded", String(node.dataset.auditNode === selectedId));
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
  addMeta("Track", entry.trackTitle || entry.displayName || "Not identified");
  addMeta("Artist", entry.artistName || "Not identified");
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

function closeAudit() {
  selectedId = null;
  clearReportViewer();
  if (privateKeyInput) privateKeyInput.value = "";
  if (reportMessage) reportMessage.textContent = "";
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
    displayName: String(detailEvent.displayName || current.displayName || "Untitled audit").slice(0, 100),
    trackTitle: String(detailEvent.trackTitle || detailEvent.title || current.trackTitle || "").slice(0, 100),
    artistName: String(detailEvent.artistName || detailEvent.artist || current.artistName || "").slice(0, 100),
    sourceType: ["master", "catalog", "combined"].includes(detailEvent.sourceType) ? detailEvent.sourceType : current.sourceType || "master",
    submittedAt: detailEvent.submittedAt || current.submittedAt || new Date().toISOString(),
    status: nextStatus,
  };
  if (index >= 0) entries.splice(index, 1);
  entries.unshift(next);
  entries = entries.slice(0, MAX_ENTRIES);
  orbitPage = 0;
  saveEntries();
  render();
}

document.addEventListener("reson8:audit-submitted", (event) => upsert(event.detail));
document.addEventListener("reson8:audit-status", (event) => upsert(event.detail, event.detail?.status));

document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-history-filter]");
  if (!button) return;
  filter = button.dataset.historyFilter || "all";
  orbitPage = 0;
  if (filterLabel) filterLabel.textContent = button.textContent.trim();
  render();
});

closeDetail?.addEventListener("click", closeAudit);
orbitPrevious?.addEventListener("click", () => { orbitPage += 1; render(); });
orbitNext?.addEventListener("click", () => { orbitPage = Math.max(0, orbitPage - 1); render(); });
sampleButton?.addEventListener("click", () => loadAuditReport("sample"));
fullButton?.addEventListener("click", () => loadAuditReport("full"));

window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY) return;
  entries = readEntries();
  render();
});

render();
