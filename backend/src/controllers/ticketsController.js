// CONTROLLERS conferem os dados e aplicam as regras.
// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS

import ticketsRepository, { MARCADOR_RELATORIO_TROUBLESHOOT } from "../repositories/ticketsRepository.js"
import { lerImagem, removerImagens, salvarImagens } from "../services/ticketAttachmentsService.js"
import { ehAdminOuSupervisor, podeComentarChamado } from "../services/rolePermissions.js"
import { calcularPrazosSla } from "../services/slaService.js"
import { completionEmailsEnabled } from "../featureFlags.js"

// Valores aceitos (os mesmos do CHECK no schema.sql)
const CATEGORIAS = ["hardware", "software", "rede", "acesso", "outros"]
const PRIORIDADES = ["baixa", "media", "alta"]
const STATUS = ["aberto", "pendente", "em_atendimento", "finalizado"]

// Nomes bonitos para escrever no histórico
const NOMES_STATUS = {
    aberto: "Aberto",
    pendente: "Pendente",
    em_atendimento: "Em atendimento",
    finalizado: "Finalizado"
}

// ===== FUNÇÕES DE APOIO =====

// Confere se o usuário logado pode operar o atendimento.
function ehTecnicoOuAdmin(usuario) {
    return usuario.role === "tecnico" || ehAdminOuSupervisor(usuario.role)
}

// Busca o chamado da URL e confere se o usuário pode acessá-lo.
// Devolve { chamado } quando está tudo certo, ou { erro, aviso } quando não está.
async function buscaChamado(request) {
    const id = Number(request.params.id)

    if (!Number.isInteger(id)) {
        return { erro: 400, aviso: "Número de chamado inválido." }
    }

    const chamado = await ticketsRepository.getById(id)

    if (!chamado) {
        return { erro: 404, aviso: "Chamado não encontrado." }
    }

    const usuario = request.usuario

    // Solicitante só acessa os chamados que ele mesmo abriu
    if (usuario.role === "solicitante" && chamado.requester_id !== usuario.id) {
        return { erro: 403, aviso: "Você não tem acesso a este chamado." }
    }

    // Técnico acessa os chamados dele, os que abriu e os abertos sem técnico
    if (usuario.role === "tecnico") {
        const ehDele = chamado.technician_id === usuario.id || chamado.requester_id === usuario.id
        const estaLivre = chamado.technician_id === null && chamado.status === "aberto"

        if (!ehDele && !estaLivre) {
            return { erro: 403, aviso: "Este chamado está com outro técnico." }
        }
    }

    return { chamado }
}

function metadadosAnexos(imagens) {
    return imagens.map((imagem) => ({
        storage_name: imagem.storageName,
        original_name: imagem.originalName,
        content_type: imagem.mimeType,
        file_size: imagem.size
    }))
}

async function salvarAnexosEExecutar(imagens, persistir) {
    const salvas = await salvarImagens(imagens)
    try {
        return await persistir(metadadosAnexos(salvas))
    } catch (error) {
        await removerImagens(salvas)
        throw error
    }
}

// ===== CONTROLLER =====

