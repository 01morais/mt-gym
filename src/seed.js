'use strict';

require('dotenv').config();

const bcrypt = require('bcryptjs');
const { query, getConnection, encerrar } = require('./db');

const SENHA_PADRAO = 'academia123';

// Dia da semana: 0 = domingo ... 6 = sabado
const MODALIDADES = [
  { nome: 'Musculacao', descricao: 'Treino de forca com acompanhamento.' },
  { nome: 'Cross Training', descricao: 'Treino funcional de alta intensidade.' },
  { nome: 'Yoga', descricao: 'Mobilidade, respiracao e alongamento.' },
  { nome: 'Spinning', descricao: 'Aula de bike indoor.' },
];

const PLANOS = [
  { nome: 'Mensal 3x', aulas_semana: 3, valor_mensal: 129.9 },
  { nome: 'Mensal 5x', aulas_semana: 5, valor_mensal: 179.9 },
  { nome: 'Livre', aulas_semana: 7, valor_mensal: 229.9 },
];

const TURMAS = [
  { modalidade: 'Musculacao', professor: 'Rafael Lima', dia_semana: 1, hora_inicio: '07:00', hora_fim: '08:00', capacidade: 25 },
  { modalidade: 'Musculacao', professor: 'Rafael Lima', dia_semana: 3, hora_inicio: '18:00', hora_fim: '19:00', capacidade: 25 },
  { modalidade: 'Cross Training', professor: 'Bianca Souza', dia_semana: 2, hora_inicio: '06:30', hora_fim: '07:30', capacidade: 18 },
  { modalidade: 'Cross Training', professor: 'Bianca Souza', dia_semana: 4, hora_inicio: '19:00', hora_fim: '20:00', capacidade: 18 },
  { modalidade: 'Yoga', professor: 'Marina Alves', dia_semana: 2, hora_inicio: '20:00', hora_fim: '21:00', capacidade: 15 },
  { modalidade: 'Yoga', professor: 'Marina Alves', dia_semana: 6, hora_inicio: '09:00', hora_fim: '10:00', capacidade: 15 },
  { modalidade: 'Spinning', professor: 'Diego Martins', dia_semana: 5, hora_inicio: '18:30', hora_fim: '19:15', capacidade: 20 },
  { modalidade: 'Spinning', professor: 'Diego Martins', dia_semana: 6, hora_inicio: '10:00', hora_fim: '10:45', capacidade: 20 },
];

const ALUNOS = [
  { nome: 'Joao Pedro Almeida', email: 'aluno@academia.local', matricula: '2026-0001', telefone: '(11) 99999-1111', plano: 'Mensal 5x', turmas: ['Musculacao', 1, '07:00', 'Cross Training', 2, '06:30', 'Yoga', 2, '20:00', 'Spinning', 5, '18:30'] },
  { nome: 'Carla Nogueira', email: 'carla@academia.local', matricula: '2026-0002', telefone: '(11) 99999-2222', plano: 'Livre', turmas: ['Musculacao', 3, '18:00', 'Cross Training', 4, '19:00', 'Yoga', 6, '09:00'] },
  { nome: 'Thiago Ramos', email: 'thiago@academia.local', matricula: '2026-0003', telefone: '(11) 99999-3333', plano: 'Mensal 3x', turmas: ['Cross Training', 2, '06:30', 'Spinning', 6, '10:00'] },
];

function toISODate(d) {
  return d.toISOString().slice(0, 10);
}

function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

// mysql2 devolve [resultado, campos]; INSERT tem insertId
async function insert(conn, sql, params) {
  const [result] = await conn.execute(sql, params);
  return result.insertId;
}

