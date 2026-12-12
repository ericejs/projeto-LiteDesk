// DASHBOARD.JS: painel com indicadores e lista de chamados (dashboard.html)

const usuarioLogado = exigirLogin()

let chamadosDoPainel = []
let relatorioChamados = []

document.addEventListener("DOMContentLoaded", function () {
    document.getElementById("dashboard-ticket-search").addEventListener("input", mostrarChamados)
    document.getElementById("dashboard-status-filter").addEventListener("change", mostrarChamados)
    document.getElementById("export-report").addEventListener("click", exportarRelatorioPdf)
    document.getElementById("dashboard-tickets-body").addEventListener("click", exportarRelatorioIndividual)
    carregarPainel()
})

async function carregarPainel() {
    const aviso = document.getElementById("dashboard-state")

    try {
        // Busca os chamados que o usuário pode ver (o backend aplica as regras do perfil)
        const relatorio = await api("/tickets/report")
        const chamados = relatorio.tickets
        relatorioChamados = chamados

        // Começa todos os totais em zero
        const totais = {
            aberto: 0,
            pendente: 0,
            em_atendimento: 0,
            finalizado: 0
        }

        // Soma 1 no total do status de cada chamado
        chamados.forEach(function (chamado) {
            totais[chamado.status]++
        })

        chamadosDoPainel = chamados

        // Coloca cada total no cartão correspondente
        for (const status in totais) {
            document.querySelector(`[data-metric="${status}"]`).textContent = totais[status]
        }

        aviso.hidden = true
        mostrarMetricasRelatorio(relatorio.metrics)
        if (ehAdminOuSupervisor(usuarioLogado)) {
            const botaoRelatorio = document.getElementById("export-report")
            botaoRelatorio.hidden = false
            botaoRelatorio.disabled = false
        }
        mostrarChamados()
    } catch (error) {
        aviso.textContent = error.message
        const avisoChamados = document.getElementById("dashboard-tickets-state")
        avisoChamados.hidden = true
    }
}

function mostrarMetricasRelatorio(metricas) {
    document.getElementById("average-first-response").textContent = formatarDuracao(metricas.averageFirstResponseMinutes)
    document.getElementById("first-response-count").textContent = `${metricas.firstResponseCount} de ${metricas.total} chamado(s) com atendimento registrado`
    document.getElementById("average-resolution").textContent = formatarDuracao(metricas.averageResolutionMinutes)
    document.getElementById("resolution-count").textContent = `${metricas.resolvedCount} chamado(s) finalizado(s) com data de resolução`
}

function formatarDuracao(minutos) {
    if (minutos === null || !Number.isFinite(minutos)) {
        return "Sem dados"
    }

    let restante = Math.max(0, Math.round(minutos))
    const dias = Math.floor(restante / 1440)
    restante %= 1440
    const horas = Math.floor(restante / 60)
    const mins = restante % 60
    const partes = []

    if (dias) partes.push(`${dias} d`)
    if (horas) partes.push(`${horas} h`)
    if (mins || partes.length === 0) partes.push(`${mins} min`)
    return partes.join(" ")
}

