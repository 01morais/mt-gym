/* ==========================================================================
   MT GYM — melhorias de interface (sem dependencias)
   - menu mobile
   - contagem animada dos indicadores
   - barras, progresso e rosca animados na entrada
   ========================================================================== */
(function () {
  'use strict';

  var reduzir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function aoCarregar(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  /* ---------- menu mobile ---------- */
  function menuMobile() {
    var botao = document.querySelector('.nav-toggle');
    var nav = document.querySelector('.topnav');
    if (!botao || !nav) return;

    botao.addEventListener('click', function () {
      var aberto = nav.classList.toggle('open');
      botao.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    });

    nav.addEventListener('click', function (evento) {
      if (evento.target.tagName === 'A') {
        nav.classList.remove('open');
        botao.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ---------- contagem ---------- */
  function animarNumero(elemento) {
    var alvo = parseFloat(elemento.getAttribute('data-count'));
    if (isNaN(alvo)) return;

    var texto = null;
    for (var i = 0; i < elemento.childNodes.length; i += 1) {
      var no = elemento.childNodes[i];
      if (no.nodeType === 3 && no.nodeValue.trim() !== '') {
        texto = no;
        break;
      }
    }
    if (!texto) return;

    if (reduzir) {
      texto.nodeValue = String(alvo);
      return;
    }

    var casas = String(elemento.getAttribute('data-count')).indexOf('.') >= 0 ? 1 : 0;
    var duracao = 850;
    var inicio = null;

    function passo(agora) {
      if (inicio === null) inicio = agora;
      var progresso = Math.min((agora - inicio) / duracao, 1);
      var suave = 1 - Math.pow(1 - progresso, 3);
      texto.nodeValue = (alvo * suave).toFixed(casas);
      if (progresso < 1) {
        window.requestAnimationFrame(passo);
      } else {
        texto.nodeValue = String(alvo);
      }
    }

    texto.nodeValue = (0).toFixed(casas);
    window.requestAnimationFrame(passo);
  }

  /* ---------- barras e progresso ---------- */
  function animarBarras() {
    var barras = document.querySelectorAll('.bar');
    for (var i = 0; i < barras.length; i += 1) {
      (function (barra, indice) {
        var altura = barra.style.height || '0%';
        if (reduzir) return;
        barra.style.height = '0%';
        window.setTimeout(function () {
          barra.style.height = altura;
        }, 90 + indice * 45);
      })(barras[i], i);
    }

    var trechos = document.querySelectorAll('.progress > span');
    for (var j = 0; j < trechos.length; j += 1) {
      (function (trecho) {
        var largura = trecho.style.width || '0%';
        if (reduzir) return;
        trecho.style.width = '0%';
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () {
            trecho.style.width = largura;
          });
        });
      })(trechos[j]);
    }
  }

  /* ---------- rosca ---------- */
  function animarRosca() {
    var rosca = document.querySelector('.donut');
    if (!rosca) return;

    var alvo = parseFloat(rosca.style.getPropertyValue('--p')) || 0;
    if (reduzir) {
      rosca.style.setProperty('--p', alvo);
      return;
    }

    var duracao = 900;
    var inicio = null;

    function passo(agora) {
      if (inicio === null) inicio = agora;
      var progresso = Math.min((agora - inicio) / duracao, 1);
      var suave = 1 - Math.pow(1 - progresso, 3);
      rosca.style.setProperty('--p', (alvo * suave).toFixed(1));
      if (progresso < 1) window.requestAnimationFrame(passo);
    }

    rosca.style.setProperty('--p', 0);
    window.requestAnimationFrame(passo);
  }

  /* ---------- previa da foto do mural ---------- */
  function previaFoto() {
    var campo = document.querySelector('#foto');
    if (!campo) return;

    var caixa = campo.closest('.upload-box');
    var imagem = caixa ? caixa.querySelector('.upload-preview') : null;
    if (!caixa || !imagem) return;

    campo.addEventListener('change', function () {
      var arquivo = campo.files && campo.files[0];
      if (!arquivo) {
        caixa.classList.remove('has-preview');
        imagem.removeAttribute('src');
        return;
      }

      var leitor = new FileReader();
      leitor.onload = function (evento) {
        imagem.src = String(evento.target.result);
        caixa.classList.add('has-preview');
      };
      leitor.readAsDataURL(arquivo);
    });
  }

  aoCarregar(function () {
    menuMobile();
    animarBarras();
    previaFoto();

    var numeros = document.querySelectorAll('[data-count]');
    for (var i = 0; i < numeros.length; i += 1) animarNumero(numeros[i]);

    animarRosca();
  });
})();
