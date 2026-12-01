import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Cropper from 'react-easy-crop';
import GameDetails, { type Game } from '../../components/gameDetails/GameDetails';
import { Navbar } from '../../components/navbar/Navbar';
import { excluirConteudo, linkJogoValido, type ConteudoApi } from '../../services/home';
import { limparSessao, obterUsuarioLocal, SessaoExpiradaError } from '../../services/sessao';
import { enviarImagemParaCloudinary } from '../../services/uploads';
import { adicionarAoCarrinho } from '../../services/carrinho';
import {
  editarAvaliacao,
  editarComentario,
  excluirAvaliacao,
  excluirComentario
} from '../../services/interacoes';
import {
  adicionarBiblioteca,
  buscarAtividadesPerfil,
  buscarBiblioteca,
  buscarCompras,
  buscarInteracoesPerfil,
  removerBiblioteca,
  type AtividadesPerfilApi,
  type InteracaoAvaliacaoApi,
  type InteracaoComentarioApi,
  type InteracoesPerfilApi
} from '../../services/usuarios';
import { aoFalharAvatar, aoFalharImagem, avatarSeguro, imagemSegura } from '../../utils/imagem';
import './Perfil.css';

interface UsuarioData {
  id: string;
  login: string;
  nomeExibicao: string;
  username: string;
  bio: string;
  avatarUrl: string;
  bannerUrl: string;
  instagram: string;
  discord: string;
  twitter: string;
  tiktok: string;
  steam: string;
  itchIo: string;
  seguindo?: string[];
  seguidores?: string[];
  verificado?: boolean;
}

type AbaPerfil = 'publicados' | 'criados' | 'participados';

type EstadoAtividades = {
  perfilId: string;
  tentativa: number;
  status: 'carregando' | 'pronto' | 'erro';
  dados: AtividadesPerfilApi | null;
  mensagem: string;
};

type EstadoInteracoes = {
  perfilId: string;
  status: 'carregando' | 'pronto' | 'erro';
  dados: InteracoesPerfilApi | null;
  mensagem: string;
};

const textosVazios: Record<AbaPerfil, { titulo: string; descricao: string }> = {
  publicados: {
    titulo: 'Nenhum jogo publicado',
    descricao: 'Os jogos publicados por este usuário aparecerão aqui.'
  },
  criados: {
    titulo: 'Nenhum evento criado',
    descricao: 'Os eventos e game jams criados por este usuário aparecerão aqui.'
  },
  participados: {
    titulo: 'Nenhuma game jam participada',
    descricao: 'As game jams com participação confirmada aparecerão aqui.'
  }
};

const plataformasValidas = new Set(['website', 'mobile', 'pc']);

function formatarDataAtividade(iso?: string | null): string {
  if (!iso) return '';
  const data = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function IconeCoracaoInteracao() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 3.1c0 5.4-7.5 10-7.5 10z" />
    </svg>
  );
}

function IconeRespostaInteracao() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.5 9.5 0 0 1-3.8-.8L3 21l1.9-5.1A8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4z" />
    </svg>
  );
}

function IconeEstrelaInteracao({ ativa }: { ativa: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={ativa ? 'is-ativa' : ''} aria-hidden="true">
      <path d="M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.7l6.1-.9L12 3.2z" />
    </svg>
  );
}

function IconeMemeInteracao() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12,17q1.65,0 2.83-1.18T16,13H8q0,1.65 1.18,2.82T12,17ZM7,9h4q0-0.83-0.59-1.41T9,7Q8.18,7 7.59,7.59T7,9Zm6,0h4q0-0.83-0.59-1.41T15,7T13.59,7.59T13,9ZM12,22q-1.88,0-3.51-0.71T5.64,19.36T3.71,16.51T3,13V2H21V13q0,1.88-0.71,3.51t-1.93,2.85t-2.85,1.93T12,22Zm0-2q2.9,0 4.95-2.05T19,13V4H5v9q0,2.9 2.05,4.95T12,20Zm0-8Z" />
    </svg>
  );
}

function IconeJoinhaInteracao({ paraBaixo = false }: { paraBaixo?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={paraBaixo ? { transform: 'rotate(180deg)' } : undefined}
    >
      <path d="M7 10v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3z" />
      <path d="M7 10l4.2-7.2a1.4 1.4 0 0 1 2.5 1.1L12.8 9h5.6a1.9 1.9 0 0 1 1.9 2.3l-1.3 6.5a2.4 2.4 0 0 1-2.4 1.9H7" />
    </svg>
  );
}

function EstrelasInteracao({ nota }: { nota: number }) {
  const cheias = Math.round(nota);

  return (
    <span className="perfil-interacao-estrelas" aria-label={`Nota ${nota} de 5`}>
      {[1, 2, 3, 4, 5].map((indice) => (
        <IconeEstrelaInteracao key={indice} ativa={indice <= cheias} />
      ))}
    </span>
  );
}

function IconeEditarInteracao() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
    </svg>
  );
}

function IconeExcluirInteracao() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2m3 0-1 14H6L5 6" />
      <path d="M10 11v5m4-5v5" />
    </svg>
  );
}

function ItemComentarioPerfil({ comentario, autor, avatar, podeGerenciar, onSalvar, onExcluir }: {
  comentario: InteracaoComentarioApi;
  autor: string;
  avatar: string;
  podeGerenciar: boolean;
  onSalvar: (comentario: InteracaoComentarioApi, texto: string) => Promise<void>;
  onExcluir: (comentario: InteracaoComentarioApi) => Promise<void>;
}) {
  const data = formatarDataAtividade(comentario.criadoEm);
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(comentario.texto);
  const [acaoPendente, setAcaoPendente] = useState(false);
  const [erro, setErro] = useState('');

  const iniciarEdicao = () => {
    setTexto(comentario.texto);
    setErro('');
    setEditando(true);
  };

  const cancelarEdicao = () => {
    setTexto(comentario.texto);
    setErro('');
    setEditando(false);
  };

  const salvar = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const textoFinal = texto.trim();
    if (!textoFinal) {
      setErro('Escreva um comentário.');
      return;
    }

    setAcaoPendente(true);
    setErro('');
    try {
      await onSalvar(comentario, textoFinal);
      setEditando(false);
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível editar o comentário.');
    } finally {
      setAcaoPendente(false);
    }
  };

  const excluir = async () => {
    if (acaoPendente || !window.confirm('Excluir este comentário?')) return;

    setAcaoPendente(true);
    setErro('');
    try {
      await onExcluir(comentario);
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível excluir o comentário.');
    } finally {
      setAcaoPendente(false);
    }
  };

  return (
    <article className="perfil-interacao">
      <img
        className="perfil-interacao-avatar"
        src={avatarSeguro(avatar)}
        alt=""
        referrerPolicy="no-referrer"
        onError={aoFalharAvatar}
      />
      <div className="perfil-interacao-conteudo">
        <div className="perfil-interacao-topo">
          <strong>{autor}</strong>
          {data && <span className="perfil-interacao-data">{data}</span>}
          {comentario.editado && <span className="perfil-interacao-editado">editado</span>}
          {podeGerenciar && !editando && (
            <div className="perfil-interacao-acoes">
              <button type="button" aria-label="Editar comentário" title="Editar comentário" onClick={iniciarEdicao} disabled={acaoPendente}>
                <IconeEditarInteracao />
              </button>
              <button type="button" aria-label="Excluir comentário" title="Excluir comentário" onClick={excluir} disabled={acaoPendente}>
                <IconeExcluirInteracao />
              </button>
            </div>
          )}
        </div>
        {editando ? (
          <form className="perfil-interacao-editor" onSubmit={salvar}>
            <textarea
              value={texto}
              onChange={(event) => setTexto(event.target.value)}
              maxLength={1000}
              rows={3}
              aria-label="Editar comentário"
              autoFocus
            />
            {erro && <p className="perfil-interacao-erro" role="alert">{erro}</p>}
            <div className="perfil-interacao-editor-acoes">
              <button type="button" onClick={cancelarEdicao} disabled={acaoPendente}>Cancelar</button>
              <button type="submit" disabled={!texto.trim() || acaoPendente}>
                {acaoPendente ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </form>
        ) : (
          <p className="perfil-interacao-texto">{comentario.texto}</p>
        )}
        {erro && !editando && <p className="perfil-interacao-erro" role="alert">{erro}</p>}
        <div className="perfil-interacao-rodape">
          <span className="perfil-interacao-metrica" title="Curtidas">
            <IconeCoracaoInteracao />
            {comentario.curtidas ?? 0}
          </span>
          {(comentario.respostas ?? 0) > 0 && (
            <span className="perfil-interacao-metrica" title="Respostas">
              <IconeRespostaInteracao />
              {comentario.respostas}
            </span>
          )}
          <span className="perfil-interacao-alvo" title={`Em ${comentario.conteudoTitulo}`}>
            em {comentario.conteudoTitulo}
          </span>
        </div>
      </div>
    </article>
  );
}

