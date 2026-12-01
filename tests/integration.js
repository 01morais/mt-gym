'use strict';

// Teste de integração das rotas com banco simulado (MySQL).
// Não instala MySQL: o módulo mysql2/promise é substituído por um pool em memória.
// Valida login, sessão, páginas do aluno, admin e gravação de presença.

const fs = require('fs');
const path = require('path');
const Module = require('module');
const bcrypt = require('bcryptjs');

const raiz = path.join(__dirname, '..');

process.env.NODE_ENV = 'test';
process.env.SESSION_STORE = 'memo';
process.env.SESSION_SECRET = 'teste';
process.env.PORT = '3999';
process.env.DB_HOST = '127.0.0.1';

const senhaHash = bcrypt.hashSync('academia123', 4);

const banco = {
  usuarios: [
    { id: 1, nome: 'Administracao MT GYM', email: 'admin@academia.local', senha_hash: senhaHash, papel: 'admin' },
    { id: 2, nome: 'Joao Pedro Almeida', email: 'aluno@academia.local', senha_hash: senhaHash, papel: 'aluno' },
  ],
  alunos: [{ id: 1, usuario_id: 2, plano_id: 1, matricula: '2026-0001', telefone: '(11) 99999-1111', ativo: 1 }],
  planos: [{ id: 1, nome: 'Mensal 5x', aulas_semana: 5, valor_mensal: 179.9 }],
  turmas: [{ id: 1, modalidade: 'Musculacao', professor: 'Rafael Lima', dia_semana: 1, hora_inicio: '07:00', hora_fim: '08:00', inscritos: 12, capacidade: 25 }],
  presencas: [],
  gravacoes: [],
};

