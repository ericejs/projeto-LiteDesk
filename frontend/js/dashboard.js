// DASHBOARD.JS: painel com indicadores e lista de chamados (dashboard.html)

exigirLogin()

let chamadosDoPainel = []

document.addEventListener("DOMContentLoaded", function () {
    document.getElementById("dashboard-ticket-search").addEventListener("input", mostrarChamados)
    document.getElementById("dashboard-status-filter").addEventListener("change", mostrarChamados)
    carregarPainel()
})

async function carregarPainel() {
    const aviso = document.getElementById("dashboard-state")

    try {
        // Busca os chamados que o usuário pode ver (o backend aplica as regras do perfil)
        const chamados = await api("/tickets")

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
        mostrarChamados()
    } catch (error) {
        aviso.textContent = error.message
        const avisoChamados = document.getElementById("dashboard-tickets-state")
        avisoChamados.hidden = true
    }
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
        const link = document.createElement("a")
        link.className = "view-link"
        link.href = "detalhes-chamado.html?id=" + chamado.id
        link.textContent = "Visualizar"
        celulaLink.appendChild(link)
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