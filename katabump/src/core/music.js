'use strict';

// File d'attente musicale par serveur.
// Le son passe par yt-dlp + ffmpeg (SoundCloud, YouTube, liens directs) avec
// play-dl en secours. La connexion vocale reste ouverte entre les pistes :
// le bot ne quitte le salon qu'avec +stop ou après 5 minutes sans musique.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync, execFile } = require('node:child_process');

const comp = require('./components');
const { cut } = require('./helpers');
const { COLORS } = require('./constants');

const PLAYLIST_FILE = path.join(__dirname, '..', '..', 'data', 'music.json');
const IDLE_LEAVE_MS = 5 * 60 * 1000;
const SEARCH_TIMEOUT_MS = 30_000;
const STREAM_START_TIMEOUT_MS = 25_000;
const YOUTUBE_BLOCK_MS = 10 * 60 * 1000;
const queues = new Map();
const pendingSearches = new Map();
const PENDING_TTL_MS = 10 * 60 * 1000;
const SEARCH_PRINT_ARGS = ['--flat-playlist', '--no-playlist', '--print', '%(title)s|||%(duration)s|||%(webpage_url)s|||%(url)s'];

let ytdlpChecked = null;
let youtubeBlockedUntil = 0;

function getQueue(guildId) {
  if (!queues.has(guildId)) {
    queues.set(guildId, {
      tracks: [],
      current: null,
      player: null,
      connection: null,
      volume: 100,
      loop: 'off',
      textChannelId: null,
      voiceChannelId: null,
      stopping: false,
      advancing: false,
      idleTimer: null,
      nextReconnect: 0,
      source: null,
    });
  }
  return queues.get(guildId);
}

function voice() {
  return require('@discordjs/voice');
}

function formatSeconds(value) {
  const total = Math.max(0, Math.round(Number(value) || 0));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function cleanError(value, max = 160) {
  const line = String(value ?? '')
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .pop() ?? '';
  return line.replace(/^ERROR:\s*/i, '').slice(0, max) || 'Erreur inconnue';
}

// yt-dlp est installé par le workflow GitHub Actions (ou via YT_DLP_PATH).
function ytdlpBin() {
  if (ytdlpChecked !== null) return ytdlpChecked;
  for (const candidate of [process.env.YT_DLP_PATH, 'yt-dlp'].filter(Boolean)) {
    try {
      const result = spawnSync(candidate, ['--version'], { timeout: 5000, stdio: 'ignore' });
      if (result.status === 0) {
        ytdlpChecked = candidate;
        return candidate;
      }
    } catch {
      // On essaie le candidat suivant.
    }
  }
  ytdlpChecked = false;
  return false;
}

function runYtDlp(args, timeoutMs = SEARCH_TIMEOUT_MS) {
  const bin = ytdlpBin();
  if (!bin) return Promise.reject(new Error('yt-dlp absent'));
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      ['--no-warnings', '--js-runtimes', 'node', ...args],
      { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        // Une recherche SoundCloud peut afficher une erreur pour une piste
        // DRM tout en gardant les autres résultats dans stdout.
        if (stdout && String(stdout).trim()) {
          resolve(String(stdout));
          return;
        }
        if (error) {
          const message = String(stderr || error.message);
          if (/sign in to confirm|not a bot|confirm you.re not a bot/i.test(message)) {
            youtubeBlockedUntil = Date.now() + YOUTUBE_BLOCK_MS;
          }
          reject(new Error(cleanError(message)));
          return;
        }
        resolve('');
      },
    );
  });
}

