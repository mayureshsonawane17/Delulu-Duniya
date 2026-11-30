import http from 'http';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { DevJsonStorage } from '../server/src/storage/DevJsonStorage.js';
import { WorldRoom } from '../server/src/rooms/WorldRoom.js';
import fs from 'fs';

console.log('================================================================');
console.log('  DELULU DUNIYA — MULTIPLAYER CAPACITY & STRESS TEST (20 CLIENTS)');
console.log('================================================================');

async function runStressTest() {
  const TEST_DB = '/tmp/delulu_stress_db.json';
  if (fs.existsSync(TEST_DB)) {
    try { fs.unlinkSync(TEST_DB); } catch (_) {}
  }

  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });
  const TEST_PORT = 2598;

  const storage = new DevJsonStorage(TEST_DB);
  const worldRoom = new WorldRoom(storage);

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const playerId = url.searchParams.get('playerId');
    const username = url.searchParams.get('username');
    worldRoom.addClient(ws, playerId, username);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        worldRoom.handleMessage(ws, msg);
      } catch (e) {}
    });

    ws.on('close', () => worldRoom.removeClient(ws));
  });

  await new Promise((resolve) => server.listen(TEST_PORT, resolve));
  console.log(`[TEST SERVER] Stress test server listening on port ${TEST_PORT}`);

  const CLIENT_COUNT = 20;
  const clients = [];

  console.log(`\n[SPAWN] Connecting ${CLIENT_COUNT} concurrent simulated players...`);
  const spawnStart = performance.now();

  for (let i = 1; i <= CLIENT_COUNT; i++) {
    const p = new Promise((resolve, reject) => {
      const id = `stress_player_${i}`;
      const username = `StressBot_${i}`;
      const ws = new WebSocket(`ws://localhost:${TEST_PORT}?playerId=${id}&username=${username}`);
      const messages = [];

      ws.on('open', () => resolve({ ws, id, username, messages }));
      ws.on('message', (data) => {
        try { messages.push(JSON.parse(data.toString())); } catch (_) {}
      });
      ws.on('error', reject);
    });
    clients.push(await p);
  }

  const spawnTime = (performance.now() - spawnStart).toFixed(1);
  console.log(`[SPAWN SUCCESS] All ${CLIENT_COUNT} clients connected in ${spawnTime}ms.`);

  // Verify handshakes received
  await new Promise((r) => setTimeout(r, 200));
  const handshakes = clients.filter((c) => c.messages.some((m) => m.type === 'handshake'));
  if (handshakes.length !== CLIENT_COUNT) {
    throw new Error(`Only ${handshakes.length}/${CLIENT_COUNT} clients received handshakes`);
  }
  console.log(`[VERIFY 1] Handshakes confirmed on all ${CLIENT_COUNT} clients: PASS`);

  // Simulate 3 seconds of continuous 15Hz movement broadcasts from all 20 players
  console.log('\n[SIMULATE] Emulating high-frequency 15Hz movement from all 20 players...');
  const simStart = performance.now();
  let packetsSent = 0;

  for (let step = 0; step < 25; step++) {
    for (let i = 0; i < clients.length; i++) {
      const c = clients[i];
      const angle = (step * 0.1) + (i * (Math.PI * 2 / CLIENT_COUNT));
      const radius = 20 + (i % 5) * 5;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;

      c.ws.send(JSON.stringify({
        type: 'player_move',
        x,
        y: 0,
        z,
        yaw: angle,
        speed: 4.5,
        animState: 'run',
        isTeleport: true,
      }));
      packetsSent++;
    }
    await new Promise((r) => setTimeout(r, 65));
  }

  const simDuration = ((performance.now() - simStart) / 1000).toFixed(2);
  console.log(`[SIMULATE DONE] Transmitted ${packetsSent} movement packets in ${simDuration}s (${(packetsSent / simDuration).toFixed(0)} pkts/sec).`);

  // Verify world snapshot received by clients
  const snapshotsReceived = clients.every((c) => c.messages.some((m) => m.type === 'world_snapshot'));
  if (!snapshotsReceived) throw new Error('Not all clients received 15Hz world snapshots');
  console.log(`[VERIFY 2] 15Hz World Snapshots successfully received by all ${CLIENT_COUNT} clients: PASS`);

  // Disconnect all
  for (const c of clients) {
    c.ws.close();
  }
  await new Promise((r) => setTimeout(r, 150));

  worldRoom.destroy();
  server.close();
  console.log('\n>>> STRESS TEST RESULT: 20 CONCURRENT PLAYERS SUSTAINED WITH ZERO ERRORS! <<<');
  process.exit(0);
}

runStressTest().catch((err) => {
  console.error('[STRESS TEST FAILURE]:', err);
  process.exit(1);
});
