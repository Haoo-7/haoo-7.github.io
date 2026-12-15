-- A post is announced once, even if it is edited, withdrawn or later republished.
CREATE TABLE subscription_posts (
  slug TEXT PRIMARY KEY,
  published_at INTEGER NOT NULL
);
-- Articles that predate email subscriptions must never enter the queue.
INSERT INTO subscription_posts (slug, published_at)
VALUES ('ai-assisted-learning', 0), ('kindle-paperwhite-3', 0);

CREATE TABLE subscription_deliveries (
  subscription_id INTEGER NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  slug TEXT NOT NULL REFERENCES subscription_posts(slug),
  attempts INTEGER NOT NULL DEFAULT 0,
  available_at INTEGER NOT NULL,
  sent_at INTEGER,
  PRIMARY KEY (subscription_id, slug)
);
CREATE INDEX subscription_due ON subscription_deliveries (available_at)
WHERE sent_at IS NULL AND attempts < 5;
