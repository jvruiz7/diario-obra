"""Desenha os seis sons do deck por conta (ondas e ruído), sem usar gravação de ninguém. Uso: python3 sons.py PASTA"""
import sys, wave, os
import numpy as np
R = 44100; rng = np.random.default_rng(7)
T = lambda s: np.arange(int(R * s)) / R
env = lambda t, a, d: np.clip(t / a, 0, 1) * np.exp(-t / d)
def serra(f, t, n=14):
    fase = 2 * np.pi * np.cumsum(np.broadcast_to(f, t.shape)) / R
    return sum(np.sin(k * fase) / k for k in range(1, n)) * .6
def baixa(x, fc):  # filtro simples, sem os agudos
    F = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / R); return np.fft.irfft(F / (1 + (q / fc) ** 4), len(x))
def alta(x, fc):
    F = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / R); return np.fft.irfft(F * (q / fc) ** 4 / (1 + (q / fc) ** 4), len(x))
def junta(total, *p):
    o = np.zeros(int(R * total))
    for ini, x in p: i = int(R * ini); x = x[:len(o) - i]; o[i:i + len(x)] += x
    return o
def eco(x, d=.03, g=.35, n=5):
    o = np.concatenate([x, np.zeros(int(R * d * n * 2))])
    for k in range(1, n): i = int(R * d * k * (1 + .13 * k)); o[i:i + len(x)] += x * g ** k * (1 if k % 2 else -1)
    return o
def buzina():
    def toque(s):
        t = T(s); f = 466 * (1 + .05 * np.exp(-t / .03)) * (1 - .06 * np.clip((t - s + .12) / .12, 0, 1)); x = sum(serra(f * k, t, 18) for k in (1, 1.004, .5, 1.26)) / 3
        return np.tanh(2.2 * x) * np.clip(t / .008, 0, 1) * np.clip((s - t) / .05, 0, 1)
    return eco(junta(1.75, (0, toque(.15)), (.21, toque(.15)), (.42, toque(.15)), (.66, toque(.95))))
def tambor():
    def tom(f, d): t = T(d); return np.sin(2 * np.pi * np.cumsum(f * (1 + .7 * np.exp(-t / .03))) / R) * env(t, .002, d / 4) + .25 * baixa(rng.normal(size=len(t)), 2500) * np.exp(-t / .02)
    t = T(1.5); prato = alta(rng.normal(size=len(t)), 5200) * env(t, .002, .33) * .8
    caixa = alta(rng.normal(size=len(T(.3))), 1500) * np.exp(-T(.3) / .05) * .5
    return eco(junta(1.95, (0, tom(190, .4)), (.17, tom(130, .45)), (.17, caixa), (.44, prato), (.44, tom(75, .5))), .025, .25, 4)
def acertou():
    n = lambda f, d: (np.sin(2 * np.pi * f * T(d)) + .35 * np.sin(4 * np.pi * f * T(d)) + .15 * np.sin(6 * np.pi * f * T(d))) * env(T(d), .004, d / 4)
    return eco(junta(1.5, (0, n(784, .5)), (.1, n(1047, .6)), (.2, n(1319, .7)), (.32, n(1568, 1.15))), .04, .3)
def errou():
    b = lambda s: np.tanh(1.6 * (serra(139, T(s)) + serra(147, T(s)))) * np.clip(T(s) / .006, 0, 1) * np.clip((s - T(s)) / .02, 0, 1)
    return junta(.95, (0, b(.2)), (.29, b(.58)))
def grilo():
    t = T(.3); c = np.sin(2 * np.pi * 4350 * t) * (np.maximum(0, np.sin(2 * np.pi * 27 * t)) ** 2) * np.sin(np.pi * t / .3) ** .6 + .3 * np.sin(2 * np.pi * 4720 * t) * (np.maximum(0, np.sin(2 * np.pi * 27 * t)) ** 3) * np.sin(np.pi * t / .3)
    return junta(3.2, *[(i, c * k) for i, k in ((.1, 1), (.5, .9), (1.25, 1), (1.65, .85), (2.45, .75))]) * .6
def suspense():
    def g(f, s): t = T(s); return (np.tanh(1.4 * baixa(serra(f, t, 20) + serra(f * 1.005, t, 20) + serra(f / 2, t, 20), 1300)) + .6 * np.sin(2 * np.pi * 52 * t) * np.exp(-t / .15)) * np.clip(t / .015, 0, 1) * np.exp(-t / (s * .5))
    return eco(junta(3.1, (0, g(147, .5)), (.48, g(147, .5)), (.96, g(110, 2.1) + .7 * g(117, 2.1))), .06, .45, 6)
if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    for f in (buzina, tambor, acertou, errou, grilo, suspense):
        x = f(); x = x / np.abs(x).max() * .8; m = int(R * .03); x[-m:] *= np.linspace(1, 0, m)
        x = x / max(1e-9, np.sqrt((x[np.abs(x) > .02] ** 2).mean())) * .16; x = np.tanh(x * 1.1) * .9   # todos com o mesmo volume para o ouvido
        with wave.open(os.path.join(sys.argv[1], f.__name__ + '.wav'), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((x * 32767).astype('<i2').tobytes())
        print(f'{f.__name__}: {len(x) / R:.2f} s, pico {np.abs(x).max():.2f}')
