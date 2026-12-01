import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'

import { EquipesInscritas } from '../../pages/eventos/EquipesInscritas'
import { InscricaoEvento } from '../../pages/eventos/Inscricao'
import { ProcurandoEquipe } from '../../pages/eventos/ProcurandoEquipe'
import { buscarJogosDaJam, type EventoApi, type PremioApi } from '../../services/eventos'
import type { ConteudoApi } from '../../services/home'
import {
    buscarComentarios as buscarComentariosApi,
    criarComentario as criarComentarioApi,
    curtirComentario as curtirComentarioApi,
    editarComentario as editarComentarioApi,
    excluirComentario as excluirComentarioApi
} from '../../services/interacoes'
import { obterUsuarioLocal, usuarioLogado } from '../../services/sessao'
import type { ComentarioApi } from '../../types/conteudo'
import { formatarDataHoraEvento, formatarMoeda, inscricoesAbertas, temaRevelado } from '../../utils/fasesEvento'
import { aoFalharAvatar, aoFalharImagem, avatarSeguro, imagemSegura } from '../../utils/imagem'
import { categoriaDoEvento } from '../eventoCard/EventoCard'
import './EventoDetails.css'

type AbaDetalhe = 'comentarios' | 'jogos'
type OrdemComentarios = 'recentes' | 'populares'
type PainelEvento = 'inscricao' | 'equipes' | 'procurando' | null

const normalizarTexto = (valor: string) =>
    valor
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()

const handleDe = (nome?: string | null) => {
    if (!nome) return '@huby'

    return `@${normalizarTexto(nome).replace(/[^a-z0-9]+/g, '')}`
}

