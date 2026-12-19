#!/usr/bin/env node
'use strict';

// VORTEX AGENT - lanceur pour KataBump.
// Lance src/index.js (le code du bot) et le relance quand +restart sort avec
// le code 75. Le token vient des variables du panneau ou du fichier .env.
// Les fichiers de katabump/ sont envoyes sur le serveur par le workflow GitHub
// "KATABUMP Deploy" (.github/workflows/katabump-deploy.yml). Ce workflow ecrit
// .deploy-stamp apres l'envoi : le lanceur detecte le changement et redemarre
// le bot tout seul avec le nouveau code.

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = __dirname;
const ENTRY = path.join(ROOT, 'src', 'index.js');
const ENV_FILE = path.join(ROOT, '.env');
const STAMP_FILE = path.join(ROOT, '.deploy-stamp');
const LEGACY = path.join(ROOT, 'vortex-agent');
const RUNTIME = path.join(ROOT, '.runtime');
const BIN_DIR = path.join(RUNTIME, 'bin');
const NODE_VERSION = '24.24.0';
const MIN_NODE = [22, 12];
const YTDLP_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download';
const ARGS = process.argv.slice(2);

function say(message) {
  process.stdout.write(`[VORTEX] ${message}\n`);
}

function fail(message) {
  process.stderr.write(`[VORTEX] ${message}\n`);
  process.exit(1);
}

function depsHash() {
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'package.json'))).digest('hex');
  } catch {
    return '';
  }
}

// Telecharge un fichier en suivant les redirections.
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

// Node.js 22.12 ou plus est obligatoire (voix Discord DAVE) : installation
// locale dans .runtime sinon, puis redemarrage du script avec ce Node.js.
async function ensureNode() {
  if (!nodeTooOld()) return;

  if (process.platform !== 'linux') {
    fail(`Node.js ${process.versions.node} est trop ancien. Choisis Node.js 24 dans le panneau, puis relance.`);
  }

  if (hasMusl()) {
    fail(`Node.js ${process.versions.node} est trop ancien. Choisis Node.js 24 dans l'onglet Startup de KataBump, puis relance.`);
  }

  const arch = { x64: 'x64', arm64: 'arm64' }[process.arch];
  if (!arch) fail('Processeur non pris en charge. Choisis Node.js 24 dans l\'onglet Startup de KataBump.');

  const folder = path.join(RUNTIME, `node-v${NODE_VERSION}-linux-${arch}`);
  const binary = path.join(folder, 'bin', 'node');

  if (!fs.existsSync(binary)) {
    say(`Node.js trop ancien (${process.versions.node}). Installation de la version ${NODE_VERSION}.`);
    fs.mkdirSync(RUNTIME, { recursive: true });

    const archive = path.join(RUNTIME, 'node.tar.gz');
    try {
      await download(`https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${arch}.tar.gz`, archive);
    } catch (error) {
      fail(`Téléchargement de Node.js impossible : ${error.message}\nChoisis Node.js 24 dans l'onglet Startup de KataBump, puis relance.`);
    }

    const tar = spawnSync('tar', ['-xzf', archive, '-C', RUNTIME], { stdio: 'inherit' });
    fs.rmSync(archive, { force: true });
    if (tar.error || tar.status !== 0) {
      fail('Extraction de Node.js impossible. Choisis Node.js 24 dans l\'onglet Startup de KataBump, puis relance.');
    }
  }

  say('Redémarrage du script avec le Node.js local.');
  const child = spawnSync(binary, [__filename, ...ARGS], {
    stdio: 'inherit',
    env: { ...process.env, PATH: `${path.join(folder, 'bin')}${path.delimiter}${process.env.PATH ?? ''}` },
  });
  if (child.error) {
    fail(`Le Node.js local ne démarre pas (${child.error.message}). Choisis Node.js 24 dans l'onglet Startup de KataBump.`);
  }
  process.exit(child.status ?? 1);
}

