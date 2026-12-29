-- 留言板建表 SQL —— 在 Cloudflare D1 控制台执行
-- 新库可重复执行。旧库请通过 D1 migrations apply 应用 0002。

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '匿名',
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  ip TEXT,
  -- 历史数据及回退后旧版 Worker 写入的来信均不补发。
  notify_status TEXT NOT NULL DEFAULT 'legacy',
  notify_attempts INTEGER NOT NULL DEFAULT 0,
  notify_last_error TEXT,
  notify_updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_ip ON messages(ip);
