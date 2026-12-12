export function ehAdminOuSupervisor(role) {
    return role === "admin" || role === "supervisor"
}

export function podeComentarChamado(usuario, chamado) {
    return usuario.id === chamado.requester_id
        || (usuario.role === "tecnico" && usuario.id === chamado.technician_id)
}

export function supervisorPodeCriarPerfil(role) {
    return role === "solicitante" || role === "tecnico"
}

export function supervisorPodeAlterarPerfil(actorRole, currentRole, nextRole) {
    if (actorRole === "admin") {
        return true
    }
    if (actorRole !== "supervisor" || currentRole === "admin" || nextRole === "admin") {
        return false
    }

    return (currentRole !== "supervisor" || nextRole === "supervisor")
        && (nextRole !== "supervisor" || currentRole === "supervisor")
}

export function supervisorPodeExcluirPerfil(actorRole, targetRole) {
    return actorRole === "admin" || (actorRole === "supervisor" && targetRole !== "admin")
}
