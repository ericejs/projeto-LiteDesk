import test from "node:test"
import assert from "node:assert/strict"
import {
    ehAdminOuSupervisor,
    podeComentarChamado,
    supervisorPodeAlterarPerfil,
    supervisorPodeCriarPerfil,
    supervisorPodeExcluirPerfil
} from "../src/services/rolePermissions.js"

test("administrators and supervisors share administrative access", () => {
    assert.equal(ehAdminOuSupervisor("admin"), true)
    assert.equal(ehAdminOuSupervisor("supervisor"), true)
    assert.equal(ehAdminOuSupervisor("tecnico"), false)
    assert.equal(ehAdminOuSupervisor("solicitante"), false)
})

test("supervisors cannot delegate elevated profiles", () => {
    assert.equal(supervisorPodeCriarPerfil("solicitante"), true)
    assert.equal(supervisorPodeCriarPerfil("tecnico"), true)
    assert.equal(supervisorPodeCriarPerfil("supervisor"), false)
    assert.equal(supervisorPodeCriarPerfil("admin"), false)
    assert.equal(supervisorPodeAlterarPerfil("supervisor", "tecnico", "admin"), false)
    assert.equal(supervisorPodeAlterarPerfil("supervisor", "tecnico", "supervisor"), false)
})

test("supervisors cannot change or delete administrator profiles", () => {
    assert.equal(supervisorPodeAlterarPerfil("supervisor", "admin", "admin"), false)
    assert.equal(supervisorPodeAlterarPerfil("supervisor", "admin", "tecnico"), false)
    assert.equal(supervisorPodeExcluirPerfil("supervisor", "admin"), false)
    assert.equal(supervisorPodeExcluirPerfil("supervisor", "tecnico"), true)
})

test("administrators can manage all user profiles", () => {
    assert.equal(supervisorPodeAlterarPerfil("admin", "supervisor", "admin"), true)
    assert.equal(supervisorPodeExcluirPerfil("admin", "admin"), true)
})

test("only the requester or assigned technician can comment on a ticket", () => {
    const chamado = { requester_id: 17, technician_id: 42 }

    assert.equal(podeComentarChamado({ id: 17, role: "solicitante" }, chamado), true)
    assert.equal(podeComentarChamado({ id: 42, role: "tecnico" }, chamado), true)
    assert.equal(podeComentarChamado({ id: 50, role: "tecnico" }, chamado), false)
    assert.equal(podeComentarChamado({ id: 42, role: "admin" }, chamado), false)
    assert.equal(podeComentarChamado({ id: 42, role: "supervisor" }, chamado), false)
})
