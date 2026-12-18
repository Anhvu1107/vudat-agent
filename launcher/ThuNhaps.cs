using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using System.Text;
internal static class VuDatPreview {
    [STAThread]
    static int Main() {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        string node = Path.Combine(dir,"runtime","node.exe");
        if (!File.Exists(node)) node=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
        string program = Path.Combine(dir, "app.cjs");
        try {
            if (!File.Exists(program) || !Directory.Exists(Path.Combine(dir, "node_modules", "playwright-core")))
                throw new Exception("Giải nén toàn bộ thư mục VuDat-Agent rồi mở tệp tại đó.");
            if (!File.Exists(node)) node = "node.exe";
            var start = new ProcessStartInfo(node, "\""+program+"\" --draft-only") {
                UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = dir,
                RedirectStandardError = true, StandardErrorEncoding = Encoding.UTF8
            };
            using (var child = Process.Start(start)) {
                string error = child.StandardError.ReadToEnd();
                child.WaitForExit();
                if (child.ExitCode != 0)
                    throw new Exception(error.Contains("trình duyệt riêng") ?
                    "Hãy đóng cửa sổ Trợ lý Vũ Đạt cũ rồi mở lại. Nếu vẫn gặp lỗi, kiểm tra Chrome hoặc Edge." :
                    "Không mở được trợ lý. Kiểm tra Node.js, Chrome và bộ tệp đã giải nén.");
            }
            return 0;
        } catch (Exception e) {
            MessageBox.Show(e.Message, "Vũ Đạt • Điền nháp", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 1;
        }
    }
}
