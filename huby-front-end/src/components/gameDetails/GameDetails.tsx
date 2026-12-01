import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import type { MidiaJogoApi } from '../../services/home'
import {
    criarAvaliacao as criarAvaliacaoApi,
    criarComentario as criarComentarioApi,
    curtirComentario as curtirComentarioApi,
    denunciarAvaliacao as denunciarAvaliacaoApi,
    editarAvaliacao as editarAvaliacaoApi,
    editarComentario as editarComentarioApi,
    excluirAvaliacao as excluirAvaliacaoApi,
    excluirComentario as excluirComentarioApi,
    votarAvaliacao as votarAvaliacaoApi,
    buscarAvaliacoes,
    buscarComentarios as buscarComentariosApi
} from '../../services/interacoes'
import { obterUsuarioLocal, usuarioLogado } from '../../services/sessao'
import type { AvaliacaoConteudoApi, ComentarioApi, TipoConteudo } from '../../types/conteudo'
import { formatarDataHoraEvento, temaRevelado } from '../../utils/fasesEvento'
import { formatarParticipantes, formatarPeriodo } from '../../utils/formato'
import { aoFalharAvatar, aoFalharImagem, avatarSeguro, imagemSegura } from '../../utils/imagem'
import './GameDetails.css'

export type Game = {
    id: string
    tipo: TipoConteudo
    title: string
    description: string
    longDescription: string
    developer: string
    image: string
    midias?: MidiaJogoApi[]
    tags: string[]
    score: number
    reviews: number
    platforms: ('website' | 'mobile' | 'pc')[]
    preco?: number | null
    linkUrl?: string | null
    comentarios: ComentarioApi[]
    dataInicio?: string | null
    dataFim?: string | null
    tema?: string | null
    inscricoesInicio?: string | null
    inscricoesFim?: string | null
    inscricoesAte?: string | null
    desenvolvimentoInicio?: string | null
    desenvolvimentoFim?: string | null
    analiseInicio?: string | null
    analiseFim?: string | null
    dataPremiacao?: string | null
    cronograma?: Array<{ titulo: string; periodo: string }> | null
    participantes?: number | null
    local?: string | null
}

type DownloadPlatform = 'windows' | 'linux' | 'macos' | 'android'
type DownloadState = 'idle' | 'downloading' | 'done'
type PlayState = 'idle' | 'launching' | 'running'
type Aba = 'avaliacoes' | 'comentarios'
type Ordem = 'recentes' | 'populares'
type Voto = 'cima' | 'baixo'

type Avaliacao = {
    id: string
    autor: string
    handle: string
    avatar: string
    nota: number
    texto: string
    curtidas: number
    criadoEm: string
    voto: Voto | null
    minha: boolean
    satirica: boolean
    denuncias: number
    denunciada: boolean
}

type UsuarioInteracao = {
    id: string
    nome: string
    handle: string
    avatar: string
}

const downloadLabels: Record<DownloadPlatform, string> = {
    windows: 'Windows',
    linux: 'Linux',
    macos: 'MacOS',
    android: 'Android'
}

const formatarPreco = (valor: number) => valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
})

const normalizarTexto = (valor: string) =>
    valor
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()

const handleDe = (nome?: string | null) => {
    if (!nome) return '@huby'

    return `@${normalizarTexto(nome).replace(/[^a-z0-9]+/g, '')}`
}

const dataCurta = (iso?: string | null) => {
    if (!iso) return ''

    const data = new Date(`${iso.slice(0, 10)}T00:00:00`)
    if (Number.isNaN(data.getTime())) return ''

    return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

const horaCurta = (iso?: string | null) => {
    if (!iso) return ''

    const data = new Date(iso)
    if (Number.isNaN(data.getTime())) return ''

    return data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

const atualizarComentario = (
    lista: ComentarioApi[],
    id: string,
    transformar: (comentario: ComentarioApi) => ComentarioApi
): ComentarioApi[] =>
    lista.map((comentario) => {
        if (comentario.id === id) return transformar(comentario)

        if (comentario.respostas?.length) {
            return {
                ...comentario,
                respostas: atualizarComentario(comentario.respostas, id, transformar)
            }
        }

        return comentario
    })

const removerComentario = (lista: ComentarioApi[], id: string): ComentarioApi[] =>
    lista
        .filter((comentario) => comentario.id !== id)
        .map((comentario) => (
            comentario.respostas?.length
                ? { ...comentario, respostas: removerComentario(comentario.respostas, id) }
                : comentario
        ))

const normalizarComentario = (comentario: ComentarioApi): ComentarioApi => ({
    ...comentario,
    avatar: comentario.avatar || '/icon-perfil.png',
    curtidas: comentario.curtidas ?? 0,
    respostas: (comentario.respostas ?? []).map(normalizarComentario)
})

const paraAvaliacao = (
    item: AvaliacaoConteudoApi,
    usuarioId: string,
    denunciada = false
): Avaliacao => {
    const votosCima = item.votosCima ?? []
    const votosBaixo = item.votosBaixo ?? []
    const denunciantes = item.denunciantes ?? []
    const voto: Voto | null = votosCima.includes(usuarioId)
        ? 'cima'
        : votosBaixo.includes(usuarioId) ? 'baixo' : null

    return {
        id: item.id,
        autor: item.autor,
        handle: item.handle,
        avatar: item.avatar || '/icon-perfil.png',
        nota: item.nota,
        texto: item.texto,
        curtidas: item.curtidas ?? votosCima.length,
        criadoEm: item.criadoEm ?? '',
        voto,
        minha: Boolean(item.autorId) && item.autorId === usuarioId,
        satirica: Boolean(item.satirica),
        denuncias: denunciantes.length,
        denunciada: denunciada || denunciantes.includes(usuarioId)
    }
}

function IconeAvancar() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="9 18 15 12 9 6" />
        </svg>
    )
}

function IconeEstrela({ ativa }: { ativa: boolean }) {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={ativa ? 'is-ativa' : ''} aria-hidden="true">
            <path d="M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.7l6.1-.9L12 3.2z" />
        </svg>
    )
}

function IconeSetaBaixo() {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M6 9.5h12L12 16 6 9.5z" />
        </svg>
    )
}

function IconeLixeira() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.9 12.2a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5L17.5 7" />
            <path d="M10.5 11v6M13.5 11v6" />
        </svg>
    )
}

function IconeLapis() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 20h4.2L19.4 8.8a2 2 0 0 0 0-2.8l-1.4-1.4a2 2 0 0 0-2.8 0L4 15.8V20z" />
            <path d="M14.5 6.5l3 3" />
        </svg>
    )
}

function IconeMeme() {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12,17q1.65,0 2.83-1.18T16,13H8q0,1.65 1.18,2.82T12,17ZM7,9h4q0-0.83-0.59-1.41T9,7Q8.18,7 7.59,7.59T7,9Zm6,0h4q0-0.83-0.59-1.41T15,7T13.59,7.59T13,9ZM12,22q-1.88,0-3.51-0.71T5.64,19.36T3.71,16.51T3,13V2H21V13q0,1.88-0.71,3.51t-1.93,2.85t-2.85,1.93T12,22Zm0-2q2.9,0 4.95-2.05T19,13V4H5v9q0,2.9 2.05,4.95T12,20Zm0-8Z" />
        </svg>
    )
}

