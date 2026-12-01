'use strict';

const mysql = require('mysql2/promise');

// Toda a conexao com o banco passa por aqui.
// Em producao as variaveis DB_HOST/DB_PORT/... vem do arquivo .env
// e apontam para o IP privado da VM 01 (ex.: 10.0.8.50).
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME || 'academia',
  user: process.env.DB_USER || 'gym_user',
  password: process.env.DB_PASSWORD || '',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 5000,
  // MySQL 8 usa caching_sha2_password por padrao. Sem TLS, o driver precisa
  // buscar a chave publica do servidor para autenticar (rede privada da VPC).
  allowPublicKeyRetrieval: true,
  // DATE volta como 'YYYY-MM-DD' em vez de Date UTC (evita deslocamento de dia)
  dateStrings: true,
  // TINYINT(1) volta como boolean
  typeCast(field, next) {
    if (field.type === 'TINY' && field.length === 1) {
      return field.string() === '1';
    }
    return next();
  },
});

async function query(text, params) {
  const start = Date.now();
  const [rows] = await pool.execute(text, params || []);
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[db] ${Date.now() - start}ms | ${text.replace(/\s+/g, ' ').trim().slice(0, 90)}`);
  }
  return { rows };
}

async function getConnection() {
  return pool.getConnection();
}

async function encerrar() {
  await pool.end();
}

module.exports = { pool, query, getConnection, encerrar };
