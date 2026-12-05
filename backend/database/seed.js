// SEED cria os primeiros dados do banco.
// Rodar UMA VEZ, no terminal, dentro da pasta backend:  node database/seed.js

import bcrypt from "bcrypt"
import usersRepository from "../src/repositories/usersRepository.js"

// Dados do primeiro administrador (troque se quiser)
const admin = {
    name: "Administrador",
    cpf: "12345678900",
    email: "admin@litedesk.com",
    phone: "(11) 90000-0000",
    password: "admin123",
    role: "admin"
}

// Confere se o admin já existe, para não tentar criar duas vezes
const existe = await usersRepository.getByCpf(admin.cpf)

if (existe) {
    console.log("O admin já existe. Nada foi criado.")
} else {
    // Embaralha a senha, igual ao professor ensinou
    const passwordHash = await bcrypt.hash(admin.password, 10)

    const usuario = await usersRepository.post(
        admin.name,
        admin.cpf,
        admin.email,
        admin.phone,
        passwordHash,
        admin.role
    )

    console.log("Admin criado:", usuario)
}