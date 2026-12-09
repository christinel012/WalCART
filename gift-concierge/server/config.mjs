// Paths and settings. Secrets come from .env (never committed) or the environment.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const envFile = path.join(ROOT, ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const fromRoot = value => (value ? path.resolve(ROOT, value) : "");

const flag = value => /^(1|true|yes)$/i.test(String(value ?? "").trim());
const number = (value, fallback) => (Number.isFinite(Number(value)) && String(value ?? "").trim() !== "" ? Number(value) : fallback);

export const config = {
  port: Number(process.env.PORT || 8790),
  // Step 12: where to listen (0.0.0.0 in the container) and the secret that signs cookies (from the environment online, so a
  // restart, which empties the database, does not sign everyone out).
  host: process.env.HOST || "127.0.0.1",
  cookieSecret: (process.env.COOKIE_SECRET || "").trim() || null,
  // The public demo (step 12): every sign-in a new account, the whole site behind ACCESS_CODE, daily caps, no indexing.
  publicMode: flag(process.env.PUBLIC_MODE),
  accessCode: (process.env.ACCESS_CODE || "").trim() || null,
  caps: {
    messagesPerAccountPerDay: number(process.env.CAP_MESSAGES_PER_ACCOUNT, 40),
    claudeUsdPerDay: number(process.env.CAP_CLAUDE_USD_PER_DAY, 3),
    walmartCallsPerDay: number(process.env.CAP_WALMART_CALLS_PER_DAY, 4500),
    accountsPerIpPerHour: number(process.env.CAP_ACCOUNTS_PER_IP_HOUR, 30)
  },
  // For checking the calendar's seasonal theme by hand: a fixed "today" (YYYY-MM-DD). Unset: today in Pacific time.
  today: process.env.TODAY || null,
  model: process.env.CLAUDE_MODEL || "claude-haiku-5-5",
  effort: process.env.CLAUDE_EFFORT || "medium",
  // A chat's first run (step 22): measured on real runs, medium effort thought for 25-50 s before presenting and timed
  // out three times in four; low effort finished all three runs in 26-29 s with every rule holding. Chat changes keep `effort`.
  firstEffort: process.env.CLAUDE_FIRST_EFFORT || "low",
  dbFile: fromRoot(process.env.DB_FILE || "data/concierge.sqlite"),
  questionnaireFile: fromRoot(process.env.QUESTIONNAIRE_FILE || "../questionnaire_config.json"),
  trendsFile: fromRoot(process.env.TRENDS_FILE || "data/trends.json"),
  // Prepared demo-story runs, written by scripts/build-story-data.mjs. Kept out of git: it holds Walmart API data.
  storyRunsFile: fromRoot(process.env.STORY_RUNS_FILE || "data/story-runs.json"),
  // Built by scripts/build-demo-data.mjs, also kept out of git: the team's files from GitHub, our Walmart snapshot
  // of every product the examples use, and trend links for products only that snapshot has.
  teamDir: fromRoot(process.env.TEAM_DATA_DIR || "data/team"),
  snapshotFile: fromRoot(process.env.SNAPSHOT_FILE || "data/snapshot.sqlite"),
  trendSupplementFile: fromRoot(process.env.TREND_SUPPLEMENT_FILE || "data/product_trend_mapping_supplement.csv"),
  webDir: path.join(ROOT, "web"),
  walmart: {
    consumerId: (process.env.WALMART_CONSUMER_ID || "").trim(),
    keyVersion: (process.env.WALMART_KEY_VERSION || "").trim(),
    privateKeyFile: fromRoot(process.env.WALMART_PRIVATE_KEY_FILE || ""),
    // Or the key itself as PEM text (step 12; a secret given as an environment variable). A literal backslash-n may
    // stand for each line break.
    privateKey: (process.env.WALMART_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim() || null
  },
  // True when the SDK can find a credential: an API key, an auth token, or an `ant auth login` profile.
  hasClaudeCredential: Boolean(
    process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE
  ),
  limits: { agentTurns: 10, walmartCallsPerRun: 16, runSeconds: 60, dailyWalmartWarning: 4000 }
};

export function loadQuestionnaire() {
  return JSON.parse(fs.readFileSync(config.questionnaireFile, "utf8"));
}
