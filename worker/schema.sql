-- D1 binding: DB. Timestamps are Unix milliseconds. The original issue ID
-- is unique for re-import, but different old issues may have identical text.
CREATE TABLE IF NOT EXISTS blessings (
  id INTEGER PRIMARY KEY,
  text TEXT NOT NULL,
  wish_key TEXT NOT NULL,
  issue_number INTEGER UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS blessings_latest ON blessings(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS blessings_recent_key ON blessings(wish_key, created_at DESC);

-- Short-lived, anonymous admission keys are separate from the public text.
CREATE TABLE IF NOT EXISTS sender_limits (
  bucket TEXT PRIMARY KEY,
  ticket TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS sender_expiry ON sender_limits(expires_at);
