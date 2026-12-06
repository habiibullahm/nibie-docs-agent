import type { CheerioAPI } from "cheerio";
import type { Element } from "domhandler";
import {
  CHUNK_MAX_TOKENS,
  CHUNK_MIN_TOKENS,
  CHUNK_OVERLAP_TOKENS,
} from "../lib/config.js";
import { estimateTokens, splitUnits, unitsToText } from "../lib/tokens.js";

export type RawSection = {
  heading: string;
  content: string;
};

export type TextChunk = {
  heading: string;
  content: string;
  tokenCount: number;
};

const HEADING_TAGS = ["h1", "h2", "h3"] as const;
const HEADING_SELECTOR = HEADING_TAGS.join(", ");

function isHeadingTag(tag: string | undefined): boolean {
  return HEADING_TAGS.includes(tag as (typeof HEADING_TAGS)[number]);
}

function elementText($: CheerioAPI, el: Element): string {
  return $(el).text().replace(/\s+/g, " ").trim();
}

const NESTED_BLOCK_SELECTOR =
  "div, p, ul, ol, table, section, article, main, aside, form, fieldset, li, pre";

const INLINE_TEXT_TAGS = new Set([
  "p",
  "li",
  "td",
  "th",
  "dt",
  "dd",
  "blockquote",
  "figcaption",
  "div",
  "span",
  "a",
  "code",
  "strong",
  "em",
  "label",
]);

/** Block or inline nodes whose full .text() should count (e.g. p with strong + text nodes). */
function isAggregatedTextSource($: CheerioAPI, el: Element): boolean {
  if (isHeadingTag(el.name)) return false;
  const $el = $(el);
  if ($el.find(HEADING_SELECTOR).length > 0) return false;
  if (el.name === "pre") return elementText($, el).length > 0;
  if (!INLINE_TEXT_TAGS.has(el.name)) return false;
  if ($el.children(NESTED_BLOCK_SELECTOR).length > 0) return false;
  return elementText($, el).length > 0;
}

/**
 * Walk the body in document order. Each h1–h3 opens a section; all following text
 * (including outside wrapper divs) stays in that section until the next heading.
 */
export function sectionsFromHeadings($: CheerioAPI): RawSection[] {
  const sections: RawSection[] = [];
  let currentHeading = "";
  let contentParts: string[] = [];

  const flush = () => {
    const content = contentParts.join(" ").replace(/\s+/g, " ").trim();
    contentParts = [];
    if (!content) return;
    sections.push({ heading: currentHeading.trim(), content });
  };

  const body = $("body");
  if (!body.length) return sections;

  const suppressed = new WeakSet<Element>();

  body.find("*").each((_, el) => {
    const tag = el as Element;
    if (suppressed.has(tag)) return;
    if (isHeadingTag(tag.name)) {
      flush();
      currentHeading = elementText($, tag);
      return;
    }
    if (!isAggregatedTextSource($, tag)) return;
    contentParts.push(elementText($, tag));
    $(tag)
      .find("*")
      .each((__, child) => {
        suppressed.add(child as Element);
      });
  });

  flush();
  return sections;
}

/** Split long sections into ~500–800 token chunks with 80-token overlap. */
export function chunkSection(
  heading: string,
  content: string,
  opts?: {
    minTokens?: number;
    maxTokens?: number;
    overlapTokens?: number;
  },
): TextChunk[] {
  const minTokens = opts?.minTokens ?? CHUNK_MIN_TOKENS;
  const maxTokens = opts?.maxTokens ?? CHUNK_MAX_TOKENS;
  const overlapTokens = opts?.overlapTokens ?? CHUNK_OVERLAP_TOKENS;

  const total = estimateTokens(content);
  if (total <= maxTokens) {
    if (!content.trim()) return [];
    return [{ heading, content: content.trim(), tokenCount: total }];
  }

  const units = splitUnits(content);
  const chunks: TextChunk[] = [];
  let start = 0;

  while (start < units.length) {
    let end = start;
    while (end < units.length) {
      const slice = units.slice(start, end + 1);
      const tokens = estimateTokens(unitsToText(slice));
      if (tokens > maxTokens && end > start) break;
      if (tokens >= minTokens || end === units.length - 1) {
        end++;
        if (tokens >= minTokens) break;
      }
      end++;
    }

    const slice = units.slice(start, end);
    const text = unitsToText(slice).trim();
    if (text) {
      chunks.push({
        heading,
        content: text,
        tokenCount: estimateTokens(text),
      });
    }

    if (end >= units.length) break;

    let overlapUnits = 0;
    let overlapTok = 0;
    for (let i = end - 1; i > start; i--) {
      overlapTok += estimateTokens(units[i] ?? "");
      overlapUnits++;
      if (overlapTok >= overlapTokens) break;
    }
    const nextStart = Math.max(start + 1, end - overlapUnits);
    start = nextStart === start ? end : nextStart;
  }

  return chunks;
}

export function chunkPage($: CheerioAPI): TextChunk[] {
  const sections = sectionsFromHeadings($);
  const out: TextChunk[] = [];
  for (const s of sections) {
    out.push(...chunkSection(s.heading, s.content));
  }
  return out;
}