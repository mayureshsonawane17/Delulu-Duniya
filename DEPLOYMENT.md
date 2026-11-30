# DELULU DUNIYA — PRODUCTION DEPLOYMENT & HOSTING GUIDE

This guide provides end-to-end instructions for deploying **DELULU DUNIYA — NO CAP: 100% COOKED** to production cloud platforms.

---

## 1. Production Architecture Overview

```
                      [ Internet / Players ]
                                │
                                ▼
                       [ HTTPS / WSS : 443 ]
                                │
                    [ Cloud Proxy / Load Balancer ]
                                │
                                ▼
                    [ DELULU Node.js Container ]
                    ├── Express Static Hosting (dist/)
                    ├── WebSocket Server (15Hz World Room)
                    ├── REST API (/health, /api/leaderboard)
                    └── WebAudio Procedural Synthesizers
                                │
                                ▼
                   [ PostgreSQL Database : 5432 ]
                   ├── players & player_profiles
                   ├── player_customizations & inventory
                   ├── player_statistics & daily_bounties
                   └── match_records
```

- **Unified Single-Port Delivery**: Node.js serves both the pre-built Vite client (`delulu-duniya-phase1/dist/`) and the real-time WebSocket game server on the same port (`PORT=2567` by default).
- **Graceful Fallback**: If PostgreSQL (`DATABASE_URL`) is not reachable, the server automatically falls back to local JSON persistence (`server/data/delulu_db.json`).
- **Health Check**: An endpoint at `GET /health` returns live JSON metrics (uptime, connected players, memory usage in MB, active rooms, and storage mode) for zero-downtime rolling updates.

---

## 2. Recommended Hosting Providers & Setup

### Option A: Render (Recommended for Simplicity & Free/Low-Tier Testing)
Render natively supports Web Services with WebSocket support and managed PostgreSQL.

1. **Deploy with Blueprint (`render.yaml`)**:
   - Push repository to GitHub.
   - Go to [dashboard.render.com](https://dashboard.render.com) $\rightarrow$ **New** $\rightarrow$ **Blueprint**.
   - Connect repository; Render will read `render.yaml` and provision:
     - `delulu-game-server` (Web Service, Node.js / Docker)
     - `delulu-postgres` (Managed PostgreSQL database)
2. **Environment Variables**:
   - `NODE_ENV`: `production`
   - `PORT`: `2567` (or default assigned by Render)
   - `DATABASE_URL`: Automatically linked from Render Postgres service.
3. **Health Check Path**: `/health`

---

### Option B: Railway (Fastest Setup & High Real-Time Performance)
Railway provides instant container builds and native WebSocket connection handling.

1. **Deploy via Railway CLI or Dashboard**:
   ```bash
   railway login
   railway init
   railway up
   ```
2. **Add PostgreSQL Plugin**:
   - In your Railway project, click **New** $\rightarrow$ **Database** $\rightarrow$ **Add PostgreSQL**.
   - Railway will auto-inject the `DATABASE_URL` into your service.
3. **Configuration**:
   - Railway reads `railway.json` and builds via the multi-stage `Dockerfile`.
   - Start command: `node server/src/index.js`
   - Healthcheck Path: `/health`

---

### Option C: Fly.io (Low-Latency Edge Deployment)
Fly.io runs applications close to players in global edge regions.

1. **Launch**:
   ```bash
   fly launch
   ```
2. **Provision Postgres**:
   ```bash
   fly postgres create --name delulu-db
   fly postgres attach delulu-db
   ```
3. **Deploy**:
   ```bash
   fly deploy
   ```

---

### Option D: Ubuntu VPS with Docker Compose (Full Control)

1. **Clone Repository & Enter Directory**:
   ```bash
   git clone https://github.com/your-repo/delulu-duniya.git
   cd delulu-duniya
   ```

2. **Configure Environment**:
   ```bash
   cp .env.production .env
   # Edit .env with your secure passwords if needed
   ```

3. **Launch Containers**:
   ```bash
   docker compose up -d --build
   ```

4. **Verify Health**:
   ```bash
   curl http://localhost:2567/health
   ```

5. **Nginx Reverse Proxy & SSL (Certbot)**:
   ```nginx
   server {
       server_name delulu.yourdomain.com;

       location / {
           proxy_pass http://localhost:2567;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection "upgrade";
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_read_timeout 86400s;
       }
   }
   ```
   ```bash
   sudo certbot --nginx -d delulu.yourdomain.com
   ```

---

## 3. Environment Variables Reference

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Enables production optimizations and disables debug traces. |
| `PORT` | `2567` | Port for HTTP/WebSocket traffic. |
| `HOST` | `0.0.0.0` | Network binding interface. |
| `DATABASE_URL` | `postgres://...` | PostgreSQL connection string. Falls back to JSON if unset. |
| `DATABASE_SSL` | `false` | Set to `true` on providers requiring SSL (e.g., Supabase, Neon, Render). |
| `CORS_ORIGIN` | `*` | Allowed CORS origins for external API clients. |

---

## 4. Database Migration & Persistence

- The PostgreSQL schema is defined in [`server/src/storage/schema.sql`](file:///Users/mayureshsonawane/Desktop/Delulu%20Duniya/server/src/storage/schema.sql).
- `PostgresStorage.js` automatically executes `schema.sql` on startup if tables do not exist.
- **Backup Command**:
  ```bash
  pg_dump -U delulu_user -d delulu_duniya -F c -b -v -f delulu_backup.dump
  ```
- **Restore Command**:
  ```bash
  pg_restore -U delulu_user -d delulu_duniya -v delulu_backup.dump
  ```

---

## 5. Capacity & Load Testing

The server includes an automated load simulation script:
```bash
node scripts/test-stress-load.js
```
- Spawns **20 concurrent WebSocket simulated clients**.
- Transmits **500 packets in ~1.67 seconds (299 packets/sec)**.
- Validates 15Hz world state snapshot replication and connection resilience.
