// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS
import "dotenv/config"

import Fastify from "fastify"
import authRoutes from "./routes/authRoutes.js"
import ticketsRoutes from "./routes/ticketsRoutes.js"
import usersRoutes from "./routes/usersRoutes.js"
import fastifyStatic from "@fastify/static"
import fastifyMultipart from "@fastify/multipart"
import path from "node:path"

const fastify = Fastify({
    logger: true
})

// Rota de teste, para saber se o servidor está no ar
fastify.get("/teste", async () => {
    return { mensagem: "Servidor LiteDesk funcionando!" }
})

fastify.register(fastifyMultipart, {
    limits: {
        fieldSize: 50 * 1024,
        fields: 4,
        fileSize: 5 * 1024 * 1024,
        files: 5,
        parts: 9
    }
})

// Registra as rotas de login com o prefixo /auth
fastify.register(authRoutes, {
    prefix: "/auth"
})

// Registra as rotas de chamados com o prefixo /tickets
fastify.register(ticketsRoutes, {
    prefix: "/tickets"
})

// Registra as rotas de usuários com o prefixo /users
fastify.register(usersRoutes, {
    prefix: "/users"
})

// Entrega os arquivos da pasta frontend (HTML, CSS e JS das telas)
fastify.register(fastifyStatic, {
    root: path.join(import.meta.dirname, "..", "..", "frontend")
})

const start = async () => {
    try {
        // No Render, a porta vem da variável PORT. No seu computador, usa a 3000.
        const port = process.env.PORT || 3000

        // 0.0.0.0 aceita conexões de fora da máquina (obrigatório no Render)
        await fastify.listen({ port: port, host: "0.0.0.0" })
    } catch (err) {
        fastify.log.error(err)
        process.exit(1)
    }
}

start()
