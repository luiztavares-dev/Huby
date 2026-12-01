import type { SyntheticEvent } from 'react'

/** Capa neutra usada quando o conteúdo não tem imagem ou o arquivo falha ao carregar. */
export const IMAGEM_FALLBACK = '/imagem-fallback.svg'

/** Avatar padrão para perfis sem foto ou com foto quebrada. */
export const AVATAR_FALLBACK = '/icon-perfil.png'

/** Devolve a imagem informada ou a capa neutra quando o valor está vazio. */
export function imagemSegura(src?: string | null) {
    const valor = (src ?? '').trim()
    return valor || IMAGEM_FALLBACK
}

/**
 * Troca a imagem quebrada pela capa neutra, sem entrar em loop caso a própria
 * capa neutra também falhe.
 */
export function aoFalharImagem(event: SyntheticEvent<HTMLImageElement>) {
    const imagem = event.currentTarget

    if (imagem.dataset.fallback === 'true') return
    imagem.dataset.fallback = 'true'
    imagem.src = IMAGEM_FALLBACK
}

/** Versão para avatares: cai no ícone de perfil em vez da capa de conteúdo. */
export function aoFalharAvatar(event: SyntheticEvent<HTMLImageElement>) {
    const imagem = event.currentTarget

    if (imagem.dataset.fallback === 'true') return
    imagem.dataset.fallback = 'true'
    imagem.src = AVATAR_FALLBACK
}

/** Avatar seguro: usa o ícone de perfil quando o valor está vazio. */
export function avatarSeguro(src?: string | null) {
    const valor = (src ?? '').trim()
    return valor || AVATAR_FALLBACK
}
