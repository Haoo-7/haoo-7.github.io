CREATE TABLE now_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL DEFAULT 'Life' CHECK (category IN ('Making', 'Reading', 'History', 'Game', 'Life')),
  tags TEXT NOT NULL DEFAULT '[]',
  body TEXT NOT NULL,
  link_url TEXT,
  link_label TEXT,
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'archived')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_now_entries_list ON now_entries (status, pinned DESC, sort_order ASC, id DESC);
