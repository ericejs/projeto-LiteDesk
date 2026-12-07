// DETALHES-CHAMADO.JS: dados, histórico e ações de um chamado (detalhes-chamado.html)

const usuarioLogado = exigirLogin()

// Pega o número da URL: detalhes-chamado.html?id=5  →  "5"
const idChamado = new URLSearchParams(window.location.search).get("id")
const urlsImagensCarregadas = []
let seletorImagensOcorrencia

document.addEventListener("DOMContentLoaded", function () {
    document.getElementById("assume-ticket").addEventListener("click", assumirChamado)
    document.getElementById("ticket-controls").addEventListener("submit", atualizarChamado)
    document.getElementById("solution-form").addEventListener("submit", registrarSolucao)
    document.getElementById("reopen-form").addEventListener("submit", reabrirChamado)
    document.getElementById("comment-form").addEventListener("submit", comentar)
    document.getElementById("occurrence-form").addEventListener("submit", registrarOcorrencia)
    seletorImagensOcorrencia = configurarSeletorImagens(
        "occurrence-images",
        "occurrence-image-preview",
        "occurrence-image-message"
    )
    document.getElementById("ticket-image-modal-close").addEventListener("click", fecharModalImagem)
    const modalImagem = document.getElementById("ticket-image-modal")
    modalImagem.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            event.preventDefault()
            fecharModalImagem()
        }
    })
    modalImagem.addEventListener("click", function (event) {
        if (event.target === event.currentTarget) {
            fecharModalImagem()
        }
    })

    carregarChamado()
})

// ===== CARREGAR E MOSTRAR =====

// Busca o chamado (com o histórico) e atualiza a tela inteira
async function carregarChamado() {
    urlsImagensCarregadas.forEach(function (url) {
        URL.revokeObjectURL(url)
    })
    urlsImagensCarregadas.length = 0

    try {
        const chamado = await api("/tickets/" + idChamado)

        mostrarDados(chamado)
        await mostrarHistorico(chamado.history)
        configurarAcoes(chamado)
    } catch (error) {
        document.getElementById("ticket-title").textContent = error.message
        document.getElementById("history-state").hidden = true
    }
}

// Escreve um texto no elemento com o id informado
function escrever(id, texto) {
    document.getElementById(id).textContent = texto
}

function mostrarDados(chamado) {
    escrever("ticket-number", numeroChamado(chamado.id))
    escrever("ticket-title", chamado.title)
    escrever("ticket-description", chamado.description)
    escrever("ticket-requester", chamado.requester_name)
    escrever("ticket-assignee", chamado.technician_name || "Nenhum técnico ainda")
    escrever("ticket-category", rotulo(chamado.category))
    const prioridade = document.getElementById("ticket-priority")
    prioridade.textContent = rotulo(chamado.priority)
    prioridade.className = "priority-badge priority-" + chamado.priority
    escrever("ticket-created", formatarData(chamado.created_at))
    escrever("ticket-finished", formatarData(chamado.finished_at))

    // Etiqueta colorida do status
    const status = document.getElementById("ticket-status")
    status.textContent = rotulo(chamado.status)
    status.className = "status-badge status-" + chamado.status.replace("_", "-")

    // A seção Solução só aparece se houver solução registrada
    document.getElementById("solution-panel").hidden = !chamado.solution
    escrever("ticket-solution", chamado.solution || "")
}

async function mostrarHistorico(historico) {
    const lista = document.getElementById("ticket-history")
    const aviso = document.getElementById("history-state")

    lista.replaceChildren()

    if (historico.length === 0) {
        aviso.textContent = "Nenhuma movimentação ainda."
        aviso.hidden = false
        return
    }

    aviso.hidden = true

    for (const item of historico) {
        const linha = document.createElement("li")
        linha.className = "history-item"

        const autor = document.createElement("strong")
        autor.textContent = item.author_name

        const mensagem = document.createElement("p")
        mensagem.textContent = item.message

        const data = document.createElement("time")
        data.textContent = formatarData(item.created_at)

        linha.append(autor, mensagem, data)

        if (item.attachments && item.attachments.length > 0) {
            const galeria = document.createElement("div")
            galeria.className = "ticket-image-gallery"

            const imagens = await Promise.all(item.attachments.map(async function (anexo) {
                try {
                    const blob = await apiArquivo(`/tickets/${idChamado}/attachments/${anexo.id}`)
                    return { anexo, blob }
                } catch (error) {
                    return { anexo, error }
                }
            }))

            imagens.forEach(function (resultado) {
                if (resultado.error) {
                    const falha = document.createElement("p")
                    falha.className = "image-load-error"
                    falha.textContent = `Não foi possível carregar ${resultado.anexo.original_name}: ${resultado.error.message}`
                    galeria.appendChild(falha)
                    return
                }

                const url = URL.createObjectURL(resultado.blob)
                urlsImagensCarregadas.push(url)

                const botaoImagem = document.createElement("button")
                botaoImagem.className = "ticket-image-button"
                botaoImagem.type = "button"
                botaoImagem.setAttribute("aria-label", `Ampliar imagem ${resultado.anexo.original_name}`)
                botaoImagem.addEventListener("click", function () {
                    abrirModalImagem(url, resultado.anexo.original_name)
                })

                const imagem = document.createElement("img")
                imagem.src = url
                imagem.alt = resultado.anexo.original_name
                imagem.loading = "lazy"

                const nome = document.createElement("span")
                nome.className = "ticket-image-name"
                nome.textContent = resultado.anexo.original_name
                botaoImagem.append(imagem, nome)
                galeria.appendChild(botaoImagem)
            })

            linha.appendChild(galeria)
        }

        lista.appendChild(linha)
    }
}

