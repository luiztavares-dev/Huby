package com.example.loginsimples;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Interações de jogos e eventos: avaliações (com votos e denúncias) e
 * comentários (criar, curtir, responder, editar e excluir).
 */
@RestController
@RequestMapping("/api/conteudos")
@CrossOrigin(origins = "*")
public class InteracoesConteudoController {

    private static final int DENUNCIAS_PARA_REMOVER = 3;

    @Autowired
    private ConteudoRepository conteudoRepository;

    @Autowired
    private UsuarioRepository usuarioRepository;

    public record CriarAvaliacaoDTO(String usuarioId, Double nota, String texto, Boolean satirica) {
    }

    public record EditarAvaliacaoDTO(String usuarioId, Double nota, String texto, Boolean satirica) {
    }

    public record VotarAvaliacaoDTO(String usuarioId, String voto) {
    }

    public record DenunciarAvaliacaoDTO(String usuarioId) {
    }

    public record DenunciaResultado(boolean removida, int denuncias) {
    }

    public record ComentarioDTO(String usuarioId, String texto, String respondendoA) {
    }

    public record EditarComentarioDTO(String usuarioId, String texto) {
    }

    public record CurtirComentarioDTO(String usuarioId) {
    }

    // ---------------------------------------------------------------- avaliações

    @GetMapping("/{id}/avaliacoes")
    public List<AvaliacaoConteudo> listarAvaliacoes(@PathVariable String id) {
        Conteudo conteudo = exigirConteudo(id);
        return avaliacoes(conteudo).stream()
                .sorted(Comparator.comparing(
                        AvaliacaoConteudo::getCriadoEm,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    @PostMapping("/{id}/avaliacoes")
    public AvaliacaoConteudo criarAvaliacao(@PathVariable String id,
                                            @RequestBody CriarAvaliacaoDTO dados) {
        Conteudo conteudo = exigirConteudo(id);
        if (conteudo.getTipo() != TipoConteudo.JOGO) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Apenas jogos podem receber avaliações.");
        }

        Usuario usuario = exigirUsuario(dados == null ? null : dados.usuarioId());

        boolean jaAvaliou = avaliacoes(conteudo).stream()
                .anyMatch(avaliacao -> usuario.getId().equals(avaliacao.getAutorId()));
        if (jaAvaliou) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Você já avaliou este jogo. Edite a sua avaliação.");
        }

        double nota = dados.nota() == null ? 0.0 : dados.nota();
        if (!Double.isFinite(nota) || nota < 1 || nota > 5) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A nota deve ficar entre 1 e 5 estrelas.");
        }

        String texto = dados.texto() == null ? "" : dados.texto().trim();
        if (texto.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escreva o texto da avaliação.");
        }
        if (texto.length() > 2000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A avaliação deve ter no máximo 2000 caracteres.");
        }

        AvaliacaoConteudo avaliacao = new AvaliacaoConteudo();
        avaliacao.setId(UUID.randomUUID().toString());
        avaliacao.setAutorId(usuario.getId());
        avaliacao.setAutor(nomeDoUsuario(usuario));
        avaliacao.setHandle(handleDoUsuario(usuario));
        avaliacao.setAvatar(usuario.getAvatarUrl() == null ? "" : usuario.getAvatarUrl());
        avaliacao.setNota(Math.round(nota * 10.0) / 10.0);
        avaliacao.setTexto(texto);
        avaliacao.setCurtidas(0);
        avaliacao.setSatirica(Boolean.TRUE.equals(dados.satirica()));
        avaliacao.setCriadoEm(LocalDateTime.now());

        List<AvaliacaoConteudo> lista = new ArrayList<>(avaliacoes(conteudo));
        lista.add(0, avaliacao);
        conteudo.setAvaliacoesConteudo(lista);

        // Avaliações marcadas como meme não entram no cálculo da nota do jogo.
        if (!Boolean.TRUE.equals(avaliacao.getSatirica())) {
            aplicarNotaAoCriar(conteudo, avaliacao.getNota());
        }

        conteudoRepository.save(conteudo);
        return avaliacao;
    }

