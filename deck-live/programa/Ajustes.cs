using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace DeckDaLive
{
    // Tudo o que o programa muda no computador, e como desfazer: conexão do OBS, porta na proteção do Windows e atalho.
    static class Ajustes
    {
        public const string Nome = "Deck da Live"; public const int Porta = 8787; public const string ProcessoObs = "obs64";
        static string Especial(Environment.SpecialFolder p) => Environment.GetFolderPath(p);
        public static readonly string Dados = Path.Combine(Especial(Environment.SpecialFolder.LocalApplicationData), "DeckDaLive");
        public static readonly string Sons = Path.Combine(Dados, "sons");
        public static readonly string Videos = Especial(Environment.SpecialFolder.MyVideos);
        public static readonly string PastaObs = Path.Combine(Especial(Environment.SpecialFolder.ApplicationData), "obs-studio");
        public static readonly string ObsJson = Path.Combine(PastaObs, "plugin_config", "obs-websocket", "config.json"), ObsIni = Path.Combine(PastaObs, "global.ini");
        public static readonly string Exe = Assembly.GetExecutingAssembly().Location;
        static readonly UTF8Encoding SemBom = new UTF8Encoding(false);

        public static byte[] Recurso(string nome)
        {
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(nome)) { var m = new MemoryStream(); s.CopyTo(m); return m.ToArray(); }
        }

        // ---- bilhetes que o programa deixa para si mesmo
        static string Bilhete(string n) => Path.Combine(Dados, n);
        static string Le(string n) { try { return File.ReadAllText(Bilhete(n)).Trim(); } catch { return null; } }
        public static bool Preparado { get => Le("preparado.txt") != null; }
        public static void MarcaPreparado() => File.WriteAllText(Bilhete("preparado.txt"), Exe, SemBom);
        public static bool TabletVeio { get => Le("tablet.txt") != null; set => File.WriteAllText(Bilhete("tablet.txt"), "sim", SemBom); }

        // código que o tablet usa para entrar: sorteado uma vez e guardado só aqui
        public static string Chave()
        {
            string c = Le("chave.txt") ?? ""; if (Regex.IsMatch(c, "^[A-Z2-9]{4}-[A-Z2-9]{4}$")) return c;
            const string letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; var b = new byte[8]; using (var s = RandomNumberGenerator.Create()) s.GetBytes(b);
            var t = new StringBuilder(); for (int i = 0; i < 8; i++) { if (i == 4) t.Append('-'); t.Append(letras[b[i] % 32]); }
            File.WriteAllText(Bilhete("chave.txt"), t.ToString(), SemBom); return t.ToString();
        }
        // os sons vão para uma pasta comum, para a pessoa poder pôr os dela. Se ela apagar um, ele não volta
        public static void PoeSons()
        {
            Directory.CreateDirectory(Dados); if (Directory.Exists(Sons)) return; Directory.CreateDirectory(Sons);
            foreach (string r in Assembly.GetExecutingAssembly().GetManifestResourceNames()) if (r.StartsWith("sons/")) File.WriteAllBytes(Path.Combine(Sons, r.Substring(5)), Recurso(r));
        }

        // ---- a conexão do OBS (servidor WebSocket): nas versões novas fica no config.json; nas antigas, no global.ini
        public static bool ObsAberto() { try { return Process.GetProcessesByName(ProcessoObs).Length > 0; } catch { return false; } }
        const string NoIni = @"(^\[OBSWebSocket\][^\[]*?^ServerEnabled=)(true|false)", NoJson = "(\"server_enabled\"\\s*:\\s*)(true|false)";
        const RegexOptions Linhas = RegexOptions.Multiline | RegexOptions.Singleline;
        public static string EstadoObs()   // ligado, desligado ou nunca
        {
            try
            {
                if (File.Exists(ObsJson)) { Match j = Regex.Match(File.ReadAllText(ObsJson), NoJson); if (j.Success) return j.Groups[2].Value == "true" ? "ligado" : "desligado"; }
                if (File.Exists(ObsIni)) { Match i = Regex.Match(File.ReadAllText(ObsIni), NoIni, Linhas); if (i.Success) return i.Groups[2].Value == "true" ? "ligado" : "desligado"; }
            }
            catch (IOException) { return "ocupado"; }
            return "nunca";
        }
        // só com o OBS fechado: aberto, ele grava por cima ao sair
        public static bool MudaObs(bool liga)
        {
            string v = liga ? "true" : "false";
            foreach (var (arq, padrao) in new[] { (ObsJson, NoJson), (ObsIni, NoIni) })
            {
                if (!File.Exists(arq)) continue;
                string t = File.ReadAllText(arq); var r = new Regex(padrao, Linhas); if (!r.IsMatch(t)) continue;
                string novo = r.Replace(t, "${1}" + v, 1); if (novo != t) Grava(arq, novo);
                return true;
            }
            return false;
        }
        // grava com a mesma marca de início (BOM) que o arquivo já tinha, e guarda uma cópia do antigo
        static void Grava(string arq, string txt)
        {
            byte[] b = File.ReadAllBytes(arq); bool bom = b.Length >= 3 && b[0] == 0xEF && b[1] == 0xBB && b[2] == 0xBF;
            string copia = arq + ".antes-do-deck"; if (!File.Exists(copia)) File.WriteAllBytes(copia, b);
            File.WriteAllText(arq, txt, new UTF8Encoding(bom));
        }

        // ---- a porta na proteção do Windows: só esta porta, só para aparelhos da mesma rede
        static readonly string NetshExe = Path.Combine(Environment.SystemDirectory, "netsh.exe");   // o do Windows, nunca um que esteja na pasta do programa
        public static bool PortaLiberada()
        {
            try { using (Process p = Process.Start(new ProcessStartInfo(NetshExe, $"advfirewall firewall show rule name=\"{Nome}\"") { UseShellExecute = false, CreateNoWindow = true })) { p.WaitForExit(15000); return p.HasExited && p.ExitCode == 0; } }
            catch { return false; }
        }
        static void Netsh(string resto)   // aqui o Windows pede a permissão
        {
            try { using (Process p = Process.Start(new ProcessStartInfo(NetshExe, "advfirewall firewall " + resto) { UseShellExecute = true, Verb = "runas", WindowStyle = ProcessWindowStyle.Hidden })) p?.WaitForExit(); } catch { }
        }
        public static bool LiberaPorta() { if (!PortaLiberada()) Netsh($"add rule name=\"{Nome}\" dir=in action=allow protocol=TCP localport={Porta} remoteip=localsubnet profile=any"); return PortaLiberada(); }
        public static bool FechaPorta() { if (PortaLiberada()) Netsh($"delete rule name=\"{Nome}\""); return !PortaLiberada(); }

        // ---- atalho na área de trabalho
        [ComImport, Guid("00021401-0000-0000-C000-000000000046")] class ShellLink { }
        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
        interface IShellLinkW   // a ordem é a do Windows; só uso quatro
        {
            void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder f, int n, IntPtr fd, uint fl); void GetIDList(out IntPtr p); void SetIDList(IntPtr p);
            void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder t, int n); void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string t);
            void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder t, int n); void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string t);
            void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder t, int n); void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string t);
            void GetHotkey(out short h); void SetHotkey(short h); void GetShowCmd(out int c); void SetShowCmd(int c);
            void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder t, int n, out int i); void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string t, int i);
            void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string t, uint r); void Resolve(IntPtr h, uint f); void SetPath([MarshalAs(UnmanagedType.LPWStr)] string t);
        }
        static string Atalho => Path.Combine(Especial(Environment.SpecialFolder.DesktopDirectory), Nome + ".lnk");
        public static bool PoeAtalho()
        {
            try
            {
                var a = (IShellLinkW)new ShellLink(); a.SetPath(Exe); a.SetWorkingDirectory(Path.GetDirectoryName(Exe)); a.SetIconLocation(Exe, 0); a.SetDescription("Painel de botões no tablet para o OBS");
                ((IPersistFile)a).Save(Atalho, true); Marshal.FinalReleaseComObject(a); return File.Exists(Atalho);
            }
            catch { return false; }
        }
        // o programa mudou de pasta: o atalho vai junto. Se a pessoa apagou o atalho, ele não volta
        public static void AcertaAtalho() { if (Preparado && Le("preparado.txt") != Exe) { if (File.Exists(Atalho)) PoeAtalho(); MarcaPreparado(); } }

        public static string Desfaz()
        {
            string s = "";
            if (AjusteObs.TemSites) { AjusteObs.TiraSites(); s += "Outros sites tirados do OBS.\n"; }
            if (AjusteObs.TemVolta) { AjusteObs.Volta(); s += "OBS como era antes do ajuste.\n"; }
            if (EstadoObs() == "ligado" && MudaObs(false)) s += "Conexão do OBS desligada.\n";
            s += FechaPorta() ? "Porta fechada.\n" : "A porta continua liberada: faltou a permissão.\n";
            if (File.Exists(Atalho)) { File.Delete(Atalho); s += "Atalho removido.\n"; }
            File.Delete(Bilhete("preparado.txt")); return s;
        }
    }
}
