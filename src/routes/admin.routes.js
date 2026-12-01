'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const { query, getConnection } = require('../db');
const { requireAdmin } = require('../auth');
const { DIAS } = require('./app.routes');
const { TREINO_MODELO } = require('../treino-modelo');

const router = express.Router();

router.use(requireAdmin);

// ---------- helpers de matricula ----------

function listaIds(valor) {
  if (valor === undefined || valor === null || valor === '') return [];
  const bruto = Array.isArray(valor) ? valor : [valor];
  const vistos = new Set();
  for (const item of bruto) {
    const n = Number(item);
    if (Number.isInteger(n) && n > 0) vistos.add(n);
  }
  return [...vistos];
}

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

// Formulario de matricula de novo aluno
router.get('/alunos/novo', async (req, res, next) => {
  try {
    const { rows: planos } = await query(
      'SELECT id, nome, aulas_semana, valor_mensal FROM planos ORDER BY valor_mensal, id'
    );
    const { rows: turmas } = await query(
      `SELECT t.id, md.nome AS modalidade, t.professor, t.dia_semana,
              TIME_FORMAT(t.hora_inicio, '%H:%i') AS hora_inicio,
              TIME_FORMAT(t.hora_fim, '%H:%i')    AS hora_fim,
              t.capacidade,
              (SELECT COUNT(*) FROM matriculas m
                WHERE m.turma_id = t.id AND m.ativo = 1) AS inscritos
         FROM turmas t
         JOIN modalidades md ON md.id = t.modalidade_id
        ORDER BY t.dia_semana, t.hora_inicio`
    );

    res.render('admin/aluno-novo', {
      usuario: req.session.user,
      planos: planos.map((p) => ({ ...p, valor_mensal: Number(p.valor_mensal) || 0 })),
      turmas: turmas.map((t) => ({
        ...t,
        dia_nome: DIAS[t.dia_semana],
        inscritos: Number(t.inscritos) || 0,
        capacidade: Number(t.capacidade) || 0,
      })),
      erro: req.query.erro || null,
      aviso: req.query.ok || null,
      menu: 'alunos',
    });
  } catch (err) {
    next(err);
  }
});

