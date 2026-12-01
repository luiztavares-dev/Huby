export type UsuarioLocal = {
    id: string
    username: string
}

export function obterUsuarioLocal<T>(): T | null {
    try {
        const dados = localStorage.getItem('huby_user')
        if (!dados) {
            limparSessao()
            return null
        }

        const usuario = JSON.parse(dados) as unknown
        if (!usuario || typeof usuario !== 'object') {
            throw new Error('Usuário inválido')
        }

        const id = (usuario as { id?: unknown }).id
        if (typeof id !== 'string' || !id) {
            throw new Error('Usuário sem id')
        }

        return usuario as T
    } catch {
        localStorage.removeItem('huby_user')
        limparSessao()
        return null
    }
}

export function usuarioLogado(): UsuarioLocal {
    const usuario = obterUsuarioLocal<{ id?: string; username?: string; login?: string }>()
    if (!usuario) return { id: '', username: '' }

    return {
        id: usuario.id || '',
        username: (usuario.username || usuario.login || '').replace(/^[@#]+/, '')
    }
}

export type AutenticacaoApi<T> = {
    usuario: T
    token: string
    expiraEm: string
}

export class SessaoExpiradaError extends Error {
    constructor(mensagem: string) {
        super(mensagem)
        this.name = 'SessaoExpiradaError'
    }
}

export function salvarAutenticacao<T>(dados: AutenticacaoApi<T>): boolean {
    if (
        !dados
        || !dados.usuario
        || typeof dados.usuario !== 'object'
        || typeof dados.token !== 'string'
        || !dados.token
        || typeof dados.expiraEm !== 'string'
        || !Number.isFinite(Date.parse(dados.expiraEm))
    ) {
        localStorage.removeItem('huby_user')
        limparSessao()
        return false
    }

    localStorage.setItem('huby_user', JSON.stringify(dados.usuario))
    localStorage.setItem('huby_token', dados.token)
    localStorage.setItem('huby_token_expira_em', dados.expiraEm)
    return true
}

export function limparSessao(): void {
    localStorage.removeItem('huby_token')
    localStorage.removeItem('huby_token_expira_em')
}

export function obterTokenSessao(): string | null {
    const token = localStorage.getItem('huby_token')
    const expiraEm = localStorage.getItem('huby_token_expira_em')
    const validade = expiraEm ? Date.parse(expiraEm) : Number.NaN

    if (!token || !Number.isFinite(validade) || validade <= Date.now()) {
        limparSessao()
        return null
    }

    return token
}
