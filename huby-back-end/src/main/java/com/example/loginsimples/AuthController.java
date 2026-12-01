package com.example.loginsimples;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import org.mindrot.jbcrypt.BCrypt;
import org.springframework.web.client.RestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.Optional;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api")
public class AuthController {

    @Autowired
    private UsuarioRepository repository;

    @Autowired
    private SessaoService sessaoService;

    @Autowired
    private ConteudoRepository conteudoRepository;

    @Autowired
    private EquipeRepository equipeRepository;

    @Autowired
    private EventoService eventoService;

    public record AtividadesPerfilDTO(List<Conteudo> criados,
                                      List<Conteudo> publicados,
                                      List<Conteudo> participados) {
    }

    /** Comentário feito pelo usuário, com o conteúdo em que ele foi publicado. */
    public record InteracaoComentarioDTO(String id, String texto, Integer curtidas, Boolean editado,
                                         String criadoEm, int respostas, String conteudoId,
                                         String conteudoTitulo, TipoConteudo conteudoTipo,
                                         String conteudoImagem) {
    }

    /** Avaliação (review) feita pelo usuário, com o jogo avaliado. */
    public record InteracaoAvaliacaoDTO(String id, Double nota, String texto, Integer curtidas,
                                        Boolean satirica, String criadoEm, int votosCima, int votosBaixo,
                                        String conteudoId, String conteudoTitulo,
                                        TipoConteudo conteudoTipo, String conteudoImagem) {
    }

    public record InteracoesPerfilDTO(List<InteracaoComentarioDTO> comentarios,
                                      List<InteracaoAvaliacaoDTO> avaliacoes) {
    }

    public record RespostaAutenticacao(Usuario usuario, String token, LocalDateTime expiraEm) {
    }

    private ResponseEntity<RespostaAutenticacao> respostaAutenticada(Usuario usuario) {
        SessaoService.SessaoEmitida sessao = sessaoService.emitir(usuario);
        return ResponseEntity.ok(new RespostaAutenticacao(usuario, sessao.token(), sessao.expiraEm()));
    }

    @PostMapping("/registrar")
    public ResponseEntity<?> registrar(@RequestBody Usuario novoUsuario) {
        if (repository.findByLogin(novoUsuario.getLogin()) != null) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body("Erro: Esse e-mail já está em uso!");
        }

        String senhaCriptografada = BCrypt.hashpw(novoUsuario.getSenha(), BCrypt.gensalt());
        novoUsuario.setSenha(senhaCriptografada);

