export const NIBIE_ROUTER_BASE = "https://router.nibie.app";
export const EMBEDDING_MODEL = "text-embedding-3-small";
export const EMBEDDING_DIMS = 1536;

export const CRAWL_PATHS = [
  "/en",
  "/en/docs",
  "/en/pricing",
  "/en/terms",
  "/en/privacy",
  "/api-cursor-claude-code",
] as const;

export const DEFAULT_MATCH_COUNT = 5;
export const DEFAULT_MIN_SIMILARITY = 0.3;

/** Public demo default; set NIBIE_CHAT_MODEL=glm-5.3-flash for evals. */
export const DEFAULT_CHAT_MODEL = "nibierouter-free";

export function chatModelFromEnv(
  env: { NIBIE_CHAT_MODEL?: string } = process.env as { NIBIE_CHAT_MODEL?: string },
): string {
  return env.NIBIE_CHAT_MODEL?.trim() || DEFAULT_CHAT_MODEL;
}

export const CHUNK_MIN_TOKENS = 500;
export const CHUNK_MAX_TOKENS = 800;
export const CHUNK_OVERLAP_TOKENS = 80;

export const VECTORIZE_INDEX_NAME = "nibie-docs";
/** Keep vector metadata under Cloudflare Vectorize per-vector limits. */
export const MAX_METADATA_CONTENT_CHARS = 6000;
/** Delete ids at indices [newCount, newCount + tail) after each URL re-ingest. */
export const STALE_CHUNK_DELETE_TAIL = 64;