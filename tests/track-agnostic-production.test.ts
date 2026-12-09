import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

async function sourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async entry => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.isFile() && /\\.tsx?$/.test(entry.name) ? [path] : [];
  }));
  return nested.flat();
}

describe("track-agnostic production analysis", () => {
  it("keeps artist, song and recording identifiers out of production logic", async () => {
    const files = await sourceFiles("src");
    const matches: string[] = [];
    for (const file of files) {
      const source = await readFile(file, "utf8");
      if (/Human Nature|Michael Jackson|USSM19902992/i.test(source)) matches.push(file);
    }
    expect(matches).toEqual([]);
  });
});
