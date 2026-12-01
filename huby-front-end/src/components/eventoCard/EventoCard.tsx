import type { EventoApi } from '../../services/eventos'
import { formatarMoeda, inscricoesAbertas } from '../../utils/fasesEvento'
import { aoFalharImagem, imagemSegura } from '../../utils/imagem'
import './EventoCard.css'

export function categoriaDoEvento(evento: EventoApi) {
    if (evento.tags?.length) return evento.tags[0]
    return evento.tipo === 'GAME_JAM' ? 'GAME JAM' : 'EVENTO'
}

const dataNumerica = (iso?: string | null) => {
    if (!iso) return ''

    const data = new Date(iso.includes('T') ? iso : `${iso}T00:00:00`)
    if (Number.isNaN(data.getTime())) return ''

    return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}

function IconeTrofeu() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 4h8v5a4 4 0 0 1-8 0V4z" />
            <path d="M8 5H5.5a2.5 2.5 0 0 0 0 5H8M16 5h2.5a2.5 2.5 0 0 1 0 5H16" />
            <path d="M12 13v4M9 21h6M10 17h4" />
        </svg>
    )
}

function IconeSeta() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
    )
}

export function CartaoEvento({ evento, onAbrir, isSelected = false }: {
    evento: EventoApi
    onAbrir: (evento: EventoApi) => void
    isSelected?: boolean
}) {
    const premio = evento.premios?.[0]
    const valorPremio = formatarMoeda(premio?.valor)
    const inscricoesAte = evento.inscricoesFim ?? evento.inscricoesAte
    const abertas = inscricoesAbertas(evento)
    const encerrado = Boolean(evento.dataFim)
        && new Date(evento.dataFim!.includes('T') ? evento.dataFim! : `${evento.dataFim}T23:59:59`) < new Date()
    const situacaoInscricao = abertas
        ? (inscricoesAte ? `Até ${dataNumerica(inscricoesAte)}` : 'Abertas')
        : encerrado ? 'Evento encerrado' : 'Inscrições encerradas'

    return (
        <article
            className={`evento-card ${isSelected ? 'is-selected' : ''}`}
            role="button"
            tabIndex={0}
            aria-label={`Ver detalhes de ${evento.titulo}`}
            onClick={() => onAbrir(evento)}
            onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onAbrir(evento)
                }
            }}
        >
            <div className="evento-card-media">
                <img src={imagemSegura(evento.imagem)} alt="" loading="lazy" onError={aoFalharImagem} />
            </div>

            <span className="evento-card-tag">{categoriaDoEvento(evento)}</span>
            <h3>{evento.titulo}</h3>
            <p className="evento-card-org">{evento.desenvolvedor}</p>

            <div className="evento-card-inscricao">
                <div className="evento-card-inscricao-topo">
                    <span>INSCRIÇÃO</span>
                    <strong>{evento.participantes?.toLocaleString('pt-BR') ?? '0'}</strong>
                </div>
                <div className="evento-card-inscricao-base">
                    <small>{situacaoInscricao}</small>
                    <span className="evento-card-inscritos">inscritos</span>
                </div>
            </div>

            <div className={`evento-card-footer ${premio ? 'is-premio' : 'is-sem-premio'}`}>
                {premio ? (
                    <span className="evento-card-premio">
                        <IconeTrofeu />
                        {premio.posicao}º | {valorPremio || premio.descricao || 'Premiação'}
                    </span>
                ) : (
                    <span>Sem premiação</span>
                )}
                <span className="evento-card-seta"><IconeSeta /></span>
            </div>
        </article>
    )
}
