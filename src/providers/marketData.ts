import type { MarketDataProvider } from "./types.js";
import type { Quote, NewsItem } from "../lib/validation.js";
import { finnhub } from "./finnhub.js";
import { alpaca } from "./alpaca.js";

// Ordering providers by preference so the job code never knows or cares which vendor answered
const quoteChain: MarketDataProvider[] = [finnhub, alpaca];

export const marketData = {
  async getQuote(symbol: string): Promise<Quote> {
    const errors: string[] = [];

    // Walking the chain so one vendor outage degrades gracefully instead of failing the brief
    for (const provider of quoteChain) {
      try {
        return await provider.getQuote(symbol);
      } catch (err) {
        errors.push(`${provider.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    throw new Error(`All providers failed for ${symbol} -> ${errors.join(" | ")}`);
  },

  async getCompanyNews(symbol: string, fromDate: Date): Promise<NewsItem[]> {
    // Treating news as best-effort since a brief without news is still a useful brief
    try {
      return await finnhub.getCompanyNews(symbol, fromDate);
    } catch {
      return [];
    }
  },
};
