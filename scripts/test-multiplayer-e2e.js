import http from 'http';
import fs from 'fs';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { DevJsonStorage } from '../server/src/storage/DevJsonStorage.js';
import { WorldRoom } from '../server/src/rooms/WorldRoom.js';

console.log('================================================================');
console.log('  DELULU DUNIYA — AUTOMATED MULTIPLAYER E2E TEST SUITE');
console.log('================================================================');

async function runTests() {
  const TEST_DB = '/tmp/delulu_test_db.json';
  if (fs.existsSync(TEST_DB)) {
    try { fs.unlinkSync(TEST_DB); } catch (_) {}
  }

  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });
  const TEST_PORT = 2599;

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

  // 9. Synchronized Multiplayer Street Racing (Grid, Checkpoints, Placement)
  cA.ws.send(JSON.stringify({ type: 'race_join' }));
  cB.ws.send(JSON.stringify({ type: 'race_join' }));
  await new Promise((r) => setTimeout(r, 150));

  const lobbyA = cA.messages.find((m) => m.type === 'race_lobby_update' && m.racers.length >= 2);
  if (!lobbyA) throw new Error('Multiplayer race lobby update failed');
  console.log(`[TEST 9] Multiplayer Race Lobby: PASS (${lobbyA.racers.length} racers in starting grid)`);

  // Racer A crosses checkpoint 1, Lap 1
  cA.ws.send(JSON.stringify({ type: 'race_checkpoint', checkpoint: 1, lap: 1 }));
  await new Promise((r) => setTimeout(r, 100));
  const lbB = cB.messages.find((m) => m.type === 'race_leaderboard');
  if (!lbB) throw new Error('Race leaderboard sync failed');
  console.log('[TEST 10] Real-Time Checkpoint Sync: PASS');

  // Racer A finishes 1st, Racer B finishes 2nd
  cA.ws.send(JSON.stringify({ type: 'race_finish_line', totalTimeMs: 45200 }));
  cB.ws.send(JSON.stringify({ type: 'race_finish_line', totalTimeMs: 47100 }));
  await new Promise((r) => setTimeout(r, 150));

  const finishA = cA.messages.find((m) => m.type === 'race_finish_result' && m.position === 1);
  const finishB = cB.messages.find((m) => m.type === 'race_finish_result' && m.position === 2);
  if (finishA && finishB) {
    console.log(`[TEST 11] Multi-Car Race Finish Order & Placement Rewards: PASS (1st: +${finishA.coins} Coins, 2nd: +${finishB.coins} Coins)`);
  } else {
    throw new Error('Multiplayer race finish order failed');
  }

  // 12. Multiplayer 1v1 Boxing Ring Bout
  // Move both fighters into boxing ring at (-165, 0.88, -165)
  cA.ws.send(JSON.stringify({ type: 'player_move', x: -165, y: 0.88, z: -165.5, yaw: 0, speed: 0 }));
  cB.ws.send(JSON.stringify({ type: 'player_move', x: -165, y: 0.88, z: -164.5, yaw: Math.PI, speed: 0 }));
  await new Promise((r) => setTimeout(r, 100));

  cA.ws.send(JSON.stringify({ type: 'boxing_enter_ring' }));
  cB.ws.send(JSON.stringify({ type: 'boxing_enter_ring' }));
  await new Promise((r) => setTimeout(r, 150));

  const boutStart = cA.messages.find((m) => m.type === 'boxing_match_start');
  if (!boutStart) throw new Error('1v1 Boxing match start failed');
  console.log(`[TEST 12] 1v1 Boxing Ring Match Start: PASS (${boutStart.fighterA.username} vs ${boutStart.fighterB.username})`);

  // Fighter A punches Fighter B
  cA.ws.send(JSON.stringify({ type: 'boxing_action', action: 'punch' }));
  await new Promise((r) => setTimeout(r, 100));
  const punchHitB = cB.messages.find((m) => m.type === 'boxing_damage' && m.attackerId === 'player_101');
  if (!punchHitB || punchHitB.targetHp !== 82) throw new Error('Boxing punch damage failed');
  console.log(`[TEST 13] Boxing Punch Hit & Damage Sync: PASS (Damage: ${punchHitB.damage}, Target HP: ${punchHitB.targetHp})`);

  // Fighter B blocks, Fighter A punches again -> reduced damage
  cB.ws.send(JSON.stringify({ type: 'boxing_action', action: 'block', blocking: true }));
  await new Promise((r) => setTimeout(r, 50));
  cA.ws.send(JSON.stringify({ type: 'boxing_action', action: 'punch' }));
  await new Promise((r) => setTimeout(r, 100));
  const blockedHit = cB.messages.filter((m) => m.type === 'boxing_damage')[1];
  if (!blockedHit || !blockedHit.isBlocked || blockedHit.damage !== 4) throw new Error('Boxing block reduction failed');
  console.log(`[TEST 14] Boxing Block Mitigation: PASS (Blocked Damage: ${blockedHit.damage})`);

  // 15. Multiplayer Arcade Arena FFA
  cB.ws.send(JSON.stringify({ type: 'player_move', x: -115, y: 0.1, z: -107, yaw: 0, speed: 0 }));
  cC.ws.send(JSON.stringify({ type: 'player_move', x: -116, y: 0.1, z: -107, yaw: 0, speed: 0 }));
  await new Promise((r) => setTimeout(r, 100));

  cB.ws.send(JSON.stringify({ type: 'arcade_join' }));
  cC.ws.send(JSON.stringify({ type: 'arcade_join' }));
  await new Promise((r) => setTimeout(r, 150));

  const allBoards = cB.messages.filter((m) => m.type === 'arcade_scoreboard');
  const latestBoard = allBoards[allBoards.length - 1];
  if (!latestBoard || latestBoard.players.length < 2) throw new Error('Arcade scoreboard sync failed');
  console.log(`[TEST 15] Arcade Arena FFA Scoreboard: PASS (${latestBoard.players.length} contenders in arena)`);

  // Contender B attacks Contender C in arena
  cB.ws.send(JSON.stringify({ type: 'arcade_attack', targetId: 'player_103' }));
  await new Promise((r) => setTimeout(r, 100));
  const boardAfterAttack = cB.messages.filter((m) => m.type === 'arcade_scoreboard').pop();
  const cInBoard = boardAfterAttack.players.find((p) => p.id === 'player_103');
  if (!cInBoard || cInBoard.hp !== 75) throw new Error('Arcade attack sync failed');
  console.log(`[TEST 16] Arcade Attack & Contender HP Sync: PASS (Contender C HP: ${cInBoard.hp})`);

  // 17. Delivery Mission Contract Acceptance
  cB.ws.send(JSON.stringify({
    type: 'delivery_accept',
    missionId: 'delivery_downtown_docs',
    difficulty: 'easy',
    timeLimit: 75,
    pickupPos: { x: 36, z: 26 },
    destinationPos: { x: -36, z: 36 },
  }));
  await new Promise((r) => setTimeout(r, 100));
  const delivAccepted = cB.messages.find((m) => m.type === 'delivery_accepted' && m.missionId === 'delivery_downtown_docs');
  if (!delivAccepted) throw new Error('Delivery contract acceptance failed');
  console.log(`[TEST 17] Courier Delivery Contract Acceptance: PASS (Contract: ${delivAccepted.missionId})`);

  // 18. Delivery Mission Package Collection (Pickup Proximity)
  cB.ws.send(JSON.stringify({ type: 'player_move', x: 36, y: 0.1, z: 26, yaw: 0, speed: 0, isTeleport: true }));
  await new Promise((r) => setTimeout(r, 50));
  cB.ws.send(JSON.stringify({ type: 'delivery_pickup', missionId: 'delivery_downtown_docs' }));
  await new Promise((r) => setTimeout(r, 100));
  const delivPicked = cB.messages.find((m) => m.type === 'delivery_package_collected' && m.missionId === 'delivery_downtown_docs');
  if (!delivPicked) throw new Error('Delivery package collection failed');
  console.log(`[TEST 18] Courier Delivery Package Collection: PASS`);

  // 19. Delivery Mission Dropoff & Server Reward Validation
  cB.ws.send(JSON.stringify({ type: 'player_move', x: -36, y: 0.1, z: 36, yaw: 0, speed: 0, isTeleport: true }));
  await new Promise((r) => setTimeout(r, 50));
  cB.ws.send(JSON.stringify({ type: 'delivery_complete', missionId: 'delivery_downtown_docs' }));
  await new Promise((r) => setTimeout(r, 100));
  const delivReward = cB.messages.find((m) => m.type === 'delivery_reward' && m.missionId === 'delivery_downtown_docs');
  if (!delivReward || delivReward.coins !== 60 || delivReward.xp !== 100) throw new Error('Delivery completion reward failed');
  console.log(`[TEST 19] Courier Delivery Dropoff & Server-Authoritative Reward: PASS (+${delivReward.coins} Coins, +${delivReward.xp} XP)`);

  // 20. Daily Bounty Board Query & Progress Tracking
  cB.ws.send(JSON.stringify({ type: 'daily_bounties_get' }));
  await new Promise((r) => setTimeout(r, 100));
  const bountyData = cB.messages.find((m) => m.type === 'daily_bounties_data');
  if (!bountyData || !bountyData.quests || bountyData.quests.length !== 3) throw new Error('Daily bounties get failed');
  const raceBounty = bountyData.quests.find((q) => q.type === 'race');
  const courierBounty = bountyData.quests.find((q) => q.type === 'delivery');
  if (!raceBounty || raceBounty.progress < 1) throw new Error('Daily bounty race progress tracking failed');
  if (!courierBounty || courierBounty.progress < 1) throw new Error('Daily bounty delivery progress tracking failed');
  console.log(`[TEST 20] Daily Bounties Query & Event Tracking: PASS (${bountyData.quests.length} challenges active, Race: ${raceBounty.progress}/${raceBounty.target}, Delivery: ${courierBounty.progress}/${courierBounty.target})`);

  // 21. Daily Bounty Claim
  cB.ws.send(JSON.stringify({ type: 'daily_bounty_claim', questId: raceBounty.id }));
  await new Promise((r) => setTimeout(r, 150));
  const bountyClaimed = cB.messages.find((m) => m.type === 'daily_bounty_claimed' && m.quest.id === raceBounty.id);
  if (!bountyClaimed || !bountyClaimed.success) {
    console.error('DEBUG MESSAGES:', cB.messages.filter((m) => m.type.startsWith('daily_')));
    throw new Error('Daily bounty claim failed');
  }
  console.log(`[TEST 21] Daily Bounty Claim & Reward Distribution: PASS (+${bountyClaimed.coins} Coins, +${bountyClaimed.xp} XP)`);

  // 22. Disconnection
  cA.ws.close();
  await new Promise((r) => setTimeout(r, 150));

  const leftB = cB.messages.find((m) => m.type === 'player_left' && m.playerId === 'player_101');
  if (leftB) {
    console.log('[TEST 22] Player Disconnect & Room Cleanup: PASS');
  } else {
    throw new Error('Player disconnect notification failed');
  }

  // Cleanup
  cB.ws.close();
  cC.ws.close();
  worldRoom.destroy();
  server.close();

  console.log('\n>>> ALL 22 MULTIPLAYER E2E TESTS PASSED WITH 100% SUCCESS! <<<');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('[E2E TEST FAILURE]:', err);
  process.exit(1);
});
