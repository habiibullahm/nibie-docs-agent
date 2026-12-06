import { NIBIE_ROUTER_BASE } from "../lib/config.js";

export const GET_BALANCE_TOOL = {
  type: "function" as const,
  function: {
    name: "get_balance",
    description:
      "Look up the API key balance for the configured NIBIE_API_KEY (CLI only). Returns USD balance from GET /v1/key.",
    parameters: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
};

export async function getBalance(
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  try {
    const res = await fetchFn(`${NIBIE_ROUTER_BASE}/v1/key`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
    });
    if (!res.ok) {
      return `Balance lookup failed (${res.status}).`;
    }
    const json = (await res.json()) as {
      data?: { balance?: number; currency?: string };
    };
    const balance = json.data?.balance;
    const currency = json.data?.currency ?? "USD";
    if (balance === undefined) {
      return "Balance lookup returned no balance field.";
    }
    return `Balance: ${balance} ${currency}`;
  } catch {
    return "Balance lookup failed.";
  }
}