ALTER TABLE chat_conversations
  ADD COLUMN IF NOT EXISTS customer_last_read_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS staff_last_read_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS chat_messages_unread_idx
  ON chat_messages (conversation_id, sender_type, created_at);
