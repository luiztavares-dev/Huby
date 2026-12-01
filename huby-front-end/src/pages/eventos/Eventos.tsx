import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import BarraDePesquisa from '../../components/searchBar/SearchBar'
import { CartaoEvento } from '../../components/eventoCard/EventoCard'
import { EventoDetails } from '../../components/eventoDetails/EventoDetails'
import { EventosFiltros, type FiltroTipoEvento, type FiltrosEvento } from '../../components/eventosFiltros/EventosFiltros'
import { buscarEventos, type EventoApi } from '../../services/eventos'
import { adicionarBiblioteca, buscarBiblioteca, buscarCompras } from '../../services/usuarios'
import { CriarEvento } from './CriarEvento'
import { aoFalharImagem, imagemSegura } from '../../utils/imagem'
import './Eventos.css'

type FiltroTipo = FiltroTipoEvento

const normalizarTexto = (valor: string) =>
    valor
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()

function TrilhaEventos({ titulo, eventos, onAbrir }: {
    titulo: string
    eventos: EventoApi[]
    onAbrir: (evento: EventoApi) => void
}) {
    const trilhaRef = useRef<HTMLDivElement | null>(null)
    const [podeEsquerda, setPodeEsquerda] = useState(false)
    const [podeDireita, setPodeDireita] = useState(false)

    const atualizarSetas = useCallback(() => {
        const trilha = trilhaRef.current
        if (!trilha) return

        const maximo = trilha.scrollWidth - trilha.clientWidth
        setPodeEsquerda(trilha.scrollLeft > 10)
        setPodeDireita(trilha.scrollLeft < maximo - 10)
    }, [])

    useEffect(() => {
        atualizarSetas()

        const trilha = trilhaRef.current
        if (!trilha) return

        const aoRolar = () => atualizarSetas()
        trilha.addEventListener('scroll', aoRolar)

        const observador = new ResizeObserver(atualizarSetas)
        observador.observe(trilha)

        return () => {
            trilha.removeEventListener('scroll', aoRolar)
            observador.disconnect()
        }
    }, [eventos, atualizarSetas])

    const rolar = (direcao: number) => {
        if (!trilhaRef.current) return

        const largura = trilhaRef.current.querySelector('.evento-card')?.clientWidth ?? 350
        trilhaRef.current.scrollBy({
            left: direcao * (largura + 20),
            behavior: 'smooth'
        })
    }

    return (
        <div className="eventos-carrossel-wrap">
            <button
                type="button"
                className={`eventos-seta eventos-seta-esquerda ${podeEsquerda ? 'is-visible' : ''}`}
                aria-label={`Voltar em ${titulo}`}
                onClick={() => rolar(-1)}
                disabled={!podeEsquerda}
            >
                ‹
            </button>

            <div className="eventos-trilha" ref={trilhaRef}>
                {eventos.map((evento) => (
                    <CartaoEvento key={evento.id} evento={evento} onAbrir={onAbrir} />
                ))}
            </div>

            <button
                type="button"
                className={`eventos-seta eventos-seta-direita ${podeDireita ? 'is-visible' : ''}`}
                aria-label={`Avançar em ${titulo}`}
                onClick={() => rolar(1)}
                disabled={!podeDireita}
            >
                ›
            </button>
        </div>
    )
}

function HeroEventos({ itens, indice, onIndice }: {
    itens: EventoApi[]
    indice: number
    onIndice: (indice: number) => void
}) {
    if (itens.length === 0) return null

    const atual = itens[indice % itens.length]

    return (
        <section className="eventos-hero" aria-roledescription="carrossel">
            <img
                key={atual.id}
                className="eventos-hero-imagem"
                src={imagemSegura(atual.imagem)}
                alt=""
                onError={aoFalharImagem}
            />

            <div className="eventos-hero-sombra" aria-hidden="true" />

            <div className="eventos-hero-dots">
                {itens.map((item, posicao) => (
                    <button
                        key={item.id}
                        type="button"
                        className={posicao === indice ? 'is-active' : ''}
                        onClick={() => onIndice(posicao)}
                        aria-label={`Ir para ${item.titulo}`}
                        aria-current={posicao === indice}
                    />
                ))}
            </div>
        </section>
    )
}

