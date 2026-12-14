/**
 * Local inventory server.
 * Serves this folder and stores all inventory data in data/tabuko.db (SQLite).
 * Data stays on this computer. Clearing the browser does not delete it.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..', 'inventory', 'Inventory System');
const PORT = Number(process.env.TABUKO_PORT) || 4173;
const HOST = '127.0.0.1';
const DB_PATH = path.join(ROOT, 'data', 'tabuko.db');
const MAX_BODY = 100 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS app_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    inventory TEXT NOT NULL,
    by_date_records TEXT NOT NULL,
    info_rows TEXT NOT NULL,
    history_undo TEXT NOT NULL,
    bydate_migrated INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT ''
  );
`);

const existing = db.prepare('SELECT id FROM app_state WHERE id = 1').get();
if (!existing) {
  db.prepare(`
    INSERT INTO app_state (id, inventory, by_date_records, info_rows, history_undo, bydate_migrated, updated_at)
    VALUES (1, '[]', '{}', '[]', '{}', 0, '')
  `).run();
}

const readStmt = db.prepare('SELECT * FROM app_state WHERE id = 1');
const writeStmt = db.prepare(`
  UPDATE app_state
  SET inventory = ?, by_date_records = ?, info_rows = ?, history_undo = ?, bydate_migrated = ?, updated_at = ?
  WHERE id = 1
`);

function readState() {
  const row = readStmt.get();
  return {
    inventory: JSON.parse(row.inventory),
    byDateRecords: JSON.parse(row.by_date_records),
    infoRows: JSON.parse(row.info_rows),
    historyUndo: JSON.parse(row.history_undo),
    byDateMigrated: row.bydate_migrated === 1,
    updatedAt: row.updated_at || ''
  };
}

function writeState(body) {
  const current = readStmt.get();
  if (typeof body.baseUpdatedAt === 'string' && current.updated_at && body.baseUpdatedAt !== current.updated_at) {
    const err = new Error('conflict');
    err.status = 409;
    throw err;
  }
  const inventory = Array.isArray(body.inventory) ? body.inventory : [];
  const byDateRecords = body.byDateRecords && typeof body.byDateRecords === 'object' && !Array.isArray(body.byDateRecords)
    ? body.byDateRecords
    : {};
  const infoRows = Array.isArray(body.infoRows) ? body.infoRows : [];
  const historyUndo = body.historyUndo && typeof body.historyUndo === 'object' && !Array.isArray(body.historyUndo)
    ? body.historyUndo
    : {};
  const byDateMigrated = body.byDateMigrated ? 1 : 0;
  const updatedAt = new Date().toISOString();
  writeStmt.run(
    JSON.stringify(inventory),
    JSON.stringify(byDateRecords),
    JSON.stringify(infoRows),
    JSON.stringify(historyUndo),
    byDateMigrated,
    updatedAt
  );
  return { ok: true, updatedAt };
}

function sendJson(res, status, payload) {
  const raw = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(raw),
    'Cache-Control': 'no-store'
  });
  res.end(raw);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const requested = urlPath === '/' ? '/index.html' : urlPath;
  const filePath = path.normalize(path.join(ROOT, requested));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(err.code === 'ENOENT' ? 404 : 500);
      res.end(err.code === 'ENOENT' ? 'Not found' : 'Server error');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  try {
    if (urlPath === '/api/state' && req.method === 'GET') {
      sendJson(res, 200, readState());
      return;
    }
    if (urlPath === '/api/state' && (req.method === 'PUT' || req.method === 'POST')) {
      const raw = await readBody(req);
      const body = raw ? JSON.parse(raw) : {};
      sendJson(res, 200, writeState(body));
      return;
    }
    if (urlPath.startsWith('/api/')) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      res.end('Method not allowed');
      return;
    }
    serveStatic(req, res);
  } catch (err) {
    const status = err.status || (err instanceof SyntaxError ? 400 : 500);
    const error = status === 409 ? 'Newer data is already saved' : status === 400 ? 'Invalid JSON' : 'Could not save data';
    sendJson(res, status, { error });
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`Database server is already running at http://${HOST}:${PORT}/`);
    setInterval(() => {}, 60 * 60 * 1000);
    return;
  }
  console.error(err);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}/`;
  console.log(`Tabuko Inventory is running at ${url}`);
  console.log(`Database file: ${DB_PATH}`);
  console.log('Leave this window open while using the inventory.');
  if (!process.argv.includes('--no-open')) {
    const { spawn } = require('child_process');
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  }
});
