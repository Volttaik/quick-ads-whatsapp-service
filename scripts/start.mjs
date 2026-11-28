import { spawn } from 'node:child_process';
import process from 'node:process';

/**
 * One Railway service, two processes: the Next.js website and the Baileys
 * WhatsApp delivery runtime. They share the same code, database and
 * environment.
 *
 * The website is the service: if it dies, the container exits so Railway
 * restarts the whole thing. The WhatsApp runtime is restarted in place (up to
 * ten times, with backoff) so a transient Baileys failure never takes the
 * website offline.
 */
const port = process.env.PORT || '3000';
const children = new Set();
let shuttingDown = false;
let runtimeRestarts = 0;

function launch(name, command, args, { restart = false } = {}) {
  const child = spawn(command, args, { stdio: 'inherit', env: process.env, shell: false });
  children.add(child);

  child.on('exit', (code, signal) => {
    children.delete(child);
    if (shuttingDown) return;
    if (restart && runtimeRestarts < 10) {
      runtimeRestarts += 1;
      const delay = Math.min(60_000, 2_000 * runtimeRestarts);
      console.error(`[start] ${name} exited; restarting in ${delay / 1000}s (${runtimeRestarts}/10)`);
      setTimeout(() => {
        if (!shuttingDown) launch(name, command, args, { restart });
      }, delay);
      return;
    }
    console.error(`[start] ${name} exited (code ${code ?? 'null'}, signal ${signal ?? 'none'})`);
    shutdown(code && code > 0 ? code : 1);
  });
  child.on('error', (error) => {
    console.error(`[start] could not launch ${name}:`, error.message);
    shutdown(1);
  });
  return child;
}

function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    try {
      child.kill('SIGTERM');
    } catch {
      // Already gone.
    }
  }
  setTimeout(() => process.exit(code), 1500);
}

process.on('SIGTERM', () => shutdown(0));
process.on('SIGINT', () => shutdown(0));

console.log(`[start] web on port ${port}; WhatsApp runtime attached`);
launch('web', process.execPath, [
  'node_modules/next/dist/bin/next',
  'start',
  '-p',
  String(port),
  '-H',
  '0.0.0.0',
]);
launch('whatsapp', process.execPath, ['whatsapp/index.mjs'], { restart: true });
