const fs = require('fs');
const path = require('path');
const ejs = require('ejs');

const views = path.join(__dirname, '..', 'views');

const usuarioAdmin = { id: 1, nome: 'Administracao', papel: 'admin', email: 'a@b' };
const usuarioAluno = { id: 2, nome: 'Joao Pedro', papel: 'aluno', email: 'a@b', alunoId: 1 };

const aluno = {
  id: 1, nome: 'Joao Pedro Almeida', email: 'aluno@academia.local', matricula: '2026-0001',
  telefone: '(11) 99999-1111', plano: 'Mensal 5x', aulas_semana: 5, ativo: true, valor_mensal: 179.9,
};

const resumo = { total: 30, presentes: 24, faltas: 6, percentual: 80 };
const mensal = [
  { mes: '2026-06', total: 5, presentes: 4, percentual: 80 },
  { mes: '2026-07', total: 6, presentes: 5, percentual: 83.3 },
];
const turmas = [
  { id: 1, modalidade: 'Musculacao', professor: 'Rafael', dia_semana: 1, hora_inicio: '07:00', hora_fim: '08:00', inscritos: 12, capacidade: 25, dia_nome: 'Segunda' },
];
const proximas = [
  { data: '2026-12-01', hoje: true, hora_inicio: '07:00', hora_fim: '08:00', modalidade: 'Musculacao', professor: 'Rafael' },
];
const historico = [
  { data: '01/12/2026', hora: '07:00', modalidade: 'Musculacao', professor: 'Rafael', presente: true },
  { data: '28/11/2026', hora: '07:00', modalidade: 'Musculacao', professor: 'Rafael', presente: false },
];
const grade = ['Domingo', 'Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado'].map((nome, indice) => ({
  nome, indice, turmas: indice === 1 ? turmas : [],
}));

const base = {
  usuario: usuarioAluno, ano: 2026, menu: '',
  aluno, resumo, mensal, turmas, proximas, historico, grade,
  aderencia: 85, meta: 20, recentes: 17, dias: [],
};

