-- 1. TABELA DE USUÁRIOS
-- Armazena os dados de solicitantes, técnicos e administradores.

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    cpf VARCHAR(11) UNIQUE NOT NULL CHECK (cpf ~ '^[0-9]{11}$'),
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('solicitante', 'tecnico', 'admin')),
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

-- 5. ÍNDICES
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

