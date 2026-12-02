import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface BridgeFirebaseConfig {
  projectId: string;
  databaseId: string;
  apiKey: string;
}

export function isValidPrivateLanIp(rawIp: unknown): rawIp is string {
  if (typeof rawIp !== 'string') return false;
  const trimmed = rawIp.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;

  const [a, b] = nums;
  if (a === 192 && b === 168) return true;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (trimmed === '127.0.0.1') return true;
  return false;
}

export function parseValidPrinterPort(rawPort: unknown): number | null {
  const port = Number(rawPort ?? 9100);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return port;
}

export function sendEscposTcpBuffer(params: {
  ip: string;
  port: number;
  buffer: Buffer;
  timeoutMs?: number;
}): Promise<{ ok: boolean; error?: string; code?: string }> {
  const { ip, port, buffer, timeoutMs = 2800 } = params;
  return new Promise((resolve) => {
    if (!isValidPrivateLanIp(ip)) {
      resolve({
        ok: false,
        code: 'INVALID_LAN_IP',
        error: 'Seules les adresses IP privées du réseau local (192.168.x.x, 10.x.x.x, 172.16-31.x.x) sont autorisées.',
      });
      return;
    }

    let settled = false;
    const finish = (res: { ok: boolean; error?: string; code?: string }) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    const socket = new net.Socket();
    socket.setTimeout(timeoutMs);

    socket.on('timeout', () => {
      socket.destroy();
      finish({
        ok: false,
        code: 'ETIMEDOUT',
        error: `Délai dépassé pour joindre l'imprimante ${ip}:${port}. Vérifiez qu'elle est allumée sur le même Wi-Fi.`,
      });
    });

    socket.on('error', (err: NodeJS.ErrnoException) => {
      socket.destroy();
      finish({
        ok: false,
        code: err.code || 'TCP_ERROR',
        error: `Impossible de joindre ${ip}:${port} (${err.code || err.message}).`,
      });
    });

    socket.connect(port, ip, () => {
      socket.write(buffer, (writeErr) => {
        if (writeErr) {
          socket.destroy();
          finish({
            ok: false,
            code: 'WRITE_ERROR',
            error: `Erreur d'envoi vers ${ip}:${port} : ${writeErr.message}`,
          });
          return;
        }
        socket.end(() => {
          finish({ ok: true });
        });
      });
    });
  });
}