function executar(sql, params = []) {
  const s = sql.replace(/\s+/g, ' ').toLowerCase();

  if (s.includes('select count(*) as n from usuarios')) return [{ n: banco.usuarios.length }];

  if (s.includes('from usuarios where email = ?')) {
    return banco.usuarios.filter((u) => u.email === params[0]);
  }
  if (s.includes('from planos')) return banco.planos;
  if (s.includes('from alunos where matricula = ?')) {
    return banco.alunos.filter((a) => a.matricula === params[0]).map((a) => ({ id: a.id }));
  }
  if (s.includes('from alunos where id = ?')) {
    return banco.alunos.filter((a) => a.id === params[0]).map((a) => ({ id: a.id }));
  }
  if (s.includes('from alunos where usuario_id = ?')) {
    return banco.alunos.filter((a) => a.usuario_id === params[0]);
  }
  if (s.includes('from alunos al')) {
    const a = banco.alunos[0];
    const u = banco.usuarios[1];
    const p = banco.planos[0];
    return [{ ...a, nome: u.nome, email: u.email, plano: p.nome, aulas_semana: p.aulas_semana, valor_mensal: p.valor_mensal }];
  }
  if (s.includes('group by date_format(a.data')) {
    return [{ mes: '2026-11', total: 5, presentes: 4 }, { mes: '2026-10', total: 5, presentes: 4 }];
  }
  if (s.includes('as presentes') && s.includes('sum(case when p.presente = 1')) {
    return [{ total: 10, presentes: 8, faltas: 2 }];
  }
  if (s.includes('select count(*) as presentes')) return [{ presentes: 17 }];
  if (s.includes('a.data = curdate() as hoje')) {
    return [{ data: new Date().toISOString().slice(0, 10), hoje: 1, hora_inicio: '07:00', hora_fim: '08:00', modalidade: 'Musculacao', professor: 'Rafael Lima' }];
  }
  if (s.includes('from matriculas m') && s.includes('dia_semana')) return banco.turmas;
  if (s.includes('join modalidades md') && s.includes('limit ?') && !s.includes('presencas')) return banco.turmas;
  if (s.includes('as data') && s.includes('%d/%m/%y')) {
    return [{ data: '28/11/2026', hora: '07:00', modalidade: 'Musculacao', professor: 'Rafael Lima', presente: 1 }];
  }
  if (s.includes('as alunos_ativos')) {
    return [{ alunos_ativos: 1, turmas: 1, aulas_hoje: 1, checkins_hoje: 0 }];
  }
  if (s.includes('left join planos pl') && s.includes('coalesce(s.total')) {
    return [{ id: 1, matricula: '2026-0001', ativo: 1, nome: 'Joao Pedro Almeida', email: 'aluno@academia.local', plano: 'Mensal 5x', total: 10, presentes: 8, percentual: 80 }];
  }
  if (s.includes('where p.aluno_id = ?')) {
    return [{ data: '28/11/2026', hora: '07:00', modalidade: 'Musculacao', professor: 'Rafael Lima', presente: 1 }];
  }
  if (s.includes('where a.data = coalesce(?, curdate())')) {
    return [{ id: 1, data: new Date().toISOString().slice(0, 10), hora_inicio: '07:00', hora_fim: '08:00', modalidade: 'Musculacao', professor: 'Rafael Lima', inscritos: 1, presentes: 0 }];
  }
  if (s.includes('p.id is not null as registrado')) {
    return [{ id: 1, nome: 'Joao Pedro Almeida', matricula: '2026-0001', presente: 0, registrado: 0 }];
  }
  if (s.includes('from aulas a') && s.includes('where a.id = ?')) {
    return [{ id: 1, data: new Date().toISOString().slice(0, 10), hora_inicio: '07:00', modalidade: 'Musculacao', professor: 'Rafael Lima' }];
  }
  if (s.includes('select matricula') && s.includes('like ?')) {
    return banco.alunos.map((a) => ({ matricula: a.matricula })).sort().reverse();
  }
  if (s.includes('select turma_id from matriculas')) return [];
  if (s.includes('select t.id, t.capacidade')) {
    return banco.turmas
      .filter((t) => params.includes(t.id))
      .map((t) => ({ id: t.id, capacidade: t.capacidade, inscritos: t.inscritos }));
  }
  if (s.includes('from turmas t')) return banco.turmas;
  if (s.includes('mysql') && s.includes('select')) return [];

  if (s.includes('insert into presencas') && s.includes('on duplicate key update')) {
    banco.gravacoes.push({ aula_id: params[0], aluno_id: params[1], presente: params[2] });
    return { affectedRows: 1, insertId: 0 };
  }
  if (s.startsWith('insert into usuarios')) {
    const id = banco.usuarios.length + 1;
    banco.usuarios.push({ id, nome: params[0], email: params[1], senha_hash: params[2], papel: params[3] });
    return { affectedRows: 1, insertId: id };
  }
  if (s.startsWith('insert into alunos')) {
    const id = banco.alunos.length + 1;
    banco.alunos.push({ id, usuario_id: params[0], plano_id: params[1], matricula: params[2], telefone: params[3], ativo: 1 });
    return { affectedRows: 1, insertId: id };
  }
  if (s.startsWith('insert into matriculas')) {
    banco.matriculas = banco.matriculas || [];
    banco.matriculas.push({ aluno_id: params[0], turma_id: params[1], ativo: 1 });
    return { affectedRows: 1, insertId: banco.matriculas.length };
  }
  if (s.startsWith('insert into treinos')) {
    banco.treinos = banco.treinos || [];
    const id = banco.treinos.length + 1;
    banco.treinos.push({ id, aluno_id: params[0], ativo: 1 });
    return { affectedRows: 1, insertId: id };
  }
  if (s.startsWith('insert into treino_itens')) return { affectedRows: 1, insertId: 1 };
  if (s.startsWith('update matriculas')) return { affectedRows: 1 };
  if (s.startsWith('update alunos')) return { affectedRows: 1 };
  if (s.startsWith('select 1')) return [{ 1: 1 }];

  return [];
}

