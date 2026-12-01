'use strict';

const express = require('express');
const { query } = require('../db');
const { requireAluno } = require('../auth');

const router = express.Router();

const DIAS = ['Domingo', 'Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado'];

// Dados de cabecalho do aluno (plano, matricula)
async function carregarAluno(alunoId) {
  const { rows } = await query(
    `SELECT al.id, al.matricula, al.telefone, al.ativo,
            u.nome, u.email,
            pl.nome AS plano, pl.aulas_semana, pl.valor_mensal
       FROM alunos al
       JOIN usuarios u ON u.id = al.usuario_id
       LEFT JOIN planos pl ON pl.id = al.plano_id
      WHERE al.id = ?`,
    [alunoId]
  );
  return rows[0] || null;
}

// Resumo de frequencia: total de aulas, presencas, faltas e percentual
async function resumoFrequencia(alunoId) {
  const { rows } = await query(
    `SELECT COUNT(*)                                                          AS total,
            CAST(SUM(CASE WHEN p.presente = 1 THEN 1 ELSE 0 END) AS UNSIGNED)  AS presentes,
            CAST(SUM(CASE WHEN p.presente = 0 THEN 1 ELSE 0 END) AS UNSIGNED)  AS faltas
       FROM presencas p
       JOIN aulas a      ON a.id = p.aula_id
       JOIN matriculas m ON m.turma_id = a.turma_id AND m.aluno_id = ? AND m.ativo = 1
      WHERE a.data <= CURDATE()`,
    [alunoId]
  );
  const r = rows[0] || { total: 0, presentes: 0, faltas: 0 };
  const total = Number(r.total) || 0;
  const presentes = Number(r.presentes) || 0;
  const faltas = Number(r.faltas) || 0;
  const percentual = total > 0 ? Math.round((presentes / total) * 1000) / 10 : 0;
  return { total, presentes, faltas, percentual };
}

// Presencas por mes (ultimos 6 meses) para o grafico de barras
async function resumoMensal(alunoId) {
  const { rows } = await query(
    `SELECT DATE_FORMAT(a.data, '%Y-%m')                                     AS mes,
            COUNT(*)                                                          AS total,
            CAST(SUM(CASE WHEN p.presente = 1 THEN 1 ELSE 0 END) AS UNSIGNED)  AS presentes
       FROM presencas p
       JOIN aulas a      ON a.id = p.aula_id
       JOIN matriculas m ON m.turma_id = a.turma_id AND m.aluno_id = ? AND m.ativo = 1
      WHERE a.data <= CURDATE()
        AND a.data >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
      GROUP BY DATE_FORMAT(a.data, '%Y-%m')
      ORDER BY mes`,
    [alunoId]
  );
  return rows.map((r) => {
    const total = Number(r.total) || 0;
    const presentes = Number(r.presentes) || 0;
    return {
      mes: r.mes,
      total,
      presentes,
      percentual: total > 0 ? Math.round((presentes / total) * 1000) / 10 : 0,
    };
  });
}

// Presencas nas ultimas 4 semanas frente ao plano
async function frequenciaRecente(alunoId) {
  const { rows } = await query(
    `SELECT COUNT(*) AS presentes
       FROM presencas p
       JOIN aulas a      ON a.id = p.aula_id
       JOIN matriculas m ON m.turma_id = a.turma_id AND m.aluno_id = ? AND m.ativo = 1
      WHERE p.presente = 1
        AND a.data <= CURDATE()
        AND a.data >= DATE_SUB(CURDATE(), INTERVAL 28 DAY)`,
    [alunoId]
  );
  return rows[0] ? Number(rows[0].presentes) || 0 : 0;
}

async function proximasAulas(alunoId, limite = 8) {
  const { rows } = await query(
    `SELECT DATE_FORMAT(a.data, '%Y-%m-%d')  AS data,
            a.data = CURDATE()               AS hoje,
            TIME_FORMAT(t.hora_inicio, '%H:%i') AS hora_inicio,
            TIME_FORMAT(t.hora_fim, '%H:%i')    AS hora_fim,
            md.nome AS modalidade,
            t.professor
       FROM aulas a
       JOIN turmas t       ON t.id = a.turma_id
       JOIN modalidades md ON md.id = t.modalidade_id
       JOIN matriculas m   ON m.turma_id = t.id AND m.aluno_id = ? AND m.ativo = 1
      WHERE a.data >= CURDATE()
      ORDER BY a.data, t.hora_inicio
      LIMIT ?`,
    [alunoId, Number(limite)]
  );
  return rows.map((r) => ({ ...r, hoje: Boolean(r.hoje) }));
}

