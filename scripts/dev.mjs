// `npm run dev`: API on :5000 (auto-restarts on change) + Vite on :5173.
import { spawn, execSync } from 'node:child_process';

const tasks = [
  { name: 'api', color: '\x1b[35m', args: ['run', 'dev', '--workspace', 'server'] },
  { name: 'web', color: '\x1b[36m', args: ['run', 'dev', '--workspace', 'client'] },
];

let stopping = false;
const children = tasks.map(({ name, color, args }) => {
  const child = spawn('npm', args, { shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  const prefix = `${color}[${name}]\x1b[0m `;
  for (const stream of [child.stdout, child.stderr]) {
    let buffered = '';
    stream.on('data', (chunk) => {
      buffered += chunk;
      const lines = buffered.split(/\r?\n/);
      buffered = lines.pop();
      for (const line of lines) process.stdout.write(prefix + line + '\n');
    });
  }
  child.on('exit', (code) => {
    if (!stopping) console.log(`${prefix}exited (${code}); stopping`);
    stop(code ?? 0);
  });
  return child;
});

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    if (process.platform === 'win32') {
      try {
        execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' });
      } catch {
        /* already gone */
      }
    } else child.kill('SIGTERM');
  }
  process.exit(code);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
console.log('Starting Pingle: open http://localhost:5173 (Ctrl+C to stop)');
