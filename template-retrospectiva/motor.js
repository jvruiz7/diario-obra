// Motor do template: desenha qualquer quadro do vídeo a partir do número dele.
// Os tempos vêm da decupagem quadro a quadro (DECUPAGEM.md).
const FPS = 30, QUADROS = 403, DUR = QUADROS / FPS;
const MARCAS = {
  vazio: [0, 1, 2, 3, 4, 5, 6, 8, 11],
  branca: [7, 10, 12, 120, 122],
  negativo: [35, 36, 38, 39],
  texto: 39, cor: 40, obrigado: 120, somem: 200, anoNovo: 278, falha: [280, 282, 284]
};

const limita = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mistura = (a, b, t) => a + (b - a) * t;
const suave = (a, b, x) => { const t = limita((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const novaTela = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
function sorteador(n) {
  return () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/* ---------- Onde as fotos aparecem: x, y (centro) e largura, em fração do quadro ---------- */
const LUGARES_DEITADO = [
  [.13, .10, .21], [.36, .05, .19], [.63, .06, .18], [.87, .10, .21], [.03, .33, .18], [.23, .25, .15], [.75, .24, .15],
  [.96, .32, .17], [.11, .53, .19], [.27, .56, .14], [.72, .42, .14], [.87, .45, .16], [.06, .76, .20], [.25, .81, .20],
  [.39, .97, .16], [.63, .97, .19], [.74, .68, .18], [.92, .73, .20], [.94, .95, .18], [.08, .97, .18]
];
const LUGARES_EM_PE = [
  [.18, .05, .40], [.60, .04, .36], [.95, .10, .34], [.08, .15, .32], [.43, .14, .34], [.80, .19, .36], [.24, .25, .34],
  [.94, .30, .30], [.06, .34, .30], [.90, .41, .26], [.10, .43, .24], [.08, .60, .28], [.92, .61, .30], [.14, .70, .34],
  [.87, .72, .32], [.20, .81, .38], [.82, .83, .38], [.06, .91, .32], [.52, .95, .40], [.92, .95, .34]
];
const ENTRADAS = [15, 15, 15, 15, 18, 18, 18, 18, 21, 21, 21, 24, 24, 24, 27, 27, 27, 31, 31, 58];

// Monta a lista de aparições: qual foto, em que lugar, de que quadro até que quadro.
function montarRoteiro(razao, nFotos, semente = 7) {
  const r = sorteador(semente), base = razao < .95 ? LUGARES_EM_PE : LUGARES_DEITADO;
  const cresce = razao < 1.2 && razao >= .95 ? 1.3 : 1, ordem = base.map((_, i) => i), lista = [];
  for (let i = ordem.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; }
  ordem.forEach((li, k) => {
    const [x, y, w] = base[li], fim = Math.round(205 + r() * 53);
    let f = ENTRADAS[k];
    while (f < fim - 14) {
      const f1 = Math.min(fim, Math.max(48, Math.round(f + 28 + r() * 46)));
      lista.push({ x: x + (r() - .5) * .03, y: y + (r() - .5) * .03, w: w * cresce * (.86 + r() * .3), f0: f, f1, ritmo: .032 + r() * .022, clarao: f < MARCAS.cor });
      f = f1 + (r() < .38 ? Math.round(6 + r() * 24) : 0);
    }
  });
  lista.sort((a, b) => a.f0 - b.f0);
  let prox = 0;
  lista.forEach((c, i) => {
    const naTela = new Set(lista.slice(0, i).filter(o => o.f1 > c.f0).map(o => o.foto));
    let n = 0;
    while (n < nFotos && naTela.has((prox + n) % nFotos)) n++;
    c.foto = (prox + (n < nFotos ? n : 0)) % nFotos;
    prox = c.foto + 1;
  });
  return lista;
}

/* ---------- Fotos com a borda derretida ---------- */
function ruido2(semente) {
  const r = sorteador(semente), g = Array.from({ length: 144 }, r), v = (x, y) => g[(y % 12) * 12 + x % 12];
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), a = suave(0, 1, x - X), b = suave(0, 1, y - Y);
    return mistura(mistura(v(X, Y), v(X + 1, Y), a), mistura(v(X, Y + 1), v(X + 1, Y + 1), a), b);
  };
}
function mascaraDerretida(razao, borda, semente) {
  const w = razao >= 1 ? 120 : Math.round(120 * razao), h = razao >= 1 ? Math.round(120 / razao) : 120, m = Math.min(w, h);
  const c = novaTela(w, h), x = c.getContext('2d'), d = x.createImageData(w, h), n = ruido2(semente), r = sorteador(semente + 99);
  const lados = [0, 0, 0, 0].map(() => m * mistura(.02, .62, borda) * (.45 + r() * .9) + 1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const q = Math.min((i + .5) / lados[0], (w - i - .5) / lados[1], (j + .5) / lados[2], (h - j - .5) / lados[3]);
    const nn = (n(i / m * 3.4, j / m * 3.4) * .75 + n(i / m * 7 + 3, j / m * 7 + 5) * .25) * borda * 1.05;
    d.data[(j * w + i) * 4 + 3] = 255 * suave(0, 1, q - nn);
  }
  x.putImageData(d, 0, 0);
  return c;
}
let _clarao;
function telaClarao() {
  if (_clarao) return _clarao;
  const c = novaTela(120, 80), x = c.getContext('2d'), d = x.createImageData(120, 80);
  for (let j = 0; j < 80; j++) for (let i = 0; i < 120; i++) {
    const k = (j * 120 + i) * 4;
    d.data[k] = d.data[k + 1] = d.data[k + 2] = 240;
    d.data[k + 3] = 255 * suave(0, 11, Math.min(i, 119 - i)) * suave(0, 11, Math.min(j, 79 - j));
  }
  x.putImageData(d, 0, 0);
  return _clarao = c;
}
// Recorta para uma proporção razoável e guarda uma cópia leve.
function prepararFoto(img, iw, ih) {
  const razao = limita(iw / ih, .78, 1.6), W = razao >= 1 ? 600 : 600 * razao, H = W / razao;
  const s = Math.max(W / iw, H / ih), c = novaTela(W, H), x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s);
  return { limpa: c, razao, pronta: null, borda: -1 };
}
function fotoDerretida(foto, i, borda) {
  if (foto.pronta && foto.borda === borda) return foto.pronta;
  const { width: w, height: h } = foto.limpa, c = foto.pronta || novaTela(w, h), x = c.getContext('2d');
  x.globalCompositeOperation = 'copy'; x.drawImage(foto.limpa, 0, 0);
  x.globalCompositeOperation = 'destination-in'; x.imageSmoothingQuality = 'high';
  x.drawImage(mascaraDerretida(foto.razao, borda, 31 + i * 17), 0, 0, w, h);
  foto.borda = borda;
  return foto.pronta = c;
}

/* ---------- Silhueta: diferença entre a cena vazia e a cena com a pessoa ---------- */
function calcularSilhueta(vazio, vw, vh, pessoa, pw, ph, sensibilidade = .5) {
  const w = 256, h = Math.max(1, Math.round(256 * ph / pw)), t = w * h;
  const pixels = (img, iw, ih) => {
    const meio = novaTela(w * 2, h * 2), a = meio.getContext('2d'), c = novaTela(w, h), x = c.getContext('2d', { willReadFrequently: true });
    const s = Math.max(w * 2 / iw, h * 2 / ih);
    a.imageSmoothingQuality = 'high'; a.drawImage(img, w - iw * s / 2, h - ih * s / 2, iw * s, ih * s);
    x.imageSmoothingQuality = 'high'; x.drawImage(meio, 0, 0, w, h);
    return x.getImageData(0, 0, w, h).data;
  };
  const A = pixels(vazio, vw, vh), B = pixels(pessoa, pw, ph), ganho = [1, 1, 1];
  // A câmera do celular muda a exposição sozinha quando alguém entra: compensa pela mediana.
  for (let c = 0; c < 3; c++) {
    const q = [];
    for (let i = 0; i < t; i += 3) if (A[i * 4 + c] > 14 && A[i * 4 + c] < 245) q.push(B[i * 4 + c] / A[i * 4 + c]);
    if (q.length > 50) { q.sort((a, b) => a - b); ganho[c] = limita(q[q.length >> 1], .6, 1.7); }
  }
  let D = new Float32Array(t);
  for (let i = 0; i < t; i++) for (let c = 0; c < 3; c++) D[i] += Math.abs(B[i * 4 + c] - Math.min(255, A[i * 4 + c] * ganho[c]));
  const borrar = (F, raio) => {
    const G = new Float32Array(t), R = new Float32Array(t);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -raio; k <= raio; k++) if (x + k >= 0 && x + k < w) { s += F[y * w + x + k]; n++; } G[y * w + x] = s / n; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -raio; k <= raio; k++) if (y + k >= 0 && y + k < h) { s += G[(y + k) * w + x]; n++; } R[y * w + x] = s / n; }
    return R;
  };
  D = borrar(D, 1);
  // Limiar de Otsu, ajustado pelo controle de sensibilidade.
  const hist = new Array(128).fill(0);
  for (const v of D) hist[Math.min(127, v / 3 | 0)]++;
  let soma = 0, sb = 0, nb = 0, melhor = -1, corte = 8;
  hist.forEach((n, i) => soma += i * n);
  hist.forEach((n, i) => { nb += n; if (!nb || nb === t) return; sb += i * n; const v = nb * (t - nb) * ((sb / nb - (soma - sb) / (t - nb)) ** 2); if (v > melhor) { melhor = v; corte = i; } });
  const limiar = limita(corte * 3, 14, 90) * mistura(1.7, .25, sensibilidade);
  let M = borrar(Float32Array.from(D, v => v > limiar ? 1 : 0), 3).map(v => v > .32 ? 1 : 0);
  // Fica com a maior mancha e com o que for grande o bastante perto dela.
  const rotulo = new Int32Array(t), areas = [0], fila = new Int32Array(t);
  const espalhar = (ini, valor, id) => {
    let a = 0, b = 0; fila[b++] = ini; rotulo[ini] = id;
    while (a < b) { const p = fila[a++], x = p % w; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < t && !rotulo[q] && M[q] === valor) { rotulo[q] = id; fila[b++] = q; } }
    return b;
  };
  for (let i = 0; i < t; i++) if (M[i] && !rotulo[i]) areas.push(espalhar(i, 1, areas.length));
  const maior = Math.max(...areas);
  M = M.map((v, i) => v && areas[rotulo[i]] > maior * .22 ? 1 : 0);
  // Tapa buracos: fundo que não encosta na borda vira pessoa.
  rotulo.fill(0);
  for (let i = 0; i < t; i++) { const x = i % w; if ((x === 0 || x === w - 1 || i < w || i >= t - w) && !M[i] && !rotulo[i]) espalhar(i, 0, 1); }
  M = M.map((v, i) => v || !rotulo[i] ? 1 : 0);
  const area = M.reduce((a, b) => a + b, 0) / t;
  M = borrar(borrar(M, 2), 1);
  const c = novaTela(w, h), x = c.getContext('2d'), d = x.createImageData(w, h);
  for (let i = 0; i < t; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = 255 * suave(.3, .75, M[i]); }
  x.putImageData(d, 0, 0);
  return { tela: c, area };
}
function pintarDeBranco(img, w, h) {
  const c = novaTela(w, h), x = c.getContext('2d');
  x.drawImage(img, 0, 0, w, h); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
  return c;
}

