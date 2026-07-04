import { z } from "zod";

// Guarding every boundary here so bad input never travels deeper than this file

// Allowing only real ticker shapes like AAPL, BRK.B, and RDS-A, blocking anything injectable
export const tickerSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z.\-]{1,10}$/, "Ticker must be 1-10 characters: letters, dots, or hyphens");

// Validating a whole watchlist at once and capping it so one user can't drain our API quota
export const watchlistSchema = z.array(tickerSchema).min(1).max(25);

// Checking quote responses so a provider schema change surfaces as a clear error, not NaN math
export const quoteSchema = z.object({
  symbol: tickerSchema,
  price: z.number().positive(),
  prevClose: z.number().positive(),
  changePct: z.number(),
  source: z.string(),
});

export type Quote = z.infer<typeof quoteSchema>;

// Keeping the parsed news shape minimal so providers can differ without breaking downstream code
export const newsItemSchema = z.object({
  symbol: tickerSchema,
  headline: z.string().min(1).max(500),
  url: z.string().url(),
  publishedAt: z.coerce.date(),
  source: z.string(),
});

export type NewsItem = z.infer<typeof newsItemSchema>;

export function parseTickers(raw: unknown): string[] {
  // Deduping after validation so the same ticker never triggers two API calls
  const list = watchlistSchema.parse(raw);
  return [...new Set(list)];
}
