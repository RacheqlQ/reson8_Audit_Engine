import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

type CsvRow = Record<string, string>;

const taxonomyDir = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../fixtures/genre-library/taxonomy",
);

function parseCsv(source: string): { headers: string[]; rows: CsvRow[] } {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];

    if (character === '"') {
      if (quoted && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      record.push(cell);
      cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      record.push(cell);
      if (record.some((value) => value.length > 0)) records.push(record);
      record = [];
      cell = "";
    } else {
      cell += character;
    }
  }

  if (quoted) throw new Error("Unterminated quoted CSV field");
  if (cell.length > 0 || record.length > 0) {
    record.push(cell);
    records.push(record);
  }

  const [headers, ...data] = records;
  if (!headers?.length) throw new Error("CSV is missing a header row");

  return {
    headers,
    rows: data.map((values, rowIndex) => {
      if (values.length !== headers.length) {
        throw new Error(
          `CSV row ${rowIndex + 2} has ${values.length} fields; expected ${headers.length}`,
        );
      }
      return Object.fromEntries(headers.map((header, index) => [header, values[index]]));
    }),
  };
}

function readTable(fileName: string) {
  return parseCsv(readFileSync(resolve(taxonomyDir, fileName), "utf8"));
}

function splitIds(value: string | undefined): string[] {
  return (value ?? "").split(";").map((item) => item.trim()).filter(Boolean);
}

function uniqueIds(rows: CsvRow[], field: string, label: string): Set<string> {
  const ids = rows.map((row) => row[field]);
  expect(ids.every((id) => Boolean(id) && id.trim() === id), `${label} IDs must be non-empty and trimmed`).toBe(true);
  expect(new Set(ids).size, `${label} IDs must be unique`).toBe(ids.length);
  return new Set(ids);
}

describe("global genre taxonomy data", () => {
  const csvFiles = readdirSync(taxonomyDir).filter((fileName) => fileName.endsWith(".csv"));

  it("keeps every taxonomy CSV structurally consistent, including empty proposal queues", () => {
    expect(csvFiles.length).toBeGreaterThanOrEqual(8);
    for (const fileName of csvFiles) {
      const { headers, rows } = readTable(fileName);
      expect(headers.length, fileName).toBeGreaterThan(0);
      expect(new Set(headers).size, fileName).toBe(headers.length);
      expect(rows.length, fileName).toBeGreaterThanOrEqual(0);
    }
  });

  it("uses unique canonical IDs and valid typed relationship references", () => {
    const genres = readTable("global-genres.csv").rows;
    const relationships = readTable("genre-relationships.csv").rows;
    const genreIds = uniqueIds(genres, "genre_id", "Genre");
    const validTypes = new Set([
      "genre", "subgenre", "regional_style", "traditional_practice", "historical_movement",
      "hybrid_style", "rhythmic_form", "dance_form", "vocal_practice", "modal_system",
      "performance_form", "performance_context", "production_style", "instrumentation", "mood", "function",
    ]);

    for (const genre of genres) {
      expect(validTypes.has(genre.concept_type), genre.genre_id).toBe(true);
      if (genre.parent_genre_id) expect(genreIds.has(genre.parent_genre_id), genre.genre_id).toBe(true);
    }

    const sourceIds = new Set(readTable("taxonomy-sources.csv").rows.map((row) => row.source_id));
    for (const relationship of relationships) {
      expect(genreIds.has(relationship.subject_genre_id), relationship.subject_genre_id).toBe(true);
      expect(genreIds.has(relationship.object_genre_id), relationship.object_genre_id).toBe(true);
      expect(relationship.relationship_type.trim().length).toBeGreaterThan(0);
      for (const sourceId of splitIds(relationship.evidence_source_ids)) {
        expect(sourceIds.has(sourceId), relationship.subject_genre_id).toBe(true);
      }
    }
  });

  it("keeps aliases, language metadata, regional traditions and sources referentially valid", () => {
    const aliases = readTable("genre-aliases.csv").rows;
    const languages = readTable("language-names.csv").rows;
    const traditions = readTable("regional-traditions.csv").rows;
    const sources = readTable("taxonomy-sources.csv").rows;
    const genres = readTable("global-genres.csv").rows;
    const genreIds = new Set(genres.map((row) => row.genre_id));
    const languageCodes = uniqueIds(languages, "language_code", "Language");
    const sourceIds = uniqueIds(sources, "source_id", "Source");

    uniqueIds(aliases, "alias_id", "Alias");
    uniqueIds(traditions, "tradition_id", "Tradition");

    for (const alias of aliases) {
      expect(genreIds.has(alias.genre_id), alias.alias_id).toBe(true);
      expect(languageCodes.has(alias.language_code), alias.alias_id).toBe(true);
      for (const sourceId of splitIds(alias.source_ids)) {
        expect(sourceIds.has(sourceId), alias.alias_id).toBe(true);
      }
    }

    for (const tradition of traditions) {
      for (const genreId of splitIds(tradition.related_genre_ids)) {
        expect(genreIds.has(genreId), tradition.tradition_id).toBe(true);
      }
      for (const sourceId of splitIds(tradition.source_ids)) {
        expect(sourceIds.has(sourceId), tradition.tradition_id).toBe(true);
      }
    }

    for (const genre of genres) {
      for (const sourceId of splitIds(genre.source_ids)) {
        expect(sourceIds.has(sourceId), genre.genre_id).toBe(true);
      }
    }
  });
});
