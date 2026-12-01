'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../db');

const router = express.Router();

router.get('/login', (req, res) => {
  if (req.session.user) {
    return res.redirect(req.session.user.papel === 'admin' ? '/admin' : '/dashboard');
  }
  res.render('login', {
    erro: req.query.erro || null,
    aviso: req.query.aviso || null,
    email: '',
  });
});

router.post('/login', async (req, res, next) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const senha = String(req.body.senha || '');

  const falha = () =>
    res.status(401).render('login', {
      erro: 'E-mail ou senha invalidos.',
      aviso: null,
      email,
    });

  if (!email || !senha) return falha();

  try {
    const { rows } = await query(
      'SELECT id, nome, email, senha_hash, papel FROM usuarios WHERE email = ?',
      [email]
    );
    const usuario = rows[0];
    if (!usuario) return falha();

    const ok = await bcrypt.compare(senha, usuario.senha_hash);
    if (!ok) return falha();

    let alunoId = null;
    if (usuario.papel === 'aluno') {
      const r = await query('SELECT id FROM alunos WHERE usuario_id = ?', [usuario.id]);
      alunoId = r.rows[0] ? r.rows[0].id : null;
    }

    req.session.user = {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      papel: usuario.papel,
      alunoId,
    };

    return res.redirect(usuario.papel === 'admin' ? '/admin' : '/dashboard');
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

module.exports = router;
