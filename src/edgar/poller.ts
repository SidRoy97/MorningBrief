import { fetchJson } from "../lib/http.js";
import { resolveCik, edgarHeaders } from "./tickerMap.js";

// Polling EDGAR for each company's recent filings, respecting SEC's 10-requests-per-second limit

export type Filing = {
  accessionNo: string;
  symbol: string;
  formType: string;
  filedAt: Date;
  primaryDocUrl: string;
};

// Watching only the form types our diff engine and alerts care about
const RELEVANT_FORMS = new Set(["10-K", "10-Q", "8-K"]);

// Spacing requests at ~150ms so a big watchlist stays politely under the SEC rate limit
const REQUEST_GAP_MS = 150;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Submissions = {
  filings: {
    recent: {
      accessionNumber: string[];
      form: string[];
      filingDate: string[];
      primaryDocument: string[];
    };
  };
};

export async function fetchRecentFilings(symbol: string, sinceDays = 7): Promise<Filing[]> {
  const company = await resolveCik(symbol);
  // Skipping quietly when a ticker has no CIK since ETFs and some foreign listings won't resolve
  if (!company) return [];

  const url = `https://data.sec.gov/submissions/CIK${company.cik}.json`;
  const data = await fetchJson<Submissions>(url, { headers: edgarHeaders });

  const { accessionNumber, form, filingDate, primaryDocument } = data.filings.recent;
  const cutoff = Date.now() - sinceDays * 24 * 60 * 60 * 1000;
  const results: Filing[] = [];

  for (let i = 0; i < accessionNumber.length; i++) {
    const formType = form[i];
    const dateStr = filingDate[i];
    const accession = accessionNumber[i];
    const doc = primaryDocument[i];
    if (!formType || !dateStr || !accession || !doc) continue;

    const filedAt = new Date(dateStr);
    // Stopping early since EDGAR returns filings newest-first
    if (filedAt.getTime() < cutoff) break;
    if (!RELEVANT_FORMS.has(formType)) continue;

    // Building the document URL from accession number the way EDGAR's archive layout expects
    const accessionPlain = accession.replaceAll("-", "");
    const cikTrimmed = String(Number(company.cik));
    results.push({
      accessionNo: accession,
      symbol,
      formType,
      filedAt,
      primaryDocUrl: `https://www.sec.gov/Archives/edgar/data/${cikTrimmed}/${accessionPlain}/${doc}`,
    });
  }

  return results;
}

export async function fetchFilingsForWatchlist(symbols: string[]): Promise<Filing[]> {
  const all: Filing[] = [];

  for (const symbol of symbols) {
    try {
      all.push(...(await fetchRecentFilings(symbol)));
    } catch (err) {
      // Isolating failures per ticker so one bad symbol never blocks the rest of the poll
      console.error(`EDGAR poll failed for ${symbol}:`, err instanceof Error ? err.message : err);
    }
    await sleep(REQUEST_GAP_MS);
  }

  return all;
}