        Usuario salvo = repository.save(novoUsuario);
        return respostaAutenticada(salvo);
    }

   
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Usuario dadosLogin) {
        Usuario usuarioNoBanco = repository.findByLogin(dadosLogin.getLogin());
        
        if (usuarioNoBanco != null && BCrypt.checkpw(dadosLogin.getSenha(), usuarioNoBanco.getSenha())) {
            return respostaAutenticada(usuarioNoBanco);
        }
        
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Erro: Login ou senha incorretos.");
    }

   
    @PostMapping("/google")
    public ResponseEntity<?> loginComGoogle(@RequestBody Map<String, String> payload) {
        String tokenGoogle = payload.get("token");
        if (tokenGoogle == null) return ResponseEntity.badRequest().body("Erro: Token não fornecido.");

        try {
            RestTemplate restTemplate = new RestTemplate();
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(tokenGoogle);
            ResponseEntity<Map> response = restTemplate.exchange(
                    "https://www.googleapis.com/oauth2/v3/userinfo",
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    Map.class);
            
            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                Map<String, Object> body = response.getBody();
                String email = (String) body.get("email");
                String nome = (String) body.get("name");
                String fotoGoogle = (String) body.get("picture"); 

                Usuario usuarioNoBanco = repository.findByLogin(email);

                if (usuarioNoBanco == null) {
                    usuarioNoBanco = new Usuario();
                    usuarioNoBanco.setLogin(email);
                    usuarioNoBanco.setNomeExibicao(nome != null ? nome : email.split("@")[0]);
                    usuarioNoBanco.setUsername(email.split("@")[0].toLowerCase().replaceAll("[^a-z0-9]", ""));
                    
                    
                    if (fotoGoogle != null) {
                        usuarioNoBanco.setAvatarUrl(fotoGoogle);
                    }
                    
                    String senhaAleatoria = UUID.randomUUID().toString();
                    usuarioNoBanco.setSenha(BCrypt.hashpw(senhaAleatoria, BCrypt.gensalt()));
                    usuarioNoBanco = repository.save(usuarioNoBanco);
                }
                return respostaAutenticada(usuarioNoBanco);
            }
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Erro: Token do Google inválido.");
        }
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("Erro na autenticação com Google.");
    }


    @GetMapping("/perfil/{id}")
    public ResponseEntity<?> buscarPerfil(@PathVariable String id) {
        Optional<Usuario> opt = repository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("Erro: Usuário não encontrado.");
        }
        return ResponseEntity.ok(opt.get());
    }


    @GetMapping("/perfil/{id}/atividades")
    public ResponseEntity<?> buscarAtividades(@PathVariable String id) {
        Optional<Usuario> opt = repository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("mensagem", "Usuário não encontrado."));
        }

        Usuario usuario = opt.get();
        List<Conteudo> criados = conteudoRepository.findByCriadorIdAndTipoInOrderByDataPublicacaoDesc(
                id, List.of(TipoConteudo.EVENTO, TipoConteudo.GAME_JAM));
        List<Conteudo> publicados = conteudoRepository.findByCriadorIdAndTipoOrderByDataPublicacaoDesc(
                id, TipoConteudo.JOGO);

        String username = usuario.getUsername() == null ? "" : usuario.getUsername().trim();
        List<Equipe> equipes = new ArrayList<>(equipeRepository.findByLiderId(id));
        if (!username.isEmpty()) {
            equipes.addAll(equipeRepository.findByIntegrantesNomeUsuarioIgnoreCase(username));
        }

        Set<String> eventosIds = new LinkedHashSet<>();
        for (Equipe equipe : equipes) {
            if (equipe == null || !participacaoConfirmada(equipe, id, username)) continue;

            String eventoId = equipe.getEventoId();
            if (eventoId != null && !eventoId.isBlank()) {
                eventosIds.add(eventoId);
            }
        }

        List<Conteudo> participados = eventosIds.isEmpty()
                ? List.of()
                : conteudoRepository.findAllById(eventosIds).stream()
                        .filter(conteudo -> conteudo.getTipo() == TipoConteudo.GAME_JAM)
                        .sorted(Comparator.comparing(
                                (Conteudo conteudo) -> conteudo.getDataInicio() != null
                                        ? conteudo.getDataInicio() : conteudo.getDataPublicacao(),
                                Comparator.nullsLast(Comparator.reverseOrder())))
                        .toList();

        return ResponseEntity.ok(new AtividadesPerfilDTO(
                eventoService.apresentar(criados), publicados, eventoService.apresentar(participados)));
    }

    /** Comentários e avaliações publicados pelo usuário em jogos, eventos e game jams. */
    @GetMapping("/perfil/{id}/interacoes")
    public ResponseEntity<?> buscarInteracoes(@PathVariable String id) {
        if (!repository.existsById(id)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("mensagem", "Usuário não encontrado."));
        }

        List<InteracaoComentarioDTO> comentarios = new ArrayList<>();
        List<InteracaoAvaliacaoDTO> avaliacoes = new ArrayList<>();

        for (Conteudo conteudo : conteudoRepository.findAll()) {
            // Publicações de comunidade são fórum, não comentários de conteúdo.
            if (conteudo.getTipo() == null || conteudo.getTipo() == TipoConteudo.COMUNIDADE) continue;

            coletarComentariosDoUsuario(conteudo, conteudo.getComentarios(), id, comentarios);
            coletarAvaliacoesDoUsuario(conteudo, id, avaliacoes);
        }

        comentarios.sort(Comparator.comparing(InteracaoComentarioDTO::criadoEm,
                Comparator.nullsLast(Comparator.reverseOrder())));
        avaliacoes.sort(Comparator.comparing(InteracaoAvaliacaoDTO::criadoEm,
                Comparator.nullsLast(Comparator.reverseOrder())));

        return ResponseEntity.ok(new InteracoesPerfilDTO(comentarios, avaliacoes));
    }

    private void coletarComentariosDoUsuario(Conteudo conteudo, List<ComentarioConteudo> lista,
                                             String usuarioId, List<InteracaoComentarioDTO> destino) {
        if (lista == null) return;

        for (ComentarioConteudo comentario : lista) {
            if (comentario == null) continue;

            if (usuarioId.equals(comentario.getAutorId())) {
                int respostas = comentario.getRespostas() == null ? 0 : comentario.getRespostas().size();
                destino.add(new InteracaoComentarioDTO(
                        comentario.getId(),
                        comentario.getTexto(),
                        comentario.getCurtidas(),
                        comentario.getEditado(),
                        comentario.getCriadoEm() == null ? null : comentario.getCriadoEm().toString(),
                        respostas,
                        conteudo.getId(),
                        conteudo.getTitulo(),
                        conteudo.getTipo(),
                        conteudo.getImagem()));
            }

            coletarComentariosDoUsuario(conteudo, comentario.getRespostas(), usuarioId, destino);
        }
    }

    private void coletarAvaliacoesDoUsuario(Conteudo conteudo, String usuarioId,
                                            List<InteracaoAvaliacaoDTO> destino) {
        if (conteudo.getAvaliacoesConteudo() == null) return;

        for (AvaliacaoConteudo avaliacao : conteudo.getAvaliacoesConteudo()) {
            if (avaliacao == null || !usuarioId.equals(avaliacao.getAutorId())) continue;

            destino.add(new InteracaoAvaliacaoDTO(
                    avaliacao.getId(),
                    avaliacao.getNota(),
                    avaliacao.getTexto(),
                    avaliacao.getCurtidas(),
                    avaliacao.getSatirica(),
                    avaliacao.getCriadoEm() == null ? null : avaliacao.getCriadoEm().toString(),
                    avaliacao.getVotosCima() == null ? 0 : avaliacao.getVotosCima().size(),
                    avaliacao.getVotosBaixo() == null ? 0 : avaliacao.getVotosBaixo().size(),
                    conteudo.getId(),
                    conteudo.getTitulo(),
                    conteudo.getTipo(),
                    conteudo.getImagem()));
        }
    }

    private boolean participacaoConfirmada(Equipe equipe, String usuarioId, String username) {
        if (usuarioId.equals(equipe.getLiderId())) {
            return true;
        }
        if (username.isEmpty() || equipe.getIntegrantes() == null) {
            return false;
        }

        return equipe.getIntegrantes().stream().anyMatch(integrante -> integrante != null
                && integrante.getNomeUsuario() != null
                && integrante.getNomeUsuario().trim().equalsIgnoreCase(username)
                && "CONFIRMADO".equals(integrante.getStatus()));
    }


    @PutMapping("/perfil/{id}")
    public ResponseEntity<?> atualizarPerfil(@PathVariable String id, @RequestBody Usuario dadosAtualizados) {
        Optional<Usuario> opt = repository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("Erro: Usuário não encontrado.");
        }

        Usuario u = opt.get();
        if (dadosAtualizados.getNomeExibicao() != null) u.setNomeExibicao(dadosAtualizados.getNomeExibicao());
        if (dadosAtualizados.getUsername() != null) u.setUsername(dadosAtualizados.getUsername());
        if (dadosAtualizados.getBio() != null) u.setBio(dadosAtualizados.getBio());
        if (dadosAtualizados.getAvatarUrl() != null) u.setAvatarUrl(dadosAtualizados.getAvatarUrl());
        if (dadosAtualizados.getBannerUrl() != null) u.setBannerUrl(dadosAtualizados.getBannerUrl());
        
        if (dadosAtualizados.getInstagram() != null) u.setInstagram(dadosAtualizados.getInstagram());
        if (dadosAtualizados.getDiscord() != null) u.setDiscord(dadosAtualizados.getDiscord());
        if (dadosAtualizados.getTwitter() != null) u.setTwitter(dadosAtualizados.getTwitter());
        if (dadosAtualizados.getTiktok() != null) u.setTiktok(dadosAtualizados.getTiktok());
        if (dadosAtualizados.getSteam() != null) u.setSteam(dadosAtualizados.getSteam());
        if (dadosAtualizados.getItchIo() != null) u.setItchIo(dadosAtualizados.getItchIo());

        repository.save(u);
        return ResponseEntity.ok(u);
    }

    @GetMapping("/usuarios")
    public ResponseEntity<List<Usuario>> listarUsuarios() {
        return ResponseEntity.ok(repository.findAll());
    }

    @PostMapping("/perfil/{id}/seguir/{alvoId}")
    public ResponseEntity<?> alternarSeguir(@PathVariable String id, @PathVariable String alvoId) {
        if (id.equals(alvoId)) {
            return ResponseEntity.badRequest().body("Você não pode seguir a si mesmo.");
        }

        Optional<Usuario> optEu = repository.findById(id);
        Optional<Usuario> optAlvo = repository.findById(alvoId);

        if (optEu.isEmpty() || optAlvo.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("Usuário não encontrado.");
        }

        Usuario eu = optEu.get();
        Usuario alvo = optAlvo.get();

        if (eu.getSeguindo() == null) eu.setSeguindo(new ArrayList<>());
        if (alvo.getSeguidores() == null) alvo.setSeguidores(new ArrayList<>());

        if (eu.getSeguindo().contains(alvoId)) {
            eu.getSeguindo().remove(alvoId);
            alvo.getSeguidores().remove(id);
        } else {
            eu.getSeguindo().add(alvoId);
            if (!alvo.getSeguidores().contains(id)) {
                alvo.getSeguidores().add(id);
            }
        }

        repository.save(alvo);
        Usuario euAtualizado = repository.save(eu);

        return ResponseEntity.ok(euAtualizado);
    }

    @GetMapping("/perfil/{id}/compras")
    public ResponseEntity<List<String>> buscarCompras(@PathVariable String id) {
        Optional<Usuario> opt = repository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(List.of());
        }
        return ResponseEntity.ok(opt.get().getComprasIds() == null
                ? List.of() : opt.get().getComprasIds());
    }

    @PostMapping("/perfil/{id}/compras/{jogoId}")
    public ResponseEntity<?> comprarJogo(@PathVariable String id, @PathVariable String jogoId) {
        Optional<Usuario> opt = repository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("Usuário não encontrado.");
        }

        Optional<Conteudo> optJogo = conteudoRepository.findById(jogoId);
        if (optJogo.isEmpty() || optJogo.get().getTipo() != TipoConteudo.JOGO) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("Jogo não encontrado.");
        }

        Conteudo jogo = optJogo.get();
        if (jogo.getPreco() == null || jogo.getPreco() <= 0) {
            return ResponseEntity.badRequest().body("Este jogo é gratuito e pode ser salvo na biblioteca.");
        }

        Usuario usuario = opt.get();
        if (usuario.getComprasIds() == null) usuario.setComprasIds(new ArrayList<>());
        if (!usuario.getComprasIds().contains(jogoId)) usuario.getComprasIds().add(jogoId);

        if (usuario.getBibliotecaIds() == null) usuario.setBibliotecaIds(new ArrayList<>());
        if (!usuario.getBibliotecaIds().contains(jogoId)) usuario.getBibliotecaIds().add(jogoId);

        return ResponseEntity.ok(repository.save(usuario));
    }

    @GetMapping("/perfil/{id}/biblioteca")
    public ResponseEntity<List<String>> buscarBiblioteca(@PathVariable String id) {
        Optional<Usuario> opt = repository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(List.of());
        }
        return ResponseEntity.ok(opt.get().getBibliotecaIds() == null
                ? List.of() : opt.get().getBibliotecaIds());
    }

    @PostMapping("/perfil/{id}/biblioteca/{jogoId}")
    public ResponseEntity<?> adicionarBiblioteca(@PathVariable String id, @PathVariable String jogoId) {
        Optional<Usuario> opt = repository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("Usuário não encontrado.");
        }
        Usuario usuario = opt.get();
        if (usuario.getBibliotecaIds() == null) usuario.setBibliotecaIds(new ArrayList<>());
        if (!usuario.getBibliotecaIds().contains(jogoId)) usuario.getBibliotecaIds().add(jogoId);
        return ResponseEntity.ok(repository.save(usuario));
    }

    @DeleteMapping("/perfil/{id}/biblioteca/{jogoId}")
    public ResponseEntity<?> removerBiblioteca(@PathVariable String id, @PathVariable String jogoId) {
        Optional<Usuario> opt = repository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("Usuário não encontrado.");
        }
        Usuario usuario = opt.get();
        if (usuario.getBibliotecaIds() == null) usuario.setBibliotecaIds(new ArrayList<>());
        usuario.getBibliotecaIds().remove(jogoId);
        return ResponseEntity.ok(repository.save(usuario));
    }

    @PutMapping("/perfil/{alvoId}/verificar")
    public ResponseEntity<?> alternarVerificacao(
            @PathVariable String alvoId,
            @RequestParam String adminId) {

        Optional<Usuario> optAdmin = repository.findById(adminId);
        if (optAdmin.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Admin não encontrado.");
        }

        Usuario admin = optAdmin.get();
        if (admin.getLogin() == null || !admin.getLogin().equalsIgnoreCase("huby.oficial@gmail.com")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Apenas a conta oficial pode verificar perfis.");
        }

        Optional<Usuario> optAlvo = repository.findById(alvoId);
        if (optAlvo.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("Perfil não encontrado.");
        }

        Usuario alvo = optAlvo.get();
        alvo.setVerificado(!alvo.isVerificado());
        Usuario salvo = repository.save(alvo);

        return ResponseEntity.ok(salvo);
    }
}