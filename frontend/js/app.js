// APP.JS: funções usadas por TODAS as telas.
// Cada HTML carrega este arquivo ANTES do JS da própria tela.

const CHAVE_TEMA = "litedesk-theme"

function aplicarTema(tema) {
    const temaAplicado = tema === "dark" ? "dark" : "light"
    document.documentElement.dataset.theme = temaAplicado
    const botao = document.getElementById("theme-toggle")
    if (botao) {
        const escuro = temaAplicado === "dark"
        botao.textContent = escuro ? "☀ Tema claro" : "☾ Tema escuro"
        botao.setAttribute("aria-label", escuro ? "Ativar tema claro" : "Ativar tema escuro")
        botao.setAttribute("aria-pressed", String(escuro))
    }
}

function configurarTema() {
    let temaSalvo = "light"
    try {
        temaSalvo = localStorage.getItem(CHAVE_TEMA) || "light"
    } catch (error) {
        // O tema continua funcionando durante esta visita se o armazenamento estiver bloqueado.
    }
    aplicarTema(temaSalvo)

    const botao = document.createElement("button")
    botao.id = "theme-toggle"
    botao.className = "theme-toggle"
    botao.type = "button"
    botao.addEventListener("click", function () {
        const proximoTema = document.documentElement.dataset.theme === "dark" ? "light" : "dark"
        try {
            localStorage.setItem(CHAVE_TEMA, proximoTema)
        } catch (error) {
            // A troca ainda vale para a página atual.
        }
        aplicarTema(proximoTema)
    })

    const topbar = document.querySelector(".topbar")
    if (topbar) {
        const acoes = document.createElement("div")
        acoes.className = "topbar-actions"
        const nomeUsuario = document.getElementById("usuario-logado")
        if (nomeUsuario && nomeUsuario.textContent) acoes.appendChild(nomeUsuario)
        acoes.appendChild(botao)
        topbar.appendChild(acoes)
    } else {
        botao.classList.add("theme-toggle-floating")
        document.body.appendChild(botao)
    }
    aplicarTema(document.documentElement.dataset.theme)
}

