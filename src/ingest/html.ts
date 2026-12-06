import * as cheerio from "cheerio";

const CHROME_SELECTORS = [
  "script",
  "style",
  "noscript",
  "nav",
  "header",
  "footer",
  "[role='navigation']",
  "[aria-label='breadcrumb']",
].join(", ");

/** Remove scripts, styles, and obvious site chrome before chunking. */
export function stripChrome(html: string): cheerio.CheerioAPI {
  const $ = cheerio.load(html);
  $(CHROME_SELECTORS).remove();
  return $;
}

export function extractPageTitle($: cheerio.CheerioAPI): string {
  const og = $('meta[property="og:title"]').attr("content")?.trim();
  if (og) return og;
  const title = $("title").first().text().trim();
  return title || "Untitled";
}

/** Visible main text for sanity checks (nav stripped). */
export function visibleText($: cheerio.CheerioAPI): string {
  return $("body").text().replace(/\s+/g, " ").trim();
}