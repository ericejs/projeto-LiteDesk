-- 1. TABELA DE USUÁRIOS
-- Armazena os dados de solicitantes, técnicos, supervisores e administradores.

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    cpf VARCHAR(11) UNIQUE NOT NULL CHECK (cpf ~ '^[0-9]{11}$'),
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('solicitante', 'tecnico', 'supervisor', 'admin')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 2. TABELA DE CHAMADOS
-- Armazena os chamados registrados pelos usuários.

CREATE TABLE tickets (
    id SERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    requester_id INTEGER NOT NULL REFERENCES users(id),
    technician_id INTEGER REFERENCES users(id),

    category VARCHAR(50) NOT NULL 
        CHECK (category IN ('hardware','software', 'rede', 'acesso', 'outros')),

    priority VARCHAR(50) NOT NULL DEFAULT 'media'
        CHECK (priority IN ('baixa', 'media', 'alta')),

    status VARCHAR(50) NOT NULL DEFAULT 'aberto'
        CHECK (status IN ('aberto', 'pendente', 'em_atendimento', 'finalizado')),

-- Campo para registrar a solução final do chamado.
    solution TEXT,
    rating SMALLINT CHECK (rating BETWEEN 1 AND 5),
    rating_comment TEXT,
    rated_at TIMESTAMPTZ,
    assume_sla_due_at TIMESTAMPTZ,
    finish_sla_due_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMPTZ
);

-- 3. TABELA DE HISTÓRICO
-- Registra as atualizações realizadas em cada chamado.

CREATE TABLE ticket_updates (
    id SERIAL PRIMARY KEY,
    ticket_id INTEGER NOT NULL REFERENCES tickets(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 4. FOTOS ANEXADAS A UM CHAMADO OU A UMA OCORRÊNCIA
-- Os arquivos ficam no Supabase Storage; esta tabela guarda os metadados.
CREATE TABLE ticket_attachments (
    id SERIAL PRIMARY KEY,
    ticket_update_id INTEGER NOT NULL REFERENCES ticket_updates(id) ON DELETE CASCADE,
    storage_name VARCHAR(100) UNIQUE NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(50) NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
    file_size INTEGER NOT NULL CHECK (file_size > 0 AND file_size <= 5242880),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_ticket_attachments_update
ON ticket_attachments(ticket_update_id);

CREATE INDEX idx_ticket_updates_ticket_message_created
ON ticket_updates(ticket_id, message, created_at);

-- 5. NOTIFICAÇÕES INTERNAS, individuais por usuário.
CREATE TABLE notifications (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ticket_id INTEGER REFERENCES tickets(id) ON DELETE SET NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    dedupe_key VARCHAR(200) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMPTZ,
    UNIQUE (user_id, dedupe_key)
);

CREATE INDEX idx_notifications_user_created
ON notifications(user_id, created_at DESC);

CREATE INDEX idx_notifications_user_unread
ON notifications(user_id, read_at);

-- 6. FILA DE E-MAILS ENVIADOS QUANDO UM CHAMADO É FINALIZADO.
CREATE TABLE ticket_completion_email_outbox (
    id BIGSERIAL PRIMARY KEY,
    ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    completion_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    locked_until TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (ticket_id, user_id, completion_at)
);

CREATE INDEX idx_ticket_completion_email_pending
ON ticket_completion_email_outbox(next_attempt_at)
WHERE sent_at IS NULL;

-- 7. ÍNDICES
-- Melhoram o desempenho de consultas frequentes.
/*

CREATE INDEX idx_tickets_requester
ON tickets(requester_id);

CREATE INDEX idx_tickets_technician
ON tickets(technician_id);

CREATE INDEX idx_tickets_status
ON tickets(status);

CREATE INDEX idx_ticket_updates_ticket
ON ticket_updates(ticket_id);

CREATE INDEX idx_users_role
ON users(role);

*/

