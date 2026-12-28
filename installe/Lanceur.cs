// Ouvre l'éditeur sans fenêtre noire. Un second clic ramène la fenêtre déjà ouverte.
using System; using System.Diagnostics; using System.IO; using System.Net; using System.Reflection; using System.Runtime.InteropServices; using System.Text; using System.Threading; using System.Windows.Forms;
[assembly: AssemblyTitle("Arpent Rust Editor")] [assembly: AssemblyProduct("Arpent Rust Editor")] [assembly: AssemblyDescription("Unofficial map editor for Rust")] [assembly: AssemblyVersion("VERSION")]
static class Lanceur {
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int n); [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  static bool fr = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "fr"; static string L(string f, string e) { return fr ? f : e; }
  static bool Ouvert(string donnees) { try { int port = 28140; try { port = int.Parse(File.ReadAllText(Path.Combine(donnees, "cache", "adresse.txt")).Trim()); } catch { } var q = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/etat"); q.Proxy = null; q.Timeout = 1500; using (var r = new StreamReader(q.GetResponse().GetResponseStream())) return r.ReadToEnd().Contains("\"etape\""); } catch { return false; } }
  static string Cite(string a) { return "\"" + a.TrimEnd('\\').Replace("\"", "") + "\""; }
  [STAThread] static int Main(string[] args) {
    string ici = AppDomain.CurrentDomain.BaseDirectory, app = Path.Combine(ici, "app"), node = Path.Combine(ici, "moteur", "arpent-moteur.exe"), donnees = Environment.GetEnvironmentVariable("ARPENT_DONNEES"), cartes = Environment.GetEnvironmentVariable("ARPENT_CARTES"); bool portable = File.Exists(Path.Combine(ici, "portable.txt"));
    if (!Environment.Is64BitOperatingSystem) { MessageBox.Show(L("Il faut un Windows 64 bits.", "A 64-bit Windows is required."), "Arpent Rust Editor"); return 1; }
    if (!File.Exists(node) || !Directory.Exists(app)) { MessageBox.Show(L("Des fichiers manquent. Si tu viens de télécharger la version portable, extrais d’abord tout le dossier zip, puis relance.", "Some files are missing. If you just downloaded the portable version, extract the whole zip folder first, then try again."), "Arpent Rust Editor", MessageBoxButtons.OK, MessageBoxIcon.Warning); return 1; }
    if (string.IsNullOrEmpty(donnees)) donnees = portable ? Path.Combine(ici, "donnees") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ArpentRustEditor");
    if (string.IsNullOrEmpty(cartes)) cartes = portable ? Path.Combine(ici, "cartes") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Arpent Rust Editor");
    bool neuf; using (var m = new Mutex(true, "ArpentRustEditorLanceur", out neuf)) {
      if (args.Length == 0 && (!neuf || Ouvert(donnees))) { foreach (var p in Process.GetProcessesByName("msedge")) if (p.MainWindowTitle.Contains("Arpent Rust Editor")) { if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9); SetForegroundWindow(p.MainWindowHandle); break; } return 0; }
      string journal = Path.Combine(donnees, "journal.txt"); var fin = new StringBuilder();
      try { Directory.CreateDirectory(donnees); if (File.Exists(journal)) File.Copy(journal, Path.Combine(donnees, "journal-avant.txt"), true); File.WriteAllText(journal, DateTime.Now.ToString("s") + " VERSION " + Environment.OSVersion + "\r\n"); }
      catch (Exception e) { MessageBox.Show(L("Impossible d’écrire dans ", "Cannot write to ") + donnees + "\n\n" + e.Message, "Arpent Rust Editor", MessageBoxButtons.OK, MessageBoxIcon.Error); return 1; }
      var s = new ProcessStartInfo(node) { WorkingDirectory = app, UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8 };
      s.EnvironmentVariables["ARPENT_DONNEES"] = donnees; s.EnvironmentVariables["ARPENT_CARTES"] = cartes; s.EnvironmentVariables.Remove("NODE_OPTIONS"); s.EnvironmentVariables.Remove("PYTHONHOME"); s.EnvironmentVariables.Remove("PYTHONPATH"); s.EnvironmentVariables["PYTHONNOUSERSITE"] = "1";
      s.Arguments = "--no-warnings coeur/serveur.ts"; foreach (var a in args) s.Arguments += " " + Cite(a);
      var verrou = new object(); DataReceivedEventHandler note = (o, e) => { if (e.Data == null) return; lock (verrou) { fin.AppendLine(e.Data); if (fin.Length > 3000) fin.Remove(0, fin.Length - 3000); try { File.AppendAllText(journal, e.Data + "\r\n"); } catch { } } };
      using (var p = Process.Start(s)) { p.OutputDataReceived += note; p.ErrorDataReceived += note; p.BeginOutputReadLine(); p.BeginErrorReadLine(); p.WaitForExit();
        if (p.ExitCode != 0 && Array.IndexOf(args, "--sans-fenetre") < 0) MessageBox.Show(L("L’éditeur s’est arrêté. Ton travail est gardé : relance-le, il reprendra où tu en étais.\n\nSi ça revient, le détail est dans :\n", "The editor stopped. Your work is safe: start it again to pick up where you left off.\n\nIf it keeps happening, the details are in:\n") + journal, "Arpent Rust Editor", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        return p.ExitCode; } } }
}
