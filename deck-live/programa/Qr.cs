using System;
using System.Collections.Generic;
using System.Text;

namespace DeckDaLive
{
    // QR code versão 3, correção M: 29 x 29, até 42 letras. O endereço do deck tem no máximo 39.
    public static class Qr
    {
        public const int Lado = 29; const int Dados = 44, Correcao = 26;

        public static bool[,] Faz(string texto)
        {
            byte[] t = Encoding.ASCII.GetBytes(texto); if (t.Length > 42) throw new ArgumentException("texto longo demais para o QR code");
            var bits = new List<bool>(); void Poe(int v, int n) { for (int i = n - 1; i >= 0; i--) bits.Add((v >> i & 1) == 1); }
            Poe(4, 4); Poe(t.Length, 8); foreach (byte b in t) Poe(b, 8);
            for (int i = 0; i < 4 && bits.Count < Dados * 8; i++) bits.Add(false);
            while (bits.Count % 8 != 0) bits.Add(false);
            for (int i = 0; bits.Count < Dados * 8; i++) Poe(i % 2 == 0 ? 0xEC : 0x11, 8);
            var d = new byte[Dados]; for (int i = 0; i < bits.Count; i++) if (bits[i]) d[i / 8] |= (byte)(0x80 >> i % 8);
            foreach (byte b in Resto(d)) Poe(b, 8);

            var m = new bool[Lado, Lado]; var fixo = new bool[Lado, Lado];   // [y, x]
            void F(int x, int y, bool v) { if (x < 0 || y < 0 || x >= Lado || y >= Lado) return; m[y, x] = v; fixo[y, x] = true; }
            for (int i = 0; i < Lado; i++) { F(6, i, i % 2 == 0); F(i, 6, i % 2 == 0); }
            foreach (var c in new[] { new[] { 3, 3 }, new[] { Lado - 4, 3 }, new[] { 3, Lado - 4 } })
                for (int y = -4; y <= 4; y++) for (int x = -4; x <= 4; x++) { int r = Math.Max(Math.Abs(x), Math.Abs(y)); F(c[0] + x, c[1] + y, r != 2 && r != 4); }
            for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) F(22 + x, 22 + y, Math.Max(Math.Abs(x), Math.Abs(y)) != 1);
            Formato(F, 0);
            int k = 0;
            for (int dir = Lado - 1; dir >= 1; dir -= 2)
            {
                if (dir == 6) dir = 5;
                for (int v = 0; v < Lado; v++) for (int j = 0; j < 2; j++)
                {
                    int x = dir - j, y = ((dir + 1) & 2) == 0 ? Lado - 1 - v : v;
                    if (!fixo[y, x]) { m[y, x] = k < bits.Count && bits[k]; k++; }
                }
            }
            int melhor = 0, menor = int.MaxValue;
            for (int i = 0; i < 8; i++) { Mascara(m, fixo, i); Formato(F, i); int p = Pena(m); if (p < menor) { menor = p; melhor = i; } Mascara(m, fixo, i); }
            Mascara(m, fixo, melhor); Formato(F, melhor);
            return m;
        }

        static int Vezes(int a, int b) { int r = 0; for (int i = 7; i >= 0; i--) { r = r << 1 ^ (r >> 7) * 0x11D; r ^= (b >> i & 1) * a; } return r; }
        static byte[] Resto(byte[] d)
        {
            var g = new int[Correcao]; g[Correcao - 1] = 1; int raiz = 1;
            for (int i = 0; i < Correcao; i++) { for (int j = 0; j < Correcao; j++) { g[j] = Vezes(g[j], raiz); if (j + 1 < Correcao) g[j] ^= g[j + 1]; } raiz = Vezes(raiz, 2); }
            var r = new byte[Correcao];
            foreach (byte b in d) { int f = b ^ r[0]; Array.Copy(r, 1, r, 0, Correcao - 1); r[Correcao - 1] = 0; for (int i = 0; i < Correcao; i++) r[i] ^= (byte)Vezes(g[i], f); }
            return r;
        }
        static void Formato(Action<int, int, bool> f, int mascara)
        {
            int resto = mascara; for (int i = 0; i < 10; i++) resto = resto << 1 ^ (resto >> 9) * 0x537;
            int v = (mascara << 10 | resto) ^ 0x5412; bool B(int i) => (v >> i & 1) == 1;
            for (int i = 0; i <= 5; i++) f(8, i, B(i));
            f(8, 7, B(6)); f(8, 8, B(7)); f(7, 8, B(8)); for (int i = 9; i < 15; i++) f(14 - i, 8, B(i));
            for (int i = 0; i < 8; i++) f(Lado - 1 - i, 8, B(i));
            for (int i = 8; i < 15; i++) f(8, Lado - 15 + i, B(i));
            f(8, Lado - 8, true);
        }
        static void Mascara(bool[,] m, bool[,] fixo, int n)
        {
            for (int y = 0; y < Lado; y++) for (int x = 0; x < Lado; x++)
            {
                if (fixo[y, x]) continue;
                bool v = n switch { 0 => (x + y) % 2 == 0, 1 => y % 2 == 0, 2 => x % 3 == 0, 3 => (x + y) % 3 == 0, 4 => (x / 3 + y / 2) % 2 == 0, 5 => x * y % 2 + x * y % 3 == 0, 6 => (x * y % 2 + x * y % 3) % 2 == 0, _ => ((x + y) % 2 + x * y % 3) % 2 == 0 };
                m[y, x] ^= v;
            }
        }
        // quanto menor, mais fácil para a câmera
        static int Pena(bool[,] m)
        {
            int p = 0, pretos = 0;
            for (int deitado = 0; deitado < 2; deitado++) for (int a = 0; a < Lado; a++)
            {
                bool V(int b) => deitado == 0 ? m[a, b] : m[b, a]; int corrida = 1, janela = 0;
                for (int b = 0; b < Lado; b++)
                {
                    if (b > 0 && V(b) == V(b - 1)) { corrida++; if (corrida == 5) p += 3; else if (corrida > 5) p++; } else corrida = 1;
                    janela = (janela << 1 | (V(b) ? 1 : 0)) & 0x7FF; if (b >= 10 && (janela == 0x5D0 || janela == 0x05D)) p += 40;
                }
            }
            for (int y = 0; y < Lado; y++) for (int x = 0; x < Lado; x++)
            {
                if (m[y, x]) pretos++;
                if (x > 0 && y > 0 && m[y, x] == m[y - 1, x] && m[y, x] == m[y, x - 1] && m[y, x] == m[y - 1, x - 1]) p += 3;
            }
            return p + Math.Abs(pretos * 20 - Lado * Lado * 10) / (Lado * Lado) * 10;
        }
    }
}
