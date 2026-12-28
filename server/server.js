require('dotenv').config();
const http = require('http');
const https = require('https');
const WebSocket = require('ws');
const { setupWSConnection } = require('y-websocket/bin/utils');

const rooms = new Map(); // roomId -> passcode
const roomClients = new Map(); // roomId -> active connection count
const roomDeleteTimers = new Map(); // roomId -> timeoutId
const ROOM_GRACE_MS = 30000; // 30s grace period for refreshes

const RUN_URL = 'https://api.onlinecompiler.io/api/v2/piston/execute';
const RUNNABLE = new Set(['javascript', 'typescript', 'python', 'c', 'cpp']);

function postJsonIPv4(url, headers, payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const req = https.request(
      url,
      {
        method: 'POST',
        family: 4,
        timeout: 15000,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => resolve({ status: res.statusCode, raw }));
      }
    );
    req.on('timeout', () => req.destroy(new Error('Request to compiler API timed out')));
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'POST' && (req.url === '/create' || req.url === '/join')) {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        const { roomId, passcode } = JSON.parse(body || '{}');
        if (!roomId || !passcode) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'Room ID and passcode are required' }));
        }

        if (req.url === '/create') {
          if (rooms.has(roomId)) {
            res.writeHead(409, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ error: 'Room already exists' }));
          }
          rooms.set(roomId, passcode);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: true }));
        }

        if (req.url === '/join') {
          if (!rooms.has(roomId) || rooms.get(roomId) !== passcode) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ error: 'Invalid room ID or passcode' }));
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: true }));
        }
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Invalid JSON body' }));
      }
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/run') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', async () => {
      try {
        const { language, filename, code, stdin = '' } = JSON.parse(body || '{}');

        if (!process.env.ONLINECOMPILER_API_KEY) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'Missing ONLINECOMPILER_API_KEY on server' }));
        }
        if (!RUNNABLE.has(language) || typeof code !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: `Running ${language} is not supported` }));
        }

        const apiKey = process.env.ONLINECOMPILER_API_KEY.trim();
        const apiRes = await postJsonIPv4(
          RUN_URL,
          { Authorization: apiKey },
          {
            language,
            version: '*',
            files: [{ name: filename || `main.${language}`, content: code }],
            stdin,
          }
        );

        let data = {};
        try {
          data = JSON.parse(apiRes.raw);
        } catch {
          console.error('Non-JSON response from compiler API:', apiRes.status, apiRes.raw);
          res.writeHead(502, { 'Content-Type': 'application/json' });
          return res.end(
            JSON.stringify({
              error: `Compiler API error (${apiRes.status}): ${apiRes.raw.slice(0, 200)}`,
            })
          );
        }

        const ok = apiRes.status >= 200 && apiRes.status < 300;
        const run = data.run || {};

        res.writeHead(ok ? 200 : apiRes.status, {
          'Content-Type': 'application/json',
        });
        return res.end(
          JSON.stringify({
            stdout: run.stdout || '',
            stderr: run.stderr || data.message || '',
            exitCode: run.code ?? null,
          })
        );
      } catch (err) {
        console.error('RUN ERROR:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message || 'Failed to execute code' }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end();
});

const wss = new WebSocket.Server({ server });

wss.on('connection', (conn, req) => {
  const roomId = decodeURIComponent((req.url || '/').slice(1).split('?')[0]);

  if (roomDeleteTimers.has(roomId)) {
    clearTimeout(roomDeleteTimers.get(roomId));
    roomDeleteTimers.delete(roomId);
  }

  roomClients.set(roomId, (roomClients.get(roomId) || 0) + 1);

  conn.on('close', () => {
    const remaining = (roomClients.get(roomId) || 1) - 1;
    if (remaining <= 0) {
      roomClients.delete(roomId);
      const timer = setTimeout(() => {
        if ((roomClients.get(roomId) || 0) <= 0) {
          rooms.delete(roomId);
          roomDeleteTimers.delete(roomId);
          console.log(`Room deleted (empty): ${roomId}`);
        }
      }, ROOM_GRACE_MS);
      roomDeleteTimers.set(roomId, timer);
    } else {
      roomClients.set(roomId, remaining);
    }
  });

  setupWSConnection(conn, req);
});

const PORT = process.env.PORT || 1234;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});