// ROUTES definem os endereços da API.
// SERVER -> ROUTES -> CONTROLLERS -> REPOSITORIES -> BANCO DE DADOS

import ticketsController from "../controllers/ticketsController.js"
import { verificaToken } from "../middlewares/authMiddleware.js"
import { ErroImagem } from "../services/ticketAttachmentsService.js"

const CAMPOS_MULTIPART = new Set(["title", "description", "category", "priority", "message"])

async function lerDadosDaRequisicao(request) {
    if (!request.isMultipart()) {
        return { fields: request.body || {}, images: [] }
    }

    const fields = {}
    const images = []
    let tamanhoTotal = 0

    try {
        for await (const part of request.parts()) {
            if (part.type === "file") {
                if (part.fieldname !== "images") {
                    throw new ErroImagem("Campo de arquivo inválido.")
                }

                const buffer = await part.toBuffer()
                tamanhoTotal += buffer.length
                if (tamanhoTotal > 15 * 1024 * 1024) {
                    throw new ErroImagem("O tamanho total das imagens não pode ultrapassar 15 MB.", 413)
                }
                images.push({
                    buffer,
                    originalName: part.filename,
                    mimeType: part.mimetype
                })
                continue
            }

            if (!CAMPOS_MULTIPART.has(part.fieldname) || Object.hasOwn(fields, part.fieldname)) {
                throw new ErroImagem("Campos do formulário inválidos.")
            }
            if (part.valueTruncated) {
                throw new ErroImagem("O texto do formulário excede o limite permitido.")
            }
            fields[part.fieldname] = part.value
        }
    } catch (error) {
        if (error.code === "FST_REQ_FILE_TOO_LARGE") {
            throw new ErroImagem("Cada imagem pode ter no máximo 5 MB.", 413)
        }
        if (error.code === "FST_FILES_LIMIT") {
            throw new ErroImagem("Anexe no máximo 5 imagens por envio.", 413)
        }
        if (["FST_FIELDS_LIMIT", "FST_PARTS_LIMIT"].includes(error.code)) {
            throw new ErroImagem("O formulário excedeu os limites permitidos.", 413)
        }
        throw error
    }

    return { fields, images }
}

async function processarRequisicaoComImagens(request, reply, controller) {
    try {
        const { fields, images } = await lerDadosDaRequisicao(request)
        return await controller(request, reply, fields, images)
    } catch (error) {
        if (error instanceof ErroImagem) {
            return reply.code(error.statusCode).send({ message: error.message })
        }
        throw error
    }
}

export default async function ticketsRoutes(fastify) {

    // Todas as rotas deste arquivo exigem login
    fastify.addHook("preHandler", verificaToken)

    // GET /tickets → lista os chamados (conforme o perfil)
    fastify.get("/", async (request) => {
        return await ticketsController.get(request)
    })

    // GET /tickets/report → dados e métricas dos chamados visíveis ao perfil
    fastify.get("/report", async (request) => {
        return await ticketsController.getReport(request)
    })

    // GET /tickets/5/attachments/10 → envia uma imagem se o usuário puder ver o chamado
    fastify.get("/:id/attachments/:attachmentId", async (request, reply) => {
        return await ticketsController.getAttachment(request, reply)
    })

    // GET /tickets/5 → mostra um chamado com o histórico
    fastify.get("/:id", async (request, reply) => {
        return await ticketsController.getById(request, reply)
    })

    // POST /tickets → abre um chamado
    fastify.post("/", async (request, reply) => {
        return await processarRequisicaoComImagens(
            request,
            reply,
            (req, res, fields, images) => ticketsController.post(req, res, fields, images)
        )
    })

    // PUT /tickets/5 → altera status e prioridade
    fastify.put("/:id", async (request, reply) => {
        return await ticketsController.put(request, reply)
    })

    // PUT /tickets/5/assume → técnico assume o chamado
    fastify.put("/:id/assume", async (request, reply) => {
        return await ticketsController.assume(request, reply)
    })

    // PUT /tickets/5/abandon → técnico devolve o chamado à fila
    fastify.put("/:id/abandon", async (request, reply) => {
        return await ticketsController.abandon(request, reply)
    })

    // PUT /tickets/5/unassign → supervisor devolve um chamado à fila
    fastify.put("/:id/unassign", async (request, reply) => {
        return await ticketsController.unassign(request, reply)
    })

    // POST /tickets/5/updates → adiciona comentário ao histórico
    fastify.post("/:id/updates", async (request, reply) => {
        return await ticketsController.addUpdate(request, reply)
    })

    // POST /tickets/5/occurrences → técnico registra uma ocorrência com fotos opcionais
    fastify.post("/:id/occurrences", async (request, reply) => {
        return await processarRequisicaoComImagens(
            request,
            reply,
            (req, res, fields, images) => ticketsController.addOccurrence(req, res, fields, images)
        )
    })

    // PUT /tickets/5/solution → registra a solução e finaliza
    fastify.put("/:id/solution", async (request, reply) => {
        return await ticketsController.solution(request, reply)
    })

    // POST /tickets/5/rating → solicitante avalia o atendimento
    fastify.post("/:id/rating", async (request, reply) => {
        return await ticketsController.rate(request, reply)
    })

    // PUT /tickets/5/reopen → solicitante reabre o chamado
    fastify.put("/:id/reopen", async (request, reply) => {
        return await ticketsController.reopen(request, reply)
    })
}
