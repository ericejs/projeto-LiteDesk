import "../src/loadEnv.js"
import { randomInt } from "node:crypto"
import { neon } from "@neondatabase/serverless"
import bcrypt from "bcrypt"

const databaseUrl = process.env.DATABASE_URL
const password = process.env.SUPERVISOR_INITIAL_PASSWORD

if (!databaseUrl) {
    throw new Error("DATABASE_URL não foi encontrado no arquivo .env")
}
if (!password || password.length < 6) {
    throw new Error("Defina SUPERVISOR_INITIAL_PASSWORD com pelo menos 6 caracteres.")
}

const db = neon(databaseUrl)
const email = "supervisor@litedesk.com"
const passwordHash = await bcrypt.hash(password, 10)
const existing = (await db`
    SELECT id, role
    FROM users
    WHERE email = ${email}
`)[0]

if (existing && existing.role !== "supervisor") {
    throw new Error("O e-mail do supervisor já está associado a outro perfil.")
}

if (existing) {
    const updated = await db`
        UPDATE users
        SET name = 'Supervisor',
            password_hash = ${passwordHash},
            active = TRUE,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ${existing.id} AND role = 'supervisor'
        RETURNING id
    `
    if (!updated[0]) {
        throw new Error("Não foi possível atualizar a conta de supervisor.")
    }
    console.log("A conta de supervisor foi atualizada.")
} else {
    let created
    for (let tentativa = 0; tentativa < 5 && !created; tentativa++) {
        const cpf = String(randomInt(10000000000, 99999999999))
        const telefoneAleatorio = String(randomInt(0, 100000000)).padStart(8, "0")
        const phone = `(11) 9${telefoneAleatorio.slice(0, 4)}-${telefoneAleatorio.slice(4)}`

        try {
            created = await db`
                INSERT INTO users (name, cpf, email, phone, password_hash, role)
                VALUES ('Supervisor', ${cpf}, ${email}, ${phone}, ${passwordHash}, 'supervisor')
                RETURNING id
            `
        } catch (error) {
            if (error.code !== "23505" || tentativa === 4) {
                throw error
            }
        }
    }
    if (!created || !created[0]) {
        throw new Error("Não foi possível criar a conta de supervisor.")
    }
    console.log("A conta de supervisor foi criada.")
}
