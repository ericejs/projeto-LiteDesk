// PERFIL.JS: ver e editar os próprios dados (perfil.html)

exigirLogin()

document.addEventListener("DOMContentLoaded", function () {
    aplicarMascara("profile-phone", mascaraTelefone)
    document.getElementById("profile-form").addEventListener("submit", salvarPerfil)

    carregarPerfil()
})

// Busca os dados completos de quem está logado
async function carregarPerfil() {
    const aviso = document.getElementById("profile-state")

    try {
        // GET /auth/me: a rota que testamos junto com o middleware
        const usuario = await api("/auth/me")

        document.getElementById("profile-name").value = usuario.name
        document.getElementById("profile-cpf").value = mascaraCpf(usuario.cpf)
        document.getElementById("profile-email").value = usuario.email
        document.getElementById("profile-phone").value = usuario.phone
        document.getElementById("profile-role").value = rotulo(usuario.role)

        aviso.hidden = true
    } catch (error) {
        aviso.textContent = error.message
    }
}

// Envia só nome, e-mail e telefone
async function salvarPerfil(event) {
    event.preventDefault()

    const mensagem = document.getElementById("profile-message")
    const botao = event.target.querySelector('button[type="submit"]')

    const dados = {
        name: document.getElementById("profile-name").value.trim(),
        email: document.getElementById("profile-email").value.trim(),
        phone: document.getElementById("profile-phone").value.trim()
    }

    botao.disabled = true
    mostrarMensagem(mensagem, "", false)

    try {
        // PUT /users/me: o backend mantém o perfil e o status atuais
        const atualizado = await api("/users/me", "PUT", dados)

        // Atualiza o nome guardado no navegador (usado no topo da tela)
        const usuario = pegarUsuario()
        usuario.name = atualizado.name
        usuario.email = atualizado.email
        salvarLogin(localStorage.getItem("token"), usuario)

        document.getElementById("usuario-logado").textContent = usuario.name + " · " + rotulo(usuario.role)

        mostrarMensagem(mensagem, "Perfil atualizado com sucesso!", false)
    } catch (error) {
        mostrarMensagem(mensagem, error.message, true)
    }

    botao.disabled = false
}