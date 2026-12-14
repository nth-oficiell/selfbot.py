'use strict';

// Musique : reprise des commandes de Snoway V3.
// Toute erreur de lib ou de réseau reste dans la commande, le bot ne tombe pas.
const comp = require('../core/components');
const music = require('../core/music');
const { COLORS } = require('../core/constants');
const { cut } = require('../core/helpers');

function panel(title, body, fields, color = COLORS.base) {
  return comp.panel({ title, body, fields, color, humor: false, footer: 'Musique' });
}

function seconds(value) {
  return music.formatSeconds(value);
}

async function resolveTrack(ctx) {
  const playdl = require('play-dl');
  const query = ctx.args.join(' ').trim();

  if (playdl.yt_validate(query) === 'video') {
    const info = await playdl.video_info(query);
    const details = info.video_details;
    return {
      title: details.title,
      url: details.url,
      duration: seconds(details.durationInSec),
      requesterId: ctx.author.id,
    };
  }

  const results = await playdl.search(query, { limit: 1 });
  if (!results.length) return null;

  const video = results[0];
  return {
    title: video.title,
    url: video.url,
    duration: seconds(video.durationInSec),
    requesterId: ctx.author.id,
  };
}

function queueList(guildId) {
  const queue = music.queues.get(guildId);
  if (!queue) return [];

  const lines = [];
  if (queue.current) {
    lines.push(`**En lecture** · ${queue.current.title} ${comp.note(`(${queue.current.duration})`)}`);
  }

  queue.tracks.slice(0, 10).forEach((track, index) => {
    lines.push(`${index + 1}. ${cut(track.title, 60)} ${comp.note(`(${track.duration})`)}`);
  });

  if (queue.tracks.length > 10) {
    lines.push(comp.note(`et ${queue.tracks.length - 10} autre(s) piste(s)`));
  }

  return lines;
}