    @DeleteMapping("/{id}/avaliacoes/{avaliacaoId}")
    public ResponseEntity<Void> excluirAvaliacao(@PathVariable String id,
                                                 @PathVariable String avaliacaoId,
                                                 @RequestParam(required = false) String usuarioId) {
        Conteudo conteudo = exigirConteudo(id);
        AvaliacaoConteudo avaliacao = exigirAvaliacao(conteudo, avaliacaoId);

        if (usuarioId == null || !usuarioId.equals(avaliacao.getAutorId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Você só pode excluir a sua avaliação.");
        }

        List<AvaliacaoConteudo> lista = new ArrayList<>(avaliacoes(conteudo));
        lista.remove(avaliacao);
        conteudo.setAvaliacoesConteudo(lista);
        if (!Boolean.TRUE.equals(avaliacao.getSatirica())) {
            aplicarNotaAoRemover(conteudo, avaliacao.getNota());
        }
        conteudoRepository.save(conteudo);

        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/avaliacoes/{avaliacaoId}")
    public AvaliacaoConteudo editarAvaliacao(@PathVariable String id,
                                             @PathVariable String avaliacaoId,
                                             @RequestBody EditarAvaliacaoDTO dados) {
        Conteudo conteudo = exigirConteudo(id);
        AvaliacaoConteudo avaliacao = exigirAvaliacao(conteudo, avaliacaoId);
        Usuario usuario = exigirUsuario(dados == null ? null : dados.usuarioId());

        if (!usuario.getId().equals(avaliacao.getAutorId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Você só pode editar a sua avaliação.");
        }

        double notaAntiga = avaliacao.getNota() == null ? 0.0 : avaliacao.getNota();
        double notaNova = notaAntiga;
        boolean eraSatirica = Boolean.TRUE.equals(avaliacao.getSatirica());

        if (dados.nota() != null) {
            double informada = dados.nota();
            if (!Double.isFinite(informada) || informada < 1 || informada > 5) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "A nota deve ficar entre 1 e 5 estrelas.");
            }
            notaNova = Math.round(informada * 10.0) / 10.0;
        }

        if (dados.texto() != null) {
            String texto = dados.texto().trim();
            if (texto.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escreva o texto da avaliação.");
            }
            if (texto.length() > 2000) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "A avaliação deve ter no máximo 2000 caracteres.");
            }
            avaliacao.setTexto(texto);
        }

        if (dados.satirica() != null) {
            avaliacao.setSatirica(dados.satirica());
        }

        avaliacao.setNota(notaNova);
        boolean agoraSatirica = Boolean.TRUE.equals(avaliacao.getSatirica());

        // Só avaliações válidas (não meme) entram na nota do jogo.
        if (!eraSatirica && agoraSatirica) {
            aplicarNotaAoRemover(conteudo, notaAntiga);
        } else if (eraSatirica && !agoraSatirica) {
            aplicarNotaAoCriar(conteudo, notaNova);
        } else if (!eraSatirica && !agoraSatirica && notaNova != notaAntiga) {
            aplicarNotaAoEditar(conteudo, notaAntiga, notaNova);
        }

