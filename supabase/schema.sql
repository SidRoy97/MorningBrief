-- Running this once in the Supabase SQL editor to set up all tables

-- Keeping profile data separate from Supabase auth, linked by the auth user id
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  -- Storing timezone and delivery hour now so international delivery is a config change later
  timezone text not null default 'America/New_York',
  delivery_hour smallint not null default 6 check (delivery_hour between 0 and 23),
  created_at timestamptz not null default now()
);

-- Keeping one canonical row per ticker so all users share the same cached data
create table if not exists tickers (
  symbol text primary key check (symbol ~ '^[A-Z.\-]{1,10}$'),
  cik text,
  company_name text,
  -- Storing exchange now so non-US markets slot in later without a migration
  exchange text not null default 'US',
  updated_at timestamptz not null default now()
);

-- Linking users to tickers, capped by plan limits in application code
create table if not exists watchlist_items (
  user_id uuid not null references profiles(id) on delete cascade,
  symbol text not null references tickers(symbol),
  created_at timestamptz not null default now(),
  primary key (user_id, symbol)
);

-- Caching one quote row per ticker per day so API calls scale with tickers, not users
create table if not exists quote_cache (
  symbol text not null references tickers(symbol),
  trade_date date not null,
  price numeric,
  prev_close numeric,
  change_pct numeric,
  source text not null,
  fetched_at timestamptz not null default now(),
  primary key (symbol, trade_date)
);

-- Recording every filing we have seen so the poller only processes new ones
create table if not exists filings (
  accession_no text primary key,
  symbol text not null references tickers(symbol),
  form_type text not null,
  filed_at timestamptz not null,
  primary_doc_url text,
  processed boolean not null default false,
  created_at timestamptz not null default now()
);

-- Storing the rendered brief per user per day so the web page and email read the same record
create table if not exists briefs (
  user_id uuid not null references profiles(id) on delete cascade,
  brief_date date not null,
  content jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, brief_date)
);

-- Locking every table down with row level security so users only ever see their own rows
alter table profiles enable row level security;
alter table watchlist_items enable row level security;
alter table briefs enable row level security;

create policy "own profile" on profiles
  for all using (auth.uid() = id);

create policy "own watchlist" on watchlist_items
  for all using (auth.uid() = user_id);

create policy "own briefs" on briefs
  for select using (auth.uid() = user_id);

-- Leaving tickers, quote_cache, and filings without user policies since they hold
-- shared public-market data written only by the service role backend job
alter table tickers enable row level security;
alter table quote_cache enable row level security;
alter table filings enable row level security;

create policy "public read tickers" on tickers for select using (true);
create policy "public read quotes" on quote_cache for select using (true);
create policy "public read filings" on filings for select using (true);

-- Indexing the lookups the daily job actually performs
create index if not exists idx_watchlist_symbol on watchlist_items(symbol);
create index if not exists idx_filings_symbol_date on filings(symbol, filed_at desc);
