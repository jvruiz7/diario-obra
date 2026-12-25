// Motor do pacote de live: todas as telas, molduras, avisos e a transição são desenhadas aqui, em função do tempo.
// Precisa de letras.js e das fontes "Rotulo" e "Arroba". O personagem é opcional: LIVE.carregar(nome, dados).
const LIVE = (() => {
  const COR = { laranja: '#fd5904', claro: '#ff8a47', papel: '#f1f1f1', preto: '#0f0100', branco: '#ffffff', brasa: '#8b2c00' };
  const TAU = Math.PI * 2, L = 1920, A = 1080;
  const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), faixa01 = (t, a, b) => lim((t - a) / (b - a));
  const entra = x => 1 - (1 - x) ** 3, sai = x => x ** 3, volta = x => { const s = 1.9; x -= 1; return x * x * ((s + 1) * x + s) + 1; };
  const sorteio = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const textos = {
    arroba: '@SEUCANAL',
    comecando: ['STREAM', 'COMEÇA', 'EM BREVE'], voltamos: ['STREAM', 'VOLTAMOS', 'EM BREVE'], fim: ['STREAM', 'VALEU', 'ATÉ A PRÓXIMA'], offline: ['CANAL', 'OFFLINE', 'JÁ JÁ TEM MAIS'],
    seguidor: ['NOVO', 'SEGUIU'], inscrito: ['NOVA INSCRIÇÃO', 'VALEU'], doacao: ['DOAÇÃO', 'BRABO'], raid: ['CHEGOU A', 'RAID']
  };

  // ---- papel com fibras: três versões que se alternam e dão a vibração de desenho filmado
  const graos = {};
  function papel(c, x, y, w, h, cor, t, semente = 3) {
    c.fillStyle = cor; c.fillRect(x, y, w, h);
    const claro = cor === COR.papel || cor === COR.branco, k = Math.floor(t * 6 + 1e-6) % 3, id = claro + '_' + k + '_' + semente;
    if (!graos[id]) {
      const g = graos[id] = document.createElement('canvas'); g.width = L; g.height = A; const x = g.getContext('2d'), r = sorteio(semente * 97 + k * 13 + 7);
      for (let i = 0; i < 4600; i++) { x.fillStyle = claro ? `rgba(70,58,52,${r() * .42})` : `rgba(${r() < .5 ? '110,26,0' : '255,196,150'},${r() * .36})`; x.beginPath(); x.ellipse(r() * L, r() * A, r() * 1.7 + .3, r() * 1.2 + .3, r() * 3, 0, 7); x.fill(); }
    }
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.drawImage(graos[id], 0, 0); c.restore();
  }
  // Etiqueta preta. abre (0 a 1) revela da esquerda para a direita; cursor pisca no fim do texto.
  function medir(c, txt, h) { c.font = `${h * .5}px Rotulo`; c.letterSpacing = h * .085 + 'px'; return c.measureText(txt).width + h * .9; }
  function etiqueta(c, txt, x, y, h, { abre = 1, cor = COR.preto, letra = COR.branco, cursor = null } = {}) {
    const w = medir(c, txt, h) + (cursor === null ? 0 : h * .34), v = w * abre; if (v < 1) return w;
    c.save(); c.beginPath(); c.rect(x, y, v, h); c.clip(); c.fillStyle = cor; c.fillRect(x, y, w, h);
    c.fillStyle = letra; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(txt, x + h * .49, y + h * .535);
    if (cursor) { c.fillStyle = COR.laranja; c.fillRect(x + w - h * .5, y + h * .3, h * .16, h * .4); }
    c.restore(); return w;
  }
  function arroba(c, x, y, h, cor = COR.laranja, alinha = 'left') { c.font = `${h}px Arroba`; c.letterSpacing = '0px'; c.fillStyle = cor; c.textBaseline = 'alphabetic'; c.textAlign = alinha; c.fillText(textos.arroba.toUpperCase(), x, y); }
  function titulo(c, txt, x, y, larg, H, opc = {}) { const e = Math.min(opc.max || 99, larg / Letras.largura(txt, 1)); Letras.desenhar(c, txt, x, y, e, H, opc.subir); return Letras.largura(txt, e); }

  // ---- personagem: o desenho é dobrado de leve em volta de juntas (cabeça, mãos, peito)
  const bonecos = {};
  const VS = `#version 300 es
in vec2 a;out vec2 v;void main(){v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0,1);}`;
  const FS = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D ab,fe;uniform vec2 tam,folga;uniform float pisca;uniform vec4 J[8];uniform vec4 M[8];uniform vec2 P[8];
void main(){vec2 p=v*(tam+2.*folga)-folga,q=p;for(int i=0;i<8;i++){if(J[i].z<=0.)continue;float w=1.-smoothstep(J[i].z,J[i].w,length(p-J[i].xy));if(w<=0.)continue;vec2 d=p-P[i];float s=sin(M[i].x),k=cos(M[i].x);vec2 r=vec2(k*d.x-s*d.y,s*d.x+k*d.y)*(1.+M[i].w);q-=w*(r-d+M[i].yz);}
vec2 u=q/tam;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.){o=vec4(0);return;}vec4 x=texture(ab,u),y=texture(fe,u);o=mix(x,y,pisca);}`;
  async function carregar(nome, { aberto, fechado, juntas }) {
    const ims = await Promise.all([aberto, fechado || aberto].map(async s => { const i = new Image(); i.src = s; await i.decode(); return i; }));
    const cv = document.createElement('canvas'), w = ims[0].width, h = ims[0].height, folga = 30, esc = .8;
    cv.width = (w + folga * 2) * esc; cv.height = (h + folga * 2) * esc;
    const g = cv.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }), pr = g.createProgram();
    for (const [tp, src] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const s = g.createShader(tp); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(s)); g.attachShader(pr, s); }
    g.linkProgram(pr); g.useProgram(pr); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const a = g.getAttribLocation(pr, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
    const u = n => g.getUniformLocation(pr, n);
    ims.forEach((im, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); for (const e of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, e, g.CLAMP_TO_EDGE); });
    g.uniform1i(u('ab'), 0); g.uniform1i(u('fe'), 1); g.uniform2f(u('tam'), w, h); g.uniform2f(u('folga'), folga, folga); g.viewport(0, 0, cv.width, cv.height);
    bonecos[nome] = { cv, g, w, h, folga, juntas, uJ: u('J'), uM: u('M'), uP: u('P'), uB: u('pisca') };
  }
  // ciclo = duração do laço em segundos; todo movimento fecha dentro dele.
  const PISCA = [1.15, 3.9, 4.12, 6.6];
  function boneco(c, nome, x, y, alt, t, ciclo, { espelha = false, animo = 1 } = {}) {
    const b = bonecos[nome]; if (!b) return;
    const J = new Float32Array(32), M = new Float32Array(32), P = new Float32Array(16);
    b.juntas.forEach((j, i) => {
      const f = TAU * (t / ciclo * j.voltas + (j.fase || 0)), s = Math.sin(f), n = j.bate ? Math.max(0, Math.sin(f)) ** 2 : s;
      J.set([j.c[0], j.c[1], j.r[0], j.r[1]], i * 4); P.set(j.eixo || j.c, i * 2);
      M.set([(j.gira || 0) * n * animo, (j.dx || 0) * n * animo, (j.dy || 0) * n * animo, (j.cresce || 0) * n * animo], i * 4);
    });
    const g = b.g, k = PISCA.some(p => t % 8 >= p && t % 8 < p + .13) ? 1 : 0;
    g.uniform4fv(b.uJ, J); g.uniform4fv(b.uM, M); g.uniform2fv(b.uP, P); g.uniform1f(b.uB, k); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3);
    const e = alt / b.h, w = (b.w + b.folga * 2) * e, h = (b.h + b.folga * 2) * e;
    c.save(); c.imageSmoothingQuality = 'high'; if (espelha) { c.translate(x * 2 + b.w * e, 0); c.scale(-1, 1); } c.drawImage(b.cv, x - b.folga * e, y - b.folga * e, w, h); c.restore();
  }

  // ---- telas cheias (laço de 8 s, sem emenda)
  // Uma vez por volta, as letras sobem uma a uma e entram de novo por baixo.
  const rola = t => i => { const p = faixa01(t, 4.7 + i * .075, 5.75 + i * .075); return p <= 0 || p >= 1 ? 0 : p < .42 ? -1.25 * sai(p / .42) : 1.25 * (1 - volta((p - .42) / .58)); };
  function tela(c, chave, t, { x = 102, larg = 918, sub = .37, fx = 1560, baixa = false, corpo }) {
    const [a, b, d] = textos[chave];
    papel(c, 0, 0, L, A, COR.papel, t); papel(c, 0, 155, fx, 771, COR.laranja, t, 5);
    c.save(); c.beginPath(); c.rect(0, 155, fx, 771); c.clip();
    for (const [ini, w, al] of [[4.35, 150, .32], [4.6, 60, .5], [4.75, 260, .16]]) { const p = faixa01(t, ini, ini + 1.5); if (p > 0 && p < 1) { const X = -500 + (fx + 1000) * p; c.fillStyle = `rgba(255,160,100,${al})`; c.beginPath(); c.moveTo(X, 155); c.lineTo(X + w, 155); c.lineTo(X + w - 210, 926); c.lineTo(X - 210, 926); c.fill(); } }
    c.fillStyle = COR.branco; const lt = titulo(c, b, x, 191, larg, 655, { max: 62, subir: rola(t) }); c.restore();
    etiqueta(c, a, x + 6, 68, 76, { cursor: t % 1 < .5 });
    corpo && corpo();
    const w = medir(c, d, 76), q = faixa01(t, 5.25, 5.95), pulo = q > 0 && q < 1 ? Math.sin(q * Math.PI) * -26 : 0;
    etiqueta(c, d, baixa ? x + Math.max(0, lt - w - 6) : x + Math.max(0, Math.min(lt * sub, lt - w * .82)), (baixa ? 880 : 800) + pulo, 76);
    arroba(c, x + 4, 1005, 46);
  }

  // ---- molduras de câmera (furo transparente)
  const furo = (c, x, y, w, h) => c.clearRect(x, y, w, h);
  function camera(c, x, y, w, h, t, nome, { b = 12, fita = true, placa = true } = {}) {
    const m = Math.sin(t / 8 * TAU) * 3;
    if (placa) papel(c, x - b - 16 + m, y + 26 - m, w * .62, h + b + 8, COR.laranja, t, 5);
    papel(c, x - b, y - b, w + b * 2, h + b * 2, COR.papel, t);
    c.fillStyle = COR.preto; c.fillRect(x - 4, y - 4, w + 8, h + 8); furo(c, x, y, w, h);
    if (nome) { const hh = Math.max(40, h * .13), W = medir(c, nome, hh); etiqueta(c, nome, x + w - W + b + 10, y + h - hh * .42, hh); }
    if (fita) { const r = 9 + 3 * Math.abs(Math.sin(t * Math.PI)); c.fillStyle = COR.laranja; c.fillRect(x + w - 34 - r / 2, y + 22 - r / 2, r, r); }
  }
  function campo(c, rotulo, x, y, w, t) { papel(c, x, y + 20, w, 58, COR.papel, t); c.fillStyle = COR.laranja; c.fillRect(x, y + 20, 10, 58); etiqueta(c, rotulo, x + 22, y, 30); }

  const cenas = {
    comecando: { dur: 8, desenhar: (c, t) => tela(c, 'comecando', t, { larg: 780, fx: L, baixa: true, corpo: () => boneco(c, 'jogando', 872, -4, 1120, t, 8) }) },
    voltamos: { dur: 8, desenhar: (c, t) => tela(c, 'voltamos', t, { corpo: () => boneco(c, 'teclado', 1022, 22, 1330, t, 8) }) },
    fim: { dur: 8, desenhar: (c, t) => tela(c, 'fim', t, { larg: 790, fx: L, baixa: true, corpo: () => boneco(c, 'teclado', 900, -20, 1660, t, 8, { animo: 1.3 }) }) },
    offline: { dur: 8, desenhar: (c, t) => tela(c, 'offline', t, { larg: 780, baixa: true, corpo: () => boneco(c, 'jogando', 890, 60, 1080, t, 8, { animo: .6 }) }) },
    jogo: { dur: 8, alfa: true, desenhar(c, t) {
      camera(c, 60, 746, 480, 270, t, textos.arroba);
      campo(c, 'ÚLTIMO SEGUIDOR', 610, 966, 380, t); campo(c, 'ÚLTIMO INSCRITO', 1020, 966, 380, t); campo(c, 'META', 1430, 966, 430, t);
    } },
    conversa: { dur: 8, alfa: true, desenhar(c, t) {
      papel(c, 0, 0, L, A, COR.papel, t); papel(c, 0, 190, L, 700, COR.laranja, t, 5);
      camera(c, 90, 150, 1180, 664, t, textos.arroba, { b: 14, placa: false });
      papel(c, 1360, 150, 470, 760, COR.papel, t); c.fillStyle = COR.preto; c.fillRect(1356, 146, 478, 768); furo(c, 1368, 210, 454, 692);
      etiqueta(c, 'CHAT', 1356, 134, 64, { cursor: t % 1 < .5 }); etiqueta(c, 'SÓ CONVERSA', 90, 60, 60);
      arroba(c, 94, 1010, 42);
    } },
    convidado: { dur: 8, alfa: true, desenhar(c, t) {
      papel(c, 0, 0, L, A, COR.papel, t); papel(c, 0, 250, L, 560, COR.laranja, t, 5);
      camera(c, 90, 300, 840, 473, t, textos.arroba, { b: 14, placa: false }); camera(c, 1000, 300, 840, 473, t + 4, 'CONVIDADO', { b: 14, placa: false });
      etiqueta(c, 'PAPO RETO', 90, 120, 76, { cursor: t % 1 < .5 }); arroba(c, 94, 980, 46);
    } }
  };

  // ---- avisos: 1100 x 420, 6 s, só letras. A faixa branca fica livre para o nome que a plataforma escreve.
  for (const k of ['seguidor', 'inscrito', 'doacao', 'raid']) cenas[k] = { dur: 6, alfa: true, larg: 1100, alt: 420, desenhar(c, t) {
    const [r, p] = textos[k], X = 60, W = 980, Y = 72, H = 276, K = 1.45, ini = W * sai(faixa01(t, 5.25, 5.9)), fim = W * entra(faixa01(t, 0, .45));
    if (fim > ini) {
      c.save(); c.beginPath(); c.rect(X + ini, 0, fim - ini, 420); c.clip();
      papel(c, X, Y, W, H, COR.laranja, t, 5); papel(c, X, Y + H, W, 66, COR.papel, t); c.fillStyle = COR.preto; c.fillRect(X, Y + H, 14, 66);
      c.beginPath(); c.rect(X, Y, W, H); c.clip();
      for (const [i0, w, al] of [[.35, 130, .3], [.5, 50, .5], [2.9, 130, .3], [3.05, 50, .5]]) { const q = faixa01(t, i0, i0 + 1.1); if (q > 0 && q < 1) { const x = X - 200 + (W + 400) * q; c.fillStyle = `rgba(255,160,100,${al})`; c.beginPath(); c.moveTo(x, Y); c.lineTo(x + w, Y); c.lineTo(x + w - 64, Y + H); c.lineTo(x - 64, Y + H); c.fill(); } }
      // as letras entram por baixo, dão uma volta no meio e saem por cima
      c.fillStyle = COR.branco; const larg = W - 68, e = Math.min(35, larg / Letras.largura(p, 1, K)), lt = Letras.largura(p, e, K);
      Letras.desenhar(c, p, X + (W - lt) / 2, Y + 30, e, H - 56, i => {
        const a = faixa01(t, .28 + i * .07, .85 + i * .07), m = faixa01(t, 3 + i * .07, 3.95 + i * .07), z = faixa01(t, 4.8 + i * .05, 5.2 + i * .05);
        if (a < 1) return 1.4 * (1 - volta(a)); if (z > 0) return -1.4 * sai(z); if (m > 0 && m < 1) return m < .42 ? -1.4 * sai(m / .42) : 1.4 * (1 - volta((m - .42) / .58)); return 0;
      }, K);
      c.restore();
    }
    const q = faixa01(t, 3.5, 4.1); etiqueta(c, r, X + 34, 26 - (q > 0 && q < 1 ? Math.sin(q * Math.PI) * 14 : 0), 60, { abre: lim(entra(faixa01(t, .5, .85)) - faixa01(t, 5.05, 5.3)) });
  } };

  // ---- transição: 1,4 s. A tela fica toda coberta de 0,60 s a 0,80 s; o corte vai em 0,70 s.
  cenas.transicao = { dur: 1.4, alfa: true, desenhar(c, t) {
    const inc = 260, barra = (ini, fimT, cor, s) => { const e = entra(faixa01(t, ini, ini + .42)), q = sai(faixa01(t, fimT, fimT + .42)), x0 = -inc - 20 + (L + inc * 2 + 40) * q, x1 = -inc - 20 + (L + inc * 2 + 40) * e; if (x1 - x0 < 1) return;
      c.save(); c.beginPath(); c.moveTo(x0 + inc, 0); c.lineTo(x1 + inc, 0); c.lineTo(x1, A); c.lineTo(x0, A); c.clip(); papel(c, 0, 0, L, A, cor, t, s); c.restore(); };
    barra(0, .97, COR.preto, 9); barra(.07, .9, COR.papel, 3); barra(.16, .82, COR.laranja, 5);
    const v = faixa01(t, .3, .62), w = faixa01(t, .78, 1.02);
    if (v > 0 && w < 1) { c.save(); c.beginPath(); c.rect(0, 250, L, 580); c.clip(); c.fillStyle = COR.branco; const txt = 'BORA', e = 52, lw = Letras.largura(txt, e); c.globalAlpha = 1; Letras.desenhar(c, txt, (L - lw) / 2, 290, e, 500, i => w > 0 ? -1.4 * sai(lim(w * 1.25 - i * .06)) : 1.4 * (1 - volta(lim(v * 1.3 - i * .1)))); c.restore(); }
  } };

  function desenhar(c, nome, t) { const s = cenas[nome]; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, s.larg || L, s.alt || A); s.desenhar(c, ((t % s.dur) + s.dur) % s.dur); }
  return { COR, textos, cenas, carregar, desenhar, papel, etiqueta, medir, arroba, titulo, boneco, bonecos };
})();
