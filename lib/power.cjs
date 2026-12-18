'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
// Optional, process-scoped power request. No changes to Windows power plans or screen locking.
function keepAwake(onChange) {
  let child = null;
  const command = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class VDExecution {
  [DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);
}
'@
$last = ''
try {
  while (Get-Process -Id $NODEPID -ErrorAction SilentlyContinue) {
    $ac = [System.Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus -eq 'Online'
    $request = if ($ac) { [uint32]2147483649 } else { [uint32]2147483648 }
    $ok = [VDExecution]::SetThreadExecutionState($request)
    $status = if (-not $ok) { 'failed' } elseif ($ac) { 'awake' } else { 'battery' }
    if ($last -ne $status) { [Console]::WriteLine($status); $last = $status }
    Start-Sleep -Seconds 5
  }
} finally { [void][VDExecution]::SetThreadExecutionState([uint32]2147483648) }
`.replace('$NODEPID', String(process.pid));
  function stop() {
    if (child) {
      const old = child;
      child = null;
      old.kill();
    }
    onChange('off');
  }
  function sync(jobs) {
    const need = jobs.some((j) => j.awake && ['queued', 'working'].includes(j.status));
    if (!need) {
      if (child) stop();
      return;
    }
    if (child) return;
    onChange('starting');
    const proc = (child = spawn(
      path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', command],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
    ));
    proc.stdout.on('data', (bytes) => {
      const line = bytes.toString().trim();
      if (child === proc && ['awake', 'battery', 'failed'].includes(line)) onChange(line);
    });
    const gone = () => {
      if (child === proc) {
        child = null;
        onChange('failed');
      }
    };
    proc.once('error', gone);
    proc.once('exit', gone);
  }
  return { sync, stop };
}
module.exports = { keepAwake };
