import { describe, expect, it } from "vitest";
import { MAX_QUESTION_LENGTH, validateQuestion } from "../worker/src/validate.js";

describe("/api/ask input validation", () => {
  it("rejects empty question", () => {
    const r = validateQuestion({ question: "   " });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/empty/i);
  });

  it("rejects too-long question", () => {
    const r = validateQuestion({ question: "x".repeat(MAX_QUESTION_LENGTH + 1) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/500/);
  });

  it("accepts valid question", () => {
    const r = validateQuestion({ question: "How do I authenticate?" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.question).toBe("How do I authenticate?");
  });
});