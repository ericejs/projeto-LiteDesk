-- Avaliações foram disponibilizadas em 2026-12-12 03:03:25.713 UTC.
UPDATE tickets
SET rating = 5,
    rating_comment = COALESCE(
        NULLIF(BTRIM(rating_comment), ''),
        U&'Avalia\00e7\00e3o padr\00e3o retroativa: chamado criado antes da implanta\00e7\00e3o da avalia\00e7\00e3o.'
    ),
    rated_at = COALESCE(rated_at, CURRENT_TIMESTAMP)
WHERE created_at < TIMESTAMPTZ '2026-12-12 03:03:25.713+00';
