// REPOSITORIES acessam o banco de dados.
// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS

import "dotenv/config"
import { neon } from "@neondatabase/serverless"

const dataBaseUrl = process.env.DATABASE_URL

if (!dataBaseUrl) {
    throw new Error("DATABASE_URL não foi encontrado no arquivo .env")
}

const db = neon(dataBaseUrl)

const ticketsRepository = {

    // ===== CHAMADOS =====

    // Lista todos os chamados, com o nome do solicitante e do técnico
    async get() {
        return await db`
            SELECT t.*, r.name AS requester_name, tec.name AS technician_name
            FROM tickets t
            JOIN users r ON r.id = t.requester_id
            LEFT JOIN users tec ON tec.id = t.technician_id
            ORDER BY t.created_at DESC
        `
    },

    // Lista só os chamados abertos por um solicitante
    async getByRequester(requesterId) {
        return await db`
            SELECT t.*, r.name AS requester_name, tec.name AS technician_name
            FROM tickets t
            JOIN users r ON r.id = t.requester_id
            LEFT JOIN users tec ON tec.id = t.technician_id
            WHERE t.requester_id = ${requesterId}
            ORDER BY t.created_at DESC
        `
    },

    // Lista os chamados que o técnico pode ver:
    // os que ele assumiu, os que ele abriu e os abertos sem técnico
    async getForTechnician(technicianId) {
        return await db`
            SELECT t.*, r.name AS requester_name, tec.name AS technician_name
            FROM tickets t
            JOIN users r ON r.id = t.requester_id
            LEFT JOIN users tec ON tec.id = t.technician_id
            WHERE t.technician_id = ${technicianId}
               OR t.requester_id = ${technicianId}
               OR (t.technician_id IS NULL AND t.status = 'aberto')
            ORDER BY t.created_at DESC
        `
    },

    // Busca um chamado pelo id
    async getById(id) {
        const chamados = await db`
            SELECT t.*, r.name AS requester_name, tec.name AS technician_name
            FROM tickets t
            JOIN users r ON r.id = t.requester_id
            LEFT JOIN users tec ON tec.id = t.technician_id
            WHERE t.id = ${id}
        `
        return chamados[0]
    },

    // Cria um chamado novo (status começa como 'aberto' pelo DEFAULT do banco)
    async post(title, description, category, priority, requesterId) {
        const chamados = await db`
            INSERT INTO tickets (title, description, category, priority, requester_id)
            VALUES (${title}, ${description}, ${category}, ${priority}, ${requesterId})
            RETURNING *
        `
        return chamados[0]
    },

    // Altera status e prioridade
    async put(id, status, priority, finishedAt) {
        const chamados = await db`
            UPDATE tickets
            SET
                status = ${status},
                priority = ${priority},
                finished_at = ${finishedAt},
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ${id}
            RETURNING *
        `
        return chamados[0]
    },

    // Técnico assume o chamado
    async assume(id, technicianId) {
        const chamados = await db`
            UPDATE tickets
            SET
                technician_id = ${technicianId},
                status = 'em_atendimento',
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ${id}
            RETURNING *
        `
        return chamados[0]
    },

    // Registra a solução e finaliza o chamado
    async putSolution(id, solution) {
        const chamados = await db`
            UPDATE tickets
            SET
                solution = ${solution},
                status = 'finalizado',
                finished_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ${id}
            RETURNING *
        `
        return chamados[0]
    },

        // Solicitante reabre um chamado finalizado
    async reopen(id) {
        const chamados = await db`
            UPDATE tickets
            SET
                status = 'aberto',
                finished_at = NULL,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ${id}
            RETURNING *
        `
        return chamados[0]
    },

    // ===== HISTÓRICO =====

    // Lista o histórico de um chamado, com o nome de quem escreveu
    async getUpdates(ticketId) {
        return await db`
            SELECT h.id, h.message, h.created_at, u.name AS author_name,
                   COALESCE((
                       SELECT json_agg(json_build_object(
                           'id', a.id,
                           'original_name', a.original_name,
                           'content_type', a.content_type
                       ))
                       FROM ticket_attachments a
                       WHERE a.ticket_update_id = h.id
                   ), '[]'::json) AS attachments
            FROM ticket_updates h
            JOIN users u ON u.id = h.user_id
            WHERE h.ticket_id = ${ticketId}
            ORDER BY h.created_at
        `
    },

    // Adiciona uma mensagem ao histórico
    async postUpdate(ticketId, userId, message) {
        const historico = await db`
            INSERT INTO ticket_updates (ticket_id, user_id, message)
            VALUES (${ticketId}, ${userId}, ${message})
            RETURNING *
        `
        return historico[0]
    },

    // Abre chamado, registra o histórico inicial e associa as imagens em uma operação
    async postWithAttachments(title, description, category, priority, requesterId, attachments) {
        const metadados = JSON.stringify(attachments)
        const chamados = await db`
            WITH novo_chamado AS (
                INSERT INTO tickets (title, description, category, priority, requester_id)
                VALUES (${title}, ${description}, ${category}, ${priority}, ${requesterId})
                RETURNING *
            ),
            historico_inicial AS (
                INSERT INTO ticket_updates (ticket_id, user_id, message)
                SELECT id, ${requesterId}, 'Chamado aberto.'
                FROM novo_chamado
                RETURNING id
            ),
            anexos_inseridos AS (
                INSERT INTO ticket_attachments
                    (ticket_update_id, storage_name, original_name, content_type, file_size)
                SELECT historico_inicial.id, anexo.storage_name, anexo.original_name,
                       anexo.content_type, anexo.file_size
                FROM historico_inicial
                CROSS JOIN jsonb_to_recordset(${metadados}::jsonb) AS anexo(
                    storage_name text,
                    original_name text,
                    content_type text,
                    file_size integer
                )
                RETURNING id
            )
            SELECT novo_chamado.* FROM novo_chamado
        `
        return chamados[0]
    },

    // Registra uma ocorrência e associa as imagens à entrada correspondente do histórico
    async postUpdateWithAttachments(ticketId, userId, message, attachments) {
        const metadados = JSON.stringify(attachments)
        const historico = await db`
            WITH nova_ocorrencia AS (
                INSERT INTO ticket_updates (ticket_id, user_id, message)
                VALUES (${ticketId}, ${userId}, ${message})
                RETURNING *
            ),
            anexos_inseridos AS (
                INSERT INTO ticket_attachments
                    (ticket_update_id, storage_name, original_name, content_type, file_size)
                SELECT nova_ocorrencia.id, anexo.storage_name, anexo.original_name,
                       anexo.content_type, anexo.file_size
                FROM nova_ocorrencia
                CROSS JOIN jsonb_to_recordset(${metadados}::jsonb) AS anexo(
                    storage_name text,
                    original_name text,
                    content_type text,
                    file_size integer
                )
                RETURNING id
            )
            SELECT nova_ocorrencia.* FROM nova_ocorrencia
        `
        return historico[0]
    },

    // Busca um anexo garantindo que pertence ao chamado autorizado
    async getAttachmentById(ticketId, attachmentId) {
        const anexos = await db`
            SELECT a.id, a.storage_name, a.original_name, a.content_type
            FROM ticket_attachments a
            JOIN ticket_updates h ON h.id = a.ticket_update_id
            WHERE h.ticket_id = ${ticketId} AND a.id = ${attachmentId}
        `
        return anexos[0]
    }
}

export default ticketsRepository