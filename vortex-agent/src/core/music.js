'use strict';

// File d'attente musicale par serveur.
// Les libs voix sont chargées à la demande pour que le bot démarre même sans elles.
const fs = require('node:fs');
const path = require('node:path');

const comp = require('./components');
const { COLORS } = require('./constants');

const PLAYLIST_FILE = path.join(__dirname, '..', '..', 'data', 'music.json');
const queues = new Map();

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
      stopping: false,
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

async function notify(client, guildId, title, body, color = COLORS.base) {
  const queue = getQueue(guildId);
  if (!queue.textChannelId) return;
  const channel = client.channels.cache.get(queue.textChannelId);
  if (!channel?.isSendable?.()) return;

  await channel
    .send(comp.payload(comp.panel({ title, body, color, humor: false, footer: 'Musique' })))
    .catch(() => null);
}

async function connect(ctx) {
  const channel = ctx.member?.voice?.channel;
  if (!channel) throw new Error('Rejoins un salon vocal avant de lancer la musique.');

  const { joinVoiceChannel, getVoiceConnection, entersState } = voice();
  const queue = getQueue(ctx.guild.id);
  queue.textChannelId = ctx.channel.id;

  let connection = getVoiceConnection(ctx.guild.id);
  if (!connection) {
    connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: ctx.guild.id,
      adapterCreator: ctx.guild.voiceAdapterCreator,
      selfDeaf: true,
    });
  }

  queue.connection = connection;
  await entersState(connection, 'Ready', 15_000).catch(() => null);
  return connection;
}

function ensurePlayer(queue) {
  if (queue.player) return queue.player;

  const { createAudioPlayer } = voice();
  const player = createAudioPlayer();

  player.on('error', (error) => {
    console.error('[MUSIQUE] Lecteur :', error.message);
  });

  queue.player = player;
  return player;
}

async function playTrack(client, guildId) {
  const queue = getQueue(guildId);
  const track = queue.current;
  if (!track) return;

  const { createAudioResource, StreamType } = voice();
  const playdl = require('play-dl');

  const stream = await playdl.stream(track.url, { quality: 2 });
  const resource = createAudioResource(stream.stream, {
    inputType: stream.type ?? StreamType.Arbitrary,
    inlineVolume: true,
  });

  resource.volume?.setVolume(Math.max(0, Math.min(2, queue.volume / 100)));
  ensurePlayer(queue).play(resource);
  queue.connection?.subscribe(queue.player);

  await notify(client, guildId, 'Lecture en cours', `**${track.title}** ${comp.note(`· ${track.duration} · <@${track.requesterId}>`)}`);
}

async function advance(client, guildId) {
  const queue = getQueue(guildId);
  const finished = queue.current;

  if (finished) {
    if (queue.loop === 'song') queue.tracks.unshift(finished);
    else if (queue.loop === 'queue') queue.tracks.push(finished);
  }

  queue.current = queue.tracks.shift() ?? null;
  if (!queue.current) {
    queue.connection?.destroy();
    queue.connection = null;
    await notify(client, guildId, 'File terminée', 'Aucune piste en attente. Je quitte le vocal.');
    queues.delete(guildId);
    return;
  }

  try {
    await playTrack(client, guildId);
  } catch (error) {
    console.error('[MUSIQUE] Lecture :', error.message);
    await notify(client, guildId, 'Piste ignorée', `**${queue.current?.title ?? 'Inconnue'}** ${comp.note(`· ${String(error.message).slice(0, 120)}`)}`, COLORS.error);
    queue.current = null;
    return advance(client, guildId);
  }

  return null;
}

async function start(client, guildId) {
  const queue = getQueue(guildId);

  if (!queue.player) {
    const player = ensurePlayer(queue);
    player.on('stateChange', (oldState, newState) => {
      const { AudioPlayerStatus } = voice();
      if (newState.status === AudioPlayerStatus.Idle && oldState.status !== AudioPlayerStatus.Idle) {
        if (!queue.stopping) advance(client, guildId).catch(() => null);
      }
    });
  }

  if (queue.current) return null;
  return advance(client, guildId);
}

async function skip(client, guildId) {
  const queue = queues.get(guildId);
  if (!queue) return false;

  queue.loop = queue.loop === 'song' ? 'off' : queue.loop;
  if (queue.tracks.length === 0) {
    queue.current = null;
    queue.player?.stop();
    return false;
  }

  await advance(client, guildId);
  return true;
}

function stop(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return false;

  queue.stopping = true;
  queue.tracks = [];
  queue.current = null;
  queue.player?.stop(true);
  queue.connection?.destroy();
  queues.delete(guildId);
  return true;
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
  skip,
  stop,
  setVolume,
  setLoop,
  shuffle,
  playlistsOf,
  savePlaylist,
  deletePlaylist,
  formatSeconds,
};
