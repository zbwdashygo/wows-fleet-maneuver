using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly: AssemblyTitle("战舰机动助手")]
[assembly: AssemblyDescription("战舰世界 · 离线机动图与回放")]
[assembly: AssemblyProduct("战舰机动助手")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

internal static class Program {
    internal const string Title = "战舰机动助手";
    internal static readonly string Home = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FleetManeuver");
    private static byte[] Payload(string name) {
        using (Stream s = typeof(Program).Assembly.GetManifestResourceStream(name)) {
            if (s == null) throw new FileNotFoundException("缺少内嵌资源 " + name);
            using (var rd = new BinaryReader(s)) return rd.ReadBytes((int)s.Length);
        }
    }
    private static string Digest(byte[] content) {
        using (var hash = SHA256.Create()) return BitConverter.ToString(hash.ComputeHash(content)).Replace("-", "");
    }
    private static string Stage(string kind, string name) {
        byte[] data = Payload(name);
        string hash = Digest(data);
        string dir = Path.Combine(Home, kind, hash.Substring(0, 20));
        string target = Path.Combine(dir, name);
        Directory.CreateDirectory(dir);
        if (!File.Exists(target) || Digest(File.ReadAllBytes(target)) != hash) {
            string temp = Path.Combine(dir, Guid.NewGuid().ToString("N") + ".tmp");
            try {
                File.WriteAllBytes(temp, data);
                if (File.Exists(target)) File.Replace(temp, target, null);
                else File.Move(temp, target);
            } catch (IOException) {
                if (!File.Exists(target) || Digest(File.ReadAllBytes(target)) != hash) throw;
            } finally { if (File.Exists(temp)) File.Delete(temp); }
        }
        return dir;
    }
    private static Assembly Resolve(object sender, ResolveEventArgs args) {
        var name = new AssemblyName(args.Name).Name;
        if (name == "Microsoft.Web.WebView2.Core" || name == "Microsoft.Web.WebView2.WinForms")
            return Assembly.Load(Payload(name + ".dll"));
        return null;
    }
    [STAThread]
    private static void Main() {
        try {
            AppDomain.CurrentDomain.AssemblyResolve += Resolve;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            string loader = Stage("Runtime","WebView2Loader.dll");
            string www = Stage("Pages","app.html");
            Stage("Notices","LICENSE.txt");
            Stage("Notices","NOTICE.txt");
            Application.Run(new MainWindow(loader, www));
        } catch (Exception ex) {
            MessageBox.Show("无法打开机动助手。\n" + ex.GetBaseException().Message, Title,
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}

internal sealed class MainWindow : Form {
    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int length);
    private readonly string loader;
    private readonly string pages;
    private const string Host = "fleet.localhost";
    private const string Url = "https://fleet.localhost/app.html";
    private WebView2 web;
    private Label status;
    private bool quitting;
    internal MainWindow(string loader, string pages) {
        this.loader = loader;
        this.pages = pages;
        Text = Program.Title;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(6, 20, 31);
        AutoScaleMode = AutoScaleMode.None;
        var desk = Screen.FromPoint(Cursor.Position).WorkingArea;
        double scale;
        using (var screenDC = Graphics.FromHwnd(IntPtr.Zero)) scale = screenDC.DpiX / 96d;
        int width = (int)Math.Round(1340 * scale);
        int height = (int)Math.Round(900 * scale);
        Size = new Size(Math.Min(width,desk.Width), Math.Min(height,desk.Height));
        MinimumSize = new Size(Math.Min(940,desk.Width), Math.Min(680,desk.Height));
        StartPosition = FormStartPosition.Manual;
        Location = new Point(desk.Left + (desk.Width - Width) / 2, desk.Top + (desk.Height - Height) / 2);
        if (desk.Width <= width || desk.Height <= height) WindowState = FormWindowState.Maximized;
        status = new Label { Dock = DockStyle.Fill, Text = "正在打开机动图…",
            ForeColor = Color.FromArgb(105,230,213), TextAlign = ContentAlignment.MiddleCenter,
            Font = new Font("Microsoft YaHei UI", 13F) };
        Controls.Add(status);
    }
    private void AdaptScale() {
        if (web == null || web.CoreWebView2 == null || quitting || WindowState == FormWindowState.Minimized) return;
        double scale;
        using (var g = CreateGraphics()) scale = g.DpiX / 96d;
        double fit = Math.Min(ClientSize.Width/928d,ClientSize.Height/655d);
        double zoom = Math.Max(0.25, Math.Min(1, fit / scale));
        if (Math.Abs(web.ZoomFactor - zoom) > 0.001) web.ZoomFactor = zoom;
    }
    private static bool Internal(string s) {
        int n = s.IndexOf('#');
        return (n < 0 ? s : s.Substring(0, n)).Equals(Url, StringComparison.OrdinalIgnoreCase);
    }
    protected override void OnHandleCreated(EventArgs e) {
        base.OnHandleCreated(e);
        int dark = 1;
        DwmSetWindowAttribute(Handle,20,ref dark,4);
    }
    protected override async void OnShown(EventArgs e) {
        base.OnShown(e);
        try {
            CoreWebView2Environment.SetLoaderDllFolderPath(loader);
            var options = new CoreWebView2EnvironmentOptions();
            options.Language = "zh-CN";
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Home,"Browser"), options);
            if (quitting) return;
            web = new WebView2 { Dock = DockStyle.Fill, AllowExternalDrop = false, DefaultBackgroundColor = BackColor };
            Controls.Add(web);
            await web.EnsureCoreWebView2Async(env);
            if (quitting) return;
            var core = web.CoreWebView2;
            var settings = core.Settings;
            settings.AreBrowserAcceleratorKeysEnabled = false;
            settings.AreDefaultContextMenusEnabled = false;
            settings.AreDevToolsEnabled = false;
            settings.IsStatusBarEnabled = false;
            settings.IsZoomControlEnabled = false;
            settings.IsBuiltInErrorPageEnabled = false;
            settings.IsGeneralAutofillEnabled = false;
            settings.IsPasswordAutosaveEnabled = false;
            settings.AreHostObjectsAllowed = false;
            settings.IsWebMessageEnabled = false;
            core.SetVirtualHostNameToFolderMapping(Host, pages, CoreWebView2HostResourceAccessKind.Deny);
            core.NewWindowRequested += (s, a) => { a.Handled = true; };
            core.NavigationStarting += (s, a) => { if (!Internal(a.Uri)) a.Cancel = true; };
            core.PermissionRequested += (s, a) => { a.State = CoreWebView2PermissionState.Deny; };
            core.NavigationCompleted += (s, a) => {
                if (quitting) return;
                if (a.IsSuccess) {
                    status.Visible = false;
                    web.BringToFront();
                    web.Focus();
                } else if (a.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled) {
                    status.Text = "无法打开离线机动图。\n" + a.WebErrorStatus.ToString();
                    status.Show();
                    status.BringToFront();
                }
            };
            core.WindowCloseRequested += (s,a) => { if (!quitting) Close(); };
            Resize += (s, a) => AdaptScale();
            AdaptScale();
            core.Navigate(Url);
        } catch (Exception ex) {
            if (quitting) return;
            status.BringToFront();
            status.Text = "无法启动内置浏览器。请确认 Microsoft Edge WebView2 运行时已安装。\n" +
                ex.GetBaseException().Message;
        }
    }
    protected override void OnFormClosing(FormClosingEventArgs e) {
        quitting = true;
        base.OnFormClosing(e);
        if (e.Cancel) { quitting = false; return; }
        if (web != null) { web.Dispose(); web = null; }
    }
}
