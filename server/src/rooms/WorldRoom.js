import { REWARDS } from '../../../shared/src/constants.js';

export class WorldRoom {
  constructor(storage) {
    this.storage = storage;
    this.clients = new Map(); // ws -> playerState
    this.vehicles = new Map(); // vehicleId -> { x, z, heading, speed, driverId }
    this.chatHistory = [];
    this.chatRateLimits = new Map(); // ws -> [timestamps]

    // Initialize default world vehicle states
    const defaultVehicles = [
      { id: 'v_0', type: 'sports', x: -6, z: -32, heading: 0 },
      { id: 'v_1', type: 'sedan', x: 6, z: -32, heading: 0 },
      { id: 'v_2', type: 'suv', x: 120, z: -135, heading: Math.PI / 2 },
      { id: 'v_3', type: 'sports', x: -140, z: -100, heading: Math.PI },
      { id: 'v_4', type: 'suv', x: -135, z: 80, heading: -Math.PI / 2 },
      { id: 'v_5', type: 'sedan', x: -145, z: 80, heading: -Math.PI / 2 },
      { id: 'v_6', type: 'motorcycle', x: 16, z: -32, heading: 0 },
      { id: 'v_7', type: 'hatchback', x: 132, z: -135, heading: Math.PI / 2 },
      { id: 'v_8', type: 'motorcycle', x: -148, z: -100, heading: Math.PI },
      { id: 'v_9', type: 'hatchback', x: -155, z: 80, heading: -Math.PI / 2 },
    ];
    for (const dv of defaultVehicles) {
      this.vehicles.set(dv.id, {
        ...dv,
        speed: 0,
        driverId: null,
      });
    }

    // Fixed 15 Hz network broadcast loop
    this.tickRate = 15;
    this.interval = setInterval(() => this.broadcastWorldSnapshot(), 1000 / this.tickRate);
  }

  addClient(ws, playerId, username) {
    const profile = this.storage.getOrCreatePlayer(playerId, username);
    const clientState = {
      ws,
      id: playerId,
      username: profile.username || username || `Player_${playerId.slice(0, 4)}`,
      x: 0,
      y: 0,
      z: 23,
      yaw: 0,
      speed: 0,
      animState: 'idle',
      drivingVehicleId: null,
      customization: profile.customization,
      lastUpdate: Date.now(),
      lastValidX: 0,
      lastValidZ: 23,
    };
    this.clients.set(ws, clientState);

    // Send initial handshake with profile and current world state
    this.send(ws, {
      type: 'handshake',
      playerId,
      profile,
      vehicles: Array.from(this.vehicles.values()),
    });

    // Notify all other clients of join
    this.broadcast({
      type: 'player_joined',
      player: this.serializePlayer(clientState),
    }, ws);

    // Send recent chat
    this.send(ws, {
      type: 'chat_history',
      messages: this.chatHistory.slice(-20),
    });
  }

  removeClient(ws) {
    const client = this.clients.get(ws);
    if (!client) return;

    // Release vehicle if driving
    if (client.drivingVehicleId) {
      const v = this.vehicles.get(client.drivingVehicleId);
      if (v) v.driverId = null;
    }

    this.clients.delete(ws);
    this.chatRateLimits.delete(ws);

    this.broadcast({
      type: 'player_left',
      playerId: client.id,
    });
  }

