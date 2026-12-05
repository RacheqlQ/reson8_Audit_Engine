const STORAGE_KEY = "reson8.audit-history.v1";
const MAX_ENTRIES = 40;
const list = document.querySelector("#auditHistoryList");
const empty = document.querySelector("#auditHistoryEmpty");
const filterLabel = document.querySelector("#historyFilterLabel");
const storageNote = document.querySelector("#historyStorageNote");

let filter = "all";
let entries = readEntries();

function readEntries() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((entry) => entry && typeof entry.jobId === "string" && typeof entry.submittedAt === "string").slice(0, MAX_ENTRIES);
  } catch {
    if (storageNote) storageNote.textContent = "Browser storage is unavailable, so this log lasts only until this page closes. Private report keys are never stored.";
    return [];
  }
}

function saveEntries() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch {
    if (storageNote) storageNote.textContent = "Browser storage is unavailable, so this log lasts only until this page closes. Private report keys are never stored.";
  }
}

function normalizedStatus(status) {
  return ["queued", "processing", "completed", "failed"].includes(status) ? status : "queued";
}

function statusLabel(status) {
  if (status === "processing") return "In progress";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function matchesFilter(entry) {
  if (filter === "in-progress") return entry.status === "queued" || entry.status === "processing";
  return filter === "all" || entry.status === filter;
}

function render() {
  if (!list || !empty) return;
  list.replaceChildren();
  const visibleEntries = entries.filter(matchesFilter);
  empty.hidden = visibleEntries.length > 0;
  if (!entries.length) empty.textContent = "Submitted audits will appear here.";
  else if (!visibleEntries.length) empty.textContent = "No audits match this filter.";

  for (const entry of visibleEntries) {
    const item = document.createElement("li");
    item.className = "audit-history-item";

    const details = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = entry.displayName || "Untitled audit";

    const meta = document.createElement("div");
    meta.className = "audit-history-meta";
    const source = document.createElement("span");
    source.textContent = entry.sourceType === "combined" ? "Master + DSP" : entry.sourceType === "catalog" ? "DSP catalog" : "Master recording";
    const submitted = document.createElement("time");
    submitted.dateTime = entry.submittedAt;
    const date = new Date(entry.submittedAt);
    submitted.textContent = Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
    const job = document.createElement("code");
    job.textContent = entry.jobId;
    job.title = "Audit job ID";
    meta.append(source, submitted, job);
    details.append(title, meta);

    const status = document.createElement("span");
    status.className = "audit-history-status";
    status.dataset.status = normalizedStatus(entry.status);
    status.textContent = statusLabel(status.dataset.status);
    item.append(details, status);
    list.appendChild(item);
  }
}

function upsert(detail, statusOverride) {
  if (!detail || typeof detail.jobId !== "string" || !detail.jobId) return;
  const index = entries.findIndex((entry) => entry.jobId === detail.jobId);
  const current = index >= 0 ? entries[index] : {};
  const nextStatus = normalizedStatus(statusOverride || detail.status || current.status);
  if (index >= 0 && current.status === nextStatus && !detail.displayName && !detail.sourceType) return;
  const next = {
    jobId: detail.jobId,
    displayName: String(detail.displayName || current.displayName || "Untitled audit").slice(0, 100),
    sourceType: ["master", "catalog", "combined"].includes(detail.sourceType) ? detail.sourceType : current.sourceType || "master",
    submittedAt: detail.submittedAt || current.submittedAt || new Date().toISOString(),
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

window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY) return;
  entries = readEntries();
  render();
});

render();