function EsqueletoEventos() {
    return (
        <div className="eventos-esqueleto" aria-hidden="true">
            <div className="eventos-esqueleto-hero" />
            <div className="eventos-esqueleto-trilha">
                {[0, 1, 2, 3, 4, 5, 6].map((item) => (
                    <div className="eventos-esqueleto-card" key={item} />
                ))}
            </div>
        </div>
    )
}

export function Eventos() {
    const [dados, setDados] = useState<{ destaques: EventoApi[]; inscricoes: EventoApi[]; jams: EventoApi[] } | null>(null)
    const [carregando, setCarregando] = useState(true)
    const [erro, setErro] = useState<string | null>(null)
    const [tentativa, setTentativa] = useState(0)

    const [busca, setBusca] = useState('')
    const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>('TODOS')
    const [tagFiltro, setTagFiltro] = useState<string | null>(null)
    const [filtrosAbertos, setFiltrosAbertos] = useState(false)
    const [aviso, setAviso] = useState<string | null>(null)

    const [heroIndice, setHeroIndice] = useState(0)

    const [selecionado, setSelecionado] = useState<EventoApi | null>(null)
    const [criacaoAberta, setCriacaoAberta] = useState<boolean | null>(null)
    const [eventoParaEditar, setEventoParaEditar] = useState<EventoApi | null>(null)
    const criarEventoRef = useRef<HTMLButtonElement | null>(null)
    const fecharCriacaoRef = useRef<HTMLButtonElement | null>(null)
    const [bibliotecaIds, setBibliotecaIds] = useState<Set<string>>(() => new Set())
    const [comprasIds, setComprasIds] = useState<Set<string>>(() => new Set())

    const isAdmin = useMemo(() => {
        try {
            const user = JSON.parse(localStorage.getItem('huby_user') || '{}') as { login?: string; email?: string }
            const email = (user.login || user.email || '').trim().toLowerCase()
            return email === 'huby.oficial@gmail.com'
        } catch {
            return false
        }
    }, [])

    useEffect(() => {
        const controller = new AbortController()

        setCarregando(true)
        setErro(null)

        buscarEventos(controller.signal)
            .then((resposta) => {
                setDados({
                    destaques: resposta.destaques ?? [],
                    inscricoes: resposta.inscricoesTerminando ?? [],
                    jams: resposta.gameJams ?? []
                })
                setHeroIndice(0)
            })
            .catch((error: unknown) => {
                if (controller.signal.aborted) return
                setErro(error instanceof Error ? error.message : 'Não foi possível carregar os eventos.')
            })
            .finally(() => {
                if (!controller.signal.aborted) setCarregando(false)
            })

        return () => controller.abort()
    }, [tentativa])

    useEffect(() => {
        if (!aviso) return

        const timer = window.setTimeout(() => setAviso(null), 4500)
        return () => window.clearTimeout(timer)
    }, [aviso])

    useEffect(() => {
        if (criacaoAberta === true) {
            fecharCriacaoRef.current?.focus()

            const aoTeclar = (event: KeyboardEvent) => {
                if (event.key === 'Escape') {
                    setCriacaoAberta(false)
                    setEventoParaEditar(null)
                }
            }

            window.addEventListener('keydown', aoTeclar)
            return () => window.removeEventListener('keydown', aoTeclar)
        }

        if (criacaoAberta === false) {
            const timer = window.setTimeout(() => {
                setCriacaoAberta(null)
                setEventoParaEditar(null)
                criarEventoRef.current?.focus()
            }, 450)
            return () => window.clearTimeout(timer)
        }
    }, [criacaoAberta])

    useEffect(() => {
        const controller = new AbortController()
        let usuarioId = ''
        try {
            usuarioId = (JSON.parse(localStorage.getItem('huby_user') || '{}') as { id?: string }).id || ''
        } catch {
            usuarioId = ''
        }
        if (!usuarioId) return
        Promise.all([
            buscarBiblioteca(usuarioId, controller.signal),
            buscarCompras(usuarioId, controller.signal)
        ])
            .then(([ids, compras]) => {
                setBibliotecaIds(new Set(ids))
                setComprasIds(new Set(compras))
            })
            .catch(() => undefined)
        return () => controller.abort()
    }, [])

    const destaques = dados?.destaques ?? []
    const inscricoes = dados?.inscricoes ?? []
    const jams = dados?.jams ?? []

    const tagsDisponiveis = useMemo(() => {
        const todas = [...destaques, ...inscricoes, ...jams].flatMap((evento) => evento.tags ?? [])
        return Array.from(new Set(todas)).sort((a, b) => a.localeCompare(b)).slice(0, 14)
    }, [destaques, inscricoes, jams])

    const filtrosEvento = useMemo<FiltrosEvento>(
        () => ({ tipo: filtroTipo, tag: tagFiltro }),
        [filtroTipo, tagFiltro]
    )

    const filtrar = useCallback((lista: EventoApi[]) => {
        const termo = normalizarTexto(busca.trim())

        return lista.filter((evento) => {
            if (filtroTipo !== 'TODOS' && evento.tipo !== filtroTipo) return false
            if (tagFiltro && !(evento.tags ?? []).includes(tagFiltro)) return false
            if (!termo) return true

            const alvo = normalizarTexto([evento.titulo, evento.desenvolvedor, ...(evento.tags ?? [])].join(' '))
            return alvo.includes(termo)
        })
    }, [busca, filtroTipo, tagFiltro])

    const destaquesFiltrados = filtrar(destaques)
    const inscricoesFiltradas = filtrar(inscricoes)
    const jamsFiltradas = filtrar(jams)

    const semResultados = !carregando && !erro && dados !== null
        && inscricoesFiltradas.length === 0
        && jamsFiltradas.length === 0

    const heroItens = destaquesFiltrados.length > 0 ? destaquesFiltrados : destaques

    useEffect(() => {
        if (heroItens.length < 2 || selecionado) return

        const timer = window.setInterval(() => {
            setHeroIndice((indice) => (indice + 1) % heroItens.length)
        }, 8000)

        return () => window.clearInterval(timer)
    }, [heroItens.length, selecionado])

    useEffect(() => {
        if (heroIndice < heroItens.length) return
        setHeroIndice(0)
    }, [heroItens.length, heroIndice])

    const abrirEvento = useCallback((evento: EventoApi) => {
        setSelecionado(evento)
    }, [])

    const fecharEvento = useCallback(() => setSelecionado(null), [])

    const limparFiltros = () => {
        setFiltroTipo('TODOS')
        setTagFiltro(null)
        setBusca('')
    }

    const aplicarFiltros = useCallback((novos: FiltrosEvento) => {
        setFiltroTipo(novos.tipo)
        setTagFiltro(novos.tag)
        setFiltrosAbertos(false)
    }, [])

    const adicionarJogoBiblioteca = async (jogoId: string) => {
        let usuarioId = ''
        try {
            usuarioId = (JSON.parse(localStorage.getItem('huby_user') || '{}') as { id?: string }).id || ''
        } catch {
            usuarioId = ''
        }
        if (!usuarioId) {
            setAviso('Entre na sua conta para adicionar jogos à biblioteca.')
            return
        }
        try {
            await adicionarBiblioteca(usuarioId, jogoId)
            setBibliotecaIds((anterior) => new Set([...anterior, jogoId]))
            setAviso('Jogo adicionado à biblioteca.')
        } catch (error) {
            setAviso(error instanceof Error ? error.message : 'Não foi possível adicionar o jogo.')
        }
    }

    const fecharCriacao = useCallback(() => {
        setCriacaoAberta(false)
        setEventoParaEditar(null)
        criarEventoRef.current?.focus()
    }, [])

    const abrirEdicaoEvento = useCallback((evento: EventoApi) => {
        setSelecionado(null)
        setEventoParaEditar(evento)
        setCriacaoAberta(true)
    }, [])

    const aoCriarEvento = useCallback((evento: EventoApi) => {
        const estavaEditando = Boolean(eventoParaEditar)
        setCriacaoAberta(false)
        setEventoParaEditar(null)
        criarEventoRef.current?.focus()
        setTentativa((valor) => valor + 1)
        setSelecionado(evento)
        setAviso(estavaEditando ? 'Evento atualizado com sucesso.' : 'Evento criado com sucesso.')
    }, [eventoParaEditar])

    return (
        <main className={`eventos ${selecionado ? 'has-details' : ''}`}>

            {carregando && <EsqueletoEventos />}

            {!carregando && erro && (
                <div className="eventos-estado eventos-estado-erro" role="alert">
                    <p>{erro}</p>
                    <button type="button" onClick={() => setTentativa((valor) => valor + 1)}>Tentar novamente</button>
                </div>
            )}

            {!carregando && !erro && (
                <>
                    <HeroEventos
                        itens={heroItens}
                        indice={heroItens.length ? heroIndice % heroItens.length : 0}
                        onIndice={setHeroIndice}
                    />

                    <div className="eventos-toolbar">
                        <button
                            ref={criarEventoRef}
                            type="button"
                            className="eventos-criar"
                            onClick={() => {
                                setEventoParaEditar(null)
                                setCriacaoAberta(true)
                            }}
                        >
                            <img src="/icon-mais.svg" alt="" />
                            <span>Criar evento</span>
                        </button>

                        <div className="eventos-busca">
                            <BarraDePesquisa
                                value={busca}
                                onChange={setBusca}
                                placeholder="Ex: RPG"
                                filtroAtivo={filtrosAbertos}
                                onFiltroClick={() => setFiltrosAbertos((aberto) => !aberto)}
                            />
                        </div>
                    </div>

                    {aviso && <p className="eventos-aviso" role="status">{aviso}</p>}

                    {semResultados && (
                        <div className="eventos-estado">
                            <p>Nenhum evento encontrado com esses filtros.</p>
                            <button type="button" onClick={limparFiltros}>Limpar filtros</button>
                        </div>
                    )}

                    {!semResultados && inscricoesFiltradas.length > 0 && (
                        <section className="eventos-secao">
                            <h2 className="eventos-secao-titulo">Inscrições terminando</h2>

                            <TrilhaEventos
                                titulo="Inscrições terminando"
                                eventos={inscricoesFiltradas}
                                onAbrir={abrirEvento}
                            />
                        </section>
                    )}

                    {!semResultados && jamsFiltradas.length > 0 && (
                        <section className="eventos-secao">
                            <h2 className="eventos-secao-titulo">Game jam</h2>

                            <TrilhaEventos
                                titulo="Game jam"
                                eventos={jamsFiltradas}
                                onAbrir={abrirEvento}
                            />
                        </section>
                    )}
                </>
            )}

            {criacaoAberta !== null && (
                <>
                    <div
                        className={`eventos-criar-overlay ${criacaoAberta ? 'is-open' : ''}`}
                        onClick={fecharCriacao}
                        aria-hidden="true"
                    />
                    <aside
                        className={`eventos-criar-gaveta ${criacaoAberta ? 'is-open' : 'is-closing'}`}
                        role="dialog"
                        aria-modal="true"
                        aria-label={eventoParaEditar ? 'Editar evento' : 'Criar game jam'}
                        aria-hidden={!criacaoAberta}
                    >
                        <button
                            ref={fecharCriacaoRef}
                            type="button"
                            className="eventos-criar-voltar"
                            onClick={fecharCriacao}
                            aria-label="Fechar painel de evento"
                            tabIndex={criacaoAberta ? 0 : -1}
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M15 18l-6-6 6-6" />
                            </svg>
                        </button>
                        <div className="eventos-criar-conteudo">
                            <CriarEvento
                                key={eventoParaEditar?.id ?? 'novo'}
                                emPainel
                                eventoParaEditar={eventoParaEditar}
                                aoFechar={fecharCriacao}
                                aoCriar={aoCriarEvento}
                            />
                        </div>
                    </aside>
                </>
            )}

            <EventosFiltros
                isOpen={filtrosAbertos}
                filtros={filtrosEvento}
                tags={tagsDisponiveis}
                onAplicar={aplicarFiltros}
                onCancelar={() => setFiltrosAbertos(false)}
            />

            <EventoDetails
                evento={selecionado}
                isOpen={selecionado !== null}
                onClose={fecharEvento}
                bibliotecaIds={bibliotecaIds}
                comprasIds={comprasIds}
                onAddBiblioteca={adicionarJogoBiblioteca}
                onEditar={isAdmin ? abrirEdicaoEvento : undefined}
                notice={aviso}
            />
        </main>
    )
}