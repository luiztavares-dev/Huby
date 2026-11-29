package com.example.loginsimples;

import org.springframework.data.mongodb.repository.MongoRepository;

import java.time.LocalDateTime;
import java.util.Optional;

public interface SessaoRepository extends MongoRepository<Sessao, String> {
    Optional<Sessao> findByTokenHashAndExpiraEmAfter(String tokenHash, LocalDateTime agora);
}
