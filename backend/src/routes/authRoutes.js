// ROUTES definem os endereços da API.
// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS

import authController from "../controllers/authController.js"

import { verificaToken } from "../middlewares/authMiddleware.js"

export default async function authRoutes(fastify) {

    // POST /auth/login → confere e-mail e senha e devolve o token
    fastify.post("/login", async (request, reply) => {
        return await authController.login(request, reply)
    })

    // GET /auth/me → devolve quem está logado (exige token)
    fastify.get("/me", { preHandler: verificaToken }, async (request, reply) => {
        return await authController.me(request, reply)
    })
}