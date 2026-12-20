import express from 'express';
import cors from 'cors';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { initDb } from './db.js';
import { GameEngine } from './gameEngine.js';
import authRoutes from './routes/auth.js';
import walletRoutes from './routes/wallet.js';
import { createAdminRouter } from './routes/admin.js';
import { createGameRouter } from './routes/game.js';

initDb();

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcast(payload) {
  const msg = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(msg);
    }
  }
}

const engine = new GameEngine(broadcast);
engine.start();

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'tick', rooms: engine.getSnapshot(), serverTime: Date.now() }));
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: Date.now() });
});

app.use('/api/auth', authRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/game', createGameRouter(engine));
app.use('/api/admin', createAdminRouter(engine));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Dubai.Game server listening on http://localhost:${PORT}`);
});
