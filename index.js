#!/usr/bin/env node
'use strict';

// VORTEX AGENT - fichier unique pour un hébergeur.
// Envoie ce seul fichier (index.js) sur l'hébergeur, choisis Node.js 24,
// ajoute la variable DISCORD_TOKEN (ou TOKEN) ou un fichier .env à côté,
// puis démarre avec : node index.js
//
// Le script télécharge le bot depuis GitHub, installe les dépendances et
// yt-dlp (musique), prépare vortex-agent/.env, puis lance le bot. Si le bot
// s'arrête avec le code 75 (+restart), il le relance tout seul.

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const crypto = require('node:crypto');
const readline = require('node:readline');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = __dirname;
const APP = path.join(ROOT, 'vortex-agent');
const ENV_FILE = path.join(APP, '.env');
const ROOT_ENV = path.join(ROOT, '.env');
const RUNTIME = path.join(ROOT, '.runtime');
const BIN_DIR = path.join(RUNTIME, 'bin');
const NODE_VERSION = '24.24.0';
const MIN_NODE = [22, 12];
const REPO_TARBALL = 'https://codeload.github.com/nth-oficiell/selfbot.py/tar.gz/refs/heads/main';
const YTDLP_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download';
const TOKEN_KEYS = ['DISCORD_TOKEN', 'DISCORD_BOT_TOKEN', 'BOT_TOKEN', 'TOKEN'];
const PLACEHOLDERS = ['votre_token_ici', 'ton_token_ici', 'token_ici', 'your_token_here', 'token'];
const ARGS = process.argv.slice(2);
const START = !ARGS.includes('--no-start');

const COLOR = process.stdout.isTTY;
const PURPLE = COLOR ? '\u001b[35m' : '';
const RED = COLOR ? '\u001b[31m' : '';
const RESET = COLOR ? '\u001b[0m' : '';

function say(message) {
  process.stdout.write(`\n${PURPLE}[VORTEX]${RESET} ${message}\n`);
}

function fail(message) {
  process.stderr.write(`\n${RED}[VORTEX]${RESET} ${message}\n`);
  process.exit(1);
}

// Compare la version de Node.js au minimum demandé (22.12).
function nodeTooOld() {
  const [major, minor] = String(process.versions.node).split('.').map(Number);
  return major < MIN_NODE[0] || (major === MIN_NODE[0] && minor < MIN_NODE[1]);
}

function hasMusl() {
  try {
    if (fs.existsSync('/etc/alpine-release')) return true;
    const report = typeof process.report?.getReport === 'function' ? process.report.getReport() : null;
    return Boolean(report?.header && !report.header.glibcVersionRuntime);
  } catch {
    return false;
  }
}

// Télécharge un fichier en suivant les redirections.
function download(url, destination, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error('Trop de redirections'));

    https
      .get(url, (response) => {
        if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
          response.resume();
          return resolve(download(new URL(response.headers.location, url).href, destination, redirects + 1));
        }

        if (response.statusCode !== 200) {
          response.resume();
          return reject(new Error(`Téléchargement refusé (HTTP ${response.statusCode})`));
        }

        const file = fs.createWriteStream(destination);
        response.pipe(file);
        file.on('finish', () => file.close(() => resolve()));
        file.on('error', reject);
      })
      .on('error', reject);
  });
}