// yt-dlp sert a la musique (+play). Il est installe dans .runtime/bin s'il
// manque sur le serveur. Son absence ne bloque pas le reste du bot.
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

// Ancienne installation : index.js telechargeait le bot dans vortex-agent/.
// On reprend le .env et la base (data) pour ne rien perdre.
function migrateLegacy() {
  const legacyEnv = path.join(LEGACY, '.env');
  if (!fs.existsSync(ENV_FILE) && fs.existsSync(legacyEnv)) {
    fs.copyFileSync(legacyEnv, ENV_FILE);
    say('Fichier .env repris de vortex-agent/.env');
  }

  const legacyData = path.join(LEGACY, 'data');
  const dataDir = path.join(ROOT, 'data');
  if (!fs.existsSync(path.join(dataDir, 'database.json')) && fs.existsSync(path.join(legacyData, 'database.json'))) {
    fs.mkdirSync(dataDir, { recursive: true });
    for (const name of ['database.json', 'music.json']) {
      const from = path.join(legacyData, name);
      if (fs.existsSync(from)) fs.copyFileSync(from, path.join(dataDir, name));
    }
    say('Base de donnees reprise de vortex-agent/data');
  }
}

function startBot(extraEnv = {}) {
  let stopping = false;
  let child = null;
  let reloading = false;
  let knownDeps = depsHash();

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      stopping = true;
      if (child && !child.killed) child.kill(signal);
    });
  }

  // Apres un nouvel envoi : installe les dependances si package.json a
  // change, puis relance le bot.
  const applyUpdate = () => {
    const currentDeps = depsHash();
    if (currentDeps && currentDeps !== knownDeps) {
      knownDeps = currentDeps;
      say('Nouvelles dependances : installation (npm install).');
      const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      const result = spawnSync(npm, ['install', '--omit=dev', '--no-audit', '--no-fund'], {
        cwd: ROOT,
        stdio: 'inherit',
        shell: process.platform === 'win32',
      });
      if (result.error || result.status !== 0) {
        say('Installation des dependances impossible : le bot demarre avec les modules deja presents.');
      }
    }
    launch();
  };

  const launch = () => {
    say('Démarrage du bot.');
    child = spawn(process.execPath, [ENTRY], {
      cwd: ROOT,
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
      if (reloading) {
        reloading = false;
        say('Redémarrage pour appliquer la nouvelle version.');
        setTimeout(applyUpdate, 1500);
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

  // Le workflow "KATABUMP Deploy" ecrit .deploy-stamp apres l'envoi des
  // fichiers : des que le contenu change, le bot redemarre avec le nouveau code.
  const readStamp = () => {
    try {
      return fs.readFileSync(STAMP_FILE, 'utf8').trim();
    } catch {
      return '';
    }
  };
  let lastStamp = readStamp();
  setInterval(() => {
    const current = readStamp();
    if (!current || current === lastStamp) return;
    lastStamp = current;
    if (!child || reloading || stopping) return;
    reloading = true;
    say('Nouvelle version recue : redemarrage du bot.');
    child.kill('SIGTERM');
    setTimeout(() => {
      if (child && reloading) child.kill('SIGKILL');
    }, 10000).unref();
  }, 3000).unref();

  launch();
}

async function main() {
  if (ARGS.includes('-h') || ARGS.includes('--help')) {
    process.stdout.write('Usage : node index.js\n\nLance le bot VORTEX AGENT. Le token vient des variables du panneau ou de .env.\n');
    return;
  }

  await ensureNode();
  migrateLegacy();
  require('dotenv').config({ path: ENV_FILE, quiet: true });

  if (!fs.existsSync(ENTRY)) {
    fail('Code du bot introuvable (src/index.js). Lance le workflow GitHub "KATABUMP Deploy" ou renvoie les fichiers.');
  }

  const ytdlp = await ensureYtDlp();
  startBot(ytdlp ? { YT_DLP_PATH: ytdlp } : {});
}

main().catch((error) => fail(error.message));
