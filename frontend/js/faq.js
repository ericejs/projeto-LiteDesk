exigirLogin()

document.addEventListener("DOMContentLoaded", function () {
    const busca = document.getElementById("faq-search")
    const itens = [...document.querySelectorAll("[data-faq-item]")]
    const grupos = [...document.querySelectorAll(".faq-group")]
    const resultados = document.getElementById("faq-results")
    const vazio = document.getElementById("faq-empty")

    function normalizar(texto) {
        return texto.normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "")
    }

    function filtrarPerguntas() {
        const termo = normalizar(busca.value.trim())
        let quantidadeVisivel = 0

        itens.forEach(function (item) {
            const corresponde = normalizar(item.textContent).includes(termo)
            item.hidden = !corresponde
            if (corresponde) quantidadeVisivel++
        })

        grupos.forEach(function (grupo) {
            grupo.hidden = !grupo.querySelector("[data-faq-item]:not([hidden])")
        })

        resultados.textContent = `${quantidadeVisivel} ${quantidadeVisivel === 1 ? "resposta encontrada" : "respostas encontradas"}.`
        vazio.hidden = quantidadeVisivel > 0
    }

    busca.addEventListener("input", filtrarPerguntas)
    filtrarPerguntas()
})
