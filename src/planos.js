'use strict';

// Regras de apresentacao dos planos, compartilhadas entre a vitrine,
// a pagina de planos e o cadastro publico.

function beneficiosDoPlano(plano) {
  const aulas = Number(plano.aulas_semana) || 3;
  const lista = [
    'Musculacao e area de cardio',
    `${aulas} aulas por semana`,
    'Acompanhamento de frequencia no painel',
  ];
  if (aulas >= 5) lista.push('Aulas coletivas: Cross, Yoga e Spinning');
  if (aulas >= 7) lista.push('Acesso livre a todas as turmas');
  lista.push('Mural da comunidade com fotos e resultados');
  return lista;
}

function comBeneficios(planos) {
  return planos.map((p) => ({
    ...p,
    valor_mensal: Number(p.valor_mensal) || 0,
    aulas_semana: Number(p.aulas_semana) || 3,
    beneficios: beneficiosDoPlano(p),
  }));
}

module.exports = { beneficiosDoPlano, comBeneficios };
