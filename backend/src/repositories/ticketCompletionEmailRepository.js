import "../loadEnv.js"
import { neon } from "@neondatabase/serverless"

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
    throw new Error("DATABASE_URL não foi encontrado no arquivo .env")
}

const db = neon(databaseUrl)

const ticketCompletionEmailRepository = {
    async claimNext() {
        const jobs = await db`
            WITH proximo AS (
                SELECT id
                FROM ticket_completion_email_outbox
                WHERE sent_at IS NULL
                  AND next_attempt_at <= CURRENT_TIMESTAMP
                  AND (locked_until IS NULL OR locked_until <= CURRENT_TIMESTAMP)
                ORDER BY id
                LIMIT 1
                FOR UPDATE SKIP LOCKED
            )
            UPDATE ticket_completion_email_outbox AS fila
            SET
                locked_until = CURRENT_TIMESTAMP + INTERVAL '2 minutes',
                attempts = fila.attempts + 1
            FROM proximo
            WHERE fila.id = proximo.id
            RETURNING fila.*
        `
        return jobs[0]
    },

    async markSent(id) {
        await db`
            UPDATE ticket_completion_email_outbox
            SET sent_at = CURRENT_TIMESTAMP,
                locked_until = NULL,
                last_error = NULL
            WHERE id = ${id} AND sent_at IS NULL
        `
    },

    async markFailed(id, errorMessage, retrySeconds) {
        await db`
            UPDATE ticket_completion_email_outbox
            SET locked_until = NULL,
                next_attempt_at = CURRENT_TIMESTAMP + (${retrySeconds} * INTERVAL '1 second'),
                last_error = ${errorMessage.slice(0, 1000)}
            WHERE id = ${id} AND sent_at IS NULL
        `
    }
}

export default ticketCompletionEmailRepository
