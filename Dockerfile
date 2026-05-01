# Multi-stage Dockerfile for Production DID System
FROM node:18-alpine AS base

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Set working directory
WORKDIR /app

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S diduser -u 1001

# Install system dependencies for production
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    git \
    curl \
    && rm -rf /var/cache/apk/*

# Backend Build Stage
FROM base AS backend-builder

# Copy package files
COPY backend/package*.json ./

# Install all dependencies (including dev dependencies for building)
RUN npm ci --only=production=false

# Copy backend source code
COPY backend/ ./

# Build backend (if there's a build step)
RUN npm run build 2>/dev/null || echo "No build script found"

# Production Stage
FROM base AS production

# Copy package files
COPY backend/package*.json ./

# Install only production dependencies
RUN npm ci --only=production && npm cache clean --force

# Copy built application from builder stage
COPY --from=backend-builder /app/dist ./dist
COPY --from=backend-builder /app/src ./src
COPY --from=backend-builder /app/*.js ./
COPY --from=backend-builder /app/*.json ./
COPY --from=backend-builder /app/config ./config
COPY --from=backend-builder /app/controllers ./controllers
COPY --from=backend-builder /app/middleware ./middleware
COPY --from=backend-builder /app/models ./models
COPY --from=backend-builder /app/routes ./routes
COPY --from=backend-builder /app/services ./services
COPY --from=backend-builder /app/utils ./utils

# Create necessary directories
RUN mkdir -p logs uploads cache && \
    chown -R diduser:nodejs /app

# Switch to non-root user
USER diduser

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3000/health || exit 1

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]

# Start the application
CMD ["node", "index.js"]