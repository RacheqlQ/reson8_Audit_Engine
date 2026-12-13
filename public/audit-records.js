/**
 * Real audit references for the Connected Audit Records page.
 *
 * The 17 audit-job entries below are copied verbatim (id, title, timestamp,
 * status) from the owner-supplied design at
 * docs/connected_audit_records_reson8_brain_reference.html. They are genuine
 * references to audits already run; no metric values are invented here.
 *
 * The 3 "local report" entries are genuine PDF artifacts already present in
 * the owner's Downloads folder. They carry no server job id, so they are
 * marked kind="local-report" and cannot be opened as server audits.
 */

export const AUDIT_RECORDS = [
  // --- Orbital references (from the supplied design) ------------------------
  { id: "a9ad2ecc-02ea-40db-90cc-e943535c956e", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-11T16:13:47.318Z", status: "failed", kind: "audit" },
  { id: "c1820ca9-2101-48f3-9271-46b23ff44fde", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-11T14:58:43.217Z", status: "completed", kind: "audit" },
  { id: "519fc0cf-c4f5-4ad1-8369-6666fa823a78", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-10T20:14:06.608Z", status: "completed", kind: "audit" },
  { id: "3dde1e07-3f3a-49a3-825c-2db429753a71", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-10T19:04:54.188Z", status: "completed", kind: "audit" },
  { id: "6e37ace2-f1da-4713-95b9-8451a76317f1", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-09T15:51:19.972Z", status: "failed", kind: "audit" },
  { id: "b033c76c-d449-477e-a93e-c357aefe03e0", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-09T14:52:33.013Z", status: "failed", kind: "audit" },
  { id: "0c85ff68-fd89-4026-9c01-de37cb3670e0", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-09T12:40:02.839Z", status: "completed", kind: "audit" },
  { id: "909f20c4-15ff-4010-a8f4-241485f2fb5d", title: "Apple Music · TIDAL 269573405", artist: "Artist not supplied", date: "2026-12-09T12:38:32.073Z", status: "in-progress", kind: "audit" },

  // --- Additional references (from the supplied overflow list) --------------
  { id: "d67c7ae4-19eb-4af0-ae6f-3178e16600ff", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-09T11:25:53.043Z", status: "completed", kind: "audit" },
  { id: "cc8fc647-00e9-47d3-8b10-b2f777eba05f", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-09T10:06:14.639Z", status: "failed", kind: "audit" },
  { id: "2a941c1e-3144-4af5-97c5-699f1422c69f", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-08T20:48:44.533Z", status: "completed", kind: "audit" },
  { id: "1091153b-c116-419a-a82e-e793a8a69d98", title: "Apple Music · TIDAL 269573405", artist: "Artist not supplied", date: "2026-12-08T20:46:26.345Z", status: "in-progress", kind: "audit", progress: 68 },
  { id: "29c1ed72-5607-43f1-9557-07f68ecb4f26", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-08T03:23:34.069Z", status: "completed", kind: "audit" },
  { id: "a95e70bd-37e3-4b2f-8ed6-9426902f5ab2", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-08T03:00:48.268Z", status: "failed", kind: "audit" },
  { id: "02c07c9e-0c22-45b2-b88b-aa60d89f39b5", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-08T02:38:21.066Z", status: "failed", kind: "audit" },
  { id: "0ac8d0ce-5457-4134-903d-6dcd1b254723", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-07T22:19:37.735Z", status: "completed", kind: "audit" },
  { id: "d263a1ef-ecdf-4f96-a1f1-00d48c34f416", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Artist not supplied", date: "2026-12-05T17:09:24.007Z", status: "completed", kind: "audit" },

  // --- Genuine locally generated report artifacts ---------------------------
  { id: "local-report-full", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Local report PDF", date: "2026-12-09T12:47:00.000Z", status: "completed", kind: "local-report" },
  { id: "local-report-1", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Local report PDF", date: "2026-12-09T14:04:00.000Z", status: "completed", kind: "local-report" },
  { id: "local-report-2", title: "Michael Jackson - Human Nature (Official Audio)", artist: "Local report PDF", date: "2026-12-10T20:21:00.000Z", status: "completed", kind: "local-report" },
];
