package com.example.loginsimples;

import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;

@Service
public class ExclusaoConteudoService {

    private final SessaoService sessaoService;
    private final ConteudoRepository conteudoRepository;
    private final EquipeRepository equipeRepository;
    private final MongoTemplate mongoTemplate;

    public ExclusaoConteudoService(SessaoService sessaoService,
                                   ConteudoRepository conteudoRepository,
                                   EquipeRepository equipeRepository,
                                   MongoTemplate mongoTemplate) {
        this.sessaoService = sessaoService;
        this.conteudoRepository = conteudoRepository;
        this.equipeRepository = equipeRepository;
        this.mongoTemplate = mongoTemplate;
    }

    public void excluirJogo(String id, String authorization) {
        Conteudo jogo = autorizar(id, authorization, Set.of(TipoConteudo.JOGO), "Jogo");
        limparReferenciasDoJogo(id);
        conteudoRepository.delete(jogo);
    }

    public void excluirEvento(String id, String authorization) {
        Conteudo evento = autorizar(
                id, authorization, Set.of(TipoConteudo.EVENTO, TipoConteudo.GAME_JAM), "Evento");

        if (!conteudoRepository.findByGameJamIdOrderByRelevanciaDesc(id).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Exclua os jogos entregues nesta game jam antes de excluir o evento.");
        }

        List<Equipe> equipes = equipeRepository.findByEventoIdOrderByCriadoEmDesc(id);
        List<String> equipesIds = equipes.stream()
                .map(Equipe::getId)
                .filter(equipeId -> equipeId != null && !equipeId.isBlank())
                .toList();

        Criteria mensagensDoEvento = new Criteria().orOperator(
                Criteria.where("eventoId").is(id),
                Criteria.where("equipeId").in(equipesIds));
        mongoTemplate.remove(Query.query(mensagensDoEvento), Mensagem.class);
        mongoTemplate.remove(Query.query(Criteria.where("eventoId").is(id)), ProcurandoEquipe.class);
        equipeRepository.deleteAll(equipes);
        conteudoRepository.delete(evento);
    }

    private Conteudo autorizar(String id, String authorization,
                               Set<TipoConteudo> tiposPermitidos, String nomeConteudo) {
        Usuario usuario = sessaoService.autenticar(authorization);
        Conteudo conteudo = conteudoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, nomeConteudo + " não encontrado."));

        if (!tiposPermitidos.contains(conteudo.getTipo())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, nomeConteudo + " não encontrado.");
        }
        if (!usuario.getId().equals(conteudo.getCriadorId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Somente quem criou este conteúdo pode excluí-lo.");
        }
        return conteudo;
    }

    private void limparReferenciasDoJogo(String jogoId) {
        mongoTemplate.updateMulti(
                Query.query(Criteria.where("bibliotecaIds").is(jogoId)),
                new Update().pull("bibliotecaIds", jogoId),
                Usuario.class);
        mongoTemplate.updateMulti(
                Query.query(Criteria.where("comprasIds").is(jogoId)),
                new Update().pull("comprasIds", jogoId),
                Usuario.class);
        mongoTemplate.updateMulti(
                Query.query(Criteria.where("jogosIds").is(jogoId)),
                new Update().pull("jogosIds", jogoId),
                Carrinho.class);
        mongoTemplate.updateMulti(
                Query.query(Criteria.where("jogoId").is(jogoId)),
                new Update()
                        .set("jogoId", "")
                        .set("entregaTitulo", "")
                        .set("entregaDescricao", "")
                        .set("entregaLink", "")
                        .set("entregaImagem", "")
                        .set("entregueEm", null),
                Equipe.class);
    }
}
