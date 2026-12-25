// Cena e fotos de exemplo, desenhadas em código. Somem quando a pessoa envia as dela.
const CenaExemplo = (() => {
  const cache = new Map();
  const luz = (x, X, Y, R, cor, a) => { const g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, `rgba(${cor},${a})`); g.addColorStop(.35, `rgba(${cor},${a * .5})`); g.addColorStop(1, `rgba(${cor},0)`); x.fillStyle = g; x.fillRect(X - R, Y - R, R * 2, R * 2); };
  const caixa = (x, X, Y, W, H, r, cor) => { x.fillStyle = cor; x.beginPath(); x.roundRect ? x.roundRect(X, Y, W, H, r) : x.rect(X, Y, W, H); x.fill(); };
  const faixa = (x, y0, y1, ...cores) => { const g = x.createLinearGradient(0, y0, 0, y1); cores.forEach((c, i) => g.addColorStop(i / (cores.length - 1), c)); return g; };
  const poli = (x, cor, ...p) => { x.fillStyle = cor; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); };
  const encaixe = (x, W, H) => { const s = W / Math.sqrt(777600 * W / H); x.translate(W / 2, H / 2); x.scale(s, s); };

  function quarto(x) {
    const r = sorteador(5);
    // Parede e chão
    x.fillStyle = faixa(x, -620, 150, '#0b0f10', '#1a2122', '#262d2d'); x.fillRect(-640, -640, 1280, 800);
    x.fillStyle = faixa(x, 150, 620, '#15110d', '#241a13', '#0d0a08'); x.fillRect(-640, 150, 1280, 500);
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 2;
    for (let i = -14; i <= 14; i++) { x.beginPath(); x.moveTo(i * 52, 150); x.lineTo(i * 175, 640); x.stroke(); }
    // Luz de chão refletida
    x.save(); x.scale(1, .3); luz(x, 0, 960, 330, '190,190,175', .22); x.restore();
    // Janela com a cidade
    caixa(x, -262, -330, 524, 372, 3, '#080c0d');
    x.save(); x.beginPath(); x.rect(-250, -318, 500, 348); x.clip();
    x.fillStyle = faixa(x, -318, 30, '#0a1a24', '#12303a', '#2b4a4c', '#5b4a35'); x.fillRect(-250, -318, 500, 348);
    for (const [cam, corp, alt] of [[0, '#16303a', 150], [1, '#0d2028', 110], [2, '#081318', 70]]) {
      let X = -260 + cam * 9;
      while (X < 250) {
        const w = 26 + r() * 40, h = alt * (.55 + r() * .8), y = 30 - h - 18;
        x.fillStyle = corp; x.fillRect(X, y, w, h + 60);
        if (r() < .25) x.fillRect(X + w / 2 - 1, y - 22, 2, 22);
        for (let a = X + 5; a < X + w - 5; a += 8) for (let b = y + 8; b < 20; b += 11) if (r() < .3 - cam * .05) { x.fillStyle = r() < .7 ? `rgba(255,${170 + r() * 50 | 0},90,${.3 + r() * .5})` : `rgba(190,225,235,${.25 + r() * .4})`; x.fillRect(a, b, 3.4, 4.6); }
        X += w + r() * 5;
      }
    }
    x.fillStyle = '#d9e6e2'; x.beginPath(); x.arc(150, -255, 13, 0, 7); x.fill(); luz(x, 150, -255, 70, '217,230,226', .3);
    x.restore();
    x.fillStyle = '#0a0e0f'; for (const X of [-87, 81]) x.fillRect(X, -320, 6, 352); x.fillRect(-250, -205, 500, 5);
    caixa(x, -274, 30, 548, 12, 2, '#1c2323');
    // Prateleira alta e pendentes (aparecem nos formatos em pé)
    caixa(x, -210, -430, 420, 9, 2, '#2a2119');
    let L = -200; while (L < 60) { const w = 9 + r() * 13, h = 40 + r() * 34; caixa(x, L, -430 - h, w, h, 1, ['#3a2a20', '#24383a', '#4d3018', '#2b2b2b', '#54483a'][r() * 5 | 0]); L += w + 1; }
    caixa(x, 110, -462, 46, 32, 4, '#3a3029'); x.strokeStyle = '#22392f'; x.lineWidth = 7; x.lineCap = 'round';
    for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(133, -460); x.quadraticCurveTo(133 + (i - 4) * 12, -520, 133 + (i - 4) * 19, -488 + Math.abs(i - 4) * 13); x.stroke(); }
    // Abajur e parede quente à esquerda
    luz(x, -455, -30, 260, '255,112,20', .95); luz(x, -470, 30, 130, '255,160,60', .5);
    x.strokeStyle = '#050505'; x.lineWidth = 5; x.beginPath(); x.moveTo(-520, 210); x.lineTo(-515, -70); x.quadraticCurveTo(-505, -150, -430, -138); x.stroke();
    poli(x, '#060606', [-446, -152], [-414, -146], [-386, -92], [-488, -108]);
    x.save(); x.globalCompositeOperation = 'lighter'; const cone = x.createLinearGradient(0, -100, 0, 90); cone.addColorStop(0, 'rgba(255,150,50,.55)'); cone.addColorStop(1, 'rgba(255,120,20,0)'); poli(x, cone, [-486, -107], [-388, -92], [-330, 90], [-560, 90]); x.restore();
    // Estante baixa com caixas
    caixa(x, -560, 60, 215, 9, 1, '#0b0908'); caixa(x, -560, 158, 215, 9, 1, '#0b0908'); for (const X of [-556, -354]) x.fillRect(X, 60, 7, 200);
    caixa(x, -548, 14, 62, 46, 3, '#171310'); caixa(x, -478, 26, 44, 34, 3, '#2b1a10'); caixa(x, -424, 6, 16, 54, 2, '#0e1718'); caixa(x, -405, 12, 14, 48, 2, '#3a2413'); caixa(x, -388, 2, 18, 58, 2, '#11100f');
    caixa(x, -545, 98, 78, 60, 3, '#120e0c'); luz(x, -405, 125, 90, '255,150,50', .75); x.fillStyle = '#ffcf87'; x.beginPath(); x.ellipse(-405, 138, 40, 19, 0, 0, 7); x.fill();
    // Luminária redonda de papel
    luz(x, -318, -160, 170, '205,232,230', .5);
    x.fillStyle = '#e9f3ef'; x.beginPath(); x.ellipse(-318, -160, 50, 58, .22, 0, 7); x.fill();
    x.strokeStyle = 'rgba(120,150,150,.35)'; x.lineWidth = 1.4; for (let i = -4; i <= 4; i++) { x.beginPath(); x.ellipse(-318, -160, Math.abs(i) * 12.4, 58, .22, 0, 7); x.stroke(); }
    x.strokeStyle = '#050808'; x.lineWidth = 4; x.beginPath(); x.moveTo(-308, -102); x.lineTo(-290, 170); x.stroke();
    // Tubo de luz e parede quente à direita
    luz(x, 300, 40, 190, '255,105,20', .85);
    x.save(); x.shadowColor = '#ff7a1a'; x.shadowBlur = 34; caixa(x, 296, -78, 8, 236, 4, '#ffe0b8'); caixa(x, 296, -78, 8, 236, 4, '#ffe9cf'); x.restore();
    // Planta grande
    caixa(x, 404, 118, 74, 82, 8, '#2a2320');
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI / 2 + (r() - .5) * 2.3, c = 70 + r() * 175, X = 441 + Math.cos(a) * c * .62, Y = 120 + Math.sin(a) * c;
      x.strokeStyle = '#0d1712'; x.lineWidth = 2; x.beginPath(); x.moveTo(441, 125); x.quadraticCurveTo(441 + (X - 441) * .2, 120 + (Y - 120) * .7, X, Y); x.stroke();
      x.save(); x.translate(X, Y); x.rotate(a + (r() - .5) * 1.4); x.fillStyle = ['#13241c', '#1b3226', '#0f1c17', '#24402f'][r() * 4 | 0]; x.beginPath(); x.ellipse(12, 0, 27, 12, 0, 0, 7); x.fill(); x.restore();
    }
    // Móvel da direita
    poli(x, '#0b0a0a', [350, 168], [640, 200], [640, 222], [350, 184]); poli(x, '#1c1815', [350, 164], [640, 194], [640, 202], [350, 169]); for (const X of [392, 560]) x.fillRect(X, 185, 8, 190);
    caixa(x, 500, 128, 66, 58, 4, '#141a1b'); caixa(x, 574, 120, 14, 76, 2, '#4a2a12'); caixa(x, 590, 112, 16, 86, 2, '#1d2b2d'); caixa(x, 608, 122, 13, 78, 2, '#3b3531');
    // Mesa
    luz(x, 0, 10, 210, '120,170,180', .26);
    caixa(x, -84, -56, 168, 98, 4, '#050707'); x.fillStyle = faixa(x, -50, 36, '#27454c', '#12252b'); x.fillRect(-78, -50, 156, 86); caixa(x, -10, 42, 20, 22, 0, '#090b0b');
    poli(x, '#1d3338', [-196, 14], [-128, 8], [-118, 52], [-184, 58]); poli(x, '#9fb0b0', [-184, 58], [-118, 52], [-88, 62], [-172, 66]);
    for (const X of [-116, 92]) { caixa(x, X, 4, 30, 56, 3, '#141a19'); x.fillStyle = '#070909'; x.beginPath(); x.arc(X + 15, 38, 10, 0, 7); x.fill(); x.beginPath(); x.arc(X + 15, 17, 5, 0, 7); x.fill(); }
    luz(x, -212, 38, 60, '255,150,50', .8); x.fillStyle = '#ffd9a0'; x.beginPath(); x.arc(-212, 40, 8, 0, 7); x.fill(); caixa(x, -221, 50, 18, 13, 2, '#4a2a14');
    x.strokeStyle = '#0a0c0c'; x.lineWidth = 5; x.beginPath(); x.moveTo(182, 62); x.lineTo(180, 22); x.lineTo(146, 4); x.stroke(); x.save(); x.translate(144, 2); x.rotate(-.5); caixa(x, -8, -14, 16, 30, 7, '#5b6462'); x.restore();
    caixa(x, -238, 62, 476, 12, 3, '#3a4442'); caixa(x, -238, 71, 476, 7, 2, '#0c0f0f'); for (const X of [-205, 193]) x.fillRect(X, 76, 12, 146);
    caixa(x, 148, 98, 54, 70, 4, '#0c0f10');
    // Tapete
    x.save(); x.globalAlpha = .5; x.fillStyle = '#2b2a27'; x.beginPath(); x.ellipse(0, 300, 330, 62, 0, 0, 7); x.fill(); x.restore();
  }

  function gente(x, bracos, t, branco) {
    const pinta = c => branco ? '#fff' : c, mexe = Math.sin(t * 9) * 2 * (1 - bracos), sobe = bracos * -7 + Math.sin(t * 1.7) * 1.1;
    x.lineCap = 'round'; x.lineJoin = 'round';
    // Pés da cadeira
    x.strokeStyle = pinta('#070808'); x.lineWidth = 7;
    for (const [a, b] of [[-34, -52], [34, 52]]) { x.beginPath(); x.moveTo(a, 165); x.lineTo(b, 322); x.stroke(); }
    if (!branco) { x.save(); x.scale(1, .22); luz(x, 0, 1470, 120, '0,0,0', .6); x.restore(); }
    const lado = s => {
      const a1 = mistura(66, -76, bracos) * Math.PI / 180, a2 = mistura(148, -140, suave(0, 1, bracos)) * Math.PI / 180;
      const O = [s * 47, 2 + sobe], C = [O[0] + s * Math.cos(a1) * 64, O[1] + Math.sin(a1) * 64], M = [C[0] + s * Math.cos(a2) * 66, C[1] + Math.sin(a2) * 66 + mexe * s];
      return { O, C, M };
    };
    const braco = s => {
      const { O, C, M } = lado(s);
      x.strokeStyle = pinta('#141b1e'); x.lineWidth = 38; x.beginPath(); x.moveTo(...O); x.lineTo(...C); x.stroke();
      x.lineWidth = 29; x.beginPath(); x.moveTo(...C); x.lineTo(...M); x.stroke();
      x.fillStyle = pinta('#8a5f45'); x.beginPath(); x.arc(M[0] - s * 4, M[1] - bracos * 9, 12, 0, 7); x.fill();
      if (!branco) { x.strokeStyle = s < 0 ? 'rgba(205,232,230,.30)' : 'rgba(255,130,40,.30)'; x.lineWidth = 3; x.beginPath(); x.moveTo(O[0] + s * 17, O[1]); x.lineTo(C[0] + s * 17, C[1]); x.lineTo(M[0] + s * 12, M[1]); x.stroke(); }
    };
    if (bracos < .5) { braco(-1); braco(1); }
    // Tronco
    const tronco = () => { x.beginPath(); x.moveTo(-15, -36 + sobe); x.bezierCurveTo(-38, -30 + sobe, -64, -20 + sobe, -66, 14 + sobe); x.bezierCurveTo(-66, 60, -56, 110, -52, 150); x.lineTo(52, 150); x.bezierCurveTo(56, 110, 66, 60, 66, 14 + sobe); x.bezierCurveTo(64, -20 + sobe, 38, -30 + sobe, 15, -36 + sobe); x.closePath(); };
    tronco(); x.fillStyle = pinta('#161e21'); x.fill();
    if (!branco) {
      x.save(); tronco(); x.clip();
      const g = x.createLinearGradient(-66, 0, 66, 0); g.addColorStop(0, 'rgba(190,225,228,.36)'); g.addColorStop(.16, 'rgba(120,160,165,.08)'); g.addColorStop(.84, 'rgba(255,120,30,.05)'); g.addColorStop(1, 'rgba(255,130,40,.42)');
      x.fillStyle = g; x.fillRect(-70, -40, 140, 200);
      x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 4; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 44, 10); x.quadraticCurveTo(s * 30, 60, s * 38, 130); x.stroke(); }
      x.restore();
      x.fillStyle = '#0f1517'; x.beginPath(); x.ellipse(0, -28 + sobe, 32, 13, 0, 0, 7); x.fill();
    }
    // Cabeça com fone
    const y = -66 + sobe;
    x.fillStyle = pinta('#7a5440'); x.fillRect(-11, y + 14, 22, 24);
    x.fillStyle = pinta('#120e0c'); x.beginPath(); x.ellipse(0, y, 28, 32, 0, 0, 7); x.fill();
    if (!branco) { x.strokeStyle = 'rgba(205,232,230,.26)'; x.lineWidth = 3; x.beginPath(); x.ellipse(0, y, 27, 31, 0, 2.3, 4.2); x.stroke(); x.strokeStyle = 'rgba(255,140,50,.28)'; x.beginPath(); x.ellipse(0, y, 27, 31, 0, -.9, .8); x.stroke(); }
    x.strokeStyle = pinta('#2d3433'); x.lineWidth = 6; x.beginPath(); x.arc(0, y - 1, 32, Math.PI * 1.02, Math.PI * 1.98); x.stroke();
    for (const s of [-1, 1]) caixa(x, s * 31 - 6, y - 10, 12, 26, 5, pinta('#39413f'));
    if (bracos >= .5) { braco(-1); braco(1); }
    // Encosto da cadeira, na frente do tronco
    caixa(x, -56, 74, 112, 100, 24, pinta('#3c4341'));
    if (!branco) { x.save(); x.beginPath(); x.roundRect ? x.roundRect(-56, 74, 112, 100, 24) : x.rect(-56, 74, 112, 100); x.clip(); const g = x.createLinearGradient(-56, 74, 56, 174); g.addColorStop(0, 'rgba(215,232,228,.30)'); g.addColorStop(.4, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); x.fillStyle = g; x.fillRect(-56, 74, 112, 100); x.restore(); }
    caixa(x, -48, 166, 96, 17, 8, pinta('#232827'));
  }

  const bracosEm = f => suave(222, 262, f) * (1 - suave(300, 338, f));
  return {
    exemplo: true,
    temSilhueta: () => true,
    desenhar(x, W, H, f, modo) {
      const k = W + 'x' + H;
      if (modo !== 'silhueta') {
        if (!cache.has(k)) { if (cache.size > 2) cache.clear(); const c = novaTela(W * 1.3, H * 1.3), y = c.getContext('2d'); y.scale(1.3, 1.3); encaixe(y, W, H); quarto(y); cache.set(k, c); }
        x.drawImage(cache.get(k), 0, 0, W, H);
        if (modo === 'vazio') return;
      }
      if (modo === 'silhueta') { // Numa tela à parte, para a transparência valer para o corpo inteiro
        const c = novaTela(W, H), y = c.getContext('2d'); encaixe(y, W, H); gente(y, bracosEm(f), f / FPS, true); x.drawImage(c, 0, 0); return;
      }
      x.save(); encaixe(x, W, H); gente(x, bracosEm(f), f / FPS, false); x.restore();
    },
    ajuda: { luz, caixa, faixa, poli }
  };
})();

