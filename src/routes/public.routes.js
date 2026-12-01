'use strict';

// Paginas publicas: vitrine da academia, planos e previa da comunidade.
// Todas as consultas sao tolerantes a falha para que o site continue no ar
// mesmo antes da migracao social ser aplicada.

const express = require('express');
const { query } = require('../db');

const router = express.Router();

const DIAS = ['Domingo', 'Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado'];

async function tentar(sql, params) {
  try {
    const { rows } = await query(sql, params || []);
    return rows;
  } catch (err) {
    console.warn('[site] consulta indisponivel:', err.message);
    return [];
  }
}

function beneficiosDoPlano(plano) {
  const aulas = Number(plano.aulas_semana) || 3;
  const lista = [
    'Musculacao e area de cardio',
    `${aulas} aulas por semana`,
    'Acompanhamento de frequencia no painel',
  ];
  if (aulas >= 5) lista.push('Aulas coletivas: Cross, Yoga e Spinning');
  if (aulas >= 7) lista.push('Acesso livre a todas as turmas');
  lista.push('Mural da comunidade com fotos e resultados');
  return lista;
}

function comBeneficios(planos) {
  return planos.map((p) => ({
    ...p,
    valor_mensal: Number(p.valor_mensal) || 0,
    aulas_semana: Number(p.aulas_semana) || 3,
    beneficios: beneficiosDoPlano(p),
  }));
}

async function carregarPlanos() {
  const rows = await tentar(
    'SELECT id, nome, aulas_semana, valor_mensal FROM planos ORDER BY valor_mensal, id'
  );
  return comBeneficios(rows);
}

async function carregarModalidades() {
  return tentar(
    `SELECT m.id, m.nome, m.descricao,
            (SELECT COUNT(*) FROM turmas t WHERE t.modalidade_id = m.id) AS turmas
       FROM modalidades m
      ORDER BY m.nome`
  );
}

async function carregarGrade() {
  const rows = await tentar(
    `SELECT md.nome AS modalidade, t.professor, t.dia_semana,
            TIME_FORMAT(t.hora_inicio, '%H:%i') AS hora_inicio,
            TIME_FORMAT(t.hora_fim, '%H:%i')    AS hora_fim,
            t.capacidade
       FROM turmas t
       JOIN modalidades md ON md.id = t.modalidade_id
      ORDER BY t.dia_semana, t.hora_inicio`
  );
  return rows.map((t) => ({ ...t, dia_nome: DIAS[t.dia_semana] }));
}

async function carregarNumeros() {
  const rows = await tentar(
    `SELECT (SELECT COUNT(*) FROM alunos WHERE ativo = 1) AS alunos,
            (SELECT COUNT(*) FROM turmas)                 AS turmas,
            (SELECT COUNT(*) FROM modalidades)            AS modalidades,
            (SELECT COUNT(*) FROM presencas)              AS checkins`
  );
  const r = rows[0] || {};
  return {
    alunos: Number(r.alunos) || 0,
    turmas: Number(r.turmas) || 0,
    modalidades: Number(r.modalidades) || 0,
    checkins: Number(r.checkins) || 0,
  };
}

async function carregarComunidade(limite) {
  const posts = await tentar(
    `SELECT p.id, p.imagem, p.legenda,
            DATE_FORMAT(p.criado_em, '%d/%m/%Y') AS data,
            u.nome AS autor
       FROM postagens p
       JOIN alunos al   ON al.id = p.aluno_id
       JOIN usuarios u  ON u.id = al.usuario_id
      ORDER BY p.criado_em DESC, p.id DESC
      LIMIT ?`,
    [Number(limite) || 3]
  );
  return posts;
}

router.get('/', async (req, res, next) => {
  try {
    const [planos, modalidades, numeros, posts] = await Promise.all([
      carregarPlanos(),
      carregarModalidades(),
      carregarNumeros(),
      carregarComunidade(3),
    ]);

    res.render('home', {
      titulo: 'Treino, constancia e comunidade',
      planos,
      modalidades,
      numeros,
      posts,
      menu: 'home',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/planos', async (req, res, next) => {
  try {
    const [planos, modalidades, grade] = await Promise.all([
      carregarPlanos(),
      carregarModalidades(),
      carregarGrade(),
    ]);

    res.render('planos', {
      titulo: 'Planos e modalidades',
      planos,
      modalidades,
      grade,
      menu: 'planos',
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
