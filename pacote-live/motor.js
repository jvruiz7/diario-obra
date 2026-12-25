// Pacote de live em ciano e preto, com duas linguagens: A (pôster impresso) e B (quarto à noite).
// Tudo é função do tempo, para o laço fechar sem emenda. Precisa de jogo.js e das fontes Anton, ArqLar e ArqTxt (pasta fontes, licença OFL).
const LIVE = (() => {
  const L = 1920, A = 1080, TAU = Math.PI * 2, DUR = 8;
  const COR = { preto: '#0a0d11', ciano: '#14cdf0', branco: '#f2f5f6', luz: '#35d6fb' };
  const textos = { canal: 'seucanal', comeca: ['COMEÇA', 'EM BREVE'], voltamos: ['VOLTAMOS', 'EM BREVE'], valeu: ['VALEU', 'ATÉ A PRÓXIMA'], offline: ['OFFLINE', 'JÁ JÁ TEM MAIS'], banner: ['', 'AO VIVO NA KICK'], conversa: 'BATE-PAPO', chat: 'CHAT', convite: 'SEGUE O CANAL',
    seguidor: ['NOVO SEGUIDOR', 'SEGUIU!'], inscrito: ['NOVA INSCRIÇÃO', 'TÁ DENTRO!'], doacao: ['DOAÇÃO', 'BRABO!'], raid: ['CHEGOU A', 'RAID!'], paineis: ['SOBRE MIM', 'REGRAS', 'MEU SETUP', 'HORÁRIOS', 'REDES', 'APOIE'] };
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
  function boneco(c, nome, x, y, alt, t, { luz = [0, 0, 0], animo = 1, tinta = false, dorme = false } = {}) {
    const b = bonecos[nome]; if (!b) return; const J = new Float32Array(32), M = new Float32Array(32), P = new Float32Array(16);
    b.juntas.forEach((j, i) => { const f = TAU * (t / DUR * j.voltas + (j.fase || 0)), s = Math.sin(f), n = (j.bate ? Math.max(0, s) ** 2 : s) * animo; J.set([j.c[0], j.c[1], j.r[0], j.r[1]], i * 4); P.set(j.eixo || j.c, i * 2); M.set([(j.gira || 0) * n, (j.dx || 0) * n, (j.dy || 0) * n, (j.cresce || 0) * n], i * 4); });
    const g = b.g; g.uniform4fv(b.uJ, J); g.uniform4fv(b.uM, M); g.uniform2fv(b.uP, P); g.uniform3fv(b.uL, luz); g.uniform1f(b.uB, dorme || PISCA.some(p => t >= p && t < p + .13) ? 1 : 0); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3);
    const e = alt / b.h; c.save(); c.imageSmoothingQuality = 'high'; c.drawImage(b.cv, x - b.folga * e, y - b.folga * e, b.cv.width * e, b.cv.height * e);
    if (b.monitor) { const { tela: q, livre } = b.monitor, [o, d] = [q[2], q[3]], bx = q[1], m = .014; c.translate(x, y); c.scale(e, e); c.beginPath(); livre.forEach(p => c.lineTo(...p)); c.clip(); c.transform((d[0] - o[0]) / visor().W, (d[1] - o[1]) / visor().W, (bx[0] - o[0]) / visor().H, (bx[1] - o[1]) / visor().H, o[0], o[1]); c.drawImage(dorme ? apagada(t, tinta) : visor().desenhar(t, tinta), visor().W * m, visor().H * m, visor().W * (1 - 2 * m), visor().H * (1 - 2 * m)); }
    c.restore();
  }

  // tela do notebook em descanso: escura, com uma luz que respira
  let descanso; function apagada(t, tinta) { if (!descanso) descanso = tela(640, 410); const c = descanso.getContext('2d'), k = .5 + .5 * Math.sin(t / DUR * TAU * 2); c.fillStyle = tinta ? '#05090c' : '#060c16'; c.fillRect(0, 0, 640, 410); c.fillStyle = tinta ? '#0a2a33' : '#0c1c2e'; c.beginPath(); c.moveTo(430, 0); c.lineTo(600, 0); c.lineTo(330, 410); c.lineTo(160, 410); c.fill(); c.globalAlpha = .25 + .75 * k; c.fillStyle = COR.ciano; c.beginPath(); c.arc(320, 205, 20 + 8 * k, 0, 7); c.fill(); c.globalAlpha = 1; return descanso; }
  const zes = (c, t, x, y, cor) => { for (let i = 0; i < 3; i++) { const k = mod(t / 4 + i / 3, 1), z = 34 + 74 * k; c.save(); c.globalAlpha = Math.sin(k * Math.PI) ** .8; c.translate(x - 210 * k + 18 * Math.sin(k * 9), y - 190 * k); c.rotate(-.12 + .2 * Math.sin(k * 7)); c.font = `${z}px Anton`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = cor; c.fillText('Z', 0, 0); c.restore(); } };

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
  function poster(c, t, chave, { larg = 930, ay = 1.62, x: X = 80, faixa: F = 800, figura }) {
    const [a, b] = textos[chave], m = medir(c, a, 'Anton', larg, ay), n = m.l.length, Y = 80, base = Y + m.h, [sx, sy] = tremor(n, t);
    c.fillStyle = COR.preto; c.fillRect(0, 0, L, A);
    const YT = base + 76, HT = 132, bate = IMPACTO(n - 1), abre = t < SAI + .1 ? 1 : t < SAI + .4 ? 1 - entra(fx(t, SAI + .1, SAI + .4)) : mola(fx(t, bate, bate + .7), 1.6, 6);
    c.save(); c.translate(sx * .5, sy * .5);
    if (abre > .01) { c.fillStyle = COR.ciano; c.fillRect(X, YT, F * abre, HT); c.save(); c.beginPath(); c.rect(X, YT, F * abre, HT); c.clip(); const mb = medir(c, b, 'ArqLar', F - 64, .92), yb = YT + (HT + mb.h) / 2 + (/[ÁÉÍÓÚÃÕÂÊÔ]/.test(b) ? 7 : 0); mb.l.forEach((_, i) => { const v = toque(mod(t - 1.7 - i * .09, DUR)); letra(c, mb, i, X + 32, yb - 14 * v, COR.preto); }); c.restore(); }
    figura(c, t); c.restore();
    c.save(); c.translate(sx, sy);
    for (let i = 0; i < n; i++) { const s = entra(fx(t, SAI + i * .05, SAI + .32 + i * .05)), q = fx(t, ENTRA + i * passo, ENTRA + i * passo + .20), d = t - IMPACTO(i), v = onda(t, i, n); let y = base - Math.max(0, v) * 16, ex = 1, ey = 1 + .085 * v;
      if (s >= 1 && q <= 0) continue; if (s > 0 && q <= 0) ey = 1 - s; else if (q > 0 && q < 1) { y = base - (1 - entra(q)) * 640; ey = 1.14; ex = .94; } else if (d > 0 && d < .7) { const z = Math.exp(-d * 9) * Math.cos(d * 24); ey = 1 - .28 * z; ex = 1 + .07 * z; }
      const quente = d > -.2 && d < .30 ? 1 : lim(v * 1.2); if (quente > .02) { c.globalAlpha = .4; letra(c, m, i, X - 10 * quente, y + 10 * quente, COR.ciano, ex, ey); c.globalAlpha = 1; }
      letra(c, m, i, X, y, misto(COR.branco, COR.ciano, d > -.2 && d < .30 ? 1 - fx(d, .1, .30) : v * 1.2), ex, ey); }
    c.restore(); canal(c, 'ArqLar', X, 996, 41, COR.branco, true); if (chave !== 'banner') grao(c, t, .55);
  }

  // ---- B: quarto à noite. As letras apagam, piscam e acendem uma por uma.
  const borrado = tela(L / 4, A / 4), bx = borrado.getContext('2d');
  function acesa(t, i) { const a = SAI + i * .07, b = ENTRA + i * .14; if (t < a) return 1; if (t < a + .12) return Math.floor((t - a) * 34) % 2 ? .2 : .8; if (t < b) return 0; const d = t - b; return d < .05 ? 1 : d < .10 ? .1 : d < .15 ? .85 : d < .21 ? .2 : 1 + .8 * Math.exp(-(d - .21) * 5); }
  // letreiro com defeito: a quarta letra falha
  const defeito = (t, i) => { const p = [1.1, 1.3, 2.9, 5.2, 5.35, 6.7], v = p.some(a => t > a && t < a + .09); return i === 3 ? (v || (t > 3.4 && t < 4.6) ? .12 : .8) : t > 3.4 && t < 3.5 ? .5 : .95; };
  let po;
  function noite(c, t, chave, { larg = 800, x: X = 90, linha = true, escuro = false, figura, foco = [1230, 700] }) {
    const [a, b] = textos[chave], I = escuro ? .10 + .05 * Math.sin(t / DUR * TAU * 2) : brilho(t), m = medir(c, a, 'ArqLar', larg), m2 = medir(c, b, 'ArqLar', larg), n = m.l.length, base = 110 + m.h, base2 = base + 50 + m2.h, yb = base2 + 62;
    c.fillStyle = '#050910'; c.fillRect(0, 0, L, A); { const k = (escuro ? .34 : .62) + .42 * I, g = c.createRadialGradient(foco[0], foco[1], 30, foco[0], foco[1] - 100, 1150); g.addColorStop(0, `rgba(70,220,255,${lim(.95 * k)})`); g.addColorStop(.16, `rgba(24,165,215,${lim(.70 * k)})`); g.addColorStop(.45, `rgba(12,84,124,${.50 * k})`); g.addColorStop(1, 'rgba(5,9,16,0)'); c.fillStyle = g; c.fillRect(0, 0, L, A); }
    if (!po) { const r = acaso(77); po = Array.from({ length: 46 }, () => [r() * 1500 + 300, r() * 900, r() * 2 + .8, r(), 1 + Math.floor(r() * 2), r() * 60 + 20]); }
    for (const [x, y, r, p, v, amp] of po) { const q = mod(t / DUR * v + p, 1), yy = mod(y - q * 260, 1000), k = Math.sin(q * Math.PI) ** 2 * lim(1 - Math.hypot(x - foco[0], yy - foco[1]) / 850) * (.35 + .5 * I); if (k > .01) { c.fillStyle = `rgba(170,240,255,${k})`; c.beginPath(); c.arc(x + Math.sin(q * TAU + p * 9) * amp, yy, r, 0, 7); c.fill(); } }
    figura(c, t);
    const est = m.l.map((_, i) => { const v = onda(t, i, n); return { v, luz: escuro ? defeito(t, i) : acesa(t, i), y: base - 12 * v, ey: 1 + .10 * v }; }), k2 = escuro || t < SAI ? 1 : t < ENTRA + .9 ? .25 : .25 + .75 * sai(fx(t, ENTRA + .9, ENTRA + 1.3)), v2 = m2.l.map((_, i) => toque(mod(t - 1.7 - i * .09, DUR)));
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.clearRect(0, 0, borrado.width, borrado.height); bx.setTransform(.25, 0, 0, .25, 0, 0);
    est.forEach((s, i) => { if (s.luz > .02) { bx.globalAlpha = lim(s.luz > 1 ? .3 + (s.luz - 1) * .9 : s.luz * .3 + lim(s.v) * .6); letra(bx, m, i, X, s.y, '#2fd3fb', 1, s.ey); } }); v2.forEach((v, i) => { bx.globalAlpha = k2 * (.2 + .6 * lim(v)); letra(bx, m2, i, X, base2 - 9 * v, '#2fd3fb'); }); bx.globalAlpha = 1;
    c.save(); c.globalCompositeOperation = 'lighter'; c.imageSmoothingQuality = 'high'; for (const [r, k] of [[7, .8], [22, .8], [54, .8]]) { c.filter = `blur(${r}px)`; c.globalAlpha = k; c.drawImage(borrado, 0, 0, L, A); } c.filter = 'none'; c.restore();
    est.forEach((s, i) => { if (s.luz < .98) letra(c, m, i, X, s.y, '#12384a', 1, s.ey); if (s.luz > .02) { c.globalAlpha = lim(s.luz); letra(c, m, i, X, s.y, misto('#ffffff', '#8cecff', s.v), 1, s.ey); c.globalAlpha = 1; } });
    c.globalAlpha = k2; v2.forEach((v, i) => letra(c, m2, i, X, base2 - 9 * v, misto(COR.luz, '#ffffff', v))); c.globalAlpha = 1;
    if (linha) { const cheio = t < SAI ? .30 + .70 * suave(fx(t, 0, SAI)) : t < ENTRA ? 1 : t < ENTRA + .5 ? 1 - entra(fx(t, ENTRA, ENTRA + .5)) : .30 * suave(fx(t, ENTRA + .5, DUR)); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(X, yb, larg, 8); c.fillStyle = COR.luz; c.fillRect(X, yb, larg * cheio, 8); }
    canal(c, 'ArqTxt', X, 1004, 50, '#dff6ff'); grao(c, t, .5);
  }

  // ---- o desenho encosta na direita com uma sobra que esconde o corte do original
  const lugar = (nome, h, dy) => { const b = bonecos[nome]; return [L + h * .032 - h * b.w / b.h, A - h + dy, h / b.h]; };
  function mesaA(c, t, dorme) { if (!bonecos.tinta) return; const h = 985, [x, y] = lugar('tinta', h, 6), k = Math.round(brilho(Math.floor(t * 15 + 1e-6) / 15) * 5) / 5; boneco(c, 'tinta', x, y, h, t, { luz: Array(3).fill(dorme ? 0 : lim((k - .38) * 1.7)), tinta: true, dorme, animo: dorme ? .45 : 1 }); if (dorme) zes(c, t, x + h * .69, y + h * .22, COR.branco); }
  function mesaB(c, t, dorme) {
    if (!bonecos.noite) return; const h = 1090, [x, y, e] = lugar('noite', h, 16), I = brilho(t), q = bonecos.noite.monitor.tela.map(p => [x + p[0] * e, y + p[1] * e]), f = visor().clarao(t), [vr, vg, vb] = visor().tom(t), k = lim((I - .28) * 1.5, .05, 1.25);
    if (dorme) { boneco(c, 'noite', x, y, h, t, { luz: Array(3).fill(.17 + .07 * Math.sin(t / DUR * TAU * 2)), dorme, animo: .45 }); zes(c, t, x + h * .69, y + h * .22, '#8cecff'); return; }
    // facho: sai da tela e abre até o rosto
    c.save(); c.globalCompositeOperation = 'lighter'; c.filter = 'blur(60px)'; const g = c.createLinearGradient(q[3][0] - 60, 0, q[3][0] + 430, 0); g.addColorStop(0, `rgba(150,240,255,${.50 * k})`); g.addColorStop(.5, `rgba(60,200,245,${.20 * k})`); g.addColorStop(1, 'rgba(40,180,235,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(...q[3]); c.lineTo(q[3][0] + 470, q[3][1] - 110); c.lineTo(q[3][0] + 470, q[0][1] + 40); c.lineTo(...q[0]); c.fill(); c.restore();
    boneco(c, 'noite', x, y, h, t, { luz: [k * vr, k * vg, k * vb] });
    c.save(); c.globalCompositeOperation = 'lighter'; c.filter = 'blur(34px)'; c.globalAlpha = lim(.16 + .30 * f); c.fillStyle = '#5fdcff'; c.beginPath(); q.forEach(p => c.lineTo(...p)); c.fill(); c.restore();
  }
  // busto com o teclado no ombro; esp = espelhado, do outro lado da tela
  const busto = (est, h, x, y, esp) => (c, t) => { const n = est === 'a' ? 'bustoTinta' : 'bustoNoite'; if (!bonecos[n]) return; const I = brilho(t); c.save(); if (esp) { c.translate(L, 0); c.scale(-1, 1); }
    if (est === 'a') { const k = Math.round(brilho(Math.floor(t * 15 + 1e-6) / 15) * 5) / 5; boneco(c, n, x, y, h, t, { luz: Array(3).fill(lim((k - .30) * 1.5)) }); } else { const k = lim((I - .2) * 1.4, .1, 1.2); boneco(c, n, x, y, h, t, { luz: [k * .95, k, k * 1.04] }); } c.restore(); };

  // ---- molduras de câmera. O miolo sai transparente. Letreiro embaixo alterna canal e convite.
  const pontos = (c, x, y, w, h, passo, raio, cor) => { c.fillStyle = cor; c.beginPath(); for (let j = 0, b = y + passo / 2; b < y + h; b += passo / 2, j++) for (let a = x + (j % 2 ? passo : passo / 2); a < x + w; a += passo) { const r = raio(a, b); if (r > .4) { c.moveTo(a + r, b); c.arc(a, b, r, 0, 7); } } c.fill(); };
  function letreiro(c, t, x, y, w, h, cor, cor2) { // duas frases que trocam pela vertical, letra por letra
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); const fr = ['KICK.COM/' + textos.canal.toUpperCase(), textos.convite]; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; const tam = Math.min(h * .52, ...fr.map(s => { c.font = '100px ArqLar'; return (w - h * .6) / c.measureText(s).width * 100; })); c.font = `${tam}px ArqLar`; const base = y + h / 2 + tam * .345;
    fr.forEach((s, k) => { let X = x + h * .3; [...s].forEach((ch, i) => { const a = 3.6 + i * .025, b = 7.2 + i * .025, p = suave(fx(t, a, a + .3)) - suave(fx(t, b, b + .3)), off = k ? (1 - p) * h : -p * h, v = k ? 0 : toque(mod(t - 1 - i * .06, DUR)); if (Math.abs(off) < h) { c.fillStyle = v > .15 ? cor2 : cor; c.fillText(ch, X, base + off - v * tam * .16); } X += c.measureText(ch).width; }); }); c.restore(); }
  function neon(c, x, y, w, h, t, g = 5, brilhos = 1) { // tubo de luz com um claro que dá a volta
    const per = 2 * (w + h), f = t > 5.0 && t < 5.06 || t > 5.12 && t < 5.16 ? .35 : 1; c.save(); c.lineJoin = 'miter'; for (const [r, a, l] of [[34, .55, g * 2.2], [14, .8, g * 1.4]]) { c.shadowColor = `rgba(40,205,250,${a * f * brilhos})`; c.shadowBlur = r; c.strokeStyle = `rgba(53,214,251,${.55 * f})`; c.lineWidth = l; c.strokeRect(x, y, w, h); } c.shadowBlur = 0; c.strokeStyle = `rgba(120,232,255,${f})`; c.lineWidth = g; c.strokeRect(x, y, w, h);
    for (const k of [0, .5]) { c.setLineDash([per * .09, per * .91]); c.lineDashOffset = -mod(t / DUR + k, 1) * per; c.shadowColor = '#aef3ff'; c.shadowBlur = 18; c.strokeStyle = '#ffffff'; c.lineWidth = g * 1.15; c.strokeRect(x, y, w, h); } c.restore(); }
  function moldura(c, t, est, x, y, w, h, { tarja = 62, buraco = true } = {}) {
    if (est === 'a') { const d = 22, pul = 3 * Math.sin(t / DUR * TAU * 2); c.fillStyle = COR.ciano; c.fillRect(x - 10 + d + pul, y - 10 + d + pul, w + 20, h + 20 + tarja); pontos(c, x + w + 10, y - 10 + d, d - 3, h + 20 + tarja, 9, (a, b) => 1 + 3.4 * (.5 + .5 * Math.sin((b / 210 - t / DUR * 4) * TAU)), COR.preto); c.fillStyle = COR.preto; c.fillRect(x - 10, y - 10, w + 20, h + 20 + tarja); c.fillStyle = COR.branco; for (const [a, b, p, q] of [[x - 10, y - 10, 64, 6], [x - 10, y - 10, 6, 64], [x + w + 10 - 64, y - 10, 64, 6], [x + w + 4, y - 10, 6, 64]]) c.fillRect(a, b, p, q);
      c.fillStyle = COR.ciano; c.fillRect(x - 10, y + h + 10, 12 + 6 * (1 + Math.sin(t / DUR * TAU * 4)), tarja); letreiro(c, t, x + 14, y + h + 6, w - 14, tarja, COR.branco, COR.ciano); }
    else { c.fillStyle = 'rgba(4,10,18,.94)'; c.fillRect(x - 8, y - 8, w + 16, h + 16 + tarja); neon(c, x - 8, y - 8, w + 16, h + 16 + tarja, t); c.fillStyle = 'rgba(53,214,251,.55)'; c.fillRect(x, y + h + 4, w, 2); letreiro(c, t, x, y + h + 6, w, tarja, '#eafaff', COR.luz); }
    if (buraco) c.clearRect(x, y, w, h);
  }

  // ---- conversa: câmera grande e coluna do chat
  function conversa(c, t, est) {
    const X = 70, Y = 172, W = 1296, H = 729, CX = 1424, CW = 426, CY = 172, CH = 791;
    if (est === 'a') { c.fillStyle = COR.preto; c.fillRect(0, 0, L, A); pontos(c, 0, 0, L, A, 26, (a, b) => 5.6 * lim((Math.sin((a / 760 + b / 900 - t / DUR) * TAU) * .5 + .5) * (Math.hypot(a - 1500, b - 200) / 900 - .15) * lim((b - 150) / 160)), 'rgba(20,205,240,.34)'); }
    else { c.fillStyle = '#050910'; c.fillRect(0, 0, L, A); for (const [x, y, r, k] of [[700 + 60 * Math.sin(t / DUR * TAU), 520, 1050, .5], [1600, 900 + 40 * Math.cos(t / DUR * TAU), 700, .34]]) { const g = c.createRadialGradient(x, y, 40, x, y, r); g.addColorStop(0, `rgba(24,150,200,${k})`); g.addColorStop(1, 'rgba(5,9,16,0)'); c.fillStyle = g; c.fillRect(0, 0, L, A); } }
    const titulo = (txt, x, larg, f, ay) => { const m = medir(c, txt, f, larg, ay), base = 128; m.l.forEach((_, i) => { const v = onda(t, i, m.l.length); if (est === 'b') { c.save(); c.shadowColor = `rgba(47,211,251,${.35 + .6 * lim(v)})`; c.shadowBlur = 26; letra(c, m, i, x, base - 9 * v, misto('#ffffff', '#8cecff', v), 1, 1 + .1 * v); c.restore(); } else { if (v > .05) { c.globalAlpha = .4; letra(c, m, i, x - 6 * v, base - 8 * v + 6 * v, COR.ciano, 1, 1 + .1 * v); c.globalAlpha = 1; } letra(c, m, i, x, base - 8 * v, misto(COR.branco, COR.ciano, v * 1.2), 1, 1 + .1 * v); } }); };
    if (est === 'a') { titulo(textos.conversa, X - 10, 430, 'Anton', 1); titulo(textos.chat, CX - 10, 176, 'Anton', 1); c.fillStyle = COR.ciano; c.fillRect(CX - 10 + 14, CY - 10 + 14, CW + 20, CH + 20); c.fillStyle = COR.preto; c.fillRect(CX - 10, CY - 10, CW + 20, CH + 20); c.strokeStyle = COR.branco; c.lineWidth = 4; c.strokeRect(CX - 8, CY - 8, CW + 16, CH + 16); }
    else { titulo(textos.conversa, X - 8, 560, 'ArqLar', 1); titulo(textos.chat, CX - 8, 230, 'ArqLar', 1); c.fillStyle = 'rgba(3,9,16,.82)'; c.fillRect(CX - 8, CY - 8, CW + 16, CH + 16); neon(c, CX - 8, CY - 8, CW + 16, CH + 16, mod(t + 2, DUR), 4, .7); }
    moldura(c, t, est, X, Y, W, H, { tarja: 62 }); grao(c, t, .4); c.clearRect(X, Y, W, H);
  }

  // ---- avisos: só letras. A faixa de baixo fica livre para o nome que o programa de avisos escreve.
  const AVISO = { w: 900, h: 360, dur: 5 };
  function aviso(c, t, chave, est) {
    const [tag, pal] = textos[chave], X = 30, W = 840, FIM = 4.35, some = fx(t, FIM + .25, FIM + .6), abre = sai(fx(t, 0, .28)) * (1 - entra(some)), n = pal.length, YP = 64, HP = 200, cai = i => .28 + i * .07; if (abre <= 0) return;
    let sx = 0, sy = 0; for (let i = 0; i < n; i++) { const d = t - cai(i) - .16; if (d > 0 && d < .4) { sy += 6 * Math.exp(-d * 13) * Math.cos(d * 60); sx += 3 * Math.exp(-d * 13) * Math.sin(d * 47 + i); } }
    c.save(); if (est === 'a') c.translate(sx, sy);
    const HN = 74, YN = YP + HP, an = sai(fx(t, .55, .85)) * (1 - entra(fx(t, FIM + .1, FIM + .4)));
    if (est === 'a') { c.fillStyle = COR.ciano; c.fillRect(X + 12, YP + 12, W * abre, HP + HN * an); c.fillStyle = COR.preto; c.fillRect(X, YP, W * abre, HP); c.fillStyle = COR.branco; c.fillRect(X, YN, W * an, HN); c.fillStyle = COR.ciano; c.fillRect(X, YN, 14 * an, HN); }
    else { c.fillStyle = 'rgba(4,10,18,.93)'; c.fillRect(X, YP + (HP + HN) / 2 * (1 - abre), W, (HP + HN) * abre); if (abre > .9) { neon(c, X, YP, W, HP + HN, mod(t * 1.6, DUR), 4, .8 * abre); c.fillStyle = `rgba(53,214,251,${.6 * an})`; c.fillRect(X + 30, YN + 2, (W - 60) * an, 2); } else { c.fillStyle = COR.luz; c.fillRect(X, YP + (HP + HN) / 2 - 2, W * abre, 4); } }
    c.save(); c.beginPath(); c.rect(X - 20, YP, (W + 40) * (est === 'a' ? abre : 1), HP); c.clip();
    const fo = /[ÁÉÍÓÚÃÕÂÊÔ]/.test(pal) ? .3 : 1, alt = 134, f = est === 'a' ? 'Anton' : 'ArqLar'; c.font = `200px ${f}`; const mm = c.measureText(pal), cap = c.measureText('H').actualBoundingBoxAscent, nat = mm.width / cap * alt, larg = Math.min(W - 70, est === 'a' ? nat * 1.12 : nat), m = medir(c, pal, f, larg, alt / (cap * larg / mm.width)), ox = X + (W - larg) / 2, base = YP + HP - 24;
    for (let i = 0; i < n; i++) { const q = fx(t, cai(i), cai(i) + .16), d = t - cai(i) - .16, v = toque(t - 1.7 - i * .07) + toque(t - 3.1 - i * .07), s = entra(fx(t, FIM + i * .02, FIM + .22 + i * .02)); if (q <= 0 || s >= 1) continue;
      if (est === 'a') { let y = base - 12 * fo * Math.max(0, v), ex = 1, ey = (1 + .09 * fo * v) * (1 - s); if (q < 1) { y = base - (1 - entra(q)) * 260; ey = 1.15; } else if (d < .6) { const z = Math.exp(-d * 9) * Math.cos(d * 24); ey = (1 - .30 * z) * (1 - s); ex = 1 + .06 * z; } const quente = d < .25 ? 1 : lim(v); if (quente > .02) { c.globalAlpha = .45; letra(c, m, i, ox - 7 * quente, y + 7 * quente, COR.ciano, ex, ey); c.globalAlpha = 1; } letra(c, m, i, ox, y, misto(COR.branco, COR.ciano, d < .25 ? 1 - fx(d, .08, .25) : v * 1.2), ex, ey); }
      else { const e = t - cai(i), l = (e < .05 ? 1 : e < .1 ? .1 : e < .15 ? .85 : e < .2 ? .2 : 1) * (1 - s), g = Math.exp(-Math.max(0, e - .2) * 4); c.save(); c.globalAlpha = l; c.shadowColor = `rgba(47,211,251,${lim(.45 + .55 * g + .5 * v)})`; c.shadowBlur = 24 + 30 * g; letra(c, m, i, ox, base - 8 * fo * v, misto('#ffffff', '#8cecff', v + g * .6), 1, 1 + .08 * fo * v); c.restore(); } }
    c.restore();
    // etiqueta que diz o tipo do aviso
    const et = mola(fx(t, .30, .85), 1.5, 6) * (1 - entra(fx(t, FIM, FIM + .25))); if (et > .02) { c.font = '34px ArqLar'; const lw = c.measureText(tag).width + 44, y = YP - 58; c.save(); c.translate(X + 26, y + 29); c.scale(et, et); c.translate(0, -29); c.fillStyle = est === 'a' ? COR.ciano : COR.luz; if (est === 'b') { c.shadowColor = 'rgba(47,211,251,.8)'; c.shadowBlur = 20; } c.fillRect(0, 0, lw, 58); c.shadowBlur = 0; c.fillStyle = COR.preto; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(tag, 22, 41); c.restore(); }
    c.restore();
  }

  // ---- transição: cobre tudo entre .58 e .82 s; o corte é em .70 s. Acaba em 1.4 s; o resto, vazio, é a cauda do som
  function transicao(c, t, est) {
    const nome = textos.canal.toUpperCase(), n = nome.length, m0 = medir(c, nome, est === 'a' ? 'Anton' : 'ArqLar', est === 'a' ? 1200 : 1300, est === 'a' ? 1.25 : 1), ox = (L - (est === 'a' ? 1200 : 1300)) / 2, base = A / 2 + m0.h / 2;
    if (est === 'a') { const N = 6, hb = A / N; for (let i = 0; i < N; i++) { const e = i % 2 ? 1 : -1, a = sai(fx(t, i * .035, .36 + i * .035)), b = entra(fx(t, .82 + (N - 1 - i) * .035, 1.20 + (N - 1 - i) * .035)); if (a <= 0 || b >= 1) continue; const x = e * ((1 - a) * (L + 160)) - e * b * (L + 160); c.fillStyle = i % 3 === 1 ? COR.branco : COR.ciano; c.fillRect(x - 130, i * hb - 1, L + 260, hb + 2); c.fillStyle = COR.preto; c.fillRect(x - 20, i * hb - 1, L + 40, hb + 2); }
      for (let i = 0; i < n; i++) { const q = fx(t, .26 + i * .022, .38 + i * .022), d = t - .38 - i * .022, s = entra(fx(t, .84 + i * .012, 1.0 + i * .012)); if (q <= 0 || s >= 1) continue; const z = d > 0 ? Math.exp(-d * 12) * Math.cos(d * 26) : 0; letra(c, m0, i, ox - 8, (q < 1 ? base - (1 - entra(q)) * 760 : base) + 8, COR.ciano, 1, (1 - .25 * z) * (1 - s)); letra(c, m0, i, ox, q < 1 ? base - (1 - entra(q)) * 760 : base, COR.branco, 1, (1 - .25 * z) * (1 - s)); } }
    else { const f = entra(fx(t, 0, .42)), o = entra(fx(t, .86, 1.36)), k = Math.min(f, 1 - o), h = (A / 2 + 2) * k; if (h <= 0) return; for (const e of [0, 1]) { const g = c.createLinearGradient(0, e ? A : 0, 0, A / 2); g.addColorStop(0, '#03070d'); g.addColorStop(1, '#08202f'); c.fillStyle = g; c.fillRect(0, e ? A - h : 0, L, h); c.save(); c.shadowColor = '#35d6fb'; c.shadowBlur = 40; c.fillStyle = '#8cecff'; if (k < 1) c.fillRect(0, e ? A - h - 4 : h - 4, L, 8); c.restore(); }
      const cl = Math.exp(-Math.max(0, t - .42) * 9) * (t >= .42 ? 1 : 0) * (1 - o); if (cl > .02) { const g = c.createRadialGradient(L / 2, A / 2, 10, L / 2, A / 2, 1100); g.addColorStop(0, `rgba(160,240,255,${.9 * cl})`); g.addColorStop(1, 'rgba(20,120,170,0)'); c.fillStyle = g; c.fillRect(0, 0, L, A); }
      for (let i = 0; i < n; i++) { const d = t - .42 - Math.abs(i - (n - 1) / 2) * .025; if (d < 0) continue; const l = (d < .03 ? 1 : d < .06 ? .2 : 1) * (1 - fx(t, .84, .92)); if (l <= 0) continue; c.save(); c.globalAlpha = l; c.shadowColor = 'rgba(47,211,251,.95)'; c.shadowBlur = 60; letra(c, m0, i, ox, base, '#ffffff'); c.restore(); } }
  }

  // ---- transições em teste: cobrem tudo entre .58 e .82 s; o corte é em .70 s
  const PAL = { a: { fundo: COR.preto, forte: COR.ciano, claro: COR.branco, brilho: 0 }, b: { fundo: '#06101c', forte: '#2fd3fb', claro: '#d6f7ff', brilho: 34 } };
  const nomeT = (c, est, larg) => { const s = textos.canal.toUpperCase(), m = medir(c, s, est === 'a' ? 'Anton' : 'ArqLar', larg, est === 'a' ? 1.1 : 1); return { m, x: (L - larg) / 2, base: A / 2 + m.h / 2 }; };
  // respingo de tinta: miolo irregular, pontas com gota e pingos soltos
  const formas = {};
  function respingo(c, sem, x, y, r, sx = 1) {
    if (r <= 0) return; const f = formas[sem] || (formas[sem] = (() => { const q = acaso(sem * 7717 + 13), N = 40, b = Array.from({ length: N }, () => .86 + .2 * q()); return { b: b.map((v, i) => (v + b[(i + 1) % N] + b[(i + N - 1) % N]) / 3), p: Array.from({ length: 15 }, () => [q() * TAU, 1.12 + q() * .5, .035 + q() * .055]), g: Array.from({ length: 22 }, () => [q() * TAU, 1.25 + q() ** 2 * 1.1, .012 + q() * .04]) }; })());
    c.save(); c.translate(x, y); c.scale(sx * r, r); c.beginPath(); const N = f.b.length, P = i => { const a = (i % N) / N * TAU, k = f.b[i % N]; return [Math.cos(a) * k, Math.sin(a) * k]; };
    for (let i = 0; i <= N; i++) { const [ax, ay] = P(i), [bx2, by2] = P(i + 1); i ? c.quadraticCurveTo(ax, ay, (ax + bx2) / 2, (ay + by2) / 2) : c.moveTo((ax + bx2) / 2, (ay + by2) / 2); } c.fill();
    for (const [a, d, e] of f.p) { c.save(); c.rotate(a); c.beginPath(); c.moveTo(.8, -e * 2.6); c.quadraticCurveTo(.98, -e * .5, d, -e * .45); c.lineTo(d, e * .45); c.quadraticCurveTo(.98, e * .5, .8, e * 2.6); c.fill(); c.beginPath(); c.arc(d, 0, e, 0, 7); c.fill(); c.restore(); }
    for (const [a, d, e] of f.g) { c.beginPath(); c.ellipse(Math.cos(a) * d, Math.sin(a) * d, e * 1.5, e, a, 0, 7); c.fill(); } c.restore();
  }
  function tTinta(c, t, est) {
    const p = PAL[est], nasce = (a, d = .15) => sai(fx(t, a, a + d)) * (1 + .05 * fx(t, a + d, a + .6));
    c.save(); if (p.brilho) { c.shadowColor = p.forte; }
    for (const [i, x, y, a, r, cor] of [[1, 470, 350, .00, 330, 'forte'], [2, 1450, 300, .07, 360, 'fundo'], [3, 1050, 800, .12, 400, 'forte'], [4, 260, 860, .17, 430, 'fundo'], [5, 1690, 800, .21, 430, 'forte'], [6, 860, 260, .25, 440, 'fundo']]) { c.shadowBlur = cor === 'forte' ? p.brilho : 0; c.fillStyle = p[cor]; respingo(c, i, x, y, r * nasce(a)); }
    c.shadowBlur = 0; c.fillStyle = p.forte; respingo(c, 7, 960, 560, 1500 * entra(sai(fx(t, .27, .53)))); c.fillStyle = p.fundo; respingo(c, 8, 960, 560, 1560 * entra(sai(fx(t, .31, .57)))); if (t > .57) c.fillRect(0, 0, L, A);
    const k = mola(fx(t, .46, .74), 1.4, 7); if (k > 0) { c.shadowBlur = p.brilho * 2; c.fillStyle = p.forte; respingo(c, 9, 960, 540, 300 * k, 1.55); c.shadowBlur = 0; const { m, x, base } = nomeT(c, est, 640); m.l.forEach((_, i) => { const q = mola(fx(t, .50 + i * .012, .74 + i * .012), 1.5, 7); if (q > 0) letra(c, m, i, x, base, p.fundo, q, q); }); } c.restore();
    if (t > .82) { // escorre: a borda de cima desce em línguas
      const q = acaso(4242), W = 150, n = L / W + 3, ys = Array.from({ length: n }, (_, i) => { const d = q() * .055; return -320 + (A + 760) * fx(t, .80 + d, 1.32 + d) ** 1.9; }), cam = () => { c.moveTo(-W, ys[0]); for (let i = 1; i < n; i++) { const x0 = (i - 2) * W, x1 = x0 + W; c.bezierCurveTo(x0 + W * .5, ys[i - 1], x1 - W * .5, ys[i], x1, ys[i]); } };
      c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); cam(); c.lineTo(L + W * 2, -400); c.lineTo(-W * 2, -400); c.fill(); c.globalCompositeOperation = 'source-over'; c.shadowColor = p.forte; c.shadowBlur = p.brilho; c.strokeStyle = p.forte; c.lineWidth = 26; c.lineJoin = 'round'; if (t < 1.40) { c.beginPath(); cam(); c.stroke(); } c.restore();
      c.save(); const g = acaso(99); c.fillStyle = p.forte; for (let i = 0; i < 26; i++) { const x = g() * L, d = .82 + g() * .16, r = 5 + g() * 13, y = -60 + (A + 200) * entra(fx(t, d, d + .40)); if (t > d && y < A + 40) { c.beginPath(); c.ellipse(x, y, r * .8, r * 1.7, 0, 0, 7); c.fill(); } } c.restore();
    }
  }
  // sinal falhando: blocos ligam e desligam em pedaços da linha
  let blocos;
  function tGlitch(c, t, est) {
    const p = PAL[est], CH = 54; if (!blocos) { const q = acaso(3131); blocos = []; for (let y = 0; y < 20; y++) { const la = q(), lb = q(); for (let x = 0; x < L;) { const w = 48 * (1 + Math.floor(q() ** 2 * 9)); blocos.push([x, y * CH, w, .02 + .40 * (la * .55 + q() * .45), .84 + .36 * (lb * .55 + q() * .45), q()]); x += w; } } }
    const passoG = Math.floor(t * 30 + 1e-6), r = acaso(passoG * 977 + 5);
    for (const [x, y, w, a, b, s] of blocos) { const j = (s - .5) * 16, x0 = Math.round(x + (t < .5 || t > .84 ? j : 0)); if (t >= a && t < b) { const novo = t - a, fim = b - t; c.fillStyle = novo < .034 || fim < .034 ? (s < .5 ? p.forte : p.claro) : novo < .10 && s > .55 ? p.forte : p.fundo; const f = c.fillStyle.toLowerCase() === p.fundo; c.fillRect(x0 - (f ? 12 : 0), y, w + (f ? 24 : 1), CH + 1); } }
    if (t > .455 && t < .84) { c.fillStyle = p.fundo; c.fillRect(0, 0, L, A); c.fillStyle = p.forte; c.globalAlpha = .10; for (let y = 0; y < A; y += 8) c.fillRect(0, y, L, 3); c.globalAlpha = 1; for (let i = 0; i < 9; i++) { c.fillStyle = r() < .7 ? p.forte : p.claro; const w = 60 + r() * 520; c.fillRect(r() * L - 100, Math.floor(r() * 40) * 27, w, 6 + Math.floor(r() * 3) * 10); } }
    const ext = t < .5 ? fx(t, 0, .25) : 1 - fx(t, .95, 1.25); if (ext > 0 && t < 1.25) for (let i = 0; i < Math.floor(12 * ext); i++) { c.fillStyle = [p.forte, p.claro, p.fundo][Math.floor(r() * 3)]; const w = 160 + r() * 900; c.fillRect(r() * (L + 300) - 300, r() * A, w, 4 + r() * 20); }
    if (t > .42 && t < .90) { const { m, x, base } = nomeT(c, est, 860), forca = t < .54 ? 1 : t > .78 ? 1 : .16, n = 9, h = (m.h + 40) / n; for (let i = 0; i < n; i++) { const d = (r() - .5) * 260 * forca * (r() < .7 ? 1 : 0), y = base - m.h - 20 + i * h; for (const [dx, cor] of [[-14 - 22 * forca, p.forte], [10 + 14 * forca, est === 'a' ? '#0a7f97' : '#1470a8'], [0, p.claro]]) { c.save(); c.beginPath(); c.rect(0, y, L, h + 1); c.clip(); palavra(c, m, x + d + dx, base, cor); c.restore(); } } }
  }
  // linhas de mangá: fecham da borda para o centro, batem e abrem num estouro
  function tImpacto(c, t, est) {
    const p = PAL[est], q8 = Math.floor(t * 24 + 1e-6), CX = L / 2, CY = A / 2, RM = 1180, N = 84;
    const ponta = (ang, larg, r0, r1, cor) => { c.fillStyle = cor; c.beginPath(); c.moveTo(CX + Math.cos(ang) * r0, CY + Math.sin(ang) * r0); c.lineTo(CX + Math.cos(ang - larg) * r1, CY + Math.sin(ang - larg) * r1); c.lineTo(CX + Math.cos(ang + larg) * r1, CY + Math.sin(ang + larg) * r1); c.fill(); };
    const estrela = (sem, R, fora, n = 22) => { const r = acaso(sem); c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU + .05 * (r() - .5), k = i % 2 ? R : R * (fora + .5 * r()); c.lineTo(CX + Math.cos(a) * k, CY + Math.sin(a) * k); } c.closePath(); };
    
    if (t < .60) { const vivo = x => x ** 2, R = RM * (1 - vivo(fx(t, .16, .53))); if (R < RM) { c.fillStyle = p.fundo; c.beginPath(); c.rect(0, 0, L, A); c.arc(CX, CY, Math.max(0, R), 0, TAU, true); c.fill(); } const r = acaso(515); for (const [cam, atraso] of [['forte', 0], ['claro', .05], ['fundo', .08]]) for (let i = 0; i < N; i++) { const a = (i + r()) / N * TAU, d = atraso + r() * .10, k = vivo(fx(t, d, d + .36)), z = RM * (1 - k) * (.55 + .45 * r()) + (1 - k) * 60, l = (cam === 'fundo' ? .075 : .030) * (.6 + r()) * (.35 + .65 * k); if (k > 0) ponta(a, l, z, RM * 1.05, p[cam]); }
    }
    if (t >= .53) { c.fillStyle = p.fundo; c.fillRect(0, 0, L, A); }
    if (t > .46) { const r = acaso(q8 * 313 + 7); for (let i = 0; i < 70; i++) { const a = r() * TAU, ini = 430 + r() * 330; ponta(a, .006 + r() * .016, ini, RM * 1.05, r() < .7 ? p.forte : p.claro); } }
    const b = mola(fx(t, .48, .80), 1.5, 7); if (b > 0) { c.save(); c.shadowColor = p.forte; c.shadowBlur = p.brilho * 1.6; c.fillStyle = p.forte; estrela(61, 330 * b, 1.32); c.save(); c.translate(CX, CY); c.scale(1.45, 1); c.translate(-CX, -CY); estrela(61, 330 * b, 1.32); c.restore(); c.fill(); c.restore(); c.fillStyle = p.claro; c.save(); c.translate(CX, CY); c.scale(1.45, 1); c.translate(-CX, -CY); estrela(62, 285 * b, 1.22); c.restore(); c.fill();
      const { m, x, base } = nomeT(c, est, 660), s = b < 1 ? Math.min(1.25, b) : 1; c.save(); c.translate(CX, CY); c.rotate(-.05); c.scale(s, s); c.translate(-CX, -CY); palavra(c, m, x, base, p.fundo); c.restore(); }
    if (t > .82) { const R = 1500 * fx(t, .82, 1.28) ** 2.2 + 60 * fx(t, .82, .86); c.save(); c.shadowColor = p.forte; c.shadowBlur = p.brilho; c.fillStyle = p.claro; estrela(63, R * 1.16, 1.35, 26); c.fill(); c.fillStyle = p.forte; estrela(63, R * 1.08, 1.35, 26); c.fill(); c.shadowBlur = 0; c.globalCompositeOperation = 'destination-out'; estrela(63, R, 1.35, 26); c.fill(); c.restore(); if (t >= 1.28) c.clearRect(0, 0, L, A); }
  }

  // ---- painéis do canal (imagem parada)
  const PAINEL = { w: 640, h: 200 };
  function painel(c, est, txt) {
    const { w, h } = PAINEL; if (est === 'a') { c.fillStyle = COR.preto; c.fillRect(0, 0, w, h); pontos(c, 330, 0, w - 330, h, 14, (a) => 5.4 * lim((a - 330) / 310), COR.ciano); c.fillStyle = COR.ciano; c.fillRect(0, h - 16, w, 16); c.font = '100px Anton'; const m = c.measureText(txt), larg = Math.min(500, m.width * 1.05), k = medir(c, txt, 'Anton', larg, 1); c.lineJoin = 'round'; c.strokeStyle = COR.preto; const by = (h - 16) / 2 + k.h / 2; k.l.forEach((l, i) => { c.save(); c.translate(34 + l.x, by); c.scale(k.k, k.k); c.font = '200px Anton'; c.lineWidth = 60; c.strokeText(l.ch, 0, 0); c.restore(); }); palavra(c, k, 34, by, COR.branco); }
    else { c.fillStyle = '#050910'; c.fillRect(0, 0, w, h); const g = c.createRadialGradient(w * .8, h * .5, 10, w * .8, h * .5, 420); g.addColorStop(0, 'rgba(40,190,235,.75)'); g.addColorStop(1, 'rgba(5,9,16,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); neon(c, 14, 14, w - 28, h - 28, 1.2, 4, .8); c.font = '100px ArqLar'; const m = c.measureText(txt), larg = Math.min(530, m.width * .82), k = medir(c, txt, 'ArqLar', larg, 1); c.save(); c.shadowColor = 'rgba(47,211,251,.8)'; c.shadowBlur = 22; palavra(c, k, (w - larg) / 2, h / 2 + k.h / 2, '#ffffff'); c.restore(); }
  }

  const DORME = f => (c, t) => f(c, t, true), cenas = {
    a_comeca: { dur: DUR, desenhar: (c, t) => poster(c, t, 'comeca', { figura: mesaA }) },
    b_comeca: { dur: DUR, desenhar: (c, t) => noite(c, t, 'comeca', { figura: mesaB }) },
    a_voltamos: { dur: DUR, desenhar: (c, t) => poster(c, t, 'voltamos', { larg: 980, ay: 1.75, figura: busto('a', 1330, 935, 100) }) },
    b_voltamos: { dur: DUR, desenhar: (c, t) => noite(c, t, 'voltamos', { larg: 860, foco: [1400, 640], figura: busto('b', 1400, 905, 60) }) },
    a_valeu: { dur: DUR, desenhar: (c, t) => poster(c, t, 'valeu', { x: 1035, larg: 805, ay: 1.5, faixa: 805, figura: busto('a', 1330, 935, 100, true) }) },
    b_valeu: { dur: DUR, desenhar: (c, t) => noite(c, t, 'valeu', { x: 1050, larg: 780, linha: false, foco: [520, 640], figura: busto('b', 1400, 905, 60, true) }) },
    a_offline: { dur: DUR, desenhar: (c, t) => poster(c, t, 'offline', { ay: 1.7, faixa: 860, figura: DORME(mesaA) }) },
    b_offline: { dur: DUR, desenhar: (c, t) => noite(c, t, 'offline', { linha: false, escuro: true, figura: DORME(mesaB) }) }
  };
  for (const e of ['a', 'b']) {
    cenas[e + '_jogo'] = { dur: DUR, alfa: true, desenhar: (c, t) => moldura(c, t, e, 44, 700, 480, 270) };
    cenas[e + '_camera'] = { dur: DUR, alfa: true, larg: 900, alt: 640, desenhar: (c, t) => moldura(c, t, e, 50, 50, 784, 441, { tarja: 68 }) };
    cenas[e + '_conversa'] = { dur: DUR, alfa: true, desenhar: (c, t) => conversa(c, t, e) };
    for (const k of ['seguidor', 'inscrito', 'doacao', 'raid']) cenas[`${e}_${k}`] = { dur: AVISO.dur, alfa: true, umaVez: true, larg: AVISO.w, alt: AVISO.h, desenhar: (c, t) => aviso(c, t, k, e) };
    cenas[e + '_transicao'] = { dur: 1.7, alfa: true, umaVez: true, desenhar: (c, t) => transicao(c, t, e) };
    [tTinta, tGlitch, tImpacto].forEach((f, i) => cenas[`${e}_transicao${i + 1}`] = { dur: 1.7, alfa: true, umaVez: true, desenhar: (c, t) => f(c, t, e) });
    textos.paineis.forEach((p, i) => cenas[`${e}_painel${i + 1}`] = { dur: 1, parada: true, larg: PAINEL.w, alt: PAINEL.h, desenhar: c => painel(c, e, textos.paineis[i]) });
  }
  cenas.a_banner = { dur: DUR, parada: true, desenhar: (c, t) => { textos.banner[0] = textos.canal.toUpperCase(); poster(c, 0, 'banner', { larg: 900, ay: 1.5, faixa: 860, figura: busto('a', 1330, 935, 100) }); } };
  cenas.b_banner = { dur: DUR, parada: true, desenhar: (c, t) => { textos.banner[0] = textos.canal.toUpperCase(); noite(c, 0, 'banner', { larg: 800, linha: false, foco: [1400, 640], figura: busto('b', 1400, 905, 60) }); } };
  function desenhar(c, nome, t) { const s = cenas[nome]; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, s.larg || L, s.alt || A); s.desenhar(c, mod(t, s.dur)); }
  const api = { COR, textos, cenas, carregar, desenhar, bonecos, brilho, tela: null };
  return api;
})();