function parsePrintLine(line) {
  const parts = String(line).split('|||');
  if (parts.length < 3) return null;
  const title = parts[0].trim();
  const durationSeconds = Number(parts[1]) || 0;
  const url = parts[2].trim();
  if (!title || !/^https?:\/\//i.test(url)) return null;
  return { title, url, durationSeconds, duration: formatSeconds(durationSeconds) };
}

async function resolveWithYtDlp(target, limit = 1) {
  let output;
  try {
    output = await runYtDlp([
      '--no-playlist',
      '--print',
      '%(title)s|||%(duration)s|||%(webpage_url)s',
      target,
    ]);
  } catch (error) {
    if (/^ytsearch/i.test(target) && /sign in|not a bot/i.test(error.message)) {
      youtubeBlockedUntil = Date.now() + YOUTUBE_BLOCK_MS;
    }
    throw error;
  }

  const entries = output
    .split(/\r?\n/)
    .map(parsePrintLine)
    .filter(Boolean);
  if (!entries.length) return null;

  // SoundCloud renvoie parfois des extraits de 30 s : on prend la première
  // piste complète quand il y en a une.
  const chosen = limit > 1 ? entries.find((entry) => entry.durationSeconds >= 90) ?? entries[0] : entries[0];
  const source = isYoutubeUrl(chosen.url) || /^ytsearch/i.test(target)
    ? 'YouTube'
    : isSoundCloudUrl(chosen.url) || /^scsearch/i.test(target)
      ? 'SoundCloud'
      : 'Audio';
  return { ...chosen, source };
}

function looksLikeUrl(value) {
  return /^https?:\/\//i.test(String(value ?? '').trim());
}

function isYoutubeUrl(url) {
  return /youtube\.com|youtu\.be/i.test(String(url ?? ''));
}

function isSoundCloudUrl(url) {
  return /soundcloud\.com/i.test(String(url ?? ''));
}

async function youtubeTitle(url) {
  try {
    const response = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!response.ok) return null;
    const data = await response.json();
    return typeof data?.title === 'string' ? data.title.trim() : null;
  } catch {
    return null;
  }
}

// Un lien YouTube illisible (blocage serveur) : on cherche le même titre sur
// SoundCloud, qui fournit des pistes complètes lisibles depuis le serveur.
async function soundCloudMatch(url, requesterId) {
  if (!isYoutubeUrl(url)) return null;
  const title = await youtubeTitle(url);
  if (!title) return null;
  const results = await search(title, requesterId, 5).catch(() => []);
  const match = results.find((entry) => entry.source === 'SoundCloud');
  return match ? { ...match, requesterId } : null;
}

// Retrouve une piste depuis une recherche ou un lien. YouTube passe en
// premier, SoundCloud prend le relais quand YouTube bloque le serveur.
async function resolve(query, requesterId = null) {
  const raw = String(query ?? '').trim();
  if (!raw) return null;

  if (looksLikeUrl(raw)) {
    try {
      const found = await resolveWithYtDlp(raw);
      if (found) return { ...found, requesterId };
    } catch {
      // On tente play-dl puis le lien direct.
    }

    try {
      const playdl = require('play-dl');
      if (playdl.yt_validate(raw) === 'video') {
        const info = await playdl.video_info(raw);
        const details = info.video_details;
        return {
          title: details.title,
          url: details.url,
          duration: formatSeconds(details.durationInSec),
          durationSeconds: Number(details.durationInSec) || 0,
          requesterId,
          source: 'YouTube',
        };
      }
    } catch {
      // Lien direct : on essaie quand même de le lire.
    }

    const fallback = await soundCloudMatch(raw, requesterId);
    if (fallback) return fallback;

    return { title: raw, url: raw, duration: '?', durationSeconds: 0, requesterId, source: 'Lien' };
  }

  // SoundCloud d'abord : il fonctionne depuis les serveurs (GitHub Actions)
  // là où YouTube demande une connexion « je ne suis pas un robot ».
  try {
    const found = await resolveWithYtDlp(`scsearch5:${raw}`, 5);
    if (found) return { ...found, requesterId };
  } catch {
    // SoundCloud indisponible : on tente YouTube.
  }

  if (Date.now() > youtubeBlockedUntil) {
    try {
      const found = await resolveWithYtDlp(`ytsearch1:${raw}`);
      if (found) return { ...found, requesterId };
    } catch {
      // YouTube indisponible : dernier essai avec play-dl.
    }
  }

  try {
    const playdl = require('play-dl');
    const results = await playdl.search(raw, { limit: 1 });
    if (results.length) {
      const video = results[0];
      return {
        title: video.title,
        url: video.url,
        duration: formatSeconds(video.durationInSec),
        durationSeconds: Number(video.durationInSec) || 0,
        requesterId,
        source: 'YouTube',
      };
    }
  } catch {
    // Aucun résultat.
  }

  return null;
}

