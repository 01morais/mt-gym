-- =============================================================
-- Academia - esquema do banco (MySQL 8 / MariaDB 10.11 - VM 01)
-- Executar no banco academia:
--   mysql -u root -p academia < sql/schema.sql
-- =============================================================

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS presencas;
DROP TABLE IF EXISTS aulas;
DROP TABLE IF EXISTS matriculas;
DROP TABLE IF EXISTS turmas;
DROP TABLE IF EXISTS modalidades;
DROP TABLE IF EXISTS alunos;
DROP TABLE IF EXISTS usuarios;
DROP TABLE IF EXISTS planos;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE planos (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    nome          VARCHAR(120) NOT NULL UNIQUE,
    aulas_semana  INT NOT NULL DEFAULT 3,
    valor_mensal  DECIMAL(10, 2) NOT NULL DEFAULT 0,
    CONSTRAINT chk_planos_aulas CHECK (aulas_semana > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE usuarios (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    nome        VARCHAR(150) NOT NULL,
    email       VARCHAR(255) NOT NULL UNIQUE,
    senha_hash  VARCHAR(255) NOT NULL,
    papel       VARCHAR(20) NOT NULL DEFAULT 'aluno',
    criado_em   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_usuarios_papel CHECK (papel IN ('aluno', 'admin'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE alunos (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    usuario_id  INT UNSIGNED NOT NULL UNIQUE,
    plano_id    INT UNSIGNED NULL,
    matricula   VARCHAR(40) NOT NULL UNIQUE,
    telefone    VARCHAR(30) NULL,
    ativo       TINYINT(1) NOT NULL DEFAULT 1,
    criado_em   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_alunos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    CONSTRAINT fk_alunos_plano   FOREIGN KEY (plano_id)   REFERENCES planos(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE modalidades (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    nome        VARCHAR(120) NOT NULL UNIQUE,
    descricao   VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE turmas (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    modalidade_id INT UNSIGNED NOT NULL,
    professor     VARCHAR(150) NOT NULL,
    dia_semana    TINYINT NOT NULL,          -- 0 = domingo ... 6 = sabado
    hora_inicio   TIME NOT NULL,
    hora_fim      TIME NOT NULL,
    capacidade    INT NOT NULL DEFAULT 20,
    CONSTRAINT chk_turmas_dia CHECK (dia_semana BETWEEN 0 AND 6),
    CONSTRAINT chk_turmas_capacidade CHECK (capacidade > 0),
    CONSTRAINT chk_turmas_horario CHECK (hora_fim > hora_inicio),
    CONSTRAINT fk_turmas_modalidade FOREIGN KEY (modalidade_id) REFERENCES modalidades(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE matriculas (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    aluno_id   INT UNSIGNED NOT NULL,
    turma_id   INT UNSIGNED NOT NULL,
    ativo      TINYINT(1) NOT NULL DEFAULT 1,
    criado_em  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_matriculas_aluno_turma (aluno_id, turma_id),
    CONSTRAINT fk_matriculas_aluno FOREIGN KEY (aluno_id) REFERENCES alunos(id) ON DELETE CASCADE,
    CONSTRAINT fk_matriculas_turma FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Uma aula e a ocorrencia de uma turma em uma data especifica
CREATE TABLE aulas (
    id        INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    turma_id  INT UNSIGNED NOT NULL,
    data      DATE NOT NULL,
    UNIQUE KEY uk_aulas_turma_data (turma_id, data),
    CONSTRAINT fk_aulas_turma FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Presenca do aluno em uma aula
CREATE TABLE presencas (
    id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    aula_id        INT UNSIGNED NOT NULL,
    aluno_id       INT UNSIGNED NOT NULL,
    presente       TINYINT(1) NOT NULL DEFAULT 1,
    registrado_em  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_presencas_aula_aluno (aula_id, aluno_id),
    CONSTRAINT fk_presencas_aula  FOREIGN KEY (aula_id)  REFERENCES aulas(id)  ON DELETE CASCADE,
    CONSTRAINT fk_presencas_aluno FOREIGN KEY (aluno_id) REFERENCES alunos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_aulas_data       ON aulas (data);
CREATE INDEX idx_aulas_turma      ON aulas (turma_id);
CREATE INDEX idx_presencas_aluno  ON presencas (aluno_id);
CREATE INDEX idx_presencas_aula   ON presencas (aula_id);
CREATE INDEX idx_matriculas_aluno ON matriculas (aluno_id);
