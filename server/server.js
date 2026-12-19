const http = require('http');
const WebSocket = require('ws');
const { setupWSConnection } = require('y-websocket/bin/utils');

const rooms = new Map(); // roomId -> passcode
const roomClients = new Map(); // roomId -> active connection count

const RUN_URL = 'https://api.onlinecompiler.io/api/v2/piston/execute';
const RUNNABLE = new Set(['javascript', 'typescript', 'python', 'c', 'cpp']);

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

        const apiRes = await fetch(RUN_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: process.env.ONLINECOMPILER_API_KEY,
          },
          body: JSON.stringify({
            language,
            version: '*',
            files: [{ name: filename || `main.${language}`, content: code }],
            stdin,
          }),
        });

        const data = await apiRes.json();
        const run = data.run || {};

        res.writeHead(apiRes.ok ? 200 : apiRes.status, {
          'Content-Type': 'application/json',
        });
        return res.end(
          JSON.stringify({
            stdout: run.stdout || '',
            stderr: run.stderr || data.message || '',
            exitCode: run.code ?? null,
          })
        );
      } catch {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Failed to execute code' }));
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
  roomClients.set(roomId, (roomClients.get(roomId) || 0) + 1);

  conn.on('close', () => {
    const remaining = (roomClients.get(roomId) || 1) - 1;
    if (remaining <= 0) {
      roomClients.delete(roomId);
      rooms.delete(roomId);
      console.log(`Room deleted (empty): ${roomId}`);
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