// Define o tema antes de montar as telas para evitar um flash no tema incorreto.
try {
    aplicarTema(localStorage.getItem(CHAVE_TEMA) || "light")
} catch (error) {
    aplicarTema("light")
}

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

    // FormData define seu próprio Content-Type com boundary para os arquivos
    if (dados) {
        if (dados instanceof FormData) {
            opcoes.body = dados
        } else {
            opcoes.headers["Content-Type"] = "application/json"
            opcoes.body = JSON.stringify(dados)
        }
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

async function apiArquivo(endereco) {
    const headers = {}
    const token = localStorage.getItem("token")
    if (token) {
        headers.Authorization = "Bearer " + token
    }

    const resposta = await fetch(endereco, { headers })
    if (resposta.status === 401 && endereco !== "/auth/login") {
        sair()
    }
    if (!resposta.ok) {
        const resultado = await resposta.json()
        throw new Error(resultado.message || "Erro ao carregar a imagem.")
    }

    return await resposta.blob()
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
    supervisor: "Supervisor",
    admin: "Administrador"
}

function rotulo(valor) {
    return ROTULOS[valor] || valor || "—"
}

function ehAdminOuSupervisor(usuario) {
    return usuario && (usuario.role === "admin" || usuario.role === "supervisor")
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

function configurarSeletorImagens(inputId, previewId, statusId) {
    const entrada = document.getElementById(inputId)
    const previa = document.getElementById(previewId)
    const status = document.getElementById(statusId)
    const imagens = []
    let urlsTemporarias = []
    const tiposPermitidos = ["image/jpeg", "image/png", "image/webp"]
    const maximoImagens = 5
    const maximoPorImagem = 5 * 1024 * 1024
    const maximoTotal = 15 * 1024 * 1024

    function renderizar() {
        urlsTemporarias.forEach(function (url) {
            URL.revokeObjectURL(url)
        })
        urlsTemporarias = []
        previa.replaceChildren()

        imagens.forEach(function (arquivo, indice) {
            const figura = document.createElement("figure")
            figura.className = "image-preview-item"

            const imagem = document.createElement("img")
            imagem.src = URL.createObjectURL(arquivo)
            imagem.alt = arquivo.name
            urlsTemporarias.push(imagem.src)

            const nome = document.createElement("figcaption")
            nome.textContent = arquivo.name

            const remover = document.createElement("button")
            remover.className = "image-remove-button"
            remover.type = "button"
            remover.textContent = "Remover"
            remover.setAttribute("aria-label", `Remover imagem ${arquivo.name}`)
            remover.addEventListener("click", function () {
                imagens.splice(indice, 1)
                renderizar()
                if (imagens.length === 0) {
                    status.textContent = ""
                    status.classList.remove("message-error", "message-success")
                } else {
                    mostrarMensagem(status, `${imagens.length} imagem(ns) pronta(s) para envio.`, false)
                }
            })

            figura.append(imagem, nome, remover)
            previa.appendChild(figura)
        })
    }

    entrada.addEventListener("change", function () {
        const erros = []
        Array.from(entrada.files || []).forEach(function (arquivo) {
            const tamanhoAtual = imagens.reduce((total, item) => total + item.size, 0)
            if (!tiposPermitidos.includes(arquivo.type)) {
                erros.push(`${arquivo.name}: use JPEG, PNG ou WebP.`)
            } else if (arquivo.size === 0 || arquivo.size > maximoPorImagem) {
                erros.push(`${arquivo.name}: cada imagem deve ter até 5 MB.`)
            } else if (imagens.length >= maximoImagens) {
                erros.push(`É permitido anexar até ${maximoImagens} imagens.`)
            } else if (tamanhoAtual + arquivo.size > maximoTotal) {
                erros.push("O tamanho total das imagens não pode ultrapassar 15 MB.")
            } else {
                imagens.push(arquivo)
            }
        })

        entrada.value = ""
        renderizar()
        if (erros.length > 0) {
            mostrarMensagem(status, erros.join(" "), true)
        } else if (imagens.length > 0) {
            mostrarMensagem(status, `${imagens.length} imagem(ns) pronta(s) para envio.`, false)
        }
    })

    return {
        arquivos: function () {
            return [...imagens]
        },
        limpar: function () {
            imagens.length = 0
            entrada.value = ""
            renderizar()
            status.textContent = ""
            status.classList.remove("message-error", "message-success")
        }
    }
}

// Adiciona um controle para alternar a visibilidade dos campos de senha
function configurarAlternanciaSenha() {
    document.querySelectorAll('input[type="password"]').forEach(function (campo) {
        const envolve = document.createElement("div")
        envolve.className = "password-input"
        campo.parentNode.insertBefore(envolve, campo)
        envolve.appendChild(campo)

        const botao = document.createElement("button")
        botao.className = "password-toggle"
        botao.type = "button"
        botao.textContent = "Mostrar"
        botao.setAttribute("aria-label", "Mostrar senha")
        botao.setAttribute("aria-controls", campo.id)
        botao.setAttribute("aria-pressed", "false")
        botao.addEventListener("click", function () {
            const mostrar = campo.type === "password"
            campo.type = mostrar ? "text" : "password"
            botao.textContent = mostrar ? "Ocultar" : "Mostrar"
            botao.setAttribute("aria-label", mostrar ? "Ocultar senha" : "Mostrar senha")
            botao.setAttribute("aria-pressed", String(mostrar))
        })
        envolve.appendChild(botao)
    })
}

// ===== MENU =====

// Ajusta o menu conforme quem está logado
function montarMenu() {
    const usuario = pegarUsuario()
    const podeAdministrar = ehAdminOuSupervisor(usuario)

    // Itens administrativos aparecem para administradores e supervisores.
    document.querySelectorAll("[data-admin-only]").forEach(function (item) {
        item.hidden = !podeAdministrar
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

    configurarLinkNotificacoes(usuario)
}

function configurarLinkNotificacoes(usuario) {
    const sideNav = document.querySelector(".side-nav")
    if (!usuario || !localStorage.getItem("token") || !sideNav) {
        return
    }

    const link = document.createElement("a")
    link.className = "nav-link"
    link.href = "notificacoes.html"
    if (window.location.pathname.endsWith("/notificacoes.html")) {
        link.classList.add("is-active")
    }

    const icone = document.createElement("span")
    icone.className = "nav-icon"
    icone.setAttribute("aria-hidden", "true")
    icone.textContent = "♢"

    const texto = document.createElement("span")
    texto.textContent = "Notificações"

    const contador = document.createElement("span")
    contador.className = "notification-nav-count"
    contador.id = "notification-nav-count"
    contador.hidden = true
    contador.setAttribute("aria-label", "notificações não lidas")

    link.append(icone, texto, contador)
    sideNav.appendChild(link)
    atualizarContadorNotificacoes()
    window.setInterval(atualizarContadorNotificacoes, 60_000)
}

async function atualizarContadorNotificacoes() {
    const contador = document.getElementById("notification-nav-count")
    if (!contador) {
        return
    }

    try {
        const resultado = await api("/notifications/unread-count")
        contador.textContent = resultado.count > 99 ? "99+" : String(resultado.count)
        contador.hidden = resultado.count === 0
    } catch (error) {
        console.error("Não foi possível carregar o contador de notificações.", error)
    }
}

// Roda o montarMenu quando o HTML terminar de carregar
document.addEventListener("DOMContentLoaded", montarMenu)
document.addEventListener("DOMContentLoaded", configurarAlternanciaSenha)
document.addEventListener("DOMContentLoaded", configurarTema)
