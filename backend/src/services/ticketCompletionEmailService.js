import nodemailer from "nodemailer"
import PDFDocument from "pdfkit"

let transport

const NOMES = {
    aberto: "Aberto",
    pendente: "Pendente",
    em_atendimento: "Em atendimento",
    finalizado: "Finalizado",
    hardware: "Hardware",
    software: "Software",
    rede: "Rede",
    acesso: "Acesso",
    outros: "Outros",
    baixa: "Baixa",
    media: "Média",
    alta: "Alta"
}

function rotulo(valor) {
    return NOMES[valor] || valor || "Sem registro"
}

function escaparHtml(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, (caractere) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[caractere])
}

function numeroChamado(id) {
    return `#${String(id).padStart(4, "0")}`
}

function formatarData(valor) {
    if (!valor) return "Sem registro"
    const data = new Date(valor)
    if (Number.isNaN(data.getTime())) return "Sem registro"
    return new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Sao_Paulo"
    }).format(data)
}

function formatarDuracao(inicio, fim) {
    if (!inicio || !fim) return "Sem registro"

    let restante = Math.max(0, Math.round((new Date(fim) - new Date(inicio)) / 60000))
    const dias = Math.floor(restante / 1440)
    restante %= 1440
    const horas = Math.floor(restante / 60)
    const minutos = restante % 60
    const partes = []

    if (dias) partes.push(`${dias} d`)
    if (horas) partes.push(`${horas} h`)
    if (minutos || partes.length === 0) partes.push(`${minutos} min`)
    return partes.join(" ")
}

function dadosRelatorio(chamado) {
    return {
        avaliacao: chamado.rating === null || chamado.rating === undefined
            ? "Sem avaliação registrada."
            : `${chamado.rating} de 5 estrelas`,
        comentario: chamado.rating_comment || "Sem comentário registrado.",
        metadados: [
            ["Status", rotulo(chamado.status)],
            ["Categoria", rotulo(chamado.category)],
            ["Prioridade", rotulo(chamado.priority)],
            ["Solicitante", chamado.requester_name],
            ["Técnico responsável", chamado.technician_name || "Sem responsável"],
            ["Abertura", formatarData(chamado.created_at)],
            ["Primeiro atendimento", formatarData(chamado.first_response_at)],
            ["Finalização", formatarData(chamado.finished_at)],
            ["Tempo até a resolução", formatarDuracao(chamado.created_at, chamado.finished_at)],
            ["Avaliação do atendimento", chamado.rating === null || chamado.rating === undefined
                ? "Sem avaliação registrada."
                : `${chamado.rating} de 5 estrelas`]
        ]
    }
}

export function criarRelatorioHtml(chamado) {
    const dados = dadosRelatorio(chamado)
    const linhas = []

    for (let indice = 0; indice < dados.metadados.length; indice += 2) {
        const celulas = dados.metadados.slice(indice, indice + 2).map(([rotuloCampo, valor]) => `
          <td width="50%" valign="top" style="padding:10px;border:1px solid #ddd;border-radius:5px">
            <div style="margin-bottom:5px;color:#666;font-size:11px">${escaparHtml(rotuloCampo)}</div>
            <strong style="font-size:13px;font-weight:600">${escaparHtml(valor)}</strong>
          </td>
        `).join("")
        linhas.push(`<tr>${celulas}</tr>`)
    }

    const secao = (titulo, texto) => `
      <h2 style="margin:22px 0 8px;font-size:16px">${escaparHtml(titulo)}</h2>
      <div style="padding:12px;border:1px solid #ddd;border-radius:5px;white-space:pre-wrap;line-height:1.5">${escaparHtml(texto || "Sem registro.")}</div>
    `

    return `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#f7f6f2;color:#292b2d;font:14px Arial,sans-serif">
  <div style="max-width:760px;margin:0 auto;padding:24px;background:#fff">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px">
      <span style="display:inline-block;width:28px;height:28px;border-radius:7px;background:#bd583d;color:#fff;font-size:18px;font-weight:bold;line-height:28px;text-align:center">L</span>
      <strong style="font-size:18px">LiteDesk</strong>
    </div>
    <h1 style="margin:0 0 6px;font-size:24px">Relatório do chamado ${escaparHtml(numeroChamado(chamado.id))}</h1>
    <p style="margin:0 0 22px;color:#666">${escaparHtml(chamado.title)}</p>
    <table role="presentation" width="100%" cellspacing="8" cellpadding="0" style="border-collapse:separate;margin:0 -8px;width:calc(100% + 16px)">
      ${linhas.join("")}
    </table>
    ${secao("Descrição", chamado.description)}
    ${secao("Relatório/troubleshoot", chamado.troubleshoot_report || "Nenhum relatório/troubleshoot registrado.")}
    ${secao("Comentário da avaliação", dados.comentario)}
    <p style="margin:22px 0 0;color:#666;font-size:12px">Este relatório foi enviado automaticamente pelo LiteDesk após a finalização do chamado.</p>
  </div>
</body>
</html>`
}

