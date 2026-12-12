import "../loadEnv.js"
import { neon } from "@neondatabase/serverless"
import { calcularPrazosSla } from "../services/slaService.js"

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
    throw new Error("DATABASE_URL não foi encontrado no arquivo .env")
}

const db = neon(databaseUrl)

const notificationsRepository = {
    async getForUser(userId) {
        return await db`
            SELECT id, ticket_id, type, title, message, created_at, read_at
            FROM notifications
            WHERE user_id = ${userId}
            ORDER BY created_at DESC
            LIMIT 100
        `
    },

    async getUnreadCount(userId) {
        const result = await db`
            SELECT count(*)::integer AS count
            FROM notifications
            WHERE user_id = ${userId} AND read_at IS NULL
        `
        return result[0].count
    },

    async markRead(userId, notificationId) {
        const result = await db`
            UPDATE notifications
            SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
            WHERE id = ${notificationId} AND user_id = ${userId}
            RETURNING id, ticket_id, type, title, message, created_at, read_at
        `
        return result[0]
    },

    async markAllRead(userId) {
        const result = await db`
            UPDATE notifications
            SET read_at = CURRENT_TIMESTAMP
            WHERE user_id = ${userId} AND read_at IS NULL
            RETURNING id
        `
        return result.length
    },

    async initializeSlaDeadlines() {
        const tickets = await db`
            SELECT id, priority, created_at
            FROM tickets
            WHERE assume_sla_due_at IS NULL OR finish_sla_due_at IS NULL
        `

        for (const ticket of tickets) {
            const prazos = calcularPrazosSla(new Date(ticket.created_at), ticket.priority)
            await db`
                UPDATE tickets
                SET assume_sla_due_at = COALESCE(assume_sla_due_at, ${prazos.assume_sla_due_at}),
                    finish_sla_due_at = COALESCE(finish_sla_due_at, ${prazos.finish_sla_due_at})
                WHERE id = ${ticket.id}
            `
        }

        return tickets.length
    },

    async processSlaNotifications(now = new Date()) {
        const reminderEnd = new Date(now.getTime() + 5 * 60_000)
        const result = await db`
            WITH reminder_to_assume AS (
                INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
                SELECT tecnico.id, t.id, 'sla_assume_reminder', 'Prazo para assumir se aproximando',
                       'O prazo para assumir o chamado #' || lpad(t.id::text, 4, '0') ||
                       ' termina em até 5 minutos.',
                       'ticket:' || t.id || ':sla-assume-reminder'
                FROM tickets t
                JOIN users tecnico ON tecnico.role = 'tecnico' AND tecnico.active = TRUE
                WHERE t.technician_id IS NULL
                  AND t.status <> 'finalizado'
                  AND t.assume_sla_due_at > ${now}
                  AND t.assume_sla_due_at <= ${reminderEnd}
                ON CONFLICT (user_id, dedupe_key) DO NOTHING
                RETURNING id
            ),
            reminder_to_finish AS (
                INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
                SELECT tecnico.id, t.id, 'sla_finish_reminder', 'Prazo para concluir se aproximando',
                       'O prazo para concluir o chamado #' || lpad(t.id::text, 4, '0') ||
                       ' termina em até 5 minutos.',
                       'ticket:' || t.id || ':sla-finish-reminder'
                FROM tickets t
                JOIN users tecnico ON tecnico.id = t.technician_id AND tecnico.active = TRUE
                WHERE t.status <> 'finalizado'
                  AND t.finish_sla_due_at > ${now}
                  AND t.finish_sla_due_at <= ${reminderEnd}
                ON CONFLICT (user_id, dedupe_key) DO NOTHING
                RETURNING id
            ),
            overdue_to_assume AS (
                INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
                SELECT supervisor.id, t.id, 'sla_assume_overdue', 'Prazo para assumir excedido',
                       'O chamado #' || lpad(t.id::text, 4, '0') ||
                       CASE
                           WHEN t.technician_id IS NULL THEN ' não foi assumido dentro do SLA; nenhum técnico está responsável.'
                           ELSE ' foi assumido fora do prazo por ' || tecnico.name || '.'
                       END,
                       'ticket:' || t.id || ':sla-assume-overdue'
                FROM tickets t
                LEFT JOIN users tecnico ON tecnico.id = t.technician_id
                JOIN users supervisor ON supervisor.role = 'supervisor' AND supervisor.active = TRUE
                WHERE t.assume_sla_due_at <= ${now}
                  AND (
                        (t.technician_id IS NULL AND t.status <> 'finalizado')
                        OR EXISTS (
                            SELECT 1
                            FROM ticket_updates h
                            WHERE h.ticket_id = t.id
                              AND h.message = 'Assumiu o chamado.'
                              AND h.created_at > t.assume_sla_due_at
                        )
                  )
                ON CONFLICT (user_id, dedupe_key) DO NOTHING
                RETURNING id
            ),
            overdue_to_finish AS (
                INSERT INTO notifications (user_id, ticket_id, type, title, message, dedupe_key)
                SELECT supervisor.id, t.id, 'sla_finish_overdue', 'Prazo para concluir excedido',
                       'O técnico ' || COALESCE(tecnico.name, 'não identificado') ||
                       ' não concluiu o chamado #' || lpad(t.id::text, 4, '0') ||
                       ' dentro do SLA.',
                       'ticket:' || t.id || ':sla-finish-overdue:' ||
                       COALESCE(to_char(t.finished_at, 'YYYYMMDDHH24MISSMS'), 'open')
                FROM tickets t
                LEFT JOIN users tecnico ON tecnico.id = t.technician_id
                JOIN users supervisor ON supervisor.role = 'supervisor' AND supervisor.active = TRUE
                WHERE t.finish_sla_due_at <= ${now}
                  AND (
                        (t.status <> 'finalizado' AND t.technician_id IS NOT NULL)
                        OR (t.status = 'finalizado' AND t.finished_at > t.finish_sla_due_at)
                  )
                ON CONFLICT (user_id, dedupe_key) DO NOTHING
                RETURNING id
            )
            SELECT
                (SELECT count(*)::integer FROM reminder_to_assume) AS assume_reminders,
                (SELECT count(*)::integer FROM reminder_to_finish) AS finish_reminders,
                (SELECT count(*)::integer FROM overdue_to_assume) AS assume_overdue,
                (SELECT count(*)::integer FROM overdue_to_finish) AS finish_overdue
        `
        return result[0]
    }
}

export default notificationsRepository
