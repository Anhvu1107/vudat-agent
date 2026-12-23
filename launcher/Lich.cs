using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using System.Drawing;
using System.Threading;
using System.Text;

internal sealed class VuDatLich : ApplicationContext {
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly NotifyIcon icon = new NotifyIcon();
    readonly Control dispatch = new Control();
    readonly ToolStripMenuItem restore = new ToolStripMenuItem("Mở bảng điều khiển");
    readonly ToolStripMenuItem quit = new ToolStripMenuItem("Thoát và dừng hẹn giờ");
    Process app;
    string next = "";
    bool hidden;
    bool ready;
    void Tip(string s) {
        icon.BalloonTipTitle="Trợ lý Vũ Đạt";
        icon.BalloonTipText=s;
        icon.ShowBalloonTip(4500);
    }
    void OnUI(Action fn) {
        if(!dispatch.IsDisposed && dispatch.IsHandleCreated) {
            try {dispatch.BeginInvoke(fn);} catch(InvalidOperationException){}
        }
    }
    void Interpret(string s) {
        if(s=="VD:BACKGROUND"||s=="VD:OPEN") {next=s; ready=false;return;}
        if(s=="VD:READY"||s=="VD:HIDDEN"){
            ready=true; restore.Enabled=hidden;quit.Enabled=true;
            icon.Text=hidden?"Vũ Đạt • Đang chạy nền":"Vũ Đạt • Bảng điều khiển";
            if(hidden)Tip("Lịch đang chạy nền. Nhấp đúp biểu tượng Vũ Đạt để mở lại.");
        }
        if(s=="VD:RUNNING")icon.Text="Vũ Đạt • Đang xử lý bài";
        if(s=="VD:DONE"||s=="VD:CHECK"){
            icon.Text=hidden?"Vũ Đạt • Đang chạy nền":"Vũ Đạt • Bảng điều khiển";
            if(hidden)Tip(s=="VD:DONE"?"Đã xử lý một lịch. Xem Lịch sử để biết kết quả.":"Có lịch cần kiểm tra. Hãy mở lại bảng điều khiển.");
        }
        if(s=="VD:BUSY")Tip("Đang xử lý một bài. Thử lại sau khi lượt này kết thúc.");
    }
    void Send(string line) {
        if(!ready||app==null||app.HasExited)return;
        try {app.StandardInput.WriteLine(line);app.StandardInput.Flush();} catch(IOException){}
    }
    void Start(bool background,bool switching) {
        hidden=background;ready=false;restore.Enabled=false;quit.Enabled=false;next="";
        icon.Text="Vũ Đạt • Đang mở";
        string node=Path.Combine(root,"runtime","node.exe");
        if(!File.Exists(node))node="node.exe";
        var info=new ProcessStartInfo(node,"\""+Path.Combine(root,"app.cjs")+"\" --tray"+
            (background?" --background":"")+(switching?" --switch":"")){
            UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=root,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
            StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8
        };
        var child=new Process{StartInfo=info};
        app=child;
        child.OutputDataReceived+=(o,e)=>{if(e.Data!=null)OnUI(()=>{if(app==child)Interpret(e.Data);});};
        child.ErrorDataReceived+=(o,e)=>{};
        child.Start();child.BeginOutputReadLine();child.BeginErrorReadLine();
        ThreadPool.QueueUserWorkItem(_=>{
            child.WaitForExit();
            int result=child.ExitCode;
            OnUI(()=>{
                child.Dispose();app=null;
                if(result==0&&next!=""){
                    try { Start(next=="VD:BACKGROUND",true);return; }
                    catch(Exception e){MessageBox.Show(e.Message,"Vũ Đạt");}
                }
                if(result!=0)MessageBox.Show("Trợ lý đã dừng. Đóng phiên Vũ Đạt khác nếu đang mở, kiểm tra Chrome hoặc Edge rồi mở lại.","Vũ Đạt • Lịch đăng",MessageBoxButtons.OK,MessageBoxIcon.Warning);
                icon.Visible=false;icon.Dispose();dispatch.Dispose();ExitThread();
            });
        });
    }
    VuDatLich(bool background) {
        dispatch.CreateControl();
        icon.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        var menu=new ContextMenuStrip();
        menu.Items.Add(restore);menu.Items.Add(quit);
        icon.ContextMenuStrip=menu;
        icon.DoubleClick+=(o,e)=>{if(hidden)Send("OPEN");else Tip("Bảng điều khiển đang mở trong Chrome hoặc Edge.");};
        restore.Click+=(o,e)=>Send("OPEN");
        quit.Click+=(o,e)=>Send("EXIT");
        icon.Visible=true;Start(background,false);
    }
    [STAThread] static void Main(string[] args){
        Application.EnableVisualStyles();
        bool first;
        using(var guard=new Mutex(true,@"Local\VuDatLichAgent",out first)){
            if(!first){MessageBox.Show("Trợ lý đang chạy. Nhấp đúp biểu tượng Vũ Đạt gần đồng hồ Windows để mở lại.","Vũ Đạt");return;}
            try{Application.Run(new VuDatLich(Array.IndexOf(args,"--background")>=0));}
            catch(Exception e){MessageBox.Show(e.Message,"Vũ Đạt");}
        }
    }
}