  handleMessage(ws, message) {
    const client = this.clients.get(ws);
    if (!client) return;

    switch (message.type) {
      case 'player_move': {
        const now = Date.now();
        const dt = Math.max(0.01, (now - client.lastUpdate) / 1000);
        const dist = Math.hypot(message.x - client.lastValidX, message.z - client.lastValidZ);
        const maxSpeedAllowed = client.drivingVehicleId ? 35.0 : 12.0;

        // Anti-teleport / speed validation
        if (dist / dt > maxSpeedAllowed && dist > 5.0) {
          // Snap back to last valid position
          this.send(ws, {
            type: 'teleport_correct',
            x: client.lastValidX,
            z: client.lastValidZ,
          });
          return;
        }

        client.x = message.x;
        client.y = message.y;
        client.z = message.z;
        client.yaw = message.yaw;
        client.speed = message.speed || 0;
        client.animState = message.animState || 'idle';
        client.lastUpdate = now;
        client.lastValidX = message.x;
        client.lastValidZ = message.z;

        // Sync driven vehicle
        if (client.drivingVehicleId) {
          const v = this.vehicles.get(client.drivingVehicleId);
          if (v) {
            v.x = message.x;
            v.z = message.z;
            v.heading = message.yaw;
            v.speed = message.speed;
          }
        }
        break;
      }

      case 'vehicle_enter': {
        const v = this.vehicles.get(message.vehicleId);
        if (v && (!v.driverId || v.driverId === client.id)) {
          v.driverId = client.id;
          client.drivingVehicleId = v.id;
          this.broadcast({
            type: 'vehicle_occupied',
            vehicleId: v.id,
            driverId: client.id,
          });
        }
        break;
      }

      case 'vehicle_exit': {
        if (client.drivingVehicleId) {
          const v = this.vehicles.get(client.drivingVehicleId);
          if (v) {
            v.driverId = null;
            this.broadcast({
              type: 'vehicle_vacated',
              vehicleId: v.id,
              x: message.x || v.x,
              z: message.z || v.z,
              heading: v.heading,
            });
          }
          client.drivingVehicleId = null;
        }
        break;
      }

      case 'chat_message': {
        const text = (message.text || '').trim().slice(0, 120);
        if (!text) return;

        // Rate limiting: max 3 messages per 2 seconds
        const now = Date.now();
        const timestamps = (this.chatRateLimits.get(ws) || []).filter((t) => now - t < 2000);
        if (timestamps.length >= 3) {
          this.send(ws, { type: 'chat_error', message: 'Chat rate limit exceeded. Please wait a moment.' });
          return;
        }
        timestamps.push(now);
        this.chatRateLimits.set(ws, timestamps);

        const chatObj = {
          sender: client.username,
          text,
          time: now,
        };
        this.chatHistory.push(chatObj);
        if (this.chatHistory.length > 50) this.chatHistory.shift();

        this.broadcast({
          type: 'chat_message',
          ...chatObj,
        });
        break;
      }

      case 'claim_daily': {
        const res = this.storage.claimDaily(client.id);
        this.send(ws, { type: 'daily_reward_result', ...res });
        break;
      }

      case 'purchase_item': {
        const res = this.storage.purchaseItem(client.id, message.itemId);
        if (res.success) {
          client.customization = res.player.customization;
          this.broadcast({
            type: 'player_customization',
            playerId: client.id,
            customization: client.customization,
          });
        }
        this.send(ws, { type: 'purchase_result', ...res });
        break;
      }

      case 'minigame_race_finish': {
        const res = this.storage.recordRaceResult(client.id, message.trackName || 'Downtown Sprint', message.timeMs, message.position || 1);
        this.send(ws, { type: 'minigame_reward', game: 'racing', ...res });
        break;
      }

      case 'minigame_parkour_finish': {
        const res = this.storage.recordParkourResult(client.id, message.timeSeconds);
        this.send(ws, { type: 'minigame_reward', game: 'parkour', ...res });
        break;
      }

      case 'minigame_goal_scored': {
        this.storage.addXpAndCoins(client.id, REWARDS.FOOTBALL_GOAL_XP, REWARDS.FOOTBALL_GOAL_COINS);
        this.broadcast({
          type: 'system_announcement',
          text: `GOAL! ${client.username} scored in Street Football! (+${REWARDS.FOOTBALL_GOAL_COINS} Coins)`,
        });
        break;
      }

      case 'minigame_boxing_finish': {
        const res = this.storage.recordBoxingResult(client.id, message.victory !== false);
        this.send(ws, { type: 'minigame_reward', game: 'boxing', ...res });
        if (message.victory) {
          this.broadcast({
            type: 'system_announcement',
            text: `🥊 KNOCKOUT! ${client.username} won their boxing match in the Entertainment District!`,
          });
        }
        break;
      }

      case 'minigame_arcade_finish': {
        const res = this.storage.recordArcadeResult(client.id, message.score || 0);
        this.send(ws, { type: 'minigame_reward', game: 'arcade', ...res });
        break;
      }

      case 'minigame_bowling_finish': {
        const res = this.storage.recordBowlingResult(client.id, message.pinsKnocked || 0, message.isStrike);
        this.send(ws, { type: 'minigame_reward', game: 'bowling', ...res });
        if (message.isStrike) {
          this.broadcast({
            type: 'system_announcement',
            text: `🎳 STRIKE! ${client.username} bowled a perfect strike at Neon Strike Bowling!`,
          });
        }
        break;
      }

      case 'minigame_drone_finish': {
        const res = this.storage.recordDroneResult(client.id, message.timeSeconds || 0);
        this.send(ws, { type: 'minigame_reward', game: 'drone', ...res });
        this.broadcast({
          type: 'system_announcement',
          text: `🚀 ${client.username} finished the Industrial Drone Racing Circuit in ${message.timeSeconds}s!`,
        });
        break;
      }
    }
  }

  broadcastWorldSnapshot() {
    if (this.clients.size === 0) return;

    const playersList = [];
    for (const c of this.clients.values()) {
      playersList.push(this.serializePlayer(c));
    }

    const payload = JSON.stringify({
      type: 'world_snapshot',
      time: Date.now(),
      players: playersList,
      vehicles: Array.from(this.vehicles.values()),
    });

    for (const ws of this.clients.keys()) {
      if (ws.readyState === 1) { // OPEN
        ws.send(payload);
      }
    }
  }

  serializePlayer(c) {
    return {
      id: c.id,
      username: c.username,
      x: Math.round(c.x * 100) / 100,
      y: Math.round(c.y * 100) / 100,
      z: Math.round(c.z * 100) / 100,
      yaw: Math.round(c.yaw * 100) / 100,
      speed: Math.round(c.speed * 10) / 10,
      animState: c.animState,
      drivingVehicleId: c.drivingVehicleId,
      customization: c.customization,
    };
  }

  send(ws, obj) {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(obj));
    }
  }

  broadcast(obj, excludeWs = null) {
    const msg = JSON.stringify(obj);
    for (const ws of this.clients.keys()) {
      if (ws !== excludeWs && ws.readyState === 1) {
        ws.send(msg);
      }
    }
  }

  destroy() {
    clearInterval(this.interval);
  }
}
