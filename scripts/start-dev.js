import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

console.log('================================================================');
console.log('  DELULU DUNIYA — NO CAP: 100% COOKED');
console.log('  Starting Open-World Multiplayer Server & Vite Client...');
console.log('================================================================');

// 1. Start Multiplayer Game Server
const serverProcess = spawn('node', ['server/src/index.js'], {
  cwd: rootDir,
  stdio: 'inherit',
  shell: true,
});

// 2. Start Vite Frontend Client
const clientProcess = spawn('npm', ['run', 'dev'], {
  cwd: path.join(rootDir, 'delulu-duniya-phase1'),
  stdio: 'inherit',
  shell: true,
});

function cleanup() {
  console.log('\nShutting down DELULU DUNIYA servers...');
  serverProcess.kill('SIGINT');
  clientProcess.kill('SIGINT');
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
