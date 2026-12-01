'use strict';

// Plano de treinos do aluno (ficha montada pela academia).

const express = require('express');
const { query } = require('../db');
const { requireAluno } = require('../auth');
const { DIAS_ORDEM, agruparPorDia } = require('../treino-modelo');

const router = express.Router();

router.get('/treino', requireAluno, async (req, res, next) => {
  try {
    const alunoId = req.session.user.alunoId;

    const { rows: planos } = await query(
      `SELECT id, nome, objetivo, nivel, observacoes,
              DATE_FORMAT(criado_em, '%d/%m/%Y') AS criado
         FROM treinos
        WHERE aluno_id = ? AND ativo = 1
        ORDER BY id DESC
        LIMIT 1`,
      [alunoId]
    );

    const treino = planos[0] || null;
    let dias = [];
    let totalExercicios = 0;

    if (treino) {
      const campoDia = DIAS_ORDEM.map(() => '?').join(', ');
      const { rows: itens } = await query(
        `SELECT dia, exercicio, series, repeticoes, descanso
           FROM treino_itens
          WHERE treino_id = ?
          ORDER BY FIELD(dia, ${campoDia}), ordem, id`,
        [treino.id, ...DIAS_ORDEM]
      );
      dias = agruparPorDia(itens);
      totalExercicios = itens.length;
    }

    res.render('treino', {
      titulo: 'Meu treino',
      usuario: req.session.user,
      treino,
      dias,
      totalExercicios,
      menu: 'treino',
    });
  } catch (err) {
    if (err && err.code === 'ER_NO_SUCH_TABLE') {
      return res.render('treino', {
        titulo: 'Meu treino',
        usuario: req.session.user,
        treino: null,
        dias: [],
        totalExercicios: 0,
        menu: 'treino',
        erro: 'Os planos de treino ainda nao foram ativados. Rode a migracao social no banco.',
      });
    }
    next(err);
  }
});

module.exports = router;
