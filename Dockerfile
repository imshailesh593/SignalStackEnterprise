FROM node:22-bookworm-slim AS base

WORKDIR /app

# Install backend dependencies
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Install & build frontend
COPY web/package.json web/package-lock.json ./web/
RUN npm --prefix web ci
COPY web ./web
RUN npm run build:web

# Install Playwright Chromium for Stage B dual-pass render diffs (lightweight runtime)
RUN npx playwright install --with-deps chromium

# Copy backend source & SQL migrations
COPY src ./src
COPY sql ./sql

ENV NODE_ENV=production
ENV PORT=4040
EXPOSE 4040

CMD ["node", "src/server.js"]
