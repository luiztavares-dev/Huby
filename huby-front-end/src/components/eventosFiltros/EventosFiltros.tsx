import { useEffect, useRef, useState } from 'react'

import './EventosFiltros.css'

export type FiltroTipoEvento = 'TODOS' | 'EVENTO' | 'GAME_JAM'

export type FiltrosEvento = {
    tipo: FiltroTipoEvento
    tag: string | null
}

type EventosFiltrosProps = {
    isOpen: boolean
    filtros: FiltrosEvento
    tags: string[]
    onAplicar: (filtros: FiltrosEvento) => void
    onCancelar: () => void
}

const filtrosIniciais: FiltrosEvento = {
    tipo: 'TODOS',
    tag: null
}

const opcoesTipo: Array<{ valor: FiltroTipoEvento; label: string }> = [
    { valor: 'TODOS', label: 'Todos' },
    { valor: 'EVENTO', label: 'Eventos' },
    { valor: 'GAME_JAM', label: 'Game Jam' }
]

function IconeAvancar() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
        </svg>
    )
}

export function EventosFiltros({ isOpen, filtros, tags, onAplicar, onCancelar }: EventosFiltrosProps) {
    const painelRef = useRef<HTMLElement>(null)
    const fecharRef = useRef<HTMLButtonElement>(null)
    const [rascunho, setRascunho] = useState(filtros)

    useEffect(() => {
        if (!isOpen) return
        setRascunho(filtros)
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

    const selecionarTipo = (tipo: FiltroTipoEvento) => {
        setRascunho((atual) => ({ ...atual, tipo }))
    }

    const alternarTag = (tag: string) => {
        setRascunho((atual) => ({ ...atual, tag: atual.tag === tag ? null : tag }))
    }

    return (
        <>
            <div
                className={`eventos-painel-overlay ${isOpen ? 'is-open' : ''}`}
                onClick={onCancelar}
                aria-hidden="true"
            />

            <button
                ref={fecharRef}
                type="button"
                className={`eventos-painel-voltar ${isOpen ? 'is-open' : ''}`}
                onClick={onCancelar}
                aria-label="Fechar filtros"
                tabIndex={isOpen ? 0 : -1}
            >
                <IconeAvancar />
            </button>

            <aside
                ref={painelRef}
                className={`eventos-painel ${isOpen ? 'is-open' : ''}`}
                aria-labelledby="eventos-painel-titulo"
                aria-hidden={!isOpen}
            >
                <div className="eventos-painel-cabecalho">
                    <h2 id="eventos-painel-titulo">Filtro</h2>
                </div>

                <section className="eventos-painel-secao" aria-labelledby="eventos-painel-tipo">
                    <h3 id="eventos-painel-tipo">Tipo</h3>
                    <div className="eventos-painel-opcoes">
                        {opcoesTipo.map(({ valor, label }) => (
                            <button
                                key={valor}
                                type="button"
                                className={`eventos-painel-chip ${rascunho.tipo === valor ? 'is-selecionado' : ''}`}
                                aria-pressed={rascunho.tipo === valor}
                                onClick={() => selecionarTipo(valor)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </section>

                <section className="eventos-painel-secao" aria-labelledby="eventos-painel-categorias">
                    <h3 id="eventos-painel-categorias">Categorias</h3>
                    {tags.length > 0 ? (
                        <div className="eventos-painel-opcoes">
                            {tags.map((tag) => (
                                <button
                                    key={tag}
                                    type="button"
                                    className={`eventos-painel-chip ${rascunho.tag === tag ? 'is-selecionado' : ''}`}
                                    aria-pressed={rascunho.tag === tag}
                                    onClick={() => alternarTag(tag)}
                                >
                                    {tag}
                                </button>
                            ))}
                        </div>
                    ) : (
                        <p className="eventos-painel-vazio">Nenhuma categoria disponível.</p>
                    )}
                </section>

                <div className="eventos-painel-acoes">
                    <button type="button" className="eventos-painel-cancelar" onClick={onCancelar}>Cancelar</button>
                    <button type="button" className="eventos-painel-aplicar" onClick={() => onAplicar(rascunho)}>Aplicar</button>
                    <button type="button" className="eventos-painel-limpar" onClick={() => setRascunho(filtrosIniciais)}>Limpar filtros</button>
                </div>
            </aside>
        </>
    )
}
