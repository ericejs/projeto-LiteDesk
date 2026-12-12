// CADASTRO.JS: tela de cadastro (cadastro.html)
// Visitante: cria a própria conta, sempre como solicitante.
// Administrador cadastra qualquer perfil; supervisor cadastra apenas técnicos e solicitantes.

const usuarioLogado = pegarUsuario()
const podeAdministrar = ehAdminOuSupervisor(usuarioLogado)

// Quem está logado e não pode administrar não tem o que fazer aqui.
if (usuarioLogado && !podeAdministrar) {
    window.location.href = "dashboard.html"
}

document.addEventListener("DOMContentLoaded", function () {
    if (podeAdministrar) {
        // Administradores e supervisores podem cadastrar usuários.
        document.getElementById("menu").hidden = false
        document.getElementById("campo-perfil").hidden = false
        document.getElementById("link-voltar").hidden = true
        document.getElementById("titulo-cadastro").textContent = "Cadastrar usuário"
        document.getElementById("subtitulo-cadastro").textContent = usuarioLogado.role === "admin"
            ? "Crie contas de administradores, supervisores, técnicos e solicitantes."
            : "Crie contas de técnicos e solicitantes. A criação de perfis administrativos é exclusiva do administrador."
        if (usuarioLogado.role === "supervisor") {
            document.querySelectorAll('#role option[value="admin"], #role option[value="supervisor"]').forEach(function (opcao) {
                opcao.remove()
            })
        }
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
        if (podeAdministrar) {
            // O servidor aplica os limites de criação conforme o perfil.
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