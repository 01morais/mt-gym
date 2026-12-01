'use strict';

// Middlewares de sessao / autorizacao

function requireLogin(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.redirect('/login?erro=' + encodeURIComponent('Faca login para continuar.'));
}

function requireAluno(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.redirect('/login?erro=' + encodeURIComponent('Faca login para continuar.'));
  }
  if (req.session.user.papel !== 'aluno') return res.redirect('/admin');
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.redirect('/login?erro=' + encodeURIComponent('Faca login para continuar.'));
  }
  if (req.session.user.papel !== 'admin') {
    return res.status(403).render('erro', {
      usuario: req.session.user,
      titulo: 'Acesso restrito',
      mensagem: 'Esta area e exclusiva da administracao da MT GYM.',
    });
  }
  return next();
}

module.exports = { requireLogin, requireAluno, requireAdmin };