// Cria usuario + aluno + matriculas nas turmas (e opcionalmente a ficha padrao)
router.post('/alunos', async (req, res, next) => {
  const conexao = await getConnection().catch(() => null);
  let transacao = false;

  const falhar = (mensagem) =>
    res.redirect('/admin/alunos/novo?erro=' + encodeURIComponent(mensagem));

  try {
    if (!conexao) return falhar('Banco de dados indisponivel no momento.');

    const nome = String(req.body.nome || '').trim().replace(/\s+/g, ' ');
    const email = String(req.body.email || '').trim().toLowerCase();
    const senha = String(req.body.senha || '');
    const telefone = String(req.body.telefone || '').trim().slice(0, 30) || null;
    const matriculaInformada = String(req.body.matricula || '').trim().slice(0, 40);
    const planoId = Number(req.body.plano_id) || null;
    const turmaIds = listaIds(req.body.turmas);
    const gerarTreino = req.body.gerar_treino === '1' || req.body.gerar_treino === 'on';

    if (nome.length < 3 || nome.length > 150) {
      return falhar('Informe o nome completo do aluno.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
      return falhar('Informe um e-mail valido.');
    }
    if (senha.length < 6 || senha.length > 72) {
      return falhar('A senha deve ter entre 6 e 72 caracteres.');
    }

    const { rows: emailExistente } = await query('SELECT id FROM usuarios WHERE email = ?', [email]);
    if (emailExistente.length > 0) {
      return falhar('Ja existe um usuario com este e-mail.');
    }

    if (planoId) {
      const { rows: plano } = await query('SELECT id FROM planos WHERE id = ?', [planoId]);
      if (plano.length === 0) return falhar('Plano selecionado nao existe.');
    }

    let matricula = matriculaInformada;
    if (matricula) {
      const { rows: matriculaExistente } = await query('SELECT id FROM alunos WHERE matricula = ?', [matricula]);
      if (matriculaExistente.length > 0) return falhar('Esta matricula ja esta em uso.');
    } else {
      matricula = await gerarMatricula(conexao);
    }

    const turmas = await turmasComVagas(conexao, turmaIds);
    if (turmas.length !== turmaIds.length) {
      return falhar('Uma das turmas selecionadas nao existe.');
    }
    const lotadas = turmas.filter((t) => t.inscritos >= t.capacidade);
    if (lotadas.length > 0) {
      return falhar('Uma das turmas selecionadas ja esta lotada.');
    }

    const senhaHash = await bcrypt.hash(senha, 10);

    await conexao.beginTransaction();
    transacao = true;

    const [usuario] = await conexao.execute(
      'INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)',
      [nome, email, senhaHash, 'aluno']
    );

    const [aluno] = await conexao.execute(
      `INSERT INTO alunos (usuario_id, plano_id, matricula, telefone, ativo)
       VALUES (?, ?, ?, ?, 1)`,
      [usuario.insertId, planoId, matricula, telefone]
    );

    for (const turmaId of turmaIds) {
      await conexao.execute(
        `INSERT INTO matriculas (aluno_id, turma_id, ativo)
         VALUES (?, ?, 1)
         ON DUPLICATE KEY UPDATE ativo = 1`,
        [aluno.insertId, turmaId]
      );
    }

    if (gerarTreino) {
      await criarTreinoPadrao(conexao, aluno.insertId);
    }

    await conexao.commit();
    transacao = false;

    return res.redirect(
      '/admin/alunos/' + aluno.insertId + '?ok=' +
        encodeURIComponent('Aluno matriculado com sucesso. Matricula ' + matricula + '.')
    );
  } catch (err) {
    if (transacao) await conexao.rollback().catch(() => {});
    if (err && err.code === 'ER_DUP_ENTRY') {
      return falhar('E-mail ou matricula ja cadastrados.');
    }
    return next(err);
  } finally {
    if (conexao) conexao.release();
  }
});

// Atualiza plano, telefone e situacao do aluno
router.post('/alunos/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).send('ID invalido');

    const telefone = String(req.body.telefone || '').trim().slice(0, 30) || null;
    const planoId = Number(req.body.plano_id) || null;
    const ativo = req.body.ativo === '1' ? 1 : 0;

    if (planoId) {
      const { rows: plano } = await query('SELECT id FROM planos WHERE id = ?', [planoId]);
      if (plano.length === 0) {
        return res.redirect('/admin/alunos/' + id + '?erro=' + encodeURIComponent('Plano inexistente.'));
      }
    }

    await query(
      'UPDATE alunos SET telefone = ?, plano_id = ?, ativo = ? WHERE id = ?',
      [telefone, planoId, ativo, id]
    );

    return res.redirect('/admin/alunos/' + id + '?ok=' + encodeURIComponent('Dados do aluno atualizados.'));
  } catch (err) {
    next(err);
  }
});

// Atualiza as turmas em que o aluno esta matriculado
router.post('/alunos/:id/turmas', async (req, res, next) => {
  const conexao = await getConnection().catch(() => null);
  let transacao = false;

  try {
    const id = Number(req.params.id);
    if (!conexao || !Number.isInteger(id) || id <= 0) {
      return res.status(400).send('ID invalido');
    }

    const { rows: aluno } = await query('SELECT id FROM alunos WHERE id = ?', [id]);
    if (aluno.length === 0) return res.status(404).send('Aluno nao encontrado');

    const selecionadas = listaIds(req.body.turmas);
    const { rows: atuais } = await query(
      'SELECT turma_id FROM matriculas WHERE aluno_id = ? AND ativo = 1',
      [id]
    );
    const atuaisIds = new Set(atuais.map((m) => Number(m.turma_id)));
    const novas = selecionadas.filter((turmaId) => !atuaisIds.has(turmaId));

    const turmas = await turmasComVagas(conexao, novas);
    if (turmas.length !== novas.length) {
      return res.redirect('/admin/alunos/' + id + '?erro=' + encodeURIComponent('Turma inexistente.'));
    }
    const lotadas = turmas.filter((t) => t.inscritos >= t.capacidade);
    if (lotadas.length > 0) {
      return res.redirect('/admin/alunos/' + id + '?erro=' + encodeURIComponent('Turma lotada.'));
    }

    await conexao.beginTransaction();
    transacao = true;

    await conexao.execute('UPDATE matriculas SET ativo = 0 WHERE aluno_id = ?', [id]);
    for (const turmaId of selecionadas) {
      await conexao.execute(
        `INSERT INTO matriculas (aluno_id, turma_id, ativo)
         VALUES (?, ?, 1)
         ON DUPLICATE KEY UPDATE ativo = 1`,
        [id, turmaId]
      );
    }

    await conexao.commit();
    transacao = false;

    return res.redirect('/admin/alunos/' + id + '?ok=' + encodeURIComponent('Turmas atualizadas.'));
  } catch (err) {
    if (transacao) await conexao.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conexao) conexao.release();
  }
});

