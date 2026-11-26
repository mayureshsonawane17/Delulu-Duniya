import http from 'http';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { DevJsonStorage } from '../server/src/storage/DevJsonStorage.js';
import { WorldRoom } from '../server/src/rooms/WorldRoom.js';

console.log('================================================================');
console.log('  DELULU DUNIYA — AUTOMATED MULTIPLAYER E2E TEST SUITE');
console.log('================================================================');

async function runTests() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });
  const TEST_PORT = 2599;

  const storage = new DevJsonStorage('/tmp/delulu_test_db.json');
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
  console.log(`[TEST SERVER] Running on port ${TEST_PORT}`);

  function createClient(id, username) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://localhost:${TEST_PORT}?playerId=${id}&username=${username}`);
      const messages = [];
      ws.on('open', () => resolve({ ws, id, username, messages }));
      ws.on('message', (data) => {
        try {
          messages.push(JSON.parse(data.toString()));
        } catch (_) {}
      });
      ws.on('error', reject);
    });
  }

  // 1. Connect 3 real clients
  const cA = await createClient('player_101', 'DeluluRacer');
  const cB = await createClient('player_102', 'CityDrifter');
  const cC = await createClient('player_103', 'NeonParkour');
  console.log('[TEST 1] 3 Concurrent WebSocket Clients Connected: PASS');

  await new Promise((r) => setTimeout(r, 150));

  // 2. Verify Handshakes
  const hsA = cA.messages.find((m) => m.type === 'handshake');
  const hsB = cB.messages.find((m) => m.type === 'handshake');
  if (hsA && hsB) {
    console.log('[TEST 2] Client Handshake & Starting Profile: PASS (Coins:', hsA.profile.coins, ')');
  } else {
    throw new Error('Handshake failed');
  }

  // 3. Movement Synchronization
  cA.ws.send(JSON.stringify({
    type: 'player_move',
    x: 42.5,
    y: 0,
    z: -35.2,
    yaw: 1.57,
    speed: 5.2,
    animState: 'run',
  }));

  await new Promise((r) => setTimeout(r, 150));

  const snapshotB = cB.messages.find((m) => m.type === 'world_snapshot' && m.players.some((p) => p.id === 'player_101'));
  if (snapshotB) {
    const p1 = snapshotB.players.find((p) => p.id === 'player_101');
    console.log(`[TEST 3] Movement Synced (Client A -> Client B): Pos (${p1.x}, ${p1.z}), Speed ${p1.speed} m/s, State: ${p1.animState} -> PASS`);
  } else {
    throw new Error('Movement synchronization failed');
  }

  // 4. Vehicle Driving Sync
  cA.ws.send(JSON.stringify({
    type: 'vehicle_enter',
    vehicleId: 'v_0',
  }));
  cA.ws.send(JSON.stringify({
    type: 'player_move',
    x: -12.0,
    y: 0,
    z: -32.0,
    yaw: 3.14,
    speed: 18.5,
    animState: 'driving',
  }));

  await new Promise((r) => setTimeout(r, 150));

  const snapshotC = cC.messages.find((m) => m.type === 'world_snapshot' && m.players.some((p) => p.id === 'player_101' && p.drivingVehicleId === 'v_0'));
  if (snapshotC) {
    console.log('[TEST 4] Vehicle Driving Synchronization: PASS (Driving v_0 at 18.5 m/s)');
  } else {
    throw new Error('Vehicle synchronization failed');
  }

  // 5. Chat Messaging
  cB.ws.send(JSON.stringify({
    type: 'chat_message',
    text: 'Meet me at the Race Hub in Neon Entertainment!',
  }));

  await new Promise((r) => setTimeout(r, 150));

  const chatA = cA.messages.find((m) => m.type === 'chat_message' && m.sender === 'CityDrifter');
  if (chatA) {
    console.log(`[TEST 5] Real-Time Chat Broadcast: PASS (Received from ${chatA.sender}: "${chatA.text}")`);
  } else {
    throw new Error('Chat broadcast failed');
  }

  // 6. Server-Authoritative Minigame Rewards
  cC.ws.send(JSON.stringify({
    type: 'minigame_race_finish',
    trackName: 'Downtown Sprint',
    timeMs: 48200,
    position: 1,
  }));

  await new Promise((r) => setTimeout(r, 150));

  const rewardC = cC.messages.find((m) => m.type === 'minigame_reward' && m.game === 'racing');
  if (rewardC && rewardC.coins > 0) {
    console.log(`[TEST 6] Server-Authoritative Minigame Reward (Racing): PASS (+${rewardC.coins} Coins, +${rewardC.xp} XP)`);
  } else {
    throw new Error('Minigame reward failed');
  }

  // 7. Boxing Combat Victory & Announcement
  cB.ws.send(JSON.stringify({
    type: 'minigame_boxing_finish',
    victory: true,
  }));

  await new Promise((r) => setTimeout(r, 150));

  const boxingRewardB = cB.messages.find((m) => m.type === 'minigame_reward' && m.game === 'boxing');
  const boxingAnnounceC = cC.messages.find((m) => m.type === 'system_announcement' && m.text.includes('boxing match'));
  if (boxingRewardB && boxingAnnounceC) {
    console.log(`[TEST 7] Boxing Knockout Reward & Announcement: PASS (+${boxingRewardB.coins} Coins, +${boxingRewardB.xp} XP)`);
  } else {
    throw new Error('Boxing victory reporting failed');
  }

  // 8. Drone Racing Circuit Completion
  cC.ws.send(JSON.stringify({
    type: 'minigame_drone_finish',
    timeSeconds: 38.4,
  }));

  await new Promise((r) => setTimeout(r, 150));

  const droneRewardC = cC.messages.find((m) => m.type === 'minigame_reward' && m.game === 'drone');
  if (droneRewardC && droneRewardC.coins > 0) {
    console.log(`[TEST 8] Drone Racing Circuit Reward: PASS (+${droneRewardC.coins} Coins, +${droneRewardC.xp} XP)`);
  } else {
    throw new Error('Drone racing reward failed');
  }

  // 9. Disconnection
  cA.ws.close();
  await new Promise((r) => setTimeout(r, 150));

  const leftB = cB.messages.find((m) => m.type === 'player_left' && m.playerId === 'player_101');
  if (leftB) {
    console.log('[TEST 9] Player Disconnect & Room Cleanup: PASS');
  } else {
    throw new Error('Player disconnect notification failed');
  }

  // Cleanup
  cB.ws.close();
  cC.ws.close();
  worldRoom.destroy();
  server.close();

  console.log('\n>>> ALL 9 MULTIPLAYER E2E TESTS PASSED WITH 100% SUCCESS! <<<');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('[E2E TEST FAILURE]:', err);
  process.exit(1);
});
