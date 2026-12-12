const MINUTOS_SLA = {
    baixa: { assumir: 20, concluir: 60 },
    media: { assumir: 15, concluir: 30 },
    alta: { assumir: 5, concluir: 15 }
}

const FUSO_SLA = "America/Sao_Paulo"
const formatadorHorario = new Intl.DateTimeFormat("en-US", {
    timeZone: FUSO_SLA,
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23"
})
const DIAS_UTEIS = new Set(["Mon", "Tue", "Wed", "Thu", "Fri"])

function estaEmHorarioComercial(data) {
    const partes = Object.fromEntries(
        formatadorHorario.formatToParts(data).map((parte) => [parte.type, parte.value])
    )
    const hora = Number(partes.hour)
    return DIAS_UTEIS.has(partes.weekday) && hora >= 8 && hora < 18
}

export function adicionarMinutosComerciais(inicio, minutos) {
    if (!(inicio instanceof Date) || Number.isNaN(inicio.getTime())) {
        throw new TypeError("A data inicial do SLA deve ser válida.")
    }
    if (!Number.isInteger(minutos) || minutos < 0) {
        throw new RangeError("A duração do SLA deve ser um número inteiro não negativo.")
    }

    const prazo = new Date(inicio)
    let restantes = minutos
    let passos = 0

    while (restantes > 0) {
        passos += 1
        if (passos > 60 * 24 * 366) {
            throw new RangeError("O cálculo do prazo SLA excedeu o limite de um ano.")
        }
        if (estaEmHorarioComercial(prazo)) {
            restantes -= 1
        }
        prazo.setTime(prazo.getTime() + 60_000)
    }

    return prazo
}

export function calcularPrazosSla(criadoEm, prioridade) {
    const duracoes = MINUTOS_SLA[prioridade]
    if (!duracoes) {
        throw new RangeError("Prioridade inválida para cálculo de SLA.")
    }

    return {
        assume_sla_due_at: adicionarMinutosComerciais(criadoEm, duracoes.assumir),
        finish_sla_due_at: adicionarMinutosComerciais(criadoEm, duracoes.concluir)
    }
}