/* ---------- Texto largo e pesado, com as letras encostadas ---------- */
const ESTICA = 1.2, APERTO = -.062;
function larguraTexto(x, txt, s) { x.font = `900 ${s}px RetroLarga, "Archivo Black", Impact, sans-serif`; let w = 0; for (const c of txt) w += x.measureText(c).width + APERTO * s; return (w - APERTO * s) * ESTICA; }
function escrever(x, txt, cx, base, s, esconder) {
  const w = larguraTexto(x, txt, s); let p = 0, i = 0;
  x.save(); x.translate(cx - w / 2, base); x.scale(ESTICA, 1); x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  for (const c of txt) { if (!esconder || !esconder(i)) x.fillText(c, p, 0); p += x.measureText(c).width + APERTO * s; i++; }
  x.restore();
}

/* ---------- Acabamento em WebGL: preto e branco, negativo, lente e granulado ---------- */
const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;varying vec2 v;uniform sampler2D s;uniform float cor,neg,asp,tempo,claro,lente;
float acaso(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 c=v-.5;float r=length(c*vec2(asp,1.))/length(vec2(asp,1.)*.5);float k=pow(r,3.6)*lente;
  vec3 x=vec3(0.),n=vec3(0.);
  for(int i=0;i<9;i++){float a=float(i)/8.;vec3 w=vec3(smoothstep(.35,1.,a),1.-abs(a-.5)*2.,smoothstep(.65,0.,a))+.04;
    x+=texture2D(s,.5+c*(1.-k*.045*(a-.35))).rgb*w;n+=w;}
  x/=n;x*=claro;
  float l=dot(x,vec3(.3,.59,.11));
  vec3 g=mix(x*vec3(.90,1.02,1.05)+vec3(.0,.006,.010),x*vec3(1.03,1.,.96),smoothstep(.05,.55,l));
  g=mix(vec3(dot(g,vec3(.3,.59,.11))),g,1.08);
  float pb=pow(l,1.12)*.86;
  x=mix(vec3(pb),g,cor);
  x=mix(x,mix(vec3(.725,.885,.885),vec3(.05,.08,.09),smoothstep(.0,.8,pb*1.25)),neg);
  x*=1.-(1.-neg)*.42*pow(r,2.4);
  x+=(acaso(v*vec2(913.,717.)+tempo)-.5)*.035;
  gl_FragColor=vec4(x,1.);}`;
class Acabamento {
  constructor(w, h) {
    this.tela = novaTela(w, h);
    const g = this.gl = this.tela.getContext('webgl', { preserveDrawingBuffer: true, alpha: false, antialias: false });
    if (!g) return;
    const prog = g.createProgram();
    for (const [tipo, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]]) { const s = g.createShader(tipo); g.shaderSource(s, src); g.compileShader(s); g.attachShader(prog, s); }
    g.linkProgram(prog);
    if (!g.getProgramParameter(prog, g.LINK_STATUS)) { this.gl = null; return; }
    g.useProgram(prog);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const p = g.getAttribLocation(prog, 'p'); g.enableVertexAttribArray(p); g.vertexAttribPointer(p, 2, g.FLOAT, false, 0, 0);
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    for (const [a, b] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, a, b);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.viewport(0, 0, w, h);
    this.u = {}; for (const n of ['cor', 'neg', 'asp', 'tempo', 'claro', 'lente']) this.u[n] = g.getUniformLocation(prog, n);
  }
  aplicar(origem, v) {
    const g = this.gl;
    if (!g || g.isContextLost()) { // Sem WebGL: só preto e branco e negativo, em 2D.
      const x = origem.getContext('2d'), { width: w, height: h } = origem;
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
      if (!v.cor) { x.globalCompositeOperation = 'saturation'; x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); }
      if (v.neg) { x.globalCompositeOperation = 'difference'; x.fillStyle = '#c4e6e6'; x.fillRect(0, 0, w, h); }
      x.restore(); return origem;
    }
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, origem);
    for (const n in v) g.uniform1f(this.u[n], v[n]);
    g.drawArrays(g.TRIANGLES, 0, 3);
    return this.tela;
  }
  soltar() { this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
}

/* ---------- O filme ---------- */
// P = { cena, fotos, roteiro, textos: [topo1, ano1, topo2, ano2], ajustes: { zoom, borda, brilho } }
// cena.desenhar(ctx, W, H, quadro, 'vazio' | 'pessoa' | 'silhueta') cuida do cenário, do exemplo ou o do usuário.
class Filme {
  constructor(W, H) {
    this.W = W; this.H = H;
    this.palco = novaTela(W, H); this.px = this.palco.getContext('2d');
    this.saida = novaTela(W, H); this.sx = this.saida.getContext('2d');
    this.fim = new Acabamento(W, H);
  }
  camera(x, f, zoom) {
    const u = limita(f / (QUADROS - 1)), z = 1 + (zoom - 1) * (1 - (1 - u) ** 1.5), cx = this.W / 2, cy = this.H * .47;
    x.setTransform(z, 0, 0, z, cx - cx * z, cy - cy * z);
  }
  desenhar(f, P) {
    const { W, H, px, sx } = this, { cena, ajustes: a } = P, m = MARCAS;
    f = limita(Math.floor(f), 0, QUADROS - 1);
    const temSilhueta = cena.temSilhueta(f), branca = temSilhueta && m.branca.includes(f), vazio = temSilhueta && (m.vazio.includes(f) || (branca && f < 20)), cor = f >= m.cor;
    px.setTransform(1, 0, 0, 1, 0, 0); px.globalAlpha = 1; px.fillStyle = '#000'; px.fillRect(0, 0, W, H);
    px.imageSmoothingQuality = 'high';
    this.camera(px, f, a.zoom);
    cena.desenhar(px, W, H, f, vazio ? 'vazio' : 'pessoa');
    px.setTransform(1, 0, 0, 1, 0, 0);
    if (P.fotos.length) for (const c of P.roteiro) {
      if (f < c.f0 || f >= c.f1) continue;
      const foto = P.fotos[c.foto % P.fotos.length], idade = f - c.f0, k = Math.exp(c.ritmo * (idade / FPS - .4));
      const area = c.w * W * (foto.razao >= 1 ? 1 : .8), w = area * Math.sqrt(Math.max(foto.razao, .8) / 1.33) * k, h = w / foto.razao;
      const cx = W / 2 + (c.x - .5) * W * k, cy = H / 2 + (c.y - .5) * H * k;
      px.globalAlpha = cor ? 1 : .72 * suave(0, 5, idade);
      if (px.globalAlpha) px.drawImage(fotoDerretida(foto, c.foto, a.borda), cx - w / 2, cy - h / 2, w, h);
      if (c.clarao && idade < 9) { px.globalAlpha = [.96, .84, .62, .46, .34, .24, .15, .08, .03][idade]; px.drawImage(telaClarao(), cx - w / 2, cy - h * .4, w, h * .8); }
    }
    px.globalAlpha = 1;
    const tela = this.fim.aplicar(this.palco, { cor: cor ? 1 : 0, neg: m.negativo.includes(f) ? 1 : 0, asp: W / H, tempo: f % 61 * .37, claro: a.brilho, lente: 1 });
    sx.setTransform(1, 0, 0, 1, 0, 0); sx.globalAlpha = 1; sx.drawImage(tela, 0, 0, W, H);
    if (f >= m.texto) this.textos(f, P);
    if (branca) { this.camera(sx, f, a.zoom); sx.globalAlpha = f < 20 ? .84 : 1; cena.desenhar(sx, W, H, f, 'silhueta'); sx.setTransform(1, 0, 0, 1, 0, 0); sx.globalAlpha = 1; }
    return this.saida;
  }
  textos(f, P) {
    const { W, H, sx: x } = this, m = MARCAS, [topo1, ano1, topo2, ano2] = P.textos, razao = W / H;
    const alvo = W * (razao > 1.2 ? .275 : razao > .95 ? .42 : .60), cresce = 1 + .085 * limita((f - m.texto) / (QUADROS - m.texto));
    const tamanho = txt => { const s = 100 * alvo / larguraTexto(x, '2026', 100), w = larguraTexto(x, txt || ' ', s); return s * Math.min(1, W * .8 / w) * cresce; };
    const novo = f >= m.anoNovo, grande = novo ? ano2 : ano1, pequeno = novo ? topo2 : topo1, falha = m.falha.includes(f);
    const s = tamanho(grande), sp = Math.min(tamanho('2026') * .3, 100 * W * .8 / larguraTexto(x, pequeno || ' ', 100)), base = H * .497 + s * .343;
    x.fillStyle = '#fff'; x.globalAlpha = 1;
    // Na virada, pisca só a letra que mudou de um ano para o outro.
    const A = [...ano1], B = [...ano2], muda = B.map((c, i) => c !== A[i]), pisca = falha && A.length === B.length && muda.some(v => !v);
    escrever(x, grande, W / 2, base, s, pisca ? i => muda[i] : null);
    if (pequeno && !falha && (novo || f >= m.obrigado)) {
      x.globalAlpha = novo ? 1 : 1 - limita((f - m.somem) / 64);
      escrever(x, pequeno, W / 2, base - s * .686 - sp * .42, sp);
      x.globalAlpha = 1;
    }
  }
  soltar() { this.fim.soltar(); }
}
