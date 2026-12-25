// Servidor do Deck da Live: atende o tablet na rede e conversa com o OBS.
// Vai dentro do programa (pasta programa) e tambem compila com o C# 5 que ja vem no Windows (deck.ps1), por isso nada de sintaxe nova.
// So ASCII aqui dentro: as mensagens para a pessoa ficam na tela.html e no deck.ps1.
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace DeckDaLive
{
    // ---------------------------------------------------------------- JSON
    public class JsonErro : Exception { public JsonErro(string m) : base(m) { } }

    public static class Json
    {
        public static object Le(string t)
        {
            int i = 0; object v = Valor(t, ref i, 0); Espaco(t, ref i);
            if (i != t.Length) throw new JsonErro("sobrou texto");
            return v;
        }
        static void Espaco(string t, ref int i) { while (i < t.Length && (t[i] == ' ' || t[i] == '\n' || t[i] == '\r' || t[i] == '\t')) i++; }
        static object Valor(string t, ref int i, int fundo)
        {
            if (fundo > 60) throw new JsonErro("fundo demais");
            Espaco(t, ref i);
            if (i >= t.Length) throw new JsonErro("acabou");
            char c = t[i];
            if (c == '{')
            {
                Dictionary<string, object> o = new Dictionary<string, object>(); i++; Espaco(t, ref i);
                if (i < t.Length && t[i] == '}') { i++; return o; }
                while (true)
                {
                    Espaco(t, ref i); if (i >= t.Length || t[i] != '"') throw new JsonErro("chave");
                    string k = Texto(t, ref i); Espaco(t, ref i);
                    if (i >= t.Length || t[i] != ':') throw new JsonErro("dois pontos"); i++;
                    o[k] = Valor(t, ref i, fundo + 1); Espaco(t, ref i);
                    if (i >= t.Length) throw new JsonErro("acabou");
                    if (t[i] == ',') { i++; continue; }
                    if (t[i] == '}') { i++; return o; }
                    throw new JsonErro("objeto");
                }
            }
            if (c == '[')
            {
                List<object> l = new List<object>(); i++; Espaco(t, ref i);
                if (i < t.Length && t[i] == ']') { i++; return l; }
                while (true)
                {
                    l.Add(Valor(t, ref i, fundo + 1)); Espaco(t, ref i);
                    if (i >= t.Length) throw new JsonErro("acabou");
                    if (t[i] == ',') { i++; continue; }
                    if (t[i] == ']') { i++; return l; }
                    throw new JsonErro("lista");
                }
            }
            if (c == '"') return Texto(t, ref i);
            if (Igual(t, i, "true")) { i += 4; return true; }
            if (Igual(t, i, "false")) { i += 5; return false; }
            if (Igual(t, i, "null")) { i += 4; return null; }
            int de = i; while (i < t.Length && "+-0123456789.eE".IndexOf(t[i]) >= 0) i++;
            string n = t.Substring(de, i - de); long inteiro; double real;
            if (long.TryParse(n, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out inteiro)) return inteiro;
            if (n.Length > 0 && double.TryParse(n, NumberStyles.Float, CultureInfo.InvariantCulture, out real)) return real;
            throw new JsonErro("valor");
        }
        static bool Igual(string t, int i, string p) { return string.CompareOrdinal(t, i, p, 0, p.Length) == 0; }
        static string Texto(string t, ref int i)
        {
            StringBuilder s = new StringBuilder(); i++;
            while (true)
            {
                if (i >= t.Length) throw new JsonErro("texto aberto");
                char c = t[i++];
                if (c == '"') return s.ToString();
                if (c != '\\') { s.Append(c); continue; }
                if (i >= t.Length) throw new JsonErro("texto aberto");
                c = t[i++];
                if (c == 'n') s.Append('\n'); else if (c == 't') s.Append('\t'); else if (c == 'r') s.Append('\r');
                else if (c == 'b') s.Append('\b'); else if (c == 'f') s.Append('\f');
                else if (c == 'u')
                {
                    int u; if (i + 4 > t.Length || !int.TryParse(t.Substring(i, 4), NumberStyles.AllowHexSpecifier, CultureInfo.InvariantCulture, out u)) throw new JsonErro("unicode");
                    s.Append((char)u); i += 4;
                }
                else if (c == '"' || c == '\\' || c == '/') s.Append(c); else throw new JsonErro("escape");
            }
        }
        public static string Escreve(object v) { StringBuilder s = new StringBuilder(); Poe(s, v); return s.ToString(); }
        static void Poe(StringBuilder s, object v)
        {
            if (v == null) { s.Append("null"); return; }
            string t = v as string; if (t != null) { PoeTexto(s, t); return; }
            if (v is bool) { s.Append((bool)v ? "true" : "false"); return; }
            IDictionary<string, object> o = v as IDictionary<string, object>;
            if (o != null)
            {
                s.Append('{'); bool a = true;
                foreach (KeyValuePair<string, object> p in o) { if (!a) s.Append(','); a = false; PoeTexto(s, p.Key); s.Append(':'); Poe(s, p.Value); }
                s.Append('}'); return;
            }
            if (v is double) { double d = (double)v; s.Append(double.IsNaN(d) || double.IsInfinity(d) ? "null" : d.ToString("R", CultureInfo.InvariantCulture)); return; }
            System.Collections.IEnumerable l = v as System.Collections.IEnumerable;
            if (l != null) { s.Append('['); bool a = true; foreach (object x in l) { if (!a) s.Append(','); a = false; Poe(s, x); } s.Append(']'); return; }
            s.Append(Convert.ToString(v, CultureInfo.InvariantCulture));
        }
        static void PoeTexto(StringBuilder s, string t)
        {
            s.Append('"');
            foreach (char c in t)
            {
                if (c == '"' || c == '\\') { s.Append('\\'); s.Append(c); }
                else if (c < ' ' || c == '\u2028' || c == '\u2029') s.Append("\\u").Append(((int)c).ToString("x4"));
                else s.Append(c);
            }
            s.Append('"');
        }
        public static Dictionary<string, object> Obj(params object[] p) { Dictionary<string, object> d = new Dictionary<string, object>(); for (int i = 0; i + 1 < p.Length; i += 2) d[(string)p[i]] = p[i + 1]; return d; }
        public static object Pega(object o, params string[] c) { foreach (string k in c) { Dictionary<string, object> d = o as Dictionary<string, object>; object v; if (d == null || !d.TryGetValue(k, out v)) return null; o = v; } return o; }
        public static string Txt(object o, params string[] c) { return Pega(o, c) as string ?? ""; }
    }

    // ---------------------------------------------------------------- teclado e som do Windows
    public static class Windows
    {
        [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
        [DllImport("winmm.dll", CharSet = CharSet.Unicode)] static extern int mciSendString(string cmd, StringBuilder ret, int n, IntPtr h);

        static readonly Dictionary<string, int> Nomes = new Dictionary<string, int> {
            {"ctrl",0x11},{"shift",0x10},{"alt",0x12},{"win",0x5B},{"enter",0x0D},{"esc",0x1B},{"tab",0x09},{"espaco",0x20},{"backspace",0x08},
            {"delete",0x2E},{"insert",0x2D},{"home",0x24},{"end",0x23},{"pageup",0x21},{"pagedown",0x22},{"cima",0x26},{"baixo",0x28},{"esquerda",0x25},{"direita",0x27},
            {"printscreen",0x2C},{"pause",0x13} };
        static readonly Dictionary<string, int> Midias = new Dictionary<string, int> { {"tocar",0xB3},{"proxima",0xB0},{"anterior",0xB1},{"mais",0xAF},{"menos",0xAE},{"mudo",0xAD} };

        // "ctrl+shift+m" -> codigos do Windows; null se alguma parte nao existe
        public static int[] Teclas(string t)
        {
            List<int> l = new List<int>();
            foreach (string parte in (t ?? "").ToLowerInvariant().Split('+'))
            {
                string p = parte.Trim(); int v, f;
                if (Nomes.TryGetValue(p, out v)) l.Add(v);
                else if (p.Length == 1 && ((p[0] >= 'a' && p[0] <= 'z') || (p[0] >= '0' && p[0] <= '9'))) l.Add(char.ToUpperInvariant(p[0]));
                else if (p.Length > 1 && p[0] == 'f' && int.TryParse(p.Substring(1), out f) && f >= 1 && f <= 24) l.Add(0x6F + f);
                else if (p.Length == 4 && p.StartsWith("num") && p[3] >= '0' && p[3] <= '9') l.Add(0x60 + (p[3] - '0'));
                else return null;
            }
            return l.Count == 0 || l.Count > 5 ? null : l.ToArray();
        }
        static uint Extra(int vk) { return (vk >= 0x21 && vk <= 0x2E) || vk == 0x5B || vk >= 0xAD && vk <= 0xB7 ? 1u : 0u; }
        public static void Aperta(int[] vks)
        {
            foreach (int k in vks) { keybd_event((byte)k, 0, Extra(k), UIntPtr.Zero); Thread.Sleep(12); }
            for (int i = vks.Length - 1; i >= 0; i--) keybd_event((byte)vks[i], 0, Extra(vks[i]) | 2u, UIntPtr.Zero);
        }
        public static bool Midia(string q) { int v; if (!Midias.TryGetValue(q ?? "", out v)) return false; Aperta(new int[] { v }); return true; }

        // o Windows exige que o som seja aberto e tocado pela mesma linha de execucao
        class Toque { public string Arquivo; public int Erro; public ManualResetEvent Pronto = new ManualResetEvent(false); }
        static BlockingCollection<Toque> fila;
        static readonly object trava = new object();
        public static bool EhWindows { get { return Environment.OSVersion.Platform == PlatformID.Win32NT; } }
        // devolve false se o Windows nao conseguiu tocar o arquivo
        public static bool Som(string arquivo)
        {
            lock (trava) { if (fila == null) { fila = new BlockingCollection<Toque>(); Thread t = new Thread(TocaFila); t.IsBackground = true; t.Start(); } }
            Toque q = new Toque(); q.Arquivo = arquivo; fila.Add(q);
            return !q.Pronto.WaitOne(1500) || q.Erro == 0;
        }
        static void TocaFila()
        {
            int n = 0;
            foreach (Toque q in fila.GetConsumingEnumerable())
            {
                string a = q.Arquivo;
                string nome = "deck" + (n++ % 6);   // ate seis sons por cima um do outro
                mciSendString("close " + nome, null, 0, IntPtr.Zero);
                string tipo = a.ToLowerInvariant().EndsWith(".wav") ? "waveaudio" : "mpegvideo";
                int e = mciSendString("open \"" + a + "\" type " + tipo + " alias " + nome, null, 0, IntPtr.Zero);
                if (e != 0) e = mciSendString("open \"" + a + "\" alias " + nome, null, 0, IntPtr.Zero);
                if (e == 0) e = mciSendString("play " + nome, null, 0, IntPtr.Zero);
                q.Erro = e; q.Pronto.Set();
            }
        }
    }

    // ---------------------------------------------------------------- servidor
    public class Servidor
    {
        // preenchidos por quem abre: o programa (.exe) ou o deck.ps1
        public string Pasta = "", Dados = "", ObsJson = "", ObsIni = "", PastaVideos = "", ProcessoObs = "obs64", Chave = "";
        public int Porta = 8787;
        public byte[] Tela, Icone; public string PastaSons;   // no programa vem de dentro dele; vazios, saem da Pasta
        // lidos por quem abre
        public bool ObsLigado, TabletVeio; public string Motivo = "procurando"; public int Tablets { get { return clientes.Count; } }
        public int TelasDeFora { get { int n = 0; foreach (Cliente c in clientes.Values) if (!c.Local) n++; return n; } }

        // so isto pode ser pedido ao OBS. A chave da live (GetStreamServiceSettings) fica de fora de proposito.
        static readonly HashSet<string> Permitidos = new HashSet<string> {
            "GetVersion","GetStats","GetSceneList","GetCurrentProgramScene","SetCurrentProgramScene","GetInputList","GetInputMute","SetInputMute","ToggleInputMute",
            "GetSceneItemList","GetGroupSceneItemList","SetSceneItemEnabled","GetSceneItemEnabled","GetSourceScreenshot",
            "GetStreamStatus","StartStream","StopStream","GetRecordStatus","StartRecord","StopRecord","GetReplayBufferStatus","SaveReplayBuffer" };

        class Cliente { public int Id; public bool Local; public BlockingCollection<string> Fila = new BlockingCollection<string>(600); }
        readonly ConcurrentDictionary<int, Cliente> clientes = new ConcurrentDictionary<int, Cliente>();
        readonly object travaObs = new object(), travaBotoes = new object(), travaErros = new object();
        int proximo; volatile bool vivo; TcpListener ouvido; ClientWebSocket obs; string musica = ""; string pastaMusica = "";
        int erros; DateTime errosDesde = DateTime.UtcNow;

        public void Liga()
        {
            if (PastaSons == null) PastaSons = Path.Combine(Pasta, "sons");
            vivo = true;
            ouvido = new TcpListener(IPAddress.Any, Porta); ouvido.Start(50);
            Linha(Atende); Linha(LacoObs); Linha(LacoMusica);
        }
        public void Desliga() { vivo = false; try { ouvido.Stop(); } catch { } try { if (obs != null) obs.Abort(); } catch { } }
        static void Linha(ThreadStart f) { Thread t = new Thread(f); t.IsBackground = true; t.Start(); }

        // enderecos desta maquina na rede de casa; primeiro as placas que tem saida para a internet
        public static string[] Enderecos()
        {
            List<string> bons = new List<string>(), outros = new List<string>();
            foreach (NetworkInterface n in NetworkInterface.GetAllNetworkInterfaces())
            {
                try
                {
                    if (n.OperationalStatus != OperationalStatus.Up || n.NetworkInterfaceType == NetworkInterfaceType.Loopback || n.NetworkInterfaceType == NetworkInterfaceType.Tunnel) continue;
                    IPInterfaceProperties p = n.GetIPProperties(); bool saida = false;
                    foreach (GatewayIPAddressInformation g in p.GatewayAddresses) if (g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any)) saida = true;
                    foreach (UnicastIPAddressInformation u in p.UnicastAddresses)
                    {
                        if (u.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                        string ip = u.Address.ToString(); if (ip.StartsWith("127.") || ip.StartsWith("169.254.")) continue;
                        (saida ? bons : outros).Add(ip);
                    }
                }
                catch { }
            }
            bons.AddRange(outros); if (bons.Count == 0) { string r = PelaRota(); if (r != "") bons.Add(r); } return bons.ToArray();
        }
        // se o Windows nao listou as placas: pergunta por qual endereco ele sairia. Em UDP isso nao manda nada pela rede
        static string PelaRota()
        {
            try { using (Socket s = new Socket(AddressFamily.InterNetwork, SocketType.Dgram, ProtocolType.Udp)) { s.Connect("192.0.2.1", 9); string ip = ((IPEndPoint)s.LocalEndPoint).Address.ToString(); return ip.StartsWith("127.") || ip.StartsWith("169.254.") || ip == "0.0.0.0" ? "" : ip; } }
            catch { return ""; }
        }

        // ------------------------------------------------------------ OBS
        bool LeObs(out string senha, out int porta, out bool ligado)
        {
            senha = ""; porta = 4455; ligado = false;
            try
            {
                if (File.Exists(ObsJson))
                {
                    object o = Json.Le(LeArquivo(ObsJson)); object p = Json.Pega(o, "server_port"), l = Json.Pega(o, "server_enabled");
                    senha = Json.Txt(o, "server_password"); if (p is long) porta = (int)(long)p; ligado = l is bool && (bool)l; return true;
                }
            }
            catch { }
            try
            {
                if (File.Exists(ObsIni))
                {
                    bool dentro = false, achou = false;
                    foreach (string linha in LeArquivo(ObsIni).Split('\n'))
                    {
                        string s = linha.Trim(); if (s.StartsWith("[")) { dentro = s == "[OBSWebSocket]"; if (dentro) achou = true; continue; }
                        int i = s.IndexOf('='); if (!dentro || i < 0) continue;
                        string k = s.Substring(0, i), v = s.Substring(i + 1);
                        if (k == "ServerPassword") senha = v; else if (k == "ServerPort") int.TryParse(v, out porta); else if (k == "ServerEnabled") ligado = v == "true";
                    }
                    return achou;
                }
            }
            catch { }
            return false;
        }
        static string LeArquivo(string a) { using (FileStream f = new FileStream(a, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) using (StreamReader r = new StreamReader(f, Encoding.UTF8)) return r.ReadToEnd().TrimStart('\uFEFF'); }
        bool ObsAberto() { try { return Process.GetProcessesByName(ProcessoObs).Length > 0; } catch { return false; } }

        void LacoObs()
        {
            while (vivo)
            {
                string motivo = "fechado";
                try
                {
                    string senha; int porta; bool ligado; LeObs(out senha, out porta, out ligado);
                    ClientWebSocket w = new ClientWebSocket(); w.Options.Proxy = null;   // o OBS esta neste computador
                    using (CancellationTokenSource t = new CancellationTokenSource(4000)) w.ConnectAsync(new Uri("ws://127.0.0.1:" + porta), t.Token).Wait();
                    obs = w; motivo = Conversa(w, senha);
                }
                catch { if (!ObsLigado) motivo = ObsAberto() ? "servidor" : "fechado"; }
                try { if (obs != null) obs.Dispose(); } catch { }
                obs = null; Estado(false, motivo);
                for (int i = 0; i < 15 && vivo; i++) Thread.Sleep(100);
            }
        }
        void Estado(bool ligado, string motivo)
        {
            if (ObsLigado == ligado && Motivo == motivo) return;
            ObsLigado = ligado; Motivo = motivo; Todos(Json.Obj("t", "obs", "ligado", ligado, "motivo", motivo));
        }
        string Conversa(ClientWebSocket w, string senha)
        {
            byte[] b = new byte[65536]; MemoryStream m = new MemoryStream();
            Dictionary<string, double[]> pico = new Dictionary<string, double[]>(); Stopwatch relogio = Stopwatch.StartNew(); bool caiu = false, tinhaSom = false;
            while (vivo && w.State == WebSocketState.Open)
            {
                WebSocketReceiveResult r;
                try { r = w.ReceiveAsync(new ArraySegment<byte>(b), CancellationToken.None).Result; } catch { caiu = true; break; }
                if (r.MessageType == WebSocketMessageType.Close) return (int)w.CloseStatus.GetValueOrDefault() == 4009 ? "senha" : "fechado";
                m.Write(b, 0, r.Count); if (!r.EndOfMessage) continue;
                object msg = Json.Le(Encoding.UTF8.GetString(m.ToArray())); m.SetLength(0);
                object op = Json.Pega(msg, "op"), d = Json.Pega(msg, "d"); int n = op is long ? (int)(long)op : -1;
                if (n == 0)
                {
                    Dictionary<string, object> id = Json.Obj("rpcVersion", 1L, "eventSubscriptions", 1791L | 65536L);
                    string desafio = Json.Txt(d, "authentication", "challenge"), sal = Json.Txt(d, "authentication", "salt");
                    if (desafio != "") id["authentication"] = Sha(Sha(senha + sal) + desafio);
                    Manda(w, Json.Escreve(Json.Obj("op", 1L, "d", id)));
                }
                else if (n == 2) Estado(true, "");
                else if (n == 5)
                {
                    string tipo = Json.Txt(d, "eventType");
                    if (tipo != "InputVolumeMeters") { Todos(Json.Obj("t", "ev", "tipo", tipo, "dados", Json.Pega(d, "eventData"))); continue; }
                    // o OBS manda o volume 20 vezes por segundo; o tablet recebe 7, com o maior valor do intervalo: [saindo, entrando]
                    List<object> ent = Json.Pega(d, "eventData", "inputs") as List<object>; if (ent == null) continue;
                    foreach (object x in ent)
                    {
                        string nome = Json.Txt(x, "inputName"); double[] p; if (!pico.TryGetValue(nome, out p)) pico[nome] = p = new double[2];
                        List<object> canais = Json.Pega(x, "inputLevelsMul") as List<object>; if (canais == null) continue;
                        foreach (object c in canais) { List<object> l = c as List<object>; if (l == null || l.Count < 3) continue; p[0] = Math.Max(p[0], Num(l[1])); p[1] = Math.Max(p[1], Num(l[2])); }
                    }
                    if (relogio.ElapsedMilliseconds < 140) continue;
                    relogio.Restart(); Dictionary<string, object> nv = new Dictionary<string, object>();
                    foreach (KeyValuePair<string, double[]> p in pico) if (p.Value[0] > 0.0005 || p.Value[1] > 0.0005) nv[p.Key] = new List<object> { Math.Round(p.Value[0], 3), Math.Round(p.Value[1], 3) };
                    pico.Clear(); if (nv.Count > 0 || tinhaSom) Todos(Json.Obj("t", "nivel", "n", nv)); tinhaSom = nv.Count > 0;
                }
                else if (n == 7)
                {
                    string[] q = Json.Txt(d, "requestId").Split('.'); int c; Cliente cli; if (q.Length != 2 || !int.TryParse(q[0], out c) || !clientes.TryGetValue(c, out cli)) continue;
                    Poe(cli, Json.Escreve(Json.Obj("t", "re", "id", q[1], "ok", Json.Pega(d, "requestStatus", "result"), "erro", Json.Txt(d, "requestStatus", "comment"), "dados", Json.Pega(d, "responseData"))));
                }
            }
            return caiu && w.CloseStatus.HasValue && (int)w.CloseStatus.Value == 4009 ? "senha" : "fechado";
        }
        static double Num(object o) { return o is double ? (double)o : o is long ? (double)(long)o : 0; }
        static string Sha(string s) { using (SHA256 h = SHA256.Create()) return Convert.ToBase64String(h.ComputeHash(Encoding.UTF8.GetBytes(s))); }
        void Manda(ClientWebSocket w, string t)
        {
            lock (travaObs) using (CancellationTokenSource c = new CancellationTokenSource(4000)) w.SendAsync(new ArraySegment<byte>(Encoding.UTF8.GetBytes(t)), WebSocketMessageType.Text, true, c.Token).Wait();
        }

        // ------------------------------------------------------------ musica: usa o que o musica.ps1 do pacote ja escreve
        void LacoMusica()
        {
            string arq = null; int volta = 0;
            while (vivo)
            {
                string novo = "";
                try
                {
                    if (arq == null && volta % 10 == 0 && PastaVideos != "" && Directory.Exists(PastaVideos))
                        foreach (string p in Directory.GetDirectories(PastaVideos, "Live *")) { string a = Path.Combine(Path.Combine(p, "musica"), "agora.js"); if (File.Exists(a) && (arq == null || File.GetLastWriteTimeUtc(a) > File.GetLastWriteTimeUtc(arq))) arq = a; }
                    if (arq != null && (DateTime.UtcNow - File.GetLastWriteTimeUtc(arq)).TotalSeconds < 15)
                    {
                        string t = LeArquivo(arq); int i = t.IndexOf('('), f = t.LastIndexOf(')'); object o = Json.Le(t.Substring(i + 1, f - i - 1)); pastaMusica = Path.GetDirectoryName(arq);
                        if (Json.Txt(o, "t") != "") novo = Json.Escreve(Json.Obj("t", "musica", "nome", Json.Txt(o, "t"), "artista", Json.Txt(o, "a"), "capa", Json.Txt(o, "capa"), "toca", Json.Pega(o, "toca")));
                    }
                    else if (arq != null) arq = null;
                }
                catch { novo = musica; }   // estava sendo escrito: fica com o que tinha
                if (novo != musica) { musica = novo; Todos(novo == "" ? "{\"t\":\"musica\",\"nome\":\"\"}" : novo); }
                volta++; Thread.Sleep(1000);
            }
        }

        // ------------------------------------------------------------ rede
        void Atende()
        {
            while (vivo)
            {
                TcpClient c; try { c = ouvido.AcceptTcpClient(); } catch { if (!vivo) return; Thread.Sleep(50); continue; }
                TcpClient cc = c; Linha(delegate { try { Pedido(cc); } catch { } finally { try { cc.Close(); } catch { } } });
            }
        }
        static readonly Encoding Utf8 = new UTF8Encoding(false);

        void Pedido(TcpClient c)
        {
            c.NoDelay = true; c.ReceiveTimeout = 10000; c.SendTimeout = 10000; NetworkStream s = c.GetStream();
            byte[] b = new byte[16384]; int n = 0, fim = -1;
            while (fim < 0) { if (n == b.Length) return; int r = s.Read(b, n, b.Length - n); if (r <= 0) return; n += r; fim = Acha(b, n); }
            string[] linhas = Encoding.ASCII.GetString(b, 0, fim).Split(new string[] { "\r\n" }, StringSplitOptions.None); string[] p = linhas[0].Split(' '); if (p.Length < 3) return;
            Dictionary<string, string> cab = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            for (int i = 1; i < linhas.Length; i++) { int k = linhas[i].IndexOf(':'); if (k > 0) cab[linhas[i].Substring(0, k).Trim()] = linhas[i].Substring(k + 1).Trim(); }
            string metodo = p[0], caminho = p[1], busca = ""; int q = caminho.IndexOf('?'); if (q >= 0) { busca = caminho.Substring(q + 1); caminho = caminho.Substring(0, q); }
            string corpo = ""; string tl; int tam;
            if (cab.TryGetValue("Content-Length", out tl) && int.TryParse(tl, out tam) && tam > 0)
            {
                if (tam > 524288) { Responde(s, 413, "text/plain", Utf8.GetBytes("grande demais")); return; }
                byte[] d = new byte[tam]; int ja = Math.Min(n - fim - 4, tam); Array.Copy(b, fim + 4, d, 0, ja);
                while (ja < tam) { int r = s.Read(d, ja, tam - ja); if (r <= 0) return; ja += r; }
                corpo = Utf8.GetString(d);
            }
            IPEndPoint de = c.Client.RemoteEndPoint as IPEndPoint; string host; cab.TryGetValue("Host", out host);
            // "local" = navegador deste computador, chamando pelo nome local (barra site de fora que tente se passar por ele)
            bool local = de != null && IPAddress.IsLoopback(de.Address) && (host == "localhost:" + Porta || host == "127.0.0.1:" + Porta);

            if (metodo == "GET" && (caminho == "/" || caminho == "/index.html")) { Responde(s, 200, "text/html; charset=utf-8", Tela ?? File.ReadAllBytes(Path.Combine(Pasta, "tela.html"))); return; }
            if (metodo == "GET" && caminho == "/icone.png") { Responde(s, 200, "image/png", Icone ?? File.ReadAllBytes(Path.Combine(Pasta, "icone.png"))); return; }
            if (metodo == "GET" && caminho == "/api/local")
            {
                if (!local || !cab.ContainsKey("X-Deck")) { Erro(s, 403, "so-no-pc"); return; }
                Manda(s, Json.Obj("chave", Chave, "porta", (long)Porta, "enderecos", Enderecos())); return;
            }

            string chave; if (!cab.TryGetValue("X-Chave", out chave)) chave = Param(busca, "chave");
            if (!Confere(chave)) { bool muitos = Errou(); Erro(s, muitos ? 429 : 401, muitos ? "espera" : "chave"); return; }

            if (metodo == "GET" && caminho == "/api/eventos") { c.ReceiveTimeout = 0; Eventos(s, local); return; }
            if (metodo == "GET" && caminho == "/api/botoes") { string a = Path.Combine(Dados, "botoes.json"); string t = null; lock (travaBotoes) if (File.Exists(a)) t = LeArquivo(a); Responde(s, 200, "application/json; charset=utf-8", Utf8.GetBytes(t ?? "null")); return; }
            if (metodo == "GET" && caminho == "/api/sons") { Manda(s, Json.Obj("sons", Sons())); return; }
            Match capa = Regex.Match(caminho, "^/capa/(capa-[0-9a-f]{12}\\.png)$");
            if (metodo == "GET" && capa.Success && pastaMusica != "") { string a = Path.Combine(pastaMusica, capa.Groups[1].Value); if (File.Exists(a)) { byte[] img = File.ReadAllBytes(a); Responde(s, 200, img.Length > 2 && img[0] == 0xFF ? "image/jpeg" : "image/png", img); return; } }
            if (metodo == "POST" && caminho.StartsWith("/api/"))
            {
                object o; try { o = Json.Le(corpo); } catch { Erro(s, 400, "pedido"); return; }
                if (caminho == "/api/obs") { PedeObs(s, o); return; }
                if (caminho == "/api/pc") { NoPc(s, o); return; }
                if (caminho == "/api/botoes") { Guarda(s, o, local); return; }
            }
            Erro(s, 404, "nada-aqui");
        }
        static int Acha(byte[] b, int n) { for (int i = 3; i < n; i++) if (b[i] == 10 && b[i - 1] == 13 && b[i - 2] == 10 && b[i - 3] == 13) return i - 3; return -1; }
        static string Param(string b, string nome) { foreach (string x in b.Split('&')) if (x.StartsWith(nome + "=")) return Uri.UnescapeDataString(x.Substring(nome.Length + 1)); return ""; }
        bool Confere(string c) { string a = (c ?? "").Replace("-", "").ToUpperInvariant(), k = Chave.Replace("-", ""); int dif = a.Length ^ k.Length; for (int i = 0; i < k.Length; i++) dif |= k[i] ^ (i < a.Length ? a[i] : 0); return dif == 0 && k.Length > 0; }
        // muitos codigos errados seguidos: para de responder por um tempo, para ninguem ficar chutando
        bool Errou() { bool m; lock (travaErros) { if ((DateTime.UtcNow - errosDesde).TotalSeconds > 60) { erros = 0; errosDesde = DateTime.UtcNow; } m = ++erros > 20; } if (m) Thread.Sleep(1500); return m; }

        void Eventos(NetworkStream s, bool local)
        {
            Cliente c = new Cliente(); c.Id = Interlocked.Increment(ref proximo); c.Local = local;
            byte[] cab = Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: text/event-stream; charset=utf-8\r\nCache-Control: no-store\r\nConnection: close\r\nX-Accel-Buffering: no\r\n\r\n"); s.Write(cab, 0, cab.Length);
            clientes[c.Id] = c; if (!local) TabletVeio = true;
            try
            {
                Poe(c, Json.Escreve(Json.Obj("t", "ola", "id", (long)c.Id, "local", local, "obs", ObsLigado, "motivo", Motivo)));
                if (musica != "") Poe(c, musica);
                while (vivo) { string m; if (!c.Fila.TryTake(out m, 5000)) m = "{\"t\":\"oi\"}"; byte[] d = Utf8.GetBytes("data: " + m + "\n\n"); s.Write(d, 0, d.Length); }
            }
            finally { Cliente x; clientes.TryRemove(c.Id, out x); }
        }
        static void Poe(Cliente c, string t) { if (!c.Fila.TryAdd(t)) { string x; c.Fila.TryTake(out x); c.Fila.TryAdd(t); } }
        void Todos(object o) { if (clientes.IsEmpty) return; string t = o as string ?? Json.Escreve(o); foreach (Cliente c in clientes.Values) Poe(c, t); }

        void PedeObs(NetworkStream s, object o)
        {
            string tipo = Json.Txt(o, "tipo"); object cli = Json.Pega(o, "cliente"), id = Json.Pega(o, "id"), dados = Json.Pega(o, "dados");
            if (!Permitidos.Contains(tipo)) { Erro(s, 403, "nao-permitido"); return; }
            if (!(cli is long) || !(id is long) || !clientes.ContainsKey((int)(long)cli)) { Erro(s, 409, "sem-conexao"); return; }
            ClientWebSocket w = obs; if (!ObsLigado || w == null) { Erro(s, 503, "obs"); return; }
            Dictionary<string, object> d = Json.Obj("requestType", tipo, "requestId", cli + "." + id); if (dados is Dictionary<string, object>) d["requestData"] = dados;
            try { Manda(w, Json.Escreve(Json.Obj("op", 6L, "d", d))); } catch { Erro(s, 503, "obs"); return; }
            Manda(s, Json.Obj("ok", true));
        }

        List<object> Sons()
        {
            List<object> l = new List<object>(); if (!Directory.Exists(PastaSons)) return l; string[] f = Directory.GetFiles(PastaSons); Array.Sort(f, StringComparer.OrdinalIgnoreCase);
            foreach (string a in f) { string x = Path.GetExtension(a).ToLowerInvariant(); if (x == ".wav" || x == ".mp3") l.Add(Path.GetFileName(a)); }
            return l;
        }
        void NoPc(NetworkStream s, object o)
        {
            string acao = Json.Txt(o, "acao"), valor = Json.Txt(o, "valor");
            try
            {
                if (acao != "abrir" && !Windows.EhWindows && !(acao == "tecla" && !Sensiveis(Guardado()).Contains(acao + "|" + valor)) && !(acao == "som" && !Sons().Contains(valor))) { Erro(s, 501, "so-windows"); return; }
                if (acao == "midia") { if (!Windows.Midia(valor)) { Erro(s, 400, "pedido"); return; } }
                else if (acao == "som") { if (!Sons().Contains(valor)) { Erro(s, 404, "som"); return; } if (!Windows.Som(Path.Combine(PastaSons, valor))) { Erro(s, 500, "som-ruim"); return; } }
                else if (acao == "tecla" || acao == "abrir")
                {
                    // so o que ja esta num botao guardado, e botao desse tipo so nasce no computador
                    if (!Sensiveis(Guardado()).Contains(acao + "|" + valor)) { Erro(s, 403, "so-guardado"); return; }
                    if (acao == "tecla") { int[] t = Windows.Teclas(valor); if (t == null) { Erro(s, 400, "tecla"); return; } Windows.Aperta(t); }
                    else { ProcessStartInfo i = new ProcessStartInfo(valor); i.UseShellExecute = true; Process.Start(i); }
                }
                else { Erro(s, 400, "pedido"); return; }
            }
            catch (Exception) { Erro(s, 500, acao == "abrir" ? "nao-abriu" : "falhou"); return; }
            Manda(s, Json.Obj("ok", true));
        }
        object Guardado() { lock (travaBotoes) { try { return Json.Le(LeArquivo(Path.Combine(Dados, "botoes.json"))); } catch { return null; } } }
        static HashSet<string> Sensiveis(object o)
        {
            HashSet<string> h = new HashSet<string>(); List<object> pg = Json.Pega(o, "paginas") as List<object>; if (pg == null) return h;
            foreach (object p in pg) { List<object> bs = Json.Pega(p, "botoes") as List<object>; if (bs == null) continue; foreach (object b in bs) { string t = Json.Txt(b, "tipo"); if (t == "tecla" || t == "abrir") h.Add(t + "|" + Json.Txt(b, "valor")); } }
            return h;
        }
        void Guarda(NetworkStream s, object o, bool local)
        {
            if (!(Json.Pega(o, "paginas") is List<object>)) { Erro(s, 400, "pedido"); return; }
            if (!local) { HashSet<string> ja = Sensiveis(Guardado()); foreach (string x in Sensiveis(o)) if (!ja.Contains(x)) { Erro(s, 403, "so-no-pc"); return; } }
            lock (travaBotoes)
            {
                string a = Path.Combine(Dados, "botoes.json"), novo = a + ".novo", velho = a + ".antes"; File.WriteAllText(novo, Json.Escreve(o), Utf8);
                if (File.Exists(a)) File.Replace(novo, a, velho); else File.Move(novo, a);   // troca de uma vez: queda de luz no meio nao perde os botoes
            }
            object quem = Json.Pega(o, "quem"); Todos(Json.Obj("t", "botoes", "quem", quem)); Manda(s, Json.Obj("ok", true));
        }

        static void Manda(NetworkStream s, object o) { Responde(s, 200, "application/json; charset=utf-8", Utf8.GetBytes(Json.Escreve(o))); }
        static void Erro(NetworkStream s, int cod, string e) { Responde(s, cod, "application/json; charset=utf-8", Utf8.GetBytes("{\"ok\":false,\"erro\":\"" + e + "\"}")); }
        static void Responde(NetworkStream s, int cod, string tipo, byte[] corpo)
        {
            string c = "HTTP/1.1 " + cod + " X\r\nContent-Type: " + tipo + "\r\nContent-Length: " + corpo.Length + "\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer\r\n"
                + "Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; media-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'\r\n\r\n";
            byte[] h = Encoding.ASCII.GetBytes(c); s.Write(h, 0, h.Length); s.Write(corpo, 0, corpo.Length); s.Flush();
        }
    }
}
