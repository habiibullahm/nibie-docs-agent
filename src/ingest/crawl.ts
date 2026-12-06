import { CRAWL_PATHS, NIBIE_ROUTER_BASE } from "../lib/config.js";

export type CrawledPage = {
  url: string;
  html: string;
};

export async function fetchPage(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { Accept: "text/html" },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status}`);
  }
  return res.text();
}

export function crawlUrls(): string[] {
  return CRAWL_PATHS.map((path) => {
    const base = NIBIE_ROUTER_BASE.replace(/\/$/, "");
    const p = path.startsWith("/") ? path : `/${path}`;
    return `${base}${p}`;
  });
}

export async function crawlAll(
  fetchHtml: (url: string) => Promise<string> = fetchPage,
): Promise<CrawledPage[]> {
  const urls = crawlUrls();
  const pages: CrawledPage[] = [];
  for (const url of urls) {
    const html = await fetchHtml(url);
    pages.push({ url, html });
  }
  return pages;
}