// Node.js 22.12 ou plus est obligatoire (voix Discord DAVE) : installation
// locale dans .runtime sinon, puis redémarrage du script avec ce Node.js.
async function ensureNode() {
  if (!nodeTooOld()) return;

  if (process.platform !== 'linux') {
    fail(`Node.js ${process.versions.node} est trop ancien. Installe Node.js 24, puis relance : node index.js`);
  }

  if (hasMusl()) {
    fail(`Node.js ${process.versions.node} est trop ancien et l'installation automatique ne marche pas sur Alpine. Choisis Node.js 24 dans l'hébergeur, puis relance.`);
  }

  const arch = { x64: 'x64', arm64: 'arm64' }[process.arch];
  if (!arch) fail('Processeur non pris en charge. Choisis Node.js 24 dans l\'hébergeur ou installe-le à la main.');

  const folder = path.join(RUNTIME, `node-v${NODE_VERSION}-linux-${arch}`);
  const binary = path.join(folder, 'bin', 'node');

  if (!fs.existsSync(binary)) {
    say(`Node.js trop ancien (${process.versions.node}). Installation de la version ${NODE_VERSION}.`);
    fs.mkdirSync(RUNTIME, { recursive: true });

    const archive = path.join(RUNTIME, 'node.tar.gz');
    try {
      await download(`https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${arch}.tar.gz`, archive);
    } catch (error) {
      fail(`Téléchargement de Node.js impossible : ${error.message}\nChoisis Node.js 24 dans le panneau de l'hébergeur, puis relance.`);
    }

    const tar = spawnSync('tar', ['-xzf', archive, '-C', RUNTIME], { stdio: 'inherit' });
    fs.rmSync(archive, { force: true });
    if (tar.error || tar.status !== 0) {
      fail('Extraction de Node.js impossible. Choisis Node.js 24 dans le panneau de l\'hébergeur, puis relance.');
    }
  }

  say('Redémarrage du script avec le Node.js local.');
  const child = spawnSync(binary, [__filename, ...ARGS], {
    stdio: 'inherit',
    env: { ...process.env, PATH: `${path.join(folder, 'bin')}${path.delimiter}${process.env.PATH ?? ''}` },
  });
  if (child.error) {
    fail(`Le Node.js local ne démarre pas (${child.error.message}). Choisis Node.js 24 dans le panneau de l'hébergeur.`);
  }
  process.exit(child.status ?? 1);
}

// Lit le fichier .env placé à côté de index.js (utile sur un hébergeur).
// Les variables déjà fournies par l'hébergeur gardent la priorité.
function loadRootEnv() {
  if (!fs.existsSync(ROOT_ENV)) return;
  const content = fs.readFileSync(ROOT_ENV, 'utf8');

  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;

    let key = line.slice(0, eq).trim();
    if (key.startsWith('export ')) key = key.slice(7).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

function gitPull() {
  const branch = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT }).stdout?.toString().trim();
  if (!branch) return false;
  const pull = spawnSync('git', ['pull', '--ff-only'], { cwd: ROOT, stdio: 'inherit' });
  return pull.status === 0;
}

// Récupère la dernière version du bot depuis GitHub. Un clone git est mis à
// jour par git pull ; sinon le script télécharge l'archive de la branche main
// et ne remplace que le code du bot (data, .env et node_modules sont gardés).
async function syncFromGitHub() {
  if (ARGS.includes('--no-update')) return;

  if (fs.existsSync(path.join(ROOT, '.git'))) {
    say('Mise à jour depuis GitHub (git pull).');
    if (!gitPull()) say('Mise à jour ignorée : le code local reste en place.');
    return;
  }

  say('Récupération du bot depuis GitHub (branche main).');
  fs.mkdirSync(RUNTIME, { recursive: true });

  const archive = path.join(RUNTIME, 'vortex-repo.tar.gz');
  const folder = path.join(RUNTIME, 'vortex-repo');
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });

  try {
    await download(REPO_TARBALL, archive);
  } catch (error) {
    fail(`Téléchargement GitHub impossible : ${error.message}`);
  }

  const tar = spawnSync('tar', ['-xzf', archive, '-C', folder, '--strip-components=1'], { stdio: 'inherit' });
  fs.rmSync(archive, { force: true });

  if (tar.error || tar.status !== 0) {
    fail('Extraction impossible. Installe git, puis lance : git clone https://github.com/nth-oficiell/selfbot.py');
  }

  const sourceApp = path.join(folder, 'vortex-agent');
  if (!fs.existsSync(path.join(sourceApp, 'src', 'index.js'))) {
    fs.rmSync(folder, { recursive: true, force: true });
    fail('Le dépôt GitHub ne contient pas vortex-agent. Vérifie la branche main du dépôt.');
  }

  fs.mkdirSync(APP, { recursive: true });
  fs.rmSync(path.join(APP, 'src'), { recursive: true, force: true });

  for (const entry of ['src', 'package.json', 'package-lock.json', '.env.example']) {
    const from = path.join(sourceApp, entry);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(APP, entry), { recursive: true, force: true });
  }

  fs.rmSync(folder, { recursive: true, force: true });
}

