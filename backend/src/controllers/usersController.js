// CONTROLLERS conferem os dados e aplicam as regras.
// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS

import usersRepository from "../repositories/usersRepository.js"
import bcrypt from "bcrypt"
import {
    supervisorPodeAlterarPerfil,
    supervisorPodeCriarPerfil,
    supervisorPodeExcluirPerfil
} from "../services/rolePermissions.js"

const PERFIS = ["solicitante", "tecnico", "admin", "supervisor"]

// Tira pontos, traços e espaços do CPF: "123.456.789-09" vira "12345678909"
function limpaCpf(cpf) {
    return String(cpf || "").replace(/\D/g, "")
}

// Deixa o telefone sempre no formato "(11) 91234-5678" ou "(11) 1234-5678".
// Devolve null se a quantidade de números estiver errada.
function formataTelefone(phone) {
    const numeros = String(phone || "").replace(/\D/g, "")

    if (numeros.length === 11) {
        return numeros.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3")
    }
    if (numeros.length === 10) {
        return numeros.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3")
    }
    return null
}

// Erro 23505 do Postgres = tentou gravar um valor repetido numa coluna UNIQUE
function ehValorRepetido(error) {
    return error.code === "23505"
}

function ehUsuarioReferenciado(error) {
    return error.code === "23503"
}

