import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LEVEL_CURVE, REWARDS, COSMETIC_SHOP } from '../../../shared/src/constants.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class PostgresStorage {
  constructor(databaseUrl) {
    this.connectionString = databaseUrl || process.env.DATABASE_URL;
    this.pool = new Pool({
      connectionString: this.connectionString,
      ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
    });

    // In-memory cache for ultra-fast synchronous snapshot cycles and room queries
    this.cachedPlayers = new Map();
    this.data = {
      leaderboards: {
        racing: [],
        parkour: [],
      },
    };
  }

  async init() {
    // 1. Test connection
    const client = await this.pool.connect();
    try {
      console.log('[PostgreSQL] Connected successfully to database.');

      // 2. Read schema.sql and apply initial migration if tables do not exist
      const schemaPath = path.join(__dirname, 'schema.sql');
      if (fs.existsSync(schemaPath)) {
        const sql = fs.readFileSync(schemaPath, 'utf-8');
        await client.query(sql);
        console.log('[PostgreSQL] Schema verified & initial tables ensured.');
      }

      // 3. Populate leaderboards from DB
      await this.refreshLeaderboards(client);
    } finally {
      client.release();
    }
  }

  async refreshLeaderboards(client = null) {
    const c = client || (await this.pool.connect());
    try {
      const raceRes = await c.query(`
        SELECT p.username, m.score_or_time as "timeMs", m.created_at as "date"
        FROM match_records m
        JOIN players p ON m.player_id = p.id
        WHERE m.game_type = 'racing'
        ORDER BY m.score_or_time ASC
        LIMIT 20
      `);
      this.data.leaderboards.racing = raceRes.rows;

      const parkourRes = await c.query(`
        SELECT p.username, m.score_or_time as "timeSeconds", m.created_at as "date"
        FROM match_records m
        JOIN players p ON m.player_id = p.id
        WHERE m.game_type = 'parkour'
        ORDER BY m.score_or_time ASC
        LIMIT 20
      `);
      this.data.leaderboards.parkour = parkourRes.rows;
    } catch (e) {
      console.warn('[PostgreSQL] Failed to refresh leaderboards from DB:', e.message);
    } finally {
      if (!client) c.release();
    }
  }

  getOrCreatePlayer(playerId, username = 'DeluluPlayer') {
    if (this.cachedPlayers.has(playerId)) {
      return this.cachedPlayers.get(playerId);
    }

    const defaultPlayer = {
      id: playerId,
      username: username,
      level: 1,
      xp: 0,
      coins: 500,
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
        boxingWins: 0,
        districtsExplored: ['downtown'],
      },
      lastDailyClaim: 0,
      createdAt: Date.now(),
    };

    this.cachedPlayers.set(playerId, defaultPlayer);

    // Asynchronously insert/upsert into PostgreSQL
    this.asyncSavePlayer(defaultPlayer);

    return defaultPlayer;
  }

  async asyncSavePlayer(p) {
    try {
      await this.pool.query(
        `INSERT INTO players (id, username, last_login)
         VALUES ($1, $2, NOW())
         ON CONFLICT (id) DO UPDATE SET username = EXCLUDED.username, last_login = NOW()`,
        [p.id, p.username]
      );

      await this.pool.query(
        `INSERT INTO player_profiles (player_id, level, xp, coins, last_daily_claim, updated_at)
         VALUES ($1, $2, $3, $4, to_timestamp($5 / 1000.0), NOW())
         ON CONFLICT (player_id) DO UPDATE SET
           level = EXCLUDED.level,
           xp = EXCLUDED.xp,
           coins = EXCLUDED.coins,
           last_daily_claim = EXCLUDED.last_daily_claim,
           updated_at = NOW()`,
        [p.id, p.level, p.xp, p.coins, p.lastDailyClaim || 0]
      );

      await this.pool.query(
        `INSERT INTO player_customizations (player_id, hoodie_color, accent_color, pants_color, sneaker_color, hair_color, skin_color, car_color)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (player_id) DO UPDATE SET
           hoodie_color = EXCLUDED.hoodie_color,
           accent_color = EXCLUDED.accent_color,
           pants_color = EXCLUDED.pants_color,
           sneaker_color = EXCLUDED.sneaker_color,
           hair_color = EXCLUDED.hair_color,
           skin_color = EXCLUDED.skin_color,
           car_color = EXCLUDED.car_color`,
        [
          p.id,
          p.customization.hoodieColor,
          p.customization.accentColor,
          p.customization.pantsColor,
          p.customization.sneakerColor,
          p.customization.hairColor,
          p.customization.skinColor,
          p.customization.carColor,
        ]
      );
    } catch (err) {
      console.warn('[PostgreSQL] Background save error:', err.message);
    }
  }

  addXpAndCoins(playerId, xpGain, coinsGain) {
    const p = this.getOrCreatePlayer(playerId);
    p.xp += xpGain;
    p.coins += coinsGain;

    while (p.xp >= LEVEL_CURVE(p.level)) {
      p.xp -= LEVEL_CURVE(p.level);
      p.level += 1;
      p.coins += p.level * 100;
    }

    this.asyncSavePlayer(p);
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

    if (item.hoodieColor) p.customization.hoodieColor = item.hoodieColor;
    if (item.accentColor) p.customization.accentColor = item.accentColor;
    if (item.pantsColor) p.customization.pantsColor = item.pantsColor;
    if (item.sneakerColor) p.customization.sneakerColor = item.sneakerColor;
    if (item.color) p.customization.carColor = item.color;

    this.asyncSavePlayer(p);

    // Save inventory item to DB
    this.pool.query(
      `INSERT INTO player_inventory (player_id, item_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [p.id, itemId]
    ).catch(() => {});

    return { success: true, message: `Purchased and equipped ${item.name}!`, player: p };
  }

  recordRaceResult(playerId, trackName, finishTimeMs, position) {
    const p = this.getOrCreatePlayer(playerId);
    p.stats.racesPlayed += 1;
    if (position === 1) p.stats.racesWon += 1;

    const coins = position === 1 ? REWARDS.RACE_WIN_COINS : Math.floor(REWARDS.RACE_WIN_COINS * 0.5);
    const xp = position === 1 ? REWARDS.RACE_WIN_XP : Math.floor(REWARDS.RACE_WIN_XP * 0.5);
    this.addXpAndCoins(playerId, xp, coins);

    this.pool.query(
      `INSERT INTO match_records (game_type, player_id, score_or_time, result_position, xp_awarded, coins_awarded)
       VALUES ('racing', $1, $2, $3, $4, $5)`,
      [p.id, finishTimeMs, position, xp, coins]
    ).catch(() => {});

    return { coins, xp, player: p };
  }

  recordParkourResult(playerId, timeSeconds) {
    const p = this.getOrCreatePlayer(playerId);
    p.stats.parkourCompletions += 1;
    if (!p.stats.bestParkourTime || timeSeconds < p.stats.bestParkourTime) {
      p.stats.bestParkourTime = timeSeconds;
    }

    this.addXpAndCoins(playerId, REWARDS.PARKOUR_COMPLETE_XP, REWARDS.PARKOUR_COMPLETE_COINS);

    this.pool.query(
      `INSERT INTO match_records (game_type, player_id, score_or_time, result_position, xp_awarded, coins_awarded)
       VALUES ('parkour', $1, $2, 1, $3, $4)`,
      [p.id, timeSeconds, REWARDS.PARKOUR_COMPLETE_XP, REWARDS.PARKOUR_COMPLETE_COINS]
    ).catch(() => {});

    return { coins: REWARDS.PARKOUR_COMPLETE_COINS, xp: REWARDS.PARKOUR_COMPLETE_XP, player: p };
  }

  recordBoxingResult(playerId, victory = true) {
    const p = this.getOrCreatePlayer(playerId);
    if (!p.stats.boxingWins) p.stats.boxingWins = 0;
    if (victory) p.stats.boxingWins += 1;

    const coins = victory ? REWARDS.BOXING_WIN_COINS : Math.floor(REWARDS.BOXING_WIN_COINS * 0.2);
    const xp = victory ? REWARDS.BOXING_WIN_XP : Math.floor(REWARDS.BOXING_WIN_XP * 0.2);
    this.addXpAndCoins(playerId, xp, coins);

    this.pool.query(
      `INSERT INTO match_records (game_type, player_id, score_or_time, result_position, xp_awarded, coins_awarded)
       VALUES ('boxing', $1, $2, $3, $4, $5)`,
      [p.id, victory ? 1 : 0, victory ? 1 : 2, xp, coins]
    ).catch(() => {});

    return { coins, xp, player: p };
  }

  recordArcadeResult(playerId, score = 0) {
    const p = this.getOrCreatePlayer(playerId);
    const coins = Math.min(200, 80 + Math.floor(score * 0.2));
    const xp = Math.min(300, 100 + Math.floor(score * 0.3));
    this.addXpAndCoins(playerId, xp, coins);
    return { coins, xp, player: p };
  }

  recordBowlingResult(playerId, pinsKnocked = 0, isStrike = false) {
    const p = this.getOrCreatePlayer(playerId);
    const coins = isStrike ? (REWARDS.BOWLING_STRIKE_COINS || 140) : Math.floor(pinsKnocked * 8);
    const xp = isStrike ? (REWARDS.BOWLING_STRIKE_XP || 200) : Math.floor(pinsKnocked * 12);
    this.addXpAndCoins(playerId, xp, coins);
    return { coins, xp, player: p };
  }

  recordDroneResult(playerId, timeSeconds = 0) {
    const p = this.getOrCreatePlayer(playerId);
    const coins = REWARDS.DRONE_RACE_WIN_COINS || 250;
    const xp = REWARDS.DRONE_RACE_WIN_XP || 400;
    this.addXpAndCoins(playerId, xp, coins);

    this.pool.query(
      `INSERT INTO match_records (game_type, player_id, score_or_time, result_position, xp_awarded, coins_awarded)
       VALUES ('drone', $1, $2, 1, $3, $4)`,
      [p.id, timeSeconds, xp, coins]
    ).catch(() => {});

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
      this.savePlayer(p);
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
      this.savePlayer(p);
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
    this.savePlayer(p);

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

    this.pool.query(
      `INSERT INTO match_records (game_type, player_id, score_or_time, result_position, xp_awarded, coins_awarded)
       VALUES ('delivery', $1, $2, 1, $3, $4)`,
      [p.id, 0, xp, coins]
    ).catch(() => {});

    return { xp, coins, player: p, completedBounties };
  }

  savePlayer(p) {
    if (!p) return;
    this.pool.query(
      `UPDATE players
       SET level = $1, xp = $2, coins = $3, inventory = $4, customization = $5, stats = $6, updated_at = NOW()
       WHERE id = $7`,
      [
        p.level,
        p.xp,
        p.coins,
        JSON.stringify(p.inventory),
        JSON.stringify(p.customization),
        JSON.stringify({ ...p.stats, dailyBounties: p.dailyBounties }),
        p.id,
      ]
    ).catch((err) => {
      console.warn('[PostgreSQL] Failed to save player bounty state:', err.message);
    });
  }

  save() {
    // Write-through occurs on database queries
  }

  async close() {
    await this.pool.end();
  }
}
