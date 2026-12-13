#!/usr/bin/env bash
# VORTEX AGENT - installation pour un hébergeur Linux.
# Installe Node.js si besoin, les dépendances, crée vortex-agent/.env,
# puis démarre le bot. Lance : bash deploy.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP="$ROOT/vortex-agent"
RUNTIME="$ROOT/.runtime"
ENV_FILE="$APP/.env"
START=1
NODE_VERSION="22.14.0"

for arg in "$@"; do
  case "$arg" in
    --no-start) START=0 ;;
    -h|--help)
      printf 'Usage : bash deploy.sh [--no-start]\n'
      printf '  --no-start  installe et prépare .env sans démarrer le bot\n'
      exit 0
      ;;
    *) printf '[VORTEX] Option inconnue : %s\n' "$arg" >&2; exit 1 ;;
  esac
done

say() { printf '\n\033[35m[VORTEX]\033[0m %s\n' "$*"; }
fail() { printf '\n\033[31m[VORTEX]\033[0m %s\n' "$*" >&2; exit 1; }

[ -f "$APP/src/index.js" ] || fail "Dossier vortex-agent introuvable. Lance le script depuis la racine du dépôt."

# 1. Node.js 20 ou plus récent.
NODE_BIN=""
if command -v node >/dev/null 2>&1; then
  CURRENT="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  if [ "${CURRENT:-0}" -ge 20 ]; then
    NODE_BIN="$(command -v node)"
  fi
fi

if [ -z "$NODE_BIN" ]; then
  case "$(uname -m)" in
    x86_64|amd64) ARCH="x64" ;;
    aarch64|arm64) ARCH="arm64" ;;
    *) fail "Processeur non pris en charge. Installe Node.js 20 ou plus, puis relance." ;;
  esac

  NODE_DIR="$RUNTIME/node-v$NODE_VERSION-linux-$ARCH"
  if [ ! -x "$NODE_DIR/bin/node" ]; then
    say "Node.js absent : installation locale de la version $NODE_VERSION."
    mkdir -p "$RUNTIME"
    curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-$ARCH.tar.gz" \
      -o "$RUNTIME/node.tar.gz"
    tar -xzf "$RUNTIME/node.tar.gz" -C "$RUNTIME"
    rm -f "$RUNTIME/node.tar.gz"
  fi

  NODE_BIN="$NODE_DIR/bin/node"
  export PATH="$NODE_DIR/bin:$PATH"
fi

say "Node.js : $("$NODE_BIN" -v)"

# 2. Dépendances.
cd "$APP"
if [ -f package-lock.json ]; then
  say "Installation des dépendances (npm ci)."
  npm ci --omit=dev || npm install --omit=dev
else
  say "Installation des dépendances (npm install)."
  npm install --omit=dev
fi
cd "$ROOT"

mkdir -p "$APP/data"

# 3. Fichier .env avec le token.
if [ ! -f "$ENV_FILE" ]; then
  if [ -f "$APP/.env.example" ]; then
    cp "$APP/.env.example" "$ENV_FILE"
  else
    printf 'DISCORD_TOKEN=\nPREFIX=+\n' > "$ENV_FILE"
  fi
  say "Fichier créé : vortex-agent/.env"
fi

grep -q '^DISCORD_TOKEN=' "$ENV_FILE" || printf '\nDISCORD_TOKEN=\n' >> "$ENV_FILE"
grep -q '^PREFIX=' "$ENV_FILE" || printf 'PREFIX=+\n' >> "$ENV_FILE"

TOKEN_VALUE="$(grep -m1 '^DISCORD_TOKEN=' "$ENV_FILE" | cut -d= -f2- | tr -d '[:space:]')"
if [ -z "${DISCORD_TOKEN:-}" ]; then
  if [ -z "$TOKEN_VALUE" ] || [ "$TOKEN_VALUE" = "votre_token_ici" ] || [ "$TOKEN_VALUE" = "ton_token_ici" ]; then
    fail "Token manquant.

1. Va sur https://discord.com/developers/applications
2. Choisis ton application, puis Bot, puis Reset Token.
3. Ouvre vortex-agent/.env et colle le token après DISCORD_TOKEN=
4. Relance : bash deploy.sh

Le jeton peut aussi venir d'une variable d'environnement DISCORD_TOKEN de l'hébergeur."
  fi
fi

if [ "$START" = 0 ]; then
  say "Installation terminée. Démarre le bot avec : cd vortex-agent && npm start"
  exit 0
fi

say "Démarrage du bot."
cd "$APP"
exec "$NODE_BIN" src/index.js
