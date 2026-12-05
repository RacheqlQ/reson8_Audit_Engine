import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const policyPages = [
  "privacy.html",
  "terms.html",
  "security.html",
  "data-retention.html",
  "cookies.html",
  "acceptable-use.html"
];

function visiblePageText(file: string): string {
  return readFileSync(resolve(process.cwd(), "public", file), "utf8")
    .replace(/<script[\\s\\S]*?<\\/script>/gi, " ")
    .replace(/<style[\\s\\S]*?<\\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:amp|nbsp|quot|#39);/g, " ")
    .replace(/\\s+/g, " ");
}

describe("public policy content", () => {
  it("does not expose dependencies, database details, credentials, or internal access material", () => {
    const text = policyPages.map(visiblePageText).join(" ");
    const forbidden = /\\b(?:database|row.level security|storage bucket|supabase|groq|gemini|ffmpeg|audiobox|fastify|postgres(?:ql)?|redis|vitest|typescript|npm|node\\.js|api[_ -]?keys?|access[_ -]?tokens?|refresh[_ -]?tokens?|passwords?|client[_ -]?secrets?|private[_ -]?keys?|connection strings?|authorization headers?|environment variables?|internal endpoints?|reson8\\.audit-history\\.v1)\\b/i;
    expect(text).not.toMatch(forbidden);
    expect(text).not.toMatch(/\\bBearer\\s+[A-Za-z0-9._~+/-]{12,}/i);
    expect(text).not.toMatch(/(?:postgres(?:ql)?:\\/\\/|redis:\\/\\/|mongodb(?:\\+srv)?:\\/\\/)/i);
  });
});
