import './Home.css'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'

import BarraDePesquisa from '../../components/searchBar/SearchBar'
import { Select } from '../../components/select/Select'
import GameDetails, { type Game } from '../../components/gameDetails/GameDetails'
import { CartaoEvento } from '../../components/eventoCard/EventoCard'
import { EventoDetails } from '../../components/eventoDetails/EventoDetails'
import { PostarJogo } from '../../components/postarJogo/PostarJogo'
import categoriesData from '../../data/DadosCategories.json'
import type { EventoApi } from '../../services/eventos'
import { buscarCarrosseisHome, linkJogoValido, type CarrosselApi, type ConteudoApi } from '../../services/home'
import { usuarioLogado } from '../../services/sessao'
import { aoFalharImagem, imagemSegura } from '../../utils/imagem'
import {
    adicionarBiblioteca,
    buscarBiblioteca,
    buscarCompras,
    removerBiblioteca
} from '../../services/usuarios'
import { adicionarAoCarrinho } from '../../services/carrinho'
import { formatarParticipantes, formatarPeriodo } from '../../utils/formato'

type CategoriaMap = Record<string, {
    Descricao: string
    SubCategorias?: Array<{ Titulo: string; Descricao: string }>
}>

const categoriaMap = categoriesData as CategoriaMap

const categoriasExtras: Record<string, string> = {
    'GAME JAM': 'Evento em que desenvolvedores criam jogos do zero em um curto período, geralmente a partir de um tema surpresa.',
    'COMUNIDADE': 'Espaços e projetos mantidos pela comunidade de jogadores e desenvolvedores.',
    'ONLINE': 'Experiências jogadas online, com partidas e eventos conectados.',
    'PIXEL ART': 'Jogos com estética de pixel art, gráficos retrô e animações quadro a quadro.',
    'RÁPIDO': 'Partidas e desafios rápidos, feitos para sessões curtas de jogo.',
    'CRIATIVO': 'Projetos que priorizam criatividade, experimentação e ideias originais.'
}

const normalizarCategoria = (valor: string) => {
    return valor
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
}

const normalizarFiltroCategoria = (valor: string) => {
    const categoria = normalizarCategoria(valor)
    return categoria === 'horror' ? 'terror' : categoria
}

const getCategoriaInfo = (tag: string) => {
    const tagNormalizada = normalizarCategoria(tag)
    const entradas = Object.entries(categoriaMap)

    const categoriaExata = entradas.find(([categoria]) => normalizarCategoria(categoria) === tagNormalizada)
    if (categoriaExata) {
        return categoriaExata[1].Descricao
    }

    for (const [, info] of entradas) {
        const sub = info.SubCategorias?.find((item) => normalizarCategoria(item.Titulo) === tagNormalizada)
        if (sub) {
            return sub.Descricao
        }
    }

    return categoriasExtras[tag] ?? 'Categoria do jogo.'
}

type HomeGame = Game & {
    dataPublicacao?: string | null
    preco: number
    linkUrl?: string | null
    evento?: EventoApi
}

type AcaoPendente = {
    id: string
    tipo: 'salvar' | 'comprar'
}

type Secao = {
    id: string
    title: string
    subtitle?: string
    items: HomeGame[]
}

type FiltroPreco = 'todos' | 'gratuito' | 'faixa'
type Ordenacao = 'padrao' | 'recentes' | 'antigos' | 'menor-preco' | 'maior-preco' | 'melhor-avaliacao' | 'menor-avaliacao'

type Filtros = {
    categorias: string[]
    preco: FiltroPreco
    precoMinimo: number
    precoMaximo: number
    ordenacao: Ordenacao
}

const filtrosIniciais: Filtros = {
    categorias: [],
    preco: 'todos',
    precoMinimo: 0,
    precoMaximo: 50,
    ordenacao: 'padrao'
}
const categoriasFiltro = Object.keys(categoriaMap)
const precoMinimo = 0
const precoMaximo = 50
const plataformasValidas = new Set(['website', 'mobile', 'pc'])