module.exports = [
  {
    name: 'play',
    category: 'utilities',
    description: 'Jouer une musique dans le salon vocal',
    usage: '+play <recherche|lien>',
    async execute(ctx) {
      if (!ctx.args.length) {
        return ctx.reply(panel('Musique', 'Donne un titre ou un lien : `+play daft punk - one more time`.'));
      }

      let track;
      try {
        track = await resolveTrack(ctx);
      } catch (error) {
        return ctx.reply(panel('Recherche impossible', `La recherche a échoué.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``, [], COLORS.error));
      }

      if (!track) {
        return ctx.reply(panel('Aucun résultat', 'Rien trouvé pour cette recherche.', [], COLORS.warning));
      }

      try {
        await music.connect(ctx);
        music.getQueue(ctx.guild.id).tracks.push(track);
        await music.start(ctx.client, ctx.guild.id);
      } catch (error) {
        return ctx.reply(panel('Lecture impossible', `\`\`\`${String(error.message).slice(0, 300)}\`\`\``, [
          { name: 'Vérifier', value: 'Je dois pouvoir rejoindre ton salon vocal et parler dedans.' },
        ], COLORS.error));
      }

      return ctx.reply(panel('Piste ajoutée', `**${cut(track.title, 80)}** ${comp.note(`· ${track.duration}`)}`, [
        { name: 'Salon', value: ctx.member?.voice?.channelId ? `<#${ctx.member.voice.channelId}>` : 'Inconnu' },
        { name: 'File', value: `${music.getQueue(ctx.guild.id).tracks.length} piste(s) en attente` },
      ], COLORS.success));
    },
  },
  {
    name: 'skip',
    category: 'utilities',
    description: 'Passer à la piste suivante',
    usage: '+skip',
    async execute(ctx) {
      const queue = music.queues.get(ctx.guild.id);
      if (!queue?.current) {
        return ctx.reply(panel('Aucune lecture', 'Rien ne joue pour le moment.', [], COLORS.warning));
      }

      const skipped = queue.current.title;
      const next = await music.skip(ctx.client, ctx.guild.id);

      return ctx.reply(panel('Piste passée', `**${cut(skipped, 80)}**`, [
        { name: 'Suite', value: next ? 'La piste suivante démarre.' : 'La file est vide.' },
      ], COLORS.base));
    },
  },
  {
    name: 'stop',
    category: 'utilities',
    description: 'Arrêter la musique et vider la file',
    usage: '+stop',
    async execute(ctx) {
      if (!music.stop(ctx.guild.id)) {
        return ctx.reply(panel('Aucune lecture', 'Rien ne joue pour le moment.', [], COLORS.warning));
      }

      return ctx.reply(panel('Musique arrêtée', 'La file est vide et je quitte le vocal.', [], COLORS.base));
    },
  },
  {
    name: 'queue',
    category: 'utilities',
    description: 'Afficher la file de lecture',
    usage: '+queue',
    async execute(ctx) {
      const lines = queueList(ctx.guild.id);
      if (!lines.length) {
        return ctx.reply(panel('File vide', 'Lance `+play <titre>` pour ajouter une piste.', [], COLORS.warning));
      }

      const queue = music.queues.get(ctx.guild.id);
      return ctx.reply(panel('File de lecture', lines.join('\n'), [
        { name: 'Volume', value: `${queue?.volume ?? 100}%` },
        { name: 'Boucle', value: queue?.loop ?? 'off' },
      ], COLORS.primary));
    },
  },
  {
    name: 'volume',
    category: 'utilities',
    description: 'Régler le volume de 0 à 200',
    usage: '+volume <0-200>',
    async execute(ctx) {
      const raw = (ctx.args[0] ?? '').replace('%', '');
      const queue = music.queues.get(ctx.guild.id);
      const current = queue?.volume ?? 100;

      let value = Number.parseInt(raw, 10);
      if (!Number.isFinite(value)) {
        return ctx.reply(panel('Volume actuel', `${current}%`, [
          { name: 'Changer', value: '`+volume 80` · `+volume 0` pour couper' },
        ], COLORS.primary));
      }

      value = Math.max(0, Math.min(200, value));
      music.setVolume(ctx.guild.id, value);

      return ctx.reply(panel('Volume réglé', `${value}%`, [], COLORS.success));
    },
  },
  {
    name: 'loop',
    category: 'utilities',
    description: 'Boucler la piste ou toute la file',
    usage: '+loop <off|song|queue>',
    async execute(ctx) {
      const mode = (ctx.args[0] ?? '').toLowerCase();
      const labels = { off: 'désactivée', song: 'piste en boucle', queue: 'file en boucle' };
      const queue = music.queues.get(ctx.guild.id);

      if (!labels[mode]) {
        return ctx.reply(panel('Boucle', labels[queue?.loop ?? 'off'], [
          { name: 'Options', value: '`+loop off` · `+loop song` · `+loop queue`' },
        ], COLORS.primary));
      }

      music.setLoop(ctx.guild.id, mode);
      return ctx.reply(panel('Boucle modifiée', labels[mode], [], COLORS.success));
    },
  },
  {
    name: 'shuffle',
    category: 'utilities',
    description: 'Mélanger la file de lecture',
    usage: '+shuffle',
    async execute(ctx) {
      const count = music.shuffle(ctx.guild.id);
      if (!count) {
        return ctx.reply(panel('File vide', 'Ajoute au moins deux pistes avec `+play`.', [], COLORS.warning));
      }

      return ctx.reply(panel('File mélangée', `${count} piste(s) mélangée(s).`, [], COLORS.success));
    },
  },
  {
    name: 'reprise',
    category: 'utilities',
    description: 'Relancer la musique après un arrêt',
    usage: '+reprise',
    async execute(ctx) {
      const queue = music.queues.get(ctx.guild.id);
      if (!queue) {
        return ctx.reply(panel('Rien à reprendre', 'La file est vide. Lance `+play <titre>`.', [], COLORS.warning));
      }

      try {
        await music.connect(ctx);
        await music.start(ctx.client, ctx.guild.id);
      } catch (error) {
        return ctx.reply(panel('Reprise impossible', `\`\`\`${String(error.message).slice(0, 300)}\`\`\``, [], COLORS.error));
      }

      return ctx.reply(panel('Musique relancée', 'La lecture reprend.', [], COLORS.success));
    },
  },
  {
    name: 'lyrics',
    category: 'utilities',
    description: 'Chercher les paroles d’une chanson',
    usage: '+lyrics <titre>',
    async execute(ctx) {
      const query = ctx.args.join(' ').trim() || music.queues.get(ctx.guild.id)?.current?.title || '';
      if (!query) {
        return ctx.reply(panel('Titre manquant', 'Donne un titre : `+lyrics daft punk - one more time`.', [], COLORS.warning));
      }

      try {
        const suggest = await fetch(`https://api.lyrics.ovh/suggest/${encodeURIComponent(query)}`);
        const data = await suggest.json();
        const first = data?.data?.[0];
        if (!first) return ctx.reply(panel('Aucun résultat', `Rien trouvé pour **${cut(query, 80)}**.`, [], COLORS.warning));

        const artist = first.artist?.name ?? '';
        const title = first.title ?? '';
        const response = await fetch(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`);
        const lyrics = await response.json();

        if (!lyrics?.lyrics) {
          return ctx.reply(panel('Paroles introuvables', `**${cut(title, 80)}** de **${cut(artist, 60)}** n’a pas de paroles en ligne.`, [], COLORS.warning));
        }

        const body = String(lyrics.lyrics).replace(/\r/g, '').trim();
        const chunks = [];
        for (let index = 0; index < body.length && chunks.length < 3; index += 3500) {
          chunks.push(body.slice(index, index + 3500));
        }

        await ctx.reply(panel(`Paroles · ${cut(title, 60)}`, `${cut(artist, 60)}\n\n${chunks[0]}`, [], COLORS.primary));

        for (const chunk of chunks.slice(1)) {
          await ctx.channel.send(comp.payload(panel(`Suite des paroles`, chunk, [], COLORS.primary))).catch(() => null);
        }

        return null;
      } catch (error) {
        return ctx.reply(panel('Recherche impossible', `\`\`\`${String(error.message).slice(0, 300)}\`\`\``, [], COLORS.error));
      }
    },
  },
  {
    name: 'playlist',
    category: 'utilities',
    description: 'Sauvegarder et relancer des listes de musiques',
    usage: '+playlist | +playlist save <nom> | +playlist play <nom> | +playlist delete <nom>',
    async execute(ctx) {
      const action = (ctx.args[0] ?? '').toLowerCase();
      const name = ctx.args[1] ?? '';
      const saved = music.playlistsOf(ctx.guild.id);

      if (!action) {
        const names = Object.keys(saved);
        return ctx.reply(panel('Playlists', names.length
          ? names.map((entry) => `- **${entry}** ${comp.note(`(${saved[entry].length} piste(s))`)}`).join('\n')
          : 'Aucune playlist enregistrée.', [
          { name: 'Sauver la file', value: '`+playlist save <nom>`' },
          { name: 'Relancer', value: '`+playlist play <nom>`' },
        ], COLORS.primary));
      }

      if (action === 'save') {
        if (!name) return ctx.reply(panel('Nom manquant', 'Format : `+playlist save <nom>`.', [], COLORS.warning));

        const queue = music.queues.get(ctx.guild.id);
        const urls = [queue?.current?.url, ...(queue?.tracks ?? []).map((track) => track.url)].filter(Boolean);
        if (!urls.length) return ctx.reply(panel('File vide', 'Il n’y a rien à sauvegarder.', [], COLORS.warning));

        music.savePlaylist(ctx.guild.id, name, urls);
        return ctx.reply(panel('Playlist sauvegardée', `**${cut(name, 60)}** ${comp.note(`· ${urls.length} piste(s)`)}`, [], COLORS.success));
      }

      if (action === 'delete') {
        if (!name) return ctx.reply(panel('Nom manquant', 'Format : `+playlist delete <nom>`.', [], COLORS.warning));
        const removed = music.deletePlaylist(ctx.guild.id, name);
        return ctx.reply(panel(removed ? 'Playlist supprimée' : 'Playlist introuvable', `**${cut(name, 60)}**`, [], removed ? COLORS.success : COLORS.warning));
      }

      if (action === 'play') {
        if (!name || !saved[name.toLowerCase()]) {
          return ctx.reply(panel('Playlist introuvable', 'Vérifie le nom avec `+playlist`.', [], COLORS.warning));
        }

        try {
          await music.connect(ctx);
        } catch (error) {
          return ctx.reply(panel('Lecture impossible', `\`\`\`${String(error.message).slice(0, 300)}\`\`\``, [], COLORS.error));
        }

        const playdl = require('play-dl');
        const queue = music.getQueue(ctx.guild.id);
        let added = 0;

        for (const url of saved[name.toLowerCase()]) {
          try {
            const info = await playdl.video_info(url);
            const details = info.video_details;
            queue.tracks.push({
              title: details.title,
              url: details.url,
              duration: seconds(details.durationInSec),
              requesterId: ctx.author.id,
            });
            added += 1;
          } catch {
            continue;
          }
        }

        await music.start(ctx.client, ctx.guild.id);
        return ctx.reply(panel('Playlist lancée', `**${cut(name, 60)}** ${comp.note(`· ${added} piste(s)`)}`, [], COLORS.success));
      }

      return ctx.reply(panel('Action inconnue', 'Options : `save`, `play`, `delete`.', [], COLORS.warning));
    },
  },
];
