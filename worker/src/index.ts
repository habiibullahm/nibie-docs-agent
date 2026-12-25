import { askAgent } from "../../src/agent.js";
import { stripTrailingCitationLines } from "../../src/lib/format-answer.js";
import { DEFAULT_CHAT_MODEL } from "../../src/lib/config.js";
import { createNibieEmbedder } from "../../src/lib/embeddings.js";
import { createBindingVectorReader } from "../../src/lib/vectorize.js";
import { CHAT_PAGE_HTML } from "./html.js";
import { checkDailyLimit, checkRateLimit, kvRateLimitStore } from "./rate-limit.js";
import { validateQuestion } from "./validate.js";

export interface Env {
  NIBIE_API_KEY: string;
  NIBIE_CHAT_MODEL?: string;
  VECTORIZE: VectorizeIndex;
  RATE_LIMIT: KVNamespace;
}

function clientIp(request: Request): string {
  return request.headers.get("CF-Connecting-IP") ?? "unknown";
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return new Response(CHAT_PAGE_HTML, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy": "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'",
        },
      });
    }

    if (url.pathname === "/api/ask") {
      if (request.method !== "POST") {
        return json({ error: "Method not allowed" }, 405);
      }

      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) {
        return json({ error: "Forbidden" }, 403);
      }

      const store = kvRateLimitStore(env.RATE_LIMIT);
      const ip = clientIp(request);
      const rate = await checkRateLimit(store, `ask:${ip}`);
      if (!rate.allowed) {
        return json(
          { error: "Rate limit exceeded. Try again in a few minutes." },
          429,
        );
      }

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON body." }, 400);
      }

      const validated = validateQuestion(body);
      if (!validated.ok) {
        return json({ error: validated.error }, 400);
      }
      // Counted last, so only a question that reaches the model uses the shared budget.
      if (!(await checkDailyLimit(store)).allowed) {
        return json({ error: "The daily question limit is reached. Try again tomorrow." }, 429);
      }

      const apiKey = env.NIBIE_API_KEY;
      const embed = createNibieEmbedder(apiKey);
      const vectorStore = createBindingVectorReader(env.VECTORIZE);
      const chatModel = env.NIBIE_CHAT_MODEL?.trim() || DEFAULT_CHAT_MODEL;

      try {
        const result = await askAgent({
          question: validated.question,
          store: vectorStore,
          embed,
          apiKey,
          chatModel,
          enableBalanceTool: false,
        });
        return json({
          answer: stripTrailingCitationLines(result.answer),
          sources: result.sources,
        });
      } catch (err) {
        console.error(err);
        return json({ error: "Ask failed" }, 500);
      }
    }

    return new Response("Not found", { status: 404 });
  },
};