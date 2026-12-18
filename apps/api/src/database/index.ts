import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type Database = DatabaseSync;

export function openDatabase(path: string): Database {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS ideas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      cover_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      hidden INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS idea_votes (
      idea_id INTEGER NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
      visitor_id TEXT NOT NULL,
      PRIMARY KEY (idea_id, visitor_id)
    );
    CREATE TABLE IF NOT EXISTS vote_key (
      id INTEGER PRIMARY KEY CHECK(id=1), secret BLOB NOT NULL
    );
    INSERT OR IGNORE INTO vote_key VALUES(1, randomblob(32));
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PLANNING',
      category TEXT NOT NULL,
      planned_date TEXT,
      end_date TEXT,
      start_time TEXT,
      end_time TEXT,
      general_location TEXT NOT NULL,
      place_type TEXT NOT NULL DEFAULT 'SCHOOL',
      cover_url TEXT,
      materials TEXT NOT NULL DEFAULT '',
      idea_id INTEGER REFERENCES ideas(id) ON DELETE SET NULL,
      hidden INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS event_going (
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      visitor_id TEXT NOT NULL,
      PRIMARY KEY (event_id, visitor_id)
    );
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      cover_url TEXT,
      hidden INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cover_uploads (
      id TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS onboarding_owners (
      schema_version TEXT NOT NULL, token_hash TEXT NOT NULL,
      issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
      PRIMARY KEY(schema_version, token_hash)
    );
    CREATE INDEX IF NOT EXISTS onboarding_owner_expiry ON onboarding_owners(expires_at);
    CREATE TABLE IF NOT EXISTS onboarding_responses (
      id TEXT PRIMARY KEY, schema_version TEXT NOT NULL, token_hash TEXT NOT NULL,
      answers_json TEXT NOT NULL CHECK(json_valid(answers_json)),
      revision INTEGER NOT NULL CHECK(revision >= 1), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
      name TEXT, contact_channel TEXT, contact_value TEXT, permission_at INTEGER, permission_version TEXT,
      UNIQUE(schema_version, token_hash),
      FOREIGN KEY(schema_version, token_hash) REFERENCES onboarding_owners(schema_version, token_hash) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS onboarding_response_period ON onboarding_responses(schema_version, updated_at, id);
    CREATE TABLE IF NOT EXISTS onboarding_submissions (
      schema_version TEXT NOT NULL, token_hash TEXT NOT NULL, submission_id TEXT NOT NULL,
      digest TEXT NOT NULL, response_id TEXT NOT NULL REFERENCES onboarding_responses(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL, confirmed_at INTEGER NOT NULL,
      PRIMARY KEY(schema_version, token_hash, submission_id),
      FOREIGN KEY(schema_version, token_hash) REFERENCES onboarding_owners(schema_version, token_hash) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS onboarding_runs (
      schema_version TEXT NOT NULL, run_hash TEXT NOT NULL, started_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
      PRIMARY KEY(schema_version, run_hash)
    );
    CREATE INDEX IF NOT EXISTS onboarding_run_expiry ON onboarding_runs(expires_at);
    CREATE INDEX IF NOT EXISTS onboarding_run_cohort ON onboarding_runs(schema_version, started_at);
    CREATE TABLE IF NOT EXISTS onboarding_run_events (
      schema_version TEXT NOT NULL, run_hash TEXT NOT NULL, event_type TEXT NOT NULL, step_id TEXT NOT NULL,
      PRIMARY KEY(schema_version, run_hash, event_type, step_id),
      FOREIGN KEY(schema_version, run_hash) REFERENCES onboarding_runs(schema_version, run_hash) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS onboarding_daily (
      cohort_day TEXT NOT NULL, schema_version TEXT NOT NULL, event_type TEXT NOT NULL, step_id TEXT NOT NULL, count INTEGER NOT NULL,
      PRIMARY KEY(cohort_day, schema_version, event_type, step_id)
    );
    CREATE INDEX IF NOT EXISTS onboarding_daily_cohort ON onboarding_daily(schema_version, cohort_day, event_type, step_id);
  `);
  const ideaColumns = db.prepare('PRAGMA table_info(ideas)').all() as { name: string }[];
  if (!ideaColumns.some(column => column.name === 'cover_url')) db.exec('ALTER TABLE ideas ADD COLUMN cover_url TEXT');
  // Legacy votes have no recoverable IP/UA. Keep their cookie ownership and totals.
  const voteColumns = db.prepare('PRAGMA table_info(idea_votes)').all();
  if (!voteColumns.some(column => column.name === 'voter_hash')) db.exec('ALTER TABLE idea_votes ADD COLUMN voter_hash TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idea_voter_hash ON idea_votes(idea_id, voter_hash)');
  return db;
}
