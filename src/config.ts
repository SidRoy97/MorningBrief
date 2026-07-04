import { z } from "zod";

// Keeping every environment read in this one file so a missing key fails fast at startup
const envSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  FINNHUB_API_KEY: z.string().min(10),
  ALPACA_API_KEY: z.string().min(10),
  ALPACA_API_SECRET: z.string().min(10),
  EDGAR_USER_AGENT: z.string().min(10),
});

// Parsing once at import time so the app never runs half-configured
const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Listing only the missing key names, never values, to avoid leaking secrets in logs
  const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
  throw new Error(`Missing or invalid environment variables: ${missing}`);
}

export const config = parsed.data;