function parseSearchOutput(output, source) {
  return String(output)
    .split(/\r?\n/)
    .map((line) => {
      const parts = String(line).split('|||');
      if (parts.length < 3) return null;
      const title = parts[0].trim();
      const durationSeconds = Number(parts[1]) || 0;
      const url = parts.slice(2).map((value) => value.trim()).find((value) => /^https?:\/\//i.test(value));
      if (!title || !url) return null;
      return { title, url, durationSeconds, duration: formatSeconds(durationSeconds), source };
    })
    .filter(Boolean);
}

async function searchSoundCloud(query, limit = 8) {
  const max = Math.max(1, Math.min(10, Number(limit) || 8));
  const output = await runYtDlp([...SEARCH_PRINT_ARGS, `scsearch${max}:${query}`]);
  return parseSearchOutput(output, 'SoundCloud');
}

// Recherche plusieurs pistes pour proposer un choix dans un sélecteur.
async function search(query, requesterId = null, limit = 8) {
  const raw = String(query ?? '').trim();
  if (!raw) return [];
  const max = Math.max(1, Math.min(10, Number(limit) || 8));
  const found = [];
  const seen = new Set();
  const add = (entries) => {
    for (const entry of entries) {
      if (found.length >= max) break;
      if (seen.has(entry.url)) continue;
      seen.add(entry.url);
      found.push({ ...entry, requesterId });
    }
  };
  // SoundCloud d'abord : il fonctionne depuis les serveurs (GitHub Actions).
  try {
    add(await searchSoundCloud(raw, max));
  } catch {
    // SoundCloud indisponible : on tente YouTube.
  }

  if (found.length < max && Date.now() > youtubeBlockedUntil) {
    try {
      const output = await runYtDlp([...SEARCH_PRINT_ARGS, `ytsearch${max}:${raw}`]);
      add(parseSearchOutput(output, 'YouTube'));
    } catch {
      // YouTube indisponible : dernier essai avec play-dl.
    }
  }

  if (found.length < max) {
    try {
      const playdl = require('play-dl');
      const videos = await playdl.search(raw, { limit: max });
      add(
        videos.map((video) => ({
          title: video.title,
          url: video.url,
          durationSeconds: Number(video.durationInSec) || 0,
          duration: formatSeconds(video.durationInSec),
          source: 'YouTube',
        })),
      );
    } catch {
      // Aucun résultat.
    }
  }

  // SoundCloud renvoie parfois des extraits de 30 s : on garde les pistes complètes.
  const full = found.filter((entry) => entry.durationSeconds > 30);
  return (full.length ? full : found).slice(0, max);
}

function createPendingSearch(userId, guildId, results, query) {
  const now = Date.now();
  for (const [key, entry] of pendingSearches) {
    if (now - entry.createdAt > PENDING_TTL_MS) pendingSearches.delete(key);
  }
  const token = crypto.randomBytes(6).toString('hex');
  pendingSearches.set(token, { userId, guildId, query, results, createdAt: now });
  const timer = setTimeout(() => pendingSearches.delete(token), PENDING_TTL_MS);
  timer.unref?.();
  return token;
}

function getPendingSearch(token) {
  const entry = pendingSearches.get(token) ?? null;
  if (!entry) return null;
  if (Date.now() - entry.createdAt > PENDING_TTL_MS) {
    pendingSearches.delete(token);
    return null;
  }
  return entry;
}

function clearPendingSearch(token) {
  pendingSearches.delete(token);
}

// Panneau affiché après le choix d'une musique dans la liste.
function playbackPanel(track, queue, started, requesterId) {
  const playing = Boolean(started && started.url === track.url);
  return comp.panel({
    eyebrow: 'Musique',
    title: playing ? 'Lecture' : 'File',
    description: `**${cut(track.title, 100)}**`,
    fields: [
      { name: 'Durée', value: comp.code(track.duration) },
      playing
        ? { name: 'Source', value: comp.code(track.source || 'Audio') }
        : { name: 'Position', value: comp.code(queue.tracks.length) },
      { name: 'Demandé par', value: `<@${requesterId}>` },
    ],
    footer: 'Musique',
  });
}

function notify(client, guildId, title, body, color = COLORS.base) {
  const queue = queues.get(guildId);
  if (!queue?.textChannelId) return Promise.resolve(null);
  const channel = client.channels.cache.get(queue.textChannelId);
  if (!channel?.isSendable?.()) return Promise.resolve(null);

  return channel
    .send(comp.payload(comp.panel({ title, body, color, humor: false, footer: 'Musique' })))
    .catch(() => null);
}

function wireConnection(client, guildId, connection) {
  connection.on('error', (error) => {
    console.error('[MUSIQUE] Connexion :', error?.message ?? error);
  });
  connection.on('stateChange', (oldState, newState) => {
    const status = newState?.status;
    if (status !== 'disconnected' && status !== 'destroyed') return;
    const code = newState?.closeEvent?.code;
    if (status === 'disconnected') {
      if (code === 4017 || code === 4006) {
        console.error(`[MUSIQUE] Connexion vocale refusée par Discord (code ${code}).`);
      } else {
        console.warn('[MUSIQUE] Connexion vocale interrompue, reconnexion automatique…');
      }
    }
  });
}

async function ensureConnection(client, guild, channelId, queue) {
  const { joinVoiceChannel, getVoiceConnection, entersState, VoiceConnectionStatus } = voice();

  let connection = getVoiceConnection(guild.id);
  if (connection && connection.joinConfig?.channelId !== channelId) {
    try {
      connection.destroy();
    } catch {
      // Connexion déjà morte.
    }
    connection = null;
  }
  if (connection && connection.state?.status === VoiceConnectionStatus.Destroyed) connection = null;

  if (!connection) {
    connection = joinVoiceChannel({
      channelId,
      guildId: guild.id,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: true,
      selfMute: false,
    });
    wireConnection(client, guild.id, connection);
  }

  queue.connection = connection;
  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
  } catch {
    const state = connection.state?.status ?? 'inconnue';
    if (state === VoiceConnectionStatus.Disconnected || state === VoiceConnectionStatus.Destroyed) {
      try {
        connection.destroy();
      } catch {
        // Rien à nettoyer.
      }
      queue.connection = null;
    }
    throw new Error(
      `Connexion vocale impossible (${state}). Vérifie que j’ai les permissions Voir le salon et Se connecter.`,
    );
  }
  return connection;
}

