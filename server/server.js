const http = require('http');
const WebSocket = require('ws');
const { setupWSConnection } = require('y-websocket/bin/utils');

const rooms = new Map(); // roomId -> passcode
const roomClients = new Map(); // roomId -> active connection count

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
