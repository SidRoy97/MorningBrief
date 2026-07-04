# MorningBrief

A daily pre-market briefing for your watchlist: overnight news, earnings dates,
premarket quotes, and the flagship feature — **SEC filing diffs** that show
exactly what a company quietly changed in its latest 10-K / 10-Q / 8-K.

No predictions. No buy/sell signals. Just your 45-minute morning routine
compressed into one scannable page.

## Unique features (our moat)

1. **FilingDiff engine** — section-aligned diffs between a company's latest and
   previous filings, with plain-English one-liners per change.
2. **Event alerts** — a ping within minutes when a watchlist company files with
   the SEC, mid-day included.
3. **Public shareable diff pages** — every diff is a public URL, which doubles
   as our programmatic SEO engine.
4. **Timezone-aware delivery** — the brief lands before *your* market open.

## Architecture (Phase 1: data layer)

```
src/
├── config.ts            # validated environment access, fails fast on boot
├── lib/
│   ├── http.ts          # fetch with timeout + retry + backoff (fault tolerance)
│   ├── validation.ts    # zod schemas guarding every external boundary
│   └── store.ts         # Supabase persistence, the only file that touches the DB
├── providers/
│   ├── types.ts         # MarketDataProvider interface (DIP — depend on this, not vendors)
│   ├── finnhub.ts       # Finnhub adapter (quotes, news, earnings)
│   ├── alpaca.ts        # Alpaca adapter (backup quotes)
│   └── marketData.ts    # failover facade that chains providers
├── edgar/
│   ├── tickerMap.ts     # ticker -> CIK resolution using SEC's official mapping
│   └── poller.ts        # fetches recent filings per company, rate-limit aware
└── jobs/
    └── morningBrief.ts  # orchestrator: dedupe tickers -> fetch -> cache
```

Design rules enforced throughout:
- **Single responsibility** — one file, one job. The DB is touched only in `store.ts`,
  vendors only in `providers/`, EDGAR only in `edgar/`.
- **Dependency inversion** — jobs depend on the `MarketDataProvider` interface,
  never on Finnhub/Alpaca directly, so providers are swappable and failover is free.
- **Validation at boundaries** — every ticker, every env var, every API response
  passes a zod schema before the rest of the code sees it.
- **Fault tolerance** — timeouts, exponential-backoff retries, provider failover,
  and per-ticker error isolation (one bad ticker never kills the whole brief).

## Setup

```bash
git clone https://github.com/SidRoy97/morningbrief.git
cd morningbrief
npm install
cp .env.example .env    # fill in your keys
```

Run the Supabase schema once in the Supabase SQL editor:
`supabase/schema.sql`

Run the daily job locally:
```bash
npm run brief
```

## Free-tier data sources

| Data              | Source          | Cost |
|-------------------|-----------------|------|
| SEC filings       | EDGAR (official)| $0   |
| Quotes / news     | Finnhub free    | $0   |
| Backup quotes     | Alpaca free     | $0   |
| Summaries         | Claude Haiku    | ~pennies/day |

## Roadmap

- **Phase 1 (this repo):** data layer — EDGAR poller, provider adapters, cache job
- **Phase 2:** FilingDiff engine (section alignment + diff + LLM one-liners)
- **Phase 3:** Next.js app — brief page, public diff pages, auth, Stripe
- **Phase 4:** email delivery (Resend) + Vercel cron + event alerts
