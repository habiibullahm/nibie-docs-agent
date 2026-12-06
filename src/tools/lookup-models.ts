import { NIBIE_ROUTER_BASE } from "../lib/config.js";

const MODELS_URL = `${NIBIE_ROUTER_BASE}/v1/models`;
const TIMEOUT_MS = 5_000;

export const LOOKUP_MODELS_TOOL = {
  type: "function" as const,
  function: {
    name: "lookup_models",
    description:
      "Fetch the live list of models from NibieRouter (ids, modes, USD price per 1M tokens). Use for current pricing or which models exist.",
    parameters: {
      type: "object",
      properties: {
        id_contains: {
          type: "string",
          description: "Optional substring to filter model ids (case-insensitive).",
        },
      },
      additionalProperties: false,
    },
  },
};

type ModelRow = {
  id?: string;
  name?: string;
  mode?: string;
  pricing?: {
    input_per_million_usd?: number;
    output_per_million_usd?: number;
  };
};

export type LookupModelsArgs = {
  id_contains?: string;
};

export async function lookupModels(
  args: LookupModelsArgs = {},
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchFn(MODELS_URL, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      return "model list unavailable";
    }
    const json = (await res.json()) as { data?: ModelRow[] };
    const rows = json.data ?? [];
    const needle = args.id_contains?.toLowerCase();
    const filtered = needle
      ? rows.filter((m) => m.id?.toLowerCase().includes(needle))
      : rows;
    if (filtered.length === 0) {
      return needle
        ? `No models matched filter "${args.id_contains}".`
        : "model list unavailable";
    }
    const lines = filtered.slice(0, 40).map((m) => {
      const inPrice = m.pricing?.input_per_million_usd;
      const outPrice = m.pricing?.output_per_million_usd;
      const price =
        inPrice !== undefined || outPrice !== undefined
          ? ` in=$${inPrice ?? "?"} out=$${outPrice ?? "?"} per 1M`
          : "";
      return `- ${m.id ?? m.name ?? "unknown"} (${m.mode ?? "?"})${price}`;
    });
    return lines.join("\n");
  } catch {
    return "model list unavailable";
  } finally {
    clearTimeout(timer);
  }
}

/** Heuristic when the model omits tool_calls for pricing / model-list questions. */
export function shouldLookupModelsHeuristic(question: string): boolean {
  const q = question.toLowerCase();
  return (
    /\b(price|pricing|cost|per million|\/1m)\b/.test(q) ||
    /\b(which models|what models|model list|available models)\b/.test(q) ||
    /\bglm-[\w.-]+\b/.test(q)
  );
}