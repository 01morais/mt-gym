'use strict';

// Aplica um arquivo .sql no banco configurado no .env.
// Uso:
//   node scripts/migrar.js                      # sql/migration-social.sql
//   node scripts/migrar.js caminho/arquivo.sql
//
// Util para a VM 03, que pode nao ter o cliente mysql instalado.

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function main() {
  const arquivo = path.resolve(
    process.argv[2] || path.join(__dirname, '..', 'sql', 'migration-social.sql')
  );

  if (!fs.existsSync(arquivo)) {
    throw new Error(`Arquivo nao encontrado: ${arquivo}`);
  }

  const sql = fs.readFileSync(arquivo, 'utf8');
  const conexao = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'gym_user',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'academia',
    multipleStatements: true,
    allowPublicKeyRetrieval: true,
  });

  try {
    console.log(`[migrar] aplicando ${path.basename(arquivo)} em ${process.env.DB_HOST || '127.0.0.1'}...`);
    await conexao.query(sql);
    console.log('[migrar] concluido.');
  } finally {
    await conexao.end();
  }
}

main().catch((err) => {
  console.error('[migrar] falhou:', err.message);
  process.exit(1);
});
