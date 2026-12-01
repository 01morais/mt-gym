-- =============================================================
-- MT GYM - migracao: area social (feed) + planos de treino
-- Idempotente: pode rodar mais de uma vez sem perder dados.
--   mysql -h 10.0.8.50 -u gym_user -p academia < sql/migration-social.sql
-- =============================================================

CREATE TABLE IF NOT EXISTS postagens (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    aluno_id   INT UNSIGNED NOT NULL,
    legenda    VARCHAR(280) NULL,
    imagem     VARCHAR(255) NOT NULL,
    criado_em  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_postagens_data (criado_em),
    INDEX idx_postagens_aluno (aluno_id),
    CONSTRAINT fk_postagens_aluno FOREIGN KEY (aluno_id) REFERENCES alunos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS post_curtidas (
    post_id     INT UNSIGNED NOT NULL,
    usuario_id  INT UNSIGNED NOT NULL,
    criado_em   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (post_id, usuario_id),
    CONSTRAINT fk_curtidas_post    FOREIGN KEY (post_id)    REFERENCES postagens(id) ON DELETE CASCADE,
    CONSTRAINT fk_curtidas_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS post_comentarios (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    post_id     INT UNSIGNED NOT NULL,
    usuario_id  INT UNSIGNED NOT NULL,
    texto       VARCHAR(240) NOT NULL,
    criado_em   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_comentarios_post (post_id),
    CONSTRAINT fk_comentarios_post    FOREIGN KEY (post_id)    REFERENCES postagens(id) ON DELETE CASCADE,
    CONSTRAINT fk_comentarios_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS treinos (
    id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    aluno_id     INT UNSIGNED NOT NULL,
    nome         VARCHAR(120) NOT NULL,
    objetivo     VARCHAR(120) NULL,
    nivel        VARCHAR(40)  NULL,
    observacoes  VARCHAR(255) NULL,
    ativo        TINYINT(1) NOT NULL DEFAULT 1,
    criado_em    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_treinos_aluno FOREIGN KEY (aluno_id) REFERENCES alunos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS treino_itens (
    id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    treino_id    INT UNSIGNED NOT NULL,
    dia          VARCHAR(20) NOT NULL,
    exercicio    VARCHAR(120) NOT NULL,
    series       VARCHAR(20) NULL,
    repeticoes   VARCHAR(30) NULL,
    descanso     VARCHAR(20) NULL,
    ordem        INT NOT NULL DEFAULT 0,
    CONSTRAINT fk_itens_treino FOREIGN KEY (treino_id) REFERENCES treinos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- Dados de demonstracao (so inserem se ainda nao existirem)
-- -------------------------------------------------------------

INSERT INTO treinos (aluno_id, nome, objetivo, nivel, observacoes)
SELECT a.id, 'Plano Hipertrofia - 4 dias', 'Ganho de massa muscular', 'Intermediario',
       'Aquecer 8 min na esteira antes de cada sessao.'
  FROM alunos a
 WHERE NOT EXISTS (SELECT 1 FROM treinos t WHERE t.aluno_id = a.id);

INSERT INTO treino_itens (treino_id, dia, exercicio, series, repeticoes, descanso, ordem)
SELECT t.id, 'Segunda', 'Supino reto com barra', '4', '8-10', '90s', 1
  FROM treinos t
 WHERE NOT EXISTS (SELECT 1 FROM treino_itens i WHERE i.treino_id = t.id AND i.exercicio = 'Supino reto com barra');

INSERT INTO treino_itens (treino_id, dia, exercicio, series, repeticoes, descanso, ordem)
SELECT t.id, 'Segunda', 'Supino inclinado com halteres', '3', '10-12', '60s', 2
  FROM treinos t
 WHERE NOT EXISTS (SELECT 1 FROM treino_itens i WHERE i.treino_id = t.id AND i.exercicio = 'Supino inclinado com halteres');

INSERT INTO treino_itens (treino_id, dia, exercicio, series, repeticoes, descanso, ordem)
SELECT t.id, 'Segunda', 'Crucifixo na maquina', '3', '12-15', '45s', 3
  FROM treinos t
 WHERE NOT EXISTS (SELECT 1 FROM treino_itens i WHERE i.treino_id = t.id AND i.exercicio = 'Crucifixo na maquina');

INSERT INTO treino_itens (treino_id, dia, exercicio, series, repeticoes, descanso, ordem)
SELECT t.id, 'Quarta', 'Puxada frontal', '4', '8-10', '90s', 1
  FROM treinos t
 WHERE NOT EXISTS (SELECT 1 FROM treino_itens i WHERE i.treino_id = t.id AND i.exercicio = 'Puxada frontal');

INSERT INTO treino_itens (treino_id, dia, exercicio, series, repeticoes, descanso, ordem)
SELECT t.id, 'Quarta', 'Remada curvada', '3', '8-10', '90s', 2
  FROM treinos t
 WHERE NOT EXISTS (SELECT 1 FROM treino_itens i WHERE i.treino_id = t.id AND i.exercicio = 'Remada curvada');

INSERT INTO treino_itens (treino_id, dia, exercicio, series, repeticoes, descanso, ordem)
SELECT t.id, 'Quarta', 'Rosca direta', '3', '10-12', '60s', 3
  FROM treinos t
 WHERE NOT EXISTS (SELECT 1 FROM treino_itens i WHERE i.treino_id = t.id AND i.exercicio = 'Rosca direta');

INSERT INTO treino_itens (treino_id, dia, exercicio, series, repeticoes, descanso, ordem)
SELECT t.id, 'Sexta', 'Agachamento livre', '4', '6-8', '120s', 1
  FROM treinos t
 WHERE NOT EXISTS (SELECT 1 FROM treino_itens i WHERE i.treino_id = t.id AND i.exercicio = 'Agachamento livre');

INSERT INTO treino_itens (treino_id, dia, exercicio, series, repeticoes, descanso, ordem)
SELECT t.id, 'Sexta', 'Leg press 45', '4', '10-12', '90s', 2
  FROM treinos t
 WHERE NOT EXISTS (SELECT 1 FROM treino_itens i WHERE i.treino_id = t.id AND i.exercicio = 'Leg press 45');

INSERT INTO treino_itens (treino_id, dia, exercicio, series, repeticoes, descanso, ordem)
SELECT t.id, 'Sexta', 'Panturrilha em pe', '4', '15-20', '45s', 3
  FROM treinos t
 WHERE NOT EXISTS (SELECT 1 FROM treino_itens i WHERE i.treino_id = t.id AND i.exercicio = 'Panturrilha em pe');

-- Postagens de exemplo (imagens vetoriais em /uploads/seed)
INSERT INTO postagens (aluno_id, legenda, imagem)
SELECT a.id, 'Primeiro mes fechado: 22 treinos e zero desculpa. Bora!',
       '/uploads/seed/evolucao-1.svg'
  FROM alunos a JOIN usuarios u ON u.id = a.usuario_id
 WHERE u.email = 'carla@academia.local'
   AND NOT EXISTS (SELECT 1 FROM postagens p WHERE p.imagem = '/uploads/seed/evolucao-1.svg');

INSERT INTO postagens (aluno_id, legenda, imagem)
SELECT a.id, 'Dia de pernas concluido. Agachamento subiu 10 kg em tres semanas.',
       '/uploads/seed/evolucao-2.svg'
  FROM alunos a JOIN usuarios u ON u.id = a.usuario_id
 WHERE u.email = 'aluno@academia.local'
   AND NOT EXISTS (SELECT 1 FROM postagens p WHERE p.imagem = '/uploads/seed/evolucao-2.svg');

INSERT INTO postagens (aluno_id, legenda, imagem)
SELECT a.id, 'Meta da semana batida: 4 aulas e alimentacao em dia.',
       '/uploads/seed/evolucao-3.svg'
  FROM alunos a JOIN usuarios u ON u.id = a.usuario_id
 WHERE u.email = 'thiago@academia.local'
   AND NOT EXISTS (SELECT 1 FROM postagens p WHERE p.imagem = '/uploads/seed/evolucao-3.svg');

-- Curtidas de exemplo (idempotente)
INSERT IGNORE INTO post_curtidas (post_id, usuario_id)
SELECT p.id, u.id
  FROM postagens p
  JOIN usuarios u ON u.email IN ('aluno@academia.local', 'carla@academia.local',
                                 'thiago@academia.local', 'admin@academia.local')
 WHERE p.imagem LIKE '/uploads/seed/%';

-- Comentarios de exemplo (idempotente)
INSERT INTO post_comentarios (post_id, usuario_id, texto)
SELECT p.id, u.id, 'Isso! Constancia e o segredo.'
  FROM postagens p
  JOIN usuarios u ON u.email = 'thiago@academia.local'
 WHERE p.imagem = '/uploads/seed/evolucao-1.svg'
   AND NOT EXISTS (
     SELECT 1 FROM post_comentarios c
      WHERE c.post_id = p.id AND c.usuario_id = u.id
        AND c.texto = 'Isso! Constancia e o segredo.'
   );

INSERT INTO post_comentarios (post_id, usuario_id, texto)
SELECT p.id, u.id, '10 kg e muita coisa. Parabens pela evolucao!'
  FROM postagens p
  JOIN usuarios u ON u.email = 'carla@academia.local'
 WHERE p.imagem = '/uploads/seed/evolucao-2.svg'
   AND NOT EXISTS (
     SELECT 1 FROM post_comentarios c
      WHERE c.post_id = p.id AND c.usuario_id = u.id
        AND c.texto = '10 kg e muita coisa. Parabens pela evolucao!'
   );

INSERT INTO post_comentarios (post_id, usuario_id, texto)
SELECT p.id, u.id, 'Meta batida! Semana que vem tem mais.'
  FROM postagens p
  JOIN usuarios u ON u.email = 'aluno@academia.local'
 WHERE p.imagem = '/uploads/seed/evolucao-3.svg'
   AND NOT EXISTS (
     SELECT 1 FROM post_comentarios c
      WHERE c.post_id = p.id AND c.usuario_id = u.id
        AND c.texto = 'Meta batida! Semana que vem tem mais.'
   );
