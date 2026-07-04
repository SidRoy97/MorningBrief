import { config } from "../config.js";
import { fetchJson } from "../lib/http.js";
import { quoteSchema, type Quote, type NewsItem } from "../lib/validation.js";
import type { MarketDataProvider } from "./types.js";

const BASE = "https://data.alpaca.markets/v2";

// Sending Alpaca's auth headers from config so keys live in exactly one place
const headers = {
  "APCA-API-KEY-ID": config.ALPACA_API_KEY,
  "APCA-API-SECRET-KEY": config.ALPACA_API_SECRET,
};

export const alpaca: MarketDataProvider = {
  name: "alpaca",

  async getQuote(symbol: string): Promise<Quote> {
    // Using the daily bar plus previous close since Alpaca's free IEX feed covers both reliably
    type Raw = { bars: Record<string, { c: number }[]> };
    const encoded = encodeURIComponent(symbol);
    const raw = await fetchJson<Raw>(
      `${BASE}/stocks/bars?symbols=${encoded}&timeframe=1Day&limit=2&adjustment=raw&feed=iex&sort=desc`,
      { headers }
    );

    const bars = raw.bars?.[symbol] ?? [];
    const [latest, previous] = bars;
    if (!latest || !previous) throw new Error(`Alpaca returned insufficient bars for ${symbol}`);

    // Computing change ourselves so both providers report the same fields the same way
    const changePct = ((latest.c - previous.c) / previous.c) * 100;

    return quoteSchema.parse({
      symbol,
      price: latest.c,
      prevClose: previous.c,
      changePct: Number(changePct.toFixed(2)),
      source: "alpaca",
    });
  },

  async getCompanyNews(): Promise<NewsItem[]> {
    // Returning empty here since Finnhub owns news and failover only needs quotes to survive
    return [];
  },
};
