/** Rough token estimate (~4 chars per token for Latin text). */
export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

/** Split text into word-ish units for overlap chunking. */
export function splitUnits(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

export function unitsToText(units: string[]): string {
  return units.join(" ");
}