const usersController = {

    // Cadastro público: o visitante se cadastra SEMPRE como solicitante
    async register(request, reply) {
        // Substitui qualquer perfil que tenha sido enviado
        request.body = { ...(request.body || {}), role: "solicitante" }

        // Reaproveita toda a validação do post
        return await usersController.post(request, reply)
    },

    // Lista todos os usuários (admin ou supervisor)
    async get() {
        return await usersRepository.get()
    },

    // Cria um usuário (supervisor não pode conceder perfis administrativos)
    async post(request, reply) {
        const { name, cpf, email, phone, password, role } = request.body || {}
        const cpfLimpo = limpaCpf(cpf)

        if (!name || !email || !phone || !password) {
            return reply.code(400).send({ message: "Preencha nome, e-mail, telefone e senha." })
        }
        if (cpfLimpo.length !== 11) {
            return reply.code(400).send({ message: "O CPF deve ter 11 números." })
        }

        const telefone = formataTelefone(phone)
        if (!telefone) {
            return reply.code(400).send({ message: "O telefone deve ter DDD + 8 ou 9 números." })
        }

        if (!PERFIS.includes(role)) {
            return reply.code(400).send({ message: "Perfil inválido." })
        }
        if (request.usuario?.role === "supervisor" && !supervisorPodeCriarPerfil(role)) {
            return reply.code(403).send({ message: "Supervisores não podem criar contas de administrador ou supervisor." })
        }
        if (password.length < 6) {
            return reply.code(400).send({ message: "A senha deve ter pelo menos 6 caracteres." })
        }

        // Confere se o CPF já está cadastrado
        const existe = await usersRepository.getByCpf(cpfLimpo)
        if (existe) {
            return reply.code(409).send({ message: "Já existe um usuário com este CPF." })
        }

        const passwordHash = await bcrypt.hash(password, 10)

        try {
            const usuario = await usersRepository.post(
                name.trim(),
                cpfLimpo,
                email.trim(),
                telefone,
                passwordHash,
                role
            )
            return reply.code(201).send(usuario)
        } catch (error) {
            if (ehValorRepetido(error)) {
                return reply.code(409).send({ message: "E-mail ou telefone já cadastrado." })
            }
            throw error
        }
    },

    // Altera um usuário, preservando as restrições de delegação do supervisor
    async put(request, reply) {
        const id = Number(request.params.id)
        const { name, email, phone, role, active } = request.body || {}

        if (!Number.isInteger(id)) {
            return reply.code(400).send({ message: "Número de usuário inválido." })
        }
        if (!name || !email || !phone) {
            return reply.code(400).send({ message: "Preencha nome, e-mail e telefone." })
        }

        const telefone = formataTelefone(phone)
        if (!telefone) {
            return reply.code(400).send({ message: "O telefone deve ter DDD + 8 ou 9 números." })
        }

        if (!PERFIS.includes(role)) {
            return reply.code(400).send({ message: "Perfil inválido." })
        }
        if (typeof active !== "boolean") {
            return reply.code(400).send({ message: "Informe se a conta está ativa (true ou false)." })
        }

        // Administradores e supervisores não podem desativar nem rebaixar a própria conta.
        if (id === request.usuario.id && (!active || role !== request.usuario.role)) {
            return reply.code(400).send({ message: "Você não pode desativar nem alterar o perfil da sua própria conta." })
        }

        const existente = await usersRepository.getById(id)
        if (!existente) {
            return reply.code(404).send({ message: "Usuário não encontrado." })
        }
        if (!supervisorPodeAlterarPerfil(request.usuario.role, existente.role, role)) {
            return reply.code(403).send({ message: "Supervisores não podem alterar contas de administrador nem conceder ou remover perfil de supervisor." })
        }

        try {
            const atualizado = await usersRepository.put(
                id,
                name.trim(),
                email.trim(),
                telefone,
                role,
                active,
                request.usuario.role === "supervisor"
            )
            if (!atualizado) {
                const atual = await usersRepository.getById(id)
                if (!atual) {
                    return reply.code(404).send({ message: "Usuário não encontrado." })
                }
                return reply.code(403).send({ message: "Supervisores não podem alterar contas de administrador nem conceder ou remover perfil de supervisor." })
            }
            return atualizado
        } catch (error) {
            if (ehValorRepetido(error)) {
                return reply.code(409).send({ message: "E-mail ou telefone já cadastrado." })
            }
            throw error
        }
    },

    // Exclui um usuário sem chamados ou registros de histórico
    async delete(request, reply) {
        const id = Number(request.params.id)

        if (!Number.isInteger(id)) {
            return reply.code(400).send({ message: "Número de usuário inválido." })
        }
        if (id === request.usuario.id) {
            return reply.code(400).send({ message: "Você não pode excluir a própria conta." })
        }

        const existente = await usersRepository.getById(id)
        if (!existente) {
            return reply.code(404).send({ message: "Usuário não encontrado." })
        }
        if (!supervisorPodeExcluirPerfil(request.usuario.role, existente.role)) {
            return reply.code(403).send({ message: "Supervisores não podem excluir contas de administrador." })
        }

        try {
            const usuario = await usersRepository.delete(id, request.usuario.role === "supervisor")
            if (!usuario) {
                const atual = await usersRepository.getById(id)
                if (atual && !supervisorPodeExcluirPerfil(request.usuario.role, atual.role)) {
                    return reply.code(403).send({ message: "Supervisores não podem excluir contas de administrador." })
                }
                return reply.code(404).send({ message: "Usuário não encontrado." })
            }
            return { message: `${usuario.name} foi excluído.` }
        } catch (error) {
            if (ehUsuarioReferenciado(error)) {
                return reply.code(409).send({
                    message: "Não é possível excluir um usuário com chamados ou registros no histórico. Desative a conta."
                })
            }
            throw error
        }
    },

    // Qualquer usuário altera o próprio perfil (só nome, e-mail e telefone)
    async putMe(request, reply) {
        const { name, email, phone } = request.body || {}

        if (!name || !email || !phone) {
            return reply.code(400).send({ message: "Preencha nome, e-mail e telefone." })
        }

        const telefone = formataTelefone(phone)
        if (!telefone) {
            return reply.code(400).send({ message: "O telefone deve ter DDD + 8 ou 9 números." })
        }

        const atual = await usersRepository.getById(request.usuario.id)

        try {
            // Mantém o perfil e o status atuais, para ninguém se promover a admin
            return await usersRepository.put(
                atual.id,
                name.trim(),
                email.trim(),
                telefone,
                atual.role,
                atual.active
            )
        } catch (error) {
            if (ehValorRepetido(error)) {
                return reply.code(409).send({ message: "E-mail ou telefone já cadastrado." })
            }
            throw error
        }
    }
}

export default usersController