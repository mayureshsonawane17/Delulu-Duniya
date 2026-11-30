import http from 'http';
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { DevJsonStorage } from './storage/DevJsonStorage.js';
import { PostgresStorage } from './storage/PostgresStorage.js';
import { WorldRoom } from './rooms/WorldRoom.js';
import { COSMETIC_SHOP } from '../../shared/src/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 2567;
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Storage: Auto-detects PostgreSQL (DATABASE_URL) with retry, or falls back to DevJsonStorage
let storage;
let storageType = 'DEV JSON (data/delulu_db.json)';

if (process.env.DATABASE_URL) {
  let connected = false;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      console.log(`[Server] Connecting to PostgreSQL (Attempt ${attempt}/3)...`);
      const pgStorage = new PostgresStorage(process.env.DATABASE_URL);
      await pgStorage.init();
      storage = pgStorage;
      storageType = 'Live PostgreSQL (DATABASE_URL)';
      connected = true;
      console.log('[Server] Initialized with live PostgreSQL storage.');
      break;
    } catch (err) {
      console.warn(`[Server] PostgreSQL attempt ${attempt} failed: ${err.message}`);
      if (attempt < 3) await new Promise((r) => setTimeout(r, 2000));
    }
  }

  if (!connected) {
    console.warn('[Server] PostgreSQL unreachable, falling back to DevJsonStorage.');
    storage = new DevJsonStorage();
  }
} else {
  storage = new DevJsonStorage();
}

const worldRoom = new WorldRoom(storage);

// REST API routes
app.get('/health', (req, res) => {
  const mem = process.memoryUsage();
  res.json({
    status: 'ok',
    game: 'DELULU DUNIYA',
    version: '1.0.0',
    connectedPlayers: worldRoom.clients.size,
    activeRaceSession: worldRoom.raceSession ? worldRoom.raceSession.status : 'idle',
    activeBoxingMatch: worldRoom.boxingMatch ? worldRoom.boxingMatch.status : 'idle',
    activeArcadeContenders: worldRoom.arcadeArena ? worldRoom.arcadeArena.players.size : 0,
    storage: storageType,
    uptimeSeconds: Math.floor(process.uptime()),
    memoryUsageMB: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
    },
    timestamp: Date.now(),
  });
});

app.get('/api/leaderboard', (req, res) => {
  res.json({
    racing: storage.data.leaderboards.racing.slice(0, 10),
    parkour: storage.data.leaderboards.parkour.slice(0, 10),
  });
});

app.get('/api/shop', (req, res) => {
  res.json(COSMETIC_SHOP);
});

// Production Client Static Serving
const clientDistPath = path.resolve(__dirname, '../../delulu-duniya-phase1/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path === '/health') return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// WebSocket connection handling
wss.on('connection', (ws, req) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const playerId = url.searchParams.get('playerId') || `p_${Math.random().toString(36).substring(2, 9)}`;
  const username = url.searchParams.get('username') || `Player_${playerId.slice(-4)}`;

  worldRoom.addClient(ws, playerId, username);

  ws.on('message', (raw) => {
    try {
      const message = JSON.parse(raw.toString());
      worldRoom.handleMessage(ws, message);
    } catch (e) {
      console.warn('[Server] Invalid JSON received from client:', e);
    }
  });

  ws.on('close', () => {
    worldRoom.removeClient(ws);
  });

  ws.on('error', (err) => {
    console.error('[Server] WebSocket error:', err);
    worldRoom.removeClient(ws);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`=======================================================`);
  console.log(`  DELULU DUNIYA - MULTIPLAYER BACKEND ACTIVE           `);
  console.log(`  WebSocket & HTTP Server running on http://0.0.0.0:${PORT}`);
  console.log(`  Storage: ${storageType}                              `);
  console.log(`=======================================================`);
});

// Clean shutdown handling
const handleShutdown = () => {
  console.log('\nStopping server and saving world state...');
  worldRoom.destroy();
  storage.save();
  process.exit(0);
};
process.on('SIGINT', handleShutdown);
process.on('SIGTERM', handleShutdown);
