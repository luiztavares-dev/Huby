package com.example.loginsimples;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InteracoesConteudoControllerTest {

    @Mock
    private ConteudoRepository conteudoRepository;

    @Mock
    private UsuarioRepository usuarioRepository;

    @InjectMocks
    private InteracoesConteudoController controller;

    @Test
    void avaliacaoMemeNaoEntraNaNotaDoJogo() {
        Conteudo jogo = jogoComNota(4.0, 2);
        preparar(jogo);

        AvaliacaoConteudo avaliacao = controller.criarAvaliacao(
                "jogo-1",
                new InteracoesConteudoController.CriarAvaliacaoDTO("usuario-1", 1.0, "É meme", true)
        );

        assertTrue(avaliacao.getSatirica());
        assertEquals(4.0, jogo.getNota());
        assertEquals(2, jogo.getAvaliacoes());
        assertEquals(1, jogo.getAvaliacoesConteudo().size());
        verify(conteudoRepository).save(jogo);
    }

    @Test
    void avaliacaoValidaAtualizaNotaDoJogo() {
        Conteudo jogo = jogoComNota(4.0, 2);
        preparar(jogo);

        controller.criarAvaliacao(
                "jogo-1",
                new InteracoesConteudoController.CriarAvaliacaoDTO("usuario-1", 1.0, "Jogo ruim", false)
        );

        assertEquals(3.0, jogo.getNota());
        assertEquals(3, jogo.getAvaliacoes());
    }

    @Test
    void transformarAvaliacaoEmMemeRemoveNotaDoCalculo() {
        Conteudo jogo = jogoComNota(4.0, 2);
        preparar(jogo);

        AvaliacaoConteudo avaliacao = controller.criarAvaliacao(
                "jogo-1",
                new InteracoesConteudoController.CriarAvaliacaoDTO("usuario-1", 1.0, "Jogo ruim", false)
        );
        assertEquals(3.0, jogo.getNota());
        assertEquals(3, jogo.getAvaliacoes());

        controller.editarAvaliacao(
                "jogo-1",
                avaliacao.getId(),
                new InteracoesConteudoController.EditarAvaliacaoDTO("usuario-1", 1.0, "É meme", true)
        );

        assertEquals(4.0, jogo.getNota());
        assertEquals(2, jogo.getAvaliacoes());
        assertTrue(avaliacao.getSatirica());
    }

    @Test
    void comentarioCriadoFicaSalvoNoConteudo() {
        Conteudo jogo = jogoComNota(4.0, 2);
        preparar(jogo);

        ComentarioConteudo comentario = controller.criarComentario(
                "jogo-1",
                new InteracoesConteudoController.ComentarioDTO("usuario-1", "Gostei muito", null)
        );

        assertEquals(1, jogo.getComentarios().size());
        assertEquals(comentario.getId(), jogo.getComentarios().get(0).getId());
        verify(conteudoRepository).save(jogo);
    }

    @Test
    void curtirEDescurtirComentarioMantemContadorCorreto() {
        Conteudo jogo = jogoComNota(4.0, 2);
        ComentarioConteudo comentario = new ComentarioConteudo();
        comentario.setId("comentario-1");
        comentario.setAutor("Ana");
        comentario.setCurtidas(42);
        jogo.setComentarios(new ArrayList<>(List.of(comentario)));
        preparar(jogo);

        ComentarioConteudo curtido = controller.curtirComentario(
                "jogo-1",
                "comentario-1",
                new InteracoesConteudoController.CurtirComentarioDTO("usuario-1")
        );

        assertEquals(43, curtido.getCurtidas());
        assertTrue(curtido.getCurtidoPor().contains("usuario-1"));

        ComentarioConteudo descurtido = controller.curtirComentario(
                "jogo-1",
                "comentario-1",
                new InteracoesConteudoController.CurtirComentarioDTO("usuario-1")
        );

        assertEquals(42, descurtido.getCurtidas());
        assertFalse(descurtido.getCurtidoPor().contains("usuario-1"));
    }

    @Test
    void listarComentariosRetornaOsPersistidos() {
        Conteudo jogo = jogoComNota(4.0, 2);
        preparar(jogo);

        controller.criarComentario(
                "jogo-1",
                new InteracoesConteudoController.ComentarioDTO("usuario-1", "Comentário salvo", null)
        );

        var comentarios = controller.listarComentarios("jogo-1");

        assertEquals(1, comentarios.size());
        assertEquals("Comentário salvo", comentarios.get(0).getTexto());
    }

    private Conteudo jogoComNota(double nota, int avaliacoes) {
        Conteudo jogo = new Conteudo();
        jogo.setId("jogo-1");
        jogo.setTipo(TipoConteudo.JOGO);
        jogo.setNota(nota);
        jogo.setAvaliacoes(avaliacoes);
        return jogo;
    }

    private void preparar(Conteudo jogo) {
        Usuario usuario = new Usuario();
        usuario.setId("usuario-1");
        usuario.setNomeExibicao("Ana");
        usuario.setUsername("ana");

        when(conteudoRepository.findById("jogo-1")).thenReturn(Optional.of(jogo));
        when(usuarioRepository.findById("usuario-1")).thenReturn(Optional.of(usuario));
        when(conteudoRepository.save(any(Conteudo.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }
}
