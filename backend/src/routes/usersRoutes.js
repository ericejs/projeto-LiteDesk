// ROUTES definem os endereços da API.
// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS

import usersController from "../controllers/usersController.js"
import { verificaToken, somenteAdmin } from "../middlewares/authMiddleware.js"

export default async function usersRoutes(fastify) {

    // POST /users/register → cadastro público (sem login, sempre solicitante)
    fastify.post("/register", async (request, reply) => {
        return await usersController.register(request, reply)
    })

    // GET /users → lista todos os usuários (só admin)
    fastify.get("/", { preHandler: [verificaToken, somenteAdmin] }, async () => {
        return await usersController.get()
    })

    // POST /users → admin cadastra qualquer perfil
    fastify.post("/", { preHandler: [verificaToken, somenteAdmin] }, async (request, reply) => {
        return await usersController.post(request, reply)
    })

    // PUT /users/me → qualquer usuário logado altera o próprio perfil
    fastify.put("/me", { preHandler: verificaToken }, async (request, reply) => {
        return await usersController.putMe(request, reply)
    })

    // PUT /users/5 → admin altera um usuário
    fastify.put("/:id", { preHandler: [verificaToken, somenteAdmin] }, async (request, reply) => {
        return await usersController.put(request, reply)
    })

    // DELETE /users/5 → admin exclui um usuário sem registros associados
    fastify.delete("/:id", { preHandler: [verificaToken, somenteAdmin] }, async (request, reply) => {
        return await usersController.delete(request, reply)
    })
}