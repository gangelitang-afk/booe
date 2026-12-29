-- Existing v1 D1 only. Apply once with the D1 migrations ledger.
-- Legacy writers (including rollback) do not track delivery. Never replay them.
ALTER TABLE messages ADD COLUMN notify_status TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE messages ADD COLUMN notify_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE messages ADD COLUMN notify_last_error TEXT;
ALTER TABLE messages ADD COLUMN notify_updated_at TEXT;
