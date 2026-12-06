// APP.JS: funções usadas por TODAS as telas.
// Cada HTML carrega este arquivo ANTES do JS da própria tela.

// ===== USUÁRIO LOGADO =====

// Guarda o token e os dados do usuário no navegador
function salvarLogin(token, usuario) {
    localStorage.setItem("token", token)
    localStorage.setItem("usuario", JSON.stringify(usuario))
}

// Devolve o usuário logado, ou null se ninguém estiver logado
function pegarUsuario() {
    const texto = localStorage.getItem("usuario")
    return texto ? JSON.parse(texto) : null
}

// Apaga o login e volta para a tela de entrada
function sair() {
    localStorage.removeItem("token")
    localStorage.removeItem("usuario")
    window.location.href = "index.html"
}

// Usado no início das telas internas: se não estiver logado, manda para o login
function exigirLogin() {
    const usuario = pegarUsuario()
    if (!usuario) {
        window.location.href = "index.html"
        return null
    }
    return usuario
}

// ===== COMUNICAÇÃO COM O BACKEND =====

// Faz um pedido para a API e devolve a resposta em JSON
async function api(endereco, metodo = "GET", dados) {
    const opcoes = {
        method: metodo,
        headers: {}
    }

    // Envia o token (crachá) se a pessoa estiver logada
    const token = localStorage.getItem("token")
    if (token) {
        opcoes.headers.Authorization = "Bearer " + token
    }

    // Envia os dados do formulário em JSON
    if (dados) {
        opcoes.headers["Content-Type"] = "application/json"
        opcoes.body = JSON.stringify(dados)
    }

    const resposta = await fetch(endereco, opcoes)
    const resultado = await resposta.json()

    // Token vencido ou inválido: faz o login de novo
    if (resposta.status === 401 && endereco !== "/auth/login") {
        sair()
    }

    // Qualquer erro (400, 403, 404, 409...) vira uma mensagem para a tela
    if (!resposta.ok) {
        throw new Error(resultado.message || "Erro ao comunicar com o servidor.")
    }

    return resultado
}

// ===== TEXTOS PARA A TELA =====

// Transforma os valores do banco em textos bonitos
const ROTULOS = {
    aberto: "Aberto",
    pendente: "Pendente",
    em_atendimento: "Em atendimento",
    finalizado: "Finalizado",
    baixa: "Baixa",
    media: "Média",
    alta: "Alta",
    hardware: "Hardware",
    software: "Software",
    rede: "Rede",
    acesso: "Acesso/Permissão",
    outros: "Outros",
    solicitante: "Solicitante",
    tecnico: "Técnico",
    admin: "Administrador"
}

function rotulo(valor) {
    return ROTULOS[valor] || valor || "—"
}

// "2026-12-04T13:30:00Z" vira "04/12/2026, 10:30"
function formatarData(valor) {
    if (!valor) {
        return "—"
    }
    return new Date(valor).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
}

// 7 vira "#0007"
function numeroChamado(id) {
    return "#" + String(id).padStart(4, "0")
}

// Mostra uma mensagem num elemento: vermelha se for erro, verde se for sucesso
function mostrarMensagem(elemento, texto, ehErro) {
    elemento.textContent = texto
    elemento.classList.toggle("message-error", ehErro)
    elemento.classList.toggle("message-success", !ehErro)
}

// ===== MÁSCARAS =====

// "12345678909" vira "123.456.789-09"
function mascaraCpf(valor) {
    const numeros = valor.replace(/\D/g, "").slice(0, 11)

    return numeros
        .replace(/(\d{3})(\d)/, "$1.$2")
        .replace(/(\d{3})(\d)/, "$1.$2")
        .replace(/(\d{3})(\d{1,2})$/, "$1-$2")
}

// "11912345678" vira "(11) 91234-5678" (celular) ou "(11) 1234-5678" (fixo)
function mascaraTelefone(valor) {
    const numeros = valor.replace(/\D/g, "").slice(0, 11)

    if (numeros.length > 10) {
        return numeros.replace(/(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3")
    }
    if (numeros.length > 6) {
        return numeros.replace(/(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3")
    }
    if (numeros.length > 2) {
        return numeros.replace(/(\d{2})(\d{0,5})/, "($1) $2")
    }
    if (numeros.length > 0) {
        return "(" + numeros
    }
    return ""
}

// Liga uma máscara a um campo: formata a cada tecla digitada
function aplicarMascara(idDoCampo, funcaoMascara) {
    const campo = document.getElementById(idDoCampo)

    if (campo) {
        campo.addEventListener("input", function () {
            campo.value = funcaoMascara(campo.value)
        })
    }
}


// ===== MENU =====

// Ajusta o menu conforme quem está logado
function montarMenu() {
    const usuario = pegarUsuario()
    const ehAdmin = usuario && usuario.role === "admin"

    // Itens marcados com data-admin-only só aparecem para o admin
    document.querySelectorAll("[data-admin-only]").forEach(function (item) {
        item.hidden = !ehAdmin
    })

    // Mostra o nome e o perfil no topo da tela
    const nomeUsuario = document.getElementById("usuario-logado")
    if (nomeUsuario && usuario) {
        nomeUsuario.textContent = usuario.name + " · " + rotulo(usuario.role)
    }

    // Liga o botão Sair
    const botaoSair = document.getElementById("botao-sair")
    if (botaoSair) {
        botaoSair.addEventListener("click", sair)
    }
}

// Roda o montarMenu quando o HTML terminar de carregar
document.addEventListener("DOMContentLoaded", montarMenu)