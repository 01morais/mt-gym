'use strict';

// Mural da comunidade: feed de fotos com curtidas e comentarios.
// Alunos publicam; administracao pode moderar. Qualquer pessoa logada curte.

const fs = require('fs');
const path = require('path');
const express = require('express');

const { query } = require('../db');
const { requireLogin, requireAluno } = require('../auth');
const { receberFoto, PASTA } = require('../upload');

const router = express.Router();

const LIMITE_POSTS = 30;

async function carregarPosts(usuarioId) {
  const { rows } = await query(
    `SELECT p.id, p.legenda, p.imagem,
            DATE_FORMAT(p.criado_em, '%d/%m/%Y') AS data,
            TIME_FORMAT(p.criado_em, '%H:%i')    AS hora,
            u.nome AS autor,
            u.id   AS usuario_id,
            al.matricula,
            (SELECT COUNT(*) FROM post_curtidas c WHERE c.post_id = p.id)      AS curtidas,
            (SELECT COUNT(*) FROM post_comentarios c WHERE c.post_id = p.id)  AS comentarios,
            EXISTS(SELECT 1 FROM post_curtidas c
                    WHERE c.post_id = p.id AND c.usuario_id = ?)              AS curtiu
       FROM postagens p
       JOIN alunos al  ON al.id = p.aluno_id
       JOIN usuarios u ON u.id = al.usuario_id
      ORDER BY p.criado_em DESC, p.id DESC
      LIMIT ?`,
    [usuarioId, LIMITE_POSTS]
  );

  return rows.map((p) => ({
    ...p,
    curtidas: Number(p.curtidas) || 0,
    comentarios: Number(p.comentarios) || 0,
    curtiu: Boolean(p.curtiu),
    comentariosLista: [],
  }));
}

async function carregarComentarios(posts) {
  if (posts.length === 0) return posts;

  const ids = posts.map((p) => p.id);
  const marcadores = ids.map(() => '?').join(',');
  const { rows } = await query(
    `SELECT c.post_id, c.texto, c.id, u.nome
       FROM post_comentarios c
       JOIN usuarios u ON u.id = c.usuario_id
      WHERE c.post_id IN (${marcadores})
      ORDER BY c.criado_em ASC, c.id ASC`,
    ids
  );

  const porPost = new Map();
  for (const c of rows) {
    if (!porPost.has(c.post_id)) porPost.set(c.post_id, []);
    porPost.get(c.post_id).push(c);
  }
  for (const p of posts) p.comentariosLista = porPost.get(p.id) || [];
  return posts;
}

async function carregarResumo() {
  try {
    const { rows } = await query(
      `SELECT (SELECT COUNT(*) FROM postagens)        AS posts,
              (SELECT COUNT(*) FROM post_curtidas)   AS curtidas,
              (SELECT COUNT(*) FROM post_comentarios) AS comentarios`
    );
    const r = rows[0] || {};
    return {
      posts: Number(r.posts) || 0,
      curtidas: Number(r.curtidas) || 0,
      comentarios: Number(r.comentarios) || 0,
    };
  } catch (err) {
    console.warn('[mural] resumo indisponivel:', err.message);
    return { posts: 0, curtidas: 0, comentarios: 0 };
  }
}

async function carregarAutores() {
  try {
    const { rows } = await query(
      `SELECT u.nome, COUNT(p.id) AS posts
         FROM postagens p
         JOIN alunos al  ON al.id = p.aluno_id
         JOIN usuarios u ON u.id = al.usuario_id
        GROUP BY u.id, u.nome
        ORDER BY posts DESC, u.nome
        LIMIT 5`
    );
    return rows.map((a) => ({ ...a, posts: Number(a.posts) || 0 }));
  } catch (err) {
    return [];
  }
}

function voltarAoPost(res, id) {
  return res.redirect('/mural#post-' + id);
}

// ---------- feed ----------

