import ticketCompletionEmailRepository from "../repositories/ticketCompletionEmailRepository.js"
import ticketsRepository from "../repositories/ticketsRepository.js"
import { completionEmailsEnabled } from "../featureFlags.js"
import { enviarRelatorioPorEmail, smtpConfigurado } from "./ticketCompletionEmailService.js"

const INTERVALO_MS = 30_000
const MAX_EMAILS_POR_CICLO = 20
const ESPERAS_RETRY_SEGUNDOS = [60, 300, 900, 3600, 21600]

export async function iniciarAgendadorEmails(log) {
    if (!completionEmailsEnabled) {
        log.info("Envio de relatórios por e-mail está desativado.")
        return
    }

    if (!smtpConfigurado()) {
        log.warn("SMTP não configurado; relatórios de chamados finalizados permanecerão na fila de envio.")
    }

    let executando = false
    const processar = async () => {
        if (executando || !smtpConfigurado()) return
        executando = true

        try {
            for (let indice = 0; indice < MAX_EMAILS_POR_CICLO; indice++) {
                const tarefa = await ticketCompletionEmailRepository.claimNext()
                if (!tarefa) break

                try {
                    const chamado = await ticketsRepository.getCompletionEmailReport(tarefa.ticket_id, tarefa.user_id)
                    if (!chamado?.recipient_email) {
                        throw new Error("O relatório ou o endereço de e-mail do destinatário não está disponível.")
                    }

                    await enviarRelatorioPorEmail(chamado)
                    await ticketCompletionEmailRepository.markSent(tarefa.id)
                    log.info({ ticketId: tarefa.ticket_id, userId: tarefa.user_id }, "Relatório de chamado enviado por e-mail.")
                } catch (error) {
                    const indiceEspera = Math.min(tarefa.attempts - 1, ESPERAS_RETRY_SEGUNDOS.length - 1)
                    const espera = ESPERAS_RETRY_SEGUNDOS[Math.max(indiceEspera, 0)]
                    await ticketCompletionEmailRepository.markFailed(tarefa.id, error.message, espera)
                    log.error({
                        ticketId: tarefa.ticket_id,
                        userId: tarefa.user_id,
                        attempt: tarefa.attempts,
                        error: error.message
                    }, "Falha ao enviar relatório de chamado por e-mail; uma nova tentativa será realizada.")
                }
            }
        } catch (error) {
            log.error(error, "Falha ao processar a fila de e-mails de chamados finalizados.")
        } finally {
            executando = false
        }
    }

    await processar()
    const timer = setInterval(processar, INTERVALO_MS)
    timer.unref()
}
