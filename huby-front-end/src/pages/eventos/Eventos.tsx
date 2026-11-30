import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import BarraDePesquisa from '../../components/searchBar/SearchBar'
import { Select } from '../../components/select/Select'
import { CartaoEvento } from '../../components/eventoCard/EventoCard'
import { EventoDetails } from '../../components/eventoDetails/EventoDetails'
import { EventosFiltros, type FiltroTipoEvento, type FiltrosEvento } from '../../components/eventosFiltros/EventosFiltros'
import {
    buscarEventos,
    criarEvento,
    type NovoEventoApi,
    type EventoApi
} from '../../services/eventos'
import { adicionarBiblioteca, buscarBiblioteca, buscarCompras } from '../../services/usuarios'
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
                src={atual.imagem || '/imagem-polvojam.jpg'}
                alt=""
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
    const navigate = useNavigate()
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
    const [criacaoAberta, setCriacaoAberta] = useState(false)
    const [criandoEvento, setCriandoEvento] = useState(false)
    const [erroCriacao, setErroCriacao] = useState<string | null>(null)
    const [novoEvento, setNovoEvento] = useState({
        tipo: 'GAME_JAM' as 'EVENTO' | 'GAME_JAM',
        titulo: '',
        descricao: '',
        imagem: '',
        organizador: '',
        tema: '',
        local: '',
        dataInicio: '',
        dataFim: '',
        inscricoesAte: '',
        tamanhoEquipe: 4,
        modeloEquipe: 'COMUM' as 'COMUM' | 'SURPRESA' | 'INDIVIDUAL',
        tags: '',
        regras: '',
        premioDescricao: '',
        premioValor: ''
    })
    const [bibliotecaIds, setBibliotecaIds] = useState<Set<string>>(() => new Set())
    const [comprasIds, setComprasIds] = useState<Set<string>>(() => new Set())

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

    const enviarCriacao = async (event: FormEvent) => {
        event.preventDefault()

        let criadorId = ''
        try {
            const dados = JSON.parse(localStorage.getItem('huby_user') || '{}') as { id?: string }
            criadorId = dados.id || ''
        } catch {
            criadorId = ''
        }
        if (!criadorId) {
            setErroCriacao('Entre na sua conta antes de criar um evento.')
            return
        }
        if (!novoEvento.titulo.trim() || !novoEvento.dataInicio || !novoEvento.dataFim) {
            setErroCriacao('Informe título, data de início e data de término.')
            return
        }
        if (novoEvento.dataFim < novoEvento.dataInicio) {
            setErroCriacao('A data de término não pode ser anterior ao início.')
            return
        }

        const premios = novoEvento.premioDescricao.trim() || novoEvento.premioValor.trim()
            ? [{
                posicao: 1,
                descricao: novoEvento.premioDescricao.trim(),
                valor: novoEvento.premioValor.trim()
            }]
            : []
        const payload: NovoEventoApi = {
            criadorId,
            tipo: novoEvento.tipo,
            titulo: novoEvento.titulo.trim(),
            descricao: novoEvento.descricao.trim(),
            imagem: novoEvento.imagem.trim() || undefined,
            organizador: novoEvento.organizador.trim(),
            tema: novoEvento.tema.trim(),
            local: novoEvento.local.trim(),
            dataInicio: novoEvento.dataInicio,
            dataFim: novoEvento.dataFim,
            inscricoesAte: novoEvento.inscricoesAte || undefined,
            tamanhoEquipe: novoEvento.tamanhoEquipe,
            modeloEquipe: novoEvento.modeloEquipe,
            tags: novoEvento.tags.split(',').map((item) => item.trim()).filter(Boolean),
            regras: novoEvento.regras.split('\n').map((item) => item.trim()).filter(Boolean),
            premios,
            cronograma: []
        }

        setCriandoEvento(true)
        setErroCriacao(null)
        try {
            const criado = await criarEvento(payload)
            setCriacaoAberta(false)
            setTentativa((valor) => valor + 1)
            setSelecionado(criado)
            setAviso('Evento criado com sucesso.')
        } catch (error) {
            setErroCriacao(error instanceof Error ? error.message : 'Não foi possível criar o evento.')
        } finally {
            setCriandoEvento(false)
        }
    }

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
                            type="button"
                            className="eventos-criar"
                            onClick={() => navigate('/eventos/criar')}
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

                    {criacaoAberta && (
                        <div className="evento-criacao-fundo" role="presentation" onMouseDown={(event) => {
                            if (event.target === event.currentTarget) setCriacaoAberta(false)
                        }}>
                            <form className="evento-criacao" onSubmit={enviarCriacao}>
                                <div className="evento-criacao-midia">
                                    {novoEvento.imagem
                                        ? <img src={novoEvento.imagem} alt="" />
                                        : <span aria-hidden="true">+</span>}
                                </div>
                                <input
                                    className="evento-criacao-capa"
                                    type="url"
                                    value={novoEvento.imagem}
                                    onChange={(event) => setNovoEvento((atual) => ({ ...atual, imagem: event.target.value }))}
                                    placeholder="Coloque o link da capa aqui"
                                />

                                <input
                                    className="evento-criacao-titulo"
                                    value={novoEvento.titulo}
                                    onChange={(event) => setNovoEvento((atual) => ({ ...atual, titulo: event.target.value }))}
                                    placeholder="Coloque o nome aqui"
                                />

                                <div className="evento-criacao-campo">
                                    <label>Organizador</label>
                                    <input
                                        value={novoEvento.organizador}
                                        onChange={(event) => setNovoEvento((atual) => ({ ...atual, organizador: event.target.value }))}
                                        placeholder="@organizador"
                                    />
                                </div>

                                <div className="evento-criacao-campo">
                                    <label>Descrição</label>
                                    <textarea
                                        value={novoEvento.descricao}
                                        onChange={(event) => setNovoEvento((atual) => ({ ...atual, descricao: event.target.value }))}
                                        placeholder="Conte como será o evento"
                                    />
                                </div>

                                <div className="evento-criacao-grid">
                                    <div className="evento-criacao-campo">
                                        <label>Tipo</label>
                                        <Select
                                            ariaLabel="Tipo"
                                            value={novoEvento.tipo}
                                            onChange={(valor) => setNovoEvento((atual) => ({ ...atual, tipo: valor as 'EVENTO' | 'GAME_JAM' }))}
                                            options={[
                                                { value: 'GAME_JAM', label: 'Game Jam' },
                                                { value: 'EVENTO', label: 'Evento' }
                                            ]}
                                        />
                                    </div>
                                    <div className="evento-criacao-campo">
                                        <label>Tamanho da equipe</label>
                                        <input
                                            type="number"
                                            min="1"
                                            max="12"
                                            value={novoEvento.tamanhoEquipe}
                                            onChange={(event) => setNovoEvento((atual) => ({ ...atual, tamanhoEquipe: Number(event.target.value) }))}
                                        />
                                    </div>
                                </div>

                                <div className="evento-criacao-grid">
                                    <div className="evento-criacao-campo">
                                        <label>Inscrições até</label>
                                        <input
                                            type="date"
                                            value={novoEvento.inscricoesAte}
                                            onChange={(event) => setNovoEvento((atual) => ({ ...atual, inscricoesAte: event.target.value }))}
                                        />
                                    </div>
                                    <div className="evento-criacao-campo">
                                        <label>Data de início</label>
                                        <input
                                            type="date"
                                            value={novoEvento.dataInicio}
                                            onChange={(event) => setNovoEvento((atual) => ({ ...atual, dataInicio: event.target.value }))}
                                        />
                                    </div>
                                    <div className="evento-criacao-campo">
                                        <label>Data de término</label>
                                        <input
                                            type="date"
                                            value={novoEvento.dataFim}
                                            onChange={(event) => setNovoEvento((atual) => ({ ...atual, dataFim: event.target.value }))}
                                        />
                                    </div>
                                </div>

                                <div className="evento-criacao-campo">
                                    <label>Premiação</label>
                                    <div className="evento-criacao-grid">
                                        <input
                                            value={novoEvento.premioDescricao}
                                            onChange={(event) => setNovoEvento((atual) => ({ ...atual, premioDescricao: event.target.value }))}
                                            placeholder="Descrição da premiação"
                                        />
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={novoEvento.premioValor}
                                            onChange={(event) => setNovoEvento((atual) => ({ ...atual, premioValor: event.target.value }))}
                                            placeholder="Valor em reais"
                                        />
                                    </div>
                                </div>

                                <div className="evento-criacao-campo">
                                    <label>Regras</label>
                                    <textarea
                                        value={novoEvento.regras}
                                        onChange={(event) => setNovoEvento((atual) => ({ ...atual, regras: event.target.value }))}
                                        placeholder="Uma regra por linha"
                                    />
                                </div>

                                <div className="evento-criacao-grid">
                                    <div className="evento-criacao-campo">
                                        <label>Tags</label>
                                        <input
                                            value={novoEvento.tags}
                                            onChange={(event) => setNovoEvento((atual) => ({ ...atual, tags: event.target.value }))}
                                            placeholder="RPG, Indie"
                                        />
                                    </div>
                                    <div className="evento-criacao-campo">
                                        <label>Modo de participação</label>
                                        <Select
                                            ariaLabel="Modo de participação"
                                            value={novoEvento.modeloEquipe}
                                            onChange={(valor) => setNovoEvento((atual) => ({ ...atual, modeloEquipe: valor as 'COMUM' | 'SURPRESA' | 'INDIVIDUAL' }))}
                                            options={[
                                                { value: 'COMUM', label: 'Equipe comum' },
                                                { value: 'SURPRESA', label: 'Equipe surpresa' },
                                                { value: 'INDIVIDUAL', label: 'Individual' }
                                            ]}
                                        />
                                    </div>
                                </div>

                                {erroCriacao && <p className="evento-criacao-erro" role="alert">{erroCriacao}</p>}
                                <div className="evento-criacao-acoes">
                                    <button type="button" onClick={() => setCriacaoAberta(false)}>Cancelar</button>
                                    <button type="submit" disabled={criandoEvento}>
                                        {criandoEvento ? 'Criando...' : 'Enviar'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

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
                notice={aviso}
            />
        </main>
    )
}