function abrirModalImagem(url, nome) {
    document.getElementById("ticket-image-modal-img").src = url
    document.getElementById("ticket-image-modal-img").alt = nome
    document.getElementById("ticket-image-modal-caption").textContent = nome
    document.getElementById("ticket-image-modal").showModal()
}

function fecharModalImagem() {
    document.getElementById("ticket-image-modal").close()
}

// ===== QUEM VÊ O QUÊ (as mesmas regras do backend) =====

function configurarAcoes(chamado) {
    const ehAdmin = usuarioLogado.role === "admin"
    const ehTecnico = usuarioLogado.role === "tecnico"
    const ehResponsavel = chamado.technician_id === usuarioLogado.id
    const ehQuemAbriu = chamado.requester_id === usuarioLogado.id
    const estaFinalizado = chamado.status === "finalizado"

    // Pode mudar status/prioridade e registrar solução
    const podeAlterar = ehAdmin || (ehTecnico && ehResponsavel)

    // Painel de atendimento: só técnico e admin
    document.getElementById("ticket-controls").hidden = !(ehAdmin || ehTecnico)
    document.getElementById("occurrence-section").hidden = !(ehAdmin || ehTecnico)

    // Botão Assumir: técnico ou admin, chamado não finalizado e que ainda não é dele
    document.getElementById("assume-ticket").hidden = !((ehAdmin || ehTecnico) && !estaFinalizado && !ehResponsavel)

    // Status e prioridade: só quem pode alterar
    document.getElementById("control-fields").hidden = !podeAlterar
    document.getElementById("update-ticket").hidden = !podeAlterar
    document.getElementById("assume-note").hidden = podeAlterar

    // Os selects começam com os valores atuais do chamado
    document.getElementById("control-status").value = chamado.status
    document.getElementById("control-priority").value = chamado.priority

    // Registrar solução: quem pode alterar, e o chamado ainda não finalizado
    document.getElementById("solution-section").hidden = !(podeAlterar && !estaFinalizado)

    // Reabrir: quem abriu, e o chamado finalizado
    document.getElementById("reopen-section").hidden = !(ehQuemAbriu && estaFinalizado)
}

// ===== AÇÕES =====

// Envia uma ação ao backend, recarrega a tela e mostra o resultado
async function enviarAcao(endereco, metodo, dados, textoSucesso, formulario) {
    const mensagem = document.getElementById("action-message")

    try {
        await api(endereco, metodo, dados)

        if (formulario) {
            formulario.reset()
        }

        await carregarChamado()
        mostrarMensagem(mensagem, textoSucesso, false)
    } catch (error) {
        mostrarMensagem(mensagem, error.message, true)
    }

    // Sobe a página até a mensagem
    window.scrollTo({ top: 0, behavior: "smooth" })
}

function assumirChamado() {
    enviarAcao(`/tickets/${idChamado}/assume`, "PUT", null, "Chamado assumido! Agora ele é seu.")
}

function atualizarChamado(event) {
    event.preventDefault()

    const dados = {
        status: document.getElementById("control-status").value,
        priority: document.getElementById("control-priority").value
    }

    enviarAcao(`/tickets/${idChamado}`, "PUT", dados, "Chamado atualizado!")
}

function registrarSolucao(event) {
    event.preventDefault()

    const dados = { solution: document.getElementById("solution").value.trim() }

    enviarAcao(`/tickets/${idChamado}/solution`, "PUT", dados, "Solução registrada e chamado finalizado!", event.target)
}

function reabrirChamado(event) {
    event.preventDefault()

    const dados = { reason: document.getElementById("reason").value.trim() }

    enviarAcao(`/tickets/${idChamado}/reopen`, "PUT", dados, "Chamado reaberto! A equipe vai analisar novamente.", event.target)
}

function comentar(event) {
    event.preventDefault()

    const dados = { message: document.getElementById("comment").value.trim() }

    enviarAcao(`/tickets/${idChamado}/updates`, "POST", dados, "Comentário registrado!", event.target)
}

async function registrarOcorrencia(event) {
    event.preventDefault()

    const formulario = event.currentTarget
    const botao = formulario.querySelector('button[type="submit"]')
    const mensagem = document.getElementById("occurrence-message-status")
    const dados = new FormData()
    dados.append("message", document.getElementById("occurrence-message").value.trim())
    seletorImagensOcorrencia.arquivos().forEach(function (imagem) {
        dados.append("images", imagem)
    })

    botao.disabled = true
    try {
        await api(`/tickets/${idChamado}/occurrences`, "POST", dados)
        formulario.reset()
        seletorImagensOcorrencia.limpar()
        await carregarChamado()
        mostrarMensagem(mensagem, "Ocorrência registrada com sucesso.", false)
    } catch (error) {
        mostrarMensagem(mensagem, error.message, true)
    } finally {
        botao.disabled = false
    }
}