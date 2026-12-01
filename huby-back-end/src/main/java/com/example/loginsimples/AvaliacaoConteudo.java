package com.example.loginsimples;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Avaliação (review) de um jogo. Fica embutida no documento do conteúdo e é a
 * fonte da média exibida em {@link Conteudo#getNota()}.
 */
public class AvaliacaoConteudo {

    private String id = "";
    private String autorId = "";
    private String autor = "";
    private String handle = "";
    private String avatar = "";
    private Double nota = 0.0;
    private String texto = "";
    private Integer curtidas = 0;
    private Boolean satirica = false;

    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd'T'HH:mm:ss")
    private LocalDateTime criadoEm;

    /** Usuários que acharam a avaliação útil. */
    private List<String> votosCima = new ArrayList<>();

    /** Usuários que não acharam a avaliação útil. */
    private List<String> votosBaixo = new ArrayList<>();

    /** Usuários que denunciaram a avaliação; três denúncias removem o comentário. */
    private List<String> denunciantes = new ArrayList<>();

    public AvaliacaoConteudo() {
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getAutorId() { return autorId; }
    public void setAutorId(String autorId) { this.autorId = autorId; }

    public String getAutor() { return autor; }
    public void setAutor(String autor) { this.autor = autor; }

    public String getHandle() { return handle; }
    public void setHandle(String handle) { this.handle = handle; }

    public String getAvatar() { return avatar; }
    public void setAvatar(String avatar) { this.avatar = avatar; }

    public Double getNota() { return nota; }
    public void setNota(Double nota) { this.nota = nota; }

    public String getTexto() { return texto; }
    public void setTexto(String texto) { this.texto = texto; }

    public Integer getCurtidas() { return curtidas; }
    public void setCurtidas(Integer curtidas) { this.curtidas = curtidas; }

    public Boolean getSatirica() { return satirica; }
    public void setSatirica(Boolean satirica) { this.satirica = satirica; }

    public LocalDateTime getCriadoEm() { return criadoEm; }
    public void setCriadoEm(LocalDateTime criadoEm) { this.criadoEm = criadoEm; }

    public List<String> getVotosCima() { return votosCima; }
    public void setVotosCima(List<String> votosCima) { this.votosCima = votosCima; }

    public List<String> getVotosBaixo() { return votosBaixo; }
    public void setVotosBaixo(List<String> votosBaixo) { this.votosBaixo = votosBaixo; }

    public List<String> getDenunciantes() { return denunciantes; }
    public void setDenunciantes(List<String> denunciantes) { this.denunciantes = denunciantes; }
}
