// Pacote de live em ciano e preto, com duas linguagens: A (pôster impresso) e B (quarto à noite).
// Tudo é função do tempo, para o laço fechar sem emenda. Precisa de jogo.js e das fontes Anton, ArqLar, ArqTxt e Cinzel (pasta fontes, licença OFL).
const LIVE = (() => {
  const L = 1920, A = 1080, TAU = Math.PI * 2, DUR = 8;
  const COR = { preto: '#0a0d11', ciano: '#14cdf0', branco: '#f2f5f6', luz: '#35d6fb' };
  const textos = { canal: 'seucanal', comeca: ['COMEÇA', 'EM BREVE'], voltamos: ['VOLTAMOS', 'EM BREVE'], valeu: ['VALEU', 'ATÉ A PRÓXIMA'], offline: ['OFFLINE', 'JÁ JÁ TEM MAIS'] };
  const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), fx = (t, a, b) => lim((t - a) / (b - a)), mod = (t, d) => ((t % d) + d) % d;
  const sai = x => 1 - (1 - x) ** 3, entra = x => x ** 3, suave = x => x * x * (3 - 2 * x);
  const mola = (x, f = 2.2, q = 5) => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-q * x) * Math.cos(f * TAU * x) * (1 - x);
  const acaso = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // ---- grão de papel: quatro quadros que se alternam
  let graos;
  function grao(c, t, k) {
    if (!graos) graos = [3, 11, 29, 47].map(s => { const g = tela(960, 540), x = g.getContext('2d'), d = x.createImageData(960, 540), r = acaso(s * 7919); for (let i = 0; i < d.data.length; i += 4) { const v = r(); d.data[i] = d.data[i + 1] = d.data[i + 2] = v > .5 ? 255 : 0; d.data[i + 3] = Math.abs(v - .5) * 40; } x.putImageData(d, 0, 0); return g; });
    c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = k; c.drawImage(graos[Math.floor(t * 8 + 1e-6) % 4], 0, 0, L, A); c.restore();
  }

  // ---- personagem: o desenho dobra de leve em volta de juntas. Quatro texturas: olhos abertos ou fechados, luz fraca ou forte.
  const visor = () => api.tela || JOGO;
  const bonecos = {};
  const VS = `#version 300 es
in vec2 a;out vec2 v;void main(){v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0,1);}`;
  const FS = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D t0,t1,t2,t3;uniform vec2 tam,folga;uniform float pisca;uniform vec3 luz;uniform vec4 J[8];uniform vec4 M[8];uniform vec2 P[8];
