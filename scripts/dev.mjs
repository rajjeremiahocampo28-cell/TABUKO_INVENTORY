/**
 * Runs the database server and the Vite dev server together.
 *   npm run dev
 * Closing this process (Ctrl+C) stops both.
 */
import { spawn, execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const node = process.execPath;
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

const children = [];
let shuttingDown = false;

function killTree(child) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    try {
      execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' });
      return;
    } catch {
      /* fall through to child.kill */
    }
  }
  try {
    child.kill('SIGTERM');
  } catch {
    /* ignore */
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  children.forEach(killTree);
  setTimeout(() => process.exit(code), 300);
}

function start(label, args) {
  const child = spawn(node, args, {
    cwd: root,
    stdio: 'inherit',
    env: process.env
  });
  children.push(child);

  child.on('error', (err) => {
    console.error(`[${label}] failed to start: ${err.message}`);
    shutdown(1);
  });

  child.on('exit', (code) => {
    if (shuttingDown) return;
    if (code && code !== 0) {
      console.error(`[${label}] stopped unexpectedly (code ${code}). Shutting down...`);
      shutdown(code);
    }
  });

  return child;
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('exit', () => children.forEach(killTree));

console.log('Starting database server (tabuko.db) and Vite...\n');

start('db', [path.join(root, 'server', 'server.js'), '--no-open']);
start('vite', [viteBin]);
