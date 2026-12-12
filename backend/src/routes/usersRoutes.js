// ROUTES definem os endereços da API.
// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS

import usersController from "../controllers/usersController.js"
import { verificaToken, somenteAdminOuSupervisor } from "../middlewares/authMiddleware.js"

export default async function usersRoutes(fastify) {

    // POST /users/register → cadastro público (sem login, sempre solicitante)
    fastify.post("/register", async (request, reply) => {
        return await usersController.register(request, reply)
    })

    // GET /users → lista todos os usuários (admin ou supervisor)
    fastify.get("/", { preHandler: [verificaToken, somenteAdminOuSupervisor] }, async () => {
        return await usersController.get()
    })

    // POST /users → admin cadastra qualquer perfil; supervisor não delega perfis administrativos
    fastify.post("/", { preHandler: [verificaToken, somenteAdminOuSupervisor] }, async (request, reply) => {
        return await usersController.post(request, reply)
    })

    // PUT /users/me → qualquer usuário logado altera o próprio perfil
    fastify.put("/me", { preHandler: verificaToken }, async (request, reply) => {
        return await usersController.putMe(request, reply)
    })

    // PUT /users/5 → admin ou supervisor altera um usuário conforme suas permissões
    fastify.put("/:id", { preHandler: [verificaToken, somenteAdminOuSupervisor] }, async (request, reply) => {
        return await usersController.put(request, reply)
    })

    // DELETE /users/5 → admin ou supervisor exclui um usuário sem registros associados
    fastify.delete("/:id", { preHandler: [verificaToken, somenteAdminOuSupervisor] }, async (request, reply) => {
        return await usersController.delete(request, reply)
    })
}