const mysqlStub = {
  createPool() {
    return {
      async execute(sql, params) { return [executar(sql, params), []]; },
      async query(sql, params) { return [executar(sql, params), []]; },
      async getConnection() {
        return {
          execute: async (sql, p) => [executar(sql, p), []],
          async beginTransaction() {},
          async commit() {},
          async rollback() {},
          release() {},
        };
      },
      async end() {},
    };
  },
};

const mysqlPath = require.resolve('mysql2/promise');
require.cache[mysqlPath] = {
  id: mysqlPath, filename: mysqlPath, loaded: true, exports: mysqlStub,
  children: [], paths: Module._nodeModulePaths(raiz),
};

const resultados = [];
function ok(nome, cond, extra = '') {
  resultados.push({ nome, cond });
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${nome}${extra ? ' — ' + extra : ''}`);
}

function cookiesDe(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return raw.map((c) => c.split(';')[0]).join('; ');
}

async function login(base, email) {
  const res = await fetch(base + '/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, senha: 'academia123' }),
    redirect: 'manual',
  });
  return { res, cookie: cookiesDe(res) };
}

(async () => {
  // checagem de sintaxe: nenhum placeholder ou funcao do Postgres pode sobrar
  const arquivos = [
    'src/db.js', 'src/seed.js', 'src/routes/auth.routes.js',
    'src/routes/app.routes.js', 'src/routes/admin.routes.js',
  ];
  let residuo = '';
  for (const rel of arquivos) {
    const texto = fs.readFileSync(path.join(raiz, rel), 'utf8');
    const ruim = texto.match(/\$\d+|::(int|date|numeric)|to_char\(|date_trunc\(|CURRENT_DATE\b|ON CONFLICT|RETURNING id/g);
    if (ruim) residuo += `${rel}: ${ruim.join(',')} `;
  }
  ok('sem residuo de PostgreSQL no codigo', residuo === '', residuo);

  const schema = fs.readFileSync(path.join(raiz, 'sql', 'schema.sql'), 'utf8');
  ok('schema MySQL (ENGINE=InnoDB)', schema.includes('ENGINE=InnoDB') && schema.includes('AUTO_INCREMENT'));
  ok('schema sem SERIAL/Postgres', !/SERIAL|TIMESTAMPTZ|FOREIGN KEY CHECKS = 0\s*;[\s\S]*CREATE EXTENSION/.test(schema));

  require(path.join(raiz, 'src', 'server.js'));
  await new Promise((r) => setTimeout(r, 900));
  const base = 'http://127.0.0.1:3999';

  let res = await fetch(base + '/login');
  const htmlLogin = await res.text();
  ok('GET /login', res.status === 200 && htmlLogin.includes('Area do aluno'));

  const aluno = await login(base, 'aluno@academia.local');
  ok('login aluno', aluno.res.status === 302 && aluno.res.headers.get('location') === '/dashboard');
  ok('cookie de sessao', aluno.cookie.includes('connect.sid'));

  res = await fetch(base + '/dashboard', { headers: { cookie: aluno.cookie } });
  const htmlDash = await res.text();
  ok('GET /dashboard', res.status === 200 && htmlDash.includes('Frequencia geral'));
  ok('percentual renderizado', /\d+(\.\d+)?<small>%<\/small>/.test(htmlDash));

  res = await fetch(base + '/frequencias', { headers: { cookie: aluno.cookie } });
  ok('GET /frequencias', res.status === 200 && (await res.text()).includes('Historico de presencas'));

  res = await fetch(base + '/aulas', { headers: { cookie: aluno.cookie } });
  ok('GET /aulas', res.status === 200);

  res = await fetch(base + '/');
  ok('GET / (vitrine publica)', res.status === 200 && (await res.text()).includes('MT GYM'));

  res = await fetch(base + '/planos');
  ok('GET /planos', res.status === 200 && (await res.text()).includes('Planos'));

  res = await fetch(base + '/mural', { headers: { cookie: aluno.cookie } });
  ok('GET /mural', res.status === 200 && (await res.text()).includes('Mural da MT GYM'));

  res = await fetch(base + '/treino', { headers: { cookie: aluno.cookie } });
  ok('GET /treino', res.status === 200 && (await res.text()).includes('Meu plano de treinos'));

  res = await fetch(base + '/api/frequencia', { headers: { cookie: aluno.cookie } });
  const api = await res.json();
  ok('GET /api/frequencia', res.status === 200 && api.resumo.percentual === 80, JSON.stringify(api.resumo));

  res = await fetch(base + '/admin', { headers: { cookie: aluno.cookie }, redirect: 'manual' });
  ok('aluno bloqueado no admin', res.status === 403);

  res = await fetch(base + '/dashboard', { redirect: 'manual' });
  ok('sem sessao redireciona', res.status === 302 && res.headers.get('location').startsWith('/login'));

  res = await fetch(base + '/matricula');
  const htmlMatricula = await res.text();
  ok(
    'GET /matricula',
    res.status === 200 && htmlMatricula.includes('Escolha seu plano') && htmlMatricula.includes('Criar meu acesso')
  );

  res = await fetch(base + '/matricula?plano=1');
  const htmlMatriculaPlano = await res.text();
  ok(
    'GET /matricula?plano=1 preseleciona',
    res.status === 200 && /name="plano_id" value="1"\s+checked/.test(htmlMatriculaPlano)
  );

  res = await fetch(base + '/matricula', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      nome: 'Novo Aluno',
      email: 'novo@academia.local',
      telefone: '(11) 98888-0000',
      senha: 'academia123',
      senha2: 'academia123',
      plano_id: '1',
    }),
    redirect: 'manual',
  });
  const cookieNovo = cookiesDe(res);
  ok(
    'POST /matricula cria acesso',
    res.status === 302 &&
      res.headers.get('location') === '/dashboard?novo=1' &&
      cookieNovo.includes('connect.sid'),
    res.headers.get('location') || ''
  );

  const novoUsuario = banco.usuarios.find((u) => u.email === 'novo@academia.local');
  const novoAluno = novoUsuario && banco.alunos.find((a) => a.usuario_id === novoUsuario.id);
  ok(
    'cadastro publico grava aluno e ficha',
    Boolean(novoAluno) &&
      Boolean(banco.treinos && banco.treinos.some((t) => t.aluno_id === novoAluno.id))
  );

  res = await fetch(base + '/dashboard?novo=1', { headers: { cookie: cookieNovo } });
  const htmlDashNovo = await res.text();
  ok('aluno recem-matriculado acessa o dashboard', res.status === 200 && htmlDashNovo.includes('Matricula concluida'));

  res = await fetch(base + '/matricula', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      nome: 'Novo Aluno',
      email: 'novo@academia.local',
      senha: 'academia123',
      senha2: 'academia123',
      plano_id: '1',
    }),
    redirect: 'manual',
  });
  ok(
    'POST /matricula bloqueia e-mail repetido',
    res.status === 409 && (await res.text()).includes('ja possui cadastro')
  );

  res = await fetch(base + '/matricula', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      nome: 'Senha Curta',
      email: 'curta@academia.local',
      senha: '123',
      senha2: '123',
      plano_id: '1',
    }),
    redirect: 'manual',
  });
  ok(
    'POST /matricula valida senha',
    res.status === 400 && (await res.text()).includes('entre 6 e 72')
  );

  res = await fetch(base + '/matricula', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      nome: 'Robo',
      email: 'robo@academia.local',
      senha: 'academia123',
      senha2: 'academia123',
      plano_id: '1',
      site: 'http://spam.example',
    }),
    redirect: 'manual',
  });
  ok(
    'POST /matricula ignora honeypot',
    res.status === 302 && res.headers.get('location') === '/' &&
      !banco.usuarios.some((u) => u.email === 'robo@academia.local')
  );

  const adm = await login(base, 'admin@academia.local');
  ok('login admin', adm.res.status === 302 && adm.res.headers.get('location') === '/admin');

  res = await fetch(base + '/admin', { headers: { cookie: adm.cookie } });
  ok('GET /admin', res.status === 200 && (await res.text()).includes('Frequencia por aluno'));

  res = await fetch(base + '/admin/turmas', { headers: { cookie: adm.cookie } });
  ok('GET /admin/turmas', res.status === 200);

  res = await fetch(base + '/admin/treinos', { headers: { cookie: adm.cookie } });
  ok('GET /admin/treinos', res.status === 200 && (await res.text()).includes('Planos de treino'));

  res = await fetch(base + '/admin/alunos/1', { headers: { cookie: adm.cookie } });
  ok('GET /admin/alunos/:id', res.status === 200);

  res = await fetch(base + '/admin/alunos/novo', { headers: { cookie: adm.cookie } });
  const htmlNovo = await res.text();
  ok(
    'GET /admin/alunos/novo',
    res.status === 200 && htmlNovo.includes('Matricular aluno') && htmlNovo.includes('Confirmar matricula')
  );

  res = await fetch(base + '/admin/alunos', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: adm.cookie },
    body: new URLSearchParams({
      nome: 'Maria Teste',
      email: 'maria@academia.local',
      senha: 'academia123',
      telefone: '',
      plano_id: '1',
      turmas: '1',
      gerar_treino: '1',
    }),
    redirect: 'manual',
  });
  const destinoMatricula = res.headers.get('location') || '';
  ok(
    'POST /admin/alunos matricula',
    res.status === 302 && /^\/admin\/alunos\/\d+\?ok=/.test(destinoMatricula),
    destinoMatricula
  );
  const maria = banco.usuarios.find((u) => u.email === 'maria@academia.local');
  ok(
    'aluno gravado no banco',
    Boolean(maria) && banco.alunos.some((a) => a.usuario_id === maria.id && /^\d{4}-\d{4}$/.test(a.matricula))
  );

  res = await fetch(base + '/admin/alunos', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: adm.cookie },
    body: new URLSearchParams({ nome: 'Duplicado', email: 'aluno@academia.local', senha: 'academia123' }),
    redirect: 'manual',
  });
  ok(
    'POST /admin/alunos bloqueia e-mail repetido',
    res.status === 302 && (res.headers.get('location') || '').includes('erro=')
  );

  res = await fetch(base + '/admin/alunos/1', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: adm.cookie },
    body: new URLSearchParams({ telefone: '(11) 90000-0000', plano_id: '1', ativo: '1' }),
    redirect: 'manual',
  });
  ok('POST /admin/alunos/:id atualiza', res.status === 302 && (res.headers.get('location') || '').includes('ok='));

  res = await fetch(base + '/admin/alunos/1/turmas', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: adm.cookie },
    body: new URLSearchParams({ turmas: '1' }),
    redirect: 'manual',
  });
  ok('POST /admin/alunos/:id/turmas atualiza', res.status === 302 && (res.headers.get('location') || '').includes('ok='));

  res = await fetch(base + '/admin/presencas?aula=1', { headers: { cookie: adm.cookie } });
  ok('GET /admin/presencas', res.status === 200 && (await res.text()).includes('Chamada'));

  res = await fetch(base + '/admin/presencas', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: adm.cookie },
    body: new URLSearchParams({ aula_id: '1', aluno_id: '1', data: '2026-11-30', presente: '1' }),
    redirect: 'manual',
  });
  ok('POST presenca redireciona', res.status === 302);
  ok(
    'INSERT ... ON DUPLICATE KEY enviado',
    banco.gravacoes.length === 1 && banco.gravacoes[0].presente === 1,
    JSON.stringify(banco.gravacoes)
  );

  res = await fetch(base + '/rota-inexistente', { headers: { cookie: adm.cookie } });
  ok('404 renderizado', res.status === 404);

  const falhas = resultados.filter((r) => !r.cond);
  console.log(`\n${resultados.length - falhas.length}/${resultados.length} verificacoes passaram`);
  process.exit(falhas.length ? 1 : 0);
})().catch((err) => {
  console.error('FALHA GERAL:', err);
  process.exit(1);
});
