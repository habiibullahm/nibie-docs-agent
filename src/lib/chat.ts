import { NIBIE_ROUTER_BASE } from "./config.js";

export type ChatMessage =
  | { role: "system" | "user" | "assistant"; content: string }
  | {
      role: "assistant";
      content: string | null;
      tool_calls?: ToolCall[];
    }
  | { role: "tool"; tool_call_id: string; content: string };

export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type ChatTool = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export type ChatCompletionResponse = {
  choices: Array<{
    message: {
      role: "assistant";
      content: string | null;
      tool_calls?: ToolCall[];
    };
    finish_reason: string;
  }>;
};

export async function chatCompletions(
  apiKey: string,
  body: {
    model: string;
    messages: ChatMessage[];
    tools?: ChatTool[];
  },
  fetchFn: typeof fetch = fetch,
): Promise<ChatCompletionResponse> {
  const res = await fetchFn(`${NIBIE_ROUTER_BASE}/v1/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Chat completions failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return (await res.json()) as ChatCompletionResponse;
}