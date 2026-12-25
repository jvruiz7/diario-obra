// Alfabeto modular do título: traço constante, cantos redondos por fora e altura livre.
// Cada letra é um conjunto de linhas de centro. L = largura, H = altura, e = espessura do traço.
const Letras = (() => {
  const LARG = 2.78, VAO = .34; // em espessuras de traço
  // Caminho com cantos arredondados: pontos [x, y, r?]; r arredonda o canto.
  function trilho(c, pts, fecha) {
    const n = pts.length;
    if (fecha) { const [a, b] = [pts[0], pts[n - 1]]; c.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; c.arcTo(p[0], p[1], q[0], q[1], p[2] || 0); } c.closePath(); return; }
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < n; i++) { const p = pts[i]; if (p[2] && i < n - 1) c.arcTo(p[0], p[1], pts[i + 1][0], pts[i + 1][1], p[2]); else c.lineTo(p[0], p[1]); }
  }
  // a = esquerda, d = direita, t = topo, b = base (linhas de centro); T e B = limites de fora; r = raio.
  const D = {
    A: g => [[[g.a, g.B], [g.a, g.t, g.r], [g.d, g.t, g.r], [g.d, g.B]], [[g.a, g.m], [g.d, g.m]]],
    B: g => [[[g.a, g.T], [g.a, g.B]], [[g.A, g.t], [g.d, g.t, g.r], [g.d, g.m, g.r], [g.a, g.m]], [[g.a, g.m], [g.d, g.m, g.r], [g.d, g.b, g.r], [g.A, g.b]]],
    C: g => [[[g.d, g.t + g.k], [g.d, g.t, g.r], [g.a, g.t, g.r], [g.a, g.b, g.r], [g.d, g.b, g.r], [g.d, g.b - g.k]]],
    D: g => [[[g.a, g.T], [g.a, g.B]], [[g.A, g.t], [g.d, g.t, g.r], [g.d, g.b, g.r], [g.A, g.b]]],
    E: g => [[[g.D, g.t], [g.a, g.t, g.r], [g.a, g.b, g.r], [g.D, g.b]], [[g.a, g.m], [g.D - g.e * .35, g.m]]],
    F: g => [[[g.D, g.t], [g.a, g.t, g.r], [g.a, g.B]], [[g.a, g.m], [g.D - g.e * .35, g.m]]],
    G: g => [[[g.d, g.t + g.k], [g.d, g.t, g.r], [g.a, g.t, g.r], [g.a, g.b, g.r], [g.d, g.b, g.r], [g.d, g.m], [g.d - g.e * 1.05, g.m]]],
    H: g => [[[g.a, g.T], [g.a, g.B]], [[g.d, g.T], [g.d, g.B]], [[g.a, g.m], [g.d, g.m]]],
    I: g => [[[g.a, g.T], [g.a, g.B]]],
    J: g => [[[g.d, g.T], [g.d, g.b, g.r], [g.a, g.b, g.r], [g.a, g.b - g.k]]],
    K: g => [[[g.a, g.T], [g.a, g.B]], [[g.d, g.T], [g.d, g.m, g.r], [g.a, g.m]], [[g.a, g.m], [g.d, g.m, g.r], [g.d, g.B]]],
    L: g => [[[g.a, g.T], [g.a, g.b, g.r * .3], [g.d, g.b, g.r], [g.d, g.b - g.k * 3.1]]],
    M: g => [[[g.a, g.B], [g.a, g.t, g.r], [g.c, g.t, g.r], [g.c, g.B]], [[g.c, g.B], [g.c, g.t, g.r], [g.d, g.t, g.r], [g.d, g.B]]],
    N: g => [[[g.a, g.B], [g.a, g.t, g.r * .3], [g.d, g.t, g.r], [g.d, g.B]]],
    O: g => [[[g.a, g.t, g.r], [g.d, g.t, g.r], [g.d, g.b, g.r], [g.a, g.b, g.r], 'fecha']],
    P: g => [[[g.a, g.B], [g.a, g.t, g.r * .3], [g.d, g.t, g.r], [g.d, g.m, g.r], [g.a, g.m]]],
    Q: g => [[[g.a, g.t, g.r], [g.d, g.t, g.r], [g.d, g.b, g.r], [g.a, g.b, g.r], 'fecha'], [[g.c, g.b - g.k * .8], [g.c, g.b]]],
    R: g => [[[g.a, g.B], [g.a, g.t, g.r * .3], [g.d, g.t, g.r], [g.d, g.m, g.r], [g.a, g.m]], [[g.a, g.m], [g.d, g.m, g.r], [g.d, g.B]]],
    S: g => [[[g.d, g.t + g.k], [g.d, g.t, g.r], [g.a, g.t, g.r], [g.a, g.m, g.r], [g.d, g.m, g.r], [g.d, g.b, g.r], [g.a, g.b, g.r], [g.a, g.m + g.k * 1.15]]],
    T: g => [[[g.A, g.t], [g.D, g.t]], [[g.c, g.t], [g.c, g.B]]],
    U: g => [[[g.a, g.T], [g.a, g.b, g.r], [g.d, g.b, g.r], [g.d, g.T]]],
    V: g => 'V', W: g => [[[g.a, g.T], [g.a, g.b, g.r], [g.c, g.b, g.r], [g.c, g.T]], [[g.c, g.T], [g.c, g.b, g.r], [g.d, g.b, g.r], [g.d, g.T]]],
    X: g => [[[g.a, g.T], [g.a, g.m, g.r], [g.d, g.m, g.r], [g.d, g.B]], [[g.d, g.T], [g.d, g.m, g.r], [g.a, g.m, g.r], [g.a, g.B]]],
    Y: g => [[[g.a, g.T], [g.a, g.m, g.r], [g.d, g.m, g.r], [g.d, g.T]], [[g.c, g.m], [g.c, g.B]]],
    Z: g => [[[g.A, g.t], [g.d, g.t, g.r], [g.d, g.m, g.r], [g.a, g.m, g.r], [g.a, g.b, g.r * .3], [g.D, g.b]]],
    0: g => D.O(g), 1: g => [[[g.a, g.t], [g.d, g.t, g.r * .3], [g.d, g.B]]],
    2: g => [[[g.a, g.t + g.k], [g.a, g.t, g.r], [g.d, g.t, g.r], [g.d, g.m, g.r], [g.a, g.m, g.r], [g.a, g.b, g.r * .3], [g.D, g.b]]],
    3: g => [[[g.A, g.t], [g.d, g.t, g.r], [g.d, g.b, g.r], [g.A, g.b]], [[g.a, g.m], [g.d, g.m]]],
    4: g => [[[g.a, g.T], [g.a, g.m, g.r], [g.d, g.m]], [[g.d, g.T], [g.d, g.B]]],
    5: g => [[[g.D, g.t], [g.a, g.t, g.r * .3], [g.a, g.m, g.r * .3], [g.d, g.m, g.r], [g.d, g.b, g.r], [g.a, g.b, g.r], [g.a, g.b - g.k]]],
    6: g => [[[g.d, g.t + g.k], [g.d, g.t, g.r], [g.a, g.t, g.r], [g.a, g.b, g.r], [g.d, g.b, g.r], [g.d, g.m, g.r], [g.a, g.m]]],
    7: g => [[[g.A, g.t], [g.d, g.t, g.r], [g.d, g.B]]],
    8: g => [...D.O(g), [[g.a, g.m], [g.d, g.m]]],
    9: g => [[[g.a, g.b - g.k], [g.a, g.b, g.r], [g.d, g.b, g.r], [g.d, g.t, g.r], [g.a, g.t, g.r], [g.a, g.m, g.r], [g.d, g.m]]],
    '!': g => [[[g.a, g.T], [g.a, g.B - g.e * 1.9]], [[g.a, g.B - g.e], [g.a, g.B]]], '.': g => [[[g.a, g.B - g.e], [g.a, g.B]]], ':': g => [[[g.a, g.T + g.e * 2], [g.a, g.T + g.e * 3]], [[g.a, g.B - g.e * 3], [g.a, g.B - g.e * 2]]],
    '-': g => [[[g.A, g.m], [g.D, g.m]]]
  };
  const ESTREITAS = 'I!.:', LARGAS = { M: 3.66, W: 3.66, T: 3.03, 1: 2.2 };
  const larguraLetra = (l, e, k = 1) => (l === ' ' ? 1.1 : ESTREITAS.includes(l) ? 1 : (LARGAS[l] || LARG) * k) * e; // k alarga a letra sem engrossar o traço
  const separa = txt => [...txt.toUpperCase().normalize('NFC')].map(c => { const [l, ac] = c.normalize('NFD'); return { l, ac }; });
  function largura(txt, e, k) { const s = separa(txt); return s.reduce((w, { l }) => w + larguraLetra(l, e, k), 0) + VAO * e * Math.max(0, s.length - 1); }
  // Desenha com o canto superior esquerdo em (x, y). subir(i) desloca cada letra (0 = no lugar), para a animação.
  function desenhar(c, txt, x, y, e, H, subir, k = 1) {
    c.save(); c.lineWidth = e; c.lineCap = 'butt'; c.lineJoin = 'miter'; c.strokeStyle = c.fillStyle;
    separa(txt).forEach(({ l, ac }, i) => {
      const w = larguraLetra(l, e, k), acento = ac && ac !== '\u0327', dy = subir ? subir(i) * H : 0, T = y + (acento ? e * 1.25 : 0) + dy, B = y + H + dy - (ac === '\u0327' ? e * .95 : 0);
      const g = { e, A: x, D: x + w, a: x + e / 2, d: x + w - e / 2, c: x + w / 2, T, B, t: T + e / 2, b: B - e / 2, r: e * .62, k: Math.min(e * 2.5, (B - T) * .17) };
      g.m = l === 'S' || l === 'P' || l === 'R' || l === 'Y' ? T + (B - T) * .4 : l === 'A' ? T + (B - T) * .37 : T + (B - T) * .46;
      const f = D[l] && D[l](g);
      if (f === 'V') { const q = B - (B - T) * .265; c.beginPath(); [[g.A, T], [g.A + e, T], [g.A + e, q], [g.c, q + (B - q) * .42], [g.D - e, q], [g.D - e, T], [g.D, T], [g.D, q], [g.c + e * .72, B], [g.c - e * .72, B], [g.A, q]].forEach(([a, b], k) => k ? c.lineTo(a, b) : c.moveTo(a, b)); c.closePath(); c.fill(); }
      else if (f) for (const p of f) { const fecha = p[p.length - 1] === 'fecha'; c.beginPath(); trilho(c, fecha ? p.slice(0, -1) : p, fecha); c.stroke(); }
      if (ac) {
        const cx = x + w / 2, Y = y + dy; c.beginPath();
        if (ac === '\u0301') { c.moveTo(cx - e * .1, Y); c.lineTo(cx + e * .95, Y); c.lineTo(cx + e * .35, Y + e * .8); c.lineTo(cx - e * .55, Y + e * .8); }
        else if (ac === '\u0300') { c.moveTo(cx + e * .1, Y); c.lineTo(cx - e * .95, Y); c.lineTo(cx - e * .35, Y + e * .8); c.lineTo(cx + e * .55, Y + e * .8); }
        else if (ac === '\u0302') { c.moveTo(cx - e * 1.1, Y + e * .85); c.lineTo(cx - e * .4, Y); c.lineTo(cx + e * .4, Y); c.lineTo(cx + e * 1.1, Y + e * .85); c.lineTo(cx + e * .3, Y + e * .85); c.lineTo(cx, Y + e * .5); c.lineTo(cx - e * .3, Y + e * .85); }
        else if (ac === '\u0303') { c.moveTo(x, Y + e * .3); c.lineTo(cx, Y + e * .3); c.lineTo(cx, Y); c.lineTo(x + w, Y); c.lineTo(x + w, Y + e * .5); c.lineTo(cx + e * .02, Y + e * .5); c.lineTo(cx + e * .02, Y + e * .8); c.lineTo(x, Y + e * .8); }
        else if (ac === '\u0327') { c.moveTo(cx - e * .5, B - 1); c.lineTo(cx + e * .5, B - 1); c.lineTo(cx + e * .5, B + e * .95); c.lineTo(cx - e * .75, B + e * .95); c.lineTo(cx - e * .75, B + e * .5); c.lineTo(cx - e * .5, B + e * .5); }
        c.closePath(); c.fill();
      }
      x += w + VAO * e;
    });
    c.restore();
  }
  return { largura, desenhar };
})();
