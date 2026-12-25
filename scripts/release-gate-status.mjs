export function formatReleaseGateBlockers(blockers) {
  const normalized = blockers.map((item) => String(item).trim()).filter(Boolean);
  if (normalized.length === 0) return null;
  return [
    "RELEASE GATES BLOCKED:",
    ...normalized.map((item) => `- ${item}`),
    "This CI run is not release-ready. Resolve every blocker and rerun Cloudflare CI.",
  ].join("\n");
}

const message = formatReleaseGateBlockers(process.argv.slice(2));
if (message) {
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("All required release gates completed.\n");
}
