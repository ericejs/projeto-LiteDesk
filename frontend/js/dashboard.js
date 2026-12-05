// DASHBOARD.JS: painel com os totais de chamados (dashboard.html)

exigirLogin()

document.addEventListener("DOMContentLoaded", carregarPainel)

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

        // Coloca cada total no cartão correspondente
        for (const status in totais) {
            document.querySelector(`[data-metric="${status}"]`).textContent = totais[status]
        }

        aviso.hidden = true
    } catch (error) {
        aviso.textContent = error.message
    }
}