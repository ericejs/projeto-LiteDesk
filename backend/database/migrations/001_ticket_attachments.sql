-- Apply once to an existing database; new databases can use schema.sql.
CREATE TABLE IF NOT EXISTS ticket_attachments (
    id SERIAL PRIMARY KEY,
    ticket_update_id INTEGER NOT NULL REFERENCES ticket_updates(id) ON DELETE CASCADE,
    storage_name VARCHAR(100) UNIQUE NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(50) NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
    file_size INTEGER NOT NULL CHECK (file_size > 0 AND file_size <= 5242880),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ticket_attachments_update
ON ticket_attachments(ticket_update_id);
