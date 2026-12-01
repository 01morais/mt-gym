'use strict';

const express = require('express');
const { query, getConnection } = require('../db');
const { requireAdmin } = require('../auth');
const { DIAS } = require('./app.routes');
const { TREINO_MODELO } = require('../treino-modelo');

const router = express.Router();

router.use(requireAdmin);

// Lista de alunos com frequencia geral
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT al.id, al.matricula, al.ativo,
              u.nome, u.email,
              pl.nome AS plano,
              COALESCE(s.total, 0)     AS total,
              COALESCE(s.presentes, 0) AS presentes,
              CASE WHEN COALESCE(s.total, 0) = 0 THEN 0
                   ELSE ROUND((s.presentes * 100.0) / s.total, 1)
              END AS percentual
         FROM alunos al
         JOIN usuarios u ON u.id = al.usuario_id
         LEFT JOIN planos pl ON pl.id = al.plano_id
         LEFT JOIN (
              SELECT m.aluno_id,
                     COUNT(*)                                                  AS total,
                     CAST(SUM(CASE WHEN p.presente = 1 THEN 1 ELSE 0 END) AS UNSIGNED) AS presentes
                FROM presencas p
                JOIN aulas a      ON a.id = p.aula_id
                JOIN matriculas m ON m.turma_id = a.turma_id AND m.aluno_id = p.aluno_id AND m.ativo = 1
               WHERE a.data <= CURDATE()
               GROUP BY m.aluno_id
         ) s ON s.aluno_id = al.id
        ORDER BY u.nome`
    );

    const { rows: stats } = await query(
      `SELECT (SELECT COUNT(*) FROM alunos WHERE ativo = 1)                       AS alunos_ativos,
              (SELECT COUNT(*) FROM turmas)                                       AS turmas,
              (SELECT COUNT(*) FROM aulas WHERE data = CURDATE())                 AS aulas_hoje,
              (SELECT COUNT(*) FROM presencas WHERE DATE(registrado_em) = CURDATE()) AS checkins_hoje`
    );

    const alunos = rows.map((a) => ({
      ...a,
      total: Number(a.total) || 0,
      presentes: Number(a.presentes) || 0,
      percentual: Number(a.percentual) || 0,
    }));

    res.render('admin/index', {
      usuario: req.session.user,
      alunos,
      stats: stats[0],
      menu: 'alunos',
    });
  } catch (err) {
    next(err);
  }
});

// Detalhe de um aluno
router.get('/alunos/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).send('ID invalido');

    const { rows } = await query(
      `SELECT al.id, al.matricula, al.telefone, al.ativo,
              u.nome, u.email,
              pl.nome AS plano, pl.aulas_semana
         FROM alunos al
         JOIN usuarios u ON u.id = al.usuario_id
         LEFT JOIN planos pl ON pl.id = al.plano_id
        WHERE al.id = ?`,
      [id]
    );
    const aluno = rows[0];
    if (!aluno) return res.status(404).send('Aluno nao encontrado');

    const { rows: historico } = await query(
      `SELECT DATE_FORMAT(a.data, '%d/%m/%Y')      AS data,
              TIME_FORMAT(t.hora_inicio, '%H:%i') AS hora,
              md.nome AS modalidade,
              t.professor,
              p.presente
         FROM presencas p
         JOIN aulas a        ON a.id = p.aula_id
         JOIN turmas t       ON t.id = a.turma_id
         JOIN modalidades md ON md.id = t.modalidade_id
        WHERE p.aluno_id = ? AND a.data <= CURDATE()
        ORDER BY a.data DESC, t.hora_inicio DESC
        LIMIT 60`,
      [id]
    );

    const registros = historico.map((h) => ({ ...h, presente: Boolean(h.presente) }));
    const total = registros.length;
    const presentes = registros.filter((h) => h.presente).length;
    const percentual = total ? Math.round((presentes / total) * 1000) / 10 : 0;

    res.render('admin/aluno', {
      usuario: req.session.user,
      aluno,
      historico: registros,
      percentual,
      presentes,
      total,
      menu: 'alunos',
    });
  } catch (err) {
    next(err);
  }
});

// Tela de chamada: aula do dia, alunos matriculados, marcar presenca
router.get('/presencas', async (req, res, next) => {
  try {
    const data = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.data || ''))
      ? req.query.data
      : null;

    const { rows: aulas } = await query(
      `SELECT a.id,
              DATE_FORMAT(a.data, '%Y-%m-%d')     AS data,
              TIME_FORMAT(t.hora_inicio, '%H:%i') AS hora_inicio,
              TIME_FORMAT(t.hora_fim, '%H:%i')    AS hora_fim,
              md.nome AS modalidade,
              t.professor,
              (SELECT COUNT(*) FROM matriculas m WHERE m.turma_id = t.id AND m.ativo = 1) AS inscritos,
              (SELECT COUNT(*) FROM presencas p WHERE p.aula_id = a.id AND p.presente = 1) AS presentes
         FROM aulas a
         JOIN turmas t       ON t.id = a.turma_id
         JOIN modalidades md ON md.id = t.modalidade_id
        WHERE a.data = COALESCE(?, CURDATE())
        ORDER BY t.hora_inicio`,
      [data]
    );

    let detalhe = null;
    const aulaSel = Number(req.query.aula);
    if (Number.isInteger(aulaSel) && aulaSel > 0) {
      const { rows: info } = await query(
        `SELECT a.id,
                DATE_FORMAT(a.data, '%Y-%m-%d')     AS data,
                TIME_FORMAT(t.hora_inicio, '%H:%i') AS hora_inicio,
                md.nome AS modalidade,
                t.professor
           FROM aulas a
           JOIN turmas t       ON t.id = a.turma_id
           JOIN modalidades md ON md.id = t.modalidade_id
          WHERE a.id = ?`,
        [aulaSel]
      );
      if (info[0]) {
        const { rows: alunos } = await query(
          `SELECT al.id, u.nome, al.matricula,
                  COALESCE(p.presente, 0) AS presente,
                  p.id IS NOT NULL        AS registrado
             FROM matriculas m
             JOIN alunos al    ON al.id = m.aluno_id
             JOIN usuarios u   ON u.id = al.usuario_id
             LEFT JOIN presencas p ON p.aula_id = ? AND p.aluno_id = al.id
            WHERE m.turma_id = (SELECT turma_id FROM aulas WHERE id = ?)
              AND m.ativo = 1
            ORDER BY u.nome`,
          [aulaSel, aulaSel]
        );
        detalhe = {
          aula: info[0],
          alunos: alunos.map((a) => ({ ...a, presente: Boolean(a.presente), registrado: Boolean(a.registrado) })),
        };
      }
    }

    res.render('admin/presencas', {
      usuario: req.session.user,
      aulas,
      detalhe,
      data: data || new Date().toISOString().slice(0, 10),
      menu: 'presencas',
    });
  } catch (err) {
    next(err);
  }
});

// Grava/atualiza presenca
router.post('/presencas', async (req, res, next) => {
  try {
    const aulaId = Number(req.body.aula_id);
    const alunoId = Number(req.body.aluno_id);
    const presente = req.body.presente === '1' || req.body.presente === 'on';
    if (!Number.isInteger(aulaId) || !Number.isInteger(alunoId)) {
      return res.status(400).send('Dados invalidos');
    }

    await query(
      `INSERT INTO presencas (aula_id, aluno_id, presente)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE presente = VALUES(presente), registrado_em = NOW()`,
      [aulaId, alunoId, presente ? 1 : 0]
    );

    return res.redirect('/admin/presencas?data=' + encodeURIComponent(req.body.data || '') + '&aula=' + aulaId);
  } catch (err) {
    next(err);
  }
});

// Grade completa de turmas
router.get('/turmas', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT t.id, md.nome AS modalidade, t.professor, t.dia_semana,
              TIME_FORMAT(t.hora_inicio, '%H:%i') AS hora_inicio,
              TIME_FORMAT(t.hora_fim, '%H:%i')    AS hora_fim,
              t.capacidade,
              (SELECT COUNT(*) FROM matriculas m WHERE m.turma_id = t.id AND m.ativo = 1) AS inscritos
         FROM turmas t
         JOIN modalidades md ON md.id = t.modalidade_id
        ORDER BY t.dia_semana, t.hora_inicio`
    );
    res.render('admin/turmas', {
      usuario: req.session.user,
      turmas: rows.map((t) => ({ ...t, dia_nome: DIAS[t.dia_semana] })),
      menu: 'turmas',
    });
  } catch (err) {
    next(err);
  }
});

