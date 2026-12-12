import test from "node:test"
import assert from "node:assert/strict"
import {
    criarRelatorioHtml,
    criarRelatorioPdf
} from "../src/services/ticketCompletionEmailService.js"

const chamado = {
    id: 42,
    title: "Erro <script>alert(1)</script>",
    status: "finalizado",
    category: "software",
    priority: "alta",
    requester_name: "Ana Solicitante",
    technician_name: "Bruno Técnico",
    created_at: "2026-12-10T12:00:00.000Z",
    first_response_at: "2026-12-10T12:10:00.000Z",
    finished_at: "2026-12-10T12:30:00.000Z",
    rating: null,
    rating_comment: null,
    description: "O aplicativo fecha ao iniciar.",
    troubleshoot_report: "Foi reproduzido e corrigido o erro."
}

test("builds an escaped HTML completion report and a valid PDF attachment", async () => {
    const html = criarRelatorioHtml(chamado)
    assert.match(html, /Relatório do chamado #0042/)
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
    assert.doesNotMatch(html, /<script>alert/)
    assert.match(html, /Relatório\/troubleshoot/)
    assert.match(html, /Comentário da avaliação/)
    assert.doesNotMatch(html, /Solução registrada/)

    const pdf = await criarRelatorioPdf(chamado)
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-")
    assert.ok(pdf.length > 1000)
})
