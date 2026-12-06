import { describe, expect, it } from "vitest";
import { crawlUrls } from "../src/ingest/crawl.js";

describe("crawlUrls", () => {
  it("lists only the approved public paths", () => {
    expect(crawlUrls()).toEqual([
      "https://router.nibie.app/en",
      "https://router.nibie.app/en/docs",
      "https://router.nibie.app/en/pricing",
      "https://router.nibie.app/en/terms",
      "https://router.nibie.app/en/privacy",
      "https://router.nibie.app/api-cursor-claude-code",
    ]);
  });
});