function run(command, args, label) {
  const result = spawnSync(command, args, {
    cwd: APP,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.error) {
    fail(`${label} impossible : ${result.error.message}\nVérifie que Node.js 24 avec npm est disponible sur l'hébergeur.`);
  }
  if (result.status !== 0) fail(`${label} a échoué (code ${result.status}).`);
}

// Installe les dépendances. Si le package-lock n'a pas changé et que
// node_modules est déjà là, l'installation est sautée (redémarrage rapide).
function installDependencies() {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const lock = path.join(APP, 'package-lock.json');
  const stamp = path.join(RUNTIME, 'deps.sha');
  const hasLock = fs.existsSync(lock);
  const hash = hasLock ? crypto.createHash('sha256').update(fs.readFileSync(lock)).digest('hex') : '';

  if (
    hash &&
    fs.existsSync(path.join(APP, 'node_modules', 'discord.js')) &&
    fs.existsSync(stamp) &&
    fs.readFileSync(stamp, 'utf8').trim() === hash
  ) {
    say('Dépendances déjà installées.');
    return;
  }

  say(hasLock ? 'Installation des dépendances (npm ci).' : 'Installation des dépendances (npm install).');
  run(
    npm,
    hasLock ? ['ci', '--omit=dev', '--no-audit', '--no-fund'] : ['install', '--omit=dev', '--no-audit', '--no-fund'],
    'Installation des dépendances',
  );

  if (hash) {
    fs.mkdirSync(RUNTIME, { recursive: true });
    fs.writeFileSync(stamp, hash);
  }
}

// yt-dlp sert à la musique (+play). Il est installé dans .runtime/bin s'il
// manque sur l'hébergeur. Son absence ne bloque pas le reste du bot.
function ytdlpWorks(bin) {
  if (!bin) return false;
  const result = spawnSync(bin, ['--version'], { timeout: 5000, stdio: 'ignore' });
  return result.status === 0;
}

async function ensureYtDlp() {
  const configured = process.env.YT_DLP_PATH;
  if (configured && ytdlpWorks(configured)) return configured;
  if (ytdlpWorks('yt-dlp')) return 'yt-dlp';

  const local = path.join(BIN_DIR, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
  if (ytdlpWorks(local)) return local;

  if (process.platform !== 'linux') return null;

  const assets = hasMusl()
    ? { x64: 'yt-dlp_musllinux', arm64: 'yt-dlp_musllinux_aarch64' }
    : { x64: 'yt-dlp_linux', arm64: 'yt-dlp_linux_aarch64' };
  const asset = assets[process.arch];
  if (!asset) return null;

  try {
    say('Installation de yt-dlp (musique).');
    fs.mkdirSync(BIN_DIR, { recursive: true });
    await download(`${YTDLP_URL}/${asset}`, local);
    fs.chmodSync(local, 0o755);
    if (!ytdlpWorks(local)) throw new Error('binaire refusé');
    return local;
  } catch (error) {
    say(`yt-dlp indisponible (${error.message}) : la musique ne marchera pas, le reste du bot oui.`);
    return null;
  }
}

function readValue(key) {
  if (!fs.existsSync(ENV_FILE)) return '';
  const line = fs
    .readFileSync(ENV_FILE, 'utf8')
    .split(/\r?\n/)
    .find((entry) => entry.startsWith(`${key}=`));
  return line ? line.slice(key.length + 1).trim() : '';
}

function writeValue(key, value) {
  const current = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : '';
  const lines = current.split(/\r?\n/);
  const index = lines.findIndex((line) => line.startsWith(`${key}=`));

  if (index >= 0) lines[index] = `${key}=${value}`;
  else lines.push(`${key}=${value}`);

  const output = `${lines.map((line) => line.replace(/\s+$/g, '')).join('\n').replace(/^\n+/, '').replace(/\n{2,}$/, '\n')}\n`;
  fs.writeFileSync(ENV_FILE, output, { mode: 0o600 });
}

function tokenFromEnv() {
  for (const key of TOKEN_KEYS) {
    const value = String(process.env[key] ?? '').trim();
    if (value && !PLACEHOLDERS.includes(value.toLowerCase())) return value;
  }
  return '';
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function prepareEnv() {
  fs.mkdirSync(APP, { recursive: true });

  if (!fs.existsSync(ENV_FILE)) {
    const example = path.join(APP, '.env.example');
    fs.writeFileSync(
      ENV_FILE,
      fs.existsSync(example) ? fs.readFileSync(example) : 'DISCORD_TOKEN=\nPREFIX=+\n',
      { mode: 0o600 },
    );
    say('Fichier créé : vortex-agent/.env');
  }

  if (!readValue('PREFIX')) writeValue('PREFIX', '+');

  let token = tokenFromEnv();
  const fileToken = readValue('DISCORD_TOKEN');
  if (!token && fileToken && !PLACEHOLDERS.includes(fileToken.toLowerCase())) token = fileToken;

  if (!token && process.stdin.isTTY) {
    const answer = await ask('Colle le token du bot (Discord Developer Portal > Bot > Reset Token) : ');
    if (answer && !PLACEHOLDERS.includes(answer.toLowerCase())) token = answer;
  }

  if (!token) {
    fail(`Token manquant.

Sur un hébergeur :
1. Ajoute la variable DISCORD_TOKEN (ou TOKEN) dans le panneau de l'hébergeur.
   Ou crée un fichier .env à côté de index.js avec une ligne : DISCORD_TOKEN=ton_token
2. Relance le démarrage.

En local : colle le token à la question, ou mets-le dans vortex-agent/.env après DISCORD_TOKEN=.

Token Discord : https://discord.com/developers/applications > ton application > Bot > Reset Token.`);
  }

  if (token !== fileToken) {
    writeValue('DISCORD_TOKEN', token);
    say('Token enregistré dans vortex-agent/.env');
  }
}

function startBot(extraEnv = {}) {
  let stopping = false;
  let child = null;

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      stopping = true;
      if (child && !child.killed) child.kill(signal);
    });
  }

  const launch = () => {
    say('Démarrage du bot.');
    child = spawn(process.execPath, ['src/index.js'], {
      cwd: APP,
      stdio: 'inherit',
      env: { ...process.env, ...extraEnv },
    });

    child.on('error', (error) => fail(`Lancement impossible : ${error.message}`));

    child.on('exit', (code, signal) => {
      child = null;
      if (stopping) {
        process.exit(0);
        return;
      }
      if (code === 75) {
        say('Redémarrage demandé (+restart).');
        setTimeout(launch, 1500);
        return;
      }
      if (signal) {
        say(`Bot arrêté par le signal ${signal}.`);
        process.exit(1);
      }
      if (code === 0) {
        say('Bot arrêté.');
        process.exit(0);
      }
      process.exit(code ?? 1);
    });
  };

  launch();
}