async function connect(ctx) {
  const channel = ctx.member?.voice?.channel;
  if (!channel) throw new Error('Rejoins un salon vocal avant de lancer la musique.');

  const queue = getQueue(ctx.guild.id);
  queue.textChannelId = ctx.channel?.id ?? queue.textChannelId;
  queue.voiceChannelId = channel.id;
  clearIdleLeave(queue);
  return ensureConnection(ctx.client, ctx.guild, channel.id, queue);
}

function clearIdleLeave(queue) {
  if (!queue?.idleTimer) return;
  clearTimeout(queue.idleTimer);
  queue.idleTimer = null;
}

function scheduleIdleLeave(client, guildId) {
  const queue = queues.get(guildId);
  if (!queue) return;
  clearIdleLeave(queue);
  queue.idleTimer = setTimeout(async () => {
    const current = queues.get(guildId);
    if (!current || current.stopping || current.current || current.tracks.length) return;
    current.stopping = true;
    stopSource(current);
    try {
      current.player?.stop(true);
    } catch {
      // Lecteur déjà arrêté.
    }
    await notify(client, guildId, 'Vocal libéré', '5 minutes sans musique : je quitte le vocal.');
    try {
      current.connection?.destroy();
    } catch {
      // Connexion déjà fermée.
    }
    queues.delete(guildId);
  }, IDLE_LEAVE_MS);
  queue.idleTimer.unref?.();
}