// Detalhe de um aluno
router.get('/alunos/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).send('ID invalido');

    const { rows } = await query(
      `SELECT al.id, al.matricula, al.telefone, al.ativo, al.plano_id,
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

    const { rows: planos } = await query(
      'SELECT id, nome, aulas_semana, valor_mensal FROM planos ORDER BY valor_mensal, id'
    );
    const { rows: turmas } = await query(
      `SELECT t.id, md.nome AS modalidade, t.professor, t.dia_semana,
              TIME_FORMAT(t.hora_inicio, '%H:%i') AS hora_inicio,
              TIME_FORMAT(t.hora_fim, '%H:%i')    AS hora_fim,
              t.capacidade,
              (SELECT COUNT(*) FROM matriculas m
                WHERE m.turma_id = t.id AND m.ativo = 1) AS inscritos,
              EXISTS(SELECT 1 FROM matriculas m
                      WHERE m.aluno_id = ? AND m.turma_id = t.id AND m.ativo = 1) AS matriculado
         FROM turmas t
         JOIN modalidades md ON md.id = t.modalidade_id
        ORDER BY t.dia_semana, t.hora_inicio`,
      [id]
    );
    const { rows: treinoAtivo } = await query(
      'SELECT COUNT(*) AS n FROM treinos WHERE aluno_id = ? AND ativo = 1',
      [id]
    );

    res.render('admin/aluno', {
      usuario: req.session.user,
      aluno,
      historico: registros,
      percentual,
      presentes,
      total,
      planos: planos.map((p) => ({ ...p, valor_mensal: Number(p.valor_mensal) || 0 })),
      turmas: turmas.map((t) => ({
        ...t,
        dia_nome: DIAS[t.dia_semana],
        inscritos: Number(t.inscritos) || 0,
        capacidade: Number(t.capacidade) || 0,
        matriculado: Boolean(t.matriculado),
      })),
      temTreino: Number(treinoAtivo[0] && treinoAtivo[0].n) > 0,
      aviso: req.query.ok || null,
      erro: req.query.erro || null,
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
  let transacao = false;
  try {
    const alunoId = Number(req.params.id);
    if (!conexao || !Number.isInteger(alunoId) || alunoId <= 0) {
      return res.redirect('/admin/treinos?erro=' + encodeURIComponent('Aluno invalido.'));
    }

    const { rows: aluno } = await query('SELECT id FROM alunos WHERE id = ?', [alunoId]);
    if (aluno.length === 0) {
      return res.redirect('/admin/treinos?erro=' + encodeURIComponent('Aluno nao encontrado.'));
    }

    await conexao.beginTransaction();
    transacao = true;

    const criado = await criarTreinoPadrao(conexao, alunoId);
    if (!criado) {
      await conexao.rollback();
      transacao = false;
      return res.redirect('/admin/treinos?erro=' + encodeURIComponent('Este aluno ja possui um plano ativo.'));
    }

    await conexao.commit();
    transacao = false;

    return res.redirect('/admin/treinos?ok=' + encodeURIComponent('Plano de treino gerado.'));
  } catch (err) {
    if (transacao) await conexao.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conexao) conexao.release();
  }
});

module.exports = router;
