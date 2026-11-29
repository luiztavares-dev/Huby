package com.example.loginsimples;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SessaoServiceTest {

    @Mock
    private SessaoRepository sessaoRepository;

    @Mock
    private UsuarioRepository usuarioRepository;

    @InjectMocks
    private SessaoService service;

    @Test
    void emiteTokenOpacoComHashEValidadeDeTrintaDias() {
        Usuario usuario = new Usuario();
        usuario.setId("usuario-1");
        when(sessaoRepository.save(any(Sessao.class))).thenAnswer(invocation -> invocation.getArgument(0));

        LocalDateTime antes = LocalDateTime.now();
        SessaoService.SessaoEmitida emitida = service.emitir(usuario);
        LocalDateTime depois = LocalDateTime.now();

        ArgumentCaptor<Sessao> sessaoCaptor = ArgumentCaptor.forClass(Sessao.class);
        verify(sessaoRepository).save(sessaoCaptor.capture());
        Sessao sessao = sessaoCaptor.getValue();

        assertTrue(emitida.token().matches("[A-Za-z0-9_-]{43}"));
        assertNotEquals(emitida.token(), sessao.getTokenHash());
        assertEquals(64, sessao.getTokenHash().length());
        assertEquals("usuario-1", sessao.getUsuarioId());
        assertTrue(sessao.getExpiraEm().isAfter(antes.plusDays(29)));
        assertTrue(sessao.getExpiraEm().isBefore(depois.plusDays(31)));
        assertEquals(sessao.getExpiraEm(), emitida.expiraEm());
    }

    @Test
    void autenticaBearerEVinculaUsuario() {
        Usuario usuario = new Usuario();
        usuario.setId("usuario-1");
        Sessao sessao = new Sessao();
        sessao.setUsuarioId("usuario-1");
        when(sessaoRepository.findByTokenHashAndExpiraEmAfter(anyString(), any(LocalDateTime.class)))
                .thenReturn(Optional.of(sessao));
        when(usuarioRepository.findById("usuario-1")).thenReturn(Optional.of(usuario));

        Usuario autenticado = service.autenticar("bearer token-valido");

        assertSame(usuario, autenticado);
        ArgumentCaptor<String> hashCaptor = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<LocalDateTime> dataCaptor = ArgumentCaptor.forClass(LocalDateTime.class);
        verify(sessaoRepository).findByTokenHashAndExpiraEmAfter(hashCaptor.capture(), dataCaptor.capture());
        assertFalse(hashCaptor.getValue().equals("token-valido"));
        assertTrue(dataCaptor.getValue().isBefore(LocalDateTime.now().plusSeconds(1)));
    }

    @Test
    void rejeitaCabecalhoAusenteOuMalformado() {
        for (String authorization : Arrays.asList(null, "", "token", "Bearer", "Basic token")) {
            ResponseStatusException erro = assertThrows(ResponseStatusException.class,
                    () -> service.autenticar(authorization));
            assertEquals(HttpStatus.UNAUTHORIZED, erro.getStatusCode());
        }

        verifyNoInteractions(sessaoRepository, usuarioRepository);
    }

    @Test
    void rejeitaTokenDesconhecidoOuExpirado() {
        when(sessaoRepository.findByTokenHashAndExpiraEmAfter(anyString(), any(LocalDateTime.class)))
                .thenReturn(Optional.empty());

        ResponseStatusException erro = assertThrows(ResponseStatusException.class,
                () -> service.autenticar("Bearer token-expirado"));

        assertEquals(HttpStatus.UNAUTHORIZED, erro.getStatusCode());
        verifyNoInteractions(usuarioRepository);
    }

    @Test
    void removeSessaoQuandoUsuarioNaoExisteMais() {
        Sessao sessao = new Sessao();
        sessao.setId("sessao-1");
        sessao.setUsuarioId("usuario-removido");
        when(sessaoRepository.findByTokenHashAndExpiraEmAfter(anyString(), any(LocalDateTime.class)))
                .thenReturn(Optional.of(sessao));
        when(usuarioRepository.findById("usuario-removido")).thenReturn(Optional.empty());

        ResponseStatusException erro = assertThrows(ResponseStatusException.class,
                () -> service.autenticar("Bearer token-valido"));

        assertEquals(HttpStatus.UNAUTHORIZED, erro.getStatusCode());
        verify(sessaoRepository).delete(sessao);
    }
}