function IconeBandeira() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 21V4" />
            <path d="M6 5h11l-1.6 3.5L17 12H6" />
        </svg>
    )
}

function IconeCoracao() {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 3.1c0 5.4-7.5 10-7.5 10z" />
        </svg>
    )
}

function IconeResponder() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 17l-5-5 5-5" />
            <path d="M4 12h10a6 6 0 0 1 6 6v1" />
        </svg>
    )
}

function IconePlay() {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.5v13l11-6.5z" />
        </svg>
    )
}

function IconeParar() {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M7 7h10v10H7z" />
        </svg>
    )
}

function PlatformGlyph({ platform }: { platform: DownloadPlatform }) {
    if (platform === 'windows') {
        return (
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M3 5.5l8-1.1v7.1H3V5.5zM12 4.3 21 3v8.5h-9V4.3zM3 12.5h8v7.1l-8-1.1v-6zM12 12.5h9V21l-9-1.3v-7.2z" />
            </svg>
        )
    }

    if (platform === 'linux') {
        return (
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 1.8c-2.4 0-3.9 2-3.9 4.4 0 1.4.4 2.4.4 3.7 0 1.9-1 3.2-1 5.2 0 3 2 4.9 4.5 4.9s4.5-1.9 4.5-4.9c0-2-1-3.3-1-5.2 0-1.3.4-2.3.4-3.7 0-2.4-1.5-4.4-3.9-4.4z" />
                <ellipse cx="12" cy="14.6" rx="2.5" ry="3.4" fill="#fff" opacity="0.9" />
                <circle cx="10.4" cy="6.4" r="0.7" fill="#fff" />
                <circle cx="13.6" cy="6.4" r="0.7" fill="#fff" />
                <path d="M10.8 8.2h2.4L12 9.6z" fill="#fff" />
                <path d="M8.3 19.2l-1.6 1.4c-.4.3-.1 1 .4 1h3.2l.4-1.6zM15.7 19.2l1.6 1.4c.4.3.1 1-.4 1h-3.2l-.4-1.6z" />
            </svg>
        )
    }

    if (platform === 'macos') {
        return (
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M15.8 12.8c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.9-1.4-.1-2.8.9-3.5.9s-1.8-.9-3-.8c-1.5 0-3 1-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.1 0 1.6-.7 3-.7s1.8.7 3 .7c1.2 0 2.1-1.1 2.9-2.3.9-1.3 1.3-2.6 1.3-2.7 0 0-2.5-1-2.6-3.6zM13.9 5.8c.6-.8 1.1-1.8 1-2.8-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-1 2.8 1 .1 2.1-.5 2.7-1.4z" />
            </svg>
        )
    }

    return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M7.2 8.5h9.6v7.2a1.8 1.8 0 0 1-1.8 1.8h-.6v2.1a1.35 1.35 0 1 1-2.7 0v-2.1h-.4v2.1a1.35 1.35 0 1 1-2.7 0v-2.1H9a1.8 1.8 0 0 1-1.8-1.8V8.5z" />
            <path d="M4.6 8.7a1.35 1.35 0 0 0-1.35 1.35v4.5a1.35 1.35 0 0 0 2.7 0v-4.5A1.35 1.35 0 0 0 4.6 8.7zM19.4 8.7a1.35 1.35 0 0 0-1.35 1.35v4.5a1.35 1.35 0 0 0 2.7 0v-4.5a1.35 1.35 0 0 0-1.35-1.35z" />
            <path fillRule="evenodd" d="M15.9 4.7l1-1.5a.3.3 0 0 0-.5-.3l-1.1 1.6a5.7 5.7 0 0 0-6.6 0l-1.1-1.6a.3.3 0 1 0-.5.3l1 1.5A5.4 5.4 0 0 0 7 8.2h10a5.4 5.4 0 0 0-1.1-3.5zM9.8 6.7a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5zM14.2 6.7a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5z" />
        </svg>
    )
}

function CheckGlyph() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
    )
}

function Estrelas({ nota }: { nota: number }) {
    const cheias = Math.round(nota)

    return (
        <span className="game-details-estrelas" aria-label={`Nota ${nota} de 5`}>
            {[1, 2, 3, 4, 5].map((indice) => (
                <IconeEstrela key={indice} ativa={indice <= cheias} />
            ))}
        </span>
    )
}

type AcoesComentario = {
    usuarioId: string
    curtir: (id: string) => void
    respostaAberta: string | null
    alternarResposta: (id: string) => void
    respostas: Record<string, string>
    definirResposta: (id: string, texto: string) => void
    enviarResposta: (id: string) => void
    editandoId: string | null
    textoEdicao: string
    iniciarEdicao: (comentario: ComentarioApi) => void
    definirEdicao: (texto: string) => void
    salvarEdicao: (id: string) => void
    cancelarEdicao: () => void
    excluir: (id: string) => void
}

