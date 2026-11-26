import http from 'http';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { DevJsonStorage } from './storage/DevJsonStorage.js';
import { PostgresStorage } from './storage/PostgresStorage.js';
import { WorldRoom } from './rooms/WorldRoom.js';
import { COSMETIC_SHOP } from '../../shared/src/constants.js';

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 2567;
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Storage: Auto-detects PostgreSQL (DATABASE_URL) or falls back to DevJsonStorage
let storage;
let storageType = 'DEV JSON (data/delulu_db.json)';

if (process.env.DATABASE_URL) {
  try {
    const pgStorage = new PostgresStorage(process.env.DATABASE_URL);
    await pgStorage.init();
    storage = pgStorage;
    storageType = 'Live PostgreSQL (DATABASE_URL)';
    console.log('[Server] Initialized with live PostgreSQL storage.');
  } catch (err) {
    console.warn('[Server] PostgreSQL connection failed, falling back to DevJsonStorage:', err.message);
    storage = new DevJsonStorage();
  }
} else {
  storage = new DevJsonStorage();
}

const worldRoom = new WorldRoom(storage);

// REST API routes
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    game: 'DELULU DUNIYA',
    connectedPlayers: worldRoom.clients.size,
    uptime: Math.floor(process.uptime()),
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
process.on('SIGINT', () => {
  console.log('\nStopping server and saving world state...');
  worldRoom.destroy();
  storage.save();
  process.exit(0);
});
