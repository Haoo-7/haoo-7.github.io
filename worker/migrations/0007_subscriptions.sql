-- AUTOINCREMENT 保证重新订阅时不会复用退订链接中的旧 ID。
CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  lang TEXT NOT NULL CHECK (lang IN ('en', 'zh')),
  confirmed_at INTEGER,
  confirmation_digest TEXT UNIQUE,
  expires_at INTEGER,
  CHECK (
    (confirmed_at IS NULL AND confirmation_digest IS NOT NULL AND expires_at IS NOT NULL)
    OR
    (confirmed_at IS NOT NULL AND confirmation_digest IS NULL AND expires_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS subscriptions_expiry_idx
  ON subscriptions (expires_at) WHERE confirmed_at IS NULL;
