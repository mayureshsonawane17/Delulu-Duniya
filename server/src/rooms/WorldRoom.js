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

    // Multiplayer Mini-Games State
    this.raceSession = {
      status: 'idle', // 'idle' | 'lobby' | 'active'
      racers: new Map(), // playerId -> { ws, id, username, gridSlot, lap, checkpoint, finishTime, position }
      countdown: 0,
      countdownTimer: null,
      startTime: 0,
      finishCount: 0,
    };

    this.boxingMatch = {
      status: 'idle', // 'idle' | 'waiting' | 'active'
      fighterA: null, // { ws, id, username, hp, blocking }
      fighterB: null, // { ws, id, username, hp, blocking }
    };

    this.arcadeArena = {
      players: new Map(), // playerId -> { ws, id, username, hp, score }
    };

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
      activeDelivery: null,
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

    // Clean up race session
    if (this.raceSession.racers.has(client.id)) {
      this.raceSession.racers.delete(client.id);
      if (this.raceSession.racers.size === 0) {
        if (this.raceSession.countdownTimer) clearInterval(this.raceSession.countdownTimer);
        this.raceSession.status = 'idle';
      }
    }

    // Clean up boxing match
    if (this.boxingMatch.fighterA?.id === client.id || this.boxingMatch.fighterB?.id === client.id) {
      this.broadcast({
        type: 'boxing_forfeit',
        forfeiterId: client.id,
        message: `${client.username} left the ring. Match cancelled.`,
      });
      this.boxingMatch.status = 'idle';
      this.boxingMatch.fighterA = null;
      this.boxingMatch.fighterB = null;
    }

    // Clean up arcade arena
    if (this.arcadeArena.players.has(client.id)) {
      this.arcadeArena.players.delete(client.id);
      this.broadcast({
        type: 'arcade_scoreboard',
        players: Array.from(this.arcadeArena.players.values()).map((p) => ({
          id: p.id,
          username: p.username,
          score: p.score,
        })),
      });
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
        if (!message.isTeleport && dist / dt > maxSpeedAllowed && dist > 5.0) {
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
        this.incrementBountyProgress(client, 'race', 1);
        break;
      }

      case 'minigame_parkour_finish': {
        const res = this.storage.recordParkourResult(client.id, message.timeSeconds);
        this.send(ws, { type: 'minigame_reward', game: 'parkour', ...res });
        this.incrementBountyProgress(client, 'parkour', 1);
        break;
      }

      case 'minigame_goal_scored': {
        this.storage.addXpAndCoins(client.id, REWARDS.FOOTBALL_GOAL_XP, REWARDS.FOOTBALL_GOAL_COINS);
        this.incrementBountyProgress(client, 'football_goal', 1);
        this.broadcast({
          type: 'system_announcement',
          text: `GOAL! ${client.username} scored in Street Football! (+${REWARDS.FOOTBALL_GOAL_COINS} Coins)`,
        });
        break;
      }

      case 'minigame_boxing_finish': {
        const res = this.storage.recordBoxingResult(client.id, message.victory !== false);
        this.send(ws, { type: 'minigame_reward', game: 'boxing', ...res });
        if (message.victory !== false) {
          this.incrementBountyProgress(client, 'boxing', 1);
        }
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
        this.incrementBountyProgress(client, 'arcade', 1);
        break;
      }

      case 'minigame_bowling_finish': {
        const res = this.storage.recordBowlingResult(client.id, message.pinsKnocked || 0, message.isStrike);
        this.send(ws, { type: 'minigame_reward', game: 'bowling', ...res });
        this.incrementBountyProgress(client, 'bowling', 1);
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
        this.incrementBountyProgress(client, 'drone', 1);
        this.broadcast({
          type: 'system_announcement',
          text: `🚀 ${client.username} finished the Industrial Drone Racing Circuit in ${message.timeSeconds}s!`,
        });
        break;
      }

      // ==========================================
      // MULTIPLAYER STREET RACING
      // ==========================================
      case 'race_join': {
        const gridSlots = [
          { x: -145, z: -145, heading: 0 },
          { x: -145, z: -140, heading: 0 },
          { x: -150, z: -145, heading: 0 },
          { x: -150, z: -140, heading: 0 },
        ];
        const slotIndex = Math.min(gridSlots.length - 1, this.raceSession.racers.size);
        const gridPos = gridSlots[slotIndex];

        this.raceSession.racers.set(client.id, {
          ws,
          id: client.id,
          username: client.username,
          gridSlot: slotIndex,
          x: gridPos.x,
          z: gridPos.z,
          heading: gridPos.heading,
          lap: 1,
          checkpoint: 0,
          finished: false,
          finishTime: 0,
        });

        this.broadcast({
          type: 'race_lobby_update',
          racers: Array.from(this.raceSession.racers.values()).map((r) => ({
            id: r.id,
            username: r.username,
            gridSlot: r.gridSlot,
            x: r.x,
            z: r.z,
            heading: r.heading,
          })),
          status: this.raceSession.status,
        });

        if (this.raceSession.status === 'idle') {
          this.raceSession.status = 'lobby';
          this.raceSession.countdown = 4;
          this.raceSession.finishCount = 0;
          if (this.raceSession.countdownTimer) clearInterval(this.raceSession.countdownTimer);

          this.raceSession.countdownTimer = setInterval(() => {
            this.raceSession.countdown--;
            this.broadcast({
              type: 'race_countdown',
              countdown: this.raceSession.countdown,
            });

            if (this.raceSession.countdown <= 0) {
              clearInterval(this.raceSession.countdownTimer);
              this.raceSession.countdownTimer = null;
              this.raceSession.status = 'active';
              this.raceSession.startTime = Date.now();
              this.broadcast({
                type: 'race_start',
                startTime: this.raceSession.startTime,
                totalLaps: 2,
              });
            }
          }, 1000);
        }
        break;
      }

      case 'race_checkpoint': {
        const racer = this.raceSession.racers.get(client.id);
        if (racer) {
          racer.checkpoint = message.checkpoint;
          racer.lap = message.lap;
          this.broadcast({
            type: 'race_leaderboard',
            racers: Array.from(this.raceSession.racers.values()).map((r) => ({
              id: r.id,
              username: r.username,
              lap: r.lap,
              checkpoint: r.checkpoint,
              finished: r.finished,
            })),
          });
        }
        break;
      }

      case 'race_finish_line': {
        const racer = this.raceSession.racers.get(client.id);
        if (racer && !racer.finished) {
          racer.finished = true;
          racer.finishTime = message.totalTimeMs;
          this.raceSession.finishCount++;
          const position = this.raceSession.finishCount;
          racer.position = position;

          const rewardXp = position === 1 ? REWARDS.RACE_WIN_XP : position === 2 ? 220 : 140;
          const rewardCoins = position === 1 ? REWARDS.RACE_WIN_COINS : position === 2 ? 120 : 70;
          this.storage.addXpAndCoins(client.id, rewardXp, rewardCoins);
          this.incrementBountyProgress(client, 'race', 1);

          const suffix = position === 1 ? 'st' : position === 2 ? 'nd' : position === 3 ? 'rd' : 'th';
          this.send(ws, {
            type: 'race_finish_result',
            position,
            totalTimeMs: message.totalTimeMs,
            xp: rewardXp,
            coins: rewardCoins,
          });

          this.broadcast({
            type: 'system_announcement',
            text: `🏁 RACE FINISH: ${client.username} claimed ${position}${suffix} Place (${(message.totalTimeMs / 1000).toFixed(2)}s)!`,
          });

          if (this.raceSession.finishCount >= this.raceSession.racers.size) {
            setTimeout(() => {
              this.raceSession.status = 'idle';
              this.raceSession.racers.clear();
              this.raceSession.finishCount = 0;
            }, 5000);
          }
        }
        break;
      }

      // ==========================================
      // MULTIPLAYER 1v1 BOXING
      // ==========================================
      case 'boxing_enter_ring': {
        if (this.boxingMatch.status === 'idle') {
          this.boxingMatch.fighterA = { ws, id: client.id, username: client.username, hp: 100, blocking: false };
          this.boxingMatch.status = 'waiting';
          this.send(ws, { type: 'boxing_status', message: 'Waiting for challenger to step into the ring...' });
        } else if (this.boxingMatch.status === 'waiting' && this.boxingMatch.fighterA.id !== client.id) {
          this.boxingMatch.fighterB = { ws, id: client.id, username: client.username, hp: 100, blocking: false };
          this.boxingMatch.status = 'active';

          this.broadcast({
            type: 'boxing_match_start',
            fighterA: {
              id: this.boxingMatch.fighterA.id,
              username: this.boxingMatch.fighterA.username,
              hp: 100,
              x: -165,
              y: 0.88,
              z: -167.5,
              yaw: 0,
            },
            fighterB: {
              id: this.boxingMatch.fighterB.id,
              username: this.boxingMatch.fighterB.username,
              hp: 100,
              x: -165,
              y: 0.88,
              z: -162.5,
              yaw: Math.PI,
            },
          });

          this.broadcast({
            type: 'system_announcement',
            text: `🥊 1v1 BOXING MATCH: ${this.boxingMatch.fighterA.username} VS ${this.boxingMatch.fighterB.username} has begun!`,
          });
        }
        break;
      }

      case 'boxing_action': {
        if (this.boxingMatch.status !== 'active') return;
        const isFighterA = this.boxingMatch.fighterA?.id === client.id;
        const isFighterB = this.boxingMatch.fighterB?.id === client.id;
        if (!isFighterA && !isFighterB) return;

        const attacker = isFighterA ? this.boxingMatch.fighterA : this.boxingMatch.fighterB;
        const target = isFighterA ? this.boxingMatch.fighterB : this.boxingMatch.fighterA;
        const attackerClient = this.clients.get(attacker.ws);
        const targetClient = this.clients.get(target.ws);

        if (message.action === 'block') {
          attacker.blocking = !!message.blocking;
          this.broadcast({
            type: 'boxing_block_state',
            fighterId: client.id,
            blocking: attacker.blocking,
          });
        } else if (message.action === 'punch') {
          if (!attackerClient || !targetClient) return;
          const dist = Math.hypot(attackerClient.x - targetClient.x, attackerClient.z - targetClient.z);
          if (dist <= 2.8) {
            const damage = target.blocking ? 4 : 18;
            target.hp = Math.max(0, target.hp - damage);

            this.broadcast({
              type: 'boxing_damage',
              attackerId: client.id,
              targetId: target.id,
              damage,
              isBlocked: target.blocking,
              targetHp: target.hp,
            });

            if (target.hp <= 0) {
              this.boxingMatch.status = 'idle';
              const winnerId = attacker.id;
              const winnerName = attacker.username;
              const loserId = target.id;
              const loserName = target.username;

              this.storage.recordBoxingResult(winnerId, true);
              this.storage.addXpAndCoins(loserId, 80, 40);
              const winnerClient = this.clients.get(attacker.ws);
              if (winnerClient) this.incrementBountyProgress(winnerClient, 'boxing', 1);

              this.broadcast({
                type: 'boxing_ko',
                winnerId,
                winnerName,
                loserId,
                loserName,
              });

              this.broadcast({
                type: 'system_announcement',
                text: `🥊 KNOCKOUT! ${winnerName} knocked out ${loserName} in the 1v1 Boxing Ring!`,
              });

              this.boxingMatch.fighterA = null;
              this.boxingMatch.fighterB = null;
            }
          }
        }
        break;
      }

      case 'boxing_leave_ring': {
        if (this.boxingMatch.fighterA?.id === client.id || this.boxingMatch.fighterB?.id === client.id) {
          this.boxingMatch.status = 'idle';
          this.broadcast({
            type: 'boxing_forfeit',
            forfeiterId: client.id,
            message: `${client.username} left the ring.`,
          });
          this.boxingMatch.fighterA = null;
          this.boxingMatch.fighterB = null;
        }
        break;
      }

      // ==========================================
      // MULTIPLAYER ARCADE ARENA
      // ==========================================
      case 'arcade_join': {
        this.arcadeArena.players.set(client.id, {
          ws,
          id: client.id,
          username: client.username,
          hp: 100,
          score: 0,
        });

        this.broadcast({
          type: 'arcade_scoreboard',
          players: Array.from(this.arcadeArena.players.values()).map((p) => ({
            id: p.id,
            username: p.username,
            score: p.score,
            hp: p.hp,
          })),
        });
        break;
      }

      case 'arcade_attack': {
        const attacker = this.arcadeArena.players.get(client.id);
        const target = this.arcadeArena.players.get(message.targetId);
        if (attacker && target && target.id !== attacker.id) {
          const attackerClient = this.clients.get(attacker.ws);
          const targetClient = this.clients.get(target.ws);
          if (attackerClient && targetClient) {
            const dist = Math.hypot(attackerClient.x - targetClient.x, attackerClient.z - targetClient.z);
            if (dist <= 3.5) {
              target.hp = Math.max(0, target.hp - 25);
              if (target.hp <= 0) {
                attacker.score += 100;
                target.hp = 100;
                const spawnPoints = [
                  { x: -117, z: -112 },
                  { x: -113, z: -112 },
                  { x: -117, z: -104 },
                  { x: -113, z: -104 },
                ];
                const spawn = spawnPoints[Math.floor(Math.random() * spawnPoints.length)];

                this.send(target.ws, {
                  type: 'arcade_respawn',
                  x: spawn.x,
                  z: spawn.z,
                });

                this.broadcast({
                  type: 'arcade_frag',
                  killerId: attacker.id,
                  killerName: attacker.username,
                  victimId: target.id,
                  victimName: target.username,
                });
              }

              this.broadcast({
                type: 'arcade_scoreboard',
                players: Array.from(this.arcadeArena.players.values()).map((p) => ({
                  id: p.id,
                  username: p.username,
                  score: p.score,
                  hp: p.hp,
                })),
              });
            }
          }
        }
        break;
      }

      case 'arcade_leave': {
        this.arcadeArena.players.delete(client.id);
        this.broadcast({
          type: 'arcade_scoreboard',
          players: Array.from(this.arcadeArena.players.values()).map((p) => ({
            id: p.id,
            username: p.username,
            score: p.score,
            hp: p.hp,
          })),
        });
        break;
      }

      // ==========================================
      // MISSIONS & COURIER DELIVERIES
      // ==========================================
      case 'delivery_accept': {
        client.activeDelivery = {
          missionId: message.missionId,
          difficulty: message.difficulty || 'easy',
          timeLimit: message.timeLimit || 90,
          startTime: Date.now(),
          pickupPos: message.pickupPos,
          destinationPos: message.destinationPos,
          pickedUp: false,
          stops: message.stops || null,
          currentStopIndex: 0,
        };
        this.send(ws, {
          type: 'delivery_accepted',
          missionId: message.missionId,
        });
        break;
      }

      case 'delivery_pickup': {
        if (!client.activeDelivery || client.activeDelivery.missionId !== message.missionId) {
          this.send(ws, { type: 'delivery_error', message: 'No active delivery contract matches.' });
          break;
        }
        const targetPos = client.activeDelivery.pickupPos;
        if (targetPos) {
          const dist = Math.hypot(client.x - targetPos.x, client.z - targetPos.z);
          if (dist > 10.0) {
            this.send(ws, { type: 'delivery_error', message: 'Too far from package pickup location.' });
            break;
          }
        }
        client.activeDelivery.pickedUp = true;
        this.send(ws, {
          type: 'delivery_package_collected',
          missionId: message.missionId,
        });
        break;
      }

      case 'delivery_complete': {
        if (!client.activeDelivery || client.activeDelivery.missionId !== message.missionId) {
          this.send(ws, { type: 'delivery_error', message: 'No active delivery contract to complete.' });
          break;
        }
        if (!client.activeDelivery.pickedUp) {
          this.send(ws, { type: 'delivery_error', message: 'Package has not been picked up yet.' });
          break;
        }
        const elapsed = (Date.now() - client.activeDelivery.startTime) / 1000;
        if (elapsed > client.activeDelivery.timeLimit + 10) {
          this.send(ws, { type: 'delivery_expired', message: 'Delivery time limit exceeded.' });
          client.activeDelivery = null;
          break;
        }
        const destPos = client.activeDelivery.destinationPos;
        if (destPos) {
          const dist = Math.hypot(client.x - destPos.x, client.z - destPos.z);
          if (dist > 10.0) {
            this.send(ws, { type: 'delivery_error', message: 'Too far from delivery dropoff location.' });
            break;
          }
        }

        const res = this.storage.recordDeliveryResult(client.id, client.activeDelivery.difficulty, client.activeDelivery.missionId);
        client.activeDelivery = null;

        this.send(ws, {
          type: 'delivery_reward',
          missionId: message.missionId,
          xp: res.xp,
          coins: res.coins,
        });

        if (res.completedBounties && res.completedBounties.length > 0) {
          res.completedBounties.forEach((q) => {
            this.send(ws, {
              type: 'bounty_completed',
              questId: q.id,
              title: q.title,
            });
          });
        }

        this.broadcast({
          type: 'system_announcement',
          text: `📦 ${client.username} successfully completed a delivery contract (+${res.coins} Coins, +${res.xp} XP)!`,
        });
        break;
      }

      case 'delivery_abandon': {
        client.activeDelivery = null;
        this.send(ws, { type: 'delivery_abandoned' });
        break;
      }

      // ==========================================
      // DAILY BOUNTIES
      // ==========================================
      case 'daily_bounties_get': {
        const data = this.storage.getDailyBounties(client.id);
        this.send(ws, {
          type: 'daily_bounties_data',
          ...data,
        });
        break;
      }

      case 'daily_bounty_claim': {
        const res = this.storage.claimDailyBounty(client.id, message.questId);
        if (res.success) {
          this.send(ws, {
            type: 'daily_bounty_claimed',
            ...res,
          });
          this.broadcast({
            type: 'system_announcement',
            text: `⭐ ${client.username} claimed a Daily Bounty: ${res.quest.title}! (+${res.coins} Coins, +${res.xp} XP)`,
          });
        } else {
          this.send(ws, {
            type: 'daily_bounty_error',
            message: res.message,
          });
        }
        break;
      }
    }
  }

  incrementBountyProgress(client, type, amount = 1) {
    if (!this.storage.incrementDailyBounty) return;
    const newlyCompleted = this.storage.incrementDailyBounty(client.id, type, amount);
    if (newlyCompleted && newlyCompleted.length > 0) {
      newlyCompleted.forEach((q) => {
        this.send(client.ws, {
          type: 'bounty_completed',
          questId: q.id,
          title: q.title,
        });
      });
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
