// DETALHES-CHAMADO.JS: dados, histórico e ações de um chamado (detalhes-chamado.html)

const usuarioLogado = exigirLogin()

// Pega o número da URL: detalhes-chamado.html?id=5  →  "5"
const idChamado = new URLSearchParams(window.location.search).get("id")
const urlsImagensCarregadas = []
let seletorImagensOcorrencia
let chamadoAtual

document.addEventListener("DOMContentLoaded", function () {
    document.getElementById("assume-ticket").addEventListener("click", assumirChamado)
    document.getElementById("ticket-controls").addEventListener("submit", atualizarChamado)
    document.getElementById("solution-form").addEventListener("submit", registrarSolucao)
    document.getElementById("reopen-form").addEventListener("submit", reabrirChamado)
    document.getElementById("comment-form").addEventListener("submit", comentar)
    document.getElementById("occurrence-form").addEventListener("submit", registrarOcorrencia)
    document.getElementById("export-final-ticket").addEventListener("click", exportarPdfChamado)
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
        chamadoAtual = chamado

        mostrarDados(chamado)
        mostrarRelatorioFinalizado(chamado)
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

function mostrarRelatorioFinalizado(chamado) {
    const painel = document.getElementById("closed-report-panel")
    const relatorio = [...chamado.history].reverse().find((item) => item.kind === "ocorrencia")
    painel.hidden = chamado.status !== "finalizado"
    escrever(
        "closed-report-content",
        relatorio ? relatorio.message : "Nenhum relatório/troubleshoot foi registrado para este chamado."
    )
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
        linha.appendChild(autor)

        if (item.kind === "ocorrencia") {
            const tipo = document.createElement("span")
            tipo.className = "history-kind"
            tipo.textContent = "Relatório/troubleshoot"
            linha.appendChild(tipo)
        }

        const mensagem = document.createElement("p")
        mensagem.textContent = item.message

        const data = document.createElement("time")
        data.textContent = formatarData(item.created_at)

        linha.append(mensagem, data)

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
    const estaFinalizado = chamado.status === "finalizado"

    // Só admin pode editar um chamado finalizado; técnicos operam apenas chamados ativos.
    const podeAlterar = ehAdmin || (ehTecnico && ehResponsavel && !estaFinalizado)

    // Painel de atendimento: só técnico e admin
    document.getElementById("ticket-controls").hidden = !(ehAdmin || (ehTecnico && !estaFinalizado))
    document.getElementById("occurrence-section").hidden = !(ehAdmin || ehTecnico) || estaFinalizado
    document.getElementById("export-final-ticket").hidden = ehAdmin || !estaFinalizado

    // Botão Assumir: técnico ou admin, chamado não finalizado e que ainda não é dele
    document.getElementById("assume-ticket").hidden = !((ehAdmin || ehTecnico) && !estaFinalizado && !ehResponsavel)

    // Técnico pode mudar o status; prioridade fica disponível apenas ao admin.
    document.getElementById("control-fields").hidden = !podeAlterar
    document.getElementById("control-priority-field").hidden = !ehAdmin || estaFinalizado
    document.getElementById("control-fields").classList.toggle("single-field", ehTecnico)
    document.getElementById("update-ticket").hidden = !podeAlterar
    document.getElementById("assume-note").hidden = podeAlterar

    // Os selects começam com os valores atuais do chamado
    document.getElementById("control-status").value = chamado.status
    document.getElementById("control-priority").value = chamado.priority
    const opcaoFinalizado = document.querySelector('#control-status option[value="finalizado"]')
    opcaoFinalizado.hidden = ehTecnico && !estaFinalizado
    opcaoFinalizado.disabled = ehTecnico && !estaFinalizado

    // Registrar solução: quem pode alterar, e o chamado ainda não finalizado
    document.getElementById("solution-section").hidden = !(podeAlterar && !estaFinalizado)

    // Chamados finalizados não exibem a ação de reabertura para solicitantes ou técnicos.
    document.getElementById("reopen-section").hidden = true
}

function exportarPdfChamado() {
    const chamado = chamadoAtual
    if (!chamado || chamado.status !== "finalizado" || usuarioLogado.role === "admin") return

    const janela = window.open("", "_blank")
    if (!janela) {
        mostrarMensagem(document.getElementById("action-message"), "Permita a abertura da janela do relatório para salvar em PDF.", true)
        return
    }

    const escaparHtml = function (valor) {
        return String(valor ?? "").replace(/[&<>"']/g, function (caractere) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[caractere]
        })
    }
    const relatorio = [...chamado.history].reverse().find((item) => item.kind === "ocorrencia")
    const historico = chamado.history.map((item) => `
      <li><strong>${escaparHtml(item.author_name)}</strong>${item.kind === "ocorrencia" ? " · Relatório/troubleshoot" : ""}
      <p>${escaparHtml(item.message)}</p><time>${escaparHtml(formatarData(item.created_at))}</time></li>
    `).join("")
    const conteudo = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório ${escaparHtml(numeroChamado(chamado.id))}</title>
<style>
  *{box-sizing:border-box}body{max-width:900px;margin:36px auto;padding:0 24px;color:#292b2d;font:13px Arial,sans-serif}
  h1{margin:0 0 6px;font-size:24px}.muted{margin:0 0 20px;color:#666}.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .item{padding:11px;border:1px solid #ddd;border-radius:5px}.item span{display:block;margin-bottom:5px;color:#666;font-size:11px}
  h2{margin:24px 0 9px;font-size:16px}.text{padding:12px;border:1px solid #ddd;border-radius:5px;white-space:pre-wrap;line-height:1.5}
  ol{padding:0;list-style:none}li{padding:12px 0;border-top:1px solid #ddd}li p{margin:6px 0}time{color:#666;font-size:11px}
  @page{size:A4;margin:16mm}@media print{body{margin:0 auto;padding:0}}
</style></head><body>
<h1>Relatório do chamado ${escaparHtml(numeroChamado(chamado.id))}</h1><p class="muted">${escaparHtml(chamado.title)}</p>
<div class="grid">
  <div class="item"><span>Solicitante</span>${escaparHtml(chamado.requester_name)}</div>
  <div class="item"><span>Técnico responsável</span>${escaparHtml(chamado.technician_name || "Sem responsável")}</div>
  <div class="item"><span>Categoria</span>${escaparHtml(rotulo(chamado.category))}</div>
  <div class="item"><span>Prioridade</span>${escaparHtml(rotulo(chamado.priority))}</div>
  <div class="item"><span>Abertura</span>${escaparHtml(formatarData(chamado.created_at))}</div>
  <div class="item"><span>Finalização</span>${escaparHtml(formatarData(chamado.finished_at))}</div>
</div>
<h2>Descrição</h2><div class="text">${escaparHtml(chamado.description)}</div>
<h2>Relatório/troubleshoot</h2><div class="text">${escaparHtml(relatorio?.message || "Nenhum relatório/troubleshoot registrado.")}</div>
<h2>Solução</h2><div class="text">${escaparHtml(chamado.solution || "Sem solução registrada.")}</div>
<h2>Histórico</h2><ol>${historico}</ol>
</body></html>`

    janela.document.open()
    janela.document.write(conteudo)
    janela.document.close()
    janela.focus()
    janela.print()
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

    const dados = { status: document.getElementById("control-status").value }
    if (usuarioLogado.role === "admin") {
        dados.priority = document.getElementById("control-priority").value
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
    const descricao = document.getElementById("occurrence-message").value.trim()
    if (Array.from(descricao).length < 20) {
        mostrarMensagem(mensagem, "Descreva o problema com pelo menos 20 caracteres.", true)
        document.getElementById("occurrence-message").focus()
        return
    }

    const dados = new FormData()
    dados.append("message", descricao)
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
