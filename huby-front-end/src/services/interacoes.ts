import type { AvaliacaoConteudoApi, ComentarioApi } from '../types/conteudo'
import { API_URL } from './home'

async function mensagemErro(resposta: Response, padrao: string): Promise<string> {
    const corpo = await resposta.json().catch(() => null) as
        | string
        | { mensagem?: string; message?: string; error?: string }
        | null

    if (typeof corpo === 'string' && corpo.trim()) return corpo
    if (corpo && typeof corpo === 'object') {
        return corpo.mensagem ?? corpo.message ?? corpo.error ?? padrao
    }

    return padrao
}

// ------------------------------------------------------------------ avaliações

export async function buscarAvaliacoes(
    conteudoId: string,
    signal?: AbortSignal
): Promise<AvaliacaoConteudoApi[]> {
    const resposta = await fetch(
        `${API_URL}/api/conteudos/${encodeURIComponent(conteudoId)}/avaliacoes`,
        { signal }
    )

    if (!resposta.ok) {
        throw new Error(await mensagemErro(resposta, 'Não foi possível carregar as avaliações.'))
    }

    return resposta.json() as Promise<AvaliacaoConteudoApi[]>
}

export async function criarAvaliacao(
    conteudoId: string,
    dados: { usuarioId: string; nota: number; texto: string; satirica: boolean },
    signal?: AbortSignal
): Promise<AvaliacaoConteudoApi> {
    const resposta = await fetch(
        `${API_URL}/api/conteudos/${encodeURIComponent(conteudoId)}/avaliacoes`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dados),
            signal
        }
    )

    if (!resposta.ok) {
        throw new Error(await mensagemErro(resposta, 'Não foi possível enviar a avaliação.'))
    }

    return resposta.json() as Promise<AvaliacaoConteudoApi>
}

export async function editarAvaliacao(
    conteudoId: string,
    avaliacaoId: string,
    dados: { usuarioId: string; nota: number; texto: string; satirica: boolean },
    signal?: AbortSignal
): Promise<AvaliacaoConteudoApi> {
    const resposta = await fetch(
        `${API_URL}/api/conteudos/${encodeURIComponent(conteudoId)}/avaliacoes/${encodeURIComponent(avaliacaoId)}`,
        {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dados),
            signal
        }
    )

    if (!resposta.ok) {
        throw new Error(await mensagemErro(resposta, 'Não foi possível editar a avaliação.'))
    }

    return resposta.json() as Promise<AvaliacaoConteudoApi>
}

export async function excluirAvaliacao(
    conteudoId: string,
    avaliacaoId: string,
    usuarioId: string,
    signal?: AbortSignal
): Promise<void> {
    const resposta = await fetch(
        `${API_URL}/api/conteudos/${encodeURIComponent(conteudoId)}/avaliacoes/${encodeURIComponent(avaliacaoId)}?usuarioId=${encodeURIComponent(usuarioId)}`,
        { method: 'DELETE', signal }
    )

    if (!resposta.ok) {
        throw new Error(await mensagemErro(resposta, 'Não foi possível excluir a avaliação.'))
    }
}

export async function votarAvaliacao(
    conteudoId: string,
    avaliacaoId: string,
    usuarioId: string,
    voto: 'cima' | 'baixo',
    signal?: AbortSignal
): Promise<AvaliacaoConteudoApi> {
    const resposta = await fetch(
        `${API_URL}/api/conteudos/${encodeURIComponent(conteudoId)}/avaliacoes/${encodeURIComponent(avaliacaoId)}/votar`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usuarioId, voto }),
            signal
        }
    )

    if (!resposta.ok) {
        throw new Error(await mensagemErro(resposta, 'Não foi possível registrar o voto.'))
    }

    return resposta.json() as Promise<AvaliacaoConteudoApi>
}

export async function denunciarAvaliacao(
    conteudoId: string,
    avaliacaoId: string,
    usuarioId: string,
    signal?: AbortSignal
): Promise<{ removida: boolean; denuncias: number }> {
    const resposta = await fetch(
        `${API_URL}/api/conteudos/${encodeURIComponent(conteudoId)}/avaliacoes/${encodeURIComponent(avaliacaoId)}/denunciar`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usuarioId }),
            signal
        }
    )

    if (!resposta.ok) {
        throw new Error(await mensagemErro(resposta, 'Não foi possível denunciar a avaliação.'))
    }

    return resposta.json() as Promise<{ removida: boolean; denuncias: number }>
}

// ------------------------------------------------------------------ comentários

export async function buscarComentarios(
    conteudoId: string,
    signal?: AbortSignal
): Promise<ComentarioApi[]> {
    const resposta = await fetch(
        `${API_URL}/api/conteudos/${encodeURIComponent(conteudoId)}/comentarios`,
        { signal }
    )

    if (!resposta.ok) {
        throw new Error(await mensagemErro(resposta, 'Não foi possível carregar os comentários.'))
    }

    return resposta.json() as Promise<ComentarioApi[]>
}

export async function criarComentario(
    conteudoId: string,
    dados: { usuarioId: string; texto: string; respondendoA?: string | null },
    signal?: AbortSignal
): Promise<ComentarioApi> {
    const resposta = await fetch(
        `${API_URL}/api/conteudos/${encodeURIComponent(conteudoId)}/comentarios`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dados),
            signal
        }
    )

    if (!resposta.ok) {
        throw new Error(await mensagemErro(resposta, 'Não foi possível enviar o comentário.'))
    }

    return resposta.json() as Promise<ComentarioApi>
}

export async function editarComentario(
    conteudoId: string,
    comentarioId: string,
    dados: { usuarioId: string; texto: string },
    signal?: AbortSignal
): Promise<ComentarioApi> {
    const resposta = await fetch(
        `${API_URL}/api/conteudos/${encodeURIComponent(conteudoId)}/comentarios/${encodeURIComponent(comentarioId)}`,
        {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dados),
            signal
        }
    )

    if (!resposta.ok) {
        throw new Error(await mensagemErro(resposta, 'Não foi possível editar o comentário.'))
    }

    return resposta.json() as Promise<ComentarioApi>
}

export async function excluirComentario(
    conteudoId: string,
    comentarioId: string,
    usuarioId: string,
    signal?: AbortSignal
): Promise<void> {
    const resposta = await fetch(
        `${API_URL}/api/conteudos/${encodeURIComponent(conteudoId)}/comentarios/${encodeURIComponent(comentarioId)}?usuarioId=${encodeURIComponent(usuarioId)}`,
        { method: 'DELETE', signal }
    )

    if (!resposta.ok) {
        throw new Error(await mensagemErro(resposta, 'Não foi possível excluir o comentário.'))
    }
}

export async function curtirComentario(
    conteudoId: string,
    comentarioId: string,
    usuarioId: string,
    signal?: AbortSignal
): Promise<ComentarioApi> {
    const resposta = await fetch(
        `${API_URL}/api/conteudos/${encodeURIComponent(conteudoId)}/comentarios/${encodeURIComponent(comentarioId)}/curtir`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usuarioId }),
            signal
        }
    )

    if (!resposta.ok) {
        throw new Error(await mensagemErro(resposta, 'Não foi possível curtir o comentário.'))
    }

    return resposta.json() as Promise<ComentarioApi>
}