void main(){vec2 p=v*(tam+2.*folga)-folga,q=p;for(int i=0;i<8;i++){if(J[i].z<=0.)continue;float w=1.-smoothstep(J[i].z,J[i].w,length(p-J[i].xy));if(w<=0.)continue;vec2 d=p-P[i];float s=sin(M[i].x),k=cos(M[i].x);vec2 r=vec2(k*d.x-s*d.y,s*d.x+k*d.y)*(1.+M[i].w);q-=w*(r-d+M[i].yz);}
vec2 u=q/tam;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.){o=vec4(0);return;}vec4 a=mix(texture(t0,u),texture(t1,u),pisca),b=mix(texture(t2,u),texture(t3,u),pisca);o=vec4(clamp(a.rgb+(b.rgb-a.rgb)*luz,0.,a.a),a.a);}`;
  async function carregar(nome, { imagens, juntas, monitor }) {
    const lista = imagens.length === 2 ? [...imagens, ...imagens] : imagens, ims = await Promise.all(lista.map(async s => { const i = new Image(); i.src = s; await i.decode(); return i; }));
    const w = ims[0].width, h = ims[0].height, folga = 24, cv = tela(w + folga * 2, h + folga * 2), g = cv.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }), pr = g.createProgram();
    for (const [tp, src] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const s = g.createShader(tp); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(s)); g.attachShader(pr, s); }
    g.linkProgram(pr); g.useProgram(pr); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const a = g.getAttribLocation(pr, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0); const u = n => g.getUniformLocation(pr, n);
    ims.forEach((im, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); g.uniform1i(u('t' + i), i); });
    g.uniform2f(u('tam'), w, h); g.uniform2f(u('folga'), folga, folga); g.viewport(0, 0, cv.width, cv.height);
    bonecos[nome] = { cv, g, w, h, folga, juntas, monitor, uJ: u('J'), uM: u('M'), uP: u('P'), uB: u('pisca'), uL: u('luz') };
  }
  const PISCA = [1.15, 3.9, 4.12, 6.6];
  // x,y = canto de cima à esquerda; alt = altura do desenho inteiro
  function boneco(c, nome, x, y, alt, t, { luz = [0, 0, 0], animo = 1, tinta = false } = {}) {
    const b = bonecos[nome]; if (!b) return; const J = new Float32Array(32), M = new Float32Array(32), P = new Float32Array(16);
    b.juntas.forEach((j, i) => { const f = TAU * (t / DUR * j.voltas + (j.fase || 0)), s = Math.sin(f), n = (j.bate ? Math.max(0, s) ** 2 : s) * animo; J.set([j.c[0], j.c[1], j.r[0], j.r[1]], i * 4); P.set(j.eixo || j.c, i * 2); M.set([(j.gira || 0) * n, (j.dx || 0) * n, (j.dy || 0) * n, (j.cresce || 0) * n], i * 4); });
    const g = b.g; g.uniform4fv(b.uJ, J); g.uniform4fv(b.uM, M); g.uniform2fv(b.uP, P); g.uniform3fv(b.uL, luz); g.uniform1f(b.uB, PISCA.some(p => t >= p && t < p + .13) ? 1 : 0); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3);
    const e = alt / b.h; c.save(); c.imageSmoothingQuality = 'high'; c.drawImage(b.cv, x - b.folga * e, y - b.folga * e, b.cv.width * e, b.cv.height * e);
    if (b.monitor) { const { tela: q, livre } = b.monitor, [o, d] = [q[2], q[3]], bx = q[1], m = .014; c.translate(x, y); c.scale(e, e); c.beginPath(); livre.forEach(p => c.lineTo(...p)); c.clip(); c.transform((d[0] - o[0]) / visor().W, (d[1] - o[1]) / visor().W, (bx[0] - o[0]) / visor().H, (bx[1] - o[1]) / visor().H, o[0], o[1]); c.drawImage(visor().desenhar(t, tinta), visor().W * m, visor().H * m, visor().W * (1 - 2 * m), visor().H * (1 - 2 * m)); }
    c.restore();
  }

  // ---- letras. Medidas na mesma caixa dos layouts aprovados; cada letra se mexe sozinha.
  const medidas = {};
  // larg = largura final da palavra; ay = quanto estica na altura. Na Anton a cedilha é desenhada à parte, curta.
  function medir(c, txt, f, larg, ay = 1) {
    const id = [txt, f, larg, ay].join('|'); if (medidas[id]) return medidas[id]; const liso = f === 'Anton' ? txt.replace(/Ç/g, 'C') : txt; c.save(); c.font = `200px ${f}`; c.letterSpacing = '0px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const m = c.measureText(liso), k = larg / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight), h = c.measureText('H').actualBoundingBoxAscent * k * ay, l = [...liso].map((ch, i) => { const w = c.measureText(ch).width; return { ch, w: w * k, x: (m.actualBoundingBoxLeft + c.measureText(liso.slice(0, i + 1)).width - w) * k, ced: ch !== txt[i] }; }); c.restore();
    return medidas[id] = { f, k, ay, h, l };
  }
  function letra(c, m, i, x, base, cor, ex = 1, ey = 1) {
    const l = m.l[i]; if (l.ch === ' ' || ey < .01) return; c.save(); c.fillStyle = cor; c.font = `200px ${m.f}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.translate(x + l.x + l.w / 2, base); c.scale(ex, ey); c.save(); c.scale(m.k, m.k * m.ay); c.fillText(l.ch, -l.w / m.k / 2, 0); c.restore();
    if (l.ced) { const u = m.h * .14 / m.ay ** .4; c.beginPath(); for (const [a, b] of [[-.35, -2 / u], [.62, -2 / u], [.62, .62], [.2, 1.12], [-.75, 1.12], [-.75, .68], [-.05, .68], [-.05, .42], [-.35, .42]]) c.lineTo(a * u, b * u); c.fill(); } c.restore();
  }
  const palavra = (c, m, x, base, cor) => m.l.forEach((_, i) => letra(c, m, i, x, base, cor));
  function canal(c, f, x, base, tam, cor, maius) { c.save(); c.font = `${tam}px ${f}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = cor; const s = 'kick.com/' + textos.canal; c.fillText(maius ? s.toUpperCase() : s, x, base); c.restore(); }
  // toque: a letra pula e volta. Corre pela palavra na primeira metade do laço e de novo no fim.
  const toque = x => x < 0 || x > .8 ? 0 : x < .13 ? sai(x / .13) : (1 - suave(fx(x, .13, .5))) - .22 * Math.sin(fx(x, .5, .8) * Math.PI);
  const onda = (t, i, n) => [[.35, 1.5], [6.55, .8]].reduce((s, [ini, d]) => { const v = toque(mod(t - ini - i * d / n, DUR)); return Math.abs(v) > Math.abs(s) ? v : s; }, 0);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), misto = (a, b, k) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * lim(k))).join()})`; };

  // ---- luz do notebook: acompanha o que está na tela. LIVE.tela troca a partida por outra coisa com as mesmas funções.
  const clima = t => .50 + .13 * Math.sin(t / DUR * TAU * 3) + .08 * Math.sin(t / DUR * TAU * 8 + 1), brilho = t => lim(clima(t) + visor().clarao(t) * .75, .2, 1.2);

  const SAI = 3.75, ENTRA = 4.35, passo = .10, IMPACTO = i => ENTRA + i * passo + .20; // no meio do laço as letras saem e voltam batendo
  function tremor(n, t) { let x = 0, y = 0; for (let i = 0; i < n; i++) { const d = t - IMPACTO(i); if (d > 0 && d < .5) { const e = Math.exp(-d * 13) * 9; y += e * Math.cos(d * 60); x += e * .5 * Math.sin(d * 47 + i); } } return [x, y]; }

  // ---- A: pôster impresso
  function poster(c, t, chave, { larg = 930, ay = 1.62, figura }) {
    const [a, b] = textos[chave], m = medir(c, a, 'Anton', larg, ay), n = m.l.length, X = 80, Y = 80, base = Y + m.h, [sx, sy] = tremor(n, t);
    c.fillStyle = COR.preto; c.fillRect(0, 0, L, A);
    const YT = base + 76, HT = 132, F = 800, bate = IMPACTO(n - 1), abre = t < SAI + .1 ? 1 : t < SAI + .4 ? 1 - entra(fx(t, SAI + .1, SAI + .4)) : mola(fx(t, bate, bate + .7), 1.6, 6);
    c.save(); c.translate(sx * .5, sy * .5);
    if (abre > .01) { c.fillStyle = COR.ciano; c.fillRect(X, YT, F * abre, HT); c.save(); c.beginPath(); c.rect(X, YT, F * abre, HT); c.clip(); const mb = medir(c, b, 'ArqLar', 736, .92); mb.l.forEach((_, i) => { const v = toque(mod(t - 1.7 - i * .09, DUR)); letra(c, mb, i, X + 32, YT + 30 + mb.h - 14 * v, COR.preto); }); c.restore(); }
    figura(c, t); c.restore();
    c.save(); c.translate(sx, sy);
    for (let i = 0; i < n; i++) { const s = entra(fx(t, SAI + i * .05, SAI + .32 + i * .05)), q = fx(t, ENTRA + i * passo, ENTRA + i * passo + .20), d = t - IMPACTO(i), v = onda(t, i, n); let y = base - Math.max(0, v) * 16, ex = 1, ey = 1 + .085 * v;
      if (s >= 1 && q <= 0) continue; if (s > 0 && q <= 0) ey = 1 - s; else if (q > 0 && q < 1) { y = base - (1 - entra(q)) * 640; ey = 1.14; ex = .94; } else if (d > 0 && d < .7) { const z = Math.exp(-d * 9) * Math.cos(d * 24); ey = 1 - .28 * z; ex = 1 + .07 * z; }
      const quente = d > -.2 && d < .30 ? 1 : lim(v * 1.2); if (quente > .02) { c.globalAlpha = .4; letra(c, m, i, X - 10 * quente, y + 10 * quente, COR.ciano, ex, ey); c.globalAlpha = 1; }
      letra(c, m, i, X, y, misto(COR.branco, COR.ciano, d > -.2 && d < .30 ? 1 - fx(d, .1, .30) : v * 1.2), ex, ey); }
    c.restore(); canal(c, 'ArqLar', X, 996, 41, COR.branco, true); grao(c, t, .55);
  }

  // ---- B: quarto à noite. As letras apagam, piscam e acendem uma por uma.
  const borrado = tela(L / 4, A / 4), bx = borrado.getContext('2d');
  function acesa(t, i) { const a = SAI + i * .07, b = ENTRA + i * .14; if (t < a) return 1; if (t < a + .12) return Math.floor((t - a) * 34) % 2 ? .2 : .8; if (t < b) return 0; const d = t - b; return d < .05 ? 1 : d < .10 ? .1 : d < .15 ? .85 : d < .21 ? .2 : 1 + .8 * Math.exp(-(d - .21) * 5); }
  let po;
  function noite(c, t, chave, { larg = 800, figura, foco = [1230, 700] }) {
    const [a, b] = textos[chave], X = 90, I = brilho(t), m = medir(c, a, 'ArqLar', larg), m2 = medir(c, b, 'ArqLar', larg), n = m.l.length, base = 110 + m.h, base2 = base + 50 + m2.h, yb = base2 + 62;
    c.fillStyle = '#050910'; c.fillRect(0, 0, L, A); { const k = .62 + .42 * I, g = c.createRadialGradient(foco[0], foco[1], 30, foco[0], foco[1] - 100, 1150); g.addColorStop(0, `rgba(70,220,255,${lim(.95 * k)})`); g.addColorStop(.16, `rgba(24,165,215,${lim(.70 * k)})`); g.addColorStop(.45, `rgba(12,84,124,${.50 * k})`); g.addColorStop(1, 'rgba(5,9,16,0)'); c.fillStyle = g; c.fillRect(0, 0, L, A); }
    if (!po) { const r = acaso(77); po = Array.from({ length: 46 }, () => [r() * 1500 + 300, r() * 900, r() * 2 + .8, r(), 1 + Math.floor(r() * 2), r() * 60 + 20]); }
    for (const [x, y, r, p, v, amp] of po) { const q = mod(t / DUR * v + p, 1), yy = mod(y - q * 260, 1000), k = Math.sin(q * Math.PI) ** 2 * lim(1 - Math.hypot(x - foco[0], yy - foco[1]) / 850) * (.35 + .5 * I); if (k > .01) { c.fillStyle = `rgba(170,240,255,${k})`; c.beginPath(); c.arc(x + Math.sin(q * TAU + p * 9) * amp, yy, r, 0, 7); c.fill(); } }
    figura(c, t);
    const est = m.l.map((_, i) => { const v = onda(t, i, n); return { v, luz: acesa(t, i), y: base - 12 * v, ey: 1 + .10 * v }; }), k2 = t < SAI ? 1 : t < ENTRA + .9 ? .25 : .25 + .75 * sai(fx(t, ENTRA + .9, ENTRA + 1.3)), v2 = m2.l.map((_, i) => toque(mod(t - 1.7 - i * .09, DUR)));
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.clearRect(0, 0, borrado.width, borrado.height); bx.setTransform(.25, 0, 0, .25, 0, 0);
    est.forEach((s, i) => { if (s.luz > .02) { bx.globalAlpha = lim(s.luz > 1 ? .3 + (s.luz - 1) * .9 : s.luz * .3 + lim(s.v) * .6); letra(bx, m, i, X, s.y, '#2fd3fb', 1, s.ey); } }); v2.forEach((v, i) => { bx.globalAlpha = k2 * (.2 + .6 * lim(v)); letra(bx, m2, i, X, base2 - 9 * v, '#2fd3fb'); }); bx.globalAlpha = 1;
    c.save(); c.globalCompositeOperation = 'lighter'; c.imageSmoothingQuality = 'high'; for (const [r, k] of [[7, .8], [22, .8], [54, .8]]) { c.filter = `blur(${r}px)`; c.globalAlpha = k; c.drawImage(borrado, 0, 0, L, A); } c.filter = 'none'; c.restore();
    est.forEach((s, i) => { if (s.luz < .98) letra(c, m, i, X, s.y, '#12384a', 1, s.ey); if (s.luz > .02) { c.globalAlpha = lim(s.luz); letra(c, m, i, X, s.y, misto('#ffffff', '#8cecff', s.v), 1, s.ey); c.globalAlpha = 1; } });
    c.globalAlpha = k2; v2.forEach((v, i) => letra(c, m2, i, X, base2 - 9 * v, misto(COR.luz, '#ffffff', v))); c.globalAlpha = 1;
    const cheio = t < SAI ? .30 + .70 * suave(fx(t, 0, SAI)) : t < ENTRA ? 1 : t < ENTRA + .5 ? 1 - entra(fx(t, ENTRA, ENTRA + .5)) : .30 * suave(fx(t, ENTRA + .5, DUR)); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(X, yb, larg, 8); c.fillStyle = COR.luz; c.fillRect(X, yb, larg * cheio, 8);
    canal(c, 'ArqTxt', X, 1004, 50, '#dff6ff'); grao(c, t, .5);
  }

  // ---- o desenho encosta na direita com uma sobra que esconde o corte do original
  const lugar = (nome, h, dy) => { const b = bonecos[nome]; return [L + h * .032 - h * b.w / b.h, A - h + dy, h / b.h]; };
  function mesaA(c, t) { if (!bonecos.tinta) return; const h = 985, [x, y] = lugar('tinta', h, 6), k = Math.round(brilho(Math.floor(t * 15 + 1e-6) / 15) * 5) / 5; boneco(c, 'tinta', x, y, h, t, { luz: Array(3).fill(lim((k - .38) * 1.7)), tinta: true }); }
  function mesaB(c, t) {
    if (!bonecos.noite) return; const h = 1090, [x, y, e] = lugar('noite', h, 16), I = brilho(t), q = bonecos.noite.monitor.tela.map(p => [x + p[0] * e, y + p[1] * e]), f = visor().clarao(t), [vr, vg, vb] = visor().tom(t), k = lim((I - .28) * 1.5, .05, 1.25);
    // facho: sai da tela e abre até o rosto
    c.save(); c.globalCompositeOperation = 'lighter'; c.filter = 'blur(60px)'; const g = c.createLinearGradient(q[3][0] - 60, 0, q[3][0] + 430, 0); g.addColorStop(0, `rgba(150,240,255,${.50 * k})`); g.addColorStop(.5, `rgba(60,200,245,${.20 * k})`); g.addColorStop(1, 'rgba(40,180,235,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(...q[3]); c.lineTo(q[3][0] + 470, q[3][1] - 110); c.lineTo(q[3][0] + 470, q[0][1] + 40); c.lineTo(...q[0]); c.fill(); c.restore();
    boneco(c, 'noite', x, y, h, t, { luz: [k * vr, k * vg, k * vb] });
    c.save(); c.globalCompositeOperation = 'lighter'; c.filter = 'blur(34px)'; c.globalAlpha = lim(.16 + .30 * f); c.fillStyle = '#5fdcff'; c.beginPath(); q.forEach(p => c.lineTo(...p)); c.fill(); c.restore();
  }
  const cenas = {
    a_comeca: { dur: DUR, desenhar: (c, t) => poster(c, t, 'comeca', { figura: mesaA }) },
    b_comeca: { dur: DUR, desenhar: (c, t) => noite(c, t, 'comeca', { figura: mesaB }) }
  };
  function desenhar(c, nome, t) { const s = cenas[nome]; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, s.larg || L, s.alt || A); s.desenhar(c, mod(t, s.dur)); }
  const api = { COR, textos, cenas, carregar, desenhar, bonecos, brilho, tela: null };
  return api;
})();
