'use strict';

// Upload de fotos do mural.
// As imagens ficam em public/uploads e sao servidas pelo Express em /uploads.
// Somente formatos raster sao aceitos (SVG e bloqueado de proposito: evita XSS).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const PASTA = path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(PASTA, { recursive: true });

const EXTENSOES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const armazenamento = multer.diskStorage({
  destination: (req, file, cb) => cb(null, PASTA),
  filename: (req, file, cb) => {
    const extensao = EXTENSOES[file.mimetype] || '.jpg';
    const nome = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extensao}`;
    cb(null, nome);
  },
});

const upload = multer({
  storage: armazenamento,
  limits: { fileSize: 6 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!EXTENSOES[file.mimetype]) {
      return cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'foto'));
    }
    return cb(null, true);
  },
});

// Middleware que traduz erro do multer em mensagem amigavel
function receberFoto(campo) {
  const middleware = upload.single(campo);
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (!err) return next();
      const mensagem =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'A foto pode ter no maximo 6 MB.'
          : 'Envie uma imagem JPG, PNG, WEBP ou GIF.';
      return res.redirect('/mural?erro=' + encodeURIComponent(mensagem));
    });
  };
}

module.exports = { upload, receberFoto, PASTA };
