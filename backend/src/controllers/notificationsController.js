import notificationsRepository from "../repositories/notificationsRepository.js"

const notificationsController = {
    async get(request) {
        return await notificationsRepository.getForUser(request.usuario.id)
    },

    async getUnreadCount(request) {
        return { count: await notificationsRepository.getUnreadCount(request.usuario.id) }
    },

    async markRead(request, reply) {
        const id = Number(request.params.id)
        if (!Number.isInteger(id) || id < 1) {
            return reply.code(400).send({ message: "Número de notificação inválido." })
        }

        const notification = await notificationsRepository.markRead(request.usuario.id, id)
        if (!notification) {
            return reply.code(404).send({ message: "Notificação não encontrada." })
        }
        return notification
    },

    async markAllRead(request) {
        return { updated: await notificationsRepository.markAllRead(request.usuario.id) }
    }
}

export default notificationsController
