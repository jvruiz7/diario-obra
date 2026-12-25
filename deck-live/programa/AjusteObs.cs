using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace DeckDaLive
{
    // Arquivo .ini do OBS: troca só a linha pedida e deixa todo o resto como está.
    class Ini
    {
        readonly string arq, nl; readonly bool bom; readonly List<string> l;
        public Ini(string a)
        {
            arq = a; byte[] b = File.Exists(a) ? File.ReadAllBytes(a) : new byte[0]; bom = b.Length >= 3 && b[0] == 0xEF && b[1] == 0xBB && b[2] == 0xBF;
            string t = Encoding.UTF8.GetString(b, bom ? 3 : 0, b.Length - (bom ? 3 : 0)); nl = t.Contains("\r\n") || t == "" ? "\r\n" : "\n"; l = t.Replace("\r\n", "\n").TrimEnd('\n').Split('\n').ToList(); if (t == "") l.Clear();
        }
        int Secao(string s) => l.FindIndex(x => x.Trim() == "[" + s + "]");
        int Linha(string s, string k) { int i = Secao(s); if (i < 0) return -1; for (i++; i < l.Count && !l[i].TrimStart().StartsWith("["); i++) if (l[i].TrimStart().StartsWith(k + "=")) return i; return -1; }
        public string Le(string s, string k) { int i = Linha(s, k); return i < 0 ? null : l[i].Substring(l[i].IndexOf('=') + 1).Trim(); }
        public void Poe(string s, string k, string v)   // null apaga a linha
        {
            int i = Linha(s, k); if (i >= 0) { if (v == null) l.RemoveAt(i); else l[i] = k + "=" + v; return; } if (v == null) return;
            int c = Secao(s); if (c < 0) { if (l.Count > 0) l.Add(""); l.Add("[" + s + "]"); l.Add(k + "=" + v); } else l.Insert(c + 1, k + "=" + v);
        }
        public void Grava() { string t = arq + ".novo"; File.WriteAllText(t, string.Join(nl, l) + nl, new UTF8Encoding(bom)); if (File.Exists(arq)) File.Replace(t, arq, null); else File.Move(t, arq); }
    }

    // Deixa o OBS leve para jogar e transmitir no mesmo computador. O porquê de cada valor está em AJUSTE-OBS.md.
    static class AjusteObs
    {
        public const string Pesado = " - jogo pesado";
        const string Camadas = @"Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers", Placas = @"Software\Microsoft\DirectX\UserGpuPreferences", Xbox = @"Software\Microsoft\Windows\CurrentVersion\GameDVR", Jogo = @"Software\Microsoft\GameBar";
        static string ArqAntes => Path.Combine(Ajustes.Dados, "obs-antes.json");
        public static bool TemVolta => File.Exists(ArqAntes);

        public class Pc { public string Exe, Versao = "", Placa, Perfil, Pasta, Falta; public int Maior, Menor; public bool Admin; }

        static string Raiz => Path.Combine(Ajustes.PastaObs, "basic", "profiles");
        // do OBS 31 em diante o que é da pessoa fica no user.ini; antes, no global.ini
        static string ArqPessoa { get { string u = Path.Combine(Ajustes.PastaObs, "user.ini"); return File.Exists(u) && new Ini(u).Le("Basic", "Profile") != null ? u : Ajustes.ObsIni; } }

        public static Pc Olha()
        {
            var p = new Pc { Exe = AchaObs(), Admin = PodeSerAdmin() };
            using (var c = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}"))
                if (c != null) foreach (string n in c.GetSubKeyNames()) try
                {
                    using (var k = c.OpenSubKey(n))
                    {
                        string nome = k?.GetValue("DriverDesc") as string ?? ""; if (!Regex.IsMatch(nome, @"NVIDIA.*(RTX|GTX)", RegexOptions.IgnoreCase)) continue;
                        p.Placa = nome;
                    }
                }
                catch (System.Security.SecurityException) { }
            if (p.Exe == null) { p.Falta = "Não achei o OBS neste computador. Instale pelo site obsproject.com e volte aqui."; return p; }
            FileVersionInfo v = FileVersionInfo.GetVersionInfo(p.Exe); p.Maior = v.FileMajorPart; p.Menor = v.FileMinorPart; p.Versao = p.Maior + "." + p.Menor + "." + v.FileBuildPart;
            var i = new Ini(ArqPessoa); p.Perfil = i.Le("Basic", "Profile"); p.Pasta = i.Le("Basic", "ProfileDir");
            if (p.Perfil != null && p.Perfil.EndsWith(Pesado)) { string b = p.Perfil.Substring(0, p.Perfil.Length - Pesado.Length); string d = PastaDe(b); if (d != null) { p.Perfil = b; p.Pasta = d; } }
            if (p.Perfil == null || p.Pasta == null || !File.Exists(Path.Combine(Raiz, p.Pasta, "basic.ini"))) p.Falta = "Abra o OBS uma vez, feche e volte aqui.";
            else if (p.Placa == null) p.Falta = "Não achei uma placa NVIDIA GTX ou RTX. Este ajuste é feito para ela.";
            else if (p.Maior < 29) p.Falta = "Seu OBS é antigo (" + p.Versao + "). Atualize pelo menu Ajuda do OBS e volte aqui.";
            return p;
        }
        // conta que pode virar administrador com um Sim. Em conta comum o Windows pediria a senha de outra pessoa, e o OBS abriria com as configurações dela
        [DllImport("advapi32.dll")] static extern bool OpenProcessToken(IntPtr p, uint a, out IntPtr t); [DllImport("advapi32.dll")] static extern bool GetTokenInformation(IntPtr t, int c, out int v, int n, out int r); [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
        static bool PodeSerAdmin() { if (!OpenProcessToken(Process.GetCurrentProcess().Handle, 8, out IntPtr t)) return false; bool ok = GetTokenInformation(t, 18, out int tipo, 4, out int _); CloseHandle(t); return ok && tipo > 1; }
        static string PastaDe(string perfil) => Directory.Exists(Raiz) ? Directory.GetDirectories(Raiz).Where(d => File.Exists(Path.Combine(d, "basic.ini")) && new Ini(Path.Combine(d, "basic.ini")).Le("General", "Name") == perfil).Select(Path.GetFileName).FirstOrDefault() : null;
        static string AchaObs()
        {
            var r = new List<string>();
            foreach (var v in new[] { RegistryView.Registry64, RegistryView.Registry32 }) try { using (var b = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, v)) using (var k = b.OpenSubKey(@"SOFTWARE\OBS Studio")) if (k?.GetValue("") is string s) r.Add(s); } catch { }
            r.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "obs-studio")); r.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Steam", "steamapps", "common", "OBS Studio"));
            return r.Select(x => Path.Combine(x.Trim('"'), "bin", "64bit", "obs64.exe")).FirstOrDefault(File.Exists);
        }

        static string Codificador(Pc p, int kbps, string preset, string passadas)
        {
            var o = Json.Obj("rate_control", "CBR", "bitrate", (long)kbps, "keyint_sec", 2L, p.Maior >= 31 ? "preset" : "preset2", preset, "tune", "hq", "multipass", passadas, "profile", "high", "bf", 2L, "lookahead", false, p.Maior >= 31 ? "adaptive_quantization" : "psycho_aq", false);
            return Json.Escreve(o);
        }

        // ---------------------------------------------------------------- aplicar (com o OBS fechado)
        public static void Aplica(Pc p)
        {
            var ini = new List<object>(); var reg = new List<object>(); string pasta = Path.Combine(Raiz, p.Pasta), basico = Path.Combine(pasta, "basic.ini"), cod = Path.Combine(pasta, "streamEncoder.json");
            // o que valia antes da primeira vez é o que o "Voltar como era" devolve; ajustar de novo não perde isso
            object velho = null; if (TemVolta) velho = Json.Le(File.ReadAllText(ArqAntes)); if (velho != null && Json.Txt(velho, "pasta") != p.Pasta) { Volta(); velho = null; }
            if (velho != null) { ini = (List<object>)Json.Pega(velho, "ini"); reg = (List<object>)Json.Pega(velho, "reg"); }
            string codVelho = velho != null ? Json.Pega(velho, "cod") as string : File.Exists(cod) ? File.ReadAllText(cod) : null;
            var b = new Ini(basico); var g = new Ini(Ajustes.ObsIni); var novos = new List<(Ini i, string onde, string s, string k, string v)>();
            void Poe(string s, string k, string v) => novos.Add((b, "perfil", s, k, v));

            // as cenas foram montadas no tamanho da tela-base: ela não muda, só o que sai na live
            int bx = Num(b.Le("Video", "BaseCX"), 1920), by = Num(b.Le("Video", "BaseCY"), 1080); (int x, int y) Sai(int alto) { alto = Math.Min(alto, by); return ((int)Math.Round(bx * (double)alto / by / 2) * 2, alto); }
            var cheio = Sai(1080); var leve = Sai(720);
            if (b.Le("Output", "Mode") != "Advanced" && b.Le("AdvOut", "RecFilePath") == null && b.Le("SimpleOutput", "FilePath") is string onde) Poe("AdvOut", "RecFilePath", onde);
            Poe("Output", "Mode", "Advanced"); Poe("Output", "DynamicBitrate", "true");
            Poe("AdvOut", "Encoder", p.Maior >= 31 ? "obs_nvenc_h264_tex" : "jim_nvenc"); Poe("AdvOut", "Rescale", "false"); Poe("AdvOut", "RescaleFilter", "0"); Poe("AdvOut", "RecEncoder", "none");
            Poe("Video", "BaseCX", bx.ToString()); Poe("Video", "BaseCY", by.ToString()); Poe("Video", "OutputCX", cheio.x.ToString()); Poe("Video", "OutputCY", cheio.y.ToString()); Poe("Video", "FPSType", "0"); Poe("Video", "FPSCommon", "60");
            novos.Add((g, "geral", "General", "ProcessPriority", "AboveNormal"));
            foreach (var n in novos) if (!ini.Any(o => Json.Txt(o, "onde") == n.onde && Json.Txt(o, "s") == n.s && Json.Txt(o, "k") == n.k)) ini.Add(Json.Obj("onde", n.onde, "s", n.s, "k", n.k, "v", n.i.Le(n.s, n.k)));

            var win = new List<(string c, string n, object v)>();
            string cam = Texto(Camadas, p.Exe); if (p.Admin && (cam == null || !cam.Contains("RUNASADMIN"))) win.Add((Camadas, p.Exe, (string.IsNullOrWhiteSpace(cam) ? "~" : cam.Trim()) + " RUNASADMIN"));
            string pl = Texto(Placas, p.Exe) ?? ""; win.Add((Placas, p.Exe, Regex.Replace(pl, "GpuPreference=\\d+;?", "") + "GpuPreference=2;"));
            win.Add((Xbox, "HistoricalCaptureEnabled", 0)); win.Add((Jogo, "AutoGameModeEnabled", 1));
            foreach (var w in win) if (!reg.Any(o => Json.Txt(o, "c") == w.c && Json.Txt(o, "n") == w.n)) { object v = Valor(w.c, w.n); reg.Add(Json.Obj("c", w.c, "n", w.n, "v", v is int n ? (object)(long)n : v as string)); }

            string pesada = PastaDe(p.Perfil + Pesado) ?? p.Pasta + "_jogo_pesado";
            File.WriteAllText(ArqAntes, Json.Escreve(Json.Obj("pasta", p.Pasta, "perfil", p.Perfil, "pesada", pesada, "cod", codVelho, "ini", ini, "reg", reg)));   // primeiro a volta, depois a mudança

            foreach (var n in novos) n.i.Poe(n.s, n.k, n.v); b.Grava(); g.Grava(); File.WriteAllText(cod, Codificador(p, 6000, "p5", "qres"));
            foreach (var w in win) using (var k = Registry.CurrentUser.CreateSubKey(w.c)) k.SetValue(w.n, w.v);
            // o perfil leve é uma cópia: leva junto a chave da live, os atalhos e o som. O deck não lê a chave, só copia o arquivo
            string dir = Path.Combine(Raiz, pesada); Directory.CreateDirectory(dir); foreach (string f in Directory.GetFiles(pasta)) if (!f.Contains(".antes-")) File.Copy(f, Path.Combine(dir, Path.GetFileName(f)), true);
            var h = new Ini(Path.Combine(dir, "basic.ini")); h.Poe("General", "Name", p.Perfil + Pesado); h.Poe("Video", "OutputCX", leve.x.ToString()); h.Poe("Video", "OutputCY", leve.y.ToString()); h.Grava();
            File.WriteAllText(Path.Combine(dir, "streamEncoder.json"), Codificador(p, 4500, "p4", "disabled"));
        }

        // ---------------------------------------------------------------- voltar como era
        public static void Volta()
        {
            object o = Json.Le(File.ReadAllText(ArqAntes)); string pasta = Path.Combine(Raiz, Json.Txt(o, "pasta")), basico = Path.Combine(pasta, "basic.ini"), cod = Path.Combine(pasta, "streamEncoder.json");
            if (File.Exists(basico))
            {
                var b = new Ini(basico); var g = new Ini(Ajustes.ObsIni); foreach (object x in (List<object>)Json.Pega(o, "ini")) (Json.Txt(x, "onde") == "geral" ? g : b).Poe(Json.Txt(x, "s"), Json.Txt(x, "k"), Json.Pega(x, "v") as string);
                b.Grava(); g.Grava(); if (Json.Pega(o, "cod") is string c) File.WriteAllText(cod, c); else File.Delete(cod);
            }
            foreach (object x in (List<object>)Json.Pega(o, "reg")) using (var k = Registry.CurrentUser.CreateSubKey(Json.Txt(x, "c"))) { object v = Json.Pega(x, "v"); if (v == null) k.DeleteValue(Json.Txt(x, "n"), false); else k.SetValue(Json.Txt(x, "n"), v is long n ? (object)(int)n : v); }
            var i = new Ini(ArqPessoa); if (i.Le("Basic", "ProfileDir") == Json.Txt(o, "pesada")) { i.Poe("Basic", "Profile", Json.Txt(o, "perfil")); i.Poe("Basic", "ProfileDir", Json.Txt(o, "pasta")); i.Grava(); }
            string dir = Path.Combine(Raiz, Json.Txt(o, "pesada")); if (Json.Txt(o, "pesada") != "" && Json.Txt(o, "pesada") != Json.Txt(o, "pasta") && Directory.Exists(dir)) Directory.Delete(dir, true);   // foi o deck que criou
            File.Delete(ArqAntes);
        }

        // ---------------------------------------------------------------- mais de um site
        // O plugin livre obs-multi-rtmp manda para outros sites o mesmo vídeo que a placa já fez para a live principal
        public class Site { public string Id, Nome, Servidor = "", Chave = ""; }
        const string PluginNome = "obs-multi-rtmp", PluginVersao = "0.7.4.5", PluginSha = "5ddff9bedf9cf09534db6157a5c01f5eb0115ada042ad0c3fefb7ddc1e9af801";
        static string PastaPlugin => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "obs-studio", "plugins", PluginNome);
        static string BilhetePlugin => Path.Combine(Ajustes.Dados, "plugin-instalado.txt"); static string BilheteSites => Path.Combine(Ajustes.Dados, "sites.txt");
        public static bool TemSites => File.Exists(BilheteSites);
        static bool TemPlugin(Pc p) => File.Exists(Path.Combine(PastaPlugin, "bin", "64bit", PluginNome + ".dll")) || File.Exists(Path.Combine(PastaPlugin, PluginNome + ".dll")) || File.Exists(Path.Combine(Path.GetDirectoryName(p.Exe), "..", "..", "obs-plugins", "64bit", PluginNome + ".dll"));

        public static Site[] Sites(Pc p)
        {
            var l = new[] { new Site { Id = "deck-twitch", Nome = "Twitch", Servidor = "rtmp://sae10.contribute.live-video.net/app/" }, new Site { Id = "deck-youtube", Nome = "YouTube", Servidor = "rtmps://a.rtmps.youtube.com:443/live2" }, new Site { Id = "deck-outro", Nome = "Outro site" } };
            foreach (object o in Alvos(LeSites(p.Pasta))) foreach (Site s in l) if (Json.Txt(o, "id") == s.Id) { s.Servidor = Json.Txt(o, "service-param", "server"); s.Chave = Json.Txt(o, "service-param", "key"); }
            return l;
        }
        static string ArqSites(string pasta) => Path.Combine(Raiz, pasta, PluginNome + ".json");
        static Dictionary<string, object> LeSites(string pasta) { try { return Json.Le(File.ReadAllText(ArqSites(pasta))) as Dictionary<string, object> ?? new Dictionary<string, object>(); } catch (Exception x) when (x is IOException || x is JsonErro) { return new Dictionary<string, object>(); } }
        static List<object> Alvos(object o) => Json.Pega(o, "targets") as List<object> ?? new List<object>();
        static void PoeSites(string pasta, Site[] sites)   // troca só os do deck; os que a pessoa criou no plugin ficam
        {
            var o = LeSites(pasta); var l = Alvos(o).Where(x => !Json.Txt(x, "id").StartsWith("deck-")).ToList();
            foreach (Site s in sites) if (s.Chave != "") l.Add(Json.Obj("id", s.Id, "name", s.Nome, "protocol", "RTMP", "service-param", Json.Obj("server", s.Servidor, "key", s.Chave, "use_auth", false), "output-param", Json.Obj(), "sync-start", true, "sync-stop", true, "enabled", true));
            if (l.Count == 0) { File.Delete(ArqSites(pasta)); return; }
            o["targets"] = l; foreach (string k in new[] { "video_configs", "audio_configs" }) if (!o.ContainsKey(k)) o[k] = new List<object>();
            File.WriteAllText(ArqSites(pasta), Json.Escreve(o));
        }
        public static string GuardaSites(Pc p, Site[] sites)   // devolve o que impediu, ou null
        {
            if (sites.Any(s => s.Chave != "") && !TemPlugin(p))
            {
                if (p.Maior < 32 || p.Maior == 32 && p.Menor < 2) return "Para isto o OBS precisa ser o 32.2 ou mais novo, e o seu é o " + p.Versao + ". Abra o OBS, menu Ajuda, Verificar atualizações. Depois volte aqui.";
                try { PoePlugin(); } catch (Exception x) when (x is WebException || x is IOException || x is UnauthorizedAccessException) { return "Não consegui instalar o plugin: " + x.Message; }
            }
            string pesada = PastaDe(p.Perfil + Pesado); foreach (string d in new[] { p.Pasta, pesada }) if (d != null) PoeSites(d, sites);
            if (sites.Any(s => s.Chave != "")) File.WriteAllText(BilheteSites, "sim"); else TiraSites(); return null;
        }
        static void PoePlugin()
        {
            string zip = Path.Combine(Ajustes.Dados, PluginNome + "-" + PluginVersao + ".zip");
            if (!Confere(zip))
            {
                ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
                using (var w = new WebClient()) w.DownloadFile("https://github.com/sorayuki/obs-multi-rtmp/releases/download/" + PluginVersao + "/obs-multi-rtmp-" + PluginVersao + "-windows-x64.zip", zip);
                if (!Confere(zip)) { File.Delete(zip); throw new IOException("o arquivo baixado não é o esperado. Nada foi instalado."); }
            }
            Directory.CreateDirectory(PastaPlugin); File.WriteAllText(BilhetePlugin, PluginVersao);   // daqui em diante a pasta é do deck
            using (var z = ZipFile.OpenRead(zip)) foreach (ZipArchiveEntry e in z.Entries)
            {
                const string dll = "obs-plugins/64bit/" + PluginNome + ".dll", dados = "data/obs-plugins/" + PluginNome + "/"; string f = e.FullName.Replace('\\', '/');
                string para = f == dll ? "bin/64bit/" + PluginNome + ".dll" : f.StartsWith(dados) && e.Name != "" && !f.Contains("..") ? "data/" + f.Substring(dados.Length) : null; if (para == null) continue;
                string arq = Path.Combine(PastaPlugin, para.Replace('/', Path.DirectorySeparatorChar)); Directory.CreateDirectory(Path.GetDirectoryName(arq)); e.ExtractToFile(arq, true);
            }
            File.Delete(zip);
        }
        static bool Confere(string arq) { if (!File.Exists(arq)) return false; using (var s = SHA256.Create()) using (var f = File.OpenRead(arq)) return BitConverter.ToString(s.ComputeHash(f)).Replace("-", "").ToLowerInvariant() == PluginSha; }
        public static void TiraSites()
        {
            bool resta = false; if (Directory.Exists(Raiz)) foreach (string d in Directory.GetDirectories(Raiz)) if (File.Exists(Path.Combine(d, PluginNome + ".json"))) { string n = Path.GetFileName(d); PoeSites(n, new Site[0]); resta |= File.Exists(ArqSites(n)); }
            File.Delete(BilheteSites); if (resta || !File.Exists(BilhetePlugin)) return;   // a pessoa usa o plugin por conta própria: ele fica
            if (Directory.Exists(PastaPlugin)) Directory.Delete(PastaPlugin, true); File.Delete(BilhetePlugin);
        }
        static int Num(string t, int p) => int.TryParse(t, out int n) && n > 0 ? n : p;
        static object Valor(string c, string n) { using (var k = Registry.CurrentUser.OpenSubKey(c)) return k?.GetValue(n); }
        static string Texto(string c, string n) => Valor(c, n) as string;
    }
}
