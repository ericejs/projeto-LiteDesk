// CONTROLLERS conferem os dados e aplicam as regras.
// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS

import usersRepository from "../repositories/usersRepository.js"
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"

const authController = {

    async login(request, reply) {
        const { email, password } = request.body || {}

        // 1. Confere se os campos foram enviados
        if (!email || !password) {
            return reply.code(400).send({ message: "Informe e-mail e senha." })
        }

        // 2. Busca o usuário no banco
        const usuario = await usersRepository.getByEmail(email)

        if (!usuario) {
            return reply.code(401).send({ message: "E-mail ou senha incorretos." })
        }

        // 3. Compara a senha digitada com a senha embaralhada do banco
        const senhaCorreta = await bcrypt.compare(password, usuario.password_hash)

        if (!senhaCorreta) {
            return reply.code(401).send({ message: "E-mail ou senha incorretos." })
        }

        // 4. Bloqueia usuário desativado
        if (!usuario.active) {
            return reply.code(403).send({ message: "Usuário desativado. Procure o administrador." })
        }

        // 5. Gera o token (crachá) com o id e o perfil
        const token = jwt.sign(
            { id: usuario.id, role: usuario.role },
            process.env.JWT_SECRET,
            { expiresIn: "8h" }
        )

        // 6. Devolve o token e os dados do usuário, sem a senha
        return {
            token: token,
            user: {
                id: usuario.id,
                name: usuario.name,
                email: usuario.email,
                role: usuario.role
            }
        }
    }, // ← fim do login (adicione esta vírgula)

    // Devolve os dados de quem está logado
    async me(request, reply) {
        // request.usuario foi preenchido pelo middleware
        const usuario = await usersRepository.getById(request.usuario.id)

        if (!usuario) {
            return reply.code(404).send({ message: "Usuário não encontrado." })
        }

        return usuario
    }
}


export default authController