function paraGame(item: ConteudoApi): HomeGame {
    return {
        id: item.id,
        tipo: item.tipo,
        title: item.titulo,
        description: item.descricao,
        longDescription: item.descricaoLonga,
        developer: item.desenvolvedor,
        image: item.imagem,
        midias: item.midias ?? [],
        tags: item.tags ?? [],
        score: item.nota ?? 0,
        reviews: item.avaliacoes ?? 0,
        preco: item.preco ?? 0,
        platforms: (item.plataformas ?? []).filter(
            (plataforma): plataforma is 'website' | 'mobile' | 'pc' => plataformasValidas.has(plataforma)
        ),
        linkUrl: linkJogoValido(item.linkUrl),
        dataPublicacao: item.dataPublicacao,
        dataInicio: item.dataInicio,
        dataFim: item.dataFim,
        tema: item.tema,
        inscricoesInicio: item.inscricoesInicio,
        inscricoesFim: item.inscricoesFim,
        inscricoesAte: item.inscricoesAte,
        desenvolvimentoInicio: item.desenvolvimentoInicio,
        desenvolvimentoFim: item.desenvolvimentoFim,
        analiseInicio: item.analiseInicio,
        analiseFim: item.analiseFim,
        dataPremiacao: item.dataPremiacao,
        cronograma: item.cronograma,
        participantes: item.participantes,
        local: item.local,
        comentarios: item.comentarios ?? [],
        evento: (item.tipo === 'GAME_JAM' || item.tipo === 'EVENTO') ? (item as EventoApi) : undefined
    }
}

function paraSecao(carrossel: CarrosselApi): Secao | null {
    const jogos = carrossel.itens.filter((item) => (
        item.tipo === 'JOGO' || item.tipo === 'GAME_JAM' || item.tipo === 'EVENTO'
    ))

    if (jogos.length === 0) return null

    return {
        id: carrossel.id,
        title: carrossel.titulo,
        subtitle: carrossel.subtitulo ?? undefined,
        items: jogos.map(paraGame)
    }
}

function PlatformIcon({ type }: { type: 'website' | 'mobile' | 'pc' }) {
    if (type === 'pc') {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="4.5" width="18" height="12" rx="1.5" />
                <path d="M9 20.5h6M12 16.5v4" />
            </svg>
        )
    }

    if (type === 'website') {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="4.5" y="5" width="15" height="10.5" rx="1" />
                <path d="M2.5 18.5h19" />
            </svg>
        )
    }

    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="7.5" y="3" width="9" height="18" rx="1.8" />
            <path d="M11 17.5h2" />
        </svg>
    )
}

const platformLabels: Record<'website' | 'mobile' | 'pc', string> = {
    pc: 'Jogo criado para PC.',
    website: 'Jogo criado para navegador.',
    mobile: 'Jogo criado para celular.'
}

type PlataformaJogo = keyof typeof platformLabels

type TooltipJogo = {
    texto: string
    tag: string | null
    plataforma: PlataformaJogo | null
    alvo: HTMLElement
    larguraMaxima: number
    left: number
    top: number
    acima: boolean
}

function posicionarTooltip(alvo: HTMLElement, larguraMaxima: number) {
    const caixa = alvo.getBoundingClientRect()
    const margem = 12
    const largura = Math.min(larguraMaxima, window.innerWidth - margem * 2)
    const left = Math.max(margem, Math.min(caixa.left, window.innerWidth - largura - margem))
    const alturaEstimada = 128
    const cabeAbaixo = caixa.bottom + 8 + alturaEstimada <= window.innerHeight - margem
    const cabeAcima = caixa.top - 8 - alturaEstimada >= margem
    const acima = !cabeAbaixo && cabeAcima

    return {
        left,
        top: acima ? caixa.top - 8 : cabeAbaixo ? caixa.bottom + 8 : margem,
        acima
    }
}

function Stars({ score }: { score: number }) {
    const filled = Math.round(score)

    return (
    <span className="game-card-stars" aria-label={`Nota ${score} de 5`}>
        {[1, 2, 3, 4, 5].map((index) => (
            <span key={index} className={index <= filled ? 'is-filled' : ''} aria-hidden="true">★</span>
        ))}
    </span>
    )
}

