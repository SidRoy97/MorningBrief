import type { Quote, NewsItem } from "../lib/validation.js";

// Defining the one interface every vendor must fit so the rest of the app never imports a vendor directly
export interface MarketDataProvider {
  readonly name: string;
  getQuote(symbol: string): Promise<Quote>;
  getCompanyNews(symbol: string, fromDate: Date): Promise<NewsItem[]>;
}

// Splitting earnings into its own interface so providers without calendars aren't forced to fake one
export interface EarningsCalendarProvider {
  readonly name: string;
  getEarningsDates(symbols: string[], from: Date, to: Date): Promise<Map<string, Date>>;
}
