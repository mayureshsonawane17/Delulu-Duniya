// Game-wide constants shared between client and server

export const NETWORK_MESSAGES = {
  // Player state
  PLAYER_INPUT: 'player_input',
  PLAYER_MOVE: 'player_move',
  PLAYER_STATE_SYNC: 'player_state_sync',
  PLAYER_CUSTOMIZATION: 'player_customization',

  // Vehicle state
  VEHICLE_ENTER: 'vehicle_enter',
  VEHICLE_EXIT: 'vehicle_exit',
  VEHICLE_DRIVE: 'vehicle_drive',
  VEHICLE_SYNC: 'vehicle_sync',

  // Chat
  CHAT_MESSAGE: 'chat_message',

  // Minigame
  MINIGAME_JOIN: 'minigame_join',
  MINIGAME_LEAVE: 'minigame_leave',
  MINIGAME_READY: 'minigame_ready',
  MINIGAME_STATE: 'minigame_state',
  MINIGAME_ACTION: 'minigame_action',
  MINIGAME_RESULT: 'minigame_result',

  // Progression
  GET_PROFILE: 'get_profile',
  PROFILE_UPDATE: 'profile_update',
  CLAIM_DAILY: 'claim_daily',
  PURCHASE_ITEM: 'purchase_item',

  // Missions & Daily Bounties
  DELIVERY_ACCEPT: 'delivery_accept',
  DELIVERY_PICKUP: 'delivery_pickup',
  DELIVERY_COMPLETE: 'delivery_complete',
  DELIVERY_ABANDON: 'delivery_abandon',
  DAILY_BOUNTIES_GET: 'daily_bounties_get',
  DAILY_BOUNTY_CLAIM: 'daily_bounty_claim',
};

export const REWARDS = {
  EXPLORE_DISTRICT_XP: 100,
  EXPLORE_DISTRICT_COINS: 50,
  RACE_WIN_XP: 350,
  RACE_WIN_COINS: 200,
  PARKOUR_COMPLETE_XP: 250,
  PARKOUR_COMPLETE_COINS: 150,
  FOOTBALL_GOAL_XP: 150,
  FOOTBALL_GOAL_COINS: 100,
  BOXING_WIN_XP: 300,
  BOXING_WIN_COINS: 180,
  BOWLING_STRIKE_XP: 200,
  BOWLING_STRIKE_COINS: 140,
  DRONE_RACE_WIN_XP: 400,
  DRONE_RACE_WIN_COINS: 250,
  DAILY_REWARD_COINS: 250,
  DAILY_REWARD_XP: 500,

  // Delivery Missions
  DELIVERY_EASY_XP: 100,
  DELIVERY_EASY_COINS: 60,
  DELIVERY_MEDIUM_XP: 220,
  DELIVERY_MEDIUM_COINS: 130,
  DELIVERY_HARD_XP: 380,
  DELIVERY_HARD_COINS: 240,
};

export const LEVEL_CURVE = (level) => Math.floor(250 * Math.pow(level, 1.45));

export const COSMETIC_SHOP = [
  { id: 'hoodie_neon_pink', type: 'outfit', name: 'Cyber Neon Hoodie', cost: 150, hoodieColor: '#ff007f', accentColor: '#00ffff' },
  { id: 'hoodie_golden_flame', type: 'outfit', name: 'Golden Flame Hoodie', cost: 300, hoodieColor: '#ffaa00', accentColor: '#ff3300' },
  { id: 'hoodie_emerald_stealth', type: 'outfit', name: 'Emerald Stealth Hoodie', cost: 200, hoodieColor: '#1b4332', accentColor: '#52b788' },
  { id: 'pants_urban_camo', type: 'pants', name: 'Urban Shadow Cargo', cost: 120, pantsColor: '#1a1d20' },
  { id: 'pants_arctic_white', type: 'pants', name: 'Arctic White Cargo', cost: 180, pantsColor: '#e9ecef' },
  { id: 'sneaker_crimson_boost', type: 'sneaker', name: 'Crimson Boost Kicks', cost: 220, sneakerColor: '#c1121f' },
  { id: 'sneaker_electric_blue', type: 'sneaker', name: 'Electric Blue High-Tops', cost: 200, sneakerColor: '#00b4d8' },
  { id: 'paint_matte_black', type: 'car_paint', name: 'Midnight Matte Paint', cost: 400, color: '#141414' },
  { id: 'paint_hyper_yellow', type: 'car_paint', name: 'Hyper Yellow Paint', cost: 350, color: '#ffb703' },
  { id: 'paint_electric_teal', type: 'car_paint', name: 'Electric Teal Paint', cost: 350, color: '#00f5d4' },
  { id: 'paint_cherry_red', type: 'car_paint', name: 'Cherry Red Gloss', cost: 300, color: '#d90429' },
];
