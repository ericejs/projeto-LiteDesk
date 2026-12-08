-- Apply once to existing databases to speed up first-response report lookups.
CREATE INDEX IF NOT EXISTS idx_ticket_updates_ticket_message_created
ON ticket_updates(ticket_id, message, created_at);
