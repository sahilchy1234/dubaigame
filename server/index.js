import express from 'express';
import cors from 'cors';
import compression from 'compression';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { initDb } from './db.js';
import { GameEngine } from './gameEngine.js';
import { MiniRouletteEngine } from './rouletteEngine.js';
import authRoutes from './routes/auth.js';
import walletRoutes from './routes/wallet.js';
import { createMiniGamesRouter } from './routes/minigames.js';
import { createAdminRouter } from './routes/admin.js';
import { createGameRouter } from './routes/game.js';

initDb();

const app = express();
app.use(compression());
app.use(cors());
app.use(express.json());
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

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
const rouletteEngine = new MiniRouletteEngine(broadcast);
rouletteEngine.start();

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg?.type === 'ping' && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'pong', time: Date.now() }));
      }
    } catch {
      // ignore non-json
    }
  });
  ws.send(JSON.stringify({ type: 'tick', rooms: engine.getSnapshot(), serverTime: Date.now() }));
  ws.send(JSON.stringify({ type: 'roulette_tick', roulette: rouletteEngine.getSnapshot(), serverTime: Date.now() }));
});

const wsHeartbeat = setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) {
      client.terminate();
      continue;
    }
    client.isAlive = false;
    client.ping();
  }
}, 25000);

wss.on('close', () => clearInterval(wsHeartbeat));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: Date.now() });
});

app.use('/api/auth', authRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/minigames', createMiniGamesRouter(rouletteEngine));
app.use('/api/game', createGameRouter(engine));
app.use('/api/admin', createAdminRouter(engine, rouletteEngine));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(
    '/assets',
    express.static(path.join(clientDist, 'assets'), {
      maxAge: '1y',
      immutable: true,
    })
  );
  app.use(
    '/images',
    express.static(path.join(clientDist, 'images'), {
      maxAge: '7d',
    })
  );
  app.use(
    express.static(clientDist, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.setHeader('Cache-Control', 'no-cache');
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