async function main() {
  const conn = await getConnection();
  try {
    const [existentes] = await conn.execute('SELECT COUNT(*) AS n FROM usuarios');
    if (Number(existentes[0].n) > 0) {
      console.log('[seed] banco ja possui usuarios. Nada a fazer.');
      return;
    }

    await conn.beginTransaction();

    const planoId = {};
    for (const p of PLANOS) {
      const id = await insert(
        conn,
        'INSERT INTO planos (nome, aulas_semana, valor_mensal) VALUES (?, ?, ?)',
        [p.nome, p.aulas_semana, p.valor_mensal]
      );
      planoId[p.nome] = id;
    }

    const modId = {};
    for (const m of MODALIDADES) {
      const id = await insert(
        conn,
        'INSERT INTO modalidades (nome, descricao) VALUES (?, ?)',
        [m.nome, m.descricao]
      );
      modId[m.nome] = id;
    }

    const turmaChave = {};
    const turmaIds = [];
    for (const t of TURMAS) {
      const id = await insert(
        conn,
        `INSERT INTO turmas (modalidade_id, professor, dia_semana, hora_inicio, hora_fim, capacidade)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [modId[t.modalidade], t.professor, t.dia_semana, t.hora_inicio, t.hora_fim, t.capacidade]
      );
      turmaChave[`${t.modalidade}|${t.dia_semana}|${t.hora_inicio.slice(0, 5)}`] = id;
      turmaIds.push({ id, ...t });
    }

    // aulas: 8 semanas atras ate 2 semanas na frente
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const inicio = addDays(hoje, -56);
    const fim = addDays(hoje, 14);
    const aulasPorTurma = {};
    for (const t of turmaIds) aulasPorTurma[t.id] = [];

    for (let d = new Date(inicio); d <= fim; d = addDays(d, 1)) {
      const dia = d.getDay();
      for (const t of turmaIds) {
        if (t.dia_semana !== dia) continue;
        await conn.execute(
          'INSERT IGNORE INTO aulas (turma_id, data) VALUES (?, ?)',
          [t.id, toISODate(d)]
        );
      }
    }
    for (const t of turmaIds) {
      const [linhas] = await conn.execute(
        'SELECT id, DATE_FORMAT(data, \'%Y-%m-%d\') AS data FROM aulas WHERE turma_id = ? ORDER BY data',
        [t.id]
      );
      aulasPorTurma[t.id] = linhas;
    }

    const senhaHash = await bcrypt.hash(SENHA_PADRAO, 10);

    const adminId = await insert(
      conn,
      'INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)',
      ['Administracao MT GYM', 'admin@academia.local', senhaHash, 'admin']
    );

    for (const a of ALUNOS) {
      const usuarioId = await insert(
        conn,
        'INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)',
        [a.nome, a.email, senhaHash, 'aluno']
      );
      const alunoId = await insert(
        conn,
        'INSERT INTO alunos (usuario_id, plano_id, matricula, telefone) VALUES (?, ?, ?, ?)',
        [usuarioId, planoId[a.plano], a.matricula, a.telefone]
      );

      for (let i = 0; i < a.turmas.length; i += 3) {
        const chave = `${a.turmas[i]}|${a.turmas[i + 1]}|${a.turmas[i + 2]}`;
        const turmaId = turmaChave[chave];
        if (!turmaId) continue;

        await conn.execute(
          'INSERT IGNORE INTO matriculas (aluno_id, turma_id) VALUES (?, ?)',
          [alunoId, turmaId]
        );

        // presencas apenas em aulas passadas; padrao deterministico
        for (const aula of aulasPorTurma[turmaId]) {
          if (aula.data > toISODate(hoje)) continue;
          const diaDoMes = Number(aula.data.slice(8, 10));
          const presente = (diaDoMes + alunoId * 3 + turmaId * 5) % 10 < 8;
          await conn.execute(
            'INSERT IGNORE INTO presencas (aula_id, aluno_id, presente) VALUES (?, ?, ?)',
            [aula.id, alunoId, presente ? 1 : 0]
          );
        }
      }
    }

    await conn.commit();
    console.log('[seed] concluido. admin id=' + adminId);
    console.log('[seed] admin@academia.local / ' + SENHA_PADRAO);
    console.log('[seed] aluno@academia.local / ' + SENHA_PADRAO);
  } catch (err) {
    await conn.rollback();
    console.error('[seed] falhou:', err.message);
    process.exitCode = 1;
  } finally {
    conn.release();
    await encerrar();
  }
}

main().catch((err) => {
  console.error('[seed] erro fatal:', err.message);
  process.exitCode = 1;
});
