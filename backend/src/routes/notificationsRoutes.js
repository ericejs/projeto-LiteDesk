import notificationsController from "../controllers/notificationsController.js"
import { verificaToken } from "../middlewares/authMiddleware.js"

export default async function notificationsRoutes(fastify) {
    fastify.addHook("preHandler", verificaToken)

    fastify.get("/", async (request) => {
        return await notificationsController.get(request)
    })

    fastify.get("/unread-count", async (request) => {
        return await notificationsController.getUnreadCount(request)
    })

    fastify.put("/read-all", async (request) => {
        return await notificationsController.markAllRead(request)
    })

    fastify.put("/:id/read", async (request, reply) => {
        return await notificationsController.markRead(request, reply)
    })
}
