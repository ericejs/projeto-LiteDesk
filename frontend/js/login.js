// LOGIN.JS: tela de entrada (index.html)

// Se a pessoa já está logada, vai direto para o painel
if (pegarUsuario()) {
    window.location.href = "dashboard.html"
}

// Quando o HTML terminar de carregar, liga o formulário à função fazerLogin
document.addEventListener("DOMContentLoaded", function () {
    document.getElementById("login-form").addEventListener("submit", fazerLogin)
})

async function fazerLogin(event) {
    // Impede o navegador de recarregar a página ao enviar o formulário
    event.preventDefault()

    const email = document.getElementById("email").value.trim()
    const password = document.getElementById("password").value
    const mensagem = document.getElementById("login-message")
    const botao = event.target.querySelector("button")

    // Desliga o botão para evitar dois cliques seguidos
        botao.disabled = true
    mostrarMensagem(mensagem, "", false)

    try {
        // Mesmo pedido que você fazia no Thunder Client
        const resposta = await api("/auth/login", "POST", { email, password })

        // Guarda o token e o usuário
        salvarLogin(resposta.token, resposta.user)

        // Mostra a mensagem verde e vai para o painel depois de 1 segundo
        mostrarMensagem(mensagem, "Login realizado! Entrando...", false)
        setTimeout(function () {
            window.location.href = "dashboard.html"
        }, 1000)
    } catch (error) {
        // Mostra a mensagem do backend, como "E-mail ou senha incorretos."
        mostrarMensagem(mensagem, error.message, true)
        botao.disabled = false
    }
}