function GameCard({ game, isSelected, onSelect }: {
    game: HomeGame
    isSelected: boolean
    onSelect: (game: HomeGame) => void
}) {
    const [tooltip, setTooltip] = useState<TooltipJogo | null>(null)
    const tooltipId = `game-card-tooltip-${game.id}`

    const showTooltip = (
        texto: string,
        alvo: HTMLElement,
        tag: string | null,
        plataforma: PlataformaJogo | null,
        larguraMaxima: number
    ) => {
        setTooltip({
            texto,
            tag,
            plataforma,
            alvo,
            larguraMaxima,
            ...posicionarTooltip(alvo, larguraMaxima)
        })
    }

    const tooltipAlvo = tooltip?.alvo
    const tooltipLargura = tooltip?.larguraMaxima

    useEffect(() => {
        if (!tooltipAlvo || tooltipLargura === undefined) return

        const reposicionar = () => {
            setTooltip((atual) => atual?.alvo === tooltipAlvo
                ? { ...atual, ...posicionarTooltip(tooltipAlvo, tooltipLargura) }
                : atual)
        }

        window.addEventListener('resize', reposicionar)
        window.addEventListener('scroll', reposicionar, true)
        return () => {
            window.removeEventListener('resize', reposicionar)
            window.removeEventListener('scroll', reposicionar, true)
        }
    }, [tooltipAlvo, tooltipLargura])

    const isJogo = game.tipo === 'JOGO'
    const participantes = formatarParticipantes(game.participantes)

    return (
        <article
            className={`game-card ${isSelected ? 'is-selected' : ''}`}
            tabIndex={0}
            role="button"
            aria-label={`Ver detalhes de ${game.title}`}
            onClick={() => onSelect(game)}
            onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onSelect(game)
                }
            }}
        >
            <div className="game-card-image">
                <img src={imagemSegura(game.image)} alt={game.title} onError={aoFalharImagem} />
            </div>

            <div className="game-card-body">
                <h3>{game.title}</h3>
                <p>{game.description}</p>

                {isJogo ? (
                    <div className="game-card-rating">
                        <Stars score={game.score} />
                        <small>{game.score.toFixed(1)} ({game.reviews})</small>
                        <strong className={`game-card-price ${game.preco === 0 ? 'is-free' : ''}`}>
                            {game.preco === 0 ? 'Gratuito' : formatarPreco(game.preco)}
                        </strong>
                    </div>
                ) : (
                    <div className="game-card-event-meta">
                        <span className="game-card-event-period">{formatarPeriodo(game.dataInicio, game.dataFim)}</span>
                        {participantes && <small>{participantes}</small>}
                    </div>
                )}

                <div className="game-card-tags">
                    {game.tags.map((tag) => (
                        <button
                            key={`${game.id}-${tag}`}
                            type="button"
                            className={`game-card-tag ${tooltip?.tag === tag ? 'is-active' : ''}`}
                            aria-describedby={tooltip?.tag === tag ? tooltipId : undefined}
                            onMouseEnter={(event) => showTooltip(
                                getCategoriaInfo(tag),
                                event.currentTarget,
                                tag,
                                null,
                                280
                            )}
                            onMouseLeave={() => setTooltip(null)}
                            onFocus={(event) => showTooltip(
                                getCategoriaInfo(tag),
                                event.currentTarget,
                                tag,
                                null,
                                280
                            )}
                            onBlur={() => setTooltip(null)}
                            onClick={(event) => {
                                event.stopPropagation()
                                showTooltip(getCategoriaInfo(tag), event.currentTarget, tag, null, 280)
                            }}
                        >
                            {tag}
                        </button>
                    ))}

                    {game.platforms.length > 0 && (
                        <span className="game-card-platforms">
                            {game.platforms.map((platform) => (
                                <span
                                    key={platform}
                                    className="game-card-platform"
                                    role="img"
                                    tabIndex={0}
                                    aria-label={platformLabels[platform]}
                                    aria-describedby={tooltip?.plataforma === platform ? tooltipId : undefined}
                                    onMouseEnter={(event) => showTooltip(
                                        platformLabels[platform],
                                        event.currentTarget,
                                        null,
                                        platform,
                                        220
                                    )}
                                    onMouseLeave={() => setTooltip(null)}
                                    onFocus={(event) => showTooltip(
                                        platformLabels[platform],
                                        event.currentTarget,
                                        null,
                                        platform,
                                        220
                                    )}
                                    onBlur={() => setTooltip(null)}
                                >
                                    <PlatformIcon type={platform} />
                                </span>
                            ))}
                        </span>
                    )}
                </div>
            </div>
            {tooltip && createPortal(
                <div
                    id={tooltipId}
                    className={`game-card-tooltip-popover ${tooltip.tag ? 'is-category' : 'is-platform'} ${tooltip.acima ? 'is-above' : ''}`}
                    role="tooltip"
                    style={{
                        left: tooltip.left,
                        top: tooltip.top,
                        maxWidth: tooltip.larguraMaxima
                    }}
                >
                    {tooltip.texto}
                </div>,
                document.body
            )}
        </article>
    )
}

