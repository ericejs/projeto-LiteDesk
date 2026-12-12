import test from "node:test"
import assert from "node:assert/strict"
import { adicionarMinutosComerciais, calcularPrazosSla } from "../src/services/slaService.js"

test("adds working minutes without counting time before business hours", () => {
    const prazo = adicionarMinutosComerciais(new Date("2026-12-14T10:00:00Z"), 20)
    assert.equal(prazo.toISOString(), "2026-12-14T11:20:00.000Z")
})

test("continues SLA counting on the next weekday after business hours", () => {
    const prazo = adicionarMinutosComerciais(new Date("2026-12-11T20:50:00Z"), 20)
    assert.equal(prazo.toISOString(), "2026-12-14T11:10:00.000Z")
})

test("starts counting at the next opening when a ticket is created after hours", () => {
    const prazo = adicionarMinutosComerciais(new Date("2026-12-11T21:00:00Z"), 20)
    assert.equal(prazo.toISOString(), "2026-12-14T11:20:00.000Z")
})

test("calculates priority-specific deadlines from ticket creation time", () => {
    const prazos = calcularPrazosSla(new Date("2026-12-14T11:00:00Z"), "media")
    assert.equal(prazos.assume_sla_due_at.toISOString(), "2026-12-14T11:15:00.000Z")
    assert.equal(prazos.finish_sla_due_at.toISOString(), "2026-12-14T11:30:00.000Z")
})

test("rejects invalid SLA inputs", () => {
    assert.throws(() => calcularPrazosSla(new Date(), "critica"), RangeError)
    assert.throws(() => adicionarMinutosComerciais(new Date(), -1), RangeError)
})
