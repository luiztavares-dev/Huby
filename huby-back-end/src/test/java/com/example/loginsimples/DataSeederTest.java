package com.example.loginsimples;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DataSeederTest {

    private static final String EVENTO_ID = "jam-polvo-2026-03";

    @Mock
    private ConteudoRepository conteudoRepository;

    @Mock
    private FuncaoEquipeRepository funcaoEquipeRepository;

    @Mock
    private UsuarioRepository usuarioRepository;

    @Mock
    private EquipeRepository equipeRepository;

    @Test
    void semeiaInscricoesComPerfisExistentesSemDuplicar() {
        List<Usuario> usuarios = new ArrayList<>();
        for (int i = 1; i <= 6; i++) {
            Usuario usuario = new Usuario();
            usuario.setId("usuario-" + i);
            usuario.setUsername("perfil" + i);
            usuarios.add(usuario);
        }

        Conteudo evento = new Conteudo();
        evento.setId(EVENTO_ID);
        evento.setTipo(TipoConteudo.GAME_JAM);
        evento.setModeloEquipe("COMUM");
        evento.setTamanhoEquipe(4);

        Equipe equipeExistente = new Equipe();
        equipeExistente.setId("equipe-existente");
        equipeExistente.setEventoId(EVENTO_ID);
        equipeExistente.setNome("Equipe inscrita");
        equipeExistente.setIntegrantes(List.of(
                new IntegranteEquipe("perfil1", "Programador"),
                new IntegranteEquipe("perfil2", "Artista 2D")));
        List<Equipe> equipes = new ArrayList<>(List.of(equipeExistente));
        when(usuarioRepository.findAll()).thenReturn(usuarios);
        when(conteudoRepository.findById(anyString())).thenAnswer(invocation ->
                EVENTO_ID.equals(invocation.getArgument(0)) ? Optional.of(evento) : Optional.empty());
        when(equipeRepository.findByEventoIdOrderByCriadoEmDesc(EVENTO_ID))
                .thenAnswer(invocation -> new ArrayList<>(equipes));
        when(equipeRepository.save(any(Equipe.class))).thenAnswer(invocation -> {
            Equipe equipe = invocation.getArgument(0);
            equipes.add(equipe);
            return equipe;
        });

        DataSeeder seeder = new DataSeeder(
                conteudoRepository, funcaoEquipeRepository, usuarioRepository, equipeRepository);

        seeder.semearInscricoesDemo();
        seeder.semearInscricoesDemo();

        assertEquals(3, equipes.size());
        Conteudo eventoComInscritos = new EventoService(equipeRepository).apresentar(evento);
        assertEquals(6, eventoComInscritos.getParticipantes());
        assertEquals(3, eventoComInscritos.getEquipesInscritas());
        Set<String> usernamesInscritos = equipes.stream()
                .flatMap(equipe -> equipe.getIntegrantes().stream())
                .map(IntegranteEquipe::getNomeUsuario)
                .collect(java.util.stream.Collectors.toSet());
        assertEquals(6, usernamesInscritos.size());
        assertTrue(equipes.stream()
                .flatMap(equipe -> equipe.getIntegrantes().stream())
                .allMatch(integrante -> usuarios.stream()
                        .anyMatch(usuario -> usuario.getUsername().equals(integrante.getNomeUsuario()))));
        verify(equipeRepository, times(2)).save(any(Equipe.class));
    }

    @Test
    void removeCatalogoDeDemoSemApagarComunidadesOuEquipesDeUsuarios() {
        Conteudo jogoDemo = new Conteudo();
        jogoDemo.setId("jogo-demo");
        jogoDemo.setTipo(TipoConteudo.JOGO);

        Conteudo eventoDemo = new Conteudo();
        eventoDemo.setId("evento-demo");
        eventoDemo.setTipo(TipoConteudo.EVENTO);

        Conteudo comunidade = new Conteudo();
        comunidade.setId("comunidade-demo");
        comunidade.setTipo(TipoConteudo.COMUNIDADE);

        Equipe equipeDemo = new Equipe();
        equipeDemo.setId("seed-equipe-evento-demo-1");
        equipeDemo.setEventoId(eventoDemo.getId());

        Equipe equipeDeUsuario = new Equipe();
        equipeDeUsuario.setId("equipe-de-usuario");
        equipeDeUsuario.setEventoId(eventoDemo.getId());

        when(conteudoRepository.findById(jogoDemo.getId())).thenReturn(Optional.of(jogoDemo));
        when(conteudoRepository.findById(eventoDemo.getId())).thenReturn(Optional.of(eventoDemo));
        when(equipeRepository.findByEventoIdOrderByCriadoEmDesc(eventoDemo.getId()))
                .thenReturn(List.of(equipeDemo, equipeDeUsuario));

        DataSeeder seeder = new DataSeeder(
                conteudoRepository, funcaoEquipeRepository, usuarioRepository, equipeRepository);

        seeder.removerCatalogoDemo(List.of(jogoDemo, eventoDemo, comunidade));

        verify(conteudoRepository).delete(jogoDemo);
        verify(conteudoRepository).delete(eventoDemo);
        verify(conteudoRepository, never()).findById(comunidade.getId());
        verify(equipeRepository).deleteAll(List.of(equipeDemo));
    }
}
