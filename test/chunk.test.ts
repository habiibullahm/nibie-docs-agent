import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { chunkPage, chunkSection, sectionsFromHeadings } from "../src/ingest/chunk.js";
import { stripChrome } from "../src/ingest/html.js";

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

function loadFixture(name: string): string {
  return readFileSync(join(fixturesDir, name), "utf8");
}

describe("heading-based chunking", () => {
  it("splits fixture docs into h1/h2/h3 sections", () => {
    const $ = stripChrome(loadFixture("docs-snippet.html"));
    const sections = sectionsFromHeadings($);
    expect(sections.map((s) => s.heading)).toEqual([
      "API reference",
      "Embeddings",
      "Chat",
    ]);
    expect(sections[0]?.content).toContain("Authorization Bearer");
    expect(sections[1]?.content).toContain("text-embedding-3-small");
  });

  it("keeps paragraph text when the heading is wrapped in a div", () => {
    const $ = stripChrome(loadFixture("wrapped-heading.html"));
    const sections = sectionsFromHeadings($);
    expect(sections).toHaveLength(1);
    expect(sections[0]?.heading).toBe("Billing questions");
    expect(sections[0]?.content).toContain("outside the heading wrapper");
    expect(sections[0]?.content).toContain("Rp10.000");
  });

  it("skips empty chrome-only pages", () => {
    const $ = stripChrome(loadFixture("empty-chrome.html"));
    expect(sectionsFromHeadings($)).toHaveLength(0);
    expect(chunkPage($)).toHaveLength(0);
  });
});

describe("overlap", () => {
  it("splits long sections with overlap between consecutive chunks", () => {
    const $ = stripChrome(loadFixture("long-section.html"));
    const chunks = chunkPage($);
    expect(chunks.length).toBeGreaterThan(1);
    const first = chunks[0]?.content.split(/\s+/) ?? [];
    const second = chunks[1]?.content.split(/\s+/) ?? [];
    const tail = first.slice(-5).join(" ");
    expect(second.join(" ")).toContain(tail.split(" ")[0] ?? "");
  });

  it("honours max token window in chunkSection", () => {
    const words = Array.from({ length: 1200 }, (_, i) => `w${i}`).join(" ");
    const chunks = chunkSection("Test", words, {
      minTokens: 10,
      maxTokens: 50,
      overlapTokens: 5,
    });
    expect(chunks.length).toBeGreaterThan(5);
    for (const c of chunks) {
      expect(c.tokenCount).toBeLessThanOrEqual(55);
    }
  });
});

describe("pricing fixture", () => {
  it("keeps pricing copy and headings after nav strip", () => {
    const $ = stripChrome(loadFixture("pricing-snippet.html"));
    expect($.text()).not.toContain("Site header chrome");
    const chunks = chunkPage($);
    expect(chunks.some((c) => c.content.includes("QRIS Rp10.000"))).toBe(true);
    expect(chunks.some((c) => c.heading === "Free tier")).toBe(true);
  });
});