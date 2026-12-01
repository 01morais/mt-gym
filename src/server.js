'use strict';

require('dotenv').config();

const path = require('path');
const express = require('express');
const session = require('express-session');

const { pool, encerrar } = require('./db');
const publicRoutes = require('./routes/public.routes');
const matriculaRoutes = require('./routes/matricula.routes');
const authRoutes = require('./routes/auth.routes');
const socialRoutes = require('./routes/social.routes');
const treinoRoutes = require('./routes/treino.routes');
const { router: appRoutes } = require('./routes/app.routes');
const adminRoutes = require('./routes/admin.routes');

const app = express();
const PORT = Number(process.env.PORT || 3000);
// HOST=127.0.0.1 nao abre porta na rede (nao dispara aviso do firewall do Windows).
// Em producao na VM use 0.0.0.0 ou o IP privado da VM 03.
const HOST = process.env.HOST || '0.0.0.0';
const emProducao = process.env.NODE_ENV === 'production';

// Necessario para o Nginx repassar o protocolo e o IP do cliente
app.set('trust proxy', 1);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));

app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '1h' }));

// ---------- sessao ----------
let store;
if (process.env.SESSION_STORE === 'memo') {
  store = new session.MemoryStore();
  console.warn('[sessao] MemoryStore ativo. Ok para teste, nao use em producao real.');
} else {
  const MySQLStore = require('express-mysql-session')(session);
  store = new MySQLStore({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'gym_user',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'academia',
    clearExpired: true,
    checkExpirationInterval: 900000,
    createDatabaseTable: true,
    schema: {
      tableName: 'session',
      columnNames: {
        session_id: 'session_id',
        expires: 'expires',
        data: 'data',
      },
    },
  });
  store.onReady().catch((err) => console.error('[sessao] falha ao preparar tabela:', err.message));
}

app.use(
  session({
    store,
    secret: process.env.SESSION_SECRET || 'dev-apenas-troque-isto',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: emProducao, // TLS termina no Nginx; o app confia no proxy
      maxAge: 1000 * 60 * 60 * 8,
    },
  })
);

// Disponibiliza o usuario em todas as views
app.use((req, res, next) => {
  res.locals.usuario = req.session ? req.session.user || null : null;
  res.locals.ano = new Date().getFullYear();
  next();
});

// ---------- rotas ----------
app.use('/', publicRoutes);
app.use('/', matriculaRoutes);
app.use('/', authRoutes);
app.use('/', socialRoutes);
app.use('/', treinoRoutes);
app.use('/', appRoutes);
app.use('/admin', adminRoutes);

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'ok' });
  } catch (err) {
    res.status(503).json({ status: 'degraded', db: 'erro', detalhe: err.message });
  }
});

app.use((req, res) => {
  res.status(404).render('erro', {
    usuario: req.session ? req.session.user : null,
    titulo: 'Pagina nao encontrada',
    mensagem: 'O endereco acessado nao existe.',
  });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[erro]', err);
  res.status(500).render('erro', {
    usuario: req.session ? req.session.user : null,
    titulo: 'Erro interno',
    mensagem: 'Algo falhou ao processar a requisicao. Tente novamente em instantes.',
  });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`[app] ouvindo em http://${HOST}:${PORT}`);
});

function encerrarServidor(sinal) {
  console.log(`[app] recebido ${sinal}, encerrando...`);
  server.close(() => {
    Promise.resolve(encerrar())
      .catch((err) => console.error('[db] falha ao fechar pool:', err.message))
      .finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => encerrarServidor('SIGINT'));
process.on('SIGTERM', () => encerrarServidor('SIGTERM'));
