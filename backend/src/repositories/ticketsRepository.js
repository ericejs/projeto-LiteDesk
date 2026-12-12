// REPOSITORIES acessam o banco de dados.
// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS

import "../loadEnv.js"
import { neon } from "@neondatabase/serverless"
import { ehAdminOuSupervisor } from "../services/rolePermissions.js"
import { calcularPrazosSla } from "../services/slaService.js"
import { completionEmailsEnabled } from "../featureFlags.js"

export const MARCADOR_RELATORIO_TROUBLESHOOT = "[[LITEDESK_REPORT_TROUBLESHOOT]] "

const dataBaseUrl = process.env.DATABASE_URL

if (!dataBaseUrl) {
    throw new Error("DATABASE_URL não foi encontrado no arquivo .env")
}

const db = neon(dataBaseUrl)

async function atualizarStatusChamado(id, status, priority, finishedAt) {
    if (completionEmailsEnabled) {
        const chamados = await db`
            WITH atualizado AS (
                UPDATE tickets
                SET
                    status = ${status},
                    priority = ${priority},
                    finished_at = ${finishedAt},
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ${id}
                RETURNING *
            ),
            notificacao_solicitante AS (
                INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
                SELECT requester_id, id, 'ticket_finished', 'Chamado finalizado',
                       'O chamado #' || lpad(id::text, 4, '0') || ' foi finalizado.',
                       'ticket:' || id || ':finished:' || to_char(finished_at, 'YYYYMMDDHH24MISSMS')
                FROM atualizado
                WHERE status = 'finalizado' AND finished_at IS NOT NULL
                ON CONFLICT (user_id, dedupe_key) DO NOTHING
                RETURNING id
            ),
            emails_enfileirados AS (
                INSERT INTO ticket_completion_email_outbox (ticket_id, user_id, completion_at)
                SELECT destinatarios.ticket_id, destinatarios.user_id, destinatarios.completion_at
                FROM (
                    SELECT id AS ticket_id, requester_id AS user_id, finished_at AS completion_at
                    FROM atualizado
                    WHERE status = 'finalizado' AND finished_at IS NOT NULL
                    UNION
                    SELECT id, technician_id, finished_at
                    FROM atualizado
                    WHERE status = 'finalizado' AND finished_at IS NOT NULL AND technician_id IS NOT NULL
                ) AS destinatarios
                ON CONFLICT (ticket_id, user_id, completion_at) DO NOTHING
                RETURNING id
            )
            SELECT atualizado.*,
                   (SELECT count(*)::integer FROM emails_enfileirados) AS email_recipients_queued
            FROM atualizado
        `
        return chamados[0]
    }

    const chamados = await db`
        WITH atualizado AS (
            UPDATE tickets
            SET
                status = ${status},
                priority = ${priority},
                finished_at = ${finishedAt},
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ${id}
            RETURNING *
        ),
        notificacao_solicitante AS (
            INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
            SELECT requester_id, id, 'ticket_finished', 'Chamado finalizado',
                   'O chamado #' || lpad(id::text, 4, '0') || ' foi finalizado.',
                   'ticket:' || id || ':finished:' || to_char(finished_at, 'YYYYMMDDHH24MISSMS')
            FROM atualizado
            WHERE status = 'finalizado' AND finished_at IS NOT NULL
            ON CONFLICT (user_id, dedupe_key) DO NOTHING
            RETURNING id
        )
        SELECT atualizado.*, 0::integer AS email_recipients_queued
        FROM atualizado
    `
    return chamados[0]
}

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

    // Dados autorizados para relatórios, incluindo a primeira assunção registrada.
    async getReportData(role, userId) {
        const isAdmin = ehAdminOuSupervisor(role)
        const isTechnician = role === "tecnico"
        return await db`
            SELECT t.*, r.name AS requester_name, tec.name AS technician_name,
                   (
                       SELECT MIN(h.created_at)
                       FROM ticket_updates h
                       WHERE h.ticket_id = t.id
                         AND h.message = 'Assumiu o chamado.'
                   ) AS first_response_at,
                   (
                       SELECT substring(h.message FROM char_length('[[LITEDESK_REPORT_TROUBLESHOOT]] ') + 1)
                       FROM ticket_updates h
                       WHERE h.ticket_id = t.id
                         AND left(h.message, char_length('[[LITEDESK_REPORT_TROUBLESHOOT]] ')) = '[[LITEDESK_REPORT_TROUBLESHOOT]] '
                       ORDER BY h.created_at DESC
                       LIMIT 1
                   ) AS troubleshoot_report
            FROM tickets t
            JOIN users r ON r.id = t.requester_id
            LEFT JOIN users tec ON tec.id = t.technician_id
            WHERE ${isAdmin}
               OR t.requester_id = ${userId}
               OR (
                    ${isTechnician}
                    AND (
                        t.technician_id = ${userId}
                        OR (t.technician_id IS NULL AND t.status = 'aberto')
                    )
               )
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

    // Relatório completo de finalização, limitado ao solicitante ou técnico destinatário.
    async getCompletionEmailReport(id, userId) {
        const chamados = await db`
            SELECT t.*,
                   solicitante.name AS requester_name,
                   solicitante.email AS requester_email,
                   tecnico.name AS technician_name,
                   tecnico.email AS technician_email,
                   destinatario.name AS recipient_name,
                   destinatario.email AS recipient_email,
                   (
                       SELECT MIN(h.created_at)
                       FROM ticket_updates h
                       WHERE h.ticket_id = t.id
                         AND h.message = 'Assumiu o chamado.'
                   ) AS first_response_at,
                   (
                       SELECT substring(h.message FROM char_length(${MARCADOR_RELATORIO_TROUBLESHOOT}) + 1)
                       FROM ticket_updates h
                       WHERE h.ticket_id = t.id
                         AND left(h.message, char_length(${MARCADOR_RELATORIO_TROUBLESHOOT})) = ${MARCADOR_RELATORIO_TROUBLESHOOT}
                       ORDER BY h.created_at DESC
                       LIMIT 1
                   ) AS troubleshoot_report
            FROM tickets t
            JOIN users solicitante ON solicitante.id = t.requester_id
            LEFT JOIN users tecnico ON tecnico.id = t.technician_id
            JOIN users destinatario ON destinatario.id = ${userId}
            WHERE t.id = ${id}
              AND t.status = 'finalizado'
              AND (t.requester_id = ${userId} OR t.technician_id = ${userId})
        `
        return chamados[0]
    },

    // Cria um chamado novo (status começa como 'aberto' pelo DEFAULT do banco)
    async post(title, description, category, priority, requesterId, prazosSla) {
        const chamados = await db`
            WITH novo_chamado AS (
                INSERT INTO tickets
                    (title, description, category, priority, requester_id, assume_sla_due_at, finish_sla_due_at)
                VALUES
                    (${title}, ${description}, ${category}, ${priority}, ${requesterId},
                     ${prazosSla.assume_sla_due_at}, ${prazosSla.finish_sla_due_at})
                RETURNING *
            ),
            historico_inicial AS (
                INSERT INTO ticket_updates (ticket_id, user_id, message)
                SELECT id, ${requesterId}, 'Chamado aberto.'
                FROM novo_chamado
                RETURNING id
            ),
            notificacoes_tecnicos AS (
                INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
                SELECT tecnico.id, novo_chamado.id, 'new_ticket', 'Novo chamado disponível',
                       'O chamado #' || lpad(novo_chamado.id::text, 4, '0') || ' foi aberto: ' || novo_chamado.title,
                       'ticket:' || novo_chamado.id || ':new'
                FROM novo_chamado
                JOIN users tecnico ON tecnico.role = 'tecnico' AND tecnico.active = TRUE
                ON CONFLICT (user_id, dedupe_key) DO NOTHING
                RETURNING id
            )
            SELECT novo_chamado.* FROM novo_chamado
        `
        return chamados[0]
    },

    // Altera status e prioridade
    async put(id, status, priority, finishedAt) {
        return atualizarStatusChamado(id, status, priority, finishedAt)
    },

    // Altera o status sem tocar na prioridade (para atualizações do técnico).
    async putStatus(id, status, priority, finishedAt) {
        return atualizarStatusChamado(id, status, priority, finishedAt)
    },

    // Técnico assume o chamado
    async assume(id, technicianId) {
        const chamados = await db`
            WITH chamado_assumido AS (
                UPDATE tickets
                SET
                    technician_id = ${technicianId},
                    status = 'em_atendimento',
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ${id}
                  AND status <> 'finalizado'
                  AND (technician_id IS NULL OR technician_id = ${technicianId})
                RETURNING *
            ), historico AS (
                INSERT INTO ticket_updates (ticket_id, user_id, message)
                SELECT id, ${technicianId}, 'Assumiu o chamado.'
                FROM chamado_assumido
                RETURNING ticket_id
            ), notificacao_solicitante AS (
                INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
                SELECT chamado_assumido.requester_id, chamado_assumido.id,
                       'ticket_assumed', 'Chamado assumido',
                       'O chamado #' || lpad(chamado_assumido.id::text, 4, '0') ||
                       ' foi assumido por ' || tecnico.name || '.',
                       'ticket:' || chamado_assumido.id || ':assumed'
                FROM chamado_assumido
                JOIN users tecnico ON tecnico.id = chamado_assumido.technician_id
                ON CONFLICT (user_id, dedupe_key) DO NOTHING
                RETURNING id
            )
            SELECT chamado_assumido.*
            FROM chamado_assumido
            JOIN historico ON historico.ticket_id = chamado_assumido.id
        `
        return chamados[0]
    },

    // O técnico responsável devolve o chamado à fila, sem alterar os prazos SLA.
    async abandon(id, technicianId) {
        const chamados = await db`
            WITH chamado_abandonado AS (
                UPDATE tickets
                SET
                    technician_id = NULL,
                    status = 'aberto',
                    finished_at = NULL,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ${id}
                  AND technician_id = ${technicianId}
                  AND status <> 'finalizado'
                RETURNING *
            ),
            historico AS (
                INSERT INTO ticket_updates (ticket_id, user_id, message)
                SELECT id, ${technicianId}, 'Técnico abandonou o chamado; retornou para a fila de atendimento.'
                FROM chamado_abandonado
                RETURNING ticket_id
            ),
            notificacoes_tecnicos AS (
                INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
                SELECT tecnico.id,
                       chamado_abandonado.id,
                       'ticket_abandoned',
                       'Chamado abandonado; precisa ser assumido',
                       'O técnico ' || abandonador.name || ' abandonou o chamado #' ||
                       lpad(chamado_abandonado.id::text, 4, '0') ||
                       '. O chamado está aberto e precisa ser assumido por outro técnico.',
                       'ticket:' || chamado_abandonado.id || ':abandoned:' ||
                       to_char(chamado_abandonado.updated_at, 'YYYYMMDDHH24MISSUS')
                FROM chamado_abandonado
                JOIN users abandonador ON abandonador.id = ${technicianId}
                JOIN users tecnico
                  ON tecnico.role = 'tecnico'
                 AND tecnico.active = TRUE
                 AND tecnico.id <> ${technicianId}
                ON CONFLICT (user_id, dedupe_key) DO NOTHING
                RETURNING id
            )
            SELECT chamado_abandonado.*
            FROM chamado_abandonado
            JOIN historico ON historico.ticket_id = chamado_abandonado.id
        `
        return chamados[0]
    },

    // O supervisor devolve um chamado atribuído à fila, sem alterar os prazos SLA.
    async unassign(id, supervisorId) {
        const chamados = await db`
            WITH chamado_desatribuido AS (
                UPDATE tickets
                SET
                    technician_id = NULL,
                    status = 'aberto',
                    finished_at = NULL,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ${id}
                  AND technician_id IS NOT NULL
                  AND status <> 'finalizado'
                RETURNING *
            ),
            historico AS (
                INSERT INTO ticket_updates (ticket_id, user_id, message)
                SELECT id, ${supervisorId}, 'Supervisor desatribuiu o chamado; retornou para a fila de atendimento.'
                FROM chamado_desatribuido
                RETURNING ticket_id
            )
            SELECT chamado_desatribuido.*
            FROM chamado_desatribuido
            JOIN historico ON historico.ticket_id = chamado_desatribuido.id
        `
        return chamados[0]
    },

    // Registra a solução e finaliza o chamado
    async putSolution(id, solution) {
        const chamados = await db`
            WITH atualizado AS (
                UPDATE tickets
                SET
                    solution = ${solution},
                    status = 'finalizado',
                    finished_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ${id}
                RETURNING *
            ),
            notificacao_solicitante AS (
                INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
                SELECT requester_id, id, 'ticket_finished', 'Chamado finalizado',
                       'O chamado #' || lpad(id::text, 4, '0') || ' foi finalizado.',
                       'ticket:' || id || ':finished:' || to_char(finished_at, 'YYYYMMDDHH24MISSMS')
                FROM atualizado
                WHERE finished_at IS NOT NULL
                ON CONFLICT (user_id, dedupe_key) DO NOTHING
                RETURNING id
            ),
            emails_enfileirados AS (
                INSERT INTO ticket_completion_email_outbox (ticket_id, user_id, completion_at)
                SELECT destinatarios.ticket_id, destinatarios.user_id, destinatarios.completion_at
                FROM (
                    SELECT id AS ticket_id, requester_id AS user_id, finished_at AS completion_at
                    FROM atualizado
                    UNION
                    SELECT id, technician_id, finished_at
                    FROM atualizado
                    WHERE technician_id IS NOT NULL
                ) AS destinatarios
                ON CONFLICT (ticket_id, user_id, completion_at) DO NOTHING
                RETURNING id
            )
            SELECT atualizado.*,
                   (SELECT count(*)::integer FROM emails_enfileirados) AS email_recipients_queued
            FROM atualizado
        `
        return chamados[0]
    },

    // O solicitante pode avaliar uma única vez um chamado finalizado.
    async rate(id, requesterId, rating, comment) {
        const chamados = await db`
            WITH avaliado AS (
                UPDATE tickets
                SET
                    rating = ${rating},
                    rating_comment = ${comment},
                    rated_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ${id}
                  AND requester_id = ${requesterId}
                  AND technician_id IS NOT NULL
                  AND status = 'finalizado'
                  AND rating IS NULL
                RETURNING *
            ),
            notificacoes_supervisores AS (
                INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
                SELECT supervisor.id, avaliado.id, 'low_rating', 'Avaliação baixa recebida',
                       'O chamado #' || lpad(avaliado.id::text, 4, '0') || ' recebeu nota ' ||
                       avaliado.rating || ' de 5. Comentário: ' ||
                       COALESCE(NULLIF(avaliado.rating_comment, ''), 'O solicitante não deixou comentário.'),
                       'ticket:' || avaliado.id || ':low-rating'
                FROM avaliado
                JOIN users supervisor ON supervisor.role = 'supervisor' AND supervisor.active = TRUE
                WHERE avaliado.rating < 2
                ON CONFLICT (user_id, dedupe_key) DO NOTHING
                RETURNING id
            )
            SELECT avaliado.* FROM avaliado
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
            SELECT h.id,
                   CASE
                       WHEN left(h.message, char_length('[[LITEDESK_REPORT_TROUBLESHOOT]] ')) = '[[LITEDESK_REPORT_TROUBLESHOOT]] '
                       THEN substring(h.message FROM char_length('[[LITEDESK_REPORT_TROUBLESHOOT]] ') + 1)
                       ELSE h.message
                   END AS message,
                   CASE
                       WHEN left(h.message, char_length('[[LITEDESK_REPORT_TROUBLESHOOT]] ')) = '[[LITEDESK_REPORT_TROUBLESHOOT]] '
                       THEN 'ocorrencia'
                       ELSE 'comentario'
                   END AS kind,
                   h.created_at, u.id AS author_id, u.name AS author_name,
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
    async postUpdate(ticketId, userId, message, kind = "comentario") {
        const mensagemSalva = kind === "ocorrencia"
            ? `${MARCADOR_RELATORIO_TROUBLESHOOT}${message}`
            : message
        const historico = await db`
            INSERT INTO ticket_updates (ticket_id, user_id, message)
            VALUES (${ticketId}, ${userId}, ${mensagemSalva})
            RETURNING *
        `
        return historico[0]
    },

    async hasOccurrence(ticketId, technicianId) {
        const resultado = await db`
            SELECT EXISTS (
                SELECT 1
                FROM ticket_updates
                WHERE ticket_id = ${ticketId}
                  AND user_id = ${technicianId}
                  AND left(message, char_length('[[LITEDESK_REPORT_TROUBLESHOOT]] ')) = '[[LITEDESK_REPORT_TROUBLESHOOT]] '
                  AND char_length(btrim(substring(message FROM char_length('[[LITEDESK_REPORT_TROUBLESHOOT]] ') + 1))) >= 10
            ) AS has_occurrence
        `
        return resultado[0].has_occurrence
    },

    // Abre chamado, registra o histórico inicial e associa as imagens em uma operação
    async postWithAttachments(title, description, category, priority, requesterId, attachments, prazosSla) {
        const metadados = JSON.stringify(attachments)
        const chamados = await db`
            WITH novo_chamado AS (
                INSERT INTO tickets
                    (title, description, category, priority, requester_id, assume_sla_due_at, finish_sla_due_at)
                VALUES (${title}, ${description}, ${category}, ${priority}, ${requesterId},
                        ${prazosSla.assume_sla_due_at}, ${prazosSla.finish_sla_due_at})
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
            ),
            notificacoes_tecnicos AS (
                INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
                SELECT tecnico.id, novo_chamado.id, 'new_ticket', 'Novo chamado disponível',
                       'O chamado #' || lpad(novo_chamado.id::text, 4, '0') || ' foi aberto: ' || novo_chamado.title,
                       'ticket:' || novo_chamado.id || ':new'
                FROM novo_chamado
                JOIN users tecnico ON tecnico.role = 'tecnico' AND tecnico.active = TRUE
                ON CONFLICT (user_id, dedupe_key) DO NOTHING
                RETURNING id
            )
            SELECT novo_chamado.* FROM novo_chamado
        `
        return chamados[0]
    },

    // Registra uma ocorrência e associa as imagens à entrada correspondente do histórico
    async postUpdateWithAttachments(ticketId, userId, message, attachments) {
        const metadados = JSON.stringify(attachments)
        const mensagemSalva = `${MARCADOR_RELATORIO_TROUBLESHOOT}${message}`
        const historico = await db`
            WITH nova_ocorrencia AS (
                INSERT INTO ticket_updates (ticket_id, user_id, message)
                VALUES (${ticketId}, ${userId}, ${mensagemSalva})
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
