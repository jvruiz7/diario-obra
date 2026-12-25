// Som do template: batidas nos mesmos tempos do vídeo (1,33 s, 4,0 s e 9,27 s), feitas em código.
const Trilha = (() => {
  const TAXA = 44100, no = f => f / FPS, V1 = no(MARCAS.cor), V2 = no(MARCAS.obrigado), V3 = no(MARCAS.anoNovo);
  const nota = n => 440 * 2 ** ((n - 69) / 12);
  function ferramentas(ac, saida) {
    const chiado = ac.createBuffer(1, TAXA * 2, TAXA), d = chiado.getChannelData(0), r = sorteador(3);
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    const envelope = (t, vol, ataque, dur) => { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(saida); return g; };
    const F = {
      tom(t, f0, f1, dur, vol, tipo = 'sine', ataque = .003, corte = 0) {
        const o = ac.createOscillator(); o.type = tipo; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * .5);
        let g = envelope(t, vol, ataque, dur); if (corte) { const b = ac.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = corte; b.connect(g); g = b; }
        o.connect(g); o.start(t); o.stop(t + dur + .05);
      },
      sopro(t, dur, vol, f0, f1, tipo = 'bandpass', q = 1, ataque = .002) {
        const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = chiado; s.loop = true; b.type = tipo; b.Q.value = q;
        b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); s.connect(b); b.connect(envelope(t, vol, ataque, dur)); s.start(t, (t * 7) % 1.5); s.stop(t + dur + .05);
      },
      subida(t0, t1, vol) {
        const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = chiado; s.loop = true; b.type = 'bandpass'; b.Q.value = 1.4;
        b.frequency.setValueAtTime(300, t0); b.frequency.exponentialRampToValueAtTime(6500, t1); g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t1 - .02); g.gain.linearRampToValueAtTime(0, t1 + .01);
        s.connect(b); b.connect(g); g.connect(saida); s.start(t0); s.stop(t1 + .05);
      },
      impacto(t, forca) { F.tom(t, 130, 36, 1.5, .85 * forca, 'sine', .002); F.tom(t, 62, 40, 2.2, .3 * forca, 'triangle', .004, 300); F.sopro(t, .5, .5 * forca, 3500, 180, 'lowpass', .6); F.sopro(t, 1.6, .10 * forca, 7000, 2500, 'highpass', .5); }
    };
    return F;
  }
  function efeitos(F) {
    for (const f of [7, 10, 12]) { F.sopro(no(f), .06, .5, 2600, 1800, 'bandpass', 2); F.tom(no(f), 1900, 900, .05, .12, 'square'); }
    [...new Set(ENTRADAS)].filter(f => f < 35).forEach((f, i) => { F.sopro(no(f), .09, .34, 1500 + i * 420, 900 + i * 260, 'bandpass', 1.6); F.tom(no(f), 160 + i * 14, 80, .1, .22); });
    F.subida(no(12), no(35), .34);
    for (const f of [35, 38]) { F.sopro(no(f), .08, .55, 5200, 2400, 'highpass', 1); F.tom(no(f), 2400, 300, .08, .1, 'sawtooth'); }
    F.impacto(V1, 1); F.sopro(no(120), .07, .4, 2600, 1500); F.sopro(no(122), .07, .4, 2600, 1500); F.impacto(V2, .72);
    F.subida(no(228), V3, .42); F.impacto(V3, 1.1);
    for (const f of MARCAS.falha) F.sopro(no(f), .035, .4, 5200, 3600, 'bandpass', 3);
  }
  function musica(F) {
    const compasso = (V2 - V1), tempo = compasso / 4; // 90 batidas por minuto: os compassos caem nas viradas
    const acordes = [[53, 57, 60, 64], [57, 60, 64, 67], [55, 59, 62, 67], [48, 55, 60, 64], [53, 57, 60, 67]];
    F.tom(0, 55, 55, 1.4, .16, 'triangle', .5, 260);
    acordes.forEach((ac, c) => {
      const t = V1 + c * compasso, cheio = c >= 3;
      if (t > DUR) return;
      ac.forEach((n, i) => { F.tom(t, nota(n), nota(n), compasso * 1.15, .055, 'sawtooth', .08 + i * .02, cheio ? 1700 : 1050); F.tom(t, nota(n) * 1.005, nota(n) * 1.005, compasso * 1.15, .045, 'sawtooth', .1, cheio ? 1700 : 1050); });
      F.tom(t, nota(ac[0] - 12), nota(ac[0] - 12), compasso, .2, 'triangle', .01, 420);
      for (let b = 0; b < 8; b++) {
        const q = t + b * tempo / 2; if (q > 12.4) break;
        F.tom(q, nota(ac[(b * 3) % 4] + 12), nota(ac[(b * 3) % 4] + 12), .5, .075, 'triangle', .004);
        const calmo = c === 2 && b > 3;
        if (!calmo && b % 2 === 0 && (b || c === 1 || c === 2)) F.tom(q, 120, 44, .28, .5, 'sine', .002);
        if (!calmo && c < 4) F.sopro(q + tempo / 4, .05, .07, 8000, 6500, 'highpass', .7);
        if (!calmo && b % 4 === 2) F.sopro(q, .16, .22, 1900, 1300, 'bandpass', .8);
      }
    });
  }
  // Junta música (a da pessoa ou a de exemplo) e efeitos num só trecho de 13,43 s.
  async function montar({ musicaPropria, inicio = 0, volume = 1, exemplo = true, comEfeitos = true }) {
    const Ac = window.OfflineAudioContext || window.webkitOfflineAudioContext, ac = new Ac(2, Math.ceil(DUR * TAXA), TAXA);
    const mestre = ac.createGain(), freio = ac.createDynamicsCompressor(); freio.threshold.value = -9; freio.ratio.value = 8; freio.attack.value = .003; freio.release.value = .18;
    mestre.gain.setValueAtTime(1, 0); mestre.gain.setValueAtTime(1, DUR - 1); mestre.gain.linearRampToValueAtTime(0, DUR - .02);
    freio.connect(mestre); mestre.connect(ac.destination);
    const F = ferramentas(ac, freio);
    if (musicaPropria) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = musicaPropria; g.gain.value = volume; s.connect(g); g.connect(freio); s.start(0, Math.min(inicio, Math.max(0, musicaPropria.duration - .5))); }
    else if (exemplo) musica(F);
    if (comEfeitos) efeitos(F);
    return ac.startRendering();
  }
  return { montar, TAXA };
})();
