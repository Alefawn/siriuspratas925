/* Sirius Pratas — comportamento sob medida desta página.
   O motor (sites-incriveis.js) cuida dos data-fx-*; aqui vive só o que é único:
   a chuva de prata e o espelho de Sirius. */

(function () {
  "use strict";

  var reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- topo preso ---------- */

  var topo = document.getElementById("topo");
  function aoRolar() {
    if (!topo) return;
    topo.classList.toggle("esta-preso", window.scrollY > 40);
  }
  window.addEventListener("scroll", aoRolar, { passive: true });
  aoRolar();

  /* ---------- 1. chuva de prata ---------- */

  function chuva(canvas, opcoes) {
    if (!canvas || reduzido) return;
    var ctx = canvas.getContext("2d");
    var largura = 0, altura = 0, dpr = 1;
    var gotas = [];
    var densidade = opcoes.densidade || 0.00012;
    var vivo = true;

    function medir() {
      var r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      largura = Math.max(1, r.width);
      altura = Math.max(1, r.height);
      canvas.width = Math.round(largura * dpr);
      canvas.height = Math.round(altura * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      montar();
    }

    function montar() {
      var total = Math.round(largura * altura * densidade);
      total = Math.max(28, Math.min(total, 190));
      gotas = [];
      for (var i = 0; i < total; i++) {
        gotas.push(novaGota(true));
      }
    }

    function novaGota(espalhada) {
      var prof = Math.random();
      return {
        x: Math.random() * largura,
        y: espalhada ? Math.random() * altura : -20 - Math.random() * 120,
        r: 0.5 + prof * 1.5,
        v: 0.35 + prof * 1.15,
        deriva: (Math.random() - 0.5) * 0.16,
        brilho: 0.18 + prof * 0.6,
        fase: Math.random() * Math.PI * 2
      };
    }

    var t = 0;
    function quadro() {
      if (!vivo) return;
      t += 0.016;
      ctx.clearRect(0, 0, largura, altura);
      ctx.globalCompositeOperation = "lighter";

      for (var i = 0; i < gotas.length; i++) {
        var g = gotas[i];
        g.y += g.v * 1.6;
        g.x += g.deriva;

        var cintila = 0.72 + 0.28 * Math.sin(t * 2.1 + g.fase);
        var a = g.brilho * cintila;

        var grad = ctx.createLinearGradient(g.x, g.y - g.v * 26, g.x, g.y + 2);
        grad.addColorStop(0, "rgba(156,195,232,0)");
        grad.addColorStop(0.72, "rgba(198,216,236," + (a * 0.55).toFixed(3) + ")");
        grad.addColorStop(1, "rgba(247,250,253," + a.toFixed(3) + ")");
        ctx.strokeStyle = grad;
        ctx.lineWidth = g.r;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y - g.v * 26);
        ctx.lineTo(g.x, g.y);
        ctx.stroke();

        ctx.fillStyle = "rgba(247,250,253," + (a * 0.9).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.r * 0.9, 0, Math.PI * 2);
        ctx.fill();

        if (g.y > altura + 24) {
          gotas[i] = novaGota(false);
        }
      }

      ctx.globalCompositeOperation = "source-over";
      requestAnimationFrame(quadro);
    }

    medir();
    window.addEventListener("resize", medir);
    requestAnimationFrame(quadro);

    document.addEventListener("visibilitychange", function () {
      vivo = !document.hidden;
      if (vivo) requestAnimationFrame(quadro);
    });
  }

  chuva(document.getElementById("ceu-abertura"), { densidade: 0.00016 });
  chuva(document.getElementById("chuva-pico"), { densidade: 0.0001 });

  /* ---------- 2. espelho de Sirius ---------- */

  (function espelho() {
    var canvas = document.getElementById("brilho-sirius");
    var secao = document.querySelector(".espelho");
    var fileira = document.getElementById("fileira");
    if (!canvas || !secao || !fileira || reduzido) return;

    var ctx = canvas.getContext("2d");
    var largura = 0, altura = 0, dpr = 1;
    var centros = [];
    var ponteiro = null;
    var alvo = 0.5;
    var atual = 0.5;

    function medir() {
      var r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      largura = Math.max(1, r.width);
      altura = Math.max(1, r.height);
      canvas.width = Math.round(largura * dpr);
      canvas.height = Math.round(altura * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      mapear();
    }

    function mapear() {
      var base = canvas.getBoundingClientRect();
      centros = [];
      var pecas = fileira.querySelectorAll(".espelho-peca");
      for (var i = 0; i < pecas.length; i++) {
        var pr = pecas[i].getBoundingClientRect();
        centros.push({
          x: pr.left - base.left + pr.width / 2,
          y: pr.top - base.top + pr.height / 2,
          raio: Math.max(pr.width, pr.height) * 0.62
        });
      }
    }

    function progresso() {
      var v = getComputedStyle(secao).getPropertyValue("--progresso");
      var n = parseFloat(v);
      return isNaN(n) ? 0 : Math.min(1, Math.max(0, n));
    }

    function flare(x, y, forca, raio) {
      if (forca <= 0.01) return;
      var r = raio * (0.55 + forca * 0.85);

      var halo = ctx.createRadialGradient(x, y, 0, x, y, r);
      halo.addColorStop(0, "rgba(247,250,253," + (0.55 * forca).toFixed(3) + ")");
      halo.addColorStop(0.22, "rgba(156,195,232," + (0.34 * forca).toFixed(3) + ")");
      halo.addColorStop(0.6, "rgba(120,160,200," + (0.1 * forca).toFixed(3) + ")");
      halo.addColorStop(1, "rgba(120,160,200,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      var longo = r * 2.6;
      var curto = r * 0.85;
      ctx.lineCap = "round";
      for (var k = 0; k < 4; k++) {
        var ang = (Math.PI / 4) * k + Math.PI / 4;
        var comp = k % 2 === 0 ? longo : curto;
        var g = ctx.createLinearGradient(
          x - Math.cos(ang) * comp, y - Math.sin(ang) * comp,
          x + Math.cos(ang) * comp, y + Math.sin(ang) * comp
        );
        g.addColorStop(0, "rgba(156,195,232,0)");
        g.addColorStop(0.5, "rgba(247,250,253," + (0.7 * forca).toFixed(3) + ")");
        g.addColorStop(1, "rgba(156,195,232,0)");
        ctx.strokeStyle = g;
        ctx.lineWidth = Math.max(0.8, r * 0.055);
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(ang) * comp, y - Math.sin(ang) * comp);
        ctx.lineTo(x + Math.cos(ang) * comp, y + Math.sin(ang) * comp);
        ctx.stroke();
      }
    }

    function quadro() {
      var p = progresso();
      var desejado = ponteiro !== null ? ponteiro : 0.06 + p * 0.88;
      alvo = desejado;
      atual += (alvo - atual) * 0.12;

      ctx.clearRect(0, 0, largura, altura);
      ctx.globalCompositeOperation = "lighter";

      var x = atual * largura;

      var faixa = ctx.createLinearGradient(x - 150, 0, x + 150, 0);
      faixa.addColorStop(0, "rgba(156,195,232,0)");
      faixa.addColorStop(0.5, "rgba(156,195,232,0.10)");
      faixa.addColorStop(1, "rgba(156,195,232,0)");
      ctx.fillStyle = faixa;
      ctx.fillRect(x - 150, 0, 300, altura);

      for (var i = 0; i < centros.length; i++) {
        var c = centros[i];
        var d = Math.abs(c.x - x);
        var forca = Math.max(0, 1 - d / (c.raio * 2.6));
        flare(c.x, c.y, forca * forca, c.raio);
      }

      ctx.globalCompositeOperation = "source-over";
      requestAnimationFrame(quadro);
    }

    fileira.addEventListener("pointermove", function (e) {
      var r = canvas.getBoundingClientRect();
      ponteiro = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    });
    fileira.addEventListener("pointerleave", function () { ponteiro = null; });

    medir();
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", mapear, { passive: true });
    requestAnimationFrame(quadro);
  })();

  /* ---------- 3. filtros de preço ---------- */

  (function filtros() {
    var botoes = document.querySelectorAll(".filtro");
    var itens = document.querySelectorAll("#lista .item");
    if (!botoes.length || !itens.length) return;

    function aplicar(qual) {
      for (var i = 0; i < itens.length; i++) {
        var it = itens[i];
        var preco = parseFloat(it.dataset.preco || "0");
        var mostra = qual === "todos"
          || (qual === "barato" ? preco <= 80 : it.dataset.cat === qual);
        it.classList.toggle("esta-oculto", !mostra);
      }
    }

    for (var i = 0; i < botoes.length; i++) {
      botoes[i].addEventListener("click", function () {
        for (var j = 0; j < botoes.length; j++) botoes[j].classList.remove("esta-ativo");
        this.classList.add("esta-ativo");
        aplicar(this.dataset.filtro);
      });
    }
  })();
})();
