using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Linq;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace DeckDaLive
{
    static class Inicio
    {
        [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int processo);
        [STAThread] static void Main()
        {
            using (var unico = new Mutex(true, "DeckDaLive", out bool primeiro))
            using (var chama = new EventWaitHandle(false, EventResetMode.AutoReset, "DeckDaLive-mostra"))
            {
                if (!primeiro) { try { AllowSetForegroundWindow(-1); } catch { } chama.Set(); return; }   // já está aberto: só traz a janela para a frente
                Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
                Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
                Application.ThreadException += (s, e) => Falhou(e.Exception); AppDomain.CurrentDomain.UnhandledException += (s, e) => Falhou(e.ExceptionObject as Exception);
                Application.Run(new Janela(chama));
            }
        }
        static bool falhou;
        static void Falhou(Exception e)
        {
            if (falhou) return; falhou = true;   // um aviso só, mesmo que o erro se repita
            try { File.WriteAllText(Path.Combine(Ajustes.Dados, "erro.txt"), DateTime.Now + "\r\n" + e); } catch { }
            MessageBox.Show("Alguma coisa deu errado no deck:\n\n" + (e?.Message ?? "erro desconhecido") + "\n\nMande uma foto desta tela que eu resolvo.", Ajustes.Nome, MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    // botão chato, com borda clara quando o teclado está nele
    class Botao : Button
    {
        readonly bool forte; bool foco;
        public Botao(string t, bool forte, Font f, EventHandler clique)
        {
            this.forte = forte; Text = t; Font = f; FlatStyle = FlatStyle.Flat; UseVisualStyleBackColor = false; Cursor = Cursors.Hand; FlatAppearance.BorderSize = 0; Click += clique; Pinta();
        }
        void Pinta()
        {
            BackColor = !Enabled ? Cor.Lado : forte ? Cor.Ciano : Cor.Peca; ForeColor = forte && Enabled ? Cor.Fundo : Cor.Tinta;
            FlatAppearance.MouseOverBackColor = forte ? Cor.CianoClaro : Cor.Linha; FlatAppearance.MouseDownBackColor = FlatAppearance.MouseOverBackColor;
        }
        protected override void OnEnabledChanged(EventArgs e) { base.OnEnabledChanged(e); Pinta(); }
        protected override void OnGotFocus(EventArgs e) { foco = true; base.OnGotFocus(e); Invalidate(); }
        protected override void OnLostFocus(EventArgs e) { foco = false; base.OnLostFocus(e); Invalidate(); }
        protected override bool ShowFocusCues => false;
        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            if (!Enabled) { e.Graphics.Clear(BackColor); TextRenderer.DrawText(e.Graphics, Text, Font, ClientRectangle, Cor.Fraca, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix); return; }   // o cinza do Windows some no fundo escuro
            if (!foco) return;
            using (var p = new Pen(forte ? Cor.Fundo : Cor.Ciano, 2)) e.Graphics.DrawRectangle(p, 3, 3, Width - 7, Height - 7);
        }
    }

    static class Cor
    {
        static Color C(int v) => Color.FromArgb(255, Color.FromArgb(v));
        public static readonly Color Fundo = C(0x0a0d11), Lado = C(0x11171d), Peca = C(0x1c262e), Linha = C(0x2c3840), Tinta = C(0xf2f5f6), Fraca = C(0xa3b0b8), Ciano = C(0x14cdf0), CianoClaro = C(0x5fe0f7), Verde = C(0x43d787), Amarelo = C(0xffc83d);
    }

    // uma linha de situação: bolinha, título, explicação e, se precisar, um botão para resolver
    class Situacao : Panel
    {
        readonly Label titulo, texto; readonly Botao resolve; readonly float e; Color cor = Cor.Linha; Action acao;
        public Situacao(string t, float e, Font forte, Font normal)
        {
            this.e = e; DoubleBuffered = true; BackColor = Cor.Fundo;
            titulo = new Label { Text = t, Font = forte, ForeColor = Cor.Tinta, AutoSize = true, Location = new Point((int)(26 * e), 0), UseMnemonic = false };
            texto = new Label { Font = normal, ForeColor = Cor.Fraca, Location = new Point((int)(26 * e), (int)(23 * e)), UseMnemonic = false };
            resolve = new Botao("", false, normal, (s, a) => acao?.Invoke()) { Visible = false };
            Controls.AddRange(new Control[] { titulo, texto, resolve });
        }
        public void Diz(Color c, string t, string botao = null, Action a = null)
        {
            acao = a; if (cor == c && texto.Text == t && resolve.Visible == (botao != null)) return;
            cor = c; texto.Text = t; resolve.Visible = botao != null; resolve.Text = botao ?? ""; Arruma(); Invalidate();
        }
        void Arruma()
        {
            int lb = resolve.Visible ? (int)(116 * e) : 0; resolve.SetBounds(Width - lb, (int)(2 * e), lb, (int)(34 * e));
            texto.Size = new Size(Width - texto.Left - (lb == 0 ? 0 : lb + (int)(12 * e)), Height - texto.Top);
        }
        protected override void OnSizeChanged(EventArgs a) { base.OnSizeChanged(a); if (texto != null) Arruma(); }
        protected override void OnPaint(PaintEventArgs a) { a.Graphics.SmoothingMode = SmoothingMode.AntiAlias; using (var b = new SolidBrush(cor)) a.Graphics.FillEllipse(b, 2 * e, 6 * e, 11 * e, 11 * e); }
    }

    // o ajuste do OBS e a página dos outros sites, por cima do lado direito da janela
    class AjustePainel : Panel
    {
        readonly float e; readonly Font forte, normal; readonly Action<bool> trava; readonly Action<string> abre; readonly Panel um, dois;
        readonly Label titulo, achei, texto, aviso, conta, avisoDois; readonly Botao vai, sites, volta, fecha, guarda; readonly TextBox[] caixas = new TextBox[4];
        AjusteObs.Pc pc; bool aberto = true, trabalhando, feito;
        public bool Segredo => Visible && dois.Visible;   // chaves de live na tela
        int P(double v) => (int)Math.Round(v * e);

        public AjustePainel(float e, Font forte, Font normal, Font medio, Action<bool> trava, Action<string> abre)
        {
            this.e = e; this.forte = forte; this.normal = normal; this.trava = trava; this.abre = abre; BackColor = Cor.Fundo; int x = P(32), l = P(432), m = P(210);
            um = new Panel { Dock = DockStyle.Fill }; dois = new Panel { Dock = DockStyle.Fill, Visible = false }; Controls.AddRange(new Control[] { um, dois });
            Label L(Panel p, int y, int h, Font f, Color c, string t = "") { var o = new Label { Bounds = new Rectangle(x, P(y), l, P(h)), Font = f, ForeColor = c, UseMnemonic = false, Text = t }; p.Controls.Add(o); return o; }
            Botao B(Panel p, string t, bool f, int bx, int y, int w, int h, EventHandler a) { var o = new Botao(t, f, f ? forte : normal, a) { Bounds = new Rectangle(bx, P(y), w, P(h)) }; p.Controls.Add(o); return o; }

            titulo = L(um, 4, 24, forte, Cor.Tinta); achei = L(um, 30, 22, normal, Cor.Ciano); texto = L(um, 60, 222, medio, Cor.Tinta); aviso = L(um, 284, 38, normal, Cor.Amarelo);
            vai = B(um, "Ajustar agora", true, x, 324, l, 44, (s, a) => Ajusta()); sites = B(um, "Transmitir em mais de um site", false, x, 376, l, 36, (s, a) => AbreSites());
            volta = B(um, "Voltar como era", false, x, 420, m, 36, (s, a) => VoltaTudo()); fecha = B(um, "Fechar", false, x + P(222), 420, m, 36, (s, a) => Visible = false);

            L(dois, 4, 24, forte, Cor.Tinta, "Transmitir em mais de um site"); L(dois, 32, 44, normal, Cor.Fraca, "A placa faz o vídeo uma vez e manda para todos, junto com a live principal. Preencha só os que usar.");
            string[] nomes = { "Chave da Twitch", "Chave do YouTube", "Outro site: endereço (rtmp://...)", "Outro site: chave" }, onde = { "https://dashboard.twitch.tv/settings/stream", "https://www.youtube.com/live_dashboard" };
            for (int i = 0; i < 4; i++)
            {
                int y = 84 + i * 52; string link = i < 2 ? onde[i] : null; L(dois, y, 20, normal, Cor.Tinta, nomes[i]);
                caixas[i] = new TextBox { Bounds = new Rectangle(x, P(y + 21), link == null ? l : l - P(122), P(26)), Font = normal, BackColor = Cor.Peca, ForeColor = Cor.Tinta, BorderStyle = BorderStyle.FixedSingle, UseSystemPasswordChar = i != 2, AccessibleName = nomes[i], MaxLength = 400 };
                caixas[i].TextChanged += (s, a) => Conta(); dois.Controls.Add(caixas[i]); if (link != null) B(dois, "Pegar a chave", false, x + l - P(112), y + 20, P(112), 28, (s, a) => abre(link));
            }
            conta = L(dois, 296, 40, normal, Cor.Fraca); avisoDois = L(dois, 336, 38, normal, Cor.Amarelo);
            guarda = B(dois, "Guardar", true, x, 376, l, 40, (s, a) => Guarda()); B(dois, "Voltar", false, x, 424, l, 34, (s, a) => { foreach (var c in caixas) c.Text = ""; dois.Visible = false; um.Visible = true; Mostra(); sites.Focus(); });
        }

        public async void Abre()
        {
            if (trabalhando) return; feito = false; pc = null; dois.Visible = false; um.Visible = true; Visible = true; BringToFront(); Mostra(); fecha.Focus();
            try { pc = await Task.Run(() => AjusteObs.Olha()); } catch (Exception x) { pc = new AjusteObs.Pc { Falta = "Não consegui ler as configurações do OBS: " + x.Message }; }
            Mostra(); if (vai.Enabled) vai.Focus();
        }
        public void Passo(bool obsAberto) { if (aberto == obsAberto) return; aberto = obsAberto; if (Visible) Mostra(); }

        void Mostra()
        {
            bool ha = AjusteObs.TemVolta, pode = pc != null && pc.Falta == null && !aberto && !trabalhando;
            titulo.Text = feito ? "Pronto. Agora a parte do jogo" : "Ajustar o OBS para jogar e transmitir"; achei.Text = pc == null || pc.Falta != null ? "" : pc.Placa.Replace("NVIDIA ", "") + ", OBS " + pc.Versao + ", perfil " + pc.Perfil;
            texto.Text = pc == null ? "Olhando o OBS e a placa de vídeo…" : pc.Falta != null ? pc.Falta : feito
                ? "1  Use o notebook na tomada, com a saída de ar livre.\n\n2  Nas opções do jogo, limite os quadros por segundo (FPS) a 60. É o que mais evita travar: sobra placa para a live.\n\n3  O jogo é pesado e ainda trava? No OBS, menu Perfil, escolha “" + pc.Perfil + AjusteObs.Pesado + "”. A live sai em 720p, mais leve."
                : "•  Live em 1080p, 60 quadros, feita por uma parte da placa que quase não pesa no jogo.\n\n•  Um segundo perfil no OBS, “jogo pesado”, em 720p, para quando um jogo travar.\n\n•  " + (pc.Admin ? "O OBS passa na frente do jogo na placa. Por isso o Windows vai pedir permissão quando ele abrir: clique em Sim." : "O OBS usa sempre a placa NVIDIA.") + "\n\n•  A gravação escondida do Xbox fica desligada.";
            bool espera = pc != null && pc.Falta == null && aberto && !feito; aviso.ForeColor = espera ? Cor.Amarelo : Cor.Fraca; aviso.Text = espera ? "Feche o OBS para continuar. Se estiver em live, termine antes." : pc != null && pc.Falta == null && !feito ? "Cenas, som e chave da live não mudam." : "";
            vai.Visible = !feito; vai.Enabled = pode; vai.Text = trabalhando ? "Ajustando…" : ha ? "Ajustar de novo" : "Ajustar agora"; volta.Enabled = !aberto && !trabalhando && (ha || AjusteObs.TemSites);
            sites.Enabled = pc != null && pc.Falta == null && !trabalhando; fecha.Enabled = !trabalhando; guarda.Enabled = !aberto && !trabalhando; guarda.Text = trabalhando ? "Guardando…" : "Guardar"; if (dois.Visible && aberto) DizDois("Feche o OBS para guardar. Se estiver em live, termine antes."); else if (avisoDois.Text.StartsWith("Feche o OBS")) avisoDois.Text = "";
        }
        void Diz(string t) { aviso.ForeColor = Cor.Amarelo; aviso.Text = t; }
        async Task<string> Faz(Func<string> f)   // fora da janela, para ela não congelar
        {
            trabalhando = true; trava(true); Mostra(); string r = await Task.Run(() => { try { return Ajustes.ObsAberto() ? "O OBS abriu. Feche e tente de novo." : f(); } catch (Exception x) { return "Não deu certo: " + x.Message; } });
            trabalhando = false; trava(false); return r;
        }
        async void Ajusta()
        {
            var p = pc; bool nova = !AjusteObs.TemVolta; string r = await Faz(() => { try { AjusteObs.Aplica(p); return null; } catch { if (nova && AjusteObs.TemVolta) AjusteObs.Volta(); throw; } });
            feito = r == null; Mostra(); if (r != null) Diz(r); else sites.Focus();
        }
        async void VoltaTudo()
        {
            if (MessageBox.Show(this, "Voltar o OBS como era antes do ajuste" + (AjusteObs.TemSites ? " e tirar os outros sites?" : "?"), "Voltar como era", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
            string r = await Faz(() => { if (AjusteObs.TemSites) AjusteObs.TiraSites(); if (AjusteObs.TemVolta) AjusteObs.Volta(); return null; }); feito = false; Mostra(); Diz(r ?? "Pronto: o OBS voltou como era.");
        }

        // ---- outros sites
        void AbreSites()
        {
            AjusteObs.Site[] s; try { s = AjusteObs.Sites(pc); } catch (Exception x) { Diz("Não consegui ler os sites: " + x.Message); return; }
            caixas[0].Text = s[0].Chave; caixas[1].Text = s[1].Chave; caixas[2].Text = s[2].Servidor; caixas[3].Text = s[2].Chave; avisoDois.Text = ""; um.Visible = false; dois.Visible = true; trava(false); Mostra(); Conta(); caixas[0].Focus();
        }
        void DizDois(string t, bool bom = false) { avisoDois.ForeColor = bom ? Cor.Verde : Cor.Amarelo; avisoDois.Text = t; }
        void Conta() { int n = 1 + new[] { 0, 1, 3 }.Count(i => caixas[i].Text.Trim() != ""); conta.Text = n == 1 ? "Só a live principal: a internet precisa de uns 8 Mbps de envio (upload)." : n + " sites ao mesmo tempo: a internet precisa de uns " + n * 8 + " Mbps de envio (upload). Se for menos, use menos sites."; }
        async void Guarda()
        {
            string[] v = caixas.Select(c => c.Text.Trim()).ToArray();
            if (new[] { 0, 1, 3 }.Any(i => v[i].Contains(" ") || v[i].Contains("://"))) { DizDois("Uma das chaves parece errada: chave não tem espaço nem endereço."); return; }
            if ((v[2] == "") != (v[3] == "")) { DizDois("No outro site, preencha o endereço e a chave."); return; }
            if (v[2] != "" && !v[2].StartsWith("rtmp://") && !v[2].StartsWith("rtmps://")) { DizDois("O endereço do outro site começa com rtmp:// ou rtmps://"); return; }
            var p = pc; string r = await Faz(() => { var s = AjusteObs.Sites(p); s[0].Chave = v[0]; s[1].Chave = v[1]; s[2].Servidor = v[2]; s[2].Chave = v[3]; return AjusteObs.GuardaSites(p, s); });
            Mostra(); if (r != null) DizDois(r); else DizDois(v[0] + v[1] + v[3] == "" ? "Guardado. A live vai só para o site principal." : "Guardado. Ao começar a live no OBS, os outros sites entram junto.", true);
        }
    }

    class Janela : Form
    {
        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int n);
        [DllImport("user32.dll")] static extern bool SetWindowDisplayAffinity(IntPtr h, uint a);

        readonly float e; readonly Font normal, forte, grande, codigo;
        readonly Panel lado, primeira; readonly PictureBox qr; readonly Label endereco, dica; readonly Botao mostra, outro, prepara, depois, editar, afina, sons, desfaz;
        readonly Situacao obs, tablet, rede; readonly NotifyIcon bandeja; readonly System.Windows.Forms.Timer relogio = new System.Windows.Forms.Timer { Interval = 700 };
        readonly RegisteredWaitHandle espera; readonly AjustePainel painel;

        Servidor srv; string chave; string[] ips = new string[0]; int qual, batida, fechado; string desenhado = "";
        bool preparado, comecou, qrVisivel, veio, liberada = true, ocupada, sair, avisouBandeja, portaPresa;

        int P(double v) => (int)Math.Round(v * e);
        Font F(double t, FontStyle s = FontStyle.Regular, string nome = "Segoe UI") => new Font(nome, (float)(t * e), s, GraphicsUnit.Pixel);

        public Janela(EventWaitHandle chama)
        {
            using (Graphics g = CreateGraphics()) e = g.DpiX / 96f;
            Ajustes.PoeSons(); chave = Ajustes.Chave(); preparado = Ajustes.Preparado; veio = Ajustes.TabletVeio; qrVisivel = !veio; Ajustes.AcertaAtalho();

            normal = F(14); forte = F(16, FontStyle.Bold); grande = F(30, FontStyle.Bold); codigo = F(19, FontStyle.Bold);
            AutoScaleMode = AutoScaleMode.None; ClientSize = new Size(P(800), P(544)); FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen;
            Text = Ajustes.Nome; BackColor = Cor.Fundo; ForeColor = Cor.Tinta; Font = normal; DoubleBuffered = true; Icon = new Icon(new MemoryStream(Ajustes.Recurso("icone.ico")));

            // ---- à esquerda: como o tablet entra
            lado = new Panel { Bounds = new Rectangle(0, 0, P(308), P(544)), BackColor = Cor.Lado };
            qr = new PictureBox { Bounds = new Rectangle(P(28), P(28), P(252), P(252)), BackColor = Cor.Peca, AccessibleName = "QR code para abrir o deck no tablet" }; qr.Paint += PintaQr;
            dica = new Label { Bounds = new Rectangle(P(25), P(292), P(258), P(40)), ForeColor = Cor.Fraca, UseMnemonic = false };
            endereco = new Label { Bounds = new Rectangle(P(24), P(334), P(256), P(58)), Font = codigo, UseMnemonic = false };
            mostra = new Botao("", false, normal, (s, a) => { qrVisivel = !qrVisivel; Desenha(); }) { Bounds = new Rectangle(P(28), P(482), P(252), P(36)) };
            outro = new Botao("Não abriu? Outro endereço", false, normal, (s, a) => { qual++; Desenha(); }) { Bounds = new Rectangle(P(28), P(438), P(252), P(36)), Visible = false };
            lado.Controls.AddRange(new Control[] { qr, dica, endereco, outro, mostra });

            // ---- à direita: a situação de cada parte
            int x = P(340), l = P(432);
            var nome = new Label { Text = Ajustes.Nome, Font = grande, AutoSize = true, Location = new Point(x - P(3), P(22)) };
            obs = new Situacao("OBS", e, forte, normal) { Bounds = new Rectangle(x, P(86), l, P(80)) };
            tablet = new Situacao("Tablet", e, forte, normal) { Bounds = new Rectangle(x, P(172), l, P(80)) };
            rede = new Situacao("Este computador", e, forte, normal) { Bounds = new Rectangle(x, P(258), l, P(80)) };
            editar = new Botao("Editar os botões", true, forte, (s, a) => Abre("http://localhost:" + Ajustes.Porta + "/#editar")) { Bounds = new Rectangle(x, P(358), l, P(48)) };
            afina = new Botao("Ajustar o OBS para jogar e transmitir", false, normal, (s, a) => painel.Abre()) { Bounds = new Rectangle(x, P(418), l, P(44)) };
            sons = new Botao("Pôr meus sons", false, normal, (s, a) => { Ajustes.PoeSons(); Abre(Ajustes.Sons); }) { Bounds = new Rectangle(x, P(482), P(210), P(36)) };
            desfaz = new Botao("Desfazer tudo", false, normal, (s, a) => Desfazer()) { Bounds = new Rectangle(x + P(222), P(482), P(210), P(36)) };

            // ---- primeira vez: explica e espera um clique
            primeira = new Panel { Bounds = new Rectangle(P(308), P(74), P(492), P(470)), BackColor = Cor.Fundo };
            int py = P(4); void Linha(string n, string s, int alto) { if (n != "") primeira.Controls.Add(new Label { Bounds = new Rectangle(P(32), py, P(24), P(22)), Font = forte, ForeColor = Cor.Ciano, Text = n }); primeira.Controls.Add(new Label { Bounds = new Rectangle(P(n == "" ? 32 : 58), py, P(n == "" ? 432 : 406), P(alto)), Font = F2, UseMnemonic = false, Text = s }); py += P(alto + 10); }
            Linha("", "Primeira vez neste computador. Com um clique eu:", 24);
            Linha("1", "Ligo a conexão do OBS, protegida por senha.", 24);
            Linha("2", "Libero a entrada do tablet, só para aparelhos da sua rede. O Windows vai pedir permissão: clique em Sim.", 44);
            Linha("3", "Ponho um atalho na área de trabalho.", 24);
            Linha("", "Dá para desfazer tudo depois, no botão Desfazer tudo.", 24);
            prepara = new Botao("Preparar este computador", true, forte, (s, a) => Preparar()) { Bounds = new Rectangle(P(32), P(258), l, P(52)) };
            depois = new Botao("Agora não", false, normal, (s, a) => { comecou = true; primeira.Visible = false; editar.Focus(); Passo(); }) { Bounds = new Rectangle(P(32), P(322), l, P(36)) };
            primeira.Controls.AddRange(new Control[] { prepara, depois }); primeira.Visible = !preparado; comecou = preparado;
            painel = new AjustePainel(e, forte, normal, F2, v => { ocupada = v; desenhado = ""; Desenha(); }, Abre) { Bounds = new Rectangle(P(308), P(74), P(492), P(470)), Visible = false }; painel.VisibleChanged += (s, a) => { desenhado = ""; Desenha(); if (!painel.Visible) afina.Focus(); };
            Controls.AddRange(new Control[] { primeira, painel, lado, nome, obs, tablet, rede, editar, afina, sons, desfaz }); primeira.BringToFront();

            var menu = new ContextMenuStrip(); menu.Items.Add("Abrir janela", null, (s, a) => Mostra()); menu.Items.Add("Editar os botões", null, (s, a) => editar.PerformClick()); menu.Items.Add(new ToolStripSeparator()); menu.Items.Add("Fechar o deck", null, (s, a) => { sair = true; Close(); });
            bandeja = new NotifyIcon { Icon = Icon, Text = Ajustes.Nome, ContextMenuStrip = menu, Visible = true }; bandeja.MouseClick += (s, a) => { if (a.Button == MouseButtons.Left) Mostra(); }; bandeja.BalloonTipClicked += (s, a) => Mostra();

            espera = ThreadPool.RegisterWaitForSingleObject(chama, (s, t) => { try { BeginInvoke((Action)Mostra); } catch { } }, null, -1, false);
            relogio.Tick += (s, a) => Passo(); relogio.Start();
            Shown += (s, a) => { if (preparado) { ConfereRede(); editar.Focus(); } else prepara.Focus(); Passo(); };
        }

        protected override void OnHandleCreated(EventArgs a) { base.OnHandleCreated(a); try { int um = 1; DwmSetWindowAttribute(Handle, 20, ref um, 4); } catch { } }
        void Mostra() { Show(); if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Activate(); BringToFront(); }
        void Abre(string o) { try { Process.Start(new ProcessStartInfo(o) { UseShellExecute = true })?.Dispose(); } catch (Exception x) { MessageBox.Show(this, "O Windows não abriu:\n" + o + "\n\n" + x.Message, Ajustes.Nome); } }

        // fechar no X só esconde: assim ninguém derruba o deck no meio da live
        protected override void OnFormClosing(FormClosingEventArgs a)
        {
            if (!sair && a.CloseReason == CloseReason.UserClosing && comecou)
            {
                a.Cancel = true; Hide(); if (!avisouBandeja) { avisouBandeja = true; bandeja.ShowBalloonTip(6000, "O deck continua ligado", "Ele está aqui, perto do relógio. Para fechar: botão direito, Fechar o deck.", ToolTipIcon.Info); }
                return;
            }
            relogio.Stop(); espera.Unregister(null); bandeja.Visible = false; bandeja.Dispose(); srv?.Desliga(); base.OnFormClosing(a);
        }

        // ---------------------------------------------------------------- o que acontece a cada instante
        void Passo()
        {
            batida++; if (batida % 8 == 1) LeEnderecos();
            if (comecou && srv == null && !ocupada) Liga();
            fechado = Ajustes.ObsAberto() ? 0 : fechado + 1;
            string estado = srv != null && srv.ObsLigado ? "ligado" : Ajustes.EstadoObs();
            // o OBS grava as configurações ao sair, então espera ele fechar de vez
            if (preparado && !ocupada && estado == "desligado" && fechado >= 3) try { if (Ajustes.MudaObs(true)) estado = Ajustes.EstadoObs(); } catch (Exception x) when (x is IOException || x is UnauthorizedAccessException) { }
            DizObs(estado); DizTablet(); DizRede(); Desenha(); painel.Passo(fechado < 2);
        }
        void Liga()
        {
            var s = new Servidor { Tela = Ajustes.Recurso("tela.html"), Icone = Ajustes.Recurso("icone.png"), PastaSons = Ajustes.Sons, Dados = Ajustes.Dados, ObsJson = Ajustes.ObsJson, ObsIni = Ajustes.ObsIni, PastaVideos = Ajustes.Videos, ProcessoObs = Ajustes.ProcessoObs, Porta = Ajustes.Porta, Chave = chave };
            try { s.Liga(); srv = s; portaPresa = false; } catch (SocketException) { portaPresa = true; }   // tenta de novo no próximo passo
        }
        void LeEnderecos() { try { ips = Servidor.Enderecos(); } catch { } }

        void DizObs(string estado)
        {
            if (srv != null && srv.ObsLigado) obs.Diz(Cor.Verde, "Conectado.");
            else if (estado == "nunca") obs.Diz(Cor.Amarelo, "Não achei o OBS neste computador. Abra o OBS uma vez, feche e volte aqui.");
            else if (estado == "desligado" && !preparado) obs.Diz(Cor.Amarelo, "A conexão do OBS está desligada.", "Preparar", Preparar);
            else if (estado == "desligado") obs.Diz(Cor.Amarelo, fechado == 0 ? "Feche o OBS uma vez, para eu ligar a conexão dele. Se estiver em live, termine antes." : "Ligando a conexão…");
            else if (srv != null && srv.Motivo == "senha") obs.Diz(Cor.Amarelo, "O OBS recusou a senha. Feche e abra o OBS.");
            else if (srv != null && srv.Motivo == "servidor") obs.Diz(Cor.Amarelo, "Está aberto, mas não responde. Feche e abra o OBS.");
            else obs.Diz(Cor.Linha, "Tudo pronto. Esperando o OBS abrir.");
        }
        void DizTablet()
        {
            int n = srv == null ? 0 : srv.TelasDeFora;
            if (n > 0 && !veio) { veio = true; Ajustes.TabletVeio = true; qrVisivel = false; }
            if (n > 0) tablet.Diz(Cor.Verde, n == 1 ? "Conectado." : n + " telas conectadas.");
            else tablet.Diz(Cor.Linha, veio ? "Esperando. Abra no tablet a página do deck, ou mostre o QR code de novo." : "No mesmo Wi-Fi deste computador, aponte a câmera do tablet para o código e toque no link.");
        }
        void DizRede()
        {
            if (portaPresa) rede.Diz(Cor.Amarelo, "Outro programa usa a porta " + Ajustes.Porta + ". Se for a janela antiga do deck, feche ela.");
            else if (ips.Length == 0) rede.Diz(Cor.Amarelo, "Está sem rede. Ligue o Wi-Fi ou o cabo.");
            else if (!preparado) rede.Diz(Cor.Amarelo, "Ainda não foi preparado. O tablet pode não conseguir entrar.", "Preparar", Preparar);
            else if (!liberada) rede.Diz(Cor.Amarelo, "Faltou a permissão da rede. Sem ela o tablet não entra.", "Permitir", Preparar);
            else rede.Diz(Cor.Verde, "Pronto para o tablet entrar.");
        }

        // ---------------------------------------------------------------- preparar e desfazer
        async void ConfereRede() { liberada = await Task.Run(() => Ajustes.PortaLiberada()); DizRede(); }
        async void Preparar()
        {
            if (ocupada) return; ocupada = true; prepara.Enabled = depois.Enabled = false; prepara.Text = "O Windows vai pedir permissão: clique em Sim";
            liberada = await Task.Run(() => Ajustes.LiberaPorta());
            if (!preparado) { Ajustes.PoeAtalho(); Ajustes.MarcaPreparado(); preparado = true; }
            ocupada = false; comecou = true; prepara.Enabled = depois.Enabled = true; prepara.Text = "Preparar este computador"; primeira.Visible = false; editar.Focus(); Passo();
        }
        async void Desfazer()
        {
            if (ocupada) return;
            if (MessageBox.Show(this, "Desligar a conexão do OBS, voltar o OBS como era antes do ajuste, tirar os outros sites, fechar a porta e tirar o atalho?\n\nSeus botões e sons continuam guardados.", "Desfazer tudo", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
            if (Ajustes.ObsAberto()) { MessageBox.Show(this, "Feche o OBS primeiro. Com ele aberto, a mudança não fica.", "Desfazer tudo"); return; }
            ocupada = true; relogio.Stop(); srv?.Desliga(); string r = await Task.Run(() => { try { return Ajustes.Desfaz(); } catch (Exception x) { return "Parei no meio: " + x.Message; } });
            MessageBox.Show(this, r + "\nPara apagar também o programa, jogue o arquivo Deck da Live fora.\nSeus botões estão em " + Ajustes.Dados, "Desfazer tudo"); sair = true; Close();
        }

        // ---------------------------------------------------------------- QR code
        string Ip => ips.Length == 0 ? null : ips[qual % ips.Length];
        void Desenha()
        {
            bool da = srv != null && Ip != null; string agora = comecou + "|" + da + "|" + qrVisivel + "|" + Ip + "|" + ips.Length + "|" + veio + "|" + painel.Segredo; if (agora == desenhado) return; desenhado = agora;
            bool ve = da && qrVisivel; endereco.Text = ve ? Ip + ":" + Ajustes.Porta + "\n" + chave : ""; outro.Visible = ve && ips.Length > 1; mostra.Visible = da; mostra.Text = qrVisivel ? "Esconder o QR code" : "Mostrar o QR code";
            dica.Text = ve ? "Sem câmera? Digite no navegador do tablet este endereço e o código:" : ""; qr.BackColor = ve ? Color.White : Cor.Peca; qr.Invalidate();
            try { SetWindowDisplayAffinity(Handle, ve || painel.Segredo ? 0x11u : 0u); } catch { }   // com o código ou as chaves à vista, a janela não sai na captura de tela do OBS
        }
        void PintaQr(object o, PaintEventArgs a)
        {
            if (srv != null && Ip != null && qrVisivel)
            {
                bool[,] m = Qr.Faz("http://" + Ip + ":" + Ajustes.Porta + "/#" + chave); int t = qr.Width / (Qr.Lado + 6), b = (qr.Width - t * Qr.Lado) / 2;
                for (int y = 0; y < Qr.Lado; y++) for (int x = 0; x < Qr.Lado; x++) if (m[y, x]) a.Graphics.FillRectangle(Brushes.Black, b + x * t, b + y * t, t, t);
                return;
            }
            string s = !comecou ? "O QR code do tablet aparece aqui" : srv == null || Ip == null ? "Sem QR code por enquanto" : "QR code escondido, para não aparecer na live";
            var r = new Rectangle(P(24), 0, qr.Width - P(48), qr.Height); TextRenderer.DrawText(a.Graphics, s, F2, r, Cor.Fraca, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix);
        }
        Font f2; Font F2 => f2 ?? (f2 = F(15));
    }
}
