// A partida que passa na tela do notebook: rota vista de cima, no jeito de um MOBA. Laço de 8 s, 640 x 410.
const JOGO = (() => {
  const W = 640, H = 410, D = 8, TAU = Math.PI * 2, mod = (t, d) => ((t % d) + d) % d, lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), fx = (t, a, b) => lim((t - a) / (b - a));
  // Momentos que clareiam o quarto: [hora, força, quanto dura]
  const LANCES = [[.55, .45, .30], [1.30, .55, .35], [2.10, .95, .55], [3.25, .5, .35], [4.05, .6, .4], [5.30, .45, .3], [5.95, 1.15, 1.7], [7.25, .55, .4]];
  const clarao = t => LANCES.reduce((s, [i, f, d]) => { const x = mod(t - i, D); return x < d * 2 ? Math.max(s, f * Math.min(1, x / .05) * Math.exp(-Math.max(0, x - .05) / d * 2.2)) : s; }, 0);
  const CORES = { mato: '#12362f', mato2: '#1d5a49', mato3: '#2f8067', rota: '#8b9a6c', rota2: '#a4b07f', rio: '#1f8fb0', pedra: '#c9c7b4', pedra2: '#6d7470', azul: '#3aa7ff', azul2: '#0c3f7a', verm: '#ff5a48', verm2: '#6d1512', eu: '#28d3ff', manto: '#f4f8ff', pele: '#ffd9b8', rival: '#8a3bd6', ouro: '#ffd66b', painel: '#07131c', vida: '#48e06a', mana: '#3f8dff', raio: '#8ff2ff', branco: '#ffffff', roxo: '#c86bff' };
  const TINTA = { mato: '#07171d', mato2: '#0b3a46', mato3: '#0f6577', rota: '#12a3c0', rota2: '#15bcdc', rio: '#0a2a33', pedra: '#f2f5f6', pedra2: '#0b3a46', azul: '#f2f5f6', azul2: '#07171d', verm: '#07171d', verm2: '#07171d', eu: '#f2f5f6', manto: '#f2f5f6', pele: '#f2f5f6', rival: '#07171d', ouro: '#f2f5f6', painel: '#05090c', vida: '#f2f5f6', mana: '#14cdf0', raio: '#f2f5f6', branco: '#ffffff', roxo: '#07171d' };
  // letreiro do pentakill: medalhão com encapuzado, asas de traço em azul e dourado, letra serifada
  function letreiro(c, t, P) {
    const azul = P === TINTA ? '#14cdf0' : P.eu, ouro = P.ouro, traco = (k, g, ...ls) => { c.strokeStyle = k; c.lineWidth = g; for (const l of ls) { c.beginPath(); l.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); } };
    c.lineCap = 'butt'; c.lineJoin = 'miter'; const abre = lim((t - 6.12) / .45), asa = 1 - (1 - abre) ** 3;
    for (const e of [-1, 1]) { c.save(); c.scale(e, 1);
      // réguas de cima e de baixo
      traco(azul, 4, [[62, -52], [62 + 228 * asa, -52]], [[4, 52], [4 + 296 * asa, 52]], [[150, 62], [150 + 80 * asa, 62]]);
      // asas de cima
      traco(azul, 5, [[70, -58], [82, -138], [100, -88], [112, -58]], [[84, -62], [88, -106]], [[122, -58], [112, -94], [138, -76], [146, -58]], [[150, -66], [142, -92], [168, -92], [186, -78]]); traco(ouro, 5, [[154, -60], [168, -78], [196, -60], [150, -60]]);
      // cauda de baixo
      traco(azul, 5, [[14, 60], [46, 76], [92, 62]], [[10, 84], [10, 168], [22, 182], [22, 84]], [[34, 84], [34, 160], [46, 172], [46, 82]], [[58, 80], [58, 140], [70, 152], [72, 76]]); traco(ouro, 6, [[84, 66], [82, 138], [96, 108], [100, 66]], [[104, 106], [120, 78], [124, 62]]);
      c.restore(); }
    // medalhão
    const m = -106; c.fillStyle = P.painel; c.beginPath(); c.arc(0, m, 60, 0, TAU); c.fill(); c.strokeStyle = ouro; c.lineWidth = 6; c.stroke(); c.lineWidth = 4; c.beginPath(); c.arc(0, m, 70, TAU * .36, TAU * .64); c.stroke(); c.beginPath(); c.arc(0, m, 70, -TAU * .14, TAU * .14); c.stroke();
    c.save(); c.beginPath(); c.arc(0, m, 56, 0, TAU); c.clip(); c.fillStyle = P.mato3; c.beginPath(); c.arc(0, m - 6, 44, 0, TAU); c.fill();
    c.fillStyle = P.azul2; c.beginPath(); c.moveTo(-50, m + 62); c.quadraticCurveTo(-40, m + 14, -24, m + 8); c.quadraticCurveTo(-28, m - 30, 0, m - 46); c.quadraticCurveTo(28, m - 30, 24, m + 8); c.quadraticCurveTo(40, m + 14, 50, m + 62); c.fill(); // capuz
    c.fillStyle = P.painel; c.beginPath(); c.moveTo(0, m - 28); c.quadraticCurveTo(20, m - 14, 13, m + 14); c.lineTo(0, m + 30); c.lineTo(-13, m + 14); c.quadraticCurveTo(-20, m - 14, 0, m - 28); c.fill(); c.fillStyle = P.pedra; c.beginPath(); c.moveTo(0, m + 28); c.lineTo(-10, m + 10); c.lineTo(-7, m - 4); c.lineTo(7, m - 4); c.lineTo(10, m + 10); c.fill(); traco(azul, 4, [[-11, m - 3], [-3, m + 1]], [[11, m - 3], [3, m + 1]]);
    for (const e of [-1, 1]) { c.fillStyle = ouro; c.beginPath(); c.moveTo(e * 26, m - 44); c.quadraticCurveTo(e * 58, m - 6, e * 20, m + 42); c.quadraticCurveTo(e * 40, m - 4, e * 26, m - 44); c.fill(); } // lâminas
    c.restore();
    // nome
    c.font = '100px Cinzel'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.letterSpacing = '4px'; const w = c.measureText('PENTAKILL!').width, q = 604 / w; c.save(); c.scale(q, 74 / 70); const g = c.createLinearGradient(0, -70, 0, 0); g.addColorStop(0, P.ouro); g.addColorStop(.5, P === TINTA ? P.ouro : '#e9b94a'); g.addColorStop(1, P === TINTA ? P.ouro : '#b98a2c'); c.fillStyle = g; c.fillText('PENTAKILL!', -w / 2 + 2, 35);
    const b = fx(t, 6.5, 7.3); if (b > 0 && b < 1) { const x = -w * .7 + b * w * 1.4, h = c.createLinearGradient(x - 60, 0, x + 60, 26); h.addColorStop(0, 'rgba(255,255,255,0)'); h.addColorStop(.5, P === TINTA ? '#14cdf0' : '#fffbe6'); h.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = h; c.fillText('PENTAKILL!', -w / 2 + 2, 35); } c.restore(); // brilho que corre pelas letras
  }
  let cv, arv;
  function desenhar(t, tinta) {
    t = mod(t, D); const P = tinta ? TINTA : CORES; if (!cv) { cv = document.createElement('canvas'); cv.width = W; cv.height = H; } const c = cv.getContext('2d');
    const bola = (x, y, r, k, ry = r) => { c.fillStyle = k; c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, TAU); c.fill(); }, cx = (x, y, w, h, k) => { c.fillStyle = k; c.fillRect(x, y, w, h); };
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; cx(0, 0, W, H, P.mato); c.save(); c.translate(Math.sin(t / D * TAU) * 16, Math.cos(t / D * TAU) * 9); // câmera
    // chão: a rota sobe da esquerda para a direita; o rio cruza em cima
    c.lineCap = 'round'; c.strokeStyle = P.rio; c.lineWidth = 92; c.beginPath(); c.moveTo(-80, -30); c.lineTo(330, 235); c.stroke();
    c.strokeStyle = P.rota; c.lineWidth = 176; c.beginPath(); c.moveTo(-80, 440); c.lineTo(720, 30); c.stroke(); c.strokeStyle = P.rota2; c.lineWidth = 96; c.stroke();
    if (!arv) { let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; arv = []; for (let i = 0; i < 70; i++) { const x = r() * 760 - 60, y = r() * 520 - 50, d = (x * .456 + y * .89) - 347; if (Math.abs(d) > 118 && !(x < 250 && y < 170)) arv.push([x, y, 22 + r() * 20]); } arv.sort((a, b) => a[1] - b[1]); }
    for (const [x, y, r] of arv) { bola(x, y + 8, r, P.mato); bola(x, y, r * .9, P.mato2); bola(x - r * .22, y - r * .28, r * .5, P.mato3); }
    // torre inimiga
    { const x = 548, y = 128; bola(x, y + 26, 50, P.pedra2, 24); c.fillStyle = P.pedra; c.beginPath(); c.moveTo(x - 30, y + 26); c.lineTo(x - 19, y - 52); c.lineTo(x + 19, y - 52); c.lineTo(x + 30, y + 26); c.fill(); cx(x - 26, y - 62, 52, 13, P.pedra2); c.fillStyle = P.verm; c.beginPath(); c.moveTo(x, y - 104); c.lineTo(x + 17, y - 78); c.lineTo(x, y - 58); c.lineTo(x - 17, y - 78); c.fill(); }
    const barra = (x, y, w, v, k, h = 8) => { cx(x - w / 2 - 2, y - 2, w + 4, h + 4, P.painel); cx(x - w / 2, y, w * lim(v), h, k); };
    // tropas: uma onda a cada 4 s
    const u = mod(t, 4); for (let i = 0; i < 4; i++) for (const lado of [0, 1]) {
      const vai = 1 - (1 - fx(u, .0, 1.5 + i * .12)) ** 2, morre = 2.5 + i * .34 + lado * .16, some = fx(u, morre, morre + .3), vida = 1 - fx(u, 1.5, morre); if (some >= 1) continue;
      const ax = lado ? 690 + i * 36 : -60 - i * 36, bx = lado ? 392 + i * 34 : 288 - i * 34, x = ax + (bx - ax) * vai, off = (i % 2 ? 16 : -16), y = 347 / .89 - x * .456 / .89 + off + Math.abs(Math.sin(t * TAU * 2 + i)) * -5; c.globalAlpha = 1 - some;
      bola(x, y + 13, 14, 'rgba(0,0,0,.35)', 6); bola(x, y, 13, lado ? P.verm2 : P.azul2, 15); bola(x, y - 7, 9.5, lado ? P.verm : P.azul); barra(x, y - 28, 28, vida, lado ? P.verm : P.azul, 5); c.globalAlpha = 1; }
    // campeões
    const eu = [205 + 30 * Math.sin(t / D * TAU * 2), 292 + 20 * Math.sin(t / D * TAU * 3 + 1)], ele = [468 + 26 * Math.sin(t / D * TAU * 2 + 2), 192 + 16 * Math.sin(t / D * TAU * 3)], morto = fx(t, 6.05, 6.35) * (1 - fx(t, 7.55, 7.95));
    const campeao = ([x, y], meu, v) => { const p = Math.abs(Math.sin(t * TAU * 1.5)) * 4; c.lineWidth = 4; c.strokeStyle = meu ? P.vida : P.verm; c.beginPath(); c.ellipse(x, y + 28, 32, 14, 0, 0, TAU); c.stroke(); y -= p;
      c.fillStyle = meu ? P.manto : P.rival; c.beginPath(); c.moveTo(x - 24, y + 30); c.quadraticCurveTo(x - 18, y - 16, x, y - 18); c.quadraticCurveTo(x + 18, y - 16, x + 24, y + 30); c.fill(); c.fillStyle = meu ? P.eu : P.verm2; c.beginPath(); c.moveTo(x - 9, y + 30); c.lineTo(x - 7, y - 12); c.lineTo(x + 7, y - 12); c.lineTo(x + 9, y + 30); c.fill(); bola(x, y - 24, 14, P.pele); c.fillStyle = meu ? P.azul2 : P.verm; c.beginPath(); c.arc(x, y - 27, 15, Math.PI * .95, TAU * 1.02); c.fill();
      c.strokeStyle = meu ? P.raio : P.roxo; c.lineWidth = 6; c.beginPath(); const s = meu ? 1 : -1; c.moveTo(x + 22 * s, y + 10); c.lineTo(x + 46 * s, y - 34); c.stroke(); barra(x, y - 62, 82, v, meu ? P.vida : P.verm, 11); for (let i = 1; i < 6; i++) cx(x - 41 + i * 13.7, y - 62, 1.5, 7, P.painel); barra(x, y - 48, 82, .4 + .5 * mod(t / 4, 1), P.mana, 4); };
    const danos = [.75, 1.5, 2.2, 4.25], hpEle = t < 6.05 ? 1 - danos.reduce((s, d) => s + .19 * fx(t, d, d + .15), 0) : t < 7.55 ? .24 * (1 - fx(t, 6.05, 6.2)) : fx(t, 7.55, 7.9);
    if (morto < 1) { c.globalAlpha = 1 - morto; campeao(ele, 0, hpEle); c.globalAlpha = 1; } campeao(eu, 1, 1 - .32 * fx(t, 3.4, 3.6) - .16 * fx(t, 5.4, 5.6) + .48 * fx(t, 7.25, 7.6));
    // habilidades
    const luz = (k, f) => { c.save(); if (!tinta) c.globalCompositeOperation = 'lighter'; f(); c.restore(); };
    const tiro = (a, b, ini, dur, k, r) => { const q = (t - ini) / dur; if (q < 0 || q > 1.5) return; const x = a[0] + (b[0] - a[0]) * Math.min(1, q), y = a[1] - 14 + (b[1] - a[1]) * Math.min(1, q); luz(k, () => { if (q <= 1) { for (let i = 0; i < 7; i++) { const z = Math.max(0, q - i * .06); c.globalAlpha = 1 - i / 7; bola(a[0] + (b[0] - a[0]) * z, a[1] - 14 + (b[1] - a[1]) * z, r * (1 - i / 9), k); } bola(x, y, r * .55, P.branco); } else { c.globalAlpha = 1 - (q - 1) * 2; c.strokeStyle = k; c.lineWidth = 8; c.beginPath(); c.arc(x, y, r + (q - 1) * 90, 0, TAU); c.stroke(); } }); };
    tiro(eu, ele, .55, .22, P.raio, 20); tiro(eu, ele, 1.30, .22, P.raio, 20); tiro(ele, eu, 3.25, .26, P.roxo, 22); tiro(eu, ele, 4.05, .22, P.raio, 24); tiro([548, 40], eu, 5.30, .3, P.verm, 17);
    { const q = (t - 2.1) / .75; if (q >= 0 && q <= 1) luz(P.raio, () => { c.globalAlpha = 1 - q; bola(ele[0], ele[1] + 14, 30 + 120 * Math.sqrt(q), P.eu, (30 + 120 * Math.sqrt(q)) * .55); c.lineWidth = 9; c.strokeStyle = P.branco; c.beginPath(); c.ellipse(ele[0], ele[1] + 14, 30 + 120 * Math.sqrt(q), (30 + 120 * Math.sqrt(q)) * .55, 0, 0, TAU); c.stroke(); }); }
    { const q = (t - 5.95) / .8; if (q >= 0 && q <= 1) luz(P.raio, () => { const l = 74 * Math.sin(Math.min(1, q * 1.15 + .12) * Math.PI) ** .7 || 0, dx = 800, dy = -410; for (const [k, m, al] of [[P.eu, 1.5, .5], [P.raio, 1, .8], [P.branco, .5, 1]]) { c.globalAlpha = al * (1 - q * .4); c.strokeStyle = k; c.lineWidth = Math.max(1, l * m); c.beginPath(); c.moveTo(eu[0] + 20, eu[1] - 14); c.lineTo(eu[0] + dx, eu[1] - 14 + dy); c.stroke(); } }); }
    { const q = (t - 7.25) / .7; if (q >= 0 && q <= 1) luz(P.ouro, () => { c.globalAlpha = 1 - q; c.strokeStyle = P.ouro; c.lineWidth = 8; for (const k of [0, 1]) { c.beginPath(); c.ellipse(eu[0], eu[1] + 24 - q * 70 * k, 40 + q * 26, 18 + q * 12, 0, 0, TAU); c.stroke(); } }); }
    c.restore();
    // painel de baixo, minimapa e placar
    cx(150, H - 66, 268, 66, P.painel); c.strokeStyle = P.ouro; c.lineWidth = 3; c.strokeRect(150, H - 66, 268, 72); bola(150, H - 32, 34, P.ouro); bola(150, H - 32, 29, P.azul2); bola(150, H - 28, 13, P.pele);
    ['.55', '1.30', '2.1', '5.95'].forEach((h, i) => { const x = 196 + i * 53, q = lim(mod(t - +h, D) / 1.6); cx(x, H - 60, 44, 32, i === 3 ? P.ouro : P.eu); cx(x, H - 60, 44, 32 * (1 - q), 'rgba(4,10,16,.78)'); }); cx(196, H - 23, 212 * (1 - .32 * fx(t, 3.4, 3.6) - .16 * fx(t, 5.4, 5.6) + .48 * fx(t, 7.25, 7.6)), 9, P.vida); cx(196, H - 11, 212 * (.4 + .5 * mod(t / 4, 1)), 7, P.mana);
    { const m = 122, x = W - m - 6, y = H - m - 6; cx(x - 4, y - 4, m + 8, m + 8, P.ouro); cx(x, y, m, m, P.mato2); c.strokeStyle = P.rota2; c.lineWidth = 9; c.strokeRect(x + 11, y + 11, m - 22, m - 22); c.beginPath(); c.moveTo(x + 11, y + m - 11); c.lineTo(x + m - 11, y + 11); c.stroke(); c.strokeStyle = P.rio; c.lineWidth = 7; c.beginPath(); c.moveTo(x + 26, y + 26); c.lineTo(x + m - 26, y + m - 26); c.stroke();
      const q = t / D * TAU; [[.20, .66], [.44, .60], [.12, .30], [.66, .88]].forEach(([a, b], i) => bola(x + m * (a + .03 * Math.sin(q + i)), y + m * (b + .03 * Math.cos(q * 2 + i)), 6, P.azul)); [[.60, .38], [.86, .5], [.34, .12]].forEach(([a, b], i) => bola(x + m * (a + .03 * Math.cos(q + i)), y + m * (b + .03 * Math.sin(q * 2 + i)), 6, P.verm)); bola(x + m * (.44 + .02 * Math.sin(q * 2)), y + m * .56, 8, P.branco); }
    // a hora boa
    { const a = fx(t, 6.12, 6.30), z = fx(t, 7.72, 7.94); if (a > 0 && z < 1) { c.save(); c.globalAlpha = a * (1 - z); cx(0, 0, W, H, 'rgba(2,6,10,.72)'); c.translate(W / 2, 186); const k = 1 + .55 * (1 - a) ** 2; c.scale(k, k); letreiro(c, t, P); c.restore(); } }
    const f = clarao(t); if (f > .5) { c.globalAlpha = (f - .5) * .55; cx(0, 0, W, H, tinta ? '#f2f5f6' : '#c9f8ff'); c.globalAlpha = 1; } return cv;
  }
  // cor da luz que a tela joga no rosto: ciano, dourada durante o letreiro
  const tom = t => { const o = fx(t, 6.2, 6.5) * (1 - fx(t, 7.7, 7.95)); return [.92 + .22 * o, 1, 1.04 - .20 * o]; };
  return { desenhar, clarao, tom, W, H };
})();
