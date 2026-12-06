// NOVO-CHAMADO.JS: abrir um chamado (novo-chamado.html)

exigirLogin()

document.addEventListener("DOMContentLoaded", function () {
    document.getElementById("new-ticket-form").addEventListener("submit", registrarChamado)
})

async function registrarChamado(event) {
    event.preventDefault()

    const formulario = event.target
    const mensagem = document.getElementById("new-ticket-message")
    const botao = formulario.querySelector('button[type="submit"]')

    const dados = {
        title: document.getElementById("title").value.trim(),
        description: document.getElementById("description").value.trim(),
        category: document.getElementById("category").value,
        priority: document.getElementById("priority").value
    }

    botao.disabled = true
    mostrarMensagem(mensagem, "", false)

    try {
        // POST /tickets (o backend pega o solicitante pelo token)
        const chamado = await api("/tickets", "POST", dados)

        mostrarMensagem(mensagem, `Chamado ${numeroChamado(chamado.id)} registrado com sucesso!`, false)
        formulario.reset()
    } catch (error) {
        mostrarMensagem(mensagem, error.message, true)
    }

    botao.disabled = false
}