import { spawn } from 'node:child_process';
import path from 'node:path';

const rootDir = process.cwd();
const isWin = process.platform === 'win32';
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');

console.log('[dev:live] Khởi động Local Bridge (port 5050) + Vite 3D Office (port 5173)...');

const bridge = spawn(process.execPath, [path.join(rootDir, 'scripts', 'cit-voice-bridge.js')], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env },
});

const vite = spawn(process.execPath, [viteBin], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env },
});

function shutdown() {
  for (const proc of [bridge, vite]) {
    if (proc && !proc.killed) {
      try {
        proc.kill(isWin ? undefined : 'SIGTERM');
      } catch {
        // ignore
      }
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
bridge.on('exit', (code) => {
  if (code && code !== 0) {
    console.log(`[dev:live] Bridge exited (${code})`);
  }
});
vite.on('exit', (code) => {
  console.log(`[dev:live] Vite exited (${code ?? 0})`);
  shutdown();
});
