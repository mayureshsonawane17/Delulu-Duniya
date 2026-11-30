import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LEVEL_CURVE, REWARDS, COSMETIC_SHOP } from '../../../shared/src/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class DevJsonStorage {
  constructor(dbFilePath) {
    this.filePath = dbFilePath || path.join(__dirname, '../../data/delulu_db.json');
    this.data = {
      players: {},
      matchHistory: [],
      leaderboards: {
        racing: [],
        parkour: [],
      },
    };
    this.ensureDirectoryAndLoad();
  }

  ensureDirectoryAndLoad() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        this.data = JSON.parse(raw);
      } catch (err) {
        console.warn('[Storage] Failed to read existing DB file, initializing fresh:', err);
      }
    } else {
      this.save();
    }
  }

  save() {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('[Storage] Error writing DB file:', err);
    }
  }

  getOrCreatePlayer(playerId, username = 'DeluluPlayer') {
    if (!this.data.players[playerId]) {
      this.data.players[playerId] = {
        id: playerId,
        username: username,
        level: 1,
        xp: 0,
        coins: 500, // starting cash
        inventory: ['hoodie_default', 'pants_default', 'sneaker_default'],
        customization: {
          hoodieColor: '#1a1c24',
          accentColor: '#0df0d6',
          pantsColor: '#2b3038',
          sneakerColor: '#f1f1f1',
          hairColor: '#111111',
          skinColor: '#c99a79',
          carColor: '#d90429',
        },
        stats: {
          racesWon: 0,
          racesPlayed: 0,
          parkourCompletions: 0,
          bestParkourTime: 0,
          goalsScored: 0,
          districtsExplored: ['downtown'],
        },
        lastDailyClaim: 0,
        createdAt: Date.now(),
      };
      this.save();
    }
    return this.data.players[playerId];
  }

  addXpAndCoins(playerId, xpGain, coinsGain) {
    const p = this.getOrCreatePlayer(playerId);
    p.xp += xpGain;
    p.coins += coinsGain;

    // Check level up
    while (p.xp >= LEVEL_CURVE(p.level)) {
      p.xp -= LEVEL_CURVE(p.level);
      p.level += 1;
      p.coins += p.level * 100; // level up bonus
    }

    this.save();
    return p;
  }

  claimDaily(playerId) {
    const p = this.getOrCreatePlayer(playerId);
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;

    if (now - (p.lastDailyClaim || 0) < oneDayMs) {
      const remainingHours = Math.ceil((oneDayMs - (now - p.lastDailyClaim)) / (1000 * 60 * 60));
      return { success: false, message: `Daily reward available in ${remainingHours}h` };
    }

    p.lastDailyClaim = now;
    this.addXpAndCoins(playerId, REWARDS.DAILY_REWARD_XP, REWARDS.DAILY_REWARD_COINS);
    return {
      success: true,
      message: `Claimed Daily Reward: +${REWARDS.DAILY_REWARD_COINS} Coins, +${REWARDS.DAILY_REWARD_XP} XP!`,
      player: p,
    };
  }

  purchaseItem(playerId, itemId) {
    const p = this.getOrCreatePlayer(playerId);
    const item = COSMETIC_SHOP.find((i) => i.id === itemId);

    if (!item) return { success: false, message: 'Item not found in shop' };
    if (p.inventory.includes(itemId)) return { success: false, message: 'Item already owned' };
    if (p.coins < item.cost) return { success: false, message: `Insufficient coins (needs ${item.cost})` };

    p.coins -= item.cost;
    p.inventory.push(itemId);

    // Auto-equip purchased cosmetic
    if (item.hoodieColor) p.customization.hoodieColor = item.hoodieColor;
    if (item.accentColor) p.customization.accentColor = item.accentColor;
    if (item.pantsColor) p.customization.pantsColor = item.pantsColor;
    if (item.sneakerColor) p.customization.sneakerColor = item.sneakerColor;
    if (item.color) p.customization.carColor = item.color;

    this.save();
    return { success: true, message: `Purchased and equipped ${item.name}!`, player: p };
  }

  recordRaceResult(playerId, trackName, finishTimeMs, position) {
    const p = this.getOrCreatePlayer(playerId);
    p.stats.racesPlayed += 1;
    if (position === 1) p.stats.racesWon += 1;

    const coins = position === 1 ? REWARDS.RACE_WIN_COINS : Math.floor(REWARDS.RACE_WIN_COINS * 0.5);
    const xp = position === 1 ? REWARDS.RACE_WIN_XP : Math.floor(REWARDS.RACE_WIN_XP * 0.5);
    this.addXpAndCoins(playerId, xp, coins);

    this.data.leaderboards.racing.push({
      username: p.username,
      trackName,
      timeMs: finishTimeMs,
      date: Date.now(),
    });
    this.data.leaderboards.racing.sort((a, b) => a.timeMs - b.timeMs);
    if (this.data.leaderboards.racing.length > 50) this.data.leaderboards.racing.pop();

    this.save();
    return { coins, xp, player: p };
  }

  recordParkourResult(playerId, timeSeconds) {
    const p = this.getOrCreatePlayer(playerId);
    p.stats.parkourCompletions += 1;
    if (!p.stats.bestParkourTime || timeSeconds < p.stats.bestParkourTime) {
      p.stats.bestParkourTime = timeSeconds;
    }

    this.addXpAndCoins(playerId, REWARDS.PARKOUR_COMPLETE_XP, REWARDS.PARKOUR_COMPLETE_COINS);

    this.data.leaderboards.parkour.push({
      username: p.username,
      timeSeconds,
      date: Date.now(),
    });
    this.data.leaderboards.parkour.sort((a, b) => a.timeSeconds - b.timeSeconds);
    if (this.data.leaderboards.parkour.length > 50) this.data.leaderboards.parkour.pop();

    this.save();
    return { coins: REWARDS.PARKOUR_COMPLETE_COINS, xp: REWARDS.PARKOUR_COMPLETE_XP, player: p };
  }

  recordBoxingResult(playerId, victory = true) {
    const p = this.getOrCreatePlayer(playerId);
    if (!p.stats.boxingWins) p.stats.boxingWins = 0;
    if (victory) p.stats.boxingWins += 1;

    const coins = victory ? REWARDS.BOXING_WIN_COINS : Math.floor(REWARDS.BOXING_WIN_COINS * 0.2);
    const xp = victory ? REWARDS.BOXING_WIN_XP : Math.floor(REWARDS.BOXING_WIN_XP * 0.2);
    this.addXpAndCoins(playerId, xp, coins);
    this.save();
    return { coins, xp, player: p };
  }

  recordArcadeResult(playerId, score = 0) {
    const p = this.getOrCreatePlayer(playerId);
    const coins = Math.min(200, 80 + Math.floor(score * 0.2));
    const xp = Math.min(300, 100 + Math.floor(score * 0.3));
    this.addXpAndCoins(playerId, xp, coins);
    this.save();
    return { coins, xp, player: p };
  }

  recordBowlingResult(playerId, pinsKnocked = 0, isStrike = false) {
    const p = this.getOrCreatePlayer(playerId);
    const coins = isStrike ? (REWARDS.BOWLING_STRIKE_COINS || 140) : Math.floor(pinsKnocked * 8);
    const xp = isStrike ? (REWARDS.BOWLING_STRIKE_XP || 200) : Math.floor(pinsKnocked * 12);
    this.addXpAndCoins(playerId, xp, coins);
    this.save();
    return { coins, xp, player: p };
  }

  recordDroneResult(playerId, timeSeconds = 0) {
    const p = this.getOrCreatePlayer(playerId);
    const coins = REWARDS.DRONE_RACE_WIN_COINS || 250;
    const xp = REWARDS.DRONE_RACE_WIN_XP || 400;
    this.addXpAndCoins(playerId, xp, coins);
    this.save();
    return { coins, xp, player: p };
  }

  ensureDailyBounties(p) {
    const today = new Date().toISOString().slice(0, 10);
    if (!p.dailyBounties || p.dailyBounties.date !== today) {
      p.dailyBounties = {
        date: today,
        quests: [
          {
            id: 'bounty_race_' + today,
            type: 'race',
            title: 'Street Racing Contender',
            description: 'Complete 1 Street Race in the Entertainment District.',
            category: 'RACING',
            categoryColor: '#00d2ff',
            progress: 0,
            target: 1,
            xp: 250,
            coins: 150,
            claimed: false,
          },
          {
            id: 'bounty_football_' + today,
            type: 'football_goal',
            title: 'Street Football Striker',
            description: 'Score 2 Goals into the caged court nets.',
            category: 'FOOTBALL',
            categoryColor: '#52b788',
            progress: 0,
            target: 2,
            xp: 200,
            coins: 120,
            claimed: false,
          },
          {
            id: 'bounty_courier_' + today,
            type: 'delivery',
            title: 'Delulu City Dispatcher',
            description: 'Fulfill 2 courier delivery contracts.',
            category: 'DELIVERY',
            categoryColor: '#ffb703',
            progress: 0,
            target: 2,
            xp: 260,
            coins: 160,
            claimed: false,
          },
        ],
      };
      this.save();
    }
    return p.dailyBounties;
  }

  getDailyBounties(playerId) {
    const p = this.getOrCreatePlayer(playerId);
    const bounties = this.ensureDailyBounties(p);
    return {
      date: bounties.date,
      quests: bounties.quests,
    };
  }

  incrementDailyBounty(playerId, type, amount = 1) {
    const p = this.getOrCreatePlayer(playerId);
    const bounties = this.ensureDailyBounties(p);
    let newlyCompleted = [];

    bounties.quests.forEach((q) => {
      if (q.type === type && !q.claimed && q.progress < q.target) {
        q.progress = Math.min(q.target, q.progress + amount);
        if (q.progress >= q.target) {
          newlyCompleted.push(q);
        }
      }
    });

    if (bounties.quests.some((q) => q.type === type)) {
      this.save();
    }

    return newlyCompleted;
  }

  claimDailyBounty(playerId, questId) {
    const p = this.getOrCreatePlayer(playerId);
    const bounties = this.ensureDailyBounties(p);
    const quest = bounties.quests.find((q) => q.id === questId);

    if (!quest) {
      return { success: false, message: 'Bounty not found' };
    }
    if (quest.claimed) {
      return { success: false, message: 'Bounty already claimed' };
    }
    if (quest.progress < quest.target) {
      return { success: false, message: 'Bounty requirements not met' };
    }

    quest.claimed = true;
    this.addXpAndCoins(playerId, quest.xp, quest.coins);
    this.save();

    return {
      success: true,
      xp: quest.xp,
      coins: quest.coins,
      quest,
      quests: bounties.quests,
      player: p,
    };
  }

  recordDeliveryResult(playerId, difficulty = 'easy', missionId = null) {
    const p = this.getOrCreatePlayer(playerId);
    let xp = REWARDS.DELIVERY_EASY_XP || 100;
    let coins = REWARDS.DELIVERY_EASY_COINS || 60;

    if (difficulty === 'medium') {
      xp = REWARDS.DELIVERY_MEDIUM_XP || 220;
      coins = REWARDS.DELIVERY_MEDIUM_COINS || 130;
    } else if (difficulty === 'hard') {
      xp = REWARDS.DELIVERY_HARD_XP || 380;
      coins = REWARDS.DELIVERY_HARD_COINS || 240;
    }

    if (!p.stats) p.stats = {};
    p.stats.deliveriesCompleted = (p.stats.deliveriesCompleted || 0) + 1;

    this.addXpAndCoins(playerId, xp, coins);
    const completedBounties = this.incrementDailyBounty(playerId, 'delivery', 1);

    this.save();
    return { xp, coins, player: p, completedBounties };
  }
}
