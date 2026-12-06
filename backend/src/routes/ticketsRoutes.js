// ROUTES definem os endereços da API.
// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS

import ticketsController from "../controllers/ticketsController.js"
import { verificaToken } from "../middlewares/authMiddleware.js"

export default async function ticketsRoutes(fastify) {

    // Todas as rotas deste arquivo exigem login
    fastify.addHook("preHandler", verificaToken)

    // GET /tickets → lista os chamados (conforme o perfil)
    fastify.get("/", async (request) => {
        return await ticketsController.get(request)
    })

    // GET /tickets/5 → mostra um chamado com o histórico
    fastify.get("/:id", async (request, reply) => {
        return await ticketsController.getById(request, reply)
    })

    // POST /tickets → abre um chamado
    fastify.post("/", async (request, reply) => {
        return await ticketsController.post(request, reply)
    })

    // PUT /tickets/5 → altera status e prioridade
    fastify.put("/:id", async (request, reply) => {
        return await ticketsController.put(request, reply)
    })

    // PUT /tickets/5/assume → técnico assume o chamado
    fastify.put("/:id/assume", async (request, reply) => {
        return await ticketsController.assume(request, reply)
    })

    // POST /tickets/5/updates → adiciona comentário ao histórico
    fastify.post("/:id/updates", async (request, reply) => {
        return await ticketsController.addUpdate(request, reply)
    })

    // PUT /tickets/5/solution → registra a solução e finaliza
    fastify.put("/:id/solution", async (request, reply) => {
        return await ticketsController.solution(request, reply)
    })

    // PUT /tickets/5/reopen → solicitante reabre o chamado
    fastify.put("/:id/reopen", async (request, reply) => {
        return await ticketsController.reopen(request, reply)
    })
}