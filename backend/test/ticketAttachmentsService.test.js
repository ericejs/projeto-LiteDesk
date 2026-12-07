import test from "node:test"
import assert from "node:assert/strict"
import {
    ErroImagem,
    criarServicoAnexos,
    validarImagens
} from "../src/services/ticketAttachmentsService.js"

const cabecalhoPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

test("accepts supported image signatures and sanitizes the display name", () => {
    const imagens = validarImagens([{
        buffer: cabecalhoPng,
        mimeType: "image/png",
        originalName: "..\\foto.png"
    }])

    assert.equal(imagens[0].extension, ".png")
    assert.equal(imagens[0].originalName, "foto.png")
})

test("rejects a MIME type that does not match the image signature", () => {
    assert.throws(
        () => validarImagens([{ buffer: cabecalhoPng, mimeType: "image/jpeg", originalName: "foto.jpg" }]),
        ErroImagem
    )
    assert.throws(
        () => validarImagens([{ buffer: cabecalhoPng, mimeType: "__proto__", originalName: "foto.png" }]),
        ErroImagem
    )
})

test("rejects empty images and uploads above the file-count limit", () => {
    assert.throws(
        () => validarImagens([{ buffer: Buffer.alloc(0), mimeType: "image/png", originalName: "vazia.png" }]),
        ErroImagem
    )
    assert.throws(
        () => validarImagens(Array.from({ length: 6 }, () => ({
            buffer: cabecalhoPng,
            mimeType: "image/png",
            originalName: "foto.png"
        }))),
        ErroImagem
    )
})

test("rejects images larger than five megabytes", () => {
    const imagemGrande = Buffer.concat([
        cabecalhoPng,
        Buffer.alloc(5 * 1024 * 1024 - cabecalhoPng.length + 1)
    ])

    assert.throws(
        () => validarImagens([{ buffer: imagemGrande, mimeType: "image/png", originalName: "grande.png" }]),
        (error) => error instanceof ErroImagem && error.statusCode === 413
    )
})

test("stores images in Supabase Storage and removes an uploaded file", async () => {
    const arquivos = new Map()
    const operacoes = []
    const servico = criarServicoAnexos(() => ({
        async upload(nome, conteudo, opcoes) {
            operacoes.push({ tipo: "upload", nome, opcoes })
            arquivos.set(nome, Buffer.from(conteudo))
            return { error: null }
        },
        async download(nome) {
            operacoes.push({ tipo: "download", nome })
            const conteudo = arquivos.get(nome)
            return {
                data: conteudo && new Blob([conteudo]),
                error: conteudo ? null : new Error("Arquivo não encontrado")
            }
        },
        async remove(nomes) {
            operacoes.push({ tipo: "remove", nomes })
            nomes.forEach((nome) => arquivos.delete(nome))
            return { error: null }
        }
    }))

    const [imagem] = await servico.salvarImagens([{
        buffer: cabecalhoPng,
        mimeType: "image/png",
        originalName: "foto.png"
    }])

    assert.match(imagem.storageName, /^[0-9a-f-]{36}\.png$/)
    assert.deepEqual(await servico.lerImagem(imagem.storageName), cabecalhoPng)
    await servico.removerImagens([imagem])
    assert.deepEqual(operacoes.map((operacao) => operacao.tipo), ["upload", "download", "remove"])
    assert.equal(arquivos.size, 0)
})

test("removes previously uploaded images if a later upload fails", async () => {
    let uploads = 0
    let removidos = []
    const servico = criarServicoAnexos(() => ({
        async upload() {
            uploads += 1
            return uploads === 1 ? { error: null } : { error: { message: "falha simulada" } }
        },
        async remove(nomes) {
            removidos = nomes
            return { error: null }
        }
    }))
    const imagens = [1, 2].map((numero) => ({
        buffer: cabecalhoPng,
        mimeType: "image/png",
        originalName: `foto-${numero}.png`
    }))

    await assert.rejects(servico.salvarImagens(imagens), /Falha ao enviar imagem ao Supabase Storage/)
    assert.equal(removidos.length, 1)
    assert.match(removidos[0], /^[0-9a-f-]{36}\.png$/)
})
