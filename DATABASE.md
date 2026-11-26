# DELULU DUNIYA — Database & Persistence Architecture

## 1. Zero-Configuration Local Development (Default)

By default, **DELULU DUNIYA** requires **zero database installation**. 
When you run `npm run dev`, the server uses `DevJsonStorage` which automatically manages a structured JSON database at:
```text
server/data/delulu_db.json
```

### What persists in DEV mode:
- Player accounts and profiles
- Level and current XP
- Coins balance
- Unlocked wardrobe and vehicle cosmetics (Hoodie colors, Cargo pants, Sneakers, Car paint)
- Match records and personal best times
- Leaderboard entries for Street Racing and Parkour
- Daily login bonus timestamps

Data persists across server restarts and page refreshes. To reset progress to factory state, simply delete `server/data/delulu_db.json`.

---

## 2. Production PostgreSQL Setup

When deploying to a dedicated server or cloud host, set the `DATABASE_URL` environment variable:

```bash
export DATABASE_URL="postgres://username:password@localhost:5432/delulu_duniya"
```

### Schema & Tables

The production schema is located at [`server/src/storage/schema.sql`](file:///Users/mayureshsonawane/Desktop/Delulu%20Duniya/server/src/storage/schema.sql).

Execute the migration against your database:
```bash
psql $DATABASE_URL -f server/src/storage/schema.sql
```

### Database Tables:
1. **`players`**: `id` (VARCHAR PK), `username`, `created_at`, `last_login`.
2. **`player_profiles`**: `player_id` (FK), `level`, `xp`, `coins`, `last_daily_claim`, `updated_at`.
3. **`player_customizations`**: `player_id` (FK), `hoodie_color`, `accent_color`, `pants_color`, `sneaker_color`, `hair_color`, `skin_color`, `car_color`.
4. **`player_inventory`**: `id` (SERIAL PK), `player_id` (FK), `item_id`, `acquired_at`.
5. **`player_statistics`**: `player_id` (FK), `races_played`, `races_won`, `parkour_completions`, `best_parkour_time`, `goals_scored`, `boxing_wins`, `districts_explored`.
6. **`match_records`**: `id` (SERIAL PK), `game_type`, `player_id`, `score_or_time`, `result_position`, `xp_awarded`, `coins_awarded`, `created_at`.
