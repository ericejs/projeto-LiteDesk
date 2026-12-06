// USUARIOS.JS: lista de usuários (usuarios.html), só para o admin

const usuarioLogado = exigirLogin()

// Quem não é admin volta para o painel
if (usuarioLogado && usuarioLogado.role !== "admin") {
    window.location.href = "dashboard.html"
}

document.addEventListener("DOMContentLoaded", carregarUsuarios)

async function carregarUsuarios() {
    const corpoTabela = document.getElementById("users-body")
    const aviso = document.getElementById("users-list-state")

    try {
        // GET /users (o backend confere se é admin)
        const usuarios = await api("/users")

        if (usuarios.length === 0) {
            aviso.textContent = "Nenhum usuário cadastrado."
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

            corpoTabela.appendChild(linha)
        })

        aviso.hidden = true
    } catch (error) {
        aviso.textContent = error.message
    }
}