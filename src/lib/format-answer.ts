/** Remove trailing plain-text citation lines like `[1] Heading — https://...`. */
export function stripTrailingCitationLines(answer: string): string {
  const lines = answer.split("\n");
  while (lines.length > 0) {
    const line = lines[lines.length - 1]?.trim() ?? "";
    if (!line) {
      lines.pop();
      continue;
    }
    if (/^\[\d+\]\s+.+\s+—\s+https?:\/\//.test(line)) {
      lines.pop();
      continue;
    }
    break;
  }
  return lines.join("\n").trim();
}