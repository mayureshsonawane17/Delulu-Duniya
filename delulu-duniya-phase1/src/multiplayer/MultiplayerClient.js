export class MultiplayerClient {
  constructor(options = {}) {
    this.serverUrl = options.serverUrl || this.getDefaultServerUrl();
    this.playerId = options.playerId || localStorage.getItem('delulu_player_id') || `p_${Math.random().toString(36).substring(2, 9)}`;
    localStorage.setItem('delulu_player_id', this.playerId);

    this.username = options.username || localStorage.getItem('delulu_username') || `CookedGamer_${this.playerId.slice(-4)}`;
    localStorage.setItem('delulu_username', this.username);

    this.ws = null;
    this.isConnected = false;
    this.remotePlayerManager = options.remotePlayerManager || null;
    this.vehicleManager = options.vehicleManager || null;
    this.onProfileUpdate = options.onProfileUpdate || (() => {});
    this.onChatMessage = options.onChatMessage || (() => {});
    this.onAnnouncement = options.onAnnouncement || (() => {});
    this.onStatusChange = options.onStatusChange || (() => {});
    this.listeners = new Map(); // event -> Set of callbacks

    this.profile = null;
    this.lastSendTime = 0;
    this.sendInterval = 1000 / 15; // 15 Hz network update rate

    this.connect();
  }

  getDefaultServerUrl() {
    const host = window.location.hostname || 'localhost';
    return `ws://${host}:2567`;
  }

  connect() {
    try {
      const url = `${this.serverUrl}?playerId=${encodeURIComponent(this.playerId)}&username=${encodeURIComponent(this.username)}`;
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.isConnected = true;
        this.onStatusChange({ connected: true, server: this.serverUrl });
        console.info('[Multiplayer] Connected to game server:', this.serverUrl);
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleMessage(msg);
        } catch (err) {
          console.warn('[Multiplayer] Failed to parse server message:', err);
        }
      };

      this.ws.onclose = () => {
        this.isConnected = false;
        this.onStatusChange({ connected: false });
        if (this.remotePlayerManager) this.remotePlayerManager.clear();
        console.warn('[Multiplayer] Disconnected from server. Reconnecting in 3s...');
        setTimeout(() => this.connect(), 3000);
      };

      this.ws.onerror = (err) => {
        console.warn('[Multiplayer] Connection error (offline / dev mode):', err.message || err);
      };
    } catch (e) {
      console.warn('[Multiplayer] Unable to establish WebSocket:', e);
    }
  }

  handleMessage(msg) {
    switch (msg.type) {
      case 'handshake':
        this.profile = msg.profile;
        this.onProfileUpdate(this.profile);
        break;

      case 'world_snapshot':
        if (this.remotePlayerManager) {
          for (const rp of msg.players) {
            if (rp.id !== this.playerId) {
              this.remotePlayerManager.updatePlayerState(rp);
            }
          }
        }
        break;

      case 'player_joined':
        if (msg.player && msg.player.id !== this.playerId && this.remotePlayerManager) {
          this.remotePlayerManager.addPlayer(msg.player);
        }
        break;

      case 'player_left':
        if (this.remotePlayerManager) {
          this.remotePlayerManager.removePlayer(msg.playerId);
        }
        break;

      case 'chat_message':
        this.onChatMessage(msg);
        break;

      case 'chat_history':
        for (const m of msg.messages || []) {
          this.onChatMessage(m);
        }
        break;

      case 'system_announcement':
        this.onAnnouncement(msg.text);
        break;

      case 'daily_reward_result':
      case 'purchase_result':
      case 'minigame_reward':
        if (msg.player) {
          this.profile = msg.player;
          this.onProfileUpdate(this.profile);
        }
        break;
    }

    // Dispatch message to any registered event listeners
    this.emit(msg.type, msg);
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    const set = this.listeners.get(event);
    if (set) set.delete(callback);
  }

  emit(event, data) {
    const set = this.listeners.get(event);
    if (set) {
      for (const cb of set) {
        try { cb(data); } catch (e) { console.warn(`[Multiplayer] Error in listener for ${event}:`, e); }
      }
    }
  }

  sendMovement(x, y, z, yaw, speed, animState, drivingVehicleId = null, isTeleport = false) {
    if (!this.isConnected || !this.ws || this.ws.readyState !== 1) return;
    const now = performance.now();
    if (!isTeleport && now - this.lastSendTime < this.sendInterval) return;
    this.lastSendTime = now;

    this.send({
      type: 'player_move',
      x,
      y,
      z,
      yaw,
      speed,
      animState,
      drivingVehicleId,
      isTeleport,
    });
  }

  sendVehicleEnter(vehicleId) {
    this.send({ type: 'vehicle_enter', vehicleId });
  }

  sendVehicleExit(vehicleId, x, z) {
    this.send({ type: 'vehicle_exit', vehicleId, x, z });
  }

  sendChatMessage(text) {
    this.send({ type: 'chat_message', text });
  }

  claimDaily() {
    this.send({ type: 'claim_daily' });
  }

  purchaseItem(itemId) {
    this.send({ type: 'purchase_item', itemId });
  }

  reportRaceFinish(timeMs, position) {
    this.send({ type: 'minigame_race_finish', timeMs, position });
  }

  reportParkourFinish(timeSeconds) {
    this.send({ type: 'minigame_parkour_finish', timeSeconds });
  }

  reportGoalScored() {
    this.send({ type: 'minigame_goal_scored' });
  }

  reportBoxingFinish(victory = true) {
    this.send({ type: 'minigame_boxing_finish', victory });
  }

  reportArcadeFinish(score = 0) {
    this.send({ type: 'minigame_arcade_finish', score });
  }

  reportBowlingFinish(pinsKnocked = 0, isStrike = false) {
    this.send({ type: 'minigame_bowling_finish', pinsKnocked, isStrike });
  }

  reportDroneFinish(timeSeconds = 0) {
    this.send({ type: 'minigame_drone_finish', timeSeconds });
  }

  // Multiplayer Mini-Game Actions
  joinRace() {
    this.send({ type: 'race_join' });
  }

  sendRaceCheckpoint(checkpoint, lap) {
    this.send({ type: 'race_checkpoint', checkpoint, lap });
  }

  sendRaceFinishLine(totalTimeMs) {
    this.send({ type: 'race_finish_line', totalTimeMs });
  }

  enterBoxingRing() {
    this.send({ type: 'boxing_enter_ring' });
  }

  sendBoxingAction(action, blocking = false) {
    this.send({ type: 'boxing_action', action, blocking });
  }

  leaveBoxingRing() {
    this.send({ type: 'boxing_leave_ring' });
  }

  joinArcadeArena() {
    this.send({ type: 'arcade_join' });
  }

  sendArcadeAttack(targetId) {
    this.send({ type: 'arcade_attack', targetId });
  }

  leaveArcadeArena() {
    this.send({ type: 'arcade_leave' });
  }

  // Delivery Mission Actions
  sendDeliveryAccept(contract) {
    this.send({
      type: 'delivery_accept',
      missionId: contract.id,
      difficulty: contract.difficulty,
      timeLimit: contract.timeLimit,
      pickupPos: contract.pickupPos,
      destinationPos: contract.destinationPos,
      stops: contract.stops || null,
    });
  }

  sendDeliveryPickup(contract) {
    this.send({
      type: 'delivery_pickup',
      missionId: contract.id,
    });
  }

  sendDeliveryComplete(contract) {
    this.send({
      type: 'delivery_complete',
      missionId: contract.id,
    });
  }

  sendDeliveryAbandon(contractId) {
    this.send({
      type: 'delivery_abandon',
      missionId: contractId,
    });
  }

  // Daily Bounties
  getDailyBounties() {
    this.send({ type: 'daily_bounties_get' });
  }

  claimDailyBounty(questId) {
    this.send({ type: 'daily_bounty_claim', questId });
  }

  send(obj) {
    if (this.isConnected && this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify(obj));
    }
  }
}
