import { randomUUID } from "node:crypto"
import { createClient } from "@supabase/supabase-js"

const MAX_IMAGENS = 5
const MAX_TAMANHO_IMAGEM = 5 * 1024 * 1024
const MAX_TAMANHO_TOTAL = 15 * 1024 * 1024

const TIPOS_IMAGEM = {
    "image/jpeg": {
        extensao: ".jpg",
        confere: (buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
    },
    "image/png": {
        extensao: ".png",
        confere: (buffer) => buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    },
    "image/webp": {
        extensao: ".webp",
        confere: (buffer) => buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP"
    }
}

export class ErroImagem extends Error {
    constructor(message, statusCode = 400) {
        super(message)
        this.name = "ErroImagem"
        this.statusCode = statusCode
    }
}

function nomeOriginalSeguro(nome) {
    const nomeBase = String(nome || "imagem").replace(/\\/g, "/").split("/").pop()
    const seguro = nomeBase
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .slice(0, 255)
    return seguro || "imagem"
}

export function validarImagens(imagens) {
    if (!Array.isArray(imagens) || imagens.length > MAX_IMAGENS) {
        throw new ErroImagem(`Anexe no máximo ${MAX_IMAGENS} imagens por envio.`)
    }

    let tamanhoTotal = 0

    return imagens.map((imagem) => {
        if (!imagem || !Buffer.isBuffer(imagem.buffer)) {
            throw new ErroImagem("Use imagens JPEG, PNG ou WebP válidas.")
        }
        if (imagem.buffer.length === 0) {
            throw new ErroImagem("Não é possível anexar uma imagem vazia.")
        }

        const tipo = Object.hasOwn(TIPOS_IMAGEM, imagem.mimeType)
            ? TIPOS_IMAGEM[imagem.mimeType]
            : null
        if (!tipo || !tipo.confere(imagem.buffer)) {
            throw new ErroImagem("Use imagens JPEG, PNG ou WebP válidas.")
        }
        if (imagem.buffer.length > MAX_TAMANHO_IMAGEM) {
            throw new ErroImagem("Cada imagem pode ter no máximo 5 MB.", 413)
        }

        tamanhoTotal += imagem.buffer.length
        if (tamanhoTotal > MAX_TAMANHO_TOTAL) {
            throw new ErroImagem("O tamanho total das imagens não pode ultrapassar 15 MB.", 413)
        }

        return {
            buffer: imagem.buffer,
            originalName: nomeOriginalSeguro(imagem.originalName),
            mimeType: imagem.mimeType,
            extension: tipo.extensao
        }
    })
}

function criarBucketSupabase() {
    const url = process.env.SUPABASE_URL
    const chave = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
    const nomeBucket = process.env.SUPABASE_STORAGE_BUCKET || "ticket-attachments"

    if (!url || !chave) {
        throw new Error(
            "Configure SUPABASE_URL e SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY) no ambiente do backend."
        )
    }

    const supabase = createClient(url, chave, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
        }
    })
    return supabase.storage.from(nomeBucket)
}

export function criarServicoAnexos(obterBucket = criarBucketSupabase) {
    let bucket
    function acessarBucket() {
        if (!bucket) {
            bucket = obterBucket()
        }
        return bucket
    }

    async function removerImagens(imagens) {
        if (imagens.length === 0) {
            return
        }

        const { error } = await acessarBucket().remove(imagens.map((imagem) => imagem.storageName))
        if (error) {
            throw new Error(`Falha ao remover imagens do Supabase Storage: ${error.message}`)
        }
    }

    async function salvarImagens(imagens) {
        const imagensValidas = validarImagens(imagens)
        const salvas = []

        try {
            for (const imagem of imagensValidas) {
                const storageName = `${randomUUID()}${imagem.extension}`
                const { error } = await acessarBucket().upload(storageName, imagem.buffer, {
                    contentType: imagem.mimeType,
                    upsert: false
                })
                if (error) {
                    throw new Error(`Falha ao enviar imagem ao Supabase Storage: ${error.message}`)
                }

                salvas.push({
                    storageName,
                    originalName: imagem.originalName,
                    mimeType: imagem.mimeType,
                    size: imagem.buffer.length
                })
            }
        } catch (error) {
            await removerImagens(salvas)
            throw error
        }

        return salvas
    }

    async function lerImagem(storageName) {
        if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(storageName)) {
            throw new Error("Nome de imagem inválido.")
        }

        const { data, error } = await acessarBucket().download(storageName)
        if (error) {
            throw new Error(`Falha ao ler imagem do Supabase Storage: ${error.message}`)
        }
        if (!data) {
            throw new Error("O Supabase Storage não retornou o arquivo solicitado.")
        }

        return Buffer.from(await data.arrayBuffer())
    }

    return { salvarImagens, removerImagens, lerImagem }
}

const servicoAnexos = criarServicoAnexos()
export const { salvarImagens, removerImagens, lerImagem } = servicoAnexos
