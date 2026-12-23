'use strict';
const path=require('node:path');
const fs=require('node:fs');
const { execFileSync }=require('node:child_process');
const { fail }=require('./store.cjs');
const escapeXML = value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

// Windows Task Scheduler prompts for and stores the user's Windows credentials.
// This application only prepares a task definition pointing to this installation.
function taskXML(root, sid) {
  if (!/^S-1-\d+(?:-\d+)+$/.test(sid)) fail('Không xác định được người dùng Windows.');
  const home=escapeXML(root);
  return String.raw`<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.3" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Vũ Đạt • Khởi động bot sau khi máy bật. Dừng bằng Dung-VPS.cmd trước khi mở bảng điều khiển.</Description></RegistrationInfo>
  <Triggers><BootTrigger><Enabled>true</Enabled><Delay>PT45S</Delay></BootTrigger></Triggers>
  <Principals><Principal id="Owner">
    <UserId>${sid}</UserId><LogonType>Password</LogonType><RunLevel>LeastPrivilege</RunLevel>
  </Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <RestartOnFailure><Interval>PT2M</Interval><Count>6</Count></RestartOnFailure>
  </Settings>
  <Actions Context="Owner"><Exec>
    <Command>${home}\runtime\node.exe</Command>
    <Arguments>"${home}\app.cjs" --daemon</Arguments>
    <WorkingDirectory>${home}</WorkingDirectory>
  </Exec></Actions>
</Task>`;
}
function exportTask(downloads) {
  const home=path.resolve(__dirname,'..');
  if (!fs.existsSync(path.join(home,'runtime','node.exe'))) fail('Thiếu runtime/node.exe.');
  const text=execFileSync(path.join(process.env.SystemRoot,'System32','whoami.exe'),
    ['/user','/fo','csv','/nh'],{windowsHide:true,timeout:5000,encoding:'utf8'});
  const xml=taskXML(home,text.match(/S-1-\d+(?:-\d+)+/)?.[0] || '');
  fs.mkdirSync(downloads,{recursive:true});
  const file=path.join(downloads,'VuDat-VPS-'+Date.now()+'.xml');
  fs.writeFileSync(file,'\ufeff'+xml,{encoding:'utf16le',flag:'wx'});
  return file;
}
module.exports={taskXML,exportTask};