export function resolveBridgeFirebaseConfig(overrides?: {
  projectId?: string;
  databaseId?: string;
  apiKey?: string;
}): BridgeFirebaseConfig {
  let fileCfg: { projectId?: string; firestoreDatabaseId?: string; apiKey?: string } = {};
  try {
    const configPath = path.resolve(__dirname, '../../firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      fileCfg = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch {
    // Ignore missing config file in exported repos
  }

  const clean = (val: string | undefined, pattern: RegExp, fallback: string): string => {
    const t = (val || '').trim();
    return t && pattern.test(t) ? t : fallback;
  };

  const projectId = clean(
    overrides?.projectId || fileCfg.projectId || process.env.VITE_FIREBASE_PROJECT_ID,
    /^[a-zA-Z0-9_-]{3,80}$/,
    ''
  );
  const databaseId = clean(
    overrides?.databaseId ||
      fileCfg.firestoreDatabaseId ||
      process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID,
    /^[a-zA-Z0-9()_-]{1,120}$/,
    '(default)'
  );
  const apiKey = clean(
    overrides?.apiKey || fileCfg.apiKey || process.env.VITE_FIREBASE_API_KEY,
    /^[a-zA-Z0-9_-]{10,120}$/,
    ''
  );

  return { projectId, databaseId, apiKey };
}

export function generateBridgeMjsScript(cfg: BridgeFirebaseConfig): string {
  const safeCfg = JSON.stringify({
    projectId: cfg.projectId,
    databaseId: cfg.databaseId || '(default)',
    apiKey: cfg.apiKey,
  });

  return `#!/usr/bin/env node
/**
 * PASSERELLE IMPRIMANTES WI-FI — FERMYLAND
 * Relais silencieux sans boîte de dialogue entre vos tablettes (iPad/Android),
 * votre PC de caisse et vos imprimantes thermiques Wi-Fi / Ethernet (port 9100).
 *
 * Aucun "npm install" requis — fonctionne uniquement avec Node.js (>= 18).
 */
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';

const CONFIG = ${safeCfg};
const BRIDGE_ID = 'main';
const LOCAL_HTTP_PORT = Number(process.env.BRIDGE_PORT || 3131);
const POLL_INTERVAL_MS = 1100;
const HEARTBEAT_INTERVAL_MS = 12000;

if (!CONFIG.projectId) {
  console.error('[ERREUR] ProjectId Firebase manquant dans la passerelle.');
  process.exit(1);
}

const FIRESTORE_BASE = \`https://firestore.googleapis.com/v1/projects/\${encodeURIComponent(
  CONFIG.projectId
)}/databases/\${encodeURIComponent(CONFIG.databaseId || '(default)')}/documents\`;
const API_KEY_QS = CONFIG.apiKey ? \`?key=\${encodeURIComponent(CONFIG.apiKey)}\` : '';

let jobsPrintedCount = 0;
const inFlightIds = new Set();

function isValidPrivateLanIp(ip) {
  if (typeof ip !== 'string') return false;
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\\d{1,3}$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;
  const [a, b] = nums;
  return a === 192 && b === 168 || a === 10 || (a === 172 && b >= 16 && b <= 31) || ip.trim() === '127.0.0.1';
}

function sendRawTcp(ip, port, buffer, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    if (!isValidPrivateLanIp(ip)) {
      reject(new Error(\`Adresse IP refusée (réseau local requis) : \${ip}\`));
      return;
    }
    const safePort = Number.isInteger(port) && port >= 1 && port <= 65535 ? port : 9100;
    const socket = new net.Socket();
    let done = false;
    const fail = (err) => {
      if (done) return;
      done = true;
      socket.destroy();
      reject(err);
    };
    socket.setTimeout(timeoutMs);
    socket.on('timeout', () => fail(new Error(\`Timeout connexion imprimante \${ip}:\${safePort}\`)));
    socket.on('error', (err) => fail(err));
    socket.connect(safePort, ip, () => {
      socket.write(buffer, (wErr) => {
        if (wErr) return fail(wErr);
        socket.end(() => {
          if (!done) {
            done = true;
            resolve();
          }
        });
      });
    });
  });
}

function readStringField(fields, key, fallback = '') {
  return fields?.[key]?.stringValue ?? fallback;
}

function readNumberField(fields, key, fallback = 0) {
  const f = fields?.[key];
  if (!f) return fallback;
  if (f.integerValue !== undefined) return Number(f.integerValue);
  if (f.doubleValue !== undefined) return Number(f.doubleValue);
  return fallback;
}

async function patchJobStatus(jobId, status, extra = {}) {
  const maskParams = ['status'];
  const fields = {
    status: { stringValue: status },
  };
  if (extra.printedAt) {
    maskParams.push('printedAt');
    fields.printedAt = { stringValue: extra.printedAt };
  }
  if (extra.errorMessage) {
    maskParams.push('errorMessage');
    fields.errorMessage = { stringValue: String(extra.errorMessage).slice(0, 480) };
  }

  const qs =
    maskParams.map((m) => \`updateMask.fieldPaths=\${encodeURIComponent(m)}\`).join('&') +
    (CONFIG.apiKey ? \`&key=\${encodeURIComponent(CONFIG.apiKey)}\` : '');

  const resp = await fetch(\`\${FIRESTORE_BASE}/print_jobs/\${encodeURIComponent(jobId)}?\${qs}\`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    throw new Error(\`PATCH print_jobs/\${jobId} HTTP \${resp.status}: \${txt.slice(0, 180)}\`);
  }
}

async function sendHeartbeat(status = 'online') {
  try {
    const hostInfo = \`\${os.hostname()} (\${os.platform()})\`.slice(0, 190);
    const fields = {
      id: { stringValue: BRIDGE_ID },
      bridgeName: { stringValue: \`Passerelle FERMYLAND (\${os.hostname()})\`.slice(0, 110) },
      status: { stringValue: status },
      hostInfo: { stringValue: hostInfo },
      lastSeenAt: { stringValue: new Date().toISOString() },
      jobsPrinted: { integerValue: String(jobsPrintedCount) },
    };
    const resp = await fetch(\`\${FIRESTORE_BASE}/print_bridges/\${BRIDGE_ID}\${API_KEY_QS}\`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      console.warn('[PASSERELLE] Heartbeat avertissement:', resp.status, txt.slice(0, 140));
    }
  } catch (err) {
    console.warn('[PASSERELLE] Heartbeat hors-ligne momentané:', err.message);
  }
}

async function pollPendingPrintJobs() {
  try {
    const resp = await fetch(\`\${FIRESTORE_BASE}:runQuery\${API_KEY_QS}\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'print_jobs' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'pending' },
            },
          },
          limit: 15,
        },
      }),
    });

    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => '');
      console.warn('[PASSERELLE] Lecture file impression HTTP', resp.status, errTxt.slice(0, 140));
      return;
    }

    const rows = await resp.json();
    if (!Array.isArray(rows)) return;

    const pendingDocs = rows
      .filter((r) => r && r.document && r.document.fields)
      .map((r) => ({
        id: r.document.name.split('/').pop(),
        fields: r.document.fields,
      }))
      .sort((a, b) =>
        readStringField(a.fields, 'createdAt').localeCompare(readStringField(b.fields, 'createdAt'))
      );

    for (const item of pendingDocs) {
      if (!item.id || inFlightIds.has(item.id)) continue;
      inFlightIds.add(item.id);
      try {
        const ip = readStringField(item.fields, 'printerIp').trim();
        const port = readNumberField(item.fields, 'printerPort', 9100);
        const printerName = readStringField(item.fields, 'printerName', 'Imprimante Wi-Fi');
        const b64 = readStringField(item.fields, 'escposBase64');
        const orderNum = readNumberField(item.fields, 'orderNumber', 0);

        if (!b64 || !ip) {
          await patchJobStatus(item.id, 'error', { errorMessage: 'Payload ESC/POS ou IP manquant.' });
          continue;
        }

        await patchJobStatus(item.id, 'printing');
        const buffer = Buffer.from(b64, 'base64');
        await sendRawTcp(ip, port, buffer);
        jobsPrintedCount += 1;
        await patchJobStatus(item.id, 'printed', { printedAt: new Date().toISOString() });
        console.log(
          \`[OK] Imprime sur \${printerName} (\${ip}:\${port})\${orderNum ? \` — Ticket #\${orderNum}\` : ''}\`
        );
      } catch (err) {
        console.error(\`[ERREUR IMPRESSION \${item.id}]\`, err.message);
        await patchJobStatus(item.id, 'error', { errorMessage: err.message }).catch(() => {});
      } finally {
        setTimeout(() => inFlightIds.delete(item.id), 4000);
      }
    }
  } catch (err) {
    console.warn('[PASSERELLE] Erreur réseau temporaire:', err.message);
  }
}

// Local HTTP bridge on 127.0.0.1:3131 for instant zero-latency local prints
const localServer = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, bridgeId: BRIDGE_ID, jobsPrinted: jobsPrintedCount }));
    return;
  }
  if (req.method === 'POST' && req.url === '/print') {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 512 * 1024) req.destroy();
    });
    req.on('end', async () => {
      try {
        const body = JSON.parse(raw || '{}');
        const buf = Buffer.from(String(body.escposBase64 || ''), 'base64');
        await sendRawTcp(String(body.printerIp || '').trim(), Number(body.printerPort || 9100), buf);
        jobsPrintedCount += 1;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    });
    return;
  }
  res.writeHead(404);
  res.end();
});

localServer.listen(LOCAL_HTTP_PORT, '127.0.0.1', () => {
  console.log('==============================================================');
  console.log('   PASSERELLE IMPRIMANTES WI-FI FERMYLAND — ACTIVE');
  console.log(\`   Projet Cloud : \${CONFIG.projectId}\`);
  console.log(\`   Port local   : http://127.0.0.1:\${LOCAL_HTTP_PORT}\`);
  console.log('   Ne fermez pas cette fenêtre pendant le service du parc.');
  console.log('==============================================================');
});

sendHeartbeat('online');
setInterval(() => sendHeartbeat('online'), HEARTBEAT_INTERVAL_MS);
setInterval(pollPendingPrintJobs, POLL_INTERVAL_MS);
pollPendingPrintJobs();

const gracefulStop = async () => {
  console.log('\\nArrêt propre de la Passerelle Wi-Fi FERMYLAND...');
  await sendHeartbeat('offline');
  process.exit(0);
};
process.on('SIGINT', gracefulStop);
process.on('SIGTERM', gracefulStop);
`;
}

export function generateBridgeBatLauncher(): string {
  return `@echo off
title Passerelle Imprimantes Wi-Fi FERMYLAND
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [ERREUR] Node.js n'est pas installe sur cet ordinateur.
  echo Telechargez Node.js LTS sur https://nodejs.org puis relancez ce fichier.
  pause
  exit /b 1
)
echo Demarrage de la Passerelle Wi-Fi FERMYLAND...
node "%~dp0passerelle-wifi-fermyland.mjs"
pause
`;
}

export function generateBridgeCommandLauncher(): string {
  return `#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "[ERREUR] Node.js n'est pas installe. Installez Node.js depuis https://nodejs.org"
  read -p "Appuyez sur Entree pour fermer..."
  exit 1
fi
node "./passerelle-wifi-fermyland.mjs"
`;
}
