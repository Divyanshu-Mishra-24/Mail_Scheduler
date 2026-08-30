import { spawnSync } from 'node:child_process';

const portsToClear = [3001, 5173, 5174, 5175];

function runPowerShell(command) {
  return spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function clearWindowsPorts() {
  const psScript = `
    $ports = @(3001, 5173, 5174, 5175);
    $processIds = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
      Where-Object { $ports -contains $_.LocalPort } |
      Select-Object -ExpandProperty OwningProcess -Unique;

    if (-not $processIds) {
      Write-Output 'No stale Node listeners found on the configured dev ports.';
      return;
    }

    foreach ($processId in $processIds) {
      try {
        $process = Get-Process -Id $processId -ErrorAction Stop;
        if ($process.ProcessName -match 'node|vite') {
          Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue;
          Write-Output "Stopped stale process $processId ($($process.ProcessName)).";
        }
      } catch {
        Write-Output "Process $processId already exited.";
      }
    }
  `;

  const result = runPowerShell(psScript);
  if (result.stdout) console.log(result.stdout.trim());
  if (result.stderr) console.error(result.stderr.trim());
}

function clearUnixPorts() {
  const output = spawnSync('bash', ['-lc', `for port in ${portsToClear.join(' ')}; do lsof -ti tcp:$port 2>/dev/null | xargs -r kill -9; done; echo 'Checked Unix ports.'`], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  if (output.stdout) console.log(output.stdout.trim());
  if (output.stderr) console.error(output.stderr.trim());
}

if (process.platform === 'win32') {
  clearWindowsPorts();
} else {
  clearUnixPorts();
}
