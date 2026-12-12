exigirLogin()

document.addEventListener("DOMContentLoaded", function () {
    document.getElementById("mark-all-read").addEventListener("click", marcarTodasComoLidas)
    carregarNotificacoes()
    window.setInterval(function () {
        if (document.visibilityState === "visible") {
            carregarNotificacoes()
        }
    }, 30_000)
})

async function carregarNotificacoes() {
    const lista = document.getElementById("notification-list")
    const estado = document.getElementById("notifications-state")
    const botaoTodas = document.getElementById("mark-all-read")
    lista.replaceChildren()

    try {
        const notificacoes = await api("/notifications")
        const naoLidas = notificacoes.filter((item) => !item.read_at)
        botaoTodas.disabled = naoLidas.length === 0

        if (notificacoes.length === 0) {
            estado.textContent = "Você ainda não tem notificações."
            estado.hidden = false
            return
        }
        if (naoLidas.length === 0) {
            estado.textContent = "Você não tem notificações não lidas."
            estado.hidden = false
            return
        }

        estado.hidden = true
        naoLidas.forEach(function (notificacao) {
            const cartao = document.createElement("article")
            cartao.className = "notification-card"
            cartao.classList.add("notification-unread")

            const cabecalho = document.createElement("div")
            cabecalho.className = "notification-card-heading"

            const titulo = document.createElement("h2")
            titulo.textContent = notificacao.title
            cabecalho.appendChild(titulo)

            const data = document.createElement("time")
            data.dateTime = notificacao.created_at
            data.textContent = formatarData(notificacao.created_at)
            cabecalho.appendChild(data)

            const mensagem = document.createElement("p")
            mensagem.textContent = notificacao.message

            cartao.append(cabecalho, mensagem)

            const acoes = document.createElement("div")
            acoes.className = "notification-actions"
            if (notificacao.ticket_id) {
                const chamado = document.createElement("a")
                chamado.className = "view-link"
                chamado.href = `detalhes-chamado.html?id=${encodeURIComponent(notificacao.ticket_id)}`
                chamado.textContent = "Abrir chamado"
                chamado.addEventListener("click", async function (event) {
                    event.preventDefault()
                    const marcada = await marcarComoLida(notificacao.id)
                    if (marcada) {
                        window.location.href = chamado.href
                    }
                })
                acoes.appendChild(chamado)
            }

            cartao.appendChild(acoes)
            lista.appendChild(cartao)
        })
    } catch (error) {
        estado.textContent = error.message
        estado.hidden = false
    }
}

async function marcarComoLida(id) {
    const mensagem = document.getElementById("notifications-message")
    try {
        await api(`/notifications/${id}/read`, "PUT")
        await carregarNotificacoes()
        await atualizarContadorNotificacoes()
        mostrarMensagem(mensagem, "", false)
        return true
    } catch (error) {
        mostrarMensagem(mensagem, error.message, true)
        return false
    }
}

async function marcarTodasComoLidas() {
    const botao = document.getElementById("mark-all-read")
    const mensagem = document.getElementById("notifications-message")
    botao.disabled = true

    try {
        await api("/notifications/read-all", "PUT", {})
        await carregarNotificacoes()
        await atualizarContadorNotificacoes()
        mostrarMensagem(mensagem, "Notificações marcadas como lidas.", false)
    } catch (error) {
        mostrarMensagem(mensagem, error.message, true)
        botao.disabled = false
    }
}
