import { config } from "../config.js";
import { fetchJson } from "../lib/http.js";
import { quoteSchema, newsItemSchema, type Quote, type NewsItem } from "../lib/validation.js";
import type { MarketDataProvider, EarningsCalendarProvider } from "./types.js";

const BASE = "https://finnhub.io/api/v1";

// Building URLs with URLSearchParams so symbols are always encoded, never string-concatenated
function url(path: string, params: Record<string, string>): string {
  const qs = new URLSearchParams({ ...params, token: config.FINNHUB_API_KEY });
  return `${BASE}${path}?${qs}`;
}

// Formatting dates the way Finnhub expects without pulling in a date library
const ymd = (d: Date) => d.toISOString().slice(0, 10);

export const finnhub: MarketDataProvider & EarningsCalendarProvider = {
  name: "finnhub",

  async getQuote(symbol: string): Promise<Quote> {
    type Raw = { c: number; pc: number; dp: number };
    const raw = await fetchJson<Raw>(url("/quote", { symbol }));

    // Validating the mapped result so a silent zero from Finnhub becomes a loud error here
    return quoteSchema.parse({
      symbol,
      price: raw.c,
      prevClose: raw.pc,
      changePct: raw.dp,
      source: "finnhub",
    });
  },

  async getCompanyNews(symbol: string, fromDate: Date): Promise<NewsItem[]> {
    type Raw = { headline: string; url: string; datetime: number; source: string }[];
    const raw = await fetchJson<Raw>(
      url("/company-news", { symbol, from: ymd(fromDate), to: ymd(new Date()) })
    );

    // Keeping only items that pass validation and capping at five so the brief stays scannable
    return raw
      .map((item) =>
        newsItemSchema.safeParse({
          symbol,
          headline: item.headline,
          url: item.url,
          publishedAt: new Date(item.datetime * 1000),
          source: item.source,
        })
      )
      .filter((r) => r.success)
      .map((r) => r.data)
      .slice(0, 5);
  },

  async getEarningsDates(symbols: string[], from: Date, to: Date): Promise<Map<string, Date>> {
    type Raw = { earningsCalendar: { symbol: string; date: string }[] };
    const raw = await fetchJson<Raw>(url("/calendar/earnings", { from: ymd(from), to: ymd(to) }));

    // Filtering the whole-market calendar down to just our watchlist in one pass
    const wanted = new Set(symbols);
    const result = new Map<string, Date>();
    for (const entry of raw.earningsCalendar ?? []) {
      if (wanted.has(entry.symbol)) result.set(entry.symbol, new Date(entry.date));
    }
    return result;
  },
};
