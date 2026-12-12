// MIDDLEWARES rodam ANTES do controller.
// Este confere se o pedido traz um token válido.

import jwt from "jsonwebtoken"
import { ehAdminOuSupervisor } from "../services/rolePermissions.js"

export async function verificaToken(request, reply) {
    // 1. Lê o cabeçalho Authorization. Formato: "Bearer eyJhbGci..."
    const authorization = request.headers.authorization

    if (!authorization || !authorization.startsWith("Bearer ")) {
        return reply.code(401).send({ message: "Faça login para continuar." })
    }

    // 2. Tira a palavra "Bearer " e fica só com o token
    const token = authorization.replace("Bearer ", "")

    // 3. Confere a assinatura e a validade do token
    try {
        request.usuario = jwt.verify(token, process.env.JWT_SECRET)
    } catch (error) {
        return reply.code(401).send({ message: "Sessão expirada. Faça login novamente." })
    }
}

// Só deixa passar o administrador (usar DEPOIS do verificaToken)
export async function somenteAdmin(request, reply) {
    if (request.usuario.role !== "admin") {
        return reply.code(403).send({ message: "Acesso restrito a administradores." })
    }
}

export async function somenteAdminOuSupervisor(request, reply) {
    if (!ehAdminOuSupervisor(request.usuario.role)) {
        return reply.code(403).send({ message: "Acesso restrito a administradores e supervisores." })
    }
}