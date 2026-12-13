#!/usr/bin/env node
'use strict';

// VORTEX AGENT - installation complète pour un hébergeur.
// Lance : node deploy.js
// Le script installe Node.js si besoin, les dépendances, crée vortex-agent/.env,
// demande le token s'il manque, puis démarre le bot.

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const readline = require('node:readline');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = __dirname;
const APP = path.join(ROOT, 'vortex-agent');
const ENV_FILE = path.join(APP, '.env');
const RUNTIME = path.join(ROOT, '.runtime');
const NODE_VERSION = '22.14.0';
const REPO_TARBALL = 'https://codeload.github.com/nth-oficiell/selfbot.py/tar.gz/refs/heads/main';
const ARGS = process.argv.slice(2);
const START = !ARGS.includes('--no-start');

function say(message) {
  process.stdout.write(`\n\u001b[35m[VORTEX]\u001b[0m ${message}\n`);
}

function fail(message) {
  process.stderr.write(`\n\u001b[31m[VORTEX]\u001b[0m ${message}\n`);
  process.exit(1);
}

function majorVersion() {
  return Number(String(process.versions.node).split('.')[0]);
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

// Node.js 20 ou plus est obligatoire : installation locale sinon.
async function ensureNode() {
  if (majorVersion() >= 20) return;

  if (process.platform !== 'linux') {
    fail(`Node.js ${process.versions.node} est trop ancien. Installe Node.js 20 ou plus, puis relance.`);
  }

  const arch = { x64: 'x64', arm64: 'arm64' }[process.arch];
  if (!arch) fail('Processeur non pris en charge. Installe Node.js 20 ou plus, puis relance.');

  const folder = path.join(RUNTIME, `node-v${NODE_VERSION}-linux-${arch}`);
  const binary = path.join(folder, 'bin', 'node');

  if (!fs.existsSync(binary)) {
    say(`Node.js trop ancien (${process.versions.node}). Installation de la version ${NODE_VERSION}.`);
    fs.mkdirSync(RUNTIME, { recursive: true });

    const archive = path.join(RUNTIME, 'node.tar.gz');
    await download(`https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${arch}.tar.gz`, archive);

    const tar = spawnSync('tar', ['-xzf', archive, '-C', RUNTIME], { stdio: 'inherit' });
    fs.rmSync(archive, { force: true });
    if (tar.status !== 0) fail('Extraction de Node.js impossible. Installe Node.js 20 ou plus, puis relance.');
  }

  say('Redémarrage du script avec le Node.js local.');
  const child = spawnSync(binary, [__filename, ...ARGS], {
    stdio: 'inherit',
    env: { ...process.env, PATH: `${path.join(folder, 'bin')}${path.delimiter}${process.env.PATH ?? ''}` },
  });
  process.exit(child.status ?? 1);
}

function copyDirectory(source, destination) {
  for (const entry of fs.readdirSync(source)) {
    fs.cpSync(path.join(source, entry), path.join(destination, entry), { recursive: true, force: true });
  }
}

function gitPull() {
  const branch = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT }).stdout?.toString().trim();
  if (!branch) return false;
  const pull = spawnSync('git', ['pull', '--ff-only'], { cwd: ROOT, stdio: 'inherit' });
  return pull.status === 0;
}

// Récupère le code depuis GitHub. Un clone git est mis à jour par git pull,
// sinon le script télécharge l'archive de la branche main.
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

  if (tar.status !== 0) {
    fail('Extraction impossible. Installe git, puis lance : git clone https://github.com/nth-oficiell/selfbot.py');
  }

  copyDirectory(folder, ROOT);
  fs.rmSync(folder, { recursive: true, force: true });
}

function run(command, args, label) {
  const result = spawnSync(command, args, {
    cwd: APP,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.error) fail(`${label} impossible : ${result.error.message}`);
  if (result.status !== 0) fail(`${label} a échoué (code ${result.status}).`);
}

function installDependencies() {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const hasLock = fs.existsSync(path.join(APP, 'package-lock.json'));

  say(hasLock ? 'Installation des dépendances (npm ci).' : 'Installation des dépendances (npm install).');
  run(npm, hasLock ? ['ci', '--omit=dev'] : ['install', '--omit=dev'], 'Installation des dépendances');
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

  let token = process.env.DISCORD_TOKEN || readValue('DISCORD_TOKEN');
  if (token && !['votre_token_ici', 'ton_token_ici'].includes(token)) return;

  const prompt = 'Colle le token du bot (Discord Developer Portal > Bot > Reset Token) : ';
  if (process.stdin.isTTY && !process.env.DISCORD_TOKEN) {
    const answer = await ask(prompt);
    if (answer) {
      writeValue('DISCORD_TOKEN', answer);
      token = answer;
    }
  }

  if (!token || ['votre_token_ici', 'ton_token_ici'].includes(token)) {
    fail(`Token manquant.

1. Ouvre https://discord.com/developers/applications
2. Choisis ton application, puis Bot, puis Reset Token.
3. Colle le token dans vortex-agent/.env après DISCORD_TOKEN=
4. Relance : node deploy.js

Le token peut aussi venir d'une variable d'environnement DISCORD_TOKEN de l'hébergeur.`);
  }

  say('Token enregistré dans vortex-agent/.env');
}

function startBot() {
  say('Démarrage du bot.');
  const child = spawn(process.execPath, ['src/index.js'], {
    cwd: APP,
    stdio: 'inherit',
    env: { ...process.env },
  });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      if (!child.killed) child.kill(signal);
    });
  }

  child.on('exit', (code) => process.exit(code ?? 0));
}

async function main() {
  if (ARGS.includes('-h') || ARGS.includes('--help')) {
    process.stdout.write('Usage : node deploy.js [--no-start] [--no-update]\n\n  --no-start   installe et prépare .env sans démarrer le bot\n  --no-update  garde le code déjà présent, sans passer par GitHub\n');
    return;
  }

  await syncFromGitHub();

  if (!fs.existsSync(path.join(APP, 'src', 'index.js'))) {
    fail('Dossier vortex-agent introuvable. Vérifie la connexion à GitHub, ou clone le dépôt à la main.');
  }

  await ensureNode();
  say(`Node.js ${process.versions.node}`);
  installDependencies();

  fs.mkdirSync(path.join(APP, 'data'), { recursive: true });
  await prepareEnv();

  if (!START) {
    say('Installation terminée. Démarre le bot avec : node deploy.js');
    return;
  }

  startBot();
}

main().catch((error) => fail(error.message));