async function matriculasDoAluno(alunoId) {
  const { rows } = await query(
    `SELECT t.id,
            md.nome AS modalidade,
            t.professor,
            t.dia_semana,
            TIME_FORMAT(t.hora_inicio, '%H:%i') AS hora_inicio,
            TIME_FORMAT(t.hora_fim, '%H:%i')    AS hora_fim,
            (SELECT COUNT(*) FROM matriculas x WHERE x.turma_id = t.id AND x.ativo = 1) AS inscritos,
            t.capacidade
       FROM matriculas m
       JOIN turmas t        ON t.id = m.turma_id
       JOIN modalidades md  ON md.id = t.modalidade_id
      WHERE m.aluno_id = ? AND m.ativo = 1
      ORDER BY t.dia_semana, t.hora_inicio`,
    [alunoId]
  );
  return rows.map((r) => ({ ...r, dia_nome: DIAS[r.dia_semana] }));
}

async function historico(alunoId, limite = 40) {
  const { rows } = await query(
    `SELECT DATE_FORMAT(a.data, '%d/%m/%Y')     AS data,
            TIME_FORMAT(t.hora_inicio, '%H:%i') AS hora,
            md.nome AS modalidade,
            t.professor,
            p.presente
       FROM presencas p
       JOIN aulas a        ON a.id = p.aula_id
       JOIN turmas t       ON t.id = a.turma_id
       JOIN modalidades md ON md.id = t.modalidade_id
       JOIN matriculas m   ON m.turma_id = a.turma_id AND m.aluno_id = ? AND m.ativo = 1
      WHERE a.data <= CURDATE()
      ORDER BY a.data DESC, t.hora_inicio DESC
      LIMIT ?`,
    [alunoId, Number(limite)]
  );
  return rows.map((r) => ({ ...r, presente: Boolean(r.presente) }));
}

// ---------- rotas ----------

router.get('/', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  return res.redirect(req.session.user.papel === 'admin' ? '/admin' : '/dashboard');
});

router.get('/dashboard', requireAluno, async (req, res, next) => {
  try {
    const alunoId = req.session.user.alunoId;
    const [aluno, resumo, proximas, mensal, recentes, turmas] = await Promise.all([
      carregarAluno(alunoId),
      resumoFrequencia(alunoId),
      proximasAulas(alunoId, 4),
      resumoMensal(alunoId),
      frequenciaRecente(alunoId),
      matriculasDoAluno(alunoId),
    ]);

    if (!aluno) {
      return res.status(404).render('erro', {
        usuario: req.session.user,
        titulo: 'Cadastro nao encontrado',
        mensagem: 'Seu usuario existe, mas nao ha cadastro de aluno vinculado.',
      });
    }

    const meta = (aluno.aulas_semana || 3) * 4;
    const aderencia = meta > 0 ? Math.min(100, Math.round((recentes / meta) * 100)) : 0;

    res.render('dashboard', {
      usuario: req.session.user,
      aluno,
      resumo,
      proximas,
      mensal,
      turmas,
      aderencia,
      meta,
      recentes,
      dias: DIAS,
      aviso: req.query.novo
        ? 'Matricula concluida! Seu acesso esta ativo e a ficha de treino ja esta no menu "Treino".'
        : null,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/frequencias', requireAluno, async (req, res, next) => {
  try {
    const alunoId = req.session.user.alunoId;
    const [aluno, resumo, mensal, lista, turmas, recentes] = await Promise.all([
      carregarAluno(alunoId),
      resumoFrequencia(alunoId),
      resumoMensal(alunoId),
      historico(alunoId, 60),
      matriculasDoAluno(alunoId),
      frequenciaRecente(alunoId),
    ]);

    if (!aluno) {
      return res.status(404).render('erro', {
        usuario: req.session.user,
        titulo: 'Cadastro nao encontrado',
        mensagem: 'Seu usuario existe, mas nao ha cadastro de aluno vinculado.',
      });
    }

    const meta = (aluno.aulas_semana || 3) * 4;
    const aderencia = meta > 0 ? Math.min(100, Math.round((recentes / meta) * 100)) : 0;

    res.render('frequencias', {
      usuario: req.session.user,
      aluno,
      resumo,
      mensal,
      historico: lista,
      turmas,
      aderencia,
      meta,
      recentes,
      dias: DIAS,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/aulas', requireAluno, async (req, res, next) => {
  try {
    const alunoId = req.session.user.alunoId;
    const [turmas, proximas] = await Promise.all([
      matriculasDoAluno(alunoId),
      proximasAulas(alunoId, 20),
    ]);
    const grade = DIAS.map((nome, indice) => ({
      nome,
      indice,
      turmas: turmas.filter((t) => t.dia_semana === indice),
    }));

    res.render('aulas', {
      usuario: req.session.user,
      turmas,
      grade,
      proximas,
    });
  } catch (err) {
    next(err);
  }
});

// API simples consumida pelos graficos (opcional para o front)
router.get('/api/frequencia', requireAluno, async (req, res, next) => {
  try {
    const alunoId = req.session.user.alunoId;
    const [resumo, mensal] = await Promise.all([
      resumoFrequencia(alunoId),
      resumoMensal(alunoId),
    ]);
    res.json({ resumo, mensal });
  } catch (err) {
    next(err);
  }
});

module.exports = { router, DIAS };
