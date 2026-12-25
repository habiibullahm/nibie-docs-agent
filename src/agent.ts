import {
  chatCompletions,
  type ChatMessage,
  type ChatTool,
} from "./lib/chat.js";
import { DEFAULT_CHAT_MODEL, DEFAULT_MATCH_COUNT, DEFAULT_MIN_SIMILARITY } from "./lib/config.js";
import type { EmbedFn } from "./lib/embeddings.js";
import type { ChunkVectorReader } from "./lib/vectorize.js";
import { retrieveChunks, type RetrievedChunk } from "./retrieve.js";
import { GET_BALANCE_TOOL, getBalance } from "./tools/get-balance.js";
import {
  LOOKUP_MODELS_TOOL,
  isRealModelListResult,
  lookupModels,
  shouldLookupModelsHeuristic,
  type LookupModelsArgs,
} from "./tools/lookup-models.js";

export type AgentSource = {
  index: number;
  heading: string;
  url: string;
};

export type AskOptions = {
  question: string;
  store: ChunkVectorReader;
  embed: EmbedFn;
  apiKey: string;
  chatModel?: string;
  /** Enable get_balance tool (CLI only). */
  enableBalanceTool?: boolean;
  maxToolRounds?: number;
  fetchFn?: typeof fetch;
};

export type AskResult = {
  answer: string;
  sources: AgentSource[];
  chunks: RetrievedChunk[];
};

const MAX_TOOL_ROUNDS_DEFAULT = 3;
const ABSTAIN_MESSAGE =
  "The public NibieRouter documentation does not cover this question.";

function buildContextBlock(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) {
    return "No documentation excerpts matched this question.";
  }
  return chunks
    .map((c, i) => {
      const n = i + 1;
      return `[${n}] ${c.heading} (${c.url})\n${c.content}`;
    })
    .join("\n\n");
}

const SYSTEM_PROMPT = `You are the NibieRouter documentation support agent. Answer in English.

Use only the documentation excerpts below and tool results when provided. Do not invent API behavior, prices, or policies.

When excerpts answer the question, cite sources inline using [1], [2], etc. matching the excerpt numbers. Do not add a separate trailing list of URLs or "[n] heading — url" lines.

If the excerpts do not contain enough information, say clearly that the public docs do not cover the question and do not cite sources.

When lookup_models is available, call it for live model lists or current per-model USD pricing instead of guessing.`;

function sourcesFromAnswer(answer: string, chunks: RetrievedChunk[]): AgentSource[] {
  const cited = new Set<number>();
  for (const match of answer.matchAll(/\[(\d+)\]/g)) {
    const n = Number(match[1]);
    if (n >= 1 && n <= chunks.length) cited.add(n);
  }
  if (cited.size === 0) {
    return [];
  }
  return [...cited]
    .sort((a, b) => a - b)
    .map((index) => {
      const c = chunks[index - 1]!;
      return { index, heading: c.heading, url: c.url };
    });
}

function toolsForAgent(enableBalance: boolean): ChatTool[] {
  const tools: ChatTool[] = [LOOKUP_MODELS_TOOL];
  if (enableBalance) tools.push(GET_BALANCE_TOOL);
  return tools;
}

async function runTool(
  name: string,
  rawArgs: string,
  apiKey: string,
  fetchFn: typeof fetch,
  enableBalanceTool: boolean,
): Promise<string> {
  if (name === "lookup_models") {
    let args: LookupModelsArgs = {};
    if (rawArgs.trim()) {
      try {
        args = JSON.parse(rawArgs) as LookupModelsArgs;
      } catch {
        args = {};
      }
    }
    return lookupModels(args, fetchFn);
  }
  if (name === "get_balance") {
    if (!enableBalanceTool) {
      return "Unknown tool: get_balance";
    }
    return getBalance(apiKey, fetchFn);
  }
  return `Unknown tool: ${name}`;
}

export async function askAgent(options: AskOptions): Promise<AskResult> {
  const {
    question,
    store,
    embed,
    apiKey,
    chatModel = DEFAULT_CHAT_MODEL,
    enableBalanceTool = false,
    maxToolRounds = MAX_TOOL_ROUNDS_DEFAULT,
    fetchFn = fetch,
  } = options;

  const chunks = await retrieveChunks(store, embed, question, {
    matchCount: DEFAULT_MATCH_COUNT,
    minSimilarity: DEFAULT_MIN_SIMILARITY,
  });

  const tools = toolsForAgent(enableBalanceTool);
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: `Documentation excerpts:\n\n${buildContextBlock(chunks)}\n\n---\n\nQuestion: ${question}`,
    },
  ];

  let toolRounds = 0;
  let answer = "";
  let lookupHadRealList = false;

  while (toolRounds < maxToolRounds) {
    const response = await chatCompletions(
      apiKey,
      { model: chatModel, messages, tools },
      fetchFn,
    );
    const choice = response.choices[0];
    if (!choice) {
      throw new Error("Chat API returned no choices");
    }
    const msg = choice.message;
    const toolCalls = msg.tool_calls ?? [];

    if (toolCalls.length === 0) {
      if (
        toolRounds === 0 &&
        chunks.length > 0 &&
        shouldLookupModelsHeuristic(question)
      ) {
        const toolResult = await lookupModels({}, fetchFn);
        if (isRealModelListResult(toolResult)) {
          lookupHadRealList = true;
        }
        messages.push({
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: "heuristic-lookup_models",
              type: "function",
              function: { name: "lookup_models", arguments: "{}" },
            },
          ],
        });
        messages.push({
          role: "tool",
          tool_call_id: "heuristic-lookup_models",
          content: toolResult,
        });
        toolRounds += 1;
        continue;
      }
      answer = msg.content?.trim() ?? "";
      break;
    }

    messages.push({
      role: "assistant",
      content: msg.content,
      tool_calls: toolCalls,
    });

    for (const call of toolCalls) {
      const result = await runTool(
        call.function.name,
        call.function.arguments,
        apiKey,
        fetchFn,
        enableBalanceTool,
      );
      if (
        call.function.name === "lookup_models" &&
        isRealModelListResult(result)
      ) {
        lookupHadRealList = true;
      }
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: result,
      });
    }

    toolRounds += 1;
  }

  if (!answer) {
    const final = await chatCompletions(
      apiKey,
      { model: chatModel, messages, tools: undefined },
      fetchFn,
    );
    answer = final.choices[0]?.message.content?.trim() ?? "";
  }

  if (!answer) {
    answer =
      chunks.length === 0 ? ABSTAIN_MESSAGE : "I could not produce an answer. Please try again.";
  }

  if (chunks.length === 0 && !lookupHadRealList) {
    answer = ABSTAIN_MESSAGE;
  }

  return {
    answer,
    sources: chunks.length === 0 ? [] : sourcesFromAnswer(answer, chunks),
    chunks,
  };
}