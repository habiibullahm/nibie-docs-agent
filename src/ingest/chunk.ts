import type { CheerioAPI } from "cheerio";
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

/** Each h1–h3 starts a section; siblings until the next heading are its body. */
export function sectionsFromHeadings($: CheerioAPI): RawSection[] {
  const sections: RawSection[] = [];
  const selector = HEADING_TAGS.join(", ");

  $(selector).each((_, el) => {
    const heading = $(el).text().replace(/\s+/g, " ").trim();
    const content = $(el)
      .nextUntil(selector)
      .text()
      .replace(/\s+/g, " ")
      .trim();
    if (!content) return;
    sections.push({ heading, content });
  });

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