function ensurePlayer(client, guildId, queue) {
  if (queue.player) return queue.player;

  const { createAudioPlayer, AudioPlayerStatus } = voice();
  const player = createAudioPlayer();

  player.on('error', (error) => {
    console.error('[MUSIQUE] Lecteur :', error?.message ?? error);
  });

  player.on('stateChange', (oldState, newState) => {
    if (newState.status !== AudioPlayerStatus.Idle || oldState.status === AudioPlayerStatus.Idle) return;
    if (queue.stopping || queue.advancing || !queue.current) return;
    advance(client, guildId).catch((error) => console.error('[MUSIQUE] Suite :', error?.message ?? error));
  });

  queue.player = player;
  return player;
}

function stopSource(queue) {
  const source = queue?.source;
  if (queue) queue.source = null;
  if (!source) return;
  try {
    source.stream?.destroy?.();
  } catch {
    // Flux déjà fermé.
  }
  try {
    source.process?.kill?.('SIGKILL');
  } catch {
    // Processus déjà terminé.
  }
}

// Ouvre le flux audio avec yt-dlp : on attend le premier octet pour savoir
// tout de suite si la piste est lisible. yt-dlp écrit ses fragments HLS dans
// le dossier de travail : on lui donne un dossier temporaire accessible en
// écriture (sinon « The downloaded file is empty »).
function startYtDlpAudio(url) {
  const bin = ytdlpBin();
  if (!bin) return Promise.reject(new Error('yt-dlp absent'));

  return new Promise((resolve, reject) => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vortex-music-'));
    const cleanup = () => {
      try {
        fs.rmSync(workDir, { recursive: true, force: true });
      } catch {
        // Dossier déjà supprimé.
      }
    };
    let child;
    try {
      child = spawn(
        bin,
        [
          '-f', 'bestaudio/best',
          '--no-playlist',
          '--no-warnings',
          '--js-runtimes', 'node',
          '-o', '-',
          url,
        ],
        { stdio: ['ignore', 'pipe', 'pipe'], cwd: workDir },
      );
    } catch (error) {
      cleanup();
      reject(error);
      return;
    }
    child.on('exit', cleanup);
    child.on('close', cleanup);

    let settled = false;
    let stderr = '';
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGKILL');
      } catch {
        // Déjà terminé.
      }
      cleanup();
      reject(new Error('Délai dépassé pour la piste'));
    }, STREAM_START_TIMEOUT_MS);
    timer.unref?.();

    child.stderr.on('data', (chunk) => {
      stderr = `${stderr}${chunk.toString()}`.slice(-2000);
    });

    // Le premier octet confirme que yt-dlp diffuse bien du son ; « readable »
    // se déclenche aussi à la fin du flux, quand yt-dlp échoue sans rien
    // écrire. On remet le morceau lu dans le flux pour le pipeline audio.
    child.stdout.once('data', (chunk) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.stdout.pause();
      child.stdout.unshift(chunk);
      resolve({ stream: child.stdout, process: child });
    });

    child.on('error', (error) => {
      cleanup();
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(cleanError(stderr) || `yt-dlp a quitté (code ${code})`));
    });
  });
}

async function startPlayDlAudio(url) {
  const playdl = require('play-dl');
  const { StreamType } = voice();
  const stream = await playdl.stream(url, { quality: 2 });
  const types = {
    opus: StreamType.Opus,
    'ogg/opus': StreamType.OggOpus,
    'webm/opus': StreamType.WebmOpus,
    raw: StreamType.Raw,
    arbitrary: StreamType.Arbitrary,
    [StreamType.Opus]: StreamType.Opus,
    [StreamType.OggOpus]: StreamType.OggOpus,
    [StreamType.WebmOpus]: StreamType.WebmOpus,
    [StreamType.Raw]: StreamType.Raw,
  };
  return { stream: stream.stream, type: types[stream.type] ?? StreamType.Arbitrary };
}

