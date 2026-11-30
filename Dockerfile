# ==============================================================================
# DELULU DUNIYA — PRODUCTION MULTI-STAGE DOCKERFILE
# ==============================================================================

# Stage 1: Build the Vite 3D Client
FROM node:20-alpine AS client-builder
WORKDIR /app/client

# Install client dependencies
COPY delulu-duniya-phase1/package*.json ./
RUN npm ci

# Copy client source & assets
COPY delulu-duniya-phase1/ ./

# Build client production bundle (outputs to /app/client/dist)
RUN npm run build

# Stage 2: Production Server Runtime
FROM node:20-alpine AS runner
WORKDIR /app

# Install server dependencies
COPY server/package*.json ./server/
COPY package*.json ./
RUN cd server && npm ci --omit=dev

# Copy server code and shared libraries
COPY server ./server
COPY shared ./shared

# Copy built frontend client assets from builder stage
COPY --from=client-builder /app/client/dist ./delulu-duniya-phase1/dist

# Ensure persistent data directory exists
RUN mkdir -p /app/server/data

# Environment configuration
ENV NODE_ENV=production \
    PORT=2567 \
    HOST=0.0.0.0

EXPOSE 2567

# Healthcheck
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:2567/health || exit 1

# Start WebSocket and Web Application Server
CMD ["node", "server/src/index.js"]
