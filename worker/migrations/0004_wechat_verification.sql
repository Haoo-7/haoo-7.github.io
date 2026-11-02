CREATE TABLE IF NOT EXISTS wechat_verification_challenges (
  challenge_digest TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  identity_hmac TEXT,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS wechat_challenges_code_expires_idx
  ON wechat_verification_challenges (code, expires_at);

CREATE INDEX IF NOT EXISTS wechat_challenges_visitor_created_idx
  ON wechat_verification_challenges (visitor_id, created_at);

CREATE INDEX IF NOT EXISTS wechat_challenges_expires_idx
  ON wechat_verification_challenges (expires_at);
