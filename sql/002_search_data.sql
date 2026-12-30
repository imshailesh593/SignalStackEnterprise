-- Search Console data by day, and the detail behind each diagnostic. Safe to run again.
ALTER TABLE diagnostics ADD COLUMN IF NOT EXISTS details JSONB;

CREATE TABLE IF NOT EXISTS search_daily (
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  metric_date DATE NOT NULL,
  dimension TEXT NOT NULL CHECK (dimension IN ('site', 'page', 'query')),
  key TEXT NOT NULL,
  clicks INT NOT NULL DEFAULT 0,
  impressions INT NOT NULL DEFAULT 0,
  position NUMERIC(6,2),
  PRIMARY KEY (property_id, dimension, metric_date, key)
);

CREATE TABLE IF NOT EXISTS site_scores (
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  captured_on DATE NOT NULL,
  score INT NOT NULL,
  pages_checked INT NOT NULL,
  PRIMARY KEY (property_id, captured_on)
);
