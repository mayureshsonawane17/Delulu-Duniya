-- DELULU DUNIYA - PostgreSQL Production Schema
-- Migration 001_initial_schema.sql

CREATE TABLE IF NOT EXISTS players (
    id VARCHAR(64) PRIMARY KEY,
    username VARCHAR(32) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS player_profiles (
    player_id VARCHAR(64) PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
    level INTEGER DEFAULT 1,
    xp INTEGER DEFAULT 0,
    coins INTEGER DEFAULT 500,
    last_daily_claim TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS player_customizations (
    player_id VARCHAR(64) PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
    hoodie_color VARCHAR(16) DEFAULT '#1a1c24',
    accent_color VARCHAR(16) DEFAULT '#0df0d6',
    pants_color VARCHAR(16) DEFAULT '#2b3038',
    sneaker_color VARCHAR(16) DEFAULT '#f1f1f1',
    hair_color VARCHAR(16) DEFAULT '#111111',
    skin_color VARCHAR(16) DEFAULT '#c99a79',
    car_color VARCHAR(16) DEFAULT '#d90429'
);

CREATE TABLE IF NOT EXISTS player_inventory (
    id SERIAL PRIMARY KEY,
    player_id VARCHAR(64) REFERENCES players(id) ON DELETE CASCADE,
    item_id VARCHAR(64) NOT NULL,
    acquired_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (player_id, item_id)
);

CREATE TABLE IF NOT EXISTS player_statistics (
    player_id VARCHAR(64) PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
    races_played INTEGER DEFAULT 0,
    races_won INTEGER DEFAULT 0,
    parkour_completions INTEGER DEFAULT 0,
    best_parkour_time REAL DEFAULT 0,
    goals_scored INTEGER DEFAULT 0,
    boxing_wins INTEGER DEFAULT 0,
    deliveries_completed INTEGER DEFAULT 0,
    daily_bounties JSONB DEFAULT '{}',
    districts_explored TEXT[] DEFAULT ARRAY['downtown']
);

CREATE TABLE IF NOT EXISTS match_records (
    id SERIAL PRIMARY KEY,
    game_type VARCHAR(32) NOT NULL, -- 'racing', 'parkour', 'football', 'boxing'
    player_id VARCHAR(64) REFERENCES players(id) ON DELETE SET NULL,
    score_or_time REAL NOT NULL,
    result_position INTEGER,
    xp_awarded INTEGER DEFAULT 0,
    coins_awarded INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_match_records_game_type ON match_records(game_type);
CREATE INDEX IF NOT EXISTS idx_match_records_score ON match_records(score_or_time);
