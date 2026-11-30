export type TipoConteudo = 'JOGO' | 'GAME_JAM' | 'EVENTO' | 'COMUNIDADE'

export type ComentarioApi = {
    id: string
    autorId?: string | null
    autor: string
    handle: string
    avatar?: string | null
    texto: string
    curtidas: number
    editado?: boolean | null
    criadoEm?: string | null
    respostas?: ComentarioApi[] | null
    curtidoPor?: string[] | null
}

export type AvaliacaoConteudoApi = {
    id: string
    autorId?: string | null
    autor: string
    handle: string
    avatar?: string | null
    nota: number
    texto: string
    curtidas: number
    satirica?: boolean | null
    criadoEm?: string | null
    votosCima?: string[] | null
    votosBaixo?: string[] | null
    denunciantes?: string[] | null
}