export async function criarRelatorioPdf(chamado) {
    const dados = dadosRelatorio(chamado)

    return await new Promise((resolve, reject) => {
        const documento = new PDFDocument({ size: "A4", margin: 48 })
        const partes = []
        const largura = documento.page.width - documento.page.margins.left - documento.page.margins.right

        documento.on("data", (parte) => partes.push(parte))
        documento.on("end", () => resolve(Buffer.concat(partes)))
        documento.on("error", reject)

        try {
            documento.roundedRect(48, 48, 32, 32, 7).fill("#bd583d")
            documento.fillColor("#ffffff").font("Helvetica-Bold").fontSize(18).text("L", 57, 54, { lineBreak: false })
            documento.fillColor("#292b2d").font("Helvetica-Bold").fontSize(17).text("LiteDesk", 90, 55, { lineBreak: false })
            documento.y = 96
            documento.font("Helvetica-Bold").fontSize(20).text(`Relatório do chamado ${numeroChamado(chamado.id)}`)
            documento.moveDown(0.3)
            documento.fillColor("#666666").font("Helvetica").fontSize(12).text(chamado.title)
            documento.moveDown(1.2)

            const larguraColuna = (largura - 12) / 2
            for (let indice = 0; indice < dados.metadados.length; indice += 2) {
                if (documento.y + 48 > documento.page.height - documento.page.margins.bottom) {
                    documento.addPage()
                }

                const y = documento.y
                dados.metadados.slice(indice, indice + 2).forEach(([rotuloCampo, valor], coluna) => {
                    const x = documento.page.margins.left + coluna * (larguraColuna + 12)
                    documento.roundedRect(x, y, larguraColuna, 42, 5).fillAndStroke("#ffffff", "#dddddd")
                    documento.fillColor("#666666").font("Helvetica").fontSize(8)
                        .text(rotuloCampo, x + 10, y + 7, { width: larguraColuna - 20, height: 11 })
                    documento.fillColor("#292b2d").font("Helvetica-Bold").fontSize(10)
                        .text(String(valor), x + 10, y + 21, { width: larguraColuna - 20, height: 15, ellipsis: true })
                })
                documento.y = y + 52
            }

            function adicionarSecao(titulo, texto) {
                if (documento.y > documento.page.height - documento.page.margins.bottom - 70) {
                    documento.addPage()
                }
                documento.fillColor("#292b2d").font("Helvetica-Bold").fontSize(12).text(titulo)
                documento.moveDown(0.35)
                documento.font("Helvetica").fontSize(10).text(texto || "Sem registro.", {
                    width: largura,
                    lineGap: 2
                })
                documento.moveDown(0.9)
            }

            adicionarSecao("Descrição", chamado.description)
            adicionarSecao("Relatório/troubleshoot", chamado.troubleshoot_report || "Nenhum relatório/troubleshoot registrado.")
            adicionarSecao("Comentário da avaliação", dados.comentario)
            documento.end()
        } catch (error) {
            reject(error)
        }
    })
}

export function smtpConfigurado() {
    return Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_FROM?.trim())
}

function obterTransporte() {
    if (transport) return transport

    const host = process.env.SMTP_HOST?.trim()
    const remetente = process.env.SMTP_FROM?.trim()
    const port = Number(process.env.SMTP_PORT || 587)
    const secureValue = (process.env.SMTP_SECURE || "false").trim().toLowerCase()
    const user = process.env.SMTP_USER?.trim()
    const pass = process.env.SMTP_PASS

    if (!host || !remetente) {
        throw new Error("SMTP não configurado. Defina SMTP_HOST e SMTP_FROM.")
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("SMTP_PORT deve ser uma porta válida.")
    }
    if (!["true", "false"].includes(secureValue)) {
        throw new Error("SMTP_SECURE deve ser true ou false.")
    }
    if (Boolean(user) !== Boolean(pass)) {
        throw new Error("Defina SMTP_USER e SMTP_PASS juntos, ou deixe ambos vazios.")
    }

    transport = nodemailer.createTransport({
        host,
        port,
        secure: secureValue === "true",
        ...(user ? { auth: { user, pass } } : {}),
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000
    })
    return transport
}

export async function enviarRelatorioPorEmail(chamado) {
    const pdf = await criarRelatorioPdf(chamado)
    const nomeArquivo = `relatorio-chamado-${String(chamado.id).padStart(4, "0")}.pdf`
    const recipient = chamado.recipient_name ? `Olá, ${chamado.recipient_name}.` : "Olá."
    const text = `${recipient}\n\nO chamado ${numeroChamado(chamado.id)} foi finalizado. O relatório está no corpo deste e-mail e no PDF anexo.\n\n${chamado.title}`

    return await obterTransporte().sendMail({
        from: process.env.SMTP_FROM.trim(),
        to: chamado.recipient_email,
        subject: `Relatório do chamado ${numeroChamado(chamado.id)} finalizado · LiteDesk`,
        text,
        html: criarRelatorioHtml(chamado),
        attachments: [{
            filename: nomeArquivo,
            content: pdf,
            contentType: "application/pdf"
        }]
    })
}
