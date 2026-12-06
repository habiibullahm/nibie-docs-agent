import { describe, expect, it } from "vitest";
import { stripTrailingCitationLines } from "../src/lib/format-answer.js";

describe("stripTrailingCitationLines", () => {
  it("removes trailing plain-text citation lines", () => {
    const raw =
      "Billing is prepaid USD.\n\n[1] Pricing — https://router.nibie.app/en/pricing";
    expect(stripTrailingCitationLines(raw)).toBe("Billing is prepaid USD.");
  });

  it("keeps inline markers in body", () => {
    const raw = "Use [1] for pricing details.";
    expect(stripTrailingCitationLines(raw)).toBe(raw);
  });
});