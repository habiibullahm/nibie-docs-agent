import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type MatchChunkRow = {
  id: string;
  document_id: string;
  heading: string;
  content: string;
  token_count: number;
  url: string;
  title: string;
  similarity: number;
};

export type AppSupabaseClient = SupabaseClient;

export function createServiceClient(
  url: string,
  serviceRoleKey: string,
): AppSupabaseClient {
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function vectorLiteral(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}