// Planos de treino: situacao de cada aluno + geracao do modelo padrao
router.get('/treinos', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT al.id, u.nome, al.matricula, pl.nome AS plano,
              (SELECT COUNT(*) FROM treinos t
                WHERE t.aluno_id = al.id AND t.ativo = 1) AS planos,
              (SELECT COUNT(*) FROM treino_itens i
                 JOIN treinos t ON t.id = i.treino_id
                WHERE t.aluno_id = al.id AND t.ativo = 1) AS exercicios
         FROM alunos al
         JOIN usuarios u     ON u.id = al.usuario_id
         LEFT JOIN planos pl ON pl.id = al.plano_id
        ORDER BY u.nome`
    );

    res.render('admin/treinos', {
      usuario: req.session.user,
      alunos: rows.map((a) => ({
        ...a,
        planos: Number(a.planos) || 0,
        exercicios: Number(a.exercicios) || 0,
      })),
      aviso: req.query.ok || null,
      erro: req.query.erro || null,
      menu: 'treinos',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/treinos/:id/gerar', async (req, res, next) => {
  const conexao = await getConnection().catch(() => null);
  try {
    const alunoId = Number(req.params.id);
    if (!conexao || !Number.isInteger(alunoId) || alunoId <= 0) {
      return res.redirect('/admin/treinos?erro=' + encodeURIComponent('Aluno invalido.'));
    }

    const { rows } = await query(
      'SELECT COUNT(*) AS n FROM treinos WHERE aluno_id = ? AND ativo = 1',
      [alunoId]
    );
    if (Number(rows[0] && rows[0].n) > 0) {
      return res.redirect('/admin/treinos?erro=' + encodeURIComponent('Este aluno ja possui um plano ativo.'));
    }

    await conexao.beginTransaction();
    const [resultado] = await conexao.execute(
      `INSERT INTO treinos (aluno_id, nome, objetivo, nivel, observacoes)
       VALUES (?, ?, ?, ?, ?)`,
      [alunoId, TREINO_MODELO.nome, TREINO_MODELO.objetivo, TREINO_MODELO.nivel, TREINO_MODELO.observacoes]
    );

    let ordem = 1;
    for (const item of TREINO_MODELO.itens) {
      await conexao.execute(
        `INSERT INTO treino_itens (treino_id, dia, exercicio, series, repeticoes, descanso, ordem)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [resultado.insertId, item.dia, item.exercicio, item.series, item.repeticoes, item.descanso, ordem]
      );
      ordem += 1;
    }
    await conexao.commit();

    return res.redirect('/admin/treinos?ok=' + encodeURIComponent('Plano de treino gerado.'));
  } catch (err) {
    if (conexao) await conexao.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conexao) conexao.release();
  }
});

module.exports = router;
