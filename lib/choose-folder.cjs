'use strict';
const { execFile } = require('node:child_process');
const path = require('node:path');
const { folder } = require('./inbox.cjs');
function chooseFolder() {
  const cmd = String.raw`
    Add-Type -AssemblyName System.Windows.Forms
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    $d=New-Object System.Windows.Forms.FolderBrowserDialog
    $d.Description="Vu Dat - Chon thu muc anh duoc phep dang"
    $d.ShowNewFolderButton=$true
    $owner=New-Object System.Windows.Forms.Form
    $owner.TopMost=$true
    $owner.ShowInTaskbar=$false
    $owner.Opacity=0
    $owner.Show()
    try {
      if($d.ShowDialog($owner) -eq "OK"){ [Console]::WriteLine($d.SelectedPath) }
    }finally{ $d.Dispose(); $owner.Dispose() }
  `;
  return new Promise((resolve, reject) => {
    execFile(
      path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-STA', '-Command', cmd],
      { windowsHide: true, encoding: 'utf8' },
      (err, stdout) => {
        if (err) return reject(Error('Không mở được hộp chọn. Bạn có thể dán đường dẫn thư mục.'));
        resolve(stdout.trim());
      }
    );
  });
}
function openFolder(value) {
  const dir = folder(value);
  execFile(path.join(process.env.SystemRoot, 'explorer.exe'), [dir], { windowsHide: false }, () => {});
  return true;
}
module.exports = { chooseFolder, openFolder };