const casos = {
  'login.ejs': { erro: null, aviso: null, email: '' },
  'home.ejs': {
    usuario: null, ano: 2026, menu: 'home',
    numeros: { alunos: 3, turmas: 8, modalidades: 4, checkins: 73 },
    planos: [
      { id: 1, nome: 'Mensal 3x', aulas_semana: 3, valor_mensal: 129.9, beneficios: ['Musculacao', '3 aulas por semana'] },
      { id: 2, nome: 'Mensal 5x', aulas_semana: 5, valor_mensal: 179.9, beneficios: ['Musculacao', '5 aulas por semana'] },
      { id: 3, nome: 'Livre', aulas_semana: 7, valor_mensal: 229.9, beneficios: ['Musculacao', '7 aulas por semana'] },
    ],
    modalidades: [{ id: 1, nome: 'Musculacao', descricao: 'Forca', turmas: 2 }],
    posts: [{ id: 1, imagem: '/uploads/seed/evolucao-1.svg', legenda: 'Primeiro mes', data: '01/12/2026', autor: 'Carla' }],
  },
  'planos.ejs': {
    usuario: null, ano: 2026, menu: 'planos',
    planos: [
      { id: 1, nome: 'Mensal 3x', aulas_semana: 3, valor_mensal: 129.9, beneficios: ['Musculacao', '3 aulas por semana'] },
      { id: 2, nome: 'Livre', aulas_semana: 7, valor_mensal: 229.9, beneficios: ['Musculacao', '7 aulas por semana'] },
    ],
    modalidades: [{ id: 1, nome: 'Musculacao', descricao: 'Forca', turmas: 2 }],
    grade: [{ modalidade: 'Musculacao', professor: 'Rafael', dia_semana: 1, dia_nome: 'Segunda', hora_inicio: '07:00', hora_fim: '08:00', capacidade: 25 }],
  },
  'dashboard.ejs': { ...base, menu: 'dashboard' },
  'frequencias.ejs': { ...base, menu: 'frequencias' },
  'aulas.ejs': { ...base, menu: 'aulas' },
  'treino.ejs': {
    usuario: usuarioAluno, ano: 2026, menu: 'treino',
    treino: { id: 1, nome: 'Full Body', objetivo: 'Hipertrofia', nivel: 'Intermediario', observacoes: 'Aquecer', criado: '01/12/2026' },
    dias: [{ dia: 'Segunda', exercicios: [{ dia: 'Segunda', exercicio: 'Supino', series: '4', repeticoes: '8-10', descanso: '90s' }] }],
    totalExercicios: 1,
  },
  'mural.ejs': {
    usuario: usuarioAluno, ano: 2026, menu: 'mural', aviso: null, erro: null,
    posts: [{
      id: 1, legenda: 'Treino concluido', imagem: '/uploads/seed/evolucao-1.svg',
      data: '01/12/2026', hora: '18:20', autor: 'Joao Pedro', usuario_id: 2,
      matricula: '2026-0001', curtidas: 3, comentarios: 1, curtiu: true,
      comentariosLista: [{ id: 1, post_id: 1, texto: 'Bora!', nome: 'Carla' }],
    }],
    resumo: { posts: 1, curtidas: 3, comentarios: 1 },
    autores: [{ nome: 'Joao Pedro', posts: 1 }],
  },
  'erro.ejs': { usuario: usuarioAluno, titulo: 'Erro', mensagem: 'Teste' },
  'matricula.ejs': {
    usuario: null, ano: 2026, menu: 'matricula', planoId: 2,
    nome: '', email: '', telefone: '', erro: null, aviso: null,
    planos: [
      { id: 1, nome: 'Mensal 3x', aulas_semana: 3, valor_mensal: 129.9, beneficios: ['Musculacao'] },
      { id: 2, nome: 'Mensal 5x', aulas_semana: 5, valor_mensal: 179.9, beneficios: ['Musculacao'] },
      { id: 3, nome: 'Livre', aulas_semana: 7, valor_mensal: 229.9, beneficios: ['Musculacao'] },
    ],
  },
  'admin/index.ejs': {
    usuario: usuarioAdmin, ano: 2026, menu: 'alunos',
    alunos: [{ id: 1, nome: 'Joao', email: 'j@x', matricula: '1', ativo: true, plano: 'Livre', total: 10, presentes: 8, percentual: 80 }],
    stats: { alunos_ativos: 3, turmas: 8, aulas_hoje: 2, checkins_hoje: 5 },
  },
  'admin/treinos.ejs': {
    usuario: usuarioAdmin, ano: 2026, menu: 'treinos', aviso: null, erro: null,
    alunos: [
      { id: 1, nome: 'Joao', matricula: '2026-0001', plano: 'Livre', planos: 1, exercicios: 16 },
      { id: 2, nome: 'Carla', matricula: '2026-0002', plano: 'Mensal 5x', planos: 0, exercicios: 0 },
    ],
  },
  'admin/aluno.ejs': {
    usuario: usuarioAdmin, ano: 2026, menu: 'alunos', aviso: null, erro: null,
    aluno: { ...aluno, plano_id: 1 },
    planos: [{ id: 1, nome: 'Mensal 5x', aulas_semana: 5, valor_mensal: 179.9 }],
    turmas: [{ ...turmas[0], matriculado: true }],
    temTreino: true,
    historico, percentual: 80, presentes: 24, total: 30,
  },
  'admin/aluno-novo.ejs': {
    usuario: usuarioAdmin, ano: 2026, menu: 'alunos', aviso: null, erro: null,
    planos: [{ id: 1, nome: 'Mensal 5x', aulas_semana: 5, valor_mensal: 179.9 }],
    turmas: [{ ...turmas[0], dia_nome: 'Segunda' }],
  },
  'admin/presencas.ejs': {
    usuario: usuarioAdmin, ano: 2026, menu: 'presencas',
    data: '2026-12-01',
    aulas: [{ id: 5, data: '2026-12-01', hora_inicio: '07:00', hora_fim: '08:00', modalidade: 'Musculacao', professor: 'Rafael', inscritos: 12, presentes: 3 }],
    detalhe: {
      aula: { id: 5, data: '2026-12-01', hora_inicio: '07:00', modalidade: 'Musculacao', professor: 'Rafael' },
      alunos: [{ id: 1, nome: 'Joao', matricula: '1', presente: true, registrado: true }],
    },
  },
  'admin/turmas.ejs': {
    usuario: usuarioAdmin, ano: 2026, menu: 'turmas',
    turmas: [{ id: 1, modalidade: 'Musculacao', professor: 'Rafael', dia_nome: 'Segunda', hora_inicio: '07:00', hora_fim: '08:00', inscritos: 12, capacidade: 25 }],
  },
};

(async () => {
  let falhas = 0;
  for (const [arquivo, dados] of Object.entries(casos)) {
    try {
      const html = await ejs.renderFile(path.join(views, arquivo), dados, { async: false });
      console.log(`ok   ${arquivo} (${html.length} bytes)`);
    } catch (err) {
      falhas++;
      console.log(`FALHA ${arquivo}: ${err.message}`);
    }
  }
  process.exitCode = falhas ? 1 : 0;
})();