// Message lisible pour les erreurs connues de yt-dlp.
function readableError(error) {
  if (error instanceof Error && /drm protected/i.test(error.message)) {
    return new Error('Piste protégée, non lisible');
  }
  return error instanceof Error ? error : new Error('Flux audio introuvable');
}

// Ouvre un flux SoundCloud. Si la piste est bloquée (DRM, Go+, supprimée),
// on essaie un autre envoi public du même titre (piste complète d'abord, durée
// la plus proche) et on met la piste à jour. Renvoie null si la file a changé.
async function openSoundCloudAudio(queue, track, initialError = null) {
  let lastError = initialError;
  if (!lastError) {
    try {
      return await startYtDlpAudio(track.url);
    } catch (error) {
      lastError = error;
    }
  }
  // Un délai dépassé vient du réseau : un autre envoi ne fera pas mieux.
  if (!ytdlpBin() || /délai dépassé/i.test(String(lastError?.message ?? ''))) throw lastError;

  const cancelled = () => Boolean(queue?.stopping || queue?.current !== track);
  const tried = new Set([track.url]);
  const target = Number(track.durationSeconds) || 0;
  const candidates = (await searchSoundCloud(track.title, 10).catch(() => []))
    .filter((candidate) => candidate.url && !tried.has(candidate.url) && isSoundCloudUrl(candidate.url))
    .sort((a, b) => {
      const fullA = a.durationSeconds > 30 ? 0 : 1;
      const fullB = b.durationSeconds > 30 ? 0 : 1;
      if (fullA !== fullB) return fullA - fullB;
      if (!target) return b.durationSeconds - a.durationSeconds;
      return Math.abs(a.durationSeconds - target) - Math.abs(b.durationSeconds - target);
    });

  for (const candidate of candidates) {
    if (tried.size >= 5 || cancelled()) break;
    tried.add(candidate.url);
    try {
      const source = await startYtDlpAudio(candidate.url);
      track.url = candidate.url;
      track.title = candidate.title || track.title;
      track.source = 'SoundCloud';
      track.duration = candidate.duration || track.duration;
      track.durationSeconds = candidate.durationSeconds || track.durationSeconds;
      return source;
    } catch (error) {
      lastError = error;
    }
  }
  if (cancelled()) return null;
  throw lastError ?? new Error('Flux audio introuvable');
}

async function playTrack(client, guildId) {
  const queue = queues.get(guildId);
  const track = queue?.current;
  if (!track) return null;

  clearIdleLeave(queue);
  const { createAudioResource, StreamType } = voice();

  let source = null;
  let lastError = null;
  try {
    source = await startYtDlpAudio(track.url);
  } catch (error) {
    lastError = error;
  }

  if (!source && isYoutubeUrl(track.url)) {
    // play-dl ne lit pas SoundCloud sans identifiants : il sert seulement pour YouTube.
    try {
      source = await startPlayDlAudio(track.url);
    } catch (error) {
      if (!lastError) lastError = error;
    }
    // YouTube bloque souvent les serveurs : on joue la même piste via SoundCloud.
    if (!source) {
      const match = await soundCloudMatch(track.url, track.requesterId).catch(() => null);
      if (match) {
        track.url = match.url;
        track.title = match.title || track.title;
        track.source = match.source;
        track.duration = match.duration;
        track.durationSeconds = match.durationSeconds;
        try {
          source = await openSoundCloudAudio(queue, track);
        } catch (error) {
          lastError = error;
        }
      }
    }
  } else if (!source && isSoundCloudUrl(track.url)) {
    try {
      source = await openSoundCloudAudio(queue, track, lastError);
    } catch (error) {
      lastError = error;
    }
  }
  if (!source) {
    if (queue.stopping || queue.current !== track) return null;
    throw readableError(lastError);
  }

  // La piste a changé pendant l'ouverture du flux : on abandonne celle-ci.
  if (queue.stopping || queue.current !== track) {
    try {
      source.stream?.destroy?.();
    } catch {
      // Flux déjà fermé.
    }
    try {
      source.process?.kill?.('SIGKILL');
    } catch {
      // Processus déjà terminé.
    }
    return null;
  }

  const resource = createAudioResource(source.stream, {
    inputType: source.type ?? StreamType.Arbitrary,
    inlineVolume: true,
  });
  resource.volume?.setVolume(Math.max(0, Math.min(2, queue.volume / 100)));

  queue.source = source;
  const player = ensurePlayer(client, guildId, queue);
  player.play(resource);
  queue.connection?.subscribe(player);

  await notify(
    client,
    guildId,
    'Lecture en cours',
    `**${track.title}** ${comp.note(`· ${track.duration} · <@${track.requesterId}>`)}`,
  );
  return track;
}