function exportarRelatorioPdf() {
    if (!ehAdminOuSupervisor(usuarioLogado)) return

    const janela = window.open("", "_blank")
    const estado = document.getElementById("report-state")
    if (!janela) {
        mostrarMensagem(estado, "Permita a abertura da janela do relatório para salvar em PDF.", true)
        return
    }

    const escaparHtml = function (valor) {
        return String(valor ?? "").replace(/[&<>"']/g, function (caractere) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[caractere]
        })
    }
    const duracaoDoChamado = function (inicio, fim) {
        if (!inicio || !fim) return "Sem registro"
        return formatarDuracao((new Date(fim).getTime() - new Date(inicio).getTime()) / 60000)
    }
    const linhas = relatorioChamados.map(function (chamado) {
        const avaliacao = chamado.rating
            ? `${chamado.rating}/5 estrelas`
            : "Sem avaliação"
        return `<tr>
            <td>${escaparHtml(numeroChamado(chamado.id))}</td>
            <td>${escaparHtml(chamado.title)}</td>
            <td>${escaparHtml(chamado.requester_name)}</td>
            <td>${escaparHtml(chamado.technician_name || "Sem responsável")}</td>
            <td>${escaparHtml(rotulo(chamado.category))}</td>
            <td>${escaparHtml(rotulo(chamado.priority))}</td>
            <td>${escaparHtml(rotulo(chamado.status))}</td>
            <td>${escaparHtml(formatarData(chamado.created_at))}</td>
            <td>${escaparHtml(duracaoDoChamado(chamado.created_at, chamado.first_response_at))}</td>
            <td>${escaparHtml(duracaoDoChamado(chamado.created_at, chamado.finished_at))}</td>
            <td>${escaparHtml(avaliacao)}${chamado.rating_comment ? `<br>${escaparHtml(chamado.rating_comment)}` : ""}</td>
        </tr>`
    }).join("")
    const metricas = {
        primeiroAtendimento: document.getElementById("average-first-response").textContent,
        resolucao: document.getElementById("average-resolution").textContent,
        geradoEm: formatarData(new Date().toISOString())
    }
    const conteudo = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Relatório LiteDesk</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 28px; color: #292b2d; font: 12px Arial, sans-serif; }
    header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-bottom: 22px; }
    .brand { display: flex; align-items: center; gap: 9px; margin-bottom: 14px; color: #292b2d; font-size: 17px; font-weight: 800; letter-spacing: -.04em; }
    .brand-mark { display: inline-grid; width: 30px; height: 30px; place-items: center; border-radius: 8px; background: #bd583d; color: #fff; font-size: 15px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    h1 { margin: 0 0 6px; font-size: 24px; }
    p { margin: 0; color: #666; }
    .generated { text-align: right; white-space: nowrap; }
    .summary { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 22px; }
    .metric { padding: 14px; border: 1px solid #ddd; border-radius: 6px; }
    .metric span { display: block; color: #666; }
    .metric strong { display: block; margin-top: 8px; font-size: 20px; }
    h2 { margin: 0 0 10px; font-size: 16px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 7px 6px; border: 1px solid #ddd; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
    th { background: #f2f0ec; font-size: 10px; }
    td { font-size: 10px; }
    .empty { padding: 18px; border: 1px dashed #bbb; text-align: center; color: #666; }
    @page { size: A4 landscape; margin: 12mm; }
    @media print { body { margin: 0; } tr { break-inside: avoid; } }
  </style>
</head>
<body>
  <header>
    <div><div class="brand"><span class="brand-mark" aria-hidden="true">L</span><span>LiteDesk</span></div><h1>Relatório de atendimento</h1><p>${relatorioChamados.length} chamado(s)</p></div>
    <p class="generated">Gerado em ${escaparHtml(metricas.geradoEm)}</p>
  </header>
  <section class="summary" aria-label="Métricas">
    <div class="metric"><span>Tempo médio até o primeiro atendimento (${escaparHtml(document.getElementById("first-response-count").textContent)})</span><strong>${escaparHtml(metricas.primeiroAtendimento)}</strong></div>
    <div class="metric"><span>Tempo médio até a resolução (${escaparHtml(document.getElementById("resolution-count").textContent)})</span><strong>${escaparHtml(metricas.resolucao)}</strong></div>
  </section>
  <h2>Chamados</h2>
  ${linhas ? `<table><thead><tr><th>Número</th><th>Título</th><th>Solicitante</th><th>Técnico</th><th>Categoria</th><th>Prioridade</th><th>Status</th><th>Abertura</th><th>Até primeiro atendimento</th><th>Até resolução</th><th>Avaliação / comentário</th></tr></thead><tbody>${linhas}</tbody></table>` : '<p class="empty">Nenhum chamado disponível para exportar.</p>'}
</body>
</html>`

    janela.document.open()
    janela.document.write(conteudo)
    janela.document.close()
    janela.focus()
    janela.print()
}

function exportarRelatorioIndividual(event) {
    if (ehAdminOuSupervisor(usuarioLogado)) return
    const botao = event.target.closest("[data-export-ticket]")
    if (!botao) return

    const chamado = relatorioChamados.find((item) => String(item.id) === botao.dataset.exportTicket)
    if (!chamado || chamado.status !== "finalizado") return

    const janela = window.open("", "_blank")
    if (!janela) {
        mostrarMensagem(document.getElementById("report-state"), "Permita a abertura da janela do relatório para salvar em PDF.", true)
        return
    }

    const escaparHtml = function (valor) {
        return String(valor ?? "").replace(/[&<>"']/g, function (caractere) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[caractere]
        })
    }
    const inicio = new Date(chamado.created_at).getTime()
    const primeiroAtendimento = chamado.first_response_at
        ? formatarDuracao((new Date(chamado.first_response_at).getTime() - inicio) / 60000)
        : "Sem registro"
    const resolucao = chamado.finished_at
        ? formatarDuracao((new Date(chamado.finished_at).getTime() - inicio) / 60000)
        : "Sem registro"
    const avaliacao = chamado.rating
        ? `${chamado.rating} de 5 estrelas`
        : "Sem avaliação registrada."
    const conteudo = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>Relatório ${escaparHtml(numeroChamado(chamado.id))}</title>
  <style>
    * { box-sizing: border-box; }
    body { max-width: 900px; margin: 40px auto; padding: 0 24px; color: #292b2d; font: 14px Arial, sans-serif; }
    .brand { display: flex; align-items: center; gap: 9px; margin-bottom: 18px; font-size: 17px; font-weight: 800; letter-spacing: -.04em; }
    .brand-mark { display: inline-grid; width: 30px; height: 30px; place-items: center; border-radius: 8px; background: #bd583d; color: #fff; font-size: 15px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    h1 { margin-bottom: 5px; font-size: 24px; }
    .subtitle { margin: 0 0 24px; color: #666; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .item { padding: 12px; border: 1px solid #ddd; border-radius: 5px; }
    .item span { display: block; margin-bottom: 6px; color: #666; font-size: 11px; }
    .item strong { font-weight: 600; }
    h2 { margin: 26px 0 10px; font-size: 16px; }
    .solution { min-height: 50px; padding: 14px; border: 1px solid #ddd; border-radius: 5px; white-space: pre-wrap; line-height: 1.5; }
    @page { size: A4; margin: 18mm; }
    @media print { body { margin: 0 auto; padding: 0; } }
  </style>
</head>
<body>
  <div class="brand"><span class="brand-mark" aria-hidden="true">L</span><span>LiteDesk</span></div>
  <h1>Relatório do chamado ${escaparHtml(numeroChamado(chamado.id))}</h1>
  <p class="subtitle">${escaparHtml(chamado.title)}</p>
  <div class="grid">
    <div class="item"><span>Status</span><strong>${escaparHtml(rotulo(chamado.status))}</strong></div>
    <div class="item"><span>Categoria</span><strong>${escaparHtml(rotulo(chamado.category))}</strong></div>
    <div class="item"><span>Prioridade</span><strong>${escaparHtml(rotulo(chamado.priority))}</strong></div>
    <div class="item"><span>Solicitante</span><strong>${escaparHtml(chamado.requester_name)}</strong></div>
    <div class="item"><span>Técnico responsável</span><strong>${escaparHtml(chamado.technician_name || "Sem responsável")}</strong></div>
    <div class="item"><span>Abertura</span><strong>${escaparHtml(formatarData(chamado.created_at))}</strong></div>
    <div class="item"><span>Primeiro atendimento</span><strong>${escaparHtml(primeiroAtendimento)}</strong></div>
    <div class="item"><span>Finalização</span><strong>${escaparHtml(formatarData(chamado.finished_at))}</strong></div>
    <div class="item"><span>Tempo até a resolução</span><strong>${escaparHtml(resolucao)}</strong></div>
    <div class="item"><span>Avaliação do atendimento</span><strong>${escaparHtml(avaliacao)}</strong></div>
  </div>
  <h2>Descrição</h2>
  <div class="solution">${escaparHtml(chamado.description)}</div>
  <h2>Relatório/troubleshoot</h2>
  <div class="solution">${escaparHtml(chamado.troubleshoot_report || "Nenhum relatório/troubleshoot registrado.")}</div>
  <h2>Comentário da avaliação</h2>
  <div class="solution">${escaparHtml(chamado.rating_comment || "Sem comentário registrado.")}</div>
</body>
</html>`

    janela.document.open()
    janela.document.write(conteudo)
    janela.document.close()
    janela.focus()
    janela.print()
}

function mostrarChamados() {
    const busca = document.getElementById("dashboard-ticket-search").value.trim().toLowerCase()
    const status = document.getElementById("dashboard-status-filter").value
    const filtrados = chamadosDoPainel.filter(function (chamado) {
        const texto = [
            numeroChamado(chamado.id),
            chamado.title,
            chamado.requester_name,
            chamado.technician_name || ""
        ].join(" ").toLowerCase()

        return texto.includes(busca) && (status === "" || chamado.status === status)
    })

    const corpoTabela = document.getElementById("dashboard-tickets-body")
    const aviso = document.getElementById("dashboard-tickets-state")
    corpoTabela.replaceChildren()

    if (filtrados.length === 0) {
        aviso.textContent = chamadosDoPainel.length === 0
            ? "Nenhum chamado encontrado."
            : "Nenhum chamado corresponde à busca."
        aviso.hidden = false
        return
    }

    aviso.hidden = true

    filtrados.forEach(function (chamado) {
        const linha = document.createElement("tr")

        adicionarCelulaPainel(linha, numeroChamado(chamado.id), "ticket-number")
        adicionarCelulaPainel(linha, chamado.title, "ticket-title-cell")
        adicionarCelulaPainel(linha, chamado.requester_name)
        adicionarCelulaPainel(linha, chamado.technician_name || "—")
        adicionarEtiquetaPainel(linha, rotulo(chamado.priority), "priority-badge priority-" + chamado.priority)
        adicionarEtiquetaPainel(linha, rotulo(chamado.status), "status-badge status-" + chamado.status.replace("_", "-"))
        adicionarCelulaPainel(linha, formatarData(chamado.created_at))

        const celulaLink = document.createElement("td")
        const acoes = document.createElement("div")
        acoes.className = "ticket-row-actions"
        const link = document.createElement("a")
        link.className = "view-link"
        link.href = "detalhes-chamado.html?id=" + chamado.id
        link.textContent = "Visualizar"
        acoes.appendChild(link)
        if (!ehAdminOuSupervisor(usuarioLogado) && chamado.status === "finalizado") {
            const botaoRelatorio = document.createElement("button")
            botaoRelatorio.className = "user-row-action"
            botaoRelatorio.type = "button"
            botaoRelatorio.dataset.exportTicket = chamado.id
            botaoRelatorio.textContent = "Relatório PDF"
            botaoRelatorio.setAttribute("aria-label", `Exportar relatório PDF do chamado ${numeroChamado(chamado.id)}`)
            acoes.appendChild(botaoRelatorio)
        }
        celulaLink.appendChild(acoes)
        linha.appendChild(celulaLink)

        corpoTabela.appendChild(linha)
    })
}

function adicionarCelulaPainel(linha, texto, classe) {
    const celula = document.createElement("td")
    celula.textContent = texto
    if (classe) {
        celula.className = classe
    }
    linha.appendChild(celula)
}

function adicionarEtiquetaPainel(linha, texto, classe) {
    const celula = document.createElement("td")
    const etiqueta = document.createElement("span")
    etiqueta.className = classe
    etiqueta.textContent = texto
    celula.appendChild(etiqueta)
    linha.appendChild(celula)
}
