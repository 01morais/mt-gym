'use strict';

// Plano de treino padrao usado pelo botao "Gerar plano" da administracao.
// Mantido em um modulo proprio para reaproveitar na migracao e nos testes.

const DIAS_ORDEM = ['Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado', 'Domingo'];

const TREINO_MODELO = {
  nome: 'Full Body - 4 dias',
  objetivo: 'Hipertrofia e condicionamento',
  nivel: 'Intermediario',
  observacoes: 'Aquecer 8 minutos na esteira e alongar ao final de cada sessao.',
  itens: [
    { dia: 'Segunda', exercicio: 'Supino reto com barra', series: '4', repeticoes: '8-10', descanso: '90s' },
    { dia: 'Segunda', exercicio: 'Supino inclinado com halteres', series: '3', repeticoes: '10-12', descanso: '60s' },
    { dia: 'Segunda', exercicio: 'Crucifixo na maquina', series: '3', repeticoes: '12-15', descanso: '45s' },
    { dia: 'Segunda', exercicio: 'Triceps corda', series: '3', repeticoes: '12-15', descanso: '45s' },

    { dia: 'Terca', exercicio: 'Puxada frontal', series: '4', repeticoes: '8-10', descanso: '90s' },
    { dia: 'Terca', exercicio: 'Remada curvada', series: '3', repeticoes: '8-10', descanso: '90s' },
    { dia: 'Terca', exercicio: 'Rosca direta', series: '3', repeticoes: '10-12', descanso: '60s' },
    { dia: 'Terca', exercicio: 'Abdominal na polia', series: '3', repeticoes: '15-20', descanso: '45s' },

    { dia: 'Quinta', exercicio: 'Agachamento livre', series: '4', repeticoes: '6-8', descanso: '120s' },
    { dia: 'Quinta', exercicio: 'Leg press 45', series: '4', repeticoes: '10-12', descanso: '90s' },
    { dia: 'Quinta', exercicio: 'Cadeira extensora', series: '3', repeticoes: '12-15', descanso: '60s' },
    { dia: 'Quinta', exercicio: 'Panturrilha em pe', series: '4', repeticoes: '15-20', descanso: '45s' },

    { dia: 'Sexta', exercicio: 'Levantamento terra', series: '3', repeticoes: '6-8', descanso: '120s' },
    { dia: 'Sexta', exercicio: 'Desenvolvimento militar', series: '4', repeticoes: '8-10', descanso: '90s' },
    { dia: 'Sexta', exercicio: 'Elevacao lateral', series: '3', repeticoes: '12-15', descanso: '45s' },
    { dia: 'Sexta', exercicio: 'Prancha isometrica', series: '3', repeticoes: '40s', descanso: '45s' },
  ],
};

function agruparPorDia(itens) {
  const mapa = new Map();
  for (const item of itens) {
    if (!mapa.has(item.dia)) mapa.set(item.dia, []);
    mapa.get(item.dia).push(item);
  }
  return DIAS_ORDEM.filter((dia) => mapa.has(dia)).map((dia) => ({
    dia,
    exercicios: mapa.get(dia),
  }));
}

module.exports = { DIAS_ORDEM, TREINO_MODELO, agruparPorDia };