const FOTOS_EXEMPLO = (() => {
  const { luz, caixa, faixa, poli } = CenaExemplo.ajuda, r = sorteador(21);
  const fundo = (x, ...c) => { x.fillStyle = faixa(x, 0, 360, ...c); x.fillRect(0, 0, 480, 360); };
  const bola = (x, X, Y, R, c) => { x.fillStyle = c; x.beginPath(); x.arc(X, Y, R, 0, 7); x.fill(); };
  const desenhos = {
    'Mar': x => { fundo(x, '#8fb4d6', '#dfe9ee', '#5f8fae', '#2f6686'); x.fillStyle = '#3f7898'; x.fillRect(0, 190, 480, 170); x.strokeStyle = 'rgba(235,245,250,.5)'; x.lineWidth = 2; for (let i = 0; i < 26; i++) { const y = 200 + i * 6, a = r() * 440; x.beginPath(); x.moveTo(a, y); x.lineTo(a + 20 + r() * 60, y); x.stroke(); } poli(x, '#f7f7f2', [300, 178], [300, 110], [345, 178]); poli(x, '#e2502e', [296, 178], [296, 124], [268, 178]); poli(x, '#3b2a20', [258, 182], [356, 182], [340, 198], [272, 198]); },
    'Serra': x => { fundo(x, '#f3a35c', '#f7cf9a', '#e9b9a0'); bola(x, 330, 130, 34, '#fff3d6'); poli(x, '#a9727a', [0, 220], [110, 110], [200, 200], [310, 90], [480, 230], [480, 360], [0, 360]); poli(x, '#5d4660', [0, 270], [130, 180], [260, 270], [380, 170], [480, 250], [480, 360], [0, 360]); poli(x, '#2a2438', [0, 320], [180, 250], [330, 320], [480, 270], [480, 360], [0, 360]); },
    'Obra': x => { fundo(x, '#7fb2cf', '#d9e7ea', '#c9b48e'); for (let i = 0; i < 5; i++) { caixa(x, 60, 120 + i * 44, 200, 9, 0, '#8d8a84'); for (let j = 0; j < 5; j++) caixa(x, 64 + j * 46, 128 + i * 44, 8, 38, 0, '#a5a199'); } x.strokeStyle = '#f0b400'; x.lineWidth = 9; x.beginPath(); x.moveTo(350, 330); x.lineTo(350, 50); x.moveTo(170, 66); x.lineTo(440, 66); x.moveTo(350, 40); x.lineTo(220, 64); x.stroke(); x.lineWidth = 2; x.strokeStyle = '#333'; x.beginPath(); x.moveTo(210, 66); x.lineTo(210, 104); x.stroke(); caixa(x, 196, 100, 30, 14, 0, '#b3542b'); caixa(x, 0, 330, 480, 30, 0, '#8a6b45'); },
    'Café': x => { x.fillStyle = '#6b4126'; x.fillRect(0, 0, 480, 360); x.fillStyle = 'rgba(0,0,0,.13)'; for (let i = 0; i < 9; i++) x.fillRect(0, i * 42, 480, 3); bola(x, 232, 190, 118, 'rgba(0,0,0,.3)'); bola(x, 225, 180, 116, '#f1ece2'); bola(x, 225, 180, 78, '#fffdf8'); bola(x, 225, 180, 66, '#7b4a26'); x.fillStyle = '#e8cfa6'; x.beginPath(); x.moveTo(225, 222); x.bezierCurveTo(165, 180, 185, 135, 225, 160); x.bezierCurveTo(265, 135, 285, 180, 225, 222); x.fill(); x.save(); x.translate(390, 110); x.rotate(.3); caixa(x, -45, -80, 110, 150, 6, '#24535a'); caixa(x, -37, -72, 94, 134, 4, '#f6f3ea'); x.restore(); },
    'Show': x => { fundo(x, '#120a1c', '#3c1140', '#0b0710'); for (const [X, c] of [[90, '255,70,140'], [240, '80,190,255'], [390, '255,170,60']]) { x.save(); x.globalCompositeOperation = 'lighter'; poli(x, `rgba(${c},.42)`, [X - 5, 0], [X + 5, 0], [X + 90, 270], [X - 90, 270]); x.restore(); luz(x, X, 8, 60, c, .9); } caixa(x, 0, 235, 480, 20, 0, '#1b1020'); for (let i = 0; i < 22; i++) { const X = i * 23 + r() * 8, Y = 300 + r() * 30; bola(x, X, Y, 15, '#050307'); x.fillRect(X - 17, Y + 8, 34, 80); if (i % 3 === 0) { x.strokeStyle = '#050307'; x.lineWidth = 9; x.beginPath(); x.moveTo(X + 10, Y + 14); x.lineTo(X + 20, Y - 42); x.stroke(); } } },
    'Bolo': x => { fundo(x, '#f4c7c0', '#e79d95'); caixa(x, 90, 300, 300, 16, 8, '#fdf6ee'); caixa(x, 120, 200, 240, 102, 12, '#fff4e6'); caixa(x, 120, 200, 240, 34, 12, '#d8465a'); for (let i = 0; i < 6; i++) caixa(x, 128 + i * 40, 218, 22, 20 + (i % 3) * 12, 11, '#d8465a'); for (let i = 0; i < 5; i++) { caixa(x, 154 + i * 42, 150, 9, 50, 2, ['#2f7f86', '#f2b632'][i % 2]); luz(x, 158 + i * 42, 140, 34, '255,220,120', .9); x.fillStyle = '#fff2b8'; x.beginPath(); x.ellipse(158 + i * 42, 140, 5, 10, 0, 0, 7); x.fill(); } },
    'Mata': x => { fundo(x, '#cfe0c3', '#8fb07f', '#2f4d33'); for (let c = 0; c < 3; c++) for (let i = 0; i < 9; i++) { const X = r() * 480, h = 170 + r() * 90, y = 230 + c * 55; for (let k = 0; k < 4; k++) poli(x, ['#6f9668', '#41683f', '#1d3a27'][c], [X, y - h + k * 34], [X - 26 - k * 11, y - h + 62 + k * 40], [X + 26 + k * 11, y - h + 62 + k * 40]); } poli(x, '#c9ab7c', [210, 360], [235, 262], [252, 262], [330, 360]); },
    'Praia': x => { fundo(x, '#7cc6d8', '#bfe6e6', '#f0dcae', '#e6c88d'); x.fillStyle = '#2f9fae'; x.fillRect(0, 120, 480, 66); x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.ellipse(200, 188, 340, 9, 0, 0, 7); x.fill(); x.save(); x.translate(300, 190); x.rotate(.16); caixa(x, -4, -20, 8, 130, 2, '#f7f3ea'); for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#fbf6ec' : '#e2502e'; x.beginPath(); x.moveTo(0, -62); x.arc(0, 14, 108, Math.PI * (1.12 + i * .127), Math.PI * (1.12 + (i + 1) * .127)); x.fill(); } x.restore(); caixa(x, 120, 286, 130, 24, 4, '#24535a'); },
    'Cidade': x => { fundo(x, '#101d33', '#3b3558', '#c96f4a'); for (let i = 0; i < 13; i++) { const X = i * 38, h = 90 + r() * 170; caixa(x, X, 360 - h, 34, h, 0, '#0c1220'); for (let a = X + 5; a < X + 30; a += 9) for (let b = 368 - h; b < 352; b += 13) if (r() < .5) caixa(x, a, b, 5, 7, 0, r() < .7 ? '#ffc766' : '#9fd6e8'); } },
    'Estrada': x => { fundo(x, '#e9a06a', '#f6d7ae', '#7f8f63', '#5b6b45'); bola(x, 240, 150, 30, '#fff2d3'); poli(x, '#58627a', [0, 175], [120, 120], [230, 172], [350, 112], [480, 175]); poli(x, '#3a3c40', [226, 172], [254, 172], [420, 360], [60, 360]); for (let i = 0; i < 5; i++) { const y = 186 + i * i * 9, w = 1.5 + i * 2.2; poli(x, '#f4ead0', [240 - w, y], [240 + w, y], [240 + w * 1.4, y + 8 + i * 7], [240 - w * 1.4, y + 8 + i * 7]); } },
    'Campo': x => { fundo(x, '#5b9b46', '#3f7f35'); x.fillStyle = 'rgba(255,255,255,.09)'; for (let i = 0; i < 4; i++) x.fillRect(i * 120, 0, 60, 360); x.strokeStyle = '#f2f6ee'; x.lineWidth = 5; x.strokeRect(24, 24, 432, 312); x.beginPath(); x.moveTo(240, 24); x.lineTo(240, 336); x.stroke(); x.beginPath(); x.arc(240, 180, 58, 0, 7); x.stroke(); bola(x, 304, 214, 22, 'rgba(0,0,0,.25)'); bola(x, 298, 206, 22, '#fbfbf7'); poli(x, '#1e2224', [298, 196], [308, 203], [304, 214], [292, 214], [288, 203]); },
    'Barraca': x => { fundo(x, '#07131f', '#14344a', '#1d4a4a'); for (let i = 0; i < 70; i++) bola(x, r() * 480, r() * 220, .8 + r() * 1.4, 'rgba(235,245,250,.85)'); poli(x, '#0a1a1c', [0, 260], [140, 200], [300, 250], [480, 190], [480, 360], [0, 360]); luz(x, 240, 285, 150, '255,160,60', .75); poli(x, '#f08a2c', [240, 190], [350, 312], [130, 312]); poli(x, '#ffc069', [240, 190], [272, 312], [208, 312]); poli(x, '#2a1608', [240, 226], [256, 312], [224, 312]); },
    'Teclado': x => { x.fillStyle = '#23292b'; x.fillRect(0, 0, 480, 360); luz(x, 60, 40, 260, '255,130,40', .55); x.save(); x.translate(240, 190); x.rotate(-.12); caixa(x, -205, -80, 410, 165, 12, '#0f1314'); for (let l = 0; l < 4; l++) for (let c = 0; c < 11; c++) caixa(x, -194 + c * 35.6, -70 + l * 37, 31, 32, 5, l === 1 && c === 4 ? '#ff7a1a' : (c + l) % 5 ? '#d9dedb' : '#9fb4b4'); x.restore(); },
    'Pizza': x => { x.fillStyle = '#d9c7a8'; x.fillRect(0, 0, 480, 360); bola(x, 240, 184, 150, 'rgba(0,0,0,.22)'); bola(x, 236, 178, 146, '#c98a3f'); bola(x, 236, 178, 126, '#f0bd55'); for (let i = 0; i < 13; i++) { const a = i * 2.4, k = 28 + (i % 4) * 26; bola(x, 236 + Math.cos(a) * k, 178 + Math.sin(a) * k, 17, '#c23b2c'); } for (let i = 0; i < 12; i++) { const a = i * 1.7 + .6, k = 18 + (i % 5) * 21; x.fillStyle = '#3f7a3a'; x.beginPath(); x.ellipse(236 + Math.cos(a) * k, 178 + Math.sin(a) * k, 12, 6, a, 0, 7); x.fill(); } x.strokeStyle = 'rgba(120,60,20,.5)'; x.lineWidth = 4; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; x.beginPath(); x.moveTo(236 + Math.cos(a) * 146, 178 + Math.sin(a) * 146); x.lineTo(236 - Math.cos(a) * 146, 178 - Math.sin(a) * 146); x.stroke(); } },
    'Piscina': x => { fundo(x, '#39b7c9', '#1d93b0'); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 5; for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) { x.beginPath(); x.ellipse(i * 60 + (j % 2) * 30, j * 70 + 20, 26, 14, .3, .4, 3.6); x.stroke(); } x.lineWidth = 42; x.strokeStyle = '#f6f1e6'; x.beginPath(); x.arc(250, 185, 76, 0, 7); x.stroke(); x.strokeStyle = '#e2502e'; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(250, 185, 76, i * 1.571, i * 1.571 + .7); x.stroke(); } },
    'Avião': x => { x.fillStyle = '#c9cfd0'; x.fillRect(0, 0, 480, 360); caixa(x, 120, 20, 240, 320, 110, '#eef1f1'); x.save(); x.beginPath(); x.roundRect ? x.roundRect(145, 45, 190, 270, 90) : x.rect(145, 45, 190, 270); x.clip(); fundo(x, '#3a78b8', '#8fc0dd', '#f3e2cf'); x.fillStyle = 'rgba(255,255,255,.85)'; for (const [X, Y, R] of [[170, 270, 44], [230, 290, 56], [310, 276, 46]]) { x.beginPath(); x.ellipse(X, Y, R * 1.3, R * .6, 0, 0, 7); x.fill(); } poli(x, '#7d8a92', [150, 230], [345, 190], [345, 206], [220, 252]); x.restore(); },
    'Violão': x => { fundo(x, '#3a2016', '#6b3a22'); luz(x, 380, 60, 260, '255,170,80', .5); x.save(); x.translate(230, 200); x.rotate(-.7); bola(x, -70, 0, 92, '#b9682c'); bola(x, 46, 0, 68, '#b9682c'); bola(x, -12, 0, 34, '#1d0f08'); caixa(x, 20, -13, 280, 26, 2, '#2a160c'); caixa(x, -104, -24, 12, 48, 2, '#2a160c'); x.strokeStyle = 'rgba(245,235,215,.75)'; x.lineWidth = 1.4; for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(-98, i * 4.6); x.lineTo(300, i * 4.6); x.stroke(); } x.restore(); },
    'Capacete': x => { fundo(x, '#c8d3d2', '#8c9a98'); caixa(x, 0, 262, 480, 100, 0, '#6e5a42'); x.save(); x.translate(130, 250); x.rotate(-.05); caixa(x, -90, 10, 330, 20, 3, '#e9eef0'); x.restore(); x.fillStyle = '#f2b400'; x.beginPath(); x.ellipse(250, 250, 128, 122, 0, Math.PI, 0); x.fill(); x.fillStyle = '#ffd24a'; x.beginPath(); x.ellipse(222, 236, 60, 92, -.25, Math.PI, 0); x.fill(); caixa(x, 100, 240, 300, 22, 11, '#d99a00'); caixa(x, 236, 126, 28, 124, 10, '#ffdd70'); },
    'Trem': x => { fundo(x, '#f2d3b0', '#d98f6d', '#4a3440'); poli(x, '#6b4a56', [0, 230], [140, 150], [260, 230], [390, 140], [480, 210], [480, 360], [0, 360]); caixa(x, -20, 214, 420, 72, 22, '#e9eef0'); caixa(x, -20, 252, 420, 12, 0, '#c23b2c'); for (let i = 0; i < 8; i++) caixa(x, 6 + i * 44, 226, 32, 20, 4, '#24343c'); caixa(x, 0, 292, 480, 8, 0, '#241a20'); for (let i = 0; i < 16; i++) caixa(x, i * 32, 300, 12, 60, 0, '#33262c'); },
    'Livros': x => { fundo(x, '#2a3b3a', '#1c2827'); [['#d8465a', 300], ['#f1ece2', 260], ['#2f7f86', 320], ['#f2b632', 240], ['#6d4a7a', 290]].forEach(([c, w], i) => { caixa(x, 240 - w / 2 + (i % 2) * 18, 296 - i * 42, w, 38, 5, c); caixa(x, 240 - w / 2 + (i % 2) * 18 + 22, 296 - i * 42, 9, 38, 0, 'rgba(0,0,0,.18)'); }); caixa(x, 210, 76, 56, 52, 8, '#f6f3ea'); x.strokeStyle = '#f6f3ea'; x.lineWidth = 8; x.beginPath(); x.arc(270, 100, 15, -1.4, 1.4); x.stroke(); },
    'Bicicleta': x => { fundo(x, '#f0c65a', '#e79a3c'); caixa(x, 0, 292, 480, 70, 0, '#7a4a22'); x.strokeStyle = '#1d2b2d'; x.lineWidth = 9; for (const X of [140, 340]) { x.beginPath(); x.arc(X, 230, 64, 0, 7); x.stroke(); } x.lineWidth = 1.5; for (const X of [140, 340]) for (let i = 0; i < 10; i++) { x.beginPath(); x.moveTo(X, 230); x.lineTo(X + Math.cos(i * .628) * 62, 230 + Math.sin(i * .628) * 62); x.stroke(); } x.strokeStyle = '#c23b2c'; x.lineWidth = 11; x.lineJoin = 'round'; x.beginPath(); x.moveTo(140, 230); x.lineTo(196, 138); x.lineTo(308, 138); x.lineTo(232, 230); x.closePath(); x.moveTo(232, 230); x.lineTo(186, 118); x.moveTo(340, 230); x.lineTo(300, 100); x.lineTo(332, 92); x.stroke(); caixa(x, 160, 104, 56, 15, 7, '#1d2b2d'); },
    'Balões': x => { fundo(x, '#6fb3cf', '#cfe8ec'); [[130, 150, 62, '#e2502e', '#f7c948'], [300, 105, 78, '#24535a', '#f1ece2'], [405, 235, 44, '#f2b632', '#d8465a']].forEach(([X, Y, R, a, b]) => { bola(x, X, Y, R, a); x.fillStyle = b; for (const k of [.72, .28]) { x.globalAlpha = k > .5 ? 1 : 1; x.beginPath(); x.ellipse(X, Y, R * k, R, 0, 0, 7); x.fill(); x.fillStyle = a; } poli(x, a, [X - R * .55, Y + R * .8], [X + R * .55, Y + R * .8], [X + R * .16, Y + R * 1.4], [X - R * .16, Y + R * 1.4]); caixa(x, X - R * .17, Y + R * 1.52, R * .34, R * .26, 2, '#6b4126'); }); }
  };
  return () => Object.entries(desenhos).map(([nome, d]) => { const c = novaTela(480, 360); d(c.getContext('2d')); return Object.assign(prepararFoto(c, 480, 360), { nome }); });
})();
