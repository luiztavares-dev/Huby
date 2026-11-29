package com.example.loginsimples;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ExclusaoConteudoServiceTest {

    private static final String AUTHORIZATION = "Bearer token-de-sessao";

    @Mock
    private SessaoService sessaoService;

    @Mock
    private ConteudoRepository conteudoRepository;

    @Mock
    private EquipeRepository equipeRepository;

    @Mock
    private MongoTemplate mongoTemplate;

    @InjectMocks
    private ExclusaoConteudoService service;

    private Usuario usuario;

    @BeforeEach
    void prepararUsuario() {
        usuario = new Usuario();
        usuario.setId("usuario-1");
    }

    @Test
    void rejeitaSessaoInvalidaSemConsultarConteudo() {
        when(sessaoService.autenticar(AUTHORIZATION)).thenThrow(
                new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sessão inválida ou expirada."));

        ResponseStatusException erro = assertThrows(ResponseStatusException.class,
                () -> service.excluirJogo("jogo-1", AUTHORIZATION));

        assertEquals(HttpStatus.UNAUTHORIZED, erro.getStatusCode());
        verifyNoInteractions(conteudoRepository, equipeRepository, mongoTemplate);
    }

    @Test
    void rejeitaConteudoDeOutroUsuario() {
        Conteudo jogo = conteudo("jogo-1", TipoConteudo.JOGO, "outro-usuario");
        autenticar(jogo);

        ResponseStatusException erro = assertThrows(ResponseStatusException.class,
                () -> service.excluirJogo("jogo-1", AUTHORIZATION));

        assertEquals(HttpStatus.FORBIDDEN, erro.getStatusCode());
        verifyNoInteractions(equipeRepository, mongoTemplate);
        verify(conteudoRepository, never()).delete(any(Conteudo.class));
    }

    @Test
    void rejeitaTipoIncompativel() {
        Conteudo evento = conteudo("evento-1", TipoConteudo.EVENTO, "usuario-1");
        autenticar(evento);

        ResponseStatusException erro = assertThrows(ResponseStatusException.class,
                () -> service.excluirJogo("evento-1", AUTHORIZATION));

        assertEquals(HttpStatus.NOT_FOUND, erro.getStatusCode());
        verifyNoInteractions(equipeRepository, mongoTemplate);
        verify(conteudoRepository, never()).delete(any(Conteudo.class));
    }

    @Test
    void excluiJogoELimpaReferencias() {
        Conteudo jogo = conteudo("jogo-1", TipoConteudo.JOGO, "usuario-1");
        autenticar(jogo);

        service.excluirJogo("jogo-1", AUTHORIZATION);

        verify(mongoTemplate, times(2)).updateMulti(any(Query.class), any(Update.class), eq(Usuario.class));
        verify(mongoTemplate).updateMulti(any(Query.class), any(Update.class), eq(Carrinho.class));
        verify(mongoTemplate).updateMulti(any(Query.class), any(Update.class), eq(Equipe.class));
        verify(conteudoRepository).delete(jogo);
    }

    @Test
    void bloqueiaExclusaoDeGameJamComJogosEntregues() {
        Conteudo gameJam = conteudo("jam-1", TipoConteudo.GAME_JAM, "usuario-1");
        autenticar(gameJam);
        when(conteudoRepository.findByGameJamIdOrderByRelevanciaDesc("jam-1"))
                .thenReturn(List.of(conteudo("jogo-1", TipoConteudo.JOGO, "outro-usuario")));

        ResponseStatusException erro = assertThrows(ResponseStatusException.class,
                () -> service.excluirEvento("jam-1", AUTHORIZATION));

        assertEquals(HttpStatus.CONFLICT, erro.getStatusCode());
        verifyNoInteractions(equipeRepository, mongoTemplate);
        verify(conteudoRepository, never()).delete(any(Conteudo.class));
    }

    @Test
    void excluiEventoEquipesPerfisEMensagensVinculadas() {
        Conteudo evento = conteudo("evento-1", TipoConteudo.EVENTO, "usuario-1");
        Equipe equipe = new Equipe();
        equipe.setId("equipe-1");
        equipe.setEventoId("evento-1");
        autenticar(evento);
        when(conteudoRepository.findByGameJamIdOrderByRelevanciaDesc("evento-1")).thenReturn(List.of());
        when(equipeRepository.findByEventoIdOrderByCriadoEmDesc("evento-1")).thenReturn(List.of(equipe));

        service.excluirEvento("evento-1", AUTHORIZATION);

        verify(mongoTemplate).remove(any(Query.class), eq(Mensagem.class));
        verify(mongoTemplate).remove(any(Query.class), eq(ProcurandoEquipe.class));
        verify(equipeRepository).deleteAll(List.of(equipe));
        verify(conteudoRepository).delete(evento);
    }

    private void autenticar(Conteudo conteudo) {
        when(sessaoService.autenticar(AUTHORIZATION)).thenReturn(usuario);
        when(conteudoRepository.findById(conteudo.getId())).thenReturn(Optional.of(conteudo));
    }

    private Conteudo conteudo(String id, TipoConteudo tipo, String criadorId) {
        Conteudo conteudo = new Conteudo();
        conteudo.setId(id);
        conteudo.setTipo(tipo);
        conteudo.setCriadorId(criadorId);
        return conteudo;
    }
}
