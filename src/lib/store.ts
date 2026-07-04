import { createClient } from "@supabase/supabase-js";
import { config } from "../config.js";
import type { Quote } from "./validation.js";
import type { Filing } from "../edgar/poller.js";

// Keeping every database call in this one file so swapping storage later touches nothing else
const db = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY);

export async function getAllWatchedSymbols(): Promise<string[]> {
  const { data, error } = await db.from("watchlist_items").select("symbol");
  if (error) throw new Error(`Failed loading watchlists: ${error.message}`);

  // Deduping across every user here since this set drives how many API calls we make
  return [...new Set((data ?? []).map((row) => row.symbol as string))];
}

export async function saveQuotes(quotes: Quote[]): Promise<void> {
  if (quotes.length === 0) return;
  const today = new Date().toISOString().slice(0, 10);

  const rows = quotes.map((q) => ({
    symbol: q.symbol,
    trade_date: today,
    price: q.price,
    prev_close: q.prevClose,
    change_pct: q.changePct,
    source: q.source,
  }));

  // Upserting so a rerun of the job refreshes today's cache instead of erroring on duplicates
  const { error } = await db.from("quote_cache").upsert(rows);
  if (error) throw new Error(`Failed saving quotes: ${error.message}`);
}

export async function saveNewFilings(filings: Filing[]): Promise<Filing[]> {
  if (filings.length === 0) return [];

  const rows = filings.map((f) => ({
    accession_no: f.accessionNo,
    symbol: f.symbol,
    form_type: f.formType,
    filed_at: f.filedAt.toISOString(),
    primary_doc_url: f.primaryDocUrl,
  }));

  // Ignoring duplicates on insert so only genuinely new filings come back for alerting
  const { data, error } = await db
    .from("filings")
    .upsert(rows, { onConflict: "accession_no", ignoreDuplicates: true })
    .select("accession_no");

  if (error) throw new Error(`Failed saving filings: ${error.message}`);

  const insertedIds = new Set((data ?? []).map((r) => r.accession_no as string));
  return filings.filter((f) => insertedIds.has(f.accessionNo));
}