function ComentarioItem({ comentario, nivel, acoes }: {
    comentario: ComentarioApi
    nivel: number
    acoes: AcoesComentario
}) {
    const curtido = Boolean(comentario.curtidoPor?.includes(acoes.usuarioId))
    const respondendo = acoes.respostaAberta === comentario.id
    const editando = acoes.editandoId === comentario.id
    const meu = Boolean(comentario.autorId) && comentario.autorId === acoes.usuarioId
    const textoResposta = acoes.respostas[comentario.id] ?? ''

    return (
        <div className={`game-details-comentario ${nivel > 0 ? 'is-resposta' : ''}`}>
            <img
                className="game-details-comentario-avatar"
                src={avatarSeguro(comentario.avatar)}
                alt=""
                onError={aoFalharAvatar}
            />

            <div className="game-details-comentario-corpo">
                <div className="game-details-comentario-topo">
                    <strong>{comentario.autor}</strong>
                    {comentario.editado && <span className="game-details-comentario-editado">editado</span>}
                </div>
                {comentario.criadoEm && (
                    <span className="game-details-comentario-data">{dataCurta(comentario.criadoEm)}</span>
                )}

                {editando ? (
                    <form
                        className="game-details-resposta-form"
                        onSubmit={(event: FormEvent) => {
                            event.preventDefault()
                            acoes.salvarEdicao(comentario.id)
                        }}
                    >
                        <input
                            type="text"
                            value={acoes.textoEdicao}
                            onChange={(event) => acoes.definirEdicao(event.target.value)}
                            aria-label={`Editar comentário de ${comentario.autor}`}
                        />
                        <button type="button" onClick={acoes.cancelarEdicao}>Cancelar</button>
                        <button type="submit" disabled={!acoes.textoEdicao.trim()}>Salvar</button>
                    </form>
                ) : (
                    <p className="game-details-comentario-texto">{comentario.texto}</p>
                )}

                <div className="game-details-comentario-acoes">
                    <button
                        type="button"
                        className={curtido ? 'is-curtido' : ''}
                        onClick={() => acoes.curtir(comentario.id)}
                        aria-pressed={curtido}
                        aria-label={`Curtir comentário de ${comentario.autor}`}
                    >
                        <IconeCoracao />
                        <span>{comentario.curtidas}</span>
                    </button>
                    <button type="button" onClick={() => acoes.alternarResposta(comentario.id)}>
                        <IconeResponder />
                        Responder
                    </button>
                    {meu && !editando && (
                        <>
                            <button type="button" onClick={() => acoes.iniciarEdicao(comentario)}>
                                Editar
                            </button>
                            <button type="button" onClick={() => acoes.excluir(comentario.id)}>
                                <IconeLixeira />
                                Excluir
                            </button>
                        </>
                    )}
                </div>

                {respondendo && (
                    <form
                        className="game-details-resposta-form"
                        onSubmit={(event: FormEvent) => {
                            event.preventDefault()
                            acoes.enviarResposta(comentario.id)
                        }}
                    >
                        <input
                            type="text"
                            value={textoResposta}
                            onChange={(event) => acoes.definirResposta(comentario.id, event.target.value)}
                            placeholder={`Responder ${comentario.handle}`}
                            aria-label={`Responder ${comentario.autor}`}
                        />
                        <button type="submit" disabled={!textoResposta.trim()}>Enviar</button>
                    </form>
                )}

                {comentario.respostas && comentario.respostas.length > 0 && (
                    <div className="game-details-comentario-respostas">
                        {comentario.respostas.map((resposta) => (
                            <ComentarioItem
                                key={resposta.id}
                                comentario={resposta}
                                nivel={nivel + 1}
                                acoes={acoes}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

interface GameDetailsProps {
    game: Game | null
    isOpen: boolean
    onClose: () => void
    isSaved?: boolean
    isPurchased?: boolean
    actionPending?: 'salvar' | 'comprar' | null
    notice?: string | null
    onSave?: (game: Game) => void
    onBuy?: (game: Game) => void
}

export default function GameDetails({
    game,
    isOpen,
    onClose,
    isSaved = false,
    isPurchased = false,
    actionPending = null,
    notice,
    onSave,
    onBuy
}: GameDetailsProps) {
    const [gavetaAberta, setGavetaAberta] = useState<boolean | null>(null)
    const [lastGame, setLastGame] = useState<Game | null>(null)
    const [downloads, setDownloads] = useState<Partial<Record<DownloadPlatform, DownloadState>>>({})
    const [lastDownload, setLastDownload] = useState<DownloadPlatform | null>(null)
    const [playState, setPlayState] = useState<PlayState>('idle')
    const [midiaAtual, setMidiaAtual] = useState(0)
    const [pausado, setPausado] = useState(true)

    const [aba, setAba] = useState<Aba>('avaliacoes')
    const [ordem, setOrdem] = useState<Ordem>('recentes')
    const [filtroNota, setFiltroNota] = useState<number | null>(null)
    const [filtrosAbertos, setFiltrosAbertos] = useState(false)

    const [avaliacoes, setAvaliacoes] = useState<Avaliacao[]>([])
    const [editorAvaliacao, setEditorAvaliacao] = useState(false)
    const [notaRascunho, setNotaRascunho] = useState(5)
    const [textoAvaliacao, setTextoAvaliacao] = useState('')
    const [satirica, setSatirica] = useState(false)
    const [enviandoAvaliacao, setEnviandoAvaliacao] = useState(false)

    const [editandoAvaliacao, setEditandoAvaliacao] = useState<string | null>(null)
    const [notaEdicao, setNotaEdicao] = useState(5)
    const [textoEdicaoAvaliacao, setTextoEdicaoAvaliacao] = useState('')
    const [satiricaEdicao, setSatiricaEdicao] = useState(false)
    const [salvandoAvaliacao, setSalvandoAvaliacao] = useState(false)

    const [comentarios, setComentarios] = useState<ComentarioApi[]>([])
    const [editorComentario, setEditorComentario] = useState(false)
    const [novoComentario, setNovoComentario] = useState('')
    const [respostaAberta, setRespostaAberta] = useState<string | null>(null)
    const [respostas, setRespostas] = useState<Record<string, string>>({})
    const [editandoComentario, setEditandoComentario] = useState<string | null>(null)
    const [textoEdicao, setTextoEdicao] = useState('')
    const [erroInteracao, setErroInteracao] = useState<string | null>(null)

    const [usuario] = useState<UsuarioInteracao>(() => {
        const local = obterUsuarioLocal<{
            id?: string
            nomeExibicao?: string
            username?: string
            login?: string
            avatarUrl?: string
        }>()
        const logado = usuarioLogado()
        const username = (local?.username || local?.login || logado.username || '').replace(/^[@#]+/, '').trim()

        return {
            id: logado.id || local?.id || '',
            nome: (local?.nomeExibicao ?? '').trim() || username || 'Você',
            handle: username ? `@${username}` : '@voce',
            avatar: (local?.avatarUrl ?? '').trim() || '/icon-perfil.png'
        }
    })

    const timers = useRef<number[]>([])
    const fecharRef = useRef<HTMLButtonElement | null>(null)
    const avaliacoesRef = useRef<HTMLDivElement | null>(null)
    const textoRef = useRef<HTMLTextAreaElement | null>(null)
    const comentarioRef = useRef<HTMLInputElement | null>(null)
    const videoRef = useRef<HTMLVideoElement | null>(null)

    const current = game ?? lastGame
    const midias = useMemo(() => (
        current?.tipo === 'JOGO' && current.midias?.length
            ? current.midias
            : [{ tipo: 'image' as const, url: current?.image || '/imagem-polvojam.jpg' }]
    ), [current])

    useEffect(() => {
        if (!isOpen || !current || midias.length < 2 || midias[midiaAtual]?.tipo !== 'image') return

        const timer = window.setTimeout(() => {
            setMidiaAtual((atual) => (atual + 1) % midias.length)
            setPausado(true)
        }, 5_000)

        return () => window.clearTimeout(timer)
    }, [current, isOpen, midiaAtual, midias])

    useEffect(() => {
        if (isOpen) {
            setGavetaAberta(true)
        } else if (gavetaAberta === true) {
            setGavetaAberta(false)
        }
    }, [isOpen, gavetaAberta])

    useEffect(() => {
        if (!game) return

        setLastGame(game)
        setMidiaAtual(0)
        setPausado(true)
        setDownloads({})
        setLastDownload(null)
        setPlayState('idle')
        setAba('avaliacoes')
        setOrdem('recentes')
        setFiltroNota(null)
        setFiltrosAbertos(false)
        setAvaliacoes([])
        setEditorAvaliacao(false)
        setNotaRascunho(5)
        setTextoAvaliacao('')
        setSatirica(false)
        setEditandoAvaliacao(null)
        setNotaEdicao(5)
        setTextoEdicaoAvaliacao('')
        setSatiricaEdicao(false)
        setComentarios((game.comentarios ?? []).map(normalizarComentario))
        setEditorComentario(false)
        setNovoComentario('')
        setRespostaAberta(null)
        setRespostas({})
        setEditandoComentario(null)
        setTextoEdicao('')
        setErroInteracao(null)

        timers.current.forEach(clearTimeout)
        timers.current = []
    }, [game])

    useEffect(() => {
        if (!game || game.tipo !== 'JOGO') return

        const controller = new AbortController()

        buscarAvaliacoes(game.id, controller.signal)
            .then((lista) => {
                if (!controller.signal.aborted) {
                    setAvaliacoes(lista.map((item) => paraAvaliacao(item, usuario.id)))
                }
            })
            .catch((error: unknown) => {
                if (controller.signal.aborted) return
                setErroInteracao(error instanceof Error ? error.message : 'Não foi possível carregar as avaliações.')
            })

        return () => controller.abort()
    }, [game, usuario.id])

    useEffect(() => {
        if (!game) return

        const controller = new AbortController()

        buscarComentariosApi(game.id, controller.signal)
            .then((lista) => {
                if (!controller.signal.aborted) {
                    setComentarios(lista.map(normalizarComentario))
                }
            })
            .catch((error: unknown) => {
                if (controller.signal.aborted) return
                setErroInteracao(error instanceof Error ? error.message : 'Não foi possível carregar os comentários.')
            })

        return () => controller.abort()
    }, [game])

    useEffect(() => () => timers.current.forEach(clearTimeout), [])

    useEffect(() => {
        if (isOpen) return
        videoRef.current?.pause()
        setPausado(true)
    }, [isOpen])

    useEffect(() => {
        if (!isOpen) return

        fecharRef.current?.focus()

        const aoTeclar = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose()
        }

        window.addEventListener('keydown', aoTeclar)
        return () => window.removeEventListener('keydown', aoTeclar)
    }, [isOpen, onClose])

    const avaliacoesVisiveis = useMemo(() => {
        const filtradas = filtroNota === null
            ? avaliacoes
            : avaliacoes.filter((avaliacao) => Math.round(avaliacao.nota) === filtroNota)

        return [...filtradas].sort((a, b) => {
            if (ordem === 'populares') return b.curtidas - a.curtidas

            return b.criadoEm.localeCompare(a.criadoEm)
        })
    }, [avaliacoes, filtroNota, ordem])

    const comentariosOrdenados = useMemo(() => {
        const copia = [...comentarios]

        if (ordem === 'populares') {
            return copia.sort((a, b) => (b.curtidas ?? 0) - (a.curtidas ?? 0))
        }

        return copia.sort((a, b) => (b.criadoEm ?? '').localeCompare(a.criadoEm ?? ''))
    }, [comentarios, ordem])

    if (!current) return null

    const midia = midias[Math.min(midiaAtual, midias.length - 1)]
    const isJogo = current.tipo === 'JOGO'
    const ehEvento = current.tipo === 'GAME_JAM' || current.tipo === 'EVENTO'
    const temaLiberado = ehEvento && temaRevelado(current)
    const preco = Math.max(0, current.preco ?? 0)
    const jogoPago = isJogo && preco > 0
    const acessoLiberado = !jogoPago || isPurchased
    const participantes = formatarParticipantes(current.participantes)

    const selecionarMidia = (indice: number) => {
        videoRef.current?.pause()
        setMidiaAtual((indice + midias.length) % midias.length)
        setPausado(true)
    }

    const alternarVideo = async () => {
        const video = videoRef.current
        if (!video) return

        if (video.paused) {
            try {
                await video.play()
            } catch {
                setPausado(true)
            }
        } else {
            video.pause()
        }
    }

    const isAvailable = (platform: DownloadPlatform) => {
        return platform === 'android'
            ? current.platforms.includes('mobile')
            : current.platforms.includes('pc')
    }

    const startDownload = (platform: DownloadPlatform) => {
        if (!acessoLiberado || !isAvailable(platform) || downloads[platform] === 'downloading') return

        setDownloads((prev) => ({ ...prev, [platform]: 'downloading' }))
        setLastDownload(platform)

        const timer = window.setTimeout(() => {
            setDownloads((prev) => ({ ...prev, [platform]: 'done' }))
        }, 1500)

        timers.current.push(timer)
    }

    const togglePlay = () => {
        if (!acessoLiberado || !current.platforms.includes('website')) return

        if (current.linkUrl) {
            window.open(current.linkUrl, '_blank', 'noopener,noreferrer')
            return
        }

        if (playState === 'running') {
            setPlayState('idle')
            return
        }

        if (playState === 'launching') return

        setPlayState('launching')
        const timer = window.setTimeout(() => setPlayState('running'), 1300)
        timers.current.push(timer)
    }

    const downloadStatus = lastDownload
        ? downloads[lastDownload] === 'downloading'
            ? `Baixando versão para ${downloadLabels[lastDownload]}…`
            : downloads[lastDownload] === 'done'
                ? `Download de ${downloadLabels[lastDownload]} concluído.`
                : null
        : null

    const abrirEditorAvaliacao = () => {
        setAba('avaliacoes')

        const minha = avaliacoes.find((avaliacao) => avaliacao.minha)
        if (minha) {
            setEditorAvaliacao(false)
            setEditandoAvaliacao(minha.id)
            setNotaEdicao(Math.round(minha.nota))
            setTextoEdicaoAvaliacao(minha.texto)
            setSatiricaEdicao(minha.satirica)
        } else {
            setEditorAvaliacao(true)
            window.setTimeout(() => textoRef.current?.focus(), 250)
        }

        avaliacoesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    const registrarErro = (error: unknown, padrao: string) => {
        setErroInteracao(error instanceof Error ? error.message : padrao)
    }

    const garantirUsuario = (mensagem: string) => {
        if (usuario.id) return true
        setErroInteracao(mensagem)
        return false
    }

    const enviarAvaliacao = async (event: FormEvent) => {
        event.preventDefault()

        const texto = textoAvaliacao.trim()
        if (!texto || !current || current.tipo !== 'JOGO' || enviandoAvaliacao) return
        if (!garantirUsuario('Entre na sua conta para avaliar o jogo.')) return

        setEnviandoAvaliacao(true)
        setErroInteracao(null)

        try {
            const criada = await criarAvaliacaoApi(current.id, {
                usuarioId: usuario.id,
                nota: notaRascunho,
                texto,
                satirica
            })

            setAvaliacoes((lista) => [paraAvaliacao(criada, usuario.id), ...lista])
            setTextoAvaliacao('')
            setNotaRascunho(5)
            setSatirica(false)
            setEditorAvaliacao(false)
            setOrdem('recentes')
            setFiltroNota(null)
        } catch (error) {
            registrarErro(error, 'Não foi possível enviar a avaliação.')
        } finally {
            setEnviandoAvaliacao(false)
        }
    }

    const votarAvaliacao = async (id: string, voto: Voto) => {
        if (!current || !garantirUsuario('Entre na sua conta para votar.')) return

        try {
            const atualizada = await votarAvaliacaoApi(current.id, id, usuario.id, voto)
            setAvaliacoes((lista) => lista.map((avaliacao) => (
                avaliacao.id === id
                    ? paraAvaliacao(atualizada, usuario.id, avaliacao.denunciada)
                    : avaliacao
            )))
        } catch (error) {
            registrarErro(error, 'Não foi possível registrar o voto.')
        }
    }

    const excluirAvaliacao = async (id: string) => {
        if (!current || !garantirUsuario('Entre na sua conta para excluir a avaliação.')) return

        try {
            await excluirAvaliacaoApi(current.id, id, usuario.id)
            setAvaliacoes((lista) => lista.filter((avaliacao) => avaliacao.id !== id))
        } catch (error) {
            registrarErro(error, 'Não foi possível excluir a avaliação.')
        }
    }

    const denunciarAvaliacao = async (id: string) => {
        if (!current || !garantirUsuario('Entre na sua conta para denunciar a avaliação.')) return

        const confirmou = window.confirm(
            'Denunciar esta avaliação? Ao atingir 3 denúncias ela será removida.'
        )
        if (!confirmou) return

        try {
            const resultado = await denunciarAvaliacaoApi(current.id, id, usuario.id)

            if (resultado.removida) {
                setAvaliacoes((lista) => lista.filter((avaliacao) => avaliacao.id !== id))
                return
            }

            setAvaliacoes((lista) => lista.map((avaliacao) => (
                avaliacao.id === id
                    ? { ...avaliacao, denuncias: resultado.denuncias, denunciada: true }
                    : avaliacao
            )))
        } catch (error) {
            registrarErro(error, 'Não foi possível denunciar a avaliação.')
        }
    }

    const iniciarEdicaoAvaliacao = (avaliacao: Avaliacao) => {
        setEditandoAvaliacao(avaliacao.id)
        setNotaEdicao(Math.round(avaliacao.nota))
        setTextoEdicaoAvaliacao(avaliacao.texto)
        setSatiricaEdicao(avaliacao.satirica)
    }

    const cancelarEdicaoAvaliacao = () => {
        setEditandoAvaliacao(null)
        setTextoEdicaoAvaliacao('')
        setSatiricaEdicao(false)
    }

    const salvarEdicaoAvaliacao = async (event: FormEvent) => {
        event.preventDefault()

        const texto = textoEdicaoAvaliacao.trim()
        if (!texto || !current || !editandoAvaliacao || salvandoAvaliacao) return
        if (!garantirUsuario('Entre na sua conta para editar a avaliação.')) return

        setSalvandoAvaliacao(true)
        setErroInteracao(null)

        try {
            const atualizada = await editarAvaliacaoApi(current.id, editandoAvaliacao, {
                usuarioId: usuario.id,
                nota: notaEdicao,
                texto,
                satirica: satiricaEdicao
            })

            setAvaliacoes((lista) => lista.map((avaliacao) => (
                avaliacao.id === atualizada.id
                    ? paraAvaliacao(atualizada, usuario.id, avaliacao.denunciada)
                    : avaliacao
            )))
            cancelarEdicaoAvaliacao()
        } catch (error) {
            registrarErro(error, 'Não foi possível editar a avaliação.')
        } finally {
            setSalvandoAvaliacao(false)
        }
    }

    const alternarCurtida = async (id: string) => {
        if (!current || !garantirUsuario('Entre na sua conta para curtir o comentário.')) return

        try {
            const atualizado = await curtirComentarioApi(current.id, id, usuario.id)
            setComentarios((lista) => atualizarComentario(lista, id, () => normalizarComentario(atualizado)))
        } catch (error) {
            registrarErro(error, 'Não foi possível curtir o comentário.')
        }
    }

    const alternarResposta = (id: string) => {
        setRespostaAberta((atual) => (atual === id ? null : id))
    }

    const definirResposta = (id: string, texto: string) => {
        setRespostas((anterior) => ({ ...anterior, [id]: texto }))
    }

    const enviarResposta = async (id: string) => {
        const texto = respostas[id]?.trim()
        if (!texto || !current || !garantirUsuario('Entre na sua conta para responder.')) return

        try {
            const nova = await criarComentarioApi(current.id, {
                usuarioId: usuario.id,
                texto,
                respondendoA: id
            })

            setComentarios((lista) => atualizarComentario(lista, id, (comentario) => ({
                ...comentario,
                respostas: [...(comentario.respostas ?? []), normalizarComentario(nova)]
            })))

            setRespostas((anterior) => ({ ...anterior, [id]: '' }))
            setRespostaAberta(null)
        } catch (error) {
            registrarErro(error, 'Não foi possível enviar a resposta.')
        }
    }

    const iniciarEdicao = (comentario: ComentarioApi) => {
        setEditandoComentario(comentario.id)
        setTextoEdicao(comentario.texto)
    }

    const definirEdicao = (texto: string) => {
        setTextoEdicao(texto)
    }

    const cancelarEdicao = () => {
        setEditandoComentario(null)
        setTextoEdicao('')
    }

    const salvarEdicao = async (id: string) => {
        const texto = textoEdicao.trim()
        if (!texto || !current || !garantirUsuario('Entre na sua conta para editar o comentário.')) return

        try {
            const atualizado = await editarComentarioApi(current.id, id, {
                usuarioId: usuario.id,
                texto
            })
            setComentarios((lista) => atualizarComentario(lista, id, () => normalizarComentario(atualizado)))
            cancelarEdicao()
        } catch (error) {
            registrarErro(error, 'Não foi possível editar o comentário.')
        }
    }

    const excluirComentario = async (id: string) => {
        if (!current || !garantirUsuario('Entre na sua conta para excluir o comentário.')) return

        const confirmou = window.confirm('Excluir este comentário?')
        if (!confirmou) return

        try {
            await excluirComentarioApi(current.id, id, usuario.id)
            setComentarios((lista) => removerComentario(lista, id))
            if (editandoComentario === id) cancelarEdicao()
        } catch (error) {
            registrarErro(error, 'Não foi possível excluir o comentário.')
        }
    }

    const abrirEditorComentario = () => {
        setAba('comentarios')
        setEditorComentario(true)
        avaliacoesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        window.setTimeout(() => comentarioRef.current?.focus(), 250)
    }

    const enviarComentario = async (event: FormEvent) => {
        event.preventDefault()

        const texto = novoComentario.trim()
        if (!texto || !current || !garantirUsuario('Entre na sua conta para comentar.')) return

        try {
            const criado = await criarComentarioApi(current.id, {
                usuarioId: usuario.id,
                texto
            })
            setComentarios((lista) => [normalizarComentario(criado), ...lista])
            setNovoComentario('')
            setOrdem('recentes')
        } catch (error) {
            registrarErro(error, 'Não foi possível enviar o comentário.')
        }
    }

    const acoesComentario: AcoesComentario = {
        usuarioId: usuario.id,
        curtir: alternarCurtida,
        respostaAberta,
        alternarResposta,
        respostas,
        definirResposta,
        enviarResposta,
        editandoId: editandoComentario,
        textoEdicao,
        iniciarEdicao,
        definirEdicao,
        salvarEdicao,
        cancelarEdicao,
        excluir: excluirComentario
    }

    const classeGaveta = gavetaAberta === true ? 'aberta' : gavetaAberta === false ? 'fechando' : ''

    return (
        <>
            <div
                className={`game-details-overlay ${gavetaAberta === true ? 'aberta' : ''}`}
                onClick={onClose}
                aria-hidden="true"
            />

            <aside
                className={`game-details ${classeGaveta}`}
                aria-label={`Detalhes de ${current.title}`}
            >
                <button
                    ref={fecharRef}
                    type="button"
                    className="game-details-voltar"
                    onClick={onClose}
                    aria-label="Fechar detalhes"
                    tabIndex={isOpen ? 0 : -1}
                >
                    <IconeAvancar />
                </button>

                <div className="game-details-scroll">
                    <div className="game-details-galeria" aria-roledescription="carrossel" aria-label={`Mídias de ${current.title}`}>
                        <div className="game-details-midia-principal">
                            {midia.tipo === 'video' ? (
                                <>
                                    <video
                                        key={midia.url}
                                        ref={videoRef}
                                        src={midia.url}
                                        autoPlay
                                        muted
                                        controls
                                        playsInline
                                        preload="metadata"
                                        onPlay={() => setPausado(false)}
                                        onPause={() => setPausado(true)}
                                        onEnded={() => selecionarMidia(midiaAtual + 1)}
                                    />
                                    <button
                                        type="button"
                                        className="game-details-video-play"
                                        onClick={alternarVideo}
                                        aria-label={pausado ? 'Reproduzir vídeo' : 'Pausar vídeo'}
                                        aria-hidden={!pausado}
                                        tabIndex={pausado ? 0 : -1}
                                    >
                                        <IconePlay />
                                    </button>
                                </>
                            ) : (
                                <img
                                    key={midia.url}
                                    src={imagemSegura(midia.url)}
                                    alt={`${current.title} — mídia ${midiaAtual + 1}`}
                                    onError={aoFalharImagem}
                                />
                            )}

                            {midias.length > 1 && (
                                <div className="game-details-galeria-setas">
                                    <button type="button" onClick={() => selecionarMidia(midiaAtual - 1)} aria-label="Mídia anterior">‹</button>
                                    <button type="button" onClick={() => selecionarMidia(midiaAtual + 1)} aria-label="Próxima mídia">›</button>
                                </div>
                            )}
                        </div>

                        {midias.length > 1 && (
                            <div className="game-details-galeria-miniaturas" aria-label="Selecionar mídia">
                                {midias.map((item, indice) => (
                                    <button
                                        key={`${item.url}-${indice}`}
                                        type="button"
                                        className={indice === midiaAtual ? 'is-active' : ''}
                                        onClick={() => selecionarMidia(indice)}
                                        aria-label={`Mostrar ${item.tipo === 'video' ? 'vídeo' : 'imagem'} ${indice + 1}`}
                                        aria-current={indice === midiaAtual}
                                    >
                                        {item.tipo === 'video' ? (
                                            <video src={item.url} muted playsInline preload="metadata" />
                                        ) : (
                                            <img src={imagemSegura(item.url)} alt="" onError={aoFalharImagem} />
                                        )}
                                        {item.tipo === 'video' && (
                                            <span className="game-details-miniatura-video" aria-hidden="true"><IconePlay /></span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="game-details-faixa">
                        <h2>{current.title}</h2>
                        <div className="game-details-pills">
                            {current.tags.map((tag) => (
                                <span key={tag} className="game-details-pill">{tag}</span>
                            ))}
                        </div>
                    </div>

                    <div className="game-details-corpo">
                        <strong className="game-details-dev">{current.developer}</strong>
                        <span className="game-details-handle">{handleDe(current.developer)}</span>

                        <section className="game-details-secao">
                            <h3>Descrição</h3>
                            <p>{current.longDescription || current.description}</p>
                        </section>

                        {!isJogo && (
                            <section className="game-details-secao">
                                <h3>{current.tipo === 'COMUNIDADE' ? 'Sobre a comunidade' : 'Sobre o evento'}</h3>
                                <dl className="game-details-facts">
                                    <div>
                                        <dt>Período</dt>
                                        <dd>{formatarPeriodo(current.dataInicio, current.dataFim)}</dd>
                                    </div>
                                    {current.local && (
                                        <div>
                                            <dt>Local</dt>
                                            <dd>{current.local}</dd>
                                        </div>
                                    )}
                                    {participantes && (
                                        <div>
                                            <dt>Participantes</dt>
                                            <dd>{participantes}</dd>
                                        </div>
                                    )}
                                    {ehEvento && (current.tema || !temaLiberado) && (
                                        <div>
                                            <dt>Tema</dt>
                                            <dd>{temaLiberado ? current.tema : 'Será revelado após as inscrições'}</dd>
                                        </div>
                                    )}
                                    {ehEvento && current.dataPremiacao && (
                                        <div>
                                            <dt>Premiação</dt>
                                            <dd>{formatarDataHoraEvento(current.dataPremiacao)}</dd>
                                        </div>
                                    )}
                                </dl>
                            </section>
                        )}

                        {isJogo && (onSave || onBuy || isSaved || isPurchased || jogoPago) && (
                            <section className="game-details-secao game-details-aquisicao">
                                <h3>Aquisição</h3>
                                {(onBuy || isPurchased || onSave || isSaved) && (
                                    <div className="game-details-aquisicao-acoes">
                                        {preco > 0 && (onBuy || isPurchased) && (
                                            <button
                                                type="button"
                                                className={`game-details-aquisicao-botao is-comprar ${isPurchased ? 'is-comprado' : ''}`}
                                                disabled={!onBuy || isPurchased || actionPending !== null}
                                                onClick={() => onBuy?.(current)}
                                            >
                                                {actionPending === 'comprar' && <span className="game-details-spinner" aria-hidden="true" />}
                                                {actionPending === 'comprar'
                                                    ? 'Adicionando…'
                                                    : isPurchased ? 'Comprado' : `Adicionar ao carrinho ${formatarPreco(preco)}`}
                                            </button>
                                        )}

                                        {(onSave || isSaved) && (
                                            <button
                                                type="button"
                                                className={`game-details-aquisicao-botao is-salvar ${isSaved ? 'is-salvo' : ''}`}
                                                disabled={!onSave || isSaved || actionPending !== null}
                                                onClick={() => onSave?.(current)}
                                            >
                                                {actionPending === 'salvar' && <span className="game-details-spinner" aria-hidden="true" />}
                                                {actionPending === 'salvar'
                                                    ? 'Salvando…'
                                                    : isSaved ? 'Salvo na biblioteca' : 'Salvar'}
                                            </button>
                                        )}
                                    </div>
                                )}
                                {jogoPago && !isPurchased && (
                                    <p className="game-details-status game-details-aquisicao-aviso">
                                        Disponível para download{current.platforms.includes('website') ? ' e para jogar no navegador' : ''} após a compra.
                                    </p>
                                )}
                                {notice && (
                                    <p className="game-details-status game-details-aquisicao-aviso" role="status">{notice}</p>
                                )}
                            </section>
                        )}

                        {isJogo && acessoLiberado && (
                            <section className="game-details-secao">
                                <h3>Baixar</h3>
                                <div className="game-details-downloads">
                                    {(Object.keys(downloadLabels) as DownloadPlatform[]).map((platform) => {
                                        const state = downloads[platform] ?? 'idle'
                                        const available = isAvailable(platform)

                                        return (
                                            <button
                                                key={platform}
                                                type="button"
                                                className={`game-details-download ${state === 'done' ? 'is-done' : ''}`}
                                                disabled={!available}
                                                onClick={() => startDownload(platform)}
                                            >
                                                {state === 'downloading' ? (
                                                    <span className="game-details-spinner" aria-hidden="true" />
                                                ) : state === 'done' ? (
                                                    <CheckGlyph />
                                                ) : (
                                                    <PlatformGlyph platform={platform} />
                                                )}
                                                <span>
                                                    {state === 'downloading' ? 'Baixando…' : state === 'done' ? 'Baixado' : downloadLabels[platform]}
                                                </span>
                                            </button>
                                        )
                                    })}
                                </div>
                                {downloadStatus && (
                                    <p className="game-details-status" role="status">{downloadStatus}</p>
                                )}
                            </section>
                        )}

                        {isJogo && acessoLiberado && current.platforms.includes('website') && (
                            <section className="game-details-secao">
                                <h3>Jogar no navegador</h3>
                                <button
                                    type="button"
                                    className={`game-details-play ${playState === 'running' ? 'is-running' : ''}`}
                                    onClick={togglePlay}
                                >
                                    {playState === 'launching' ? (
                                        <span className="game-details-spinner" aria-hidden="true" />
                                    ) : playState === 'running' ? (
                                        <IconeParar />
                                    ) : (
                                        <IconePlay />
                                    )}
                                    <span>
                                        {playState === 'launching' ? 'Abrindo…' : playState === 'running' ? 'Parar' : 'Jogar'}
                                    </span>
                                </button>
                                {playState === 'running' && (
                                    <p className="game-details-status" role="status">
                                        {current.title} está rodando no navegador.
                                    </p>
                                )}
                            </section>
                        )}

                        {isJogo && (
                            <>
                                <div className="game-details-divisor" />

                                <div className="game-details-acoes">
                                    <button
                                        type="button"
                                        className="game-details-acao is-primaria"
                                        onClick={abrirEditorAvaliacao}
                                    >
                                        {avaliacoes.some((avaliacao) => avaliacao.minha)
                                            ? 'Editar avaliação'
                                            : 'Avaliar jogo'}
                                    </button>
                                    <button
                                        type="button"
                                        className="game-details-acao is-secundaria"
                                        onClick={abrirEditorComentario}
                                    >
                                        Comentar
                                    </button>
                                </div>
                            </>
                        )}

                        <section className="game-details-interacao" ref={avaliacoesRef}>
                            <div className="game-details-abas" role="tablist" aria-label="Avaliações e comentários">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={aba === 'avaliacoes'}
                                    className={aba === 'avaliacoes' ? 'is-active' : ''}
                                    onClick={() => setAba('avaliacoes')}
                                >
                                    Avaliações
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={aba === 'comentarios'}
                                    className={aba === 'comentarios' ? 'is-active' : ''}
                                    onClick={() => setAba('comentarios')}
                                >
                                    Comentários
                                </button>
                            </div>

                            {erroInteracao && (
                                <p className="game-details-erro" role="alert">{erroInteracao}</p>
                            )}

                            {aba === 'avaliacoes' && (
                                <>
                                    {editorAvaliacao && (
                                        <form className="game-details-editor" onSubmit={enviarAvaliacao}>
                                            <div className="game-details-nota" role="radiogroup" aria-label="Sua nota">
                                                {[1, 2, 3, 4, 5].map((indice) => (
                                                    <button
                                                        key={indice}
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={notaRascunho === indice}
                                                        aria-label={`${indice} ${indice === 1 ? 'estrela' : 'estrelas'}`}
                                                        className={indice <= notaRascunho ? 'is-ativa' : ''}
                                                        onClick={() => setNotaRascunho(indice)}
                                                    >
                                                        <IconeEstrela ativa={indice <= notaRascunho} />
                                                    </button>
                                                ))}
                                            </div>
                                            <textarea
                                                ref={textoRef}
                                                value={textoAvaliacao}
                                                onChange={(event) => setTextoAvaliacao(event.target.value)}
                                                placeholder="Conte o que você achou do jogo..."
                                                aria-label="Escreva sua avaliação"
                                                rows={3}
                                            />
                                            <label className={`game-details-satirica ${satirica ? 'is-ativa' : ''}`}>
                                                <input
                                                    type="checkbox"
                                                    checked={satirica}
                                                    onChange={(event) => setSatirica(event.target.checked)}
                                                />
                                                <IconeMeme />
                                                <span>Esta avaliação é um meme!</span>
                                            </label>
                                            <div className="game-details-editor-acoes">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setEditorAvaliacao(false)
                                                        setSatirica(false)
                                                    }}
                                                >
                                                    Cancelar
                                                </button>
                                                <button type="submit" disabled={!textoAvaliacao.trim() || enviandoAvaliacao}>
                                                    {enviandoAvaliacao ? 'Enviando…' : 'Enviar avaliação'}
                                                </button>
                                            </div>
                                        </form>
                                    )}

                                    <div className="game-details-filtros">
                                        <div className="game-details-ordem">
                                            <button
                                                type="button"
                                                className={ordem === 'recentes' ? 'is-active' : ''}
                                                onClick={() => setOrdem('recentes')}
                                            >
                                                Recentes
                                            </button>
                                            <button
                                                type="button"
                                                className={ordem === 'populares' ? 'is-active' : ''}
                                                onClick={() => setOrdem('populares')}
                                            >
                                                Populares
                                            </button>
                                        </div>

                                        <div className="game-details-nota-filtro">
                                            <button
                                                type="button"
                                                className="game-details-nota-botao"
                                                onClick={() => setFiltrosAbertos((aberto) => !aberto)}
                                                aria-expanded={filtrosAbertos}
                                                aria-label="Filtrar avaliações por nota"
                                            >
                                                <span>{filtroNota ?? 'Notas'}</span>
                                                <IconeEstrela ativa />
                                                <span className="game-details-nota-seta"><IconeSetaBaixo /></span>
                                            </button>

                                            {filtrosAbertos && (
                                                <div className="game-details-nota-lista" role="menu">
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        onClick={() => {
                                                            setFiltroNota(null)
                                                            setFiltrosAbertos(false)
                                                        }}
                                                    >
                                                        Todas
                                                    </button>
                                                    {[5, 4, 3, 2, 1].map((nota) => (
                                                        <button
                                                            key={nota}
                                                            type="button"
                                                            role="menuitem"
                                                            onClick={() => {
                                                                setFiltroNota(nota)
                                                                setFiltrosAbertos(false)
                                                            }}
                                                        >
                                                            {nota} {nota === 1 ? 'Estrela' : 'Estrelas'}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {avaliacoesVisiveis.length === 0 && (
                                        <p className="game-details-vazio">
                                            {filtroNota === null
                                                ? 'Nenhuma avaliação ainda. Seja a primeira pessoa a avaliar.'
                                                : 'Nenhuma avaliação com essa nota.'}
                                        </p>
                                    )}

                                    <div className="game-details-lista">
                                        {avaliacoesVisiveis.map((avaliacao) => (
                                            <article className="game-details-avaliacao" key={avaliacao.id}>
                                                <header className="game-details-avaliacao-cabecalho">
                                                    <img
                                                        className="game-details-avaliacao-avatar"
                                                        src={avatarSeguro(avaliacao.avatar)}
                                                        alt=""
                                                        onError={aoFalharAvatar}
                                                    />
                                                    <div className="game-details-avaliacao-identidade">
                                                        <strong>{avaliacao.autor}</strong>
                                                        <span className="game-details-avaliacao-data">
                                                            {dataCurta(avaliacao.criadoEm)} {horaCurta(avaliacao.criadoEm)}
                                                        </span>
                                                    </div>
                                                </header>

                                                <div className="game-details-avaliacao-nota">
                                                    <Estrelas nota={avaliacao.nota} />
                                                    {avaliacao.satirica && (
                                                        <span className="game-details-avaliacao-satirica">
                                                            <IconeMeme />
                                                            Esta avaliação é um meme!
                                                        </span>
                                                    )}
                                                </div>

                                                {editandoAvaliacao === avaliacao.id ? (
                                                    <form className="game-details-avaliacao-editor" onSubmit={salvarEdicaoAvaliacao}>
                                                        <div className="game-details-nota" role="radiogroup" aria-label="Sua nota">
                                                            {[1, 2, 3, 4, 5].map((indice) => (
                                                                <button
                                                                    key={indice}
                                                                    type="button"
                                                                    role="radio"
                                                                    aria-checked={notaEdicao === indice}
                                                                    aria-label={`${indice} ${indice === 1 ? 'estrela' : 'estrelas'}`}
                                                                    className={indice <= notaEdicao ? 'is-ativa' : ''}
                                                                    onClick={() => setNotaEdicao(indice)}
                                                                >
                                                                    <IconeEstrela ativa={indice <= notaEdicao} />
                                                                </button>
                                                            ))}
                                                        </div>
                                                        <textarea
                                                            value={textoEdicaoAvaliacao}
                                                            onChange={(event) => setTextoEdicaoAvaliacao(event.target.value)}
                                                            aria-label="Editar avaliação"
                                                            rows={4}
                                                        />
                                                        <label className={`game-details-satirica ${satiricaEdicao ? 'is-ativa' : ''}`}>
                                                            <input
                                                                type="checkbox"
                                                                checked={satiricaEdicao}
                                                                onChange={(event) => setSatiricaEdicao(event.target.checked)}
                                                            />
                                                            <IconeMeme />
                                                            <span>Esta avaliação é um meme!</span>
                                                        </label>
                                                        <div className="game-details-editor-acoes">
                                                            <button type="button" onClick={cancelarEdicaoAvaliacao}>
                                                                Cancelar
                                                            </button>
                                                            <button type="submit" disabled={!textoEdicaoAvaliacao.trim() || salvandoAvaliacao}>
                                                                {salvandoAvaliacao ? 'Salvando…' : 'Salvar'}
                                                            </button>
                                                        </div>
                                                    </form>
                                                ) : (
                                                    <p className="game-details-avaliacao-texto">{avaliacao.texto}</p>
                                                )}

                                                <div className="game-details-avaliacao-acoes">
                                                    <button
                                                        type="button"
                                                        className={avaliacao.voto === 'cima' ? 'is-votado' : ''}
                                                        onClick={() => votarAvaliacao(avaliacao.id, 'cima')}
                                                        aria-pressed={avaliacao.voto === 'cima'}
                                                        aria-label={avaliacao.voto === 'cima' ? 'Remover curtida' : 'Curtir avaliação'}
                                                        title="Curtir"
                                                    >
                                                        <IconeCoracao />
                                                        <span>{avaliacao.curtidas}</span>
                                                    </button>
                                                    {avaliacao.minha ? (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => excluirAvaliacao(avaliacao.id)}
                                                                aria-label="Excluir minha avaliação"
                                                                title="Excluir"
                                                            >
                                                                <IconeLixeira />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => iniciarEdicaoAvaliacao(avaliacao)}
                                                                aria-label="Editar minha avaliação"
                                                                title="Editar"
                                                                disabled={editandoAvaliacao === avaliacao.id}
                                                            >
                                                                <IconeLapis />
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className={avaliacao.denunciada ? 'is-denunciada' : ''}
                                                            onClick={() => denunciarAvaliacao(avaliacao.id)}
                                                            disabled={avaliacao.denunciada}
                                                            aria-label="Denunciar avaliação"
                                                            title={avaliacao.denunciada
                                                                ? 'Você já denunciou esta avaliação'
                                                                : avaliacao.denuncias > 0
                                                                    ? `${avaliacao.denuncias} denúncia(s)`
                                                                    : 'Denunciar avaliação'}
                                                        >
                                                            <IconeBandeira />
                                                        </button>
                                                    )}
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                </>
                            )}

                            {aba === 'comentarios' && (
                                <>
                                    {editorComentario && (
                                        <form className="game-details-comentario-form" onSubmit={enviarComentario}>
                                            <img src={avatarSeguro(usuario.avatar)} alt="" onError={aoFalharAvatar} />
                                            <input
                                                ref={comentarioRef}
                                                type="text"
                                                value={novoComentario}
                                                onChange={(event) => setNovoComentario(event.target.value)}
                                                placeholder="Escreva um comentário..."
                                                aria-label="Escreva um comentário"
                                            />
                                            <button type="submit" disabled={!novoComentario.trim()}>Comentar</button>
                                        </form>
                                    )}

                                    <div className="game-details-filtros">
                                        <div className="game-details-ordem">
                                            <button
                                                type="button"
                                                className={ordem === 'recentes' ? 'is-active' : ''}
                                                onClick={() => setOrdem('recentes')}
                                            >
                                                Recentes
                                            </button>
                                            <button
                                                type="button"
                                                className={ordem === 'populares' ? 'is-active' : ''}
                                                onClick={() => setOrdem('populares')}
                                            >
                                                Populares
                                            </button>
                                        </div>
                                    </div>

                                    {comentariosOrdenados.length === 0 && (
                                        <p className="game-details-vazio">Seja a primeira pessoa a comentar.</p>
                                    )}

                                    <div className="game-details-lista">
                                        {comentariosOrdenados.map((comentario) => (
                                            <ComentarioItem
                                                key={comentario.id}
                                                comentario={comentario}
                                                nivel={0}
                                                acoes={acoesComentario}
                                            />
                                        ))}
                                    </div>
                                </>
                            )}
                        </section>
                    </div>
                </div>
            </aside>
        </>
    )
}