// REPOSITORIES acessam o banco de dados.
// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS

import "dotenv/config"
import { neon } from "@neondatabase/serverless"

const dataBaseUrl = process.env.DATABASE_URL

if (!dataBaseUrl) {
    throw new Error("DATABASE_URL não foi encontrado no arquivo .env")
}

const db = neon(dataBaseUrl)

const usersRepository = {

    // Lista todos os usuários, sem a senha
    async get() {
        return await db`
            SELECT id, name, cpf, email, phone, role, active, created_at
            FROM users
            ORDER BY name
        `
    },

    // Busca um usuário pelo id, sem a senha
    async getById(id) {
        const usuarios = await db`
            SELECT id, name, cpf, email, phone, role, active, created_at
            FROM users
            WHERE id = ${id}
        `
        return usuarios[0]
    },

    // Busca um usuário pelo e-mail, COM a senha (usado só no login)
    async getByEmail(email) {
        const usuarios = await db`
            SELECT * FROM users
            WHERE email = ${email}
        `
        return usuarios[0]
    },

    // Busca um usuário pelo CPF (para saber se já está cadastrado)
    async getByCpf(cpf) {
        const usuarios = await db`
            SELECT id, name, cpf, email
            FROM users
            WHERE cpf = ${cpf}
        `
        return usuarios[0]
    },

    // Cria um usuário novo
    async post(name, cpf, email, phone, passwordHash, role) {
        const usuarios = await db`
            INSERT INTO users (name, cpf, email, phone, password_hash, role)
            VALUES (${name}, ${cpf}, ${email}, ${phone}, ${passwordHash}, ${role})
            RETURNING id, name, cpf, email, phone, role, active, created_at
        `
        return usuarios[0]
    },

    // Altera os dados de um usuário (o CPF não muda)
    async put(id, name, email, phone, role, active) {
        const usuarios = await db`
            UPDATE users
            SET
                name = ${name},
                email = ${email},
                phone = ${phone},
                role = ${role},
                active = ${active},
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ${id}
            RETURNING id, name, cpf, email, phone, role, active, created_at
        `
        return usuarios[0]
    },

    // Exclui um usuário que não tenha referências em chamados ou históricos
    async delete(id) {
        const usuarios = await db`
            DELETE FROM users
            WHERE id = ${id}
            RETURNING id, name
        `
        return usuarios[0]
    }
}

export default usersRepository