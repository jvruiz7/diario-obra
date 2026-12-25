// Janela de mentira para a prova do programa: anota as teclas que recebem o foco. Com "fecha", clica no X da janela do deck.
//   Compile como WinExe para .NET Framework 4.7.2, com System.Windows.Forms.
using System; using System.IO; using System.Runtime.InteropServices; using System.Windows.Forms;
class Escuta : Form
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string c, string t); [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
    protected override bool ProcessCmdKey(ref Message m, Keys k) { File.AppendAllText(@"C:\teclas.txt", k + "\n"); return true; }
    [STAThread] static void Main(string[] a)
    {
        if (a.Length > 0 && a[0] == "fecha") { PostMessage(FindWindow(null, "Deck da Live"), 0x112, (IntPtr)0xF060, IntPtr.Zero); return; }
        Application.Run(new Escuta { Text = "Escuta", Width = 300, Height = 200, StartPosition = FormStartPosition.Manual, Left = 900, Top = 500 });
    }
}