async function advance(client, guildId, { manual = false } = {}) {
  const queue = queues.get(guildId);
  if (!queue || queue.advancing) return null;

  queue.advancing = true;
  try {
    clearIdleLeave(queue);
    const finished = queue.current;
    queue.current = null;
    stopSource(queue);

    if (finished && !manual) {
      if (queue.loop === 'song') queue.tracks.unshift(finished);
      else if (queue.loop === 'queue') queue.tracks.push(finished);
    } else if (finished && manual && queue.loop === 'queue') {
      queue.tracks.push(finished);
    }

    while (queue.tracks.length) {
      const next = queue.tracks.shift();
      queue.current = next;
      try {
        await playTrack(client, guildId);
        return next;
      } catch (error) {
        console.error('[MUSIQUE] Lecture :', error?.message ?? error);
        queue.current = null;
        stopSource(queue);
        await notify(
          client,
          guildId,
          'Piste ignorée',
          `**${next?.title ?? 'Inconnue'}** ${comp.note(`· ${String(error?.message ?? error).slice(0, 120)}`)}`,
          COLORS.error,
        );
      }
    }

    // File vide : on garde la connexion vocale ouverte.
    queue.current = null;
    try {
      queue.player?.stop(true);
    } catch {
      // Lecteur déjà arrêté.
    }
    scheduleIdleLeave(client, guildId);
    await notify(client, guildId, 'File terminée', 'Rien à jouer. Je reste 5 minutes en vocal.');
    return null;
  } finally {
    queue.advancing = false;
  }
}

async function start(client, guildId) {
  const queue = getQueue(guildId);
  ensurePlayer(client, guildId, queue);
  if (queue.current || queue.advancing || !queue.tracks.length) return null;
  return advance(client, guildId);
}

async function skip(client, guildId) {
  const queue = queues.get(guildId);
  if (!queue?.current || queue.advancing) return false;

  const hasNext = queue.tracks.length > 0 || queue.loop === 'queue';
  if (!hasNext) {
    queue.current = null;
    stopSource(queue);
    try {
      queue.player?.stop(true);
    } catch {
      // Lecteur déjà arrêté.
    }
    scheduleIdleLeave(client, guildId);
    return false;
  }

  await advance(client, guildId, { manual: true });
  return true;
}

function pause(guildId) {
  const queue = queues.get(guildId);
  if (!queue?.current || !queue.player) return false;
  const { AudioPlayerStatus } = voice();
  if (queue.player.state?.status !== AudioPlayerStatus.Playing) return false;
  return queue.player.pause();
}

function resume(guildId) {
  const queue = queues.get(guildId);
  if (!queue?.player) return false;
  const { AudioPlayerStatus } = voice();
  const status = queue.player.state?.status;
  if (status !== AudioPlayerStatus.Paused && status !== AudioPlayerStatus.AutoPaused) return false;
  return queue.player.unpause();
}

function stop(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return false;

  queue.stopping = true;
  clearIdleLeave(queue);
  queue.tracks = [];
  queue.current = null;
  stopSource(queue);
  try {
    queue.player?.stop(true);
  } catch {
    // Lecteur déjà arrêté.
  }
  queues.delete(guildId);
  try {
    queue.connection?.destroy();
  } catch {
    // Connexion déjà fermée.
  }
  return true;
}