function ItemAvaliacaoPerfil({ avaliacao, autor, avatar, podeGerenciar, onSalvar, onExcluir }: {
  avaliacao: InteracaoAvaliacaoApi;
  autor: string;
  avatar: string;
  podeGerenciar: boolean;
  onSalvar: (
    avaliacao: InteracaoAvaliacaoApi,
    dados: { nota: number; texto: string; satirica: boolean }
  ) => Promise<void>;
  onExcluir: (avaliacao: InteracaoAvaliacaoApi) => Promise<void>;
}) {
  const data = formatarDataAtividade(avaliacao.criadoEm);
  const nota = Number.isFinite(avaliacao.nota) ? avaliacao.nota : 0;
  const [editando, setEditando] = useState(false);
  const [notaEdicao, setNotaEdicao] = useState(Math.max(1, Math.min(5, Math.round(nota))));
  const [texto, setTexto] = useState(avaliacao.texto);
  const [satirica, setSatirica] = useState(Boolean(avaliacao.satirica));
  const [acaoPendente, setAcaoPendente] = useState(false);
  const [erro, setErro] = useState('');

  const iniciarEdicao = () => {
    setNotaEdicao(Math.max(1, Math.min(5, Math.round(nota))));
    setTexto(avaliacao.texto);
    setSatirica(Boolean(avaliacao.satirica));
    setErro('');
    setEditando(true);
  };

  const cancelarEdicao = () => {
    setTexto(avaliacao.texto);
    setErro('');
    setEditando(false);
  };

  const salvar = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const textoFinal = texto.trim();
    if (!textoFinal) {
      setErro('Escreva o texto da avaliação.');
      return;
    }

    setAcaoPendente(true);
    setErro('');
    try {
      await onSalvar(avaliacao, { nota: notaEdicao, texto: textoFinal, satirica });
      setEditando(false);
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível editar a avaliação.');
    } finally {
      setAcaoPendente(false);
    }
  };

  const excluir = async () => {
    if (acaoPendente || !window.confirm('Excluir esta avaliação?')) return;

    setAcaoPendente(true);
    setErro('');
    try {
      await onExcluir(avaliacao);
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível excluir a avaliação.');
    } finally {
      setAcaoPendente(false);
    }
  };

  return (
    <article className="perfil-interacao">
      <img
        className="perfil-interacao-avatar"
        src={avatarSeguro(avatar)}
        alt=""
        referrerPolicy="no-referrer"
        onError={aoFalharAvatar}
      />
      <div className="perfil-interacao-conteudo">
        <div className="perfil-interacao-topo">
          <strong>{autor}</strong>
          {data && <span className="perfil-interacao-data">{data}</span>}
          {podeGerenciar && !editando && (
            <div className="perfil-interacao-acoes">
              <button
                type="button"
                aria-label="Editar avaliação"
                title="Editar avaliação"
                onClick={iniciarEdicao}
                disabled={acaoPendente}
              >
                <IconeEditarInteracao />
              </button>
              <button
                type="button"
                aria-label="Excluir avaliação"
                title="Excluir avaliação"
                onClick={excluir}
                disabled={acaoPendente}
              >
                <IconeExcluirInteracao />
              </button>
            </div>
          )}
        </div>
        {editando ? (
          <form className="perfil-interacao-editor" onSubmit={salvar}>
            <div className="perfil-interacao-editor-estrelas" role="radiogroup" aria-label="Nota da avaliação">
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
                  <IconeEstrelaInteracao ativa={indice <= notaEdicao} />
                </button>
              ))}
            </div>
            <textarea
              value={texto}
              onChange={(event) => setTexto(event.target.value)}
              maxLength={2000}
              rows={3}
              aria-label="Editar avaliação"
              autoFocus
            />
            <label className="perfil-interacao-editor-satirica">
              <input
                type="checkbox"
                checked={satirica}
                onChange={(event) => setSatirica(event.target.checked)}
              />
              <IconeMemeInteracao />
              Esta avaliação é um meme
            </label>
            {erro && <p className="perfil-interacao-erro" role="alert">{erro}</p>}
            <div className="perfil-interacao-editor-acoes">
              <button type="button" onClick={cancelarEdicao} disabled={acaoPendente}>Cancelar</button>
              <button type="submit" disabled={!texto.trim() || acaoPendente}>
                {acaoPendente ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="perfil-interacao-nota">
              <EstrelasInteracao nota={nota} />
              <span className="perfil-interacao-nota-valor">{nota.toFixed(1)}</span>
              {avaliacao.satirica && (
                <span className="perfil-interacao-meme">
                  <IconeMemeInteracao />
                  Esta avaliação é um meme
                </span>
              )}
            </div>
            <p className="perfil-interacao-texto">{avaliacao.texto}</p>
          </>
        )}
        {erro && !editando && <p className="perfil-interacao-erro" role="alert">{erro}</p>}
        <div className="perfil-interacao-rodape">
          <span className="perfil-interacao-metrica" title="Acharam útil">
            <IconeJoinhaInteracao />
            {avaliacao.votosCima ?? 0}
          </span>
          <span className="perfil-interacao-metrica" title="Não acharam útil">
            <IconeJoinhaInteracao paraBaixo />
            {avaliacao.votosBaixo ?? 0}
          </span>
          <span className="perfil-interacao-alvo" title={`Em ${avaliacao.conteudoTitulo}`}>
            em {avaliacao.conteudoTitulo}
          </span>
        </div>
      </div>
    </article>
  );
}