const dataCompleta = (iso?: string | null) => {
    if (!iso) return ''

    const data = new Date(iso.includes('T') ? iso : `${iso}T00:00:00`)
    if (Number.isNaN(data.getTime())) return ''

    return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

const dataHoraEventoMs = (valor?: string, fimDoDia = false) => {
    if (!valor) return Number.NaN
    const somenteData = /^\d{4}-\d{2}-\d{2}$/.test(valor)
    const data = somenteData
        ? new Date(`${valor}T${fimDoDia ? '23:59:59' : '00:00:00'}`)
        : new Date(valor)
    return data.getTime()
}

const partesPeriodoEvento = (periodo: string) => {
    const partes = periodo.split(/\s[-–]\s/)
    if (partes.length >= 2) return [partes[0], partes[1]]
    return [periodo, '']
}

/** Usa a data formatada quando o valor é uma data válida; senão mantém o texto original. */
const dataOuTexto = (valor?: string | null) => {
    if (!valor) return ''
    return formatarDataHoraEvento(valor) || valor
}

/**
 * Alguns eventos antigos foram criados sem cronograma. Nesses casos montamos as
 * etapas a partir das datas do próprio evento para não exibir a seção vazia.
 */
function montarCronograma(evento: EventoApi) {
    const etapas = [...(evento.cronograma ?? [])]
    if (etapas.length > 0) return etapas

    const adicionar = (titulo: string, inicio?: string | null, fim?: string | null) => {
        if (!inicio && !fim) return
        const a = inicio ?? fim
        const b = fim ?? inicio
        etapas.push({ titulo, periodo: a === b ? a! : `${a} - ${b}` })
    }

    adicionar('Período de inscrição', evento.inscricoesInicio, evento.inscricoesFim ?? evento.inscricoesAte)
    adicionar(
        'Período de desenvolvimento',
        evento.desenvolvimentoInicio ?? evento.dataInicio,
        evento.desenvolvimentoFim ?? evento.dataFim
    )
    adicionar('Período de análise', evento.analiseInicio, evento.analiseFim)
    adicionar('Data do resultado', evento.dataPremiacao)

    return etapas
}

const formatarRestante = (restanteMs: number) => {
    const restante = Math.max(0, Math.floor(restanteMs / 1000))
    const dias = Math.floor(restante / 86400)
    const horas = Math.floor((restante % 86400) / 3600)
    const minutos = Math.floor((restante % 3600) / 60)
    const segundos = restante % 60
    if (dias > 0) return `${dias}d ${horas}h ${String(minutos).padStart(2, '0')}m ${String(segundos).padStart(2, '0')}s`
    return `${horas}h ${String(minutos).padStart(2, '0')}m ${String(segundos).padStart(2, '0')}s`
}

const statusPeriodoEvento = (inicio?: string, fim?: string, agora = Date.now()) => {
    if (!inicio || !fim) return '-'
    const inicioMs = dataHoraEventoMs(inicio)
    const fimMs = dataHoraEventoMs(fim, true)
    if (!Number.isFinite(inicioMs) || !Number.isFinite(fimMs)) return '-'
    if (agora < inicioMs) return '-'
    if (agora > fimMs) return 'Encerrado'

    return formatarRestante(fimMs - agora)
}

const statusMomentoEvento = (valor?: string, agora = Date.now()) => {
    if (!valor) return '-'
    const momento = dataHoraEventoMs(valor, true)
    if (!Number.isFinite(momento)) return '-'
    if (agora > momento) return 'Encerrado'

    return formatarRestante(momento - agora)
}

const clonarComentarios = (lista?: ComentarioApi[] | null): ComentarioApi[] =>
    (lista ?? []).map((comentario) => ({
        ...comentario,
        avatar: comentario.avatar || '/icon-perfil.png',
        curtidas: comentario.curtidas ?? 0,
        respostas: clonarComentarios(comentario.respostas)
    }))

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

const agruparPremiosEvento = (premios?: PremioApi[] | null) => {
    const resultado = new Map<number, { dinheiro: string; premio: string }>()
    for (const premio of premios ?? []) {
        const atual = resultado.get(premio.posicao) ?? { dinheiro: '', premio: '' }
        if (premio.valor) atual.dinheiro = premio.valor
        if (premio.descricao) atual.premio = premio.descricao
        resultado.set(premio.posicao, atual)
    }
    return Array.from(resultado.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([posicao, valores]) => ({ posicao, ...valores }))
}

/** Texto de prêmio que desliza para a esquerda e volta quando não cabe na caixa. */
function TextoPremio({ texto }: { texto: string }) {
    const caixaRef = useRef<HTMLSpanElement | null>(null)
    const [distancia, setDistancia] = useState(0)

    useEffect(() => {
        const caixa = caixaRef.current
        if (!caixa) return

        const medir = () => {
            const excedente = caixa.scrollWidth - caixa.clientWidth
            setDistancia(excedente > 1 ? excedente : 0)
        }

        medir()

        const observer = new ResizeObserver(medir)
        observer.observe(caixa)
        return () => observer.disconnect()
    }, [texto])

    return (
        <span
            ref={caixaRef}
            className={`evento-premio-info ${distancia > 0 ? 'is-rolavel' : ''}`}
            title={texto}
        >
            <span
                className="evento-premio-texto"
                style={{
                    '--scroll-distance': `${distancia}px`,
                    '--scroll-duration': `${Math.max(6, Math.round(distancia / 45))}s`
                } as CSSProperties}
            >
                {texto}
            </span>
        </span>
    )
}

function IconeAvancar() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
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

function IconeLixeira() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.9 12.2a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5L17.5 7" />
            <path d="M10.5 11v6M13.5 11v6" />
        </svg>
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
        <div className={`evento-comentario ${nivel > 0 ? 'is-resposta' : ''}`}>
            <img
                className="evento-comentario-avatar"
                src={imagemSegura(comentario.avatar)}
                alt=""
                onError={aoFalharImagem}
            />

            <div className="evento-comentario-corpo">
                <div className="evento-comentario-topo">
                    <strong>{comentario.autor}</strong>
                    {comentario.editado && <span className="evento-comentario-editado">editado</span>}
                </div>
                {comentario.criadoEm && (
                    <span className="evento-comentario-data">{dataCompleta(comentario.criadoEm)}</span>
                )}

                {editando ? (
                    <form
                        className="evento-resposta-form"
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
                    <p className="evento-comentario-texto">{comentario.texto}</p>
                )}

                <div className="evento-comentario-acoes">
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
                        className="evento-resposta-form"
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
                    <div className="evento-comentario-respostas">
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

interface EventoDetailsProps {
    evento: EventoApi | null
    isOpen: boolean
    onClose: () => void
    bibliotecaIds: Set<string>
    comprasIds: Set<string>
    onAddBiblioteca: (jogoId: string) => void | Promise<void>
    onEditar?: (evento: EventoApi) => void
    notice?: string | null
}

export function EventoDetails({
    evento,
    isOpen,
    onClose,
    bibliotecaIds,
    comprasIds,
    onAddBiblioteca,
    onEditar,
    notice
}: EventoDetailsProps) {
    const [ultimoEvento, setUltimoEvento] = useState<EventoApi | null>(null)
    const [painelAcao, setPainelAcao] = useState<PainelEvento>(null)
    const [abaDetalhe, setAbaDetalhe] = useState<AbaDetalhe>('comentarios')
    const [ordemComentarios, setOrdemComentarios] = useState<OrdemComentarios>('recentes')
    const [comentarios, setComentarios] = useState<ComentarioApi[]>([])
    const [respostaAberta, setRespostaAberta] = useState<string | null>(null)
    const [respostas, setRespostas] = useState<Record<string, string>>({})
    const [novoComentario, setNovoComentario] = useState('')
    const [editorAberto, setEditorAberto] = useState(false)
    const [editandoComentario, setEditandoComentario] = useState<string | null>(null)
    const [textoEdicao, setTextoEdicao] = useState('')
    const [erroComentario, setErroComentario] = useState<string | null>(null)
    const [agora, setAgora] = useState(() => Date.now())

    const [usuario] = useState(() => {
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
            avatar: (local?.avatarUrl ?? '').trim() || '/icon-perfil.png'
        }
    })

    const [jogos, setJogos] = useState<Record<string, ConteudoApi[]>>({})
    const [jogosErro, setJogosErro] = useState<string | null>(null)
    const [carregandoJogos, setCarregandoJogos] = useState(false)

    const fecharRef = useRef<HTMLButtonElement | null>(null)
    const painelRef = useRef<HTMLElement | null>(null)
    const comentariosRef = useRef<HTMLDivElement | null>(null)
    const editorRef = useRef<HTMLInputElement | null>(null)
    const eventoIdRef = useRef<string | null>(null)

    useEffect(() => {
        if (!evento) return

        const mesmoEvento = eventoIdRef.current === evento.id
        eventoIdRef.current = evento.id

        setUltimoEvento(evento)
        setPainelAcao(null)
        setAbaDetalhe('comentarios')
        setOrdemComentarios('recentes')
        if (!mesmoEvento) {
            setComentarios(clonarComentarios(evento.comentarios))
        }
        setNovoComentario('')
        setEditorAberto(false)
        setRespostaAberta(null)
        setRespostas({})
        setEditandoComentario(null)
        setTextoEdicao('')
        setErroComentario(null)
        setJogosErro(null)
    }, [evento])

    useEffect(() => {
        if (isOpen) return
        setPainelAcao(null)
    }, [isOpen])

    useEffect(() => {
        if (!isOpen) return

        setAgora(Date.now())
        const timer = window.setInterval(() => setAgora(Date.now()), 1000)
        return () => window.clearInterval(timer)
    }, [isOpen])

    useEffect(() => {
        if (!isOpen) return

        fecharRef.current?.focus()

        const aoTeclar = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !painelAcao) onClose()
        }

        window.addEventListener('keydown', aoTeclar)
        return () => window.removeEventListener('keydown', aoTeclar)
    }, [isOpen, onClose, painelAcao])

    const atual = evento ?? ultimoEvento
    const atualId = atual?.id

    useEffect(() => {
        if (!isOpen || !atualId) return

        const controller = new AbortController()

        buscarComentariosApi(atualId, controller.signal)
            .then((lista) => {
                if (!controller.signal.aborted) {
                    setComentarios(clonarComentarios(lista))
                }
            })
            .catch((error: unknown) => {
                if (controller.signal.aborted) return
                setErroComentario(error instanceof Error ? error.message : 'Não foi possível carregar os comentários.')
            })

        return () => controller.abort()
    }, [isOpen, atualId])

    useEffect(() => {
        if (abaDetalhe !== 'jogos' || !atualId || jogos[atualId]) return

        const controller = new AbortController()

        setCarregandoJogos(true)
        setJogosErro(null)

        buscarJogosDaJam(atualId, controller.signal)
            .then((lista) => setJogos((anterior) => ({ ...anterior, [atualId]: lista })))
            .catch((error: unknown) => {
                if (controller.signal.aborted) return
                setJogosErro(error instanceof Error ? error.message : 'Não foi possível carregar os jogos publicados.')
            })
            .finally(() => {
                if (!controller.signal.aborted) setCarregandoJogos(false)
            })

        return () => controller.abort()
    }, [abaDetalhe, atualId, jogos])

    const comentariosOrdenados = useMemo(() => {
        const copia = [...comentarios]

        if (ordemComentarios === 'populares') {
            return copia.sort((a, b) => (b.curtidas ?? 0) - (a.curtidas ?? 0))
        }

        return copia.sort((a, b) => (b.criadoEm ?? '').localeCompare(a.criadoEm ?? ''))
    }, [comentarios, ordemComentarios])

    if (!atual) return null

    const inscricoesDoEventoAbertas = inscricoesAbertas(atual)
    const cronogramaAtual = montarCronograma(atual)
    const cronogramaMencionaResultado = cronogramaAtual.some((etapa) => {
        const titulo = normalizarTexto(etapa.titulo)
        return titulo.includes('resultado') || titulo.includes('premiac')
    })
    if (atual.dataPremiacao && !cronogramaMencionaResultado) {
        cronogramaAtual.push({ titulo: 'Data do resultado', periodo: atual.dataPremiacao })
    }

    const registrarErro = (error: unknown, padrao: string) => {
        setErroComentario(error instanceof Error ? error.message : padrao)
    }

    const garantirUsuario = (mensagem: string) => {
        if (usuario.id) return true
        setErroComentario(mensagem)
        return false
    }

    const alternarCurtida = async (id: string) => {
        if (!atual || !garantirUsuario('Entre na sua conta para curtir o comentário.')) return

        try {
            const atualizado = await curtirComentarioApi(atual.id, id, usuario.id)
            setComentarios((lista) => atualizarComentario(lista, id, () => clonarComentarios([atualizado])[0]))
        } catch (error) {
            registrarErro(error, 'Não foi possível curtir o comentário.')
        }
    }

    const alternarResposta = (id: string) => {
        setRespostaAberta((atualResposta) => (atualResposta === id ? null : id))
    }

    const definirResposta = (id: string, texto: string) => {
        setRespostas((anterior) => ({ ...anterior, [id]: texto }))
    }

    const enviarResposta = async (id: string) => {
        const texto = respostas[id]?.trim()
        if (!texto || !atual || !garantirUsuario('Entre na sua conta para responder.')) return

        try {
            const nova = await criarComentarioApi(atual.id, {
                usuarioId: usuario.id,
                texto,
                respondendoA: id
            })

            setComentarios((lista) => atualizarComentario(lista, id, (comentario) => ({
                ...comentario,
                respostas: [...(comentario.respostas ?? []), clonarComentarios([nova])[0]]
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
        if (!texto || !atual || !garantirUsuario('Entre na sua conta para editar o comentário.')) return

        try {
            const atualizado = await editarComentarioApi(atual.id, id, {
                usuarioId: usuario.id,
                texto
            })
            setComentarios((lista) => atualizarComentario(lista, id, () => clonarComentarios([atualizado])[0]))
            cancelarEdicao()
        } catch (error) {
            registrarErro(error, 'Não foi possível editar o comentário.')
        }
    }

    const excluirComentario = async (id: string) => {
        if (!atual || !garantirUsuario('Entre na sua conta para excluir o comentário.')) return

        const confirmou = window.confirm('Excluir este comentário?')
        if (!confirmou) return

        try {
            await excluirComentarioApi(atual.id, id, usuario.id)
            setComentarios((lista) => removerComentario(lista, id))
            if (editandoComentario === id) cancelarEdicao()
        } catch (error) {
            registrarErro(error, 'Não foi possível excluir o comentário.')
        }
    }

    const enviarComentario = async (event: FormEvent) => {
        event.preventDefault()

        const texto = novoComentario.trim()
        if (!texto || !atual || !garantirUsuario('Entre na sua conta para comentar.')) return

        try {
            const comentario = await criarComentarioApi(atual.id, {
                usuarioId: usuario.id,
                texto
            })
            setComentarios((lista) => [clonarComentarios([comentario])[0], ...lista])
            setNovoComentario('')
            setOrdemComentarios('recentes')
            setErroComentario(null)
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

    const irParaComentarios = () => {
        setAbaDetalhe('comentarios')
        setEditorAberto(true)
        comentariosRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        window.setTimeout(() => editorRef.current?.focus(), 250)
    }

    const abrirPainel = (acao: Exclude<PainelEvento, null>) => {
        setPainelAcao(acao)
        painelRef.current?.scrollTo({ top: 0 })
    }

    const fecharPainel = () => {
        setPainelAcao(null)
        painelRef.current?.scrollTo({ top: 0 })
    }

    return (
        <>
            <div
                className={`evento-detalhe-overlay ${isOpen ? 'is-open' : ''}`}
                onClick={onClose}
                aria-hidden="true"
            />

            <button
                ref={fecharRef}
                type="button"
                className={`evento-detalhe-voltar ${isOpen ? 'is-open' : ''} ${painelAcao ? 'is-embutido' : ''}`}
                onClick={onClose}
                aria-label="Fechar detalhes"
                tabIndex={isOpen ? 0 : -1}
            >
                <IconeAvancar />
            </button>

            <aside
                ref={painelRef}
                className={`evento-detalhe ${isOpen ? 'is-open' : ''} ${painelAcao ? 'is-embutido' : ''}`}
                aria-label={`Detalhes de ${atual.titulo}`}
            >
                {painelAcao ? (
                    <div className="evento-detalhe-embutido">
                        {painelAcao === 'inscricao' && (
                            <InscricaoEvento
                                eventoId={atual.id}
                                onVoltar={fecharPainel}
                                onAbrirEquipes={() => abrirPainel('equipes')}
                            />
                        )}
                        {painelAcao === 'equipes' && (
                            <EquipesInscritas
                                eventoId={atual.id}
                                onVoltar={fecharPainel}
                                onAbrirInscricao={() => abrirPainel('inscricao')}
                            />
                        )}
                        {painelAcao === 'procurando' && (
                            <ProcurandoEquipe
                                eventoId={atual.id}
                                onVoltar={fecharPainel}
                                onAbrirInscricao={() => abrirPainel('inscricao')}
                            />
                        )}
                    </div>
                ) : (
                    <>
                <div className="evento-detalhe-capa">
                    <img src={imagemSegura(atual.imagem)} alt={atual.titulo} onError={aoFalharImagem} />
                </div>

                <div className="evento-detalhe-faixa">
                    <h2>{atual.titulo}</h2>
                    <span className="evento-detalhe-pill">{categoriaDoEvento(atual)}</span>
                </div>

                <div className="evento-detalhe-corpo">
                    <strong className="evento-detalhe-dev">{atual.desenvolvedor}</strong>
                    <span className="evento-detalhe-handle">{handleDe(atual.desenvolvedor)}</span>

                    {!temaRevelado(atual) ? (
                        <p className="evento-tema">O tema será revelado ao final do período de inscrições.</p>
                    ) : atual.tema ? (
                        <p className="evento-tema">Tema: {atual.tema}</p>
                    ) : null}

                    <section className="evento-detalhe-secao">
                        <h3>Descrição</h3>
                        <p>{atual.descricaoLonga || atual.descricao}</p>
                    </section>

                    {atual.premios && atual.premios.length > 0 && (
                        <section className="evento-detalhe-secao">
                            <h3>Premiação</h3>
                            <div className="evento-premios">
                                {agruparPremiosEvento(atual.premios).map((premio) => (
                                    <div
                                        className={`evento-premio ${premio.dinheiro && premio.premio ? 'is-dupla' : ''}`}
                                        key={premio.posicao}
                                    >
                                        <span className="evento-premio-posicao">{premio.posicao}</span>
                                        {premio.dinheiro && (
                                            <span className="evento-premio-info">{formatarMoeda(premio.dinheiro)}</span>
                                        )}
                                        {premio.premio && (
                                            <TextoPremio texto={premio.premio} />
                                        )}
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {cronogramaAtual.length > 0 && (
                        <section className="evento-detalhe-secao">
                            <h3>Cronograma</h3>

                            <div className="evento-cronograma">
                                {cronogramaAtual.map((etapa) => {
                                    const [inicio, fim] = partesPeriodoEvento(etapa.periodo)
                                    const isResultado = normalizarTexto(etapa.titulo).includes('resultado')
                                    const inicioExibido = isResultado && atual.dataPremiacao ? atual.dataPremiacao : inicio
                                    const status = (!fim || isResultado)
                                        ? statusMomentoEvento(inicioExibido, agora)
                                        : statusPeriodoEvento(inicio, fim, agora)

                                    return (
                                        <div className="evento-etapa-cron" key={`${etapa.titulo}-${etapa.periodo}`}>
                                            <div className="evento-campo">
                                                <span>Tempo restante:</span>
                                                <div className={`evento-campo-box ${status === 'Encerrado' ? 'is-encerrado' : ''}`}>{status}</div>
                                            </div>

                                            <div className="evento-campo">
                                                <span>{etapa.titulo}:</span>
                                                <div className={`evento-campo-duplo ${isResultado || !fim ? 'is-unico' : ''}`}>
                                                    <div className="evento-campo-box">{dataOuTexto(inicioExibido)}</div>
                                                    {!isResultado && fim && <div className="evento-campo-box">{dataOuTexto(fim)}</div>}
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </section>
                    )}

                    {atual.regras && atual.regras.length > 0 && (
                        <section className="evento-detalhe-secao">
                            <h3>Regras</h3>
                            <div className="evento-regras">
                                {atual.regras.map((regra) => (
                                    <p key={regra}>{regra}</p>
                                ))}
                            </div>
                        </section>
                    )}

                    <div className="evento-acoes">
                        {onEditar && (
                            <button
                                type="button"
                                className="evento-acao is-admin"
                                onClick={() => onEditar(atual)}
                            >
                                Editar evento
                            </button>
                        )}

                        <button
                            type="button"
                            className="evento-acao is-primaria"
                            disabled={!inscricoesDoEventoAbertas}
                            onClick={() => abrirPainel('inscricao')}
                        >
                            {inscricoesDoEventoAbertas ? 'Inscrever equipe' : 'Inscrições encerradas'}
                        </button>

                        <button
                            type="button"
                            className="evento-acao is-secundaria"
                            onClick={() => abrirPainel('equipes')}
                        >
                            Equipes inscritas
                        </button>

                        <button
                            type="button"
                            className="evento-acao is-secundaria"
                            onClick={() => abrirPainel('procurando')}
                        >
                            Procurando equipe
                        </button>
                    </div>

                    <div className="evento-comentar-bloco">
                        <button type="button" className="evento-acao is-primaria" onClick={irParaComentarios}>
                            Comentar
                        </button>
                    </div>

                    <section className="evento-comentarios" ref={comentariosRef}>
                        <div className="evento-abas" role="tablist" aria-label="Seções do evento">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={abaDetalhe === 'comentarios'}
                                className={abaDetalhe === 'comentarios' ? 'is-active' : ''}
                                onClick={() => setAbaDetalhe('comentarios')}
                            >
                                Comentários
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={abaDetalhe === 'jogos'}
                                className={abaDetalhe === 'jogos' ? 'is-active' : ''}
                                onClick={() => setAbaDetalhe('jogos')}
                            >
                                Jogos Publicados
                            </button>
                        </div>

                        {abaDetalhe === 'comentarios' && (
                            <>
                                {editorAberto && (
                                    <form className="evento-comentario-form" onSubmit={enviarComentario}>
                                        <img src={avatarSeguro(usuario.avatar)} alt="" onError={aoFalharAvatar} />
                                        <input
                                            ref={editorRef}
                                            type="text"
                                            value={novoComentario}
                                            onChange={(event) => setNovoComentario(event.target.value)}
                                            placeholder="Escreva um comentário..."
                                            aria-label="Escreva um comentário"
                                        />
                                        <button type="submit" disabled={!novoComentario.trim()}>Comentar</button>
                                    </form>
                                )}

                                {erroComentario && (
                                    <p className="evento-comentarios-erro" role="alert">{erroComentario}</p>
                                )}

                                <div className="evento-ordem">
                                    <button
                                        type="button"
                                        className={ordemComentarios === 'recentes' ? 'is-active' : ''}
                                        onClick={() => setOrdemComentarios('recentes')}
                                    >
                                        Recentes
                                    </button>
                                    <button
                                        type="button"
                                        className={ordemComentarios === 'populares' ? 'is-active' : ''}
                                        onClick={() => setOrdemComentarios('populares')}
                                    >
                                        Populares
                                    </button>
                                </div>

                                {comentariosOrdenados.length === 0 && (
                                    <p className="evento-comentarios-vazio">Seja a primeira pessoa a comentar.</p>
                                )}

                                <div className="evento-comentarios-lista">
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

                        {abaDetalhe === 'jogos' && (
                            <div className="evento-jogos">
                                {notice && (
                                    <p className="evento-jogos-aviso" role="status">{notice}</p>
                                )}

                                {carregandoJogos && <p className="evento-comentarios-vazio">Carregando jogos...</p>}

                                {!carregandoJogos && jogosErro && (
                                    <p className="evento-comentarios-vazio">{jogosErro}</p>
                                )}

                                {!carregandoJogos && !jogosErro && (jogos[atual.id] ?? []).length === 0 && (
                                    <p className="evento-comentarios-vazio">
                                        {atual.tipo === 'GAME_JAM'
                                            ? 'Nenhum jogo publicado nesta jam ainda.'
                                            : 'Este evento ainda não tem jogos publicados.'}
                                    </p>
                                )}

                                {!carregandoJogos && !jogosErro && (jogos[atual.id] ?? []).map((jogo) => (
                                    <article className="evento-jogo" key={jogo.id}>
                                        <img src={imagemSegura(jogo.imagem)} alt="" onError={aoFalharImagem} />
                                        <div>
                                            <strong>{jogo.titulo}</strong>
                                            <span>{jogo.desenvolvedor}</span>
                                            <p>{jogo.descricao}</p>
                                            {jogo.linkUrl && ((jogo.preco ?? 0) <= 0 || comprasIds.has(jogo.id)) && (
                                                <a
                                                    className="evento-jogo-link"
                                                    href={jogo.linkUrl}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                >
                                                    Abrir jogo
                                                </a>
                                            )}
                                            <button
                                                type="button"
                                                className="evento-jogo-biblioteca"
                                                onClick={() => onAddBiblioteca(jogo.id)}
                                                disabled={bibliotecaIds.has(jogo.id)}
                                            >
                                                {bibliotecaIds.has(jogo.id) ? 'Na biblioteca' : 'Adicionar à biblioteca'}
                                            </button>
                                        </div>
                                        <span className="evento-jogo-nota">{jogo.nota?.toFixed(1)}</span>
                                    </article>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
                    </>
                )}
            </aside>
        </>
    )
}