// Le bot a été déconnecté du vocal sans +stop : on le remet dans le salon
// tant qu'une piste ou une file existe.
function handleBotVoiceState(client, newState) {
  const guild = newState?.guild;
  if (!guild || newState.id !== client.user?.id) return;

  const queue = queues.get(guild.id);
  if (!queue || queue.stopping) return;

  if (newState.channelId) {
    queue.voiceChannelId = newState.channelId;
    return;
  }
  if (!queue.current && !queue.tracks.length) return;
  if (!queue.voiceChannelId) return;

  const now = Date.now();
  if (now < queue.nextReconnect) return;
  queue.nextReconnect = now + 6000;

  setTimeout(() => {
    reconnect(client, guild.id).catch((error) => {
      console.error('[MUSIQUE] Reconnexion :', error?.message ?? error);
    });
  }, 1500).unref?.();
}

async function reconnect(client, guildId) {
  const queue = queues.get(guildId);
  if (!queue || queue.stopping) return null;
  const guild = client.guilds.cache.get(guildId);
  if (!guild) return null;

  const channel = guild.channels.cache.get(queue.voiceChannelId);
  if (!channel) return null;

  const connection = await ensureConnection(client, guild, channel.id, queue);
  ensurePlayer(client, guildId, queue);

  // La piste coupée repart du début.
  const current = queue.current;
  queue.current = null;
  if (current) queue.tracks.unshift(current);
  await advance(client, guildId);
  return connection;
}

function setVolume(guildId, value) {
  const queue = getQueue(guildId);
  queue.volume = Math.max(0, Math.min(200, Math.round(Number(value) || 0)));

  const resource = queue.player?.state?.resource;
  resource?.volume?.setVolume(queue.volume / 100);
  return queue.volume;
}

function setLoop(guildId, mode) {
  const queue = getQueue(guildId);
  queue.loop = ['off', 'song', 'queue'].includes(mode) ? mode : 'off';
  return queue.loop;
}

function shuffle(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return 0;

  for (let index = queue.tracks.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [queue.tracks[index], queue.tracks[swap]] = [queue.tracks[swap], queue.tracks[index]];
  }
  return queue.tracks.length;
}

function readPlaylists() {
  try {
    if (!fs.existsSync(PLAYLIST_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(PLAYLIST_FILE, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePlaylists(data) {
  try {
    fs.mkdirSync(path.dirname(PLAYLIST_FILE), { recursive: true });
    fs.writeFileSync(PLAYLIST_FILE, JSON.stringify(data, null, 2));
    return true;
  } catch (error) {
    console.error('[MUSIQUE] Écriture des playlists :', error.message);
    return false;
  }
}

function playlistsOf(guildId) {
  const all = readPlaylists();
  if (!all[guildId] || typeof all[guildId] !== 'object') all[guildId] = {};
  return all[guildId];
}

function savePlaylist(guildId, name, urls) {
  const all = readPlaylists();
  if (!all[guildId] || typeof all[guildId] !== 'object') all[guildId] = {};
  all[guildId][name.toLowerCase()] = urls.slice(0, 50);
  return writePlaylists(all);
}

function deletePlaylist(guildId, name) {
  const all = readPlaylists();
  if (!all[guildId]?.[name.toLowerCase()]) return false;
  delete all[guildId][name.toLowerCase()];
  return writePlaylists(all);
}

module.exports = {
  queues,
  getQueue,
  connect,
  start,
  advance,
  skip,
  stop,
  pause,
  resume,
  setVolume,
  setLoop,
  shuffle,
  resolve,
  search,
  createPendingSearch,
  getPendingSearch,
  clearPendingSearch,
  playbackPanel,
  handleBotVoiceState,
  reconnect,
  playlistsOf,
  savePlaylist,
  deletePlaylist,
  formatSeconds,
  ytdlpBin,
  runYtDlp,
  IDLE_LEAVE_MS,
};