function CarouselSection({ title, subtitle, items, selectedId, selectedEventoId, onSelect, onSelectEvento }: {
    title: string
    subtitle?: string
    items: HomeGame[]
    selectedId: string | null
    selectedEventoId: string | null
    onSelect: (game: HomeGame) => void
    onSelectEvento: (evento: EventoApi) => void
}) {
    const trackRef = useRef<HTMLDivElement | null>(null)
    const [canScrollLeft, setCanScrollLeft] = useState(false)
    const [canScrollRight, setCanScrollRight] = useState(false)

    const updateScrollState = () => {
        const track = trackRef.current
        if (!track) return

        const maxScroll = track.scrollWidth - track.clientWidth
        setCanScrollLeft(track.scrollLeft > 10)
        setCanScrollRight(track.scrollLeft < maxScroll - 10)
    }

    useEffect(() => {
        updateScrollState()

        const track = trackRef.current
        if (!track) return

        const handleScroll = () => updateScrollState()
        track.addEventListener('scroll', handleScroll)

        const observer = new ResizeObserver(updateScrollState)
        observer.observe(track)

        return () => {
            track.removeEventListener('scroll', handleScroll)
            observer.disconnect()
        }
    }, [items])

    const scrollCarousel = (direction: number) => {
        if (!trackRef.current) return

        const cardWidth = trackRef.current.querySelector('.game-card, .evento-card')?.clientWidth ?? 350
        trackRef.current.scrollBy({
            left: direction * (cardWidth + 20),
            behavior: 'smooth'
        })
    }

    const temEventos = items.some((item) => item.evento !== undefined)

    return (
        <div className="home-section">
            <div className="home-section-heading">
                <div className="home-section-title">
                    <h2>{title}</h2>
                    {subtitle && <p>{subtitle}</p>}
                </div>
                <span>{items.length} {items.length === 1 ? 'resultado' : 'resultados'}</span>
            </div>

            <div className="home-carousel-wrap">
                <button
                    type="button"
                    className={`carousel-arrow carousel-arrow-left ${canScrollLeft ? 'is-visible' : ''}`}
                    aria-label={`Voltar em ${title}`}
                    onClick={() => scrollCarousel(-1)}
                    disabled={!canScrollLeft}
                >
                    ‹
                </button>

                <div className={`home-carousel ${temEventos ? 'is-eventos' : ''}`} ref={trackRef}>
                    {items.map((game) => (
                        game.evento ? (
                            <CartaoEvento
                                key={game.id}
                                evento={game.evento}
                                isSelected={selectedEventoId === game.id}
                                onAbrir={onSelectEvento}
                            />
                        ) : (
                            <GameCard
                                key={game.id}
                                game={game}
                                isSelected={selectedId === game.id}
                                onSelect={onSelect}
                            />
                        )
                    ))}
                </div>

                <button
                    type="button"
                    className={`carousel-arrow carousel-arrow-right ${canScrollRight ? 'is-visible' : ''}`}
                    aria-label={`Avançar em ${title}`}
                    onClick={() => scrollCarousel(1)}
                    disabled={!canScrollRight}
                >
                    ›
                </button>
            </div>
        </div>
    )
}

function HomeSkeleton() {
    return (
        <>
            {[0, 1].map((bloco) => (
                <div className="home-section" key={bloco} aria-hidden="true">
                    <div className="home-section-heading home-skeleton-heading">
                        <span className="home-skeleton-line" />
                        <span className="home-skeleton-line home-skeleton-line-short" />
                    </div>
                    <div className="home-carousel">
                        {[0, 1, 2, 3].map((card) => (
                            <div className="game-card home-skeleton-card" key={card}>
                                <div className="home-skeleton-image" />
                                <div className="game-card-body">
                                    <span className="home-skeleton-line" />
                                    <span className="home-skeleton-line home-skeleton-line-short" />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ))}
        </>
    )
}

function IconeAvancarFiltros() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
        </svg>
    )
}

const formatarPreco = (valor: number) => valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
})

