-- Apply once to existing databases; new databases can use schema.sql.
ALTER TABLE tickets
    ADD COLUMN IF NOT EXISTS rating SMALLINT
        CHECK (rating BETWEEN 1 AND 5),
    ADD COLUMN IF NOT EXISTS rating_comment TEXT,
    ADD COLUMN IF NOT EXISTS rated_at TIMESTAMPTZ;