function paraGame(conteudo: ConteudoApi): Game {
  return {
    id: conteudo.id,
    tipo: conteudo.tipo,
    title: conteudo.titulo,
    description: conteudo.descricao,
    longDescription: conteudo.descricaoLonga,
    developer: conteudo.desenvolvedor,
    image: conteudo.imagem,
    midias: conteudo.midias ?? [],
    tags: conteudo.tags ?? [],
    score: conteudo.nota ?? 0,
    reviews: conteudo.avaliacoes ?? 0,
    platforms: (conteudo.plataformas ?? []).filter(
      (plataforma): plataforma is 'website' | 'mobile' | 'pc' => plataformasValidas.has(plataforma)
    ),
    preco: conteudo.preco ?? 0,
    linkUrl: linkJogoValido(conteudo.linkUrl),
    dataInicio: conteudo.dataInicio,
    dataFim: conteudo.dataFim,
    tema: conteudo.tema,
    inscricoesInicio: conteudo.inscricoesInicio,
    inscricoesFim: conteudo.inscricoesFim,
    inscricoesAte: conteudo.inscricoesAte,
    desenvolvimentoInicio: conteudo.desenvolvimentoInicio,
    desenvolvimentoFim: conteudo.desenvolvimentoFim,
    analiseInicio: conteudo.analiseInicio,
    analiseFim: conteudo.analiseFim,
    dataPremiacao: conteudo.dataPremiacao,
    cronograma: conteudo.cronograma,
    participantes: conteudo.participantes,
    local: conteudo.local,
    comentarios: conteudo.comentarios ?? []
  };
}

function CartaoAtividade({ conteudo, onAbrir, onExcluir, excluindo }: {
  conteudo: ConteudoApi;
  onAbrir: () => void;
  onExcluir?: () => void;
  excluindo?: boolean;
}) {
  const tipo = conteudo.tipo === 'GAME_JAM' ? 'Game jam' : conteudo.tipo === 'EVENTO' ? 'Evento' : 'Jogo';
  const data = conteudo.tipo === 'JOGO' ? conteudo.dataPublicacao : conteudo.dataInicio;
  const dataFormatada = formatarDataAtividade(data);
  const prefixoData = conteudo.tipo === 'JOGO' ? 'Publicado em' : 'Início em';

  return (
    <article className="perfil-atividade-card">
      <div className="perfil-atividade-media">
        <img src={imagemSegura(conteudo.imagem)} alt="" loading="lazy" referrerPolicy="no-referrer" onError={aoFalharImagem} />
        <span className="perfil-atividade-tipo">{tipo}</span>
      </div>
      <div className="perfil-atividade-conteudo">
        <h3 title={conteudo.titulo}>{conteudo.titulo}</h3>
        <p>{conteudo.descricao || 'Sem descrição.'}</p>
        <small>{dataFormatada ? `${prefixoData} ${dataFormatada}` : tipo}</small>
      </div>
      <button
        type="button"
        className="perfil-atividade-abrir"
        onClick={onAbrir}
        aria-label={`Abrir detalhes de ${conteudo.titulo}`}
      />
      {onExcluir && (
        <button
          type="button"
          className="perfil-atividade-excluir"
          onClick={(event) => {
            event.stopPropagation();
            onExcluir();
          }}
          disabled={excluindo}
          aria-label={`Excluir ${conteudo.titulo}`}
          title="Excluir conteúdo"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.9 12.2a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5L17.5 7" />
            <path d="M10.5 11v6M13.5 11v6" />
          </svg>
        </button>
      )}
    </article>
  );
}

const createImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', (error) => reject(error));
    image.src = url;
  });

async function getCroppedImg(imageSrc: string, pixelCrop: any): Promise<Blob | null> {
  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  canvas.width = pixelCrop.width;
  canvas.height = pixelCrop.height;
  ctx.drawImage(image, pixelCrop.x, pixelCrop.y, pixelCrop.width, pixelCrop.height, 0, 0, pixelCrop.width, pixelCrop.height);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9));
}

