// NOVO-CHAMADO.JS: abrir um chamado (novo-chamado.html)

exigirLogin()
let seletorImagensChamado

document.addEventListener("DOMContentLoaded", function () {
    seletorImagensChamado = configurarSeletorImagens(
        "ticket-images",
        "ticket-image-preview",
        "ticket-image-message"
    )
    document.getElementById("new-ticket-form").addEventListener("submit", registrarChamado)
})

async function registrarChamado(event) {
    event.preventDefault()

    const formulario = event.target
    const mensagem = document.getElementById("new-ticket-message")
    const botao = formulario.querySelector('button[type="submit"]')

    const dados = new FormData()
    dados.append("title", document.getElementById("title").value.trim())
    dados.append("description", document.getElementById("description").value.trim())
    dados.append("category", document.getElementById("category").value)
    dados.append("priority", document.getElementById("priority").value)
    seletorImagensChamado.arquivos().forEach(function (imagem) {
        dados.append("images", imagem)
    })

    botao.disabled = true
    mostrarMensagem(mensagem, "", false)

    try {
        // POST /tickets (o backend pega o solicitante pelo token)
        const chamado = await api("/tickets", "POST", dados)

        mostrarMensagem(mensagem, `Chamado ${numeroChamado(chamado.id)} registrado com sucesso!`, false)
        formulario.reset()
        seletorImagensChamado.limpar()
    } catch (error) {
        mostrarMensagem(mensagem, error.message, true)
    }

    botao.disabled = false
}