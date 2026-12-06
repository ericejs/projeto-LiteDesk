// CADASTRO.JS: tela de cadastro (cadastro.html)
// Visitante: cria a própria conta, sempre como solicitante.
// Admin: cadastra qualquer tipo de usuário.

const usuarioLogado = pegarUsuario()
const ehAdmin = usuarioLogado && usuarioLogado.role === "admin"

// Quem está logado e não é admin não tem o que fazer aqui
if (usuarioLogado && !ehAdmin) {
    window.location.href = "dashboard.html"
}

document.addEventListener("DOMContentLoaded", function () {
    if (ehAdmin) {
        // Admin: mostra o menu e o campo "Tipo de usuário"
        document.getElementById("menu").hidden = false
        document.getElementById("campo-perfil").hidden = false
        document.getElementById("link-voltar").hidden = true
        document.getElementById("titulo-cadastro").textContent = "Cadastrar usuário"
        document.getElementById("subtitulo-cadastro").textContent = "Crie contas de administradores, técnicos e solicitantes."
    }

    // Formata CPF e telefone enquanto a pessoa digita
    aplicarMascara("cpf", mascaraCpf)
    aplicarMascara("phone", mascaraTelefone)

    document.getElementById("cadastro-form").addEventListener("submit", cadastrar)
})

async function cadastrar(event) {
    event.preventDefault()

    const formulario = event.target
    const mensagem = document.getElementById("cadastro-message")
    const botao = formulario.querySelector('button[type="submit"]')

    const dados = {
        name: document.getElementById("name").value.trim(),
        cpf: document.getElementById("cpf").value.trim(),
        email: document.getElementById("email").value.trim(),
        phone: document.getElementById("phone").value.trim(),
        password: document.getElementById("password").value
    }

    botao.disabled = true

    try {
        if (ehAdmin) {
            // Admin escolhe o tipo e usa a rota protegida
            dados.role = document.getElementById("role").value
            const novoUsuario = await api("/users", "POST", dados)

            mostrarMensagem(mensagem, `${novoUsuario.name} cadastrado como ${rotulo(novoUsuario.role)}.`, false)
            formulario.reset()
            botao.disabled = false
        } else {
            // Visitante usa a rota pública (o backend grava como solicitante)
            await api("/users/register", "POST", dados)

            mostrarMensagem(mensagem, "Conta criada! Indo para o login...", false)
            setTimeout(function () {
                window.location.href = "index.html"
            }, 2000)
        }
    } catch (error) {
        mostrarMensagem(mensagem, error.message, true)
        botao.disabled = false
    }
}