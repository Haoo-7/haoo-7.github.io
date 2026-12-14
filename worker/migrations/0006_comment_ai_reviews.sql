CREATE TABLE comment_ai_reviews (
  comment_id INTEGER PRIMARY KEY REFERENCES comments(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('claimed', 'approve', 'reject', 'unsure', 'error')),
  confidence REAL,
  reason TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1 CHECK (attempts >= 1),
  last_error TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX comments_status_id_idx ON comments(status, id ASC);
