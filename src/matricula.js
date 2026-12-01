'use strict';

// Regras de matricula usadas tanto pela administracao quanto pelo
// cadastro publico (aluno escolhe o plano e cria o proprio acesso).

const { TREINO_MODELO } = require('./treino-modelo');

async function gerarMatricula(conexao) {
  const ano = new Date().getFullYear();
  const [rows] = await conexao.execute(
    `SELECT matricula
       FROM alunos
      WHERE matricula LIKE ?
      ORDER BY CAST(SUBSTRING_INDEX(matricula, '-', -1) AS UNSIGNED) DESC
      LIMIT 1`,
    [`${ano}-%`]
  );

  let sequencia = 1;
  if (rows[0] && rows[0].matricula) {
    const partes = String(rows[0].matricula).split('-');
    const numero = Number(partes[partes.length - 1]);
    if (Number.isInteger(numero) && numero >= 0) sequencia = numero + 1;
  }

  return `${ano}-${String(sequencia).padStart(4, '0')}`;
}

async function criarTreinoPadrao(conexao, alunoId) {
  const [existente] = await conexao.execute(
    'SELECT id FROM treinos WHERE aluno_id = ? AND ativo = 1 LIMIT 1',
    [alunoId]
  );
  if (existente.length > 0) return false;

  const [novo] = await conexao.execute(
    `INSERT INTO treinos (aluno_id, nome, objetivo, nivel, observacoes)
     VALUES (?, ?, ?, ?, ?)`,
    [alunoId, TREINO_MODELO.nome, TREINO_MODELO.objetivo, TREINO_MODELO.nivel, TREINO_MODELO.observacoes]
  );

  const treinoId = novo && novo.insertId;
  if (!treinoId) return true;

  let ordem = 1;
  for (const item of TREINO_MODELO.itens) {
    await conexao.execute(
      `INSERT INTO treino_itens (treino_id, dia, exercicio, series, repeticoes, descanso, ordem)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [treinoId, item.dia, item.exercicio, item.series, item.repeticoes, item.descanso, ordem]
    );
    ordem += 1;
  }
  return true;
}

async function turmasComVagas(conexao, ids) {
  if (ids.length === 0) return [];
  const marcadores = ids.map(() => '?').join(',');
  const [rows] = await conexao.execute(
    `SELECT t.id, t.capacidade,
            (SELECT COUNT(*) FROM matriculas m
              WHERE m.turma_id = t.id AND m.ativo = 1) AS inscritos
       FROM turmas t
      WHERE t.id IN (${marcadores})`,
    ids
  );
  return rows.map((t) => ({ ...t, inscritos: Number(t.inscritos) || 0, capacidade: Number(t.capacidade) || 0 }));
}

module.exports = { gerarMatricula, criarTreinoPadrao, turmasComVagas };
