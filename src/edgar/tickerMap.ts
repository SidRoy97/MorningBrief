import { config } from "../config.js";
import { fetchJson } from "../lib/http.js";

// Resolving tickers to SEC CIK numbers using the SEC's own official mapping file

const MAPPING_URL = "https://www.sec.gov/files/company_tickers.json";

// Caching the mapping in memory since it barely changes and the file is a single big download
let cache: Map<string, { cik: string; name: string }> | null = null;

// Sending the SEC's required identifying User-Agent on every EDGAR request per fair-access rules
export const edgarHeaders = { "User-Agent": config.EDGAR_USER_AGENT };

export async function resolveCik(symbol: string): Promise<{ cik: string; name: string } | null> {
  if (!cache) {
    type Raw = Record<string, { cik_str: number; ticker: string; title: string }>;
    const raw = await fetchJson<Raw>(MAPPING_URL, { headers: edgarHeaders });

    // Zero-padding CIKs to ten digits here once since every EDGAR endpoint expects that format
    cache = new Map(
      Object.values(raw).map((entry) => [
        entry.ticker.toUpperCase(),
        { cik: String(entry.cik_str).padStart(10, "0"), name: entry.title },
      ])
    );
  }

  return cache.get(symbol.toUpperCase()) ?? null;
}
