export const MAX_QUESTION_LENGTH = 500;

export function validateQuestion(
  raw: unknown,
): { ok: true; question: string } | { ok: false; error: string } {
  if (typeof raw !== "object" || raw === null || !("question" in raw)) {
    return { ok: false, error: "Request body must include a question string." };
  }
  const question = (raw as { question: unknown }).question;
  if (typeof question !== "string") {
    return { ok: false, error: "Request body must include a question string." };
  }
  const trimmed = question.trim();
  if (!trimmed) {
    return { ok: false, error: "Question cannot be empty." };
  }
  if (trimmed.length > MAX_QUESTION_LENGTH) {
    return {
      ok: false,
      error: `Question must be at most ${MAX_QUESTION_LENGTH} characters.`,
    };
  }
  return { ok: true, question: trimmed };
}