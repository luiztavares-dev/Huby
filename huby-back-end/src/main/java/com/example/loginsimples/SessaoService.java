package com.example.loginsimples;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

@Service
public class SessaoService {

    private static final SecureRandom ALEATORIO = new SecureRandom();
    private static final int VALIDADE_DIAS = 30;

    private final SessaoRepository sessaoRepository;
    private final UsuarioRepository usuarioRepository;

    public SessaoService(SessaoRepository sessaoRepository, UsuarioRepository usuarioRepository) {
        this.sessaoRepository = sessaoRepository;
        this.usuarioRepository = usuarioRepository;
    }

    public record SessaoEmitida(String token, LocalDateTime expiraEm) {
    }

    public SessaoEmitida emitir(Usuario usuario) {
        byte[] bytes = new byte[32];
        ALEATORIO.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        LocalDateTime agora = LocalDateTime.now();
        Sessao sessao = new Sessao();
        sessao.setTokenHash(hash(token));
        sessao.setUsuarioId(usuario.getId());
        sessao.setCriadoEm(agora);
        sessao.setExpiraEm(agora.plusDays(VALIDADE_DIAS));
        sessaoRepository.save(sessao);

        return new SessaoEmitida(token, sessao.getExpiraEm());
    }

    public Usuario autenticar(String authorization) {
        if (authorization == null || authorization.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Faça login para excluir o conteúdo.");
        }

        String[] partes = authorization.trim().split("\\s+", 2);
        if (partes.length != 2 || !partes[0].equalsIgnoreCase("Bearer") || partes[1].isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sessão inválida ou expirada.");
        }

        String token = partes[1];
        Optional<Sessao> sessao = sessaoRepository.findByTokenHashAndExpiraEmAfter(hash(token), LocalDateTime.now());
        if (sessao.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sessão inválida ou expirada.");
        }

        Usuario usuario = usuarioRepository.findById(sessao.get().getUsuarioId()).orElse(null);
        if (usuario == null) {
            sessaoRepository.delete(sessao.get());
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sessão inválida ou expirada.");
        }
        return usuario;
    }

    private String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
