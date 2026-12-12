import notificationsRepository from "../repositories/notificationsRepository.js"

const INTERVALO_MS = 30_000

export async function iniciarAgendadorNotificacoes(log) {
    const pendentes = await notificationsRepository.initializeSlaDeadlines()
    if (pendentes > 0) {
        log.info({ tickets: pendentes }, "Prazos SLA inicializados para chamados existentes.")
    }

    const executar = async () => {
        try {
            await notificationsRepository.processSlaNotifications()
        } catch (error) {
            log.error(error, "Falha ao processar notificações internas e prazos SLA.")
        }
    }

    await executar()
    const timer = setInterval(executar, INTERVALO_MS)
    timer.unref()
}
