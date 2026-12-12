// USUARIOS.JS: lista de usuários (usuarios.html), para administradores e supervisores

const usuarioLogado = exigirLogin()
let usuarioEmEdicao = null

// Quem não pode administrar volta para o painel.
if (usuarioLogado && !ehAdminOuSupervisor(usuarioLogado)) {
    window.location.href = "dashboard.html"
}

document.addEventListener("DOMContentLoaded", function () {
    carregarUsuarios()
    document.getElementById("user-edit-form").addEventListener("submit", salvarEdicao)
    document.getElementById("cancel-user-edit").addEventListener("click", fecharEdicao)
    aplicarMascara("edit-phone", mascaraTelefone)
})

async function carregarUsuarios() {
    const corpoTabela = document.getElementById("users-body")
    const aviso = document.getElementById("users-list-state")

    try {
        // GET /users (o backend confere as permissões do perfil)
        const usuarios = await api("/users")
        corpoTabela.replaceChildren()

        if (usuarios.length === 0) {
            aviso.textContent = "Nenhum usuário cadastrado."
            aviso.hidden = false
            return
        }

        // Cria uma linha da tabela para cada usuário
        usuarios.forEach(function (usuario) {
            const linha = document.createElement("tr")

            const colunas = [
                usuario.name,
                mascaraCpf(usuario.cpf),
                usuario.email,
                usuario.phone,
                rotulo(usuario.role),
                usuario.active ? "Ativa" : "Desativada"
            ]

            colunas.forEach(function (valor) {
                const celula = document.createElement("td")
                celula.textContent = valor
                linha.appendChild(celula)
            })

            const celulaAcoes = document.createElement("td")
            const grupoAcoes = document.createElement("div")
            grupoAcoes.className = "user-action-group"

            if (usuarioLogado.role === "supervisor" && usuario.role === "admin") {
                celulaAcoes.textContent = "Perfil protegido"
                linha.appendChild(celulaAcoes)
                corpoTabela.appendChild(linha)
                return
            }

            const botaoEditar = document.createElement("button")
            botaoEditar.className = "user-row-action"
            botaoEditar.type = "button"
            botaoEditar.textContent = "Editar"
            botaoEditar.addEventListener("click", function () {
                abrirEdicao(usuario)
            })
            grupoAcoes.appendChild(botaoEditar)

            const botaoExcluir = document.createElement("button")
            botaoExcluir.className = "user-row-action"
            botaoExcluir.type = "button"
            botaoExcluir.textContent = "Excluir"
            botaoExcluir.disabled = usuario.id === usuarioLogado.id
            botaoExcluir.addEventListener("click", function () {
                excluirUsuario(usuario)
            })
            grupoAcoes.appendChild(botaoExcluir)

            celulaAcoes.appendChild(grupoAcoes)
            linha.appendChild(celulaAcoes)
            corpoTabela.appendChild(linha)
        })

        aviso.hidden = true
    } catch (error) {
        aviso.textContent = error.message
        aviso.hidden = false
    }
}

function abrirEdicao(usuario) {
    usuarioEmEdicao = usuario
    document.getElementById("edit-name").value = usuario.name
    document.getElementById("edit-email").value = usuario.email
    document.getElementById("edit-phone").value = usuario.phone
    const campoPerfil = document.getElementById("edit-role")
    campoPerfil.disabled = false
    Array.from(campoPerfil.options).forEach(function (opcao) {
        opcao.hidden = false
        opcao.disabled = false
    })
    if (usuarioLogado.role === "supervisor") {
        if (usuario.role === "supervisor") {
            campoPerfil.disabled = true
        } else {
            campoPerfil.querySelectorAll('option[value="admin"], option[value="supervisor"]').forEach(function (opcao) {
                opcao.hidden = true
                opcao.disabled = true
            })
        }
    }
    campoPerfil.value = usuario.role
    document.getElementById("edit-active").value = String(usuario.active)
    document.getElementById("user-edit-message").textContent = ""
    document.getElementById("user-edit-form").hidden = false
    document.getElementById("edit-name").focus()
}

function fecharEdicao() {
    usuarioEmEdicao = null
    document.getElementById("user-edit-form").hidden = true
}

async function salvarEdicao(event) {
    event.preventDefault()

    if (!usuarioEmEdicao) {
        return
    }

    const formulario = event.currentTarget
    const botao = formulario.querySelector('button[type="submit"]')
    const mensagem = document.getElementById("user-edit-message")
    const dados = {
        name: document.getElementById("edit-name").value.trim(),
        email: document.getElementById("edit-email").value.trim(),
        phone: document.getElementById("edit-phone").value.trim(),
        role: document.getElementById("edit-role").value,
        active: document.getElementById("edit-active").value === "true"
    }

    botao.disabled = true
    try {
        await api(`/users/${usuarioEmEdicao.id}`, "PUT", dados)
        fecharEdicao()
        await carregarUsuarios()
    } catch (error) {
        mostrarMensagem(mensagem, error.message, true)
    } finally {
        botao.disabled = false
    }
}

async function excluirUsuario(usuario) {
    if (!window.confirm(`Tem certeza que deseja excluir ${usuario.name}? Esta ação não pode ser desfeita.`)) {
        return
    }

    try {
        await api(`/users/${usuario.id}`, "DELETE")
        await carregarUsuarios()
    } catch (error) {
        window.alert(error.message)
    }
}