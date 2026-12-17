FROM node:24-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

# Image autonome : ffmpeg encode le son, yt-dlp recupere les pistes.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg ca-certificates curl \
 && curl -fsSL -o /usr/local/bin/yt-dlp "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux" \
 && chmod 755 /usr/local/bin/yt-dlp \
 && apt-get purge -y --auto-remove curl \
 && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY src ./src

# Base et file d'attente musique : volume persistant /app/data.
RUN mkdir -p /app/data && chown node:node /app/data
USER node

CMD ["node", "src/index.js"]