const ticketsController = {

    // Lista chamados conforme o perfil
    async get(request) {
        const usuario = request.usuario

        if (ehAdminOuSupervisor(usuario.role)) {
            return await ticketsRepository.get()
        }
        if (usuario.role === "tecnico") {
            return await ticketsRepository.getForTechnician(usuario.id)
        }
        return await ticketsRepository.getByRequester(usuario.id)
    },

    // Retorna os chamados visíveis ao usuário e métricas de atendimento.
    async getReport(request) {
        const usuario = request.usuario
        const tickets = await ticketsRepository.getReportData(usuario.role, usuario.id)
        const firstResponseMinutes = []
        const resolutionMinutes = []

        for (const ticket of tickets) {
            const createdAt = new Date(ticket.created_at).getTime()
            if (ticket.first_response_at) {
                firstResponseMinutes.push((new Date(ticket.first_response_at).getTime() - createdAt) / 60000)
            }
            if (ticket.finished_at) {
                resolutionMinutes.push((new Date(ticket.finished_at).getTime() - createdAt) / 60000)
            }
        }

        const media = (valores) => valores.length
            ? valores.reduce((total, valor) => total + valor, 0) / valores.length
            : null

        return {
            tickets,
            metrics: {
                total: tickets.length,
                firstResponseCount: firstResponseMinutes.length,
                averageFirstResponseMinutes: media(firstResponseMinutes),
                resolvedCount: resolutionMinutes.length,
                averageResolutionMinutes: media(resolutionMinutes)
            }
        }
    },

    // Mostra um chamado com o histórico
    async getById(request, reply) {
        const { chamado, erro, aviso } = await buscaChamado(request)
        if (erro) {
            return reply.code(erro).send({ message: aviso })
        }

        const historico = await ticketsRepository.getUpdates(chamado.id)

        return { ...chamado, history: historico }
    },

    // Abre um chamado novo
    async post(request, reply, body = request.body || {}, images = []) {
        const { title, description, category, priority } = body

        if (typeof title !== "string" || typeof description !== "string") {
            return reply.code(400).send({ message: "Informe o título e a descrição." })
        }
        const titulo = title.trim()
        const descricao = description.trim()
        if (Array.from(titulo).length < 10) {
            return reply.code(400).send({ message: "O título deve ter pelo menos 10 caracteres." })
        }
        if (Array.from(descricao).length < 10) {
            return reply.code(400).send({ message: "A descrição deve ter pelo menos 10 caracteres." })
        }
        if (!CATEGORIAS.includes(category)) {
            return reply.code(400).send({ message: "Categoria inválida." })
        }
        if (!PRIORIDADES.includes(priority)) {
            return reply.code(400).send({ message: "Prioridade inválida." })
        }

        const prazosSla = calcularPrazosSla(new Date(), priority)
        let chamado
        if (images.length > 0) {
            chamado = await salvarAnexosEExecutar(images, (anexos) =>
                ticketsRepository.postWithAttachments(
                    titulo,
                    descricao,
                    category,
                    priority,
                    request.usuario.id,
                    anexos,
                    prazosSla
                )
            )
        } else {
            chamado = await ticketsRepository.post(
                titulo,
                descricao,
                category,
                priority,
                request.usuario.id,
                prazosSla
            )
        }

        return reply.code(201).send(chamado)
    },

    // Lê uma imagem anexada a um chamado que o usuário pode acessar
    async getAttachment(request, reply) {
        const attachmentId = Number(request.params.attachmentId)
        if (!Number.isInteger(attachmentId) || attachmentId < 1) {
            return reply.code(400).send({ message: "Número de imagem inválido." })
        }

        const { chamado, erro, aviso } = await buscaChamado(request)
        if (erro) {
            return reply.code(erro).send({ message: aviso })
        }

        const anexo = await ticketsRepository.getAttachmentById(chamado.id, attachmentId)
        if (!anexo) {
            return reply.code(404).send({ message: "Imagem não encontrada." })
        }

        const imagem = await lerImagem(anexo.storage_name)
        return reply
            .type(anexo.content_type)
            .header("Content-Disposition", "inline")
            .header("X-Content-Type-Options", "nosniff")
            .header("Cache-Control", "private, no-store")
            .send(imagem)
    },

    // Técnicos alteram status; administradores e supervisores também gerenciam prioridade e chamados finalizados.
    async put(request, reply) {
        if (!ehTecnicoOuAdmin(request.usuario)) {
            return reply.code(403).send({ message: "Apenas técnicos e administradores podem alterar o chamado." })
        }

        const { status, priority } = request.body || {}

        const ehAdmin = ehAdminOuSupervisor(request.usuario.role)
        if ((status !== undefined && !STATUS.includes(status)) || (ehAdmin && !PRIORIDADES.includes(priority))) {
            return reply.code(400).send({ message: "Status ou prioridade inválidos." })
        }
        if (!ehAdmin && status === undefined) {
            return reply.code(400).send({ message: "Selecione um novo status." })
        }

        const { chamado, erro, aviso } = await buscaChamado(request)
        if (erro) {
            return reply.code(erro).send({ message: aviso })
        }

        if (status === "aberto" && chamado.status !== "aberto") {
            return reply.code(400).send({ message: "Use a ação de abandonar para devolver o chamado à fila." })
        }

        if (chamado.status === "finalizado" && priority !== undefined && priority !== chamado.priority) {
            return reply.code(403).send({ message: "A prioridade não pode ser alterada após a finalização." })
        }

        // Técnico precisa assumir o chamado antes de alterá-lo
        if (request.usuario.role === "tecnico" && chamado.technician_id !== request.usuario.id) {
            return reply.code(403).send({ message: "Assuma o chamado antes de alterá-lo." })
        }

        if (!ehAdmin && priority !== undefined && priority !== chamado.priority) {
            return reply.code(403).send({ message: "Apenas administradores e supervisores podem alterar a prioridade do chamado." })
        }

        if (!ehAdmin && chamado.status === "finalizado") {
            return reply.code(403).send({ message: "Somente administradores e supervisores podem alterar chamados finalizados." })
        }

        if (!ehAdmin && status === "finalizado") {
            const temRelatorio = await ticketsRepository.hasOccurrence(chamado.id, request.usuario.id)
            if (!temRelatorio) {
                return reply.code(400).send({
                    message: "Antes de finalizar, registre um relatório/troubleshoot com pelo menos 10 caracteres."
                })
            }
        }

        const statusAtualizado = status === undefined ? chamado.status : status
        // Finalizado guarda a data (mantém a antiga se já estava finalizado). Outros status apagam a data.
        const finishedAt = statusAtualizado === "finalizado" ? (chamado.finished_at || new Date()) : null

        const atualizado = ehAdmin
            ? await ticketsRepository.put(chamado.id, statusAtualizado, priority, finishedAt)
            : await ticketsRepository.putStatus(chamado.id, statusAtualizado, chamado.priority, finishedAt)

        // Registra no histórico apenas o que mudou
        if (statusAtualizado !== chamado.status) {
            await ticketsRepository.postUpdate(
                chamado.id,
                request.usuario.id,
                `Status alterado de ${NOMES_STATUS[chamado.status]} para ${NOMES_STATUS[statusAtualizado]}.`
            )
        }
        if (ehAdmin && priority !== chamado.priority) {
            await ticketsRepository.postUpdate(
                chamado.id,
                request.usuario.id,
                `Prioridade alterada de ${chamado.priority} para ${priority}.`
            )
        }

        return {
            ...atualizado,
            emailRecipientsQueued: atualizado.email_recipients_queued
        }
    },

    // Técnico assume o chamado
    async assume(request, reply) {
        if (!ehTecnicoOuAdmin(request.usuario)) {
            return reply.code(403).send({ message: "Apenas técnicos e administradores podem assumir chamados." })
        }

        const { chamado, erro, aviso } = await buscaChamado(request)
        if (erro) {
            return reply.code(erro).send({ message: aviso })
        }

        if (chamado.status === "finalizado") {
            return reply.code(400).send({ message: "Chamado finalizado não pode ser assumido." })
        }

        const atualizado = await ticketsRepository.assume(chamado.id, request.usuario.id)

        // A atribuição é condicional no banco: outra pessoa pode ter assumido
        // o chamado desde a consulta acima.
        if (!atualizado) {
            return reply.code(409).send({ message: "Este chamado já foi assumido por outro técnico." })
        }

        return atualizado
    },

    // O técnico responsável pode devolver um chamado ativo à fila.
    async abandon(request, reply) {
        if (request.usuario.role !== "tecnico") {
            return reply.code(403).send({ message: "Apenas técnicos podem abandonar chamados." })
        }

        const { chamado, erro, aviso } = await buscaChamado(request)
        if (erro) {
            return reply.code(erro).send({ message: aviso })
        }
        if (chamado.status === "finalizado") {
            return reply.code(400).send({ message: "Chamados finalizados não podem ser abandonados." })
        }
        if (chamado.technician_id !== request.usuario.id) {
            return reply.code(403).send({ message: "Somente o técnico responsável pode abandonar este chamado." })
        }

        const atualizado = await ticketsRepository.abandon(chamado.id, request.usuario.id)
        if (!atualizado) {
            return reply.code(409).send({ message: "O chamado mudou de responsável. Atualize a página e tente novamente." })
        }

        return atualizado
    },

    // O supervisor pode retirar um chamado ativo de um técnico e devolvê-lo à fila.
    async unassign(request, reply) {
        if (request.usuario.role !== "supervisor") {
            return reply.code(403).send({ message: "Apenas supervisores podem desatribuir chamados." })
        }

        const { chamado, erro, aviso } = await buscaChamado(request)
        if (erro) {
            return reply.code(erro).send({ message: aviso })
        }
        if (chamado.status === "finalizado") {
            return reply.code(400).send({ message: "Chamados finalizados não podem ser desatribuídos." })
        }
        if (chamado.technician_id === null) {
            return reply.code(400).send({ message: "O chamado não está atribuído a um técnico." })
        }

        const atualizado = await ticketsRepository.unassign(chamado.id, request.usuario.id)
        if (!atualizado) {
            return reply.code(409).send({ message: "O chamado mudou de responsável. Atualize a página e tente novamente." })
        }

        return atualizado
    },

    // Adiciona um comentário ao histórico (solicitante ou técnico responsável)
    async addUpdate(request, reply) {
        const { message } = request.body || {}

        if (typeof message !== "string" || !message.trim()) {
            return reply.code(400).send({ message: "Escreva uma mensagem." })
        }
        if (message.trim().startsWith(MARCADOR_RELATORIO_TROUBLESHOOT)) {
            return reply.code(400).send({ message: "Esse identificador é reservado para relatórios/troubleshoot." })
        }

        const { chamado, erro, aviso } = await buscaChamado(request)
        if (erro) {
            return reply.code(erro).send({ message: aviso })
        }

        if (!podeComentarChamado(request.usuario, chamado)) {
            return reply.code(403).send({ message: "Apenas o solicitante e o técnico responsável podem comentar neste chamado." })
        }

        const item = await ticketsRepository.postUpdate(chamado.id, request.usuario.id, message.trim())

        return reply.code(201).send(item)
    },

    // Registra ocorrência com fotos (só técnico ou administrador)
    async addOccurrence(request, reply, body = request.body || {}, images = []) {
        if (!ehTecnicoOuAdmin(request.usuario)) {
            return reply.code(403).send({ message: "Apenas técnicos e administradores podem registrar ocorrências." })
        }

        const { message } = body
        if (typeof message !== "string" || Array.from(message.trim()).length < 10) {
            return reply.code(400).send({ message: "Descreva o problema com pelo menos 10 caracteres." })
        }

        const { chamado, erro, aviso } = await buscaChamado(request)
        if (erro) {
            return reply.code(erro).send({ message: aviso })
        }

        if (chamado.status === "finalizado") {
            return reply.code(400).send({ message: "Chamados finalizados não aceitam novos relatórios/troubleshoot." })
        }

        const item = images.length > 0
            ? await salvarAnexosEExecutar(images, (anexos) =>
                ticketsRepository.postUpdateWithAttachments(
                    chamado.id,
                    request.usuario.id,
                    message.trim(),
                    anexos
                )
            )
            : await ticketsRepository.postUpdate(chamado.id, request.usuario.id, message.trim(), "ocorrencia")

        return reply.code(201).send(item)
    },

    // Registra a solução e finaliza (só técnico e admin)
    async solution(request, reply) {
        if (!completionEmailsEnabled) {
            return reply.code(503).send({ message: "O envio de relatórios por e-mail está temporariamente desativado." })
        }

        if (!ehTecnicoOuAdmin(request.usuario)) {
            return reply.code(403).send({ message: "Apenas técnicos e administradores podem registrar a solução." })
        }

        const { solution } = request.body || {}

        if (!solution || !solution.trim()) {
            return reply.code(400).send({ message: "Descreva a solução." })
        }

        const { chamado, erro, aviso } = await buscaChamado(request)
        if (erro) {
            return reply.code(erro).send({ message: aviso })
        }

        if (chamado.status === "finalizado") {
            return reply.code(400).send({ message: "O chamado já está finalizado. Somente o administrador pode alterar seu status." })
        }

        if (request.usuario.role === "tecnico") {
            if (chamado.technician_id !== request.usuario.id) {
                return reply.code(403).send({ message: "Assuma o chamado antes de registrar a solução." })
            }
            const temRelatorio = await ticketsRepository.hasOccurrence(chamado.id, request.usuario.id)
            if (!temRelatorio) {
                return reply.code(400).send({
                    message: "Antes de finalizar, registre um relatório/troubleshoot com pelo menos 10 caracteres."
                })
            }
        }

        const atualizado = await ticketsRepository.putSolution(chamado.id, solution.trim())

        await ticketsRepository.postUpdate(
            chamado.id,
            request.usuario.id,
            `Solução registrada: ${solution.trim()}`
        )

        return reply.send({
            ...atualizado,
            emailRecipientsQueued: atualizado.email_recipients_queued
        })
    },

    // Solicitante avalia o atendimento uma única vez após a finalização.
    async rate(request, reply) {
        if (request.usuario.role !== "solicitante") {
            return reply.code(403).send({ message: "Apenas o solicitante pode avaliar o atendimento." })
        }

        const { rating, comment } = request.body || {}
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return reply.code(400).send({ message: "A avaliação deve ser de 1 a 5 estrelas." })
        }
        if (comment !== undefined && typeof comment !== "string") {
            return reply.code(400).send({ message: "O comentário da avaliação deve ser um texto." })
        }
        if (typeof comment === "string" && Array.from(comment.trim()).length > 2000) {
            return reply.code(400).send({ message: "O comentário pode ter no máximo 2000 caracteres." })
        }

        const { chamado, erro, aviso } = await buscaChamado(request)
        if (erro) {
            return reply.code(erro).send({ message: aviso })
        }
        if (chamado.status !== "finalizado" || !chamado.technician_id) {
            return reply.code(400).send({ message: "Só é possível avaliar um chamado finalizado com técnico responsável." })
        }
        if (chamado.rating !== null) {
            return reply.code(409).send({ message: "Este chamado já foi avaliado." })
        }

        const atualizado = await ticketsRepository.rate(
            chamado.id,
            request.usuario.id,
            rating,
            typeof comment === "string" && comment.trim() ? comment.trim() : null
        )
        if (!atualizado) {
            return reply.code(409).send({ message: "Não foi possível registrar a avaliação. Atualize o chamado e tente novamente." })
        }

        return atualizado
    },

    // Apenas o administrador reabre um chamado finalizado.
    async reopen(request, reply) {
        if (!ehAdminOuSupervisor(request.usuario.role)) {
            return reply.code(403).send({ message: "Somente administradores e supervisores podem reabrir chamados finalizados." })
        }

        const { reason } = request.body || {}

        if (!reason || !reason.trim()) {
            return reply.code(400).send({ message: "Informe o motivo da reabertura." })
        }

        const { chamado, erro, aviso } = await buscaChamado(request)
        if (erro) {
            return reply.code(erro).send({ message: aviso })
        }

        if (chamado.status !== "finalizado") {
            return reply.code(400).send({ message: "Só chamados finalizados podem ser reabertos." })
        }

        const atualizado = await ticketsRepository.reopen(chamado.id)

        await ticketsRepository.postUpdate(
            chamado.id,
            request.usuario.id,
            `Chamado reaberto: ${reason.trim()}`
        )

        return atualizado
    }
}

export default ticketsController
