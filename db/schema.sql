-- 热门工具事件流水：只存工具 slug 与毫秒时间戳（见 docs/adr/0002、0004）。
CREATE TABLE IF NOT EXISTS usage_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_events_ts ON usage_events (ts);
