import axios from "axios";
import { env } from "../config/env";
import { SearchIntel } from "../types/lead.types";

const queries = (domain: string): string[] => [`${domain} procurement suppliers sourcing expansion`, `${domain} manufacturing distribution import export tender`, `${domain} product launch partnership investment`];
const dateLimit = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const cacheTtlMs = 10 * 60 * 1000;
const searchCache = new Map<string, { expiresAt: number; value: SearchIntel }>();

function textItems(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => typeof item === "string" ? [item] : []);
}

export async function getMarketIntel(domain: string): Promise<SearchIntel> {
  return searchTavily(queries(domain).join(" OR "));
}

export async function getSectorIntel(country: string, sector: string, hsCodes: string[]): Promise<SearchIntel> {
  const productScope = hsCodes.length > 0 ? ` HS codes ${hsCodes.join(", ")} products` : "";
  return searchTavily(`${sector}${productScope} in ${country} procurement demand import export distributors tenders manufacturing expansion`);
}

async function searchTavily(query: string): Promise<SearchIntel> {
  if (!env.TAVILY_API_KEY) throw new Error("TAVILY_API_KEY is required to enable market intelligence search.");
  const cached = searchCache.get(query);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  try {
    const response = await axios.post<unknown>("https://api.tavily.com/search", { api_key: env.TAVILY_API_KEY, query, days: 90, max_results: 5, search_depth: "basic" }, { timeout: 12_000 });
    const data = response.data as { results?: Array<{ title?: unknown; content?: unknown; url?: unknown }> };
    const results = data.results ?? [];
    const intelligence: SearchIntel = {
      companyNews: results.flatMap((item) => typeof item.content === "string" ? [`${typeof item.title === "string" ? item.title + ": " : ""}${item.content.slice(0, 1_200)}`] : []),
      hiringTrends: [], productUpdates: [], sources: results.flatMap((item) => typeof item.url === "string" ? [item.url] : [])
    };
    searchCache.set(query, { value: intelligence, expiresAt: Date.now() + cacheTtlMs });
    return intelligence;
  } catch (tavilyError: unknown) {
    throw new Error(`Tavily market intelligence search failed: ${axios.isAxiosError(tavilyError) ? tavilyError.message : "unknown error"}`);
  }
}