export function Perfil() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [loggedUser, setLoggedUser] = useState<UsuarioData | null>(null);
  const [perfilData, setPerfilData] = useState<UsuarioData | null>(null);
  const isOwner = !id || (loggedUser && id === loggedUser.id);
  const isAdmin = loggedUser?.login?.toLowerCase() === 'huby.oficial@gmail.com';
  const [editandoBio, setEditandoBio] = useState(false);
  const [editandoRedes, setEditandoRedes] = useState(false);
  const [editandoMidia, setEditandoMidia] = useState(false);
  const [editandoIdentidade, setEditandoIdentidade] = useState(false);
  const [abaAtiva, setAbaAtiva] = useState<AbaPerfil>('publicados');
  const [salvando, setSalvando] = useState(false);
  const [tentativaAtividades, setTentativaAtividades] = useState(0);
  const [tentativaInteracoes, setTentativaInteracoes] = useState(0);
  const [estadoAtividades, setEstadoAtividades] = useState<EstadoAtividades>({
    perfilId: '',
    tentativa: -1,
    status: 'carregando',
    dados: null,
    mensagem: ''
  });
  const [estadoInteracoes, setEstadoInteracoes] = useState<EstadoInteracoes>({
    perfilId: '',
    status: 'carregando',
    dados: null,
    mensagem: ''
  });
  const [conteudoSelecionado, setConteudoSelecionado] = useState<Game | null>(null);
  const [bibliotecaIds, setBibliotecaIds] = useState<Set<string>>(() => new Set());
  const [comprasIds, setComprasIds] = useState<Set<string>>(() => new Set());
  const [acaoPendente, setAcaoPendente] = useState<{ id: string; tipo: 'salvar' | 'comprar' } | null>(null);
  const [avisoJogo, setAvisoJogo] = useState<string | null>(null);
  const [conteudoParaExcluir, setConteudoParaExcluir] = useState<ConteudoApi | null>(null);
  const [nomeExclusao, setNomeExclusao] = useState('');
  const [erroExclusao, setErroExclusao] = useState('');
  const [sessaoExpirada, setSessaoExpirada] = useState(false);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);
  const nomeExclusaoRef = useRef<HTMLInputElement | null>(null);

  const [gavetaAberta, setGavetaAberta] = useState<boolean | null>(null);
  const [modoGaveta, setModoGaveta] = useState<'todos' | 'seguidores' | 'seguindo'>('todos');
  const [todosUsuarios, setTodosUsuarios] = useState<UsuarioData[]>([]);
  const [buscaUsuario, setBuscaUsuario] = useState('');
  const [menuAbertoId, setMenuAbertoId] = useState<string | null>(null);

  const [imagemParaCortar, setImagemParaCortar] = useState<string | null>(null);
  const [tipoCrop, setTipoCrop] = useState<'avatarUrl' | 'bannerUrl'>('avatarUrl');
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  const abrirGaveta = (modo: 'todos' | 'seguidores' | 'seguindo') => {
    setModoGaveta(modo);
    setBuscaUsuario('');
    setMenuAbertoId(null);
    setGavetaAberta(true);
  };

  useEffect(() => {
    const usuarioLocal = obterUsuarioLocal<UsuarioData>();
    if (!usuarioLocal) {
      navigate('/login');
      return;
    }
    setLoggedUser(usuarioLocal);

    fetch(`http://localhost:8080/api/perfil/${usuarioLocal.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((usuarioDaNuvem) => {
        if (usuarioDaNuvem) {
          setLoggedUser(usuarioDaNuvem);
          localStorage.setItem('huby_user', JSON.stringify(usuarioDaNuvem));
        }
      })
      .catch((err) => console.error(err));
  }, [navigate]);

  useEffect(() => {
    const usuarioId = loggedUser?.id;
    if (!usuarioId) return;

    const controller = new AbortController();
    Promise.all([
      buscarBiblioteca(usuarioId, controller.signal),
      buscarCompras(usuarioId, controller.signal)
    ])
      .then(([salvos, comprados]) => {
        if (controller.signal.aborted) return;
        setBibliotecaIds(new Set(salvos));
        setComprasIds(new Set(comprados));
      })
      .catch(() => undefined);

    return () => controller.abort();
  }, [loggedUser?.id]);

  useEffect(() => {
    if (!loggedUser) return;

    if (isOwner) {
      setPerfilData(loggedUser);
    } else {
      fetch(`http://localhost:8080/api/perfil/${id}`)
        .then(res => res.json())
        .then(data => setPerfilData(data))
        .catch(err => console.error("Erro ao buscar perfil de outro usuário", err));
    }
  }, [id, loggedUser, isOwner]);

  useEffect(() => {
    const perfilId = perfilData?.id;
    if (!perfilId) return;

    const controller = new AbortController();
    const tentativa = tentativaAtividades;

    buscarAtividadesPerfil(perfilId, controller.signal)
      .then((dados) => {
        if (controller.signal.aborted) return;
        setEstadoAtividades({ perfilId, tentativa, status: 'pronto', dados, mensagem: '' });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setEstadoAtividades({
          perfilId,
          tentativa,
          status: 'erro',
          dados: null,
          mensagem: error instanceof Error ? error.message : 'Não foi possível carregar as atividades.'
        });
      });

    return () => controller.abort();
  }, [perfilData?.id, tentativaAtividades]);

  useEffect(() => {
    const perfilId = perfilData?.id;
    if (!perfilId) return;

    const controller = new AbortController();

    buscarInteracoesPerfil(perfilId, controller.signal)
      .then((dados) => {
        if (controller.signal.aborted) return;
        setEstadoInteracoes({ perfilId, status: 'pronto', dados, mensagem: '' });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setEstadoInteracoes({
          perfilId,
          status: 'erro',
          dados: null,
          mensagem: error instanceof Error
            ? error.message
            : 'Não foi possível carregar os comentários e avaliações.'
        });
      });

    return () => controller.abort();
  }, [perfilData?.id, tentativaInteracoes]);

  useEffect(() => {
    if (conteudoParaExcluir) nomeExclusaoRef.current?.focus();
  }, [conteudoParaExcluir]);

  useEffect(() => {
    if (!conteudoParaExcluir) return;
    const aoTeclar = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !excluindoId) {
        setConteudoParaExcluir(null);
        setNomeExclusao('');
        setErroExclusao('');
        setSessaoExpirada(false);
      }
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [conteudoParaExcluir, excluindoId]);

  useEffect(() => {
    if (gavetaAberta) {
      fetch('http://localhost:8080/api/usuarios')
        .then((res) => (res.ok ? res.json() : []))
        .then((lista) => setTodosUsuarios(lista));
    }
  }, [gavetaAberta]);

  async function salvarNoBanco(novosDados: Partial<UsuarioData>) {
    if (!loggedUser || !isOwner) return;
    setSalvando(true);
    const payload = { ...loggedUser, ...novosDados };

    try {
      const resposta = await fetch(`http://localhost:8080/api/perfil/${loggedUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resposta.ok) {
        const atualizado = await resposta.json();
        setLoggedUser(atualizado);
        localStorage.setItem('huby_user', JSON.stringify(atualizado));
        window.dispatchEvent(new Event('huby_avatar_atualizado'));
        setEditandoBio(false);
        setEditandoRedes(false);
        setEditandoMidia(false);
        setEditandoIdentidade(false);
      }
    } catch (error) { console.error(error); } finally { setSalvando(false); }
  }

  async function handleAlternarSeguir(alvoId: string) {
    if (!loggedUser) return;
    try {
      const resposta = await fetch(`http://localhost:8080/api/perfil/${loggedUser.id}/seguir/${alvoId}`, { method: 'POST' });
      if (resposta.ok) {
        const euAtualizado = await resposta.json();
        const jaSeguia = loggedUser.seguindo?.includes(alvoId);

        setLoggedUser(euAtualizado);
        localStorage.setItem('huby_user', JSON.stringify(euAtualizado));

        if (!isOwner && perfilData && perfilData.id === alvoId) {
          setPerfilData(prev => {
            if (!prev) return prev;
            const novosSeguidores = jaSeguia
              ? (prev.seguidores || []).filter(sId => sId !== loggedUser.id)
              : [...(prev.seguidores || []), loggedUser.id];
            return { ...prev, seguidores: novosSeguidores };
          });
        }
      }
    } catch (error) { console.error(error); }
  }

  async function handleAlternarVerificacao() {
    if (!loggedUser || !perfilData || !isAdmin) return;
    try {
      const resposta = await fetch(
        `http://localhost:8080/api/perfil/${perfilData.id}/verificar?adminId=${loggedUser.id}`,
        { method: 'PUT' }
      );
      if (resposta.ok) {
        const perfilAtualizado = await resposta.json();
        setPerfilData(perfilAtualizado);
      }
    } catch (error) {
      console.error('Erro ao verificar perfil:', error);
    }
  }

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>, tipo: 'avatarUrl' | 'bannerUrl') => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const imageDataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = (event) => resolve(event.target?.result as string);
        reader.readAsDataURL(file);
      });
      setTipoCrop(tipo);
      setImagemParaCortar(imageDataUrl);
      setEditandoMidia(false);
    }
  };

  const onCropComplete = useCallback((_croppedArea: any, croppedAreaPixels: any) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const handleUploadCortado = async () => {
    if (!imagemParaCortar || !croppedAreaPixels) return;
    setSalvando(true);
    try {
      const croppedImageBlob = await getCroppedImg(imagemParaCortar, croppedAreaPixels);
      if (!croppedImageBlob) return;
      const url = await enviarImagemParaCloudinary(croppedImageBlob, 'huby/perfis');
      await salvarNoBanco({ [tipoCrop]: url });
      setImagemParaCortar(null);
    } catch (error) { console.error(error); } finally { setSalvando(false); }
  };

  const carregandoAtividades = !perfilData
    || estadoAtividades.perfilId !== perfilData.id
    || estadoAtividades.tentativa !== tentativaAtividades
    || estadoAtividades.status === 'carregando';
  const atividades = !carregandoAtividades && estadoAtividades.status === 'pronto'
    ? estadoAtividades.dados
    : null;
  const erroAtividades = !carregandoAtividades && estadoAtividades.status === 'erro'
    ? estadoAtividades.mensagem
    : null;
  const listaAtual = atividades?.[abaAtiva] ?? [];
  const contadorAtividades = (aba: AbaPerfil) => {
    if (atividades) return atividades[aba].length;
    return carregandoAtividades ? '…' : '—';
  };
  const carregandoInteracoes = estadoInteracoes.perfilId !== perfilData?.id
    || estadoInteracoes.status === 'carregando';
  const interacoes = !carregandoInteracoes && estadoInteracoes.status === 'pronto'
    ? estadoInteracoes.dados
    : null;
  const erroInteracoes = !carregandoInteracoes && estadoInteracoes.status === 'erro'
    ? estadoInteracoes.mensagem
    : null;
  const autorInteracoes = perfilData?.nomeExibicao || perfilData?.username || perfilData?.login.split('@')[0] || '';

  const atualizarInteracoes = (transformar: (dados: InteracoesPerfilApi) => InteracoesPerfilApi) => {
    setEstadoInteracoes((atual) => {
      if (!atual.dados || atual.perfilId !== perfilData?.id) return atual;
      return { ...atual, dados: transformar(atual.dados) };
    });
  };

  const salvarComentarioPerfil = async (comentario: InteracaoComentarioApi, texto: string) => {
    if (!isOwner || !loggedUser?.id) throw new Error('Entre na sua conta para editar o comentário.');

    const atualizado = await editarComentario(comentario.conteudoId, comentario.id, {
      usuarioId: loggedUser.id,
      texto
    });
    atualizarInteracoes((dados) => ({
      ...dados,
      comentarios: dados.comentarios.map((item) => item.id === comentario.id
        ? { ...item, texto: atualizado.texto, editado: atualizado.editado }
        : item)
    }));
  };

  const removerComentarioPerfil = async (comentario: InteracaoComentarioApi) => {
    if (!isOwner || !loggedUser?.id) throw new Error('Entre na sua conta para excluir o comentário.');

    await excluirComentario(comentario.conteudoId, comentario.id, loggedUser.id);
    atualizarInteracoes((dados) => ({
      ...dados,
      comentarios: dados.comentarios.filter((item) => item.id !== comentario.id)
    }));
  };

  const salvarAvaliacaoPerfil = async (
    avaliacao: InteracaoAvaliacaoApi,
    dadosAvaliacao: { nota: number; texto: string; satirica: boolean }
  ) => {
    if (!isOwner || !loggedUser?.id) throw new Error('Entre na sua conta para editar a avaliação.');

    const atualizada = await editarAvaliacao(avaliacao.conteudoId, avaliacao.id, {
      usuarioId: loggedUser.id,
      ...dadosAvaliacao
    });
    atualizarInteracoes((dados) => ({
      ...dados,
      avaliacoes: dados.avaliacoes.map((item) => item.id === avaliacao.id
        ? {
            ...item,
            nota: atualizada.nota,
            texto: atualizada.texto,
            satirica: atualizada.satirica
          }
        : item)
    }));
  };

  const removerAvaliacaoPerfil = async (avaliacao: InteracaoAvaliacaoApi) => {
    if (!isOwner || !loggedUser?.id) throw new Error('Entre na sua conta para excluir a avaliação.');

    await excluirAvaliacao(avaliacao.conteudoId, avaliacao.id, loggedUser.id);
    atualizarInteracoes((dados) => ({
      ...dados,
      avaliacoes: dados.avaliacoes.filter((item) => item.id !== avaliacao.id)
    }));
  };

  const abrirConfirmacaoExclusao = (conteudo: ConteudoApi) => {
    setConteudoParaExcluir(conteudo);
    setNomeExclusao('');
    setErroExclusao('');
    setSessaoExpirada(false);
  };

  const fecharConfirmacaoExclusao = () => {
    if (excluindoId) return;
    setConteudoParaExcluir(null);
    setNomeExclusao('');
    setErroExclusao('');
    setSessaoExpirada(false);
  };

  const confirmarExclusao = async () => {
    const conteudo = conteudoParaExcluir;
    if (!loggedUser || !conteudo || nomeExclusao.trim() !== conteudo.titulo.trim() || excluindoId) return;
    if (conteudo.tipo !== 'JOGO' && conteudo.tipo !== 'EVENTO' && conteudo.tipo !== 'GAME_JAM') return;

    setExcluindoId(conteudo.id);
    setErroExclusao('');
    setSessaoExpirada(false);
    try {
      await excluirConteudo({ conteudoId: conteudo.id, tipo: conteudo.tipo });
      setConteudoParaExcluir(null);
      setNomeExclusao('');
      setConteudoSelecionado((atual) => atual?.id === conteudo.id ? null : atual);
      setTentativaAtividades((atual) => atual + 1);
    } catch (error) {
      setSessaoExpirada(error instanceof SessaoExpiradaError);
      setErroExclusao(error instanceof Error ? error.message : 'Não foi possível excluir o conteúdo.');
    } finally {
      setExcluindoId(null);
    }
  };

  const entrarNovamente = () => {
    limparSessao();
    localStorage.removeItem('huby_user');
    navigate('/login');
  };

  const nomeExclusaoConfere = Boolean(
    conteudoParaExcluir && nomeExclusao.trim() === conteudoParaExcluir.titulo.trim()
  );

  const salvarJogo = async (game: Game) => {
    if (!loggedUser?.id) {
      navigate('/login');
      return;
    }
    if (acaoPendente) return;

    const removendo = bibliotecaIds.has(game.id);
    setAcaoPendente({ id: game.id, tipo: 'salvar' });
    setAvisoJogo(null);

    try {
      if (removendo) {
        await removerBiblioteca(loggedUser.id, game.id);
        setBibliotecaIds((atual) => {
          const proximo = new Set(atual);
          proximo.delete(game.id);
          return proximo;
        });
        setAvisoJogo(`${game.title} foi removido da biblioteca.`);
      } else {
        await adicionarBiblioteca(loggedUser.id, game.id);
        setBibliotecaIds((atual) => new Set(atual).add(game.id));
        setAvisoJogo(`${game.title} foi salvo na biblioteca.`);
      }
    } catch (error) {
      setAvisoJogo(error instanceof Error ? error.message : 'Não foi possível atualizar a biblioteca.');
    } finally {
      setAcaoPendente(null);
    }
  };

  const comprarJogoPerfil = async (game: Game) => {
    if (!loggedUser?.id) {
      navigate('/login');
      return;
    }
    if (acaoPendente || (game.preco ?? 0) <= 0 || comprasIds.has(game.id)) return;

    setAcaoPendente({ id: game.id, tipo: 'comprar' });
    setAvisoJogo(null);

    try {
      await adicionarAoCarrinho(loggedUser.id, game.id);
      setAvisoJogo(`${game.title} foi adicionado ao seu carrinho.`);
    } catch (error) {
      setAvisoJogo(error instanceof Error ? error.message : 'Não foi possível adicionar o jogo ao carrinho.');
    } finally {
      setAcaoPendente(null);
    }
  };

  if (!loggedUser || !perfilData) return null;

  const loggedSigoPerfil = !isOwner && loggedUser.seguindo?.includes(perfilData.id);
  const podeGerenciarInteracoes = Boolean(isOwner && loggedUser.id === perfilData.id);
  const tentarCarregarInteracoes = () => {
    setEstadoInteracoes({ perfilId: perfilData.id, status: 'carregando', dados: null, mensagem: '' });
    setTentativaInteracoes((atual) => atual + 1);
  };

  const usuariosFiltrados = todosUsuarios
    .filter((u) => {
      if (modoGaveta === 'seguindo') {
        return (perfilData.seguindo || []).includes(u.id);
      }
      if (modoGaveta === 'seguidores') {
        return (perfilData.seguidores || []).includes(u.id);
      }
      return u.id !== loggedUser.id;
    })
    .filter((u) => {
      const termo = buscaUsuario.toLowerCase();
      return (
        (u.nomeExibicao || '').toLowerCase().includes(termo) ||
        (u.username || '').toLowerCase().includes(termo)
      );
    });

  const tituloGaveta =
    modoGaveta === 'seguidores'
      ? `Seguidores (${perfilData.seguidores?.length || 0})`
      : modoGaveta === 'seguindo'
        ? `Seguindo (${perfilData.seguindo?.length || 0})`
        : 'Encontrar pessoas';

  return (
    <>
      <Navbar activeLink="perfil" />

      <div className="perfil-wrapper">

      {imagemParaCortar && (
        <div className="cropper-modal-overlay">
          <div className="cropper-modal-content">
            <h3>Ajuste sua imagem</h3>
            <div className="cropper-container">
              <Cropper
                image={imagemParaCortar}
                crop={crop}
                zoom={zoom}
                aspect={tipoCrop === 'avatarUrl' ? 1 : 16 / 5}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
                cropShape={tipoCrop === 'avatarUrl' ? 'round' : 'rect'}
              />
            </div>
            <div className="cropper-controls">
              <input type="range" value={zoom} min={1} max={3} step={0.1} onChange={(e) => setZoom(Number(e.target.value))} className="zoom-slider" />
              <div className="cropper-actions">
                <button className="btn-cancelar" onClick={() => setImagemParaCortar(null)}>Cancelar</button>
                <button className="btn-salvar" onClick={handleUploadCortado} disabled={salvando}>{salvando ? 'Salvando...' : 'Aplicar'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <aside className={`usuarios-drawer ${gavetaAberta === true ? 'aberta' : gavetaAberta === false ? 'fechando' : ''}`}>
        <button className="drawer-close-tab" onClick={() => setGavetaAberta(false)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
        </button>

        <div className="drawer-inner">
          <h3 className="drawer-title">{tituloGaveta}</h3>

          <div className="drawer-search-wrap">
            <input
              type="text"
              placeholder={modoGaveta === 'todos' ? 'Encontre novas pessoas' : 'Buscar na lista...'}
              value={buscaUsuario}
              onChange={(e) => setBuscaUsuario(e.target.value)}
            />
          </div>

          <div className="drawer-users-list">
            {usuariosFiltrados.length === 0 ? (
              <p className="drawer-empty">Nenhum usuário encontrado.</p>
            ) : (
              usuariosFiltrados.map((outroUser) => {
                const isEuMesmo = outroUser.id === loggedUser.id;
                const jaSigo = loggedUser.seguindo?.includes(outroUser.id) || false;
                const nomeExib = outroUser.nomeExibicao || outroUser.login.split('@')[0];
                const arrobaExib = outroUser.username || outroUser.login.split('@')[0];

                return (
                  <div
                    key={outroUser.id}
                    className={`drawer-user-pill ${jaSigo ? 'seguindo' : ''}`}
                    onClick={() => {
                      setGavetaAberta(false);
                      navigate(isEuMesmo ? '/perfil' : `/perfil/${outroUser.id}`);
                    }}
                  >
                    <div className="drawer-user-left">
                      {outroUser.avatarUrl ? (
                        <img src={outroUser.avatarUrl} alt={nomeExib} className="drawer-user-avatar" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="drawer-user-avatar drawer-avatar-vazio">{nomeExib[0].toUpperCase()}</div>
                      )}
                      <div className="drawer-user-texts">
                        <h4>{nomeExib}</h4><span>@{arrobaExib}</span>
                      </div>
                    </div>

                    {!isEuMesmo && (
                      <div className="drawer-user-actions">
                        {!jaSigo && (
                          <button
                            className="drawer-action-btn"
                            onClick={(e) => { e.stopPropagation(); handleAlternarSeguir(outroUser.id); }}
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="8.5" cy="7" r="4" /><line x1="20" y1="8" x2="20" y2="14" /><line x1="23" y1="11" x2="17" y2="11" />
                            </svg>
                          </button>
                        )}

                        <div className="dropdown-container">
                          <button
                            className="drawer-action-btn"
                            onClick={(e) => { e.stopPropagation(); setMenuAbertoId(menuAbertoId === outroUser.id ? null : outroUser.id); }}
                          >
                            <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="12" cy="19" r="2.2" /></svg>
                          </button>
                          {menuAbertoId === outroUser.id && (
                            <div className="user-options-menu" onMouseLeave={() => setMenuAbertoId(null)} onClick={(e) => e.stopPropagation()}>
                              {jaSigo && (
                                <button onClick={() => { handleAlternarSeguir(outroUser.id); setMenuAbertoId(null); }}>
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="8.5" cy="7" r="4" /><line x1="23" y1="11" x2="17" y2="11" /></svg>
                                  Deixar de Seguir
                                </button>
                              )}
                              <button className="btn-perigo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><line x1="5.7" y1="5.7" x2="18.3" y2="18.3" /></svg> Bloquear</button>
                              <button className="btn-perigo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" /></svg> Denunciar</button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>

      <div className="perfil-banner" style={perfilData.bannerUrl ? { backgroundImage: `url(${perfilData.bannerUrl})` } : {}}>
        <div className="banner-overlay" />
      </div>

      <div className="perfil-header">

        <div className="banner-QuickActions">
          {!isOwner && (
            <>
              {isAdmin && (
                <button
                  type="button"
                  className={`btn-verificar-perfil ${perfilData.verificado ? 'verificado' : ''}`}
                  onClick={handleAlternarVerificacao}
                >
                  <img src="/selo-verificado.svg" alt="" className="verify-btn-icon" />
                  {perfilData.verificado ? 'Verificado' : 'Verificar'}
                </button>
              )}

              {loggedSigoPerfil && (
                <button className="btn-chat-perfil" onClick={() => navigate(`/mensagens/${perfilData.id}`)}>
                  <img src="/chat.svg" alt="Chat" className="chat-svg-icon" />
                  Chat
                </button>
              )}

              <button
                className={`btn-seguir-perfil ${loggedSigoPerfil ? 'seguindo' : ''}`}
                onClick={() => handleAlternarSeguir(perfilData.id)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="8.5" cy="7" r="4" />
                  {loggedSigoPerfil ? <line x1="23" y1="11" x2="17" y2="11" /> : <><line x1="20" y1="8" x2="20" y2="14" /><line x1="23" y1="11" x2="17" y2="11" /></>}
                </svg>
                {loggedSigoPerfil ? 'Seguindo' : 'Seguir'}
              </button>
            </>
          )}

          {isOwner && (
            <button className="circle-action-btn" onClick={() => setEditandoMidia(!editandoMidia)}>✎</button>
          )}

          <button className="circle-action-btn" onClick={() => abrirGaveta('todos')} title="Encontrar Pessoas">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
          </button>
        </div>

        <div className="avatar-wrapper">
          {perfilData.avatarUrl ? (
            <img src={perfilData.avatarUrl} alt={perfilData.nomeExibicao} className="perfil-avatar" referrerPolicy="no-referrer" />
          ) : (
            <div className="perfil-avatar avatar-vazio"><span>{(perfilData.nomeExibicao || perfilData.login || 'H')[0].toUpperCase()}</span></div>
          )}

          {perfilData.verificado && (
            <img
              src="/selo-verificado.svg"
              alt="Perfil verificado pela Huby"
              title="Perfil verificado"
              className="avatar-verified-badge"
            />
          )}

          {isOwner && editandoMidia && (
            <label className="avatar-upload-badge" title="Alterar foto">
              ✎ <input type="file" accept="image/*" onChange={(e) => onFileChange(e, 'avatarUrl')} hidden />
            </label>
          )}
        </div>

        <div className="perfil-identidade">
          <button
            type="button"
            className="perfil-stat perfil-stat-btn"
            onClick={() => abrirGaveta('seguindo')}
          >
            Seguindo <strong>{perfilData.seguindo?.length || 0}</strong>
          </button>

          <div className="perfil-nomes">
            {isOwner && editandoIdentidade ? (
              <div className="identidade-editor-box">
                <input type="text" placeholder="Nome" value={loggedUser.nomeExibicao} onChange={(e) => setLoggedUser({...loggedUser, nomeExibicao: e.target.value})} maxLength={30} />
                <div className="input-arroba">
                  <span>@</span>
                  <input type="text" placeholder="username" value={loggedUser.username} onChange={(e) => setLoggedUser({...loggedUser, username: e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, '')})} maxLength={20} />
                </div>
                <div className="editor-actions center-actions">
                  <button className="btn-salvar" onClick={() => salvarNoBanco({nomeExibicao: loggedUser.nomeExibicao, username: loggedUser.username})} disabled={salvando}>Salvar</button>
                  <button className="btn-cancelar" onClick={() => setEditandoIdentidade(false)}>Cancelar</button>
                </div>
              </div>
            ) : (
              <>
                <h2>
                  {perfilData.nomeExibicao || 'Novo Desenvolvedor'}
                  {isOwner && <button className="btn-edit-inline" onClick={() => setEditandoIdentidade(true)}>✎</button>}
                </h2>
                <p>@{perfilData.username || perfilData.login.split('@')[0]}</p>
              </>
            )}
          </div>

          <button
            type="button"
            className="perfil-stat perfil-stat-btn"
            onClick={() => abrirGaveta('seguidores')}
          >
            <strong>{perfilData.seguidores?.length || 0}</strong> Seguidores
          </button>
        </div>

        {isOwner && editandoMidia && (
          <div className="midia-editor-box">

            <h4>Atualizar Capa do Perfil</h4>
            <div className="midia-input-group">
              <label>Escolher nova imagem:</label>
              <label className="custom-file-upload">
                <input type="file" accept="image/*" onChange={(e) => onFileChange(e, 'bannerUrl')} hidden />
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
                Fazer upload
              </label>
            </div>
            <div className="midia-input-group" style={{marginTop: '10px'}}>
              <input type="text" placeholder="Ou link de imagem (https://...)" value={loggedUser.bannerUrl} onChange={(e) => setLoggedUser({ ...loggedUser, bannerUrl: e.target.value })} />
            </div>
            <div className="editor-actions midia-actions">
              <button className="btn-cancelar" onClick={() => setEditandoMidia(false)}>Fechar</button>
              <button className="btn-salvar" onClick={() => salvarNoBanco({ bannerUrl: loggedUser.bannerUrl })} disabled={salvando}>Salvar</button>
            </div>
          </div>
        )}
      </div>

      <div className="perfil-content-grid">
        <div className="perfil-col-esquerda">
          <div className="perfil-top-cards">

            <div className="huby-card-wrapper">
              <div className="huby-card-header">
                <span className="huby-pill-tag">Biografia</span>
                {isOwner && <button className="huby-edit-btn" onClick={() => setEditandoBio(!editandoBio)}>✎</button>}
              </div>
              <div className="huby-card-body">
                {isOwner && editandoBio ? (
                  <div className="card-editor">
                    <textarea rows={4} value={loggedUser.bio} onChange={(e) => setLoggedUser({ ...loggedUser, bio: e.target.value })} />
                    <div className="editor-actions">
                      <button className="btn-salvar" onClick={() => salvarNoBanco({ bio: loggedUser.bio })}>Salvar</button>
                      <button className="btn-cancelar" onClick={() => setEditandoBio(false)}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <p className={perfilData.bio ? 'bio-text' : 'texto-vazio'}>
                    {perfilData.bio || (isOwner ? 'Sua biografia está vazia.' : 'Este usuário ainda não adicionou uma biografia.')}
                  </p>
                )}
              </div>
            </div>

            <div className="huby-card-wrapper">
              <div className="huby-card-header">
                <span className="huby-pill-tag">Informações Gerais</span>
                {isOwner && <button className="huby-edit-btn" onClick={() => setEditandoRedes(!editandoRedes)}>✎</button>}
              </div>
              <div className="huby-card-body">
                {isOwner && editandoRedes ? (
                  <div className="redes-editor-grid">
                    <input type="text" placeholder="Instagram" value={loggedUser.instagram} onChange={(e) => setLoggedUser({ ...loggedUser, instagram: e.target.value })} />
                    <input type="text" placeholder="Discord" value={loggedUser.discord} onChange={(e) => setLoggedUser({ ...loggedUser, discord: e.target.value })} />
                    <input type="text" placeholder="Twitter" value={loggedUser.twitter} onChange={(e) => setLoggedUser({ ...loggedUser, twitter: e.target.value })} />
                    <input type="text" placeholder="TikTok" value={loggedUser.tiktok} onChange={(e) => setLoggedUser({ ...loggedUser, tiktok: e.target.value })} />
                    <input type="text" placeholder="Steam" value={loggedUser.steam} onChange={(e) => setLoggedUser({ ...loggedUser, steam: e.target.value })} />
                    <input type="text" placeholder="Itch.io" value={loggedUser.itchIo} onChange={(e) => setLoggedUser({ ...loggedUser, itchIo: e.target.value })} />
                    <div className="editor-actions full-span">
                      <button className="btn-salvar" onClick={() => salvarNoBanco(loggedUser)}>Salvar</button>
                      <button className="btn-cancelar" onClick={() => setEditandoRedes(false)}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <div className="redes-grid">
                    <div className="rede-item">
                      <img src="/instagram.svg" className="rede-svg" alt="Instagram" />
                      <span className={perfilData.instagram ? '' : 'rede-vazia'}>{perfilData.instagram || '...'}</span>
                    </div>

                    <div className="rede-item">
                      <img src="/discord.svg" className="rede-svg" alt="Discord" />
                      <span className={perfilData.discord ? '' : 'rede-vazia'}>{perfilData.discord || '...'}</span>
                    </div>

                    <div className="rede-item">
                      <img src="/x-twitter.svg" className="rede-svg" alt="X / Twitter" />
                      <span className={perfilData.twitter ? '' : 'rede-vazia'}>{perfilData.twitter || '...'}</span>
                    </div>

                    <div className="rede-item">
                      <img src="/tiktok.svg" className="rede-svg" alt="TikTok" />
                      <span className={perfilData.tiktok ? '' : 'rede-vazia'}>{perfilData.tiktok || '...'}</span>
                    </div>

                    <div className="rede-item">
                      <img src="/steam.svg" className="rede-svg" alt="Steam" />
                      <span className={perfilData.steam ? '' : 'rede-vazia'}>{perfilData.steam || '...'}</span>
                    </div>

                    <div className="rede-item">
                      <svg className="rede-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="2" y="6" width="20" height="12" rx="2" />
                        <path d="M6 12h4m-2-2v4m7-1h.01" />
                      </svg>
                      <span className={perfilData.itchIo ? '' : 'rede-vazia'}>{perfilData.itchIo || '...'}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="perfil-bottom-cards">
            <div className="huby-card-wrapper">
              <div className="huby-card-header"><span className="huby-pill-tag">Comentários</span></div>
              <div className="huby-card-body lista-interacoes" aria-busy={carregandoInteracoes} aria-live="polite">
                {carregandoInteracoes ? (
                  <div className="empty-state-box" role="status"><p>Carregando comentários...</p></div>
                ) : erroInteracoes ? (
                  <div className="empty-state-box">
                    <p>Não foi possível carregar os comentários.</p>
                    <span>{erroInteracoes}</span>
                    <button type="button" className="btn-salvar" onClick={tentarCarregarInteracoes}>
                      Tentar novamente
                    </button>
                  </div>
                ) : interacoes?.comentarios.length ? (
                  interacoes.comentarios.map((comentario) => (
                    <ItemComentarioPerfil
                      key={comentario.id}
                      comentario={comentario}
                      autor={autorInteracoes}
                      avatar={perfilData.avatarUrl}
                      podeGerenciar={podeGerenciarInteracoes}
                      onSalvar={salvarComentarioPerfil}
                      onExcluir={removerComentarioPerfil}
                    />
                  ))
                ) : (
                  <div className="empty-state-box"><p>Nenhum comentário realizado.</p></div>
                )}
              </div>
            </div>
            <div className="huby-card-wrapper">
              <div className="huby-card-header"><span className="huby-pill-tag">Avaliações</span></div>
              <div className="huby-card-body lista-interacoes" aria-busy={carregandoInteracoes} aria-live="polite">
                {carregandoInteracoes ? (
                  <div className="empty-state-box" role="status"><p>Carregando avaliações...</p></div>
                ) : erroInteracoes ? (
                  <div className="empty-state-box">
                    <p>Não foi possível carregar as avaliações.</p>
                    <span>{erroInteracoes}</span>
                    <button type="button" className="btn-salvar" onClick={tentarCarregarInteracoes}>
                      Tentar novamente
                    </button>
                  </div>
                ) : interacoes?.avaliacoes.length ? (
                  interacoes.avaliacoes.map((avaliacao) => (
                    <ItemAvaliacaoPerfil
                      key={avaliacao.id}
                      avaliacao={avaliacao}
                      autor={autorInteracoes}
                      avatar={perfilData.avatarUrl}
                      podeGerenciar={podeGerenciarInteracoes}
                      onSalvar={salvarAvaliacaoPerfil}
                      onExcluir={removerAvaliacaoPerfil}
                    />
                  ))
                ) : (
                  <div className="empty-state-box"><p>Nenhuma avaliação publicada.</p></div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="perfil-col-direita">
          <div className="huby-card-wrapper full-height-card">
            <div className="huby-tabs-header" aria-label="Atividades do perfil">
              {([
                { valor: 'publicados', rotulo: 'Publicados' },
                { valor: 'criados', rotulo: 'Criados' },
                { valor: 'participados', rotulo: 'Participados' }
              ] as const).map(({ valor, rotulo }) => (
                <button
                  key={valor}
                  type="button"
                  className={`huby-tab-btn ${abaAtiva === valor ? 'ativa' : ''}`}
                  aria-pressed={abaAtiva === valor}
                  onClick={() => setAbaAtiva(valor)}
                >
                  {rotulo} <span>({contadorAtividades(valor)})</span>
                </button>
              ))}
            </div>
            <div className="huby-card-body galeria-jogos-body" aria-busy={carregandoAtividades} aria-live="polite">
              {carregandoAtividades ? (
                <div className="empty-publications" role="status">
                  <h3>Carregando atividades...</h3>
                </div>
              ) : erroAtividades ? (
                <div className="empty-publications">
                  <h3>Não foi possível carregar as atividades</h3>
                  <p>{erroAtividades}</p>
                  <button type="button" className="btn-salvar" onClick={() => setTentativaAtividades((atual) => atual + 1)}>
                    Tentar novamente
                  </button>
                </div>
              ) : listaAtual.length === 0 ? (
                <div className="empty-publications">
                  <h3>{textosVazios[abaAtiva].titulo}</h3>
                  <p>{textosVazios[abaAtiva].descricao}</p>
                </div>
              ) : (
                <div className="perfil-atividades-lista">
                  {listaAtual.map((conteudo) => {
                    const podeExcluir = Boolean(isOwner)
                      && abaAtiva !== 'participados'
                      && (conteudo.tipo === 'JOGO' || conteudo.tipo === 'EVENTO' || conteudo.tipo === 'GAME_JAM');
                    return (
                      <CartaoAtividade
                        key={conteudo.id}
                        conteudo={conteudo}
                        onAbrir={() => {
                          setAvisoJogo(null);
                          setConteudoSelecionado(paraGame(conteudo));
                        }}
                        onExcluir={podeExcluir ? () => abrirConfirmacaoExclusao(conteudo) : undefined}
                        excluindo={excluindoId === conteudo.id}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>

    <GameDetails
      game={conteudoSelecionado}
      isOpen={conteudoSelecionado !== null}
      onClose={() => {
        setConteudoSelecionado(null);
        setAvisoJogo(null);
      }}
      isSaved={conteudoSelecionado ? bibliotecaIds.has(conteudoSelecionado.id) : false}
      isPurchased={conteudoSelecionado ? comprasIds.has(conteudoSelecionado.id) : false}
      actionPending={conteudoSelecionado && acaoPendente?.id === conteudoSelecionado.id ? acaoPendente.tipo : null}
      notice={avisoJogo}
      onSave={salvarJogo}
      onBuy={comprarJogoPerfil}
    />

    {conteudoParaExcluir && (
      <div className="perfil-confirmacao-fundo" onClick={fecharConfirmacaoExclusao}>
        <form
          className="perfil-confirmacao"
          role="dialog"
          aria-modal="true"
          aria-labelledby="perfil-exclusao-titulo"
          onSubmit={(event) => {
            event.preventDefault();
            void confirmarExclusao();
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <h3 id="perfil-exclusao-titulo">Excluir {conteudoParaExcluir.titulo}?</h3>
          <p id="perfil-exclusao-descricao">O conteúdo será removido permanentemente e essa ação não pode ser desfeita.</p>
          <label htmlFor="perfil-exclusao-nome">
            Digite o nome do {conteudoParaExcluir.tipo === 'JOGO' ? 'jogo' : 'evento'} para confirmar
            <input
              id="perfil-exclusao-nome"
              ref={nomeExclusaoRef}
              type="text"
              value={nomeExclusao}
              onChange={(event) => setNomeExclusao(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              aria-describedby="perfil-exclusao-descricao"
              disabled={excluindoId !== null}
              required
            />
          </label>
          {erroExclusao && <p className="perfil-confirmacao-erro" role="alert">{erroExclusao}</p>}
          {sessaoExpirada && (
            <button type="button" className="perfil-confirmacao-relogar" onClick={entrarNovamente}>
              Entrar novamente
            </button>
          )}
          <div className="perfil-confirmacao-acoes">
            <button type="button" onClick={fecharConfirmacaoExclusao} disabled={excluindoId !== null}>Cancelar</button>
            <button
              type="submit"
              className="is-perigo"
              disabled={!nomeExclusaoConfere || sessaoExpirada || excluindoId !== null}
            >
              {excluindoId ? 'Excluindo…' : 'Excluir'}
            </button>
          </div>
        </form>
      </div>
    )}
    </>
  );
}

export default Perfil;