        conteudoRepository.save(conteudo);
        return avaliacao;
    }

    @PostMapping("/{id}/avaliacoes/{avaliacaoId}/votar")
    public AvaliacaoConteudo votarAvaliacao(@PathVariable String id,
                                            @PathVariable String avaliacaoId,
                                            @RequestBody VotarAvaliacaoDTO dados) {
        Conteudo conteudo = exigirConteudo(id);
        AvaliacaoConteudo avaliacao = exigirAvaliacao(conteudo, avaliacaoId);
        Usuario usuario = exigirUsuario(dados == null ? null : dados.usuarioId());

        String voto = dados.voto() == null ? "" : dados.voto().trim().toLowerCase();
        if (!voto.equals("cima") && !voto.equals("baixo")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Voto inválido.");
        }

        List<String> cima = listaSegura(avaliacao.getVotosCima());
        List<String> baixo = listaSegura(avaliacao.getVotosBaixo());
        boolean jaVotouCima = cima.contains(usuario.getId());
        boolean jaVotouBaixo = baixo.contains(usuario.getId());

        cima.remove(usuario.getId());
        baixo.remove(usuario.getId());

        if (voto.equals("cima") && !jaVotouCima) {
            cima.add(usuario.getId());
        } else if (voto.equals("baixo") && !jaVotouBaixo) {
            baixo.add(usuario.getId());
        }

        avaliacao.setVotosCima(cima);
        avaliacao.setVotosBaixo(baixo);
        avaliacao.setCurtidas(cima.size());

        conteudoRepository.save(conteudo);
        return avaliacao;
    }

    @PostMapping("/{id}/avaliacoes/{avaliacaoId}/denunciar")
    public DenunciaResultado denunciarAvaliacao(@PathVariable String id,
                                                @PathVariable String avaliacaoId,
                                                @RequestBody DenunciarAvaliacaoDTO dados) {
        Conteudo conteudo = exigirConteudo(id);
        AvaliacaoConteudo avaliacao = exigirAvaliacao(conteudo, avaliacaoId);
        Usuario usuario = exigirUsuario(dados == null ? null : dados.usuarioId());

        if (usuario.getId().equals(avaliacao.getAutorId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Você não pode denunciar a sua própria avaliação.");
        }

        List<String> denunciantes = listaSegura(avaliacao.getDenunciantes());
        if (!denunciantes.contains(usuario.getId())) {
            denunciantes.add(usuario.getId());
            avaliacao.setDenunciantes(denunciantes);
        }

        int total = denunciantes.size();
        if (total >= DENUNCIAS_PARA_REMOVER) {
            List<AvaliacaoConteudo> lista = new ArrayList<>(avaliacoes(conteudo));
            lista.remove(avaliacao);
            conteudo.setAvaliacoesConteudo(lista);
            if (!Boolean.TRUE.equals(avaliacao.getSatirica())) {
                aplicarNotaAoRemover(conteudo, avaliacao.getNota());
            }
            conteudoRepository.save(conteudo);
            return new DenunciaResultado(true, total);
        }

        conteudoRepository.save(conteudo);
        return new DenunciaResultado(false, total);
    }

    // --------------------------------------------------------------- comentários

    @GetMapping("/{id}/comentarios")
    public List<ComentarioConteudo> listarComentarios(@PathVariable String id) {
        Conteudo conteudo = exigirConteudo(id);
        return conteudo.getComentarios() == null ? List.of() : conteudo.getComentarios();
    }

    @PostMapping("/{id}/comentarios")
    public ComentarioConteudo criarComentario(@PathVariable String id,
                                              @RequestBody ComentarioDTO dados) {
        Conteudo conteudo = exigirConteudoPermitindoComentario(id);
        Usuario usuario = exigirUsuario(dados == null ? null : dados.usuarioId());
        String texto = validarTextoComentario(dados.texto());

        ComentarioConteudo comentario = novoComentario(usuario, texto);

        if (dados.respondendoA() != null && !dados.respondendoA().isBlank()) {
            ComentarioConteudo pai = acharComentario(conteudo.getComentarios(), dados.respondendoA().trim())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Comentário não encontrado."));

            List<ComentarioConteudo> respostas = pai.getRespostas() == null
                    ? new ArrayList<>()
                    : new ArrayList<>(pai.getRespostas());
            respostas.add(comentario);
            pai.setRespostas(respostas);
        } else {
            List<ComentarioConteudo> lista = conteudo.getComentarios() == null
                    ? new ArrayList<>()
                    : new ArrayList<>(conteudo.getComentarios());
            lista.add(comentario);
            conteudo.setComentarios(lista);
        }

        conteudoRepository.save(conteudo);
        return comentario;
    }

    @PatchMapping("/{id}/comentarios/{comentarioId}")
    public ComentarioConteudo editarComentario(@PathVariable String id,
                                               @PathVariable String comentarioId,
                                               @RequestBody EditarComentarioDTO dados) {
        Conteudo conteudo = exigirConteudo(id);
        ComentarioConteudo comentario = exigirComentario(conteudo, comentarioId);
        Usuario usuario = exigirUsuario(dados == null ? null : dados.usuarioId());

        if (!usuario.getId().equals(comentario.getAutorId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Você só pode editar o seu comentário.");
        }

        comentario.setTexto(validarTextoComentario(dados.texto()));
        comentario.setEditado(true);
        conteudoRepository.save(conteudo);
        return comentario;
    }

    @DeleteMapping("/{id}/comentarios/{comentarioId}")
    public ResponseEntity<Void> excluirComentario(@PathVariable String id,
                                                  @PathVariable String comentarioId,
                                                  @RequestParam(required = false) String usuarioId) {
        Conteudo conteudo = exigirConteudo(id);
        ComentarioConteudo comentario = exigirComentario(conteudo, comentarioId);

        if (usuarioId == null || !usuarioId.equals(comentario.getAutorId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Você só pode excluir o seu comentário.");
        }

        List<ComentarioConteudo> lista = conteudo.getComentarios() == null
                ? new ArrayList<>()
                : new ArrayList<>(conteudo.getComentarios());
        removerComentario(lista, comentarioId);
        conteudo.setComentarios(lista);

        conteudoRepository.save(conteudo);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/comentarios/{comentarioId}/curtir")
    public ComentarioConteudo curtirComentario(@PathVariable String id,
                                               @PathVariable String comentarioId,
                                               @RequestBody CurtirComentarioDTO dados) {
        Conteudo conteudo = exigirConteudo(id);
        ComentarioConteudo comentario = exigirComentario(conteudo, comentarioId);
        Usuario usuario = exigirUsuario(dados == null ? null : dados.usuarioId());

        List<String> curtidoPor = listaSegura(comentario.getCurtidoPor());
        int base = comentario.getCurtidasBase() == null ? 0 : Math.max(0, comentario.getCurtidasBase());

        // Primeira interação em comentários antigos: preserva o contador do seed.
        if (curtidoPor.isEmpty() && base == 0
                && comentario.getCurtidas() != null && comentario.getCurtidas() > 0) {
            base = comentario.getCurtidas();
        }

        if (curtidoPor.contains(usuario.getId())) {
            curtidoPor.remove(usuario.getId());
        } else {
            curtidoPor.add(usuario.getId());
        }

        comentario.setCurtidoPor(curtidoPor);
        comentario.setCurtidasBase(base);
        comentario.setCurtidas(base + curtidoPor.size());

        conteudoRepository.save(conteudo);
        return comentario;
    }

    // ------------------------------------------------------------------ helpers

    private Conteudo exigirConteudo(String id) {
        return conteudoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Conteúdo não encontrado."));
    }

    private Conteudo exigirConteudoPermitindoComentario(String id) {
        Conteudo conteudo = exigirConteudo(id);
        if (conteudo.getTipo() == TipoConteudo.COMUNIDADE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Use a página da comunidade para publicar comentários.");
        }
        return conteudo;
    }

    private Usuario exigirUsuario(String usuarioId) {
        if (usuarioId == null || usuarioId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Entre na sua conta para interagir.");
        }
        return usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuário não encontrado."));
    }

    private String validarTextoComentario(String texto) {
        String valor = texto == null ? "" : texto.trim();
        if (valor.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escreva um comentário.");
        }
        if (valor.length() > 1000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O comentário deve ter no máximo 1000 caracteres.");
        }
        return valor;
    }

    private ComentarioConteudo novoComentario(Usuario usuario, String texto) {
        ComentarioConteudo comentario = new ComentarioConteudo();
        comentario.setId(UUID.randomUUID().toString());
        comentario.setAutorId(usuario.getId());
        comentario.setAutor(nomeDoUsuario(usuario));
        comentario.setHandle(handleDoUsuario(usuario));
        comentario.setAvatar(usuario.getAvatarUrl() == null ? "" : usuario.getAvatarUrl());
        comentario.setTexto(texto);
        comentario.setCurtidas(0);
        comentario.setCurtidasBase(0);
        comentario.setEditado(false);
        comentario.setCriadoEm(LocalDate.now());
        comentario.setRespostas(new ArrayList<>());
        comentario.setCurtidoPor(new ArrayList<>());
        return comentario;
    }

    private String nomeDoUsuario(Usuario usuario) {
        String nome = usuario.getNomeExibicao() == null ? "" : usuario.getNomeExibicao().trim();
        if (!nome.isBlank()) return nome;

        String username = usuario.getUsername() == null ? "" : usuario.getUsername().trim();
        if (!username.isBlank()) return username;

        return usuario.getLogin() == null ? "Usuário Huby" : usuario.getLogin();
    }

    private String handleDoUsuario(Usuario usuario) {
        String username = usuario.getUsername() == null ? "" : usuario.getUsername().trim().replaceFirst("^@", "");
        if (username.isBlank() && usuario.getLogin() != null) {
            username = usuario.getLogin().split("@")[0];
        }
        username = username.replaceAll("[^a-zA-Z0-9._]", "");
        return username.isBlank() ? "@huby" : "@" + username;
    }

    private List<AvaliacaoConteudo> avaliacoes(Conteudo conteudo) {
        if (conteudo.getAvaliacoesConteudo() == null) {
            conteudo.setAvaliacoesConteudo(new ArrayList<>());
        }
        return conteudo.getAvaliacoesConteudo();
    }

    private AvaliacaoConteudo exigirAvaliacao(Conteudo conteudo, String avaliacaoId) {
        return avaliacoes(conteudo).stream()
                .filter(avaliacao -> avaliacao.getId().equals(avaliacaoId))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Avaliação não encontrada."));
    }

    private ComentarioConteudo exigirComentario(Conteudo conteudo, String comentarioId) {
        return acharComentario(conteudo.getComentarios(), comentarioId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Comentário não encontrado."));
    }

    private Optional<ComentarioConteudo> acharComentario(List<ComentarioConteudo> lista, String id) {
        if (lista == null) return Optional.empty();

        for (ComentarioConteudo comentario : lista) {
            if (id.equals(comentario.getId())) return Optional.of(comentario);

            Optional<ComentarioConteudo> resposta = acharComentario(comentario.getRespostas(), id);
            if (resposta.isPresent()) return resposta;
        }

        return Optional.empty();
    }

    private boolean removerComentario(List<ComentarioConteudo> lista, String id) {
        if (lista == null) return false;

        for (int indice = 0; indice < lista.size(); indice++) {
            ComentarioConteudo comentario = lista.get(indice);

            if (id.equals(comentario.getId())) {
                lista.remove(indice);
                return true;
            }

            if (comentario.getRespostas() != null && !comentario.getRespostas().isEmpty()) {
                List<ComentarioConteudo> respostas = new ArrayList<>(comentario.getRespostas());
                if (removerComentario(respostas, id)) {
                    comentario.setRespostas(respostas);
                    return true;
                }
            }
        }

        return false;
    }

    private List<String> listaSegura(List<String> lista) {
        return lista == null ? new ArrayList<>() : new ArrayList<>(lista);
    }

    private void aplicarNotaAoCriar(Conteudo conteudo, double nota) {
        int total = conteudo.getAvaliacoes() == null ? 0 : Math.max(0, conteudo.getAvaliacoes());
        double mediaAtual = conteudo.getNota() == null ? 0.0 : conteudo.getNota();

        double novaMedia = total <= 0 ? nota : (mediaAtual * total + nota) / (total + 1);
        conteudo.setAvaliacoes(total + 1);
        conteudo.setNota(arredondarNota(novaMedia));
    }

    private void aplicarNotaAoEditar(Conteudo conteudo, double notaAntiga, double notaNova) {
        int total = conteudo.getAvaliacoes() == null ? 0 : Math.max(0, conteudo.getAvaliacoes());
        if (total <= 0) return;

        double mediaAtual = conteudo.getNota() == null ? 0.0 : conteudo.getNota();
        double novaMedia = (mediaAtual * total - notaAntiga + notaNova) / total;
        conteudo.setNota(arredondarNota(novaMedia));
    }

    private void aplicarNotaAoRemover(Conteudo conteudo, double nota) {
        int total = conteudo.getAvaliacoes() == null ? 0 : Math.max(0, conteudo.getAvaliacoes());
        double mediaAtual = conteudo.getNota() == null ? 0.0 : conteudo.getNota();
        int restante = Math.max(0, total - 1);

        double novaMedia = restante <= 0 ? 0.0 : (mediaAtual * total - nota) / restante;
        conteudo.setAvaliacoes(restante);
        conteudo.setNota(arredondarNota(novaMedia));
    }

    private double arredondarNota(double valor) {
        double limitado = Math.max(0.0, Math.min(5.0, valor));
        return Math.round(limitado * 10.0) / 10.0;
    }
}
