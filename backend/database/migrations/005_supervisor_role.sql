-- Apply once to existing databases; new databases can use schema.sql.
ALTER TABLE users
    DROP CONSTRAINT IF EXISTS users_role_check,
    ADD CONSTRAINT users_role_check
        CHECK (role IN ('solicitante', 'tecnico', 'supervisor', 'admin'));
