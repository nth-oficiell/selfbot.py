'use strict';

const comp = require('../core/components');
const music = require('../core/music');
const { cut } = require('../core/helpers');

function trackLine(track, index) {
  return `**${index}.** ${cut(track.title, 60)} ${comp.note(`· ${track.duration}${track.requesterId ? ` · <@${track.requesterId}>` : ''}`)}`;
}

const commands = [
  {
    name: 'play',
    category: 'music',
    description: 'Lire une musique ou l’ajouter à la file',
    usage: '+play <titre ou lien>',
    botPerms: ['Connect', 'Speak'],
    async execute(ctx) {
      const query = ctx.args.join(' ').trim();
      if (!query) return ctx.fail('Recherche manquante', comp.code(`${ctx.prefix}play <titre ou lien>`));

      const voiceChannel = ctx.member.voice?.channel;
      if (!voiceChannel) {
        return ctx.fail('Salon vocal requis', 'Rejoins un salon vocal.');
      }

      const queue = music.getQueue(ctx.guild.id);
      if (queue.connection && queue.voiceChannelId && queue.voiceChannelId !== voiceChannel.id) {
        return ctx.fail('Déjà en vocal', `Je joue déjà dans <#${queue.voiceChannelId}>.`);
      }

      const loading = await ctx.reply(
        comp.panel({
          eyebrow: 'Musique',
          title: 'Recherche',
          description: comp.code(cut(query, 60)),
          footer: 'Musique',
        }),
      );

      if (!/^https?:\/\//i.test(query)) {
        const results = await music.search(query, ctx.author.id, 8).catch(() => []);
        if (!results.length) {
          if (loading?.edit) {
            await loading
              .edit(comp.payload(comp.failure('Aucun résultat', comp.code(cut(query, 80)))))
              .catch(() => null);
          }
          return null;
        }

        const token = music.createPendingSearch(ctx.author.id, ctx.guild.id, results, query);
        const listPanel = comp.panel({
          eyebrow: 'Musique',
          title: 'Résultats',
          description: comp.code(cut(query, 60)),
          fields: [
            {
              name: 'Trouvées',
              value: results
                .map(
                  (track, index) =>
                    `**${index + 1}.** ${cut(track.title, 60)} ${comp.note(`· ${track.duration}`)}`,
                )
                .join('\n'),
            },
          ],
          rows: [
            comp.select(
              `music:pick:${token}`,
              'Choisir une musique',
              results.map((track, index) => ({
                label: cut(track.title, 100),
                value: String(index),
                description: `${track.duration} · ${track.source || 'Audio'}`.slice(0, 100),
              })),
            ),
          ],
          footer: 'Musique',
        });
        if (loading?.edit) await loading.edit(comp.payload(listPanel)).catch(() => null);
        return null;
      }

      const track = await music.resolve(query, ctx.author.id).catch(() => null);
      if (!track) {
        if (loading?.edit) {
          await loading
            .edit(comp.payload(comp.failure('Aucun résultat', comp.code(cut(query, 80)))))
            .catch(() => null);
        }
        return null;
      }

      try {
        await music.connect(ctx);
      } catch (error) {
        if (loading?.edit) {
          await loading
            .edit(comp.payload(comp.failure('Connexion vocale impossible', comp.code(String(error.message).slice(0, 200)))))
            .catch(() => null);
        }
        return null;
      }

      queue.tracks.push(track);
      const started = await music.start(ctx.client, ctx.guild.id).catch(() => null);

      const panel = music.playbackPanel(track, queue, started, ctx.author.id);

      if (loading?.edit) await loading.edit(comp.payload(panel)).catch(() => null);
      return null;
    },
  },
  {
    name: 'skip',
    category: 'music',
    description: 'Passer à la piste suivante',
    usage: '+skip',
    async execute(ctx) {
      const queue = music.getQueue(ctx.guild.id);
      if (!queue.current) return ctx.info('Aucune musique', 'Rien ne joue.');
      const skipped = await music.skip(ctx.client, ctx.guild.id).catch(() => false);
      if (skipped) return ctx.ok('Piste passée');
      return ctx.info('File vide', 'Lecture arrêtée.');
    },
  },
  {
    name: 'stop',
    category: 'music',
    description: 'Arrêter la musique et libérer le salon vocal',
    usage: '+stop',
    async execute(ctx) {
      const stopped = music.stop(ctx.guild.id);
      if (!stopped) return ctx.info('Aucune musique', 'Je ne suis pas en vocal.');
      return ctx.ok('Lecture arrêtée', 'File vidée, salon quitté.');
    },
  },
  {
    name: 'pause',
    category: 'music',
    description: 'Mettre la musique en pause',
    usage: '+pause',
    async execute(ctx) {
      const paused = music.pause(ctx.guild.id);
      if (!paused) return ctx.info('Aucune musique', 'Rien ne joue.');
      return ctx.ok('En pause', `Reprends avec ${comp.code(`${ctx.prefix}resume`)}.`);
    },
  },
  {
    name: 'resume',
    category: 'music',
    description: 'Reprendre la musique',
    usage: '+resume',
    async execute(ctx) {
      const resumed = music.resume(ctx.guild.id);
      if (!resumed) return ctx.info('Aucune musique', 'Pas en pause.');
      return ctx.ok('Lecture reprise');
    },
  },
  {
    name: 'queue',
    category: 'music',
    description: 'Afficher la file d’attente',
    usage: '+queue',
    async execute(ctx) {
      const queue = music.getQueue(ctx.guild.id);
      if (!queue.current && !queue.tracks.length) {
        return ctx.info('File vide', 'Aucune musique.');
      }

      const upcoming = queue.tracks.slice(0, 10).map((track, index) => trackLine(track, index + 1)).join('\n');
      const loopLabels = { off: 'désactivée', song: 'piste', queue: 'file' };

      return ctx.reply(
        comp.panel({
          eyebrow: 'Musique',
          title: 'File',
          fields: [
            {
              name: 'En lecture',
              value: queue.current
                ? `**${cut(queue.current.title, 80)}** ${comp.note(`· ${queue.current.duration}${queue.current.requesterId ? ` · <@${queue.current.requesterId}>` : ''}`)}`
                : 'Aucune',
            },
            { name: 'À suivre', value: upcoming || 'Aucune' },
            {
              name: 'Réglages',
              value: `volume ${comp.code(`${queue.volume} %`)} · boucle ${comp.code(loopLabels[queue.loop] ?? queue.loop)} · ${comp.code(queue.tracks.length)} en attente`,
            },
          ],
          footer: 'Musique',
        }),
      );
    },
  },
  {
    name: 'volume',
    category: 'music',
    description: 'Régler le volume de la musique',
    usage: '+volume [0-200]',
    async execute(ctx) {
      const queue = music.getQueue(ctx.guild.id);
      if (!ctx.args[0]) {
        return ctx.info('Volume', `Actuel : ${comp.code(`${queue.volume} %`)}`, [
          { name: 'Changer', value: comp.code(`${ctx.prefix}volume 80`) },
        ]);
      }
      const value = Number(ctx.args[0]);
      if (!Number.isFinite(value) || value < 0 || value > 200) {
        return ctx.fail('Volume invalide', 'Entre 0 et 200.');
      }
      const volume = music.setVolume(ctx.guild.id, value);
      return ctx.ok('Volume', comp.code(`${volume} %`));
    },
  },
  {
    name: 'loop',
    category: 'music',
    description: 'Régler la répétition de la musique',
    usage: '+loop [off|song|queue]',
    aliases: ['boucle'],
    async execute(ctx) {
      const queue = music.getQueue(ctx.guild.id);
      const labels = { off: 'désactivée', song: 'piste', queue: 'file' };
      const arg = (ctx.args[0] || '').toLowerCase();
      if (!arg) {
        return ctx.info('Répétition', `Mode : ${comp.code(labels[queue.loop] ?? queue.loop)}`, [
          { name: 'Changer', value: '`off` `song` `queue`' },
        ]);
      }
      const map = { off: 'off', non: 'off', song: 'song', piste: 'song', queue: 'queue', file: 'queue' };
      const mode = map[arg];
      if (!mode) return ctx.fail('Mode invalide', '`off`, `song` ou `queue`.');
      music.setLoop(ctx.guild.id, mode);
      return ctx.ok('Répétition', comp.code(labels[mode]));
    },
  },
  {
    name: 'shuffle',
    category: 'music',
    description: 'Mélanger la file d’attente',
    usage: '+shuffle',
    async execute(ctx) {
      const count = music.shuffle(ctx.guild.id);
      if (!count) return ctx.info('File vide', 'Rien à mélanger.');
      return ctx.ok('File mélangée', `${comp.code(count)} pistes`);
    },
  },
];

module.exports = commands;
