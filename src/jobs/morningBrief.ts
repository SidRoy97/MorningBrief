import { marketData } from "../providers/marketData.js";
import { fetchFilingsForWatchlist } from "../edgar/poller.js";
import { getAllWatchedSymbols, saveQuotes, saveNewFilings } from "../lib/store.js";
import { parseTickers, type Quote } from "../lib/validation.js";

// Orchestrating the daily run: dedupe tickers -> fetch quotes and filings -> cache everything once

// Fetching in small parallel batches so we're fast without tripping provider rate limits
const BATCH_SIZE = 10;

async function fetchQuotesInBatches(symbols: string[]): Promise<Quote[]> {
  const quotes: Quote[] = [];

  for (let i = 0; i < symbols.length; i += BATCH_SIZE) {
    const batch = symbols.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(batch.map((s) => marketData.getQuote(s)));

    for (const [idx, result] of settled.entries()) {
      // Logging per-ticker failures and moving on so one dead symbol never sinks the brief
      if (result.status === "fulfilled") quotes.push(result.value);
      else console.error(`Quote failed for ${batch[idx]}:`, result.reason?.message ?? result.reason);
    }
  }

  return quotes;
}

async function run(): Promise<void> {
  const started = Date.now();
  console.log("MorningBrief job starting...");

  // Validating even our own stored symbols so bad data in the DB can't reach the providers
  const rawSymbols = await getAllWatchedSymbols();
  if (rawSymbols.length === 0) {
    console.log("No watched symbols found, nothing to do.");
    return;
  }
  const symbols = parseTickers(rawSymbols);
  console.log(`Processing ${symbols.length} unique tickers across all users.`);

  // Running quotes and filings concurrently since they hit completely different services
  const [quotes, filings] = await Promise.all([
    fetchQuotesInBatches(symbols),
    fetchFilingsForWatchlist(symbols),
  ]);

  await saveQuotes(quotes);
  const newFilings = await saveNewFilings(filings);

  // Surfacing genuinely new filings in the log now, wiring these into diff + alerts in Phase 2
  for (const filing of newFilings) {
    console.log(`NEW FILING -> ${filing.symbol} ${filing.formType} at ${filing.primaryDocUrl}`);
  }

  const secs = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`Done in ${secs}s: ${quotes.length} quotes cached, ${newFilings.length} new filings.`);
}

// Exiting nonzero on failure so Vercel cron and GitHub Actions both report the run as failed
run().catch((err) => {
  console.error("MorningBrief job failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
