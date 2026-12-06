// CHAMADOS.JS: lista de chamados com busca e filtro (chamados.html)

exigirLogin()

// Guarda a lista que veio do backend, para filtrar sem buscar de novo
let todosChamados = []

document.addEventListener("DOMContentLoaded", function () {
    // Refaz a tabela a cada letra digitada e a cada troca de status
    document.getElementById("ticket-search").addEventListener("input", mostrarChamados)
    document.getElementById("status-filter").addEventListener("change", mostrarChamados)

    carregarChamados()
})

// Busca os chamados UMA vez no backend
async function carregarChamados() {
    try {
        todosChamados = await api("/tickets")
        mostrarChamados()
    } catch (error) {
        mostrarAviso(error.message)
    }
}

// Filtra a lista e monta a tabela
function mostrarChamados() {
    const busca = document.getElementById("ticket-search").value.trim().toLowerCase()
    const status = document.getElementById("status-filter").value

    const filtrados = todosChamados.filter(function (chamado) {
        // Junta os textos onde a busca vai procurar
        const texto = [
            numeroChamado(chamado.id),
            chamado.title,
            chamado.requester_name,
            chamado.technician_name || ""
        ].join(" ").toLowerCase()

        const passaNaBusca = texto.includes(busca)
        const passaNoStatus = status === "" || chamado.status === status

        return passaNaBusca && passaNoStatus
    })

    const corpoTabela = document.getElementById("tickets-body")
    corpoTabela.replaceChildren()   // limpa as linhas anteriores

    if (filtrados.length === 0) {
        if (todosChamados.length === 0) {
            mostrarAviso("Nenhum chamado encontrado.")
        } else {
            mostrarAviso("Nenhum chamado corresponde à busca.")
        }
        return
    }

    document.getElementById("tickets-state").hidden = true

    filtrados.forEach(function (chamado) {
        const linha = document.createElement("tr")

        adicionarCelula(linha, numeroChamado(chamado.id), "ticket-number")
        adicionarCelula(linha, chamado.title, "ticket-title-cell")
        adicionarCelula(linha, chamado.requester_name)
        adicionarCelula(linha, chamado.technician_name || "—")
        adicionarEtiqueta(linha, rotulo(chamado.priority), "priority-badge priority-" + chamado.priority)
        adicionarEtiqueta(linha, rotulo(chamado.status), "status-badge status-" + chamado.status.replace("_", "-"))
        adicionarCelula(linha, formatarData(chamado.created_at))

        // Link para a tela de detalhes, levando o id na URL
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

// Cria uma célula de texto simples
function adicionarCelula(linha, texto, classe) {
    const celula = document.createElement("td")
    celula.textContent = texto
    if (classe) {
        celula.className = classe
    }
    linha.appendChild(celula)
}

// Cria uma célula com etiqueta colorida (status ou prioridade)
function adicionarEtiqueta(linha, texto, classe) {
    const celula = document.createElement("td")
    const etiqueta = document.createElement("span")
    etiqueta.className = classe
    etiqueta.textContent = texto
    celula.appendChild(etiqueta)
    linha.appendChild(celula)
}

// Mostra uma mensagem no lugar da tabela
function mostrarAviso(texto) {
    const aviso = document.getElementById("tickets-state")
    aviso.textContent = texto
    aviso.hidden = false
}