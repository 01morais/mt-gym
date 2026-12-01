'use strict';

// Cadastro publico: o visitante escolhe o plano, informa os dados,
// cria o proprio login e ja entra na area do aluno.

const express = require('express');
const bcrypt = require('bcryptjs');
const { query, getConnection } = require('../db');
const { comBeneficios } = require('../planos');
const { gerarMatricula, criarTreinoPadrao } = require('../matricula');

const router = express.Router();

// Limite simples por IP para reduzir cadastros automatizados.
const LIMITE_POR_HORA = 10;
const JANELA_MS = 60 * 60 * 1000;
const acessos = new Map();

function podeTentar(ip) {
  const agora = Date.now();
  const registro = acessos.get(ip);
  if (!registro || registro.expira <= agora) {
    acessos.set(ip, { total: 1, expira: agora + JANELA_MS });
    return true;
  }
  if (registro.total >= LIMITE_POR_HORA) return false;
  registro.total += 1;
  return true;
}

async function carregarPlanos() {
  const { rows } = await query(
    'SELECT id, nome, aulas_semana, valor_mensal FROM planos ORDER BY valor_mensal, id'
  );
  return comBeneficios(rows);
}

function planoPadrao(planos, bruto) {
  const id = Number(bruto);
  if (planos.some((p) => p.id === id)) return id;
  if (planos[1]) return planos[1].id;
  return planos[0] ? planos[0].id : null;
}

async function renderForm(req, res, status, dados) {
  const planos = await carregarPlanos();
  return res.status(status).render('matricula', {
    titulo: 'Fazer minha matricula',
    menu: 'matricula',
    planos,
    planoId: planoPadrao(planos, dados.planoId),
    nome: dados.nome || '',
    email: dados.email || '',
    telefone: dados.telefone || '',
    erro: dados.erro || null,
    aviso: dados.aviso || null,
  });
}

router.get('/matricula', async (req, res, next) => {
  try {
    if (req.session.user) {
      return res.redirect(req.session.user.papel === 'admin' ? '/admin' : '/dashboard');
    }
    return await renderForm(req, res, 200, {
      planoId: req.query.plano,
      erro: req.query.erro || null,
      aviso: req.query.aviso || null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/matricula', async (req, res, next) => {
  const conexao = await getConnection().catch(() => null);
  let transacao = false;

  try {
    if (!conexao) {
      return await renderForm(req, res, 503, {
        nome: req.body.nome,
        email: req.body.email,
        telefone: req.body.telefone,
        planoId: req.body.plano_id,
        erro: 'Banco de dados indisponivel no momento. Tente novamente em instantes.',
      });
    }

    // Campo invisivel para humanos: se vier preenchido, e robo.
    if (String(req.body.site || '').trim()) return res.redirect('/');

    if (!podeTentar(req.ip)) {
      return await renderForm(req, res, 429, {
        nome: req.body.nome,
        email: req.body.email,
        telefone: req.body.telefone,
        planoId: req.body.plano_id,
        erro: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.',
      });
    }

    const nome = String(req.body.nome || '').trim().replace(/\s+/g, ' ');
    const email = String(req.body.email || '').trim().toLowerCase();
    const telefone = String(req.body.telefone || '').trim().slice(0, 30) || null;
    const senha = String(req.body.senha || '');
    const senha2 = String(req.body.senha2 || '');
    const planoId = Number(req.body.plano_id);

    const falhar = (status, mensagem) =>
      renderForm(req, res, status, { nome, email, telefone, planoId, erro: mensagem });

    if (nome.length < 3 || nome.length > 150) {
      return await falhar(400, 'Informe seu nome completo.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
      return await falhar(400, 'Informe um e-mail valido.');
    }
    if (senha.length < 6 || senha.length > 72) {
      return await falhar(400, 'A senha deve ter entre 6 e 72 caracteres.');
    }
    if (senha2 && senha !== senha2) {
      return await falhar(400, 'As senhas nao conferem.');
    }
    if (!Number.isInteger(planoId) || planoId <= 0) {
      return await falhar(400, 'Escolha um plano para continuar.');
    }

    const { rows: plano } = await query('SELECT id FROM planos WHERE id = ?', [planoId]);
    if (plano.length === 0) {
      return await falhar(400, 'O plano selecionado nao existe mais. Escolha outro.');
    }

    const { rows: existente } = await query('SELECT id FROM usuarios WHERE email = ?', [email]);
    if (existente.length > 0) {
      return await falhar(409, 'Este e-mail ja possui cadastro. Faca login ou use outro e-mail.');
    }

    const matricula = await gerarMatricula(conexao);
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

    await criarTreinoPadrao(conexao, aluno.insertId);

    await conexao.commit();
    transacao = false;

    req.session.user = {
      id: usuario.insertId,
      nome,
      email,
      papel: 'aluno',
      alunoId: aluno.insertId,
    };

    return req.session.save((err) => {
      if (err) return next(err);
      return res.redirect('/dashboard?novo=1');
    });
  } catch (err) {
    if (transacao) await conexao.rollback().catch(() => {});
    if (err && err.code === 'ER_DUP_ENTRY') {
      return await renderForm(req, res, 409, {
        nome: req.body.nome,
        email: req.body.email,
        telefone: req.body.telefone,
        planoId: req.body.plano_id,
        erro: 'E-mail ou matricula ja cadastrados. Tente novamente.',
      });
    }
    return next(err);
  } finally {
    if (conexao) conexao.release();
  }
});

module.exports = router;