router.get('/mural', requireLogin, async (req, res, next) => {
  try {
    const usuario = req.session.user;
    const [posts, resumo, autores] = await Promise.all([
      carregarPosts(usuario.id),
      carregarResumo(),
      carregarAutores(),
    ]);
    await carregarComentarios(posts);

    res.render('mural', {
      titulo: 'Mural da comunidade',
      usuario,
      posts,
      resumo,
      autores,
      aviso: req.query.ok || null,
      erro: req.query.erro || null,
      menu: 'mural',
    });
  } catch (err) {
    if (err && err.code === 'ER_NO_SUCH_TABLE') {
      return res.render('mural', {
        titulo: 'Mural da comunidade',
        usuario: req.session.user,
        posts: [],
        resumo: { posts: 0, curtidas: 0, comentarios: 0 },
        autores: [],
        aviso: null,
        erro: 'O mural ainda nao foi ativado. Rode a migracao social no banco de dados.',
        menu: 'mural',
      });
    }
    next(err);
  }
});

router.post('/mural', requireAluno, receberFoto('foto'), async (req, res, next) => {
  try {
    const alunoId = req.session.user.alunoId;
    const legenda = String(req.body.legenda || '').trim().slice(0, 280);

    if (!req.file) {
      return res.redirect('/mural?erro=' + encodeURIComponent('Escolha uma foto para publicar.'));
    }
    if (!alunoId) {
      return res.redirect('/mural?erro=' + encodeURIComponent('Cadastro de aluno nao encontrado.'));
    }

    const imagem = '/uploads/' + req.file.filename;
    await query(
      'INSERT INTO postagens (aluno_id, legenda, imagem) VALUES (?, ?, ?)',
      [alunoId, legenda || null, imagem]
    );

    return res.redirect('/mural?ok=' + encodeURIComponent('Publicacao no ar!'));
  } catch (err) {
    next(err);
  }
});

router.post('/mural/:id/curtir', requireLogin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.redirect('/mural');

    const { rows } = await query('SELECT id FROM postagens WHERE id = ?', [id]);
    if (rows.length === 0) return res.redirect('/mural');

    const usuarioId = req.session.user.id;
    const curtida = await query(
      'SELECT post_id FROM post_curtidas WHERE post_id = ? AND usuario_id = ?',
      [id, usuarioId]
    );

    if (curtida.rows.length > 0) {
      await query('DELETE FROM post_curtidas WHERE post_id = ? AND usuario_id = ?', [id, usuarioId]);
    } else {
      await query(
        'INSERT IGNORE INTO post_curtidas (post_id, usuario_id) VALUES (?, ?)',
        [id, usuarioId]
      );
    }

    return voltarAoPost(res, id);
  } catch (err) {
    next(err);
  }
});

router.post('/mural/:id/comentar', requireLogin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const texto = String(req.body.texto || '').trim().slice(0, 240);
    if (!Number.isInteger(id) || id <= 0 || !texto) return res.redirect('/mural');

    await query(
      'INSERT INTO post_comentarios (post_id, usuario_id, texto) VALUES (?, ?, ?)',
      [id, req.session.user.id, texto]
    );

    return voltarAoPost(res, id);
  } catch (err) {
    next(err);
  }
});

router.post('/mural/:id/excluir', requireLogin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.redirect('/mural');

    const { rows } = await query(
      `SELECT p.id, p.imagem, u.id AS usuario_id
         FROM postagens p
         JOIN alunos al  ON al.id = p.aluno_id
         JOIN usuarios u ON u.id = al.usuario_id
        WHERE p.id = ?`,
      [id]
    );
    const post = rows[0];
    if (!post) return res.redirect('/mural');

    const dono = post.usuario_id === req.session.user.id;
    const admin = req.session.user.papel === 'admin';
    if (!dono && !admin) {
      return res.status(403).render('erro', {
        usuario: req.session.user,
        titulo: 'Acesso restrito',
        mensagem: 'Voce so pode excluir as suas proprias publicacoes.',
      });
    }

    await query('DELETE FROM postagens WHERE id = ?', [id]);

    // Remove o arquivo do disco (nunca os SVGs de exemplo)
    if (typeof post.imagem === 'string' && post.imagem.startsWith('/uploads/') && !post.imagem.startsWith('/uploads/seed/')) {
      const arquivo = path.join(PASTA, path.basename(post.imagem));
      fs.promises.unlink(arquivo).catch(() => {});
    }

    return res.redirect('/mural?ok=' + encodeURIComponent('Publicacao removida.'));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
