CREATE TABLE IF NOT EXISTS ticket_completion_email_outbox (
    id BIGSERIAL PRIMARY KEY,
    ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    completion_at TIMESTAMPTZ,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    locked_until TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE ticket_completion_email_outbox
ADD COLUMN IF NOT EXISTS completion_at TIMESTAMPTZ;

UPDATE ticket_completion_email_outbox
SET completion_at = created_at
WHERE completion_at IS NULL;

ALTER TABLE ticket_completion_email_outbox
ALTER COLUMN completion_at SET NOT NULL;

ALTER TABLE ticket_completion_email_outbox
DROP CONSTRAINT IF EXISTS ticket_completion_email_outbox_ticket_id_user_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_completion_email_event_unique
ON ticket_completion_email_outbox(ticket_id, user_id, completion_at);

CREATE INDEX IF NOT EXISTS idx_ticket_completion_email_pending
ON ticket_completion_email_outbox(next_attempt_at)
WHERE sent_at IS NULL;