function PainelFiltros({ isOpen, filtros, onAplicar, onCancelar }: {
    isOpen: boolean
    filtros: Filtros
    onAplicar: (filtros: Filtros) => void
    onCancelar: () => void
}) {
    const painelRef = useRef<HTMLElement>(null)
    const fecharRef = useRef<HTMLButtonElement>(null)
    const [rascunho, setRascunho] = useState(filtros)
    const [abertas, setAbertas] = useState<string[]>(['Ação'])
    const categorias = categoriasFiltro.map((categoria) => [categoria, categoriaMap[categoria]] as const)

    useEffect(() => {
        if (!isOpen) return
        setRascunho(filtros)
        setAbertas(['Ação'])
        painelRef.current?.scrollTo({ top: 0 })
    }, [filtros, isOpen])

    useEffect(() => {
        if (!isOpen) return

        const focoAnterior = document.activeElement instanceof HTMLElement ? document.activeElement : null
        fecharRef.current?.focus()

        const aoTeclar = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onCancelar()
        }

        window.addEventListener('keydown', aoTeclar)
        return () => {
            window.removeEventListener('keydown', aoTeclar)
            focoAnterior?.focus()
        }
    }, [isOpen, onCancelar])

    const alternarCategoria = (categoria: string) => {
        setRascunho((atual) => ({
            ...atual,
            categorias: atual.categorias.includes(categoria)
                ? atual.categorias.filter((item) => item !== categoria)
                : [...atual.categorias, categoria]
        }))
    }

    const alternarPreco = (preco: Exclude<FiltroPreco, 'todos'>) => {
        setRascunho((atual) => ({ ...atual, preco: atual.preco === preco ? 'todos' : preco }))
    }

    const posicaoMinima = ((rascunho.precoMinimo - precoMinimo) / (precoMaximo - precoMinimo)) * 100
    const posicaoMaxima = ((rascunho.precoMaximo - precoMinimo) / (precoMaximo - precoMinimo)) * 100

    return (
        <>
            <div
                className={`home-filtros-overlay ${isOpen ? 'is-open' : ''}`}
                onClick={onCancelar}
                aria-hidden="true"
            />

            <button
                ref={fecharRef}
                type="button"
                className={`home-filtros-voltar ${isOpen ? 'is-open' : ''}`}
                onClick={onCancelar}
                aria-label="Fechar filtros"
                tabIndex={isOpen ? 0 : -1}
            >
                <IconeAvancarFiltros />
            </button>

            <aside
                ref={painelRef}
                className={`home-filtros ${isOpen ? 'is-open' : ''}`}
                aria-labelledby="home-filtros-titulo"
                aria-hidden={!isOpen}
            >
                <div className="home-filtros-cabecalho">
                    <h2 id="home-filtros-titulo">Filtro</h2>
                </div>

                <section className="home-filtros-secao" aria-labelledby="home-filtros-preco">
                    <h3 id="home-filtros-preco">Preço</h3>
                    <div className="home-filtros-opcoes">
                        <button
                            type="button"
                            className={`home-filtros-chip ${rascunho.preco === 'gratuito' ? 'is-selecionado' : ''}`}
                            aria-pressed={rascunho.preco === 'gratuito'}
                            onClick={() => alternarPreco('gratuito')}
                        >
                            Gratuito
                        </button>
                        <button
                            type="button"
                            className={`home-filtros-chip ${rascunho.preco === 'faixa' ? 'is-selecionado' : ''}`}
                            aria-pressed={rascunho.preco === 'faixa'}
                            onClick={() => alternarPreco('faixa')}
                        >
                            Faixa de preço
                        </button>
                    </div>
                    <div className="home-filtros-faixa">
                        <div className="home-filtros-faixa-trilha" aria-hidden="true">
                            <span style={{ left: `${posicaoMinima}%`, right: `${100 - posicaoMaxima}%` }} />
                        </div>
                        <input
                            type="range"
                            min={precoMinimo}
                            max={precoMaximo}
                            value={rascunho.precoMinimo}
                            aria-label="Preço mínimo"
                            aria-valuetext={formatarPreco(rascunho.precoMinimo)}
                            onChange={(event) => setRascunho((atual) => ({
                                ...atual,
                                preco: 'faixa',
                                precoMinimo: Math.min(Number(event.target.value), atual.precoMaximo)
                            }))}
                        />
                        <input
                            type="range"
                            min={precoMinimo}
                            max={precoMaximo}
                            value={rascunho.precoMaximo}
                            aria-label="Preço máximo"
                            aria-valuetext={formatarPreco(rascunho.precoMaximo)}
                            onChange={(event) => setRascunho((atual) => ({
                                ...atual,
                                preco: 'faixa',
                                precoMaximo: Math.max(Number(event.target.value), atual.precoMinimo)
                            }))}
                        />
                    </div>
                    <div className="home-filtros-faixa-valores">
                        <span>{formatarPreco(rascunho.precoMinimo)}</span>
                        <span>{formatarPreco(rascunho.precoMaximo)}</span>
                    </div>
                </section>

                <section className="home-filtros-secao" aria-labelledby="home-filtros-categorias">
                    <h3 id="home-filtros-categorias">Categorias</h3>
                    <div className="home-filtros-categorias">
                        {categorias.map(([categoria, info]) => {
                            const aberta = abertas.includes(categoria)
                            const opcoes = (info.SubCategorias?.map((item) => item.Titulo) ?? [categoria])
                                .map((item) => item === 'Horror' ? 'Terror' : item)
                            const selecionada = opcoes.some((item) => rascunho.categorias.includes(item))

                            return (
                                <div className="home-filtros-grupo" key={categoria}>
                                    <button
                                        type="button"
                                        className="home-filtros-grupo-titulo"
                                        aria-expanded={aberta}
                                        onClick={() => setAbertas((atual) => aberta ? atual.filter((item) => item !== categoria) : [...atual, categoria])}
                                    >
                                        <span className={`home-filtros-seta ${aberta ? 'is-aberta' : ''}`} aria-hidden="true" />
                                        {categoria === 'Horror' ? 'Terror' : categoria}
                                        {selecionada && <span className="home-filtros-marcador" aria-label="Categoria com filtros selecionados" />}
                                    </button>
                                    {aberta && (
                                        <div className="home-filtros-opcoes">
                                            {opcoes.map((opcao) => (
                                                <button
                                                    type="button"
                                                    key={opcao}
                                                    className={`home-filtros-chip ${rascunho.categorias.includes(opcao) ? 'is-selecionado' : ''}`}
                                                    aria-pressed={rascunho.categorias.includes(opcao)}
                                                    onClick={() => alternarCategoria(opcao)}
                                                >
                                                    {opcao}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                </section>

                <section className="home-filtros-secao" aria-labelledby="home-filtros-ordenar">
                    <h3 id="home-filtros-ordenar">Ordenar por</h3>
                    <div className="home-filtros-opcoes home-filtros-ordenar">
                        <Select
                            ariaLabel="Ordenar por data"
                            value={['recentes', 'antigos'].includes(rascunho.ordenacao) ? rascunho.ordenacao : ''}
                            onChange={(valor) => setRascunho((atual) => ({ ...atual, ordenacao: (valor || 'padrao') as Ordenacao }))}
                            options={[
                                { value: '', label: 'Data' },
                                { value: 'recentes', label: 'Recentes' },
                                { value: 'antigos', label: 'Antigos' }
                            ]}
                        />
                        <Select
                            ariaLabel="Ordenar por preço"
                            value={['menor-preco', 'maior-preco'].includes(rascunho.ordenacao) ? rascunho.ordenacao : ''}
                            onChange={(valor) => setRascunho((atual) => ({ ...atual, ordenacao: (valor || 'padrao') as Ordenacao }))}
                            options={[
                                { value: '', label: 'Preço' },
                                { value: 'menor-preco', label: 'Menor' },
                                { value: 'maior-preco', label: 'Maior' }
                            ]}
                        />
                        <Select
                            ariaLabel="Ordenar por avaliação"
                            value={['melhor-avaliacao', 'menor-avaliacao'].includes(rascunho.ordenacao) ? rascunho.ordenacao : ''}
                            onChange={(valor) => setRascunho((atual) => ({ ...atual, ordenacao: (valor || 'padrao') as Ordenacao }))}
                            options={[
                                { value: '', label: 'Avaliação' },
                                { value: 'melhor-avaliacao', label: 'Maior' },
                                { value: 'menor-avaliacao', label: 'Menor' }
                            ]}
                        />
                    </div>
                </section>

                <div className="home-filtros-acoes">
                    <button type="button" className="home-filtros-cancelar" onClick={onCancelar}>Cancelar</button>
                    <button type="button" className="home-filtros-aplicar" onClick={() => onAplicar(rascunho)}>Aplicar</button>
                    <button type="button" className="home-filtros-limpar" onClick={() => setRascunho(filtrosIniciais)}>Limpar filtros</button>
                </div>
            </aside>
        </>
    )
}

export function Home() {
    const navigate = useNavigate()
    const [usuario] = useState(() => usuarioLogado())
    const [selectedGame, setSelectedGame] = useState<Game | null>(null)
    const [selectedEvento, setSelectedEvento] = useState<EventoApi | null>(null)
    const [avisoEvento, setAvisoEvento] = useState<string | null>(null)
    const [secoes, setSecoes] = useState<Secao[]>([])
    const [carregando, setCarregando] = useState(true)
    const [erro, setErro] = useState<string | null>(null)
    const [tentativa, setTentativa] = useState(0)
    const [busca, setBusca] = useState('')
    const [filtros, setFiltros] = useState<Filtros>(filtrosIniciais)
    const [filtrosAbertos, setFiltrosAbertos] = useState(false)
    const [postarAberto, setPostarAberto] = useState(false)
    const [avisoPublicacao, setAvisoPublicacao] = useState<string | null>(null)
    const [bibliotecaIds, setBibliotecaIds] = useState<Set<string>>(() => new Set())
    const [comprasIds, setComprasIds] = useState<Set<string>>(() => new Set())
    const [acaoPendente, setAcaoPendente] = useState<AcaoPendente | null>(null)
    const [aviso, setAviso] = useState<string | null>(null)

    useEffect(() => {
        const controller = new AbortController()

        setCarregando(true)
        setErro(null)

        const colecao = usuario.id
            ? Promise.all([
                buscarBiblioteca(usuario.id, controller.signal),
                buscarCompras(usuario.id, controller.signal)
            ]).then(([salvos, comprados]) => ({ salvos, comprados }))
            : Promise.resolve({ salvos: [], comprados: [] })

        Promise.all([buscarCarrosseisHome(controller.signal), colecao])
            .then(([carrosseis, { salvos, comprados }]) => {
                setSecoes(carrosseis
                    .map(paraSecao)
                    .filter((secao): secao is Secao => secao !== null))
                setBibliotecaIds(new Set(salvos))
                setComprasIds(new Set(comprados))
            })
            .catch((error: unknown) => {
                if (controller.signal.aborted) return
                setErro(error instanceof Error ? error.message : 'Não foi possível carregar os destaques.')
            })
            .finally(() => {
                if (!controller.signal.aborted) setCarregando(false)
            })

        return () => controller.abort()
    }, [tentativa, usuario.id])

    const closeDetails = useCallback(() => {
        setSelectedGame(null)
        setAviso(null)
    }, [])
    const closeEvento = useCallback(() => {
        setSelectedEvento(null)
        setAvisoEvento(null)
    }, [])
    const abrirJogo = useCallback((game: HomeGame) => {
        setSelectedEvento(null)
        setAvisoEvento(null)
        setSelectedGame(game)
    }, [])
    const abrirEvento = useCallback((evento: EventoApi) => {
        setSelectedGame(null)
        setAviso(null)
        setSelectedEvento(evento)
    }, [])
    const closeFiltros = useCallback(() => setFiltrosAbertos(false), [])
    const closePostarJogo = useCallback(() => setPostarAberto(false), [])
    const recarregar = useCallback(() => setTentativa((valor) => valor + 1), [])

    const abrirPostarJogo = () => {
        if (!usuario.id) {
            navigate('/login')
            return
        }

        setSelectedGame(null)
        setSelectedEvento(null)
        setAvisoEvento(null)
        setFiltrosAbertos(false)
        setAviso(null)
        setPostarAberto(true)
    }

    const adicionarJogoBiblioteca = async (jogoId: string) => {
        if (!usuario.id) {
            setAvisoEvento('Entre na sua conta para adicionar jogos à biblioteca.')
            return
        }
        try {
            await adicionarBiblioteca(usuario.id, jogoId)
            setBibliotecaIds((atual) => new Set(atual).add(jogoId))
            setAvisoEvento('Jogo adicionado à biblioteca.')
        } catch (error) {
            setAvisoEvento(error instanceof Error ? error.message : 'Não foi possível adicionar o jogo.')
        }
    }

    const salvar = async (game: Game) => {
        if (!usuario.id) {
            navigate('/login')
            return
        }
        if (acaoPendente) return

        const removendo = bibliotecaIds.has(game.id)
        setAcaoPendente({ id: game.id, tipo: 'salvar' })
        setAviso(null)

        try {
            if (removendo) {
                await removerBiblioteca(usuario.id, game.id)
                setBibliotecaIds((atual) => {
                    const proximo = new Set(atual)
                    proximo.delete(game.id)
                    return proximo
                })
                setAviso(`${game.title} foi removido da biblioteca.`)
            } else {
                await adicionarBiblioteca(usuario.id, game.id)
                setBibliotecaIds((atual) => new Set(atual).add(game.id))
                setAviso(`${game.title} foi salvo na biblioteca.`)
            }
        } catch (error) {
            setAviso(error instanceof Error ? error.message : 'Não foi possível atualizar a biblioteca.')
        } finally {
            setAcaoPendente(null)
        }
    }

    
    const comprar = async (game: Game) => {
        if (!usuario.id) {
            navigate('/login')
            return
        }
        if (acaoPendente || (game.preco ?? 0) <= 0 || comprasIds.has(game.id)) return

        setAcaoPendente({ id: game.id, tipo: 'comprar' })
        setAviso(null)

        try {
            await adicionarAoCarrinho(usuario.id, game.id)
            setAviso(`${game.title} foi adicionado ao seu carrinho.`)
        } catch (error) {
            setAviso(error instanceof Error ? error.message : 'Não foi possível adicionar o jogo ao carrinho.')
        } finally {
            setAcaoPendente(null)
        }
    }

    const filtrosAtivos = filtros.categorias.length > 0 || filtros.preco !== 'todos' || filtros.ordenacao !== 'padrao'

    const secoesFiltradas = useMemo(() => {
        const termo = normalizarCategoria(busca.trim())
        const categorias = filtros.categorias.map(normalizarFiltroCategoria)

        return secoes.map((secao) => {
            const items = secao.items.filter((item) => {
                const correspondeBusca = !termo || [item.title, item.description, item.developer, ...item.tags]
                    .some((campo) => normalizarCategoria(campo).includes(termo))
                const correspondeCategoria = categorias.length === 0 || item.tags
                    .some((tag) => categorias.includes(normalizarFiltroCategoria(tag)))
                const correspondePreco = filtros.preco === 'todos'
                    || (filtros.preco === 'gratuito' && item.preco === 0)
                    || (filtros.preco === 'faixa' && item.preco >= filtros.precoMinimo && item.preco <= filtros.precoMaximo)
                return correspondeBusca && correspondeCategoria && correspondePreco
            })

            if (filtros.ordenacao === 'recentes' || filtros.ordenacao === 'antigos') {
                items.sort((a, b) => {
                    if (!a.dataPublicacao) return b.dataPublicacao ? 1 : 0
                    if (!b.dataPublicacao) return -1
                    const comparacao = a.dataPublicacao.localeCompare(b.dataPublicacao)
                    return filtros.ordenacao === 'recentes' ? -comparacao : comparacao
                })
            } else if (filtros.ordenacao === 'menor-preco') {
                items.sort((a, b) => a.preco - b.preco)
            } else if (filtros.ordenacao === 'maior-preco') {
                items.sort((a, b) => b.preco - a.preco)
            } else if (filtros.ordenacao === 'melhor-avaliacao') {
                items.sort((a, b) => b.score - a.score)
            } else if (filtros.ordenacao === 'menor-avaliacao') {
                items.sort((a, b) => a.score - b.score)
            }

            return { ...secao, items }
        }).filter((secao) => secao.items.length > 0)
    }, [busca, filtros, secoes])

    return (
        <main className="home">

            <section className="home-catalog" aria-busy={carregando}>

                <div className="home-toolbar">
                    <button type="button" className="home-postar-jogo" onClick={abrirPostarJogo}>
                        <img src="/icon-mais.svg" alt="" />
                        <span>Postar jogo</span>
                    </button>
                    <div className="home-busca">
                        <BarraDePesquisa
                            value={busca}
                            onChange={setBusca}
                            filtroAtivo={filtrosAbertos}
                            onFiltroClick={() => setFiltrosAbertos(true)}
                        />
                    </div>
                </div>

                {avisoPublicacao && (
                    <p className="home-publicacao-aviso" role="status">{avisoPublicacao}</p>
                )}

                {filtrosAtivos && (
                    <button type="button" className="home-limpar-filtros" onClick={() => setFiltros(filtrosIniciais)}>
                        Limpar filtros
                    </button>
                )}

                {carregando && <HomeSkeleton />}

                {!carregando && erro && (
                    <div className="home-state home-state-error" role="alert">
                        <p>{erro}</p>
                        <button type="button" onClick={recarregar}>Tentar novamente</button>
                    </div>
                )}

                {!carregando && !erro && secoes.length === 0 && (
                    <div className="home-state">
                        <p>Nenhum conteúdo publicado ainda. Volte em breve.</p>
                    </div>
                )}

                {!carregando && !erro && secoes.length > 0 && secoesFiltradas.length === 0 && (
                    <div className="home-state" role="status">
                        <p>Nenhum resultado encontrado para a busca e os filtros selecionados.</p>
                    </div>
                )}

                {!carregando && !erro && secoesFiltradas.map((secao) => (
                    <CarouselSection
                        key={secao.id}
                        title={secao.title}
                        subtitle={secao.subtitle}
                        items={secao.items}
                        selectedId={selectedGame?.id ?? null}
                        selectedEventoId={selectedEvento?.id ?? null}
                        onSelect={abrirJogo}
                        onSelectEvento={abrirEvento}
                    />
                ))}

            </section>

            <PainelFiltros
                isOpen={filtrosAbertos}
                filtros={filtros}
                onAplicar={(novosFiltros) => {
                    setFiltros(novosFiltros)
                    setFiltrosAbertos(false)
                }}
                onCancelar={closeFiltros}
            />

            <GameDetails
                game={selectedGame}
                isOpen={selectedGame !== null}
                onClose={closeDetails}
                isSaved={selectedGame ? bibliotecaIds.has(selectedGame.id) : false}
                isPurchased={selectedGame ? comprasIds.has(selectedGame.id) : false}
                actionPending={selectedGame ? acaoPendente?.tipo ?? null : null}
                notice={aviso}
                onSave={salvar}
                onBuy={comprar}
            />

            <EventoDetails
                evento={selectedEvento}
                isOpen={selectedEvento !== null}
                onClose={closeEvento}
                bibliotecaIds={bibliotecaIds}
                comprasIds={comprasIds}
                onAddBiblioteca={adicionarJogoBiblioteca}
                notice={avisoEvento}
            />

            <PostarJogo
                isOpen={postarAberto}
                onClose={closePostarJogo}
                usuarioId={usuario.id}
                desenvolvedor={usuario.username}
                onPublished={(jogo) => {
                    setAvisoPublicacao(`${jogo.titulo} foi publicado e já está no catálogo.`)
                    setTentativa((valor) => valor + 1)
                }}
            />

        </main>
    )
}
