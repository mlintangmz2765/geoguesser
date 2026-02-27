# Base Image
FROM node:20-alpine AS builder
WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install

# Copy source and build
COPY . .
RUN npm run build

# Production Image
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# Copy necessary files
COPY --from=builder /app/next.config.ts ./
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/socket ./socket
COPY --from=builder /app/src/lib/db.ts ./src/lib/db.ts

# Expose ports (Next.js & Socket.IO)
EXPOSE 3000
EXPOSE 3001

# Start command
# We use a simple script to start both Next.js and Socket.IO
CMD ["sh", "-c", "npm run socket & npm start"]
