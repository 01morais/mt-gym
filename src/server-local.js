'use strict';

// Sobe a aplicacao ouvindo apenas em localhost.
// Nao abre porta na rede -> o Windows nao pede liberacao no firewall.
// Uso: npm run start:local   (acesse http://127.0.0.1:3000)

process.env.HOST = process.env.HOST || '127.0.0.1';

require('./server');