async function main() {
  if (ARGS.includes('-h') || ARGS.includes('--help')) {
    process.stdout.write(
      'Usage : node index.js [--no-start] [--no-update]\n\n' +
        '  --no-start   installe et prépare .env sans démarrer le bot\n' +
        '  --no-update  garde le code déjà présent, sans passer par GitHub\n\n' +
        'Sur un hébergeur : envoie index.js, choisis Node.js 24, ajoute la variable\n' +
        'DISCORD_TOKEN (ou TOKEN), puis démarre avec node index.js.\n',
    );
    return;
  }

  loadRootEnv();
  await ensureNode();
  await syncFromGitHub();

  if (!fs.existsSync(path.join(APP, 'src', 'index.js'))) {
    fail('Dossier vortex-agent introuvable. Vérifie la connexion à GitHub, ou clone le dépôt à la main.');
  }

  say(`Node.js ${process.versions.node}`);
  fs.mkdirSync(path.join(APP, 'data'), { recursive: true });
  await prepareEnv();
  installDependencies();

  if (!START) {
    say('Installation terminée. Démarre le bot avec : node index.js');
    return;
  }

  const ytdlp = await ensureYtDlp();
  startBot(ytdlp ? { YT_DLP_PATH: ytdlp } : {});
}

main().catch((